// 按 episode.js 的时间线把分层音频拼成成片配乐：各层按时间开关，新层进来时其他层压低一小节，
// 每段按响度目标拉齐，最后归一到目标响度并做前视限幅。结果是确定的，同样的输入逐字节相同。
// 输出：<期>/工程文件/audio/score_master.wav（16 bit / 48 kHz）
// 用法: node 引擎/音频/混音.mjs <期名>
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loudness, truePeak, limit, readF32Stereo, writeWav16 } from './dsp.mjs';
import { spawnSync } from 'node:child_process';
import { epDir, GAME, FFMPEG, ROOT } from '../../工具/paths.mjs';

const EP = `${epDir(process.argv[2])}/工程文件`;
const E = await import(pathToFileURL(`${EP}/episode.js`).href);
const { SEQ, T, PRE, BAR, barRows, DURATION, ENTRY, DROP, FINAL, OUTRO, HOOK_END, LAYER_ORDER, 混音: MX } = E;
const meta = JSON.parse(fs.readFileSync(`${EP}/audio/stems/stems.json`));
const SR = meta.sr;
const win = Object.fromEntries((meta.windows || []).map((w) => [w.name, w]));
const stems = {};
for (const l of LAYER_ORDER) stems[l] = readF32Stereo(`${EP}/audio/stems/${l}.f32`);

const N = Math.round(DURATION * SR);
const fr = (t) => Math.max(0, Math.round(t * SR));   // 段可以从 -1 起（= 预备拍），钳到 0
const dbToG = (d) => 10 ** (d / 20);
const alwaysOn = (l) => ENTRY[l][0] === DROP && ENTRY[l][1] === 0 && (MX.alwaysOn || [LAYER_ORDER[0]]).includes(l);

// --- 每层的开关包络 ---------------------------------------------------------------------------
// drop：除了一直在的层，其余在下一格前收掉，避免下一拍的起音漏出来（安静段会被拉响度，漏出来很明显）。
// 12-03 起收尾用 60 ms 余弦（原来 25 ms 直线，第一下齐奏的余音被一刀剁掉，听着像漏了），收完离下一格还留 5 ms。
// 开门（12-03，用户：「新乐器进来时有些音已经响了一半」）：不再死卡格子时间，在这一行的分轨里找格子前 60 ms 到后 40 ms 里
// 真正起音的那一刻，提前 12 ms 用 8 ms 余弦打开；找不到明显起音（这一下前面已经在响 = 半截音）就在格子前 12 ms 开、记下来，
// 出片时报出来改 ENTRY（失真吉他、失真贝斯一直在响、没有空隙的，只能挑小节线，报了也留着）。
const stemMono = (l) => stems[l];
function rmsDb(l, a, z) {
  const { L, R } = stemMono(l); a = Math.max(0, Math.round(a * SR)); z = Math.min(L.length, Math.round(z * SR));
  let s = 0; for (let i = a; i < z; i++) s += 0.5 * (L[i] * L[i] + R[i] * R[i]);
  return z > a ? 10 * Math.log10(s / (z - a) + 1e-12) : -120;
}
export const 开门 = {};
function wakeAt(l, tg) {
  let best = -99, on = tg;
  for (let t = tg - 0.06; t <= tg + 0.04; t += 0.001) { const r = rmsDb(l, t, t + 0.01) - rmsDb(l, t - 0.02, t); if (r > best) { best = r; on = t; } }
  const pre = rmsDb(l, on - 0.06, on - 0.01), post = rmsDb(l, on, on + 0.05);
  const clean = best >= 4 && post - pre >= 4;   // 连奏的新音（8 比特旋律、贝斯）升得不多，4 dB 就算
  开门[l] = { grid: tg, at: (clean ? on : tg) - 0.012, rise: +best.toFixed(1), preRel: +(pre - post).toFixed(1), clean };
  return 开门[l].at;
}
const cosr = (x) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));
const env = {};
for (const l of LAYER_ORDER) {
  const g = new Float32Array(N);
  const [w, r] = ENTRY[l];
  const drop = fr(T(DROP));
  const wakeT = T(w, r), atDrop = Math.abs(wakeT - T(DROP)) < 0.002;   // 正好在 drop 那一格醒 = 一直开着，不收再开
  const on = alwaysOn(l) || atDrop ? 0 : fr(wakeAt(l, wakeT));
  const fadeOut = Math.round(0.060 * SR), dropEnd = drop - Math.round(0.005 * SR), fadeIn = Math.round(0.008 * SR);
  for (let i = 0; i < N; i++) {
    let v;
    if (alwaysOn(l) || atDrop) v = 1;
    else if (i < dropEnd - fadeOut) v = 1;
    else if (i < on) v = i < dropEnd ? cosr((dropEnd - i) / fadeOut) : 0;
    else v = cosr((i - on) / fadeIn);
    g[i] = v;
  }
  env[l] = g;
}
{
  const bad = Object.entries(开门).filter(([, x]) => !x.clean);
  console.log('开门：' + Object.entries(开门).map(([l, x]) => `${l} ${((x.at - x.grid) * 1000).toFixed(0)}ms${x.clean ? '' : '⚠'}`).join('  '));
  const cleanAt = (l, tg) => { let best = -99, on = tg; for (let t = tg - 0.06; t <= tg + 0.04; t += 0.001) { const q = rmsDb(l, t, t + 0.01) - rmsDb(l, t - 0.02, t); if (q > best) { best = q; on = t; } } return best >= 4 && rmsDb(l, on, on + 0.05) - rmsDb(l, on - 0.06, on - 0.01) >= 4; };
  for (const [l, x] of bad) {
    const [w, r] = ENTRY[l], ok = [];
    for (let d = -4; d <= 16; d++) { const rr = r + d, ww = w + Math.floor(rr / 16), r2 = ((rr % 16) + 16) % 16; if (ww >= 0 && T(ww, r2) > T(DROP) + 0.05 && cleanAt(l, T(ww, r2))) ok.push(`[${ww},${r2}]`); }
    x.suggest = ok;
  }
  for (const [l, x] of bad) console.log(`  ⚠ ${l} 在 ${x.grid.toFixed(2)} 秒醒时没有干净的起音（升 ${x.rise} dB，前 50 ms 比起音后只低 ${-x.preRel} dB）= 半截音；附近干净的格：${x.suggest.join(' ') || '没有'}`);
  fs.writeFileSync(`${EP}/audio/开门.json`, JSON.stringify(开门, null, 1));
}
// MUTE 窗口：整窗静音（进窗口前 25 ms 收掉，出窗口 4 ms 起），出来后接下一个窗口——原曲本来的下一段
for (const m of E.MUTE || []) {
  const a = fr(T(m)), b = fr(T(m + 1)), fo = Math.round(0.025 * SR), fi = Math.round(0.004 * SR);
  for (const l of LAYER_ORDER) {
    const g = env[l];
    for (let i = Math.max(0, a - fo); i < Math.min(N, b + fi); i++) g[i] *= i < a ? (a - i) / fo : i < b ? 0 : (i - b) / fi;
  }
}

// 新结尾（可选）：EXIT = {层: [窗口, 行]} 逐层退场，到点前 混音.exitFade 秒（默认 1）线性收到 0；
// REPLAY = { at: 窗口, layers?, spans? }：从这个窗口起重放；给了 layers 就只开这些层，没给就全开（分轨里本来只有真有的音）
for (const l of LAYER_ORDER) {
  const g = env[l];
  if (E.EXIT && E.EXIT[l]) {
    const a = fr(T(...E.EXIT[l])), fl = Math.round((MX.exitFade ?? 1) * SR);
    for (let i = Math.max(0, a - fl); i < N; i++) g[i] *= i < a ? (a - i) / fl : 0;
  }
  if (E.REPLAY) {
    const a = fr(T(E.REPLAY.at)), fi = Math.round(0.004 * SR), on = E.REPLAY.layers ? E.REPLAY.layers.includes(l) : true;
    for (let i = a; i < N; i++) g[i] = on ? Math.min(1, (i - a) / fi) : 0;
  }
}

// 混音.layerDb = { 层: dB }（可选，摇滚Ballad 11-24 用户「贝斯和木吉他怎么音那么低」）：这一层整片抬/压多少，音符不动
for (const [l, db] of Object.entries(MX.layerDb || {})) { const g = env[l], k = dbToG(db); for (let i = 0; i < N; i++) g[i] *= k; }

// --- 按时间线铺窗口 ---------------------------------------------------------------------------
// 重放采用游戏完整录音时，仍由 MIDI 驱动画面，原声从同一小节起点铺入。
let replayRecording;
if (E.REPLAY?.original) {
  const result = spawnSync(FFMPEG, ['-v','error','-i',ROOT+'/'+E.REPLAY.original,'-f','f32le','-ac','2','-ar',String(SR),'-'], {maxBuffer:1<<28});
  if (result.error || result.status !== 0) throw new Error('重放原声解码失败 ' + (result.error || result.stderr));
  replayRecording = new Float32Array(result.stdout.buffer,result.stdout.byteOffset,result.stdout.length / 4);
}
function render(envs) {
  const L = new Float32Array(N), R = new Float32Array(N);
  const add = (name, startFrame, fromFrame = 0) => {
    const w = win[name]; if (!w) throw new Error('stems 里没有窗口 ' + name);
    for (const l of LAYER_ORDER) {
      const s = stems[l], g = envs[l];
      for (let k = fromFrame; k < w.frames; k++) {
        const i = startFrame + (k - fromFrame);
        if (i < 0 || i >= N) continue;
        const gg = g[i]; if (!gg) continue;
        L[i] += s.L[w.offset + k] * gg; R[i] += s.R[w.offset + k] * gg;
      }
    }
  };
  // 外部分轨（外部分轨一代.mjs）：分轨已经是从片子 0 秒起的连续原曲，直接按开关包络相加
  if (meta.continuous) {
    for (const l of LAYER_ORDER) {
      const s = stems[l], g = envs[l], n = Math.min(N, s.L.length);
      for (let i = 0; i < n; i++) { const gg = g[i]; if (gg) { L[i] += s.L[i] * gg; R[i] += s.R[i] * gg; } }
    }
    if (replayRecording) {
      const start = fr(T(E.REPLAY.at));
      for (let i=start, j=0; i<N; i++, j+=2) {
        L[i] = replayRecording[j] ?? 0;
        R[i] = replayRecording[j+1] ?? 0;
      }
    }
    return { L, R };
  }
  if (MX.pre) add(MX.pre, 0, win[MX.pre].frames - fr(PRE));   // 预备拍：某个窗口的最后几行
  SEQ.forEach((w, k) => add(w, fr(T(k))));
  return { L, R };
}

// --- 每段响度（一段 = 层组合相同的一段），在压低之前量，所以压低仍是给新层的相对聚光 ---------------
const SECTIONS = MX.SECTIONS.map((s) => ({ ...s }));
{
  const plain = render(env);
  // 基准 = 钩子；混音.ref = [从窗口, 到窗口] 可另指（12-02 摇滚六曲风：每段开头只有一下齐奏，用全开的那几小节当基准）
  const ref = MX.ref ? loudness(plain.L, plain.R, SR, fr(T(MX.ref[0])), fr(T(MX.ref[1]))) : loudness(plain.L, plain.R, SR, fr(T(0)), fr(T(HOOK_END)));
  let last = 0;
  for (const s of SECTIONS) {
    s.lu = loudness(plain.L, plain.R, SR, fr(T(s.from)), fr(T(s.to))) - ref;
    // 段短于 0.4 秒（响度门限块）量出来是 -Infinity：不能按它补增益（会 +18 dB 冲爆限幅器，整首被压成静音），按目标值本身给
    s.g = s.target === null ? last : !isFinite(s.lu) ? Math.min(0, s.target) : Math.max(-12, Math.min(18, s.target - s.lu));
    last = s.g;
  }
}

// 压低：一层进来时（noDuck 里的除外），其余层压低一小节再用一小节回来。弱起进来的层从下一个小节线算。
const DUCK_DB = MX.DUCK_DB ?? -3.5;
for (const l of LAYER_ORDER) {
  if (MX.introSolo || alwaysOn(l) || (MX.noDuck || []).includes(l)) continue;
  const [w, r] = ENTRY[l];
  const rr = r % barRows ? Math.ceil(r / barRows) * barRows : r;
  const t0 = T(w, rr);
  const a = fr(t0), hold = fr(t0 + BAR), back = fr(t0 + 2 * BAR);
  for (const o of LAYER_ORDER) {
    if (o === l) continue;
    const g = env[o];
    for (let i = a; i < back && i < N; i++) {
      const k = i < hold ? 1 : 1 - (i - hold) / (back - hold);
      g[i] *= dbToG(DUCK_DB * k);
    }
  }
}

// 检查版专用（混音.introSolo = { others: -18, maxBoost: 20 }）：一层醒来的那一小节，其余层压到 others dB、这一层抬到和
// 那一小节完整混音差不多响（最多 maxBoost dB），下一小节再慢慢回到原曲比例。只给人耳一行行核对拍子用，正片不要开。
if (MX.introSolo && meta.continuous) {
  const plain = render(env);
  // spot = { others: -6, minBoost: 6 }：独奏后再「聚光」一小节（其余层只压 others dB、这一行至少抬 minBoost dB），之后一小节回到原比例
  const { others = -18, maxBoost = 20, spot = null } = MX.introSolo;
  const rms = (A, B, a, b) => { let s = 0; for (let i = a; i < b; i++) s += A[i] * A[i] + B[i] * B[i]; return Math.sqrt(s / Math.max(1, 2 * (b - a))); };
  for (const l of LAYER_ORDER) {
    const [w, r] = ENTRY[l];
    if (w <= DROP) continue;
    const rr = r % barRows ? Math.ceil(r / barRows) * barRows : r;
    const t0 = T(w, rr), a = fr(t0), hold = Math.min(N, fr(t0 + BAR));
    const spotEnd = spot ? Math.min(N, fr(t0 + 2 * BAR)) : hold, back = Math.min(N, fr(t0 + (spot ? 3 : 2) * BAR));
    const mine = Math.max(rms(stems[l].L, stems[l].R, a, hold), rms(stems[l].L, stems[l].R, hold, spotEnd)), all = rms(plain.L, plain.R, a, hold);   // 按独奏和聚光两小节里较响的那一节算，免得聚光那节冲爆限幅
    const boostDb = Math.max(0, Math.min(maxBoost, 20 * Math.log10((0.7 * all) / (mine + 1e-9))));
    const spotBoost = spot ? Math.min(maxBoost, Math.max(boostDb, spot.minBoost ?? 6)) : boostDb, spotOthers = spot ? spot.others ?? -6 : others;
    console.log(`检查版独奏 ${l} @ ${t0.toFixed(2)} s：抬 ${boostDb.toFixed(1)} dB，其余 ${others} dB` + (spot ? `；聚光一小节 抬 ${spotBoost.toFixed(1)} dB，其余 ${spotOthers} dB` : ''));
    for (const o of LAYER_ORDER) {
      const g = env[o], d1 = o === l ? boostDb : others, d2 = o === l ? spotBoost : spotOthers;
      for (let i = a; i < back; i++) g[i] *= dbToG(i < hold ? d1 : i < spotEnd ? d2 : d2 * (1 - (i - spotEnd) / (back - spotEnd)));
    }
  }
}

const { L, R } = render(env);
const master = new Float32Array(N).fill(1);
const ramp = fr(0.005);
// 混音.glide = { bars, cutAt: [窗口号] }（可选，摇滚Ballad 11-23 起：用户「声音忽高忽低」）：段和段之间的增益在 bars 小节里按 dB 线性滑过去，
// 不再 5 ms 一跳；cutAt 里的窗口（drop、重放）照旧一刀切
// lead: true = 在段起点之前滑完（新层进来那一刻增益已经到位，不会带着上一段的大增益冲进限幅器）；
// monotone: true = cutAt 之后的段增益只降不升（叠层时不会一会儿抬一会儿压）
const GL = MX.glide ? fr((MX.glide.bars ?? 1) * BAR) : 0, GL_CUT = new Set(MX.glide?.cutAt || []);
if (MX.glide?.monotone) {
  let cap = Infinity;
  for (const s of SECTIONS) { if (GL_CUT.has(s.from)) cap = Infinity; if (s.g > cap) s.g = cap; cap = s.g; }
}
// 段上写 gainOf: 窗口号 = 用从那个窗口起的那一段的增益（12-02 摇滚六曲风：接缝第一拍的全乐队齐奏太短量不出响度，跟全开段一样响；在 monotone 之后取）
for (const s of SECTIONS) if (s.gainOf !== undefined) s.g = SECTIONS.find((x) => x.from === s.gainOf).g;
SECTIONS.forEach((s, si) => {
  const a = si === 0 ? 0 : fr(T(s.from)), b = si + 1 < SECTIONS.length ? fr(T(s.to)) : N;
  const prevDb = si > 0 ? SECTIONS[si - 1].g : s.g, rl = GL && si > 0 && !GL_CUT.has(s.from) ? (s.glideBars ? fr(s.glideBars * BAR) : GL) : ramp;   // 段上写 glideBars 可单独改滑的长度
  const prev = dbToG(prevDb), g = dbToG(s.g);
  for (let i = a; i < b; i++) {
    const x = i - a;
    master[i] = !(si > 0 && x < rl) || (rl !== ramp && MX.glide.lead) ? g : rl === ramp ? prev + (g - prev) * (x / ramp) : dbToG(prevDb + (s.g - prevDb) * (x / rl));   // 5 ms 那种照原来按线性增益插（校验要逐字节相同）
  }
  // 提前滑不能越过上一段的起点（12-03 修：上一段很短时，这一段的提前滑一直伸进 drop 之前的第一拍齐奏，把齐奏抬了 10 dB，限幅压 14 dB = 切入那一下被压扁）
  if (rl !== ramp && MX.glide.lead) {
    const pa = si === 1 ? 0 : fr(T(SECTIONS[si - 1].from)), r2 = Math.min(rl, a - pa);
    for (let i = a - r2; i < a; i++) master[i] = dbToG(prevDb + (s.g - prevDb) * ((i - (a - r2)) / r2));
  }
});
// 结尾：最后一个窗口里余弦淡出
const [fw0, fr0, fw1, fr1] = MX.outroFade || [OUTRO, 8, OUTRO, 56];
const fo0 = fr(T(fw0, fr0)), fo1 = fr(T(fw1, fr1));
for (let i = fo0; i < N; i++) master[i] *= i >= fo1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * (i - fo0) / (fo1 - fo0));
for (let i = 0; i < N; i++) { L[i] *= master[i]; R[i] *= master[i]; }
// 游戏原音效（混音.sfx：[{ file: 'sounds/xxx.ogg', t: 秒, db, root? }]），在段增益之后叠上去，不跟着音乐的响度曲线走；
// ss = 从音效第几秒开始放；root: true = file 相对仓库根目录，否则相对游戏本体目录
const replaySounds = E.REPLAY && E.replayPlantSounds ? E.replayPlantSounds(JSON.parse(fs.readFileSync(`${EP}/audio/events.json`, 'utf8'))) : [];
for (const x of [...(MX.sfx || []), ...replaySounds]) {
  const r = spawnSync(FFMPEG, ['-v', 'error', ...(x.ss ? ['-ss', String(x.ss)] : []), '-i', `${x.root ? ROOT : GAME}/${x.file}`, '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], { maxBuffer: 1 << 28 });
  if (r.status) throw new Error('音效解码失败 ' + x.file);
  const f = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length >> 2), gg = dbToG(x.db ?? 0), i0 = fr(x.t);
  for (let k = 0; 2 * k < f.length && i0 + k < N; k++) { L[i0 + k] += f[2 * k] * gg; R[i0 + k] += f[2 * k + 1] * gg; }
  console.log(`音效 ${x.file} @ ${x.t.toFixed(2)} s, ${x.db ?? 0} dB`);
}

// --- 母带：归一 + 限幅 -------------------------------------------------------------------------
const TARGET_LUFS = MX.target ?? -14, TP_MAX = MX.truePeakMax ?? -2.0;
const pre = loudness(L, R, SR);
// 限幅按采样峰值：先拉到目标响度（最多 3 轮），真峰值超过 TP_MAX 时把限幅上限压低再整套重来
function masterAt(ceil) {
  let gain = dbToG(TARGET_LUFS - pre);
  for (let pass = 0; pass < 3; pass++) {
    const tl = new Float32Array(N), tr = new Float32Array(N);
    for (let i = 0; i < N; i++) { tl[i] = L[i] * gain; tr[i] = R[i] * gain; }
    const lim = limit(tl, tr, SR, ceil, 0.005, 0.07);
    const lu = loudness(lim.L, lim.R, SR);
    if (Math.abs(lu - TARGET_LUFS) < 0.05 || pass === 2) return { lim, lu, gainDb: 20 * Math.log10(gain) };
    gain *= dbToG(TARGET_LUFS - lu);
  }
}
let CEIL = MX.ceiling ?? -2.8, res, tp;
for (let k = 0; k < 4; k++) {
  res = masterAt(CEIL);
  tp = truePeak(res.lim.L, res.lim.R);
  if (tp <= TP_MAX + 0.05 || k === 3) break;
  const next = CEIL - (tp - TP_MAX + 0.1);
  console.log(`真峰值 ${tp.toFixed(2)} dBTP 超过 ${TP_MAX}，限幅上限 ${CEIL.toFixed(2)} → ${next.toFixed(2)} dBFS 重来`);
  CEIL = next;
}
console.log(`母带: ${res.lu.toFixed(2)} LUFS, 真峰值 ${tp.toFixed(2)} dBTP, 限幅上限 ${CEIL.toFixed(2)} dBFS, 最多压 ${res.lim.maxGainReductionDb.toFixed(1)} dB（${(res.lim.worstAt / SR).toFixed(3)} s），母带增益 ${res.gainDb.toFixed(2)} dB`);
writeWav16(`${EP}/audio/score_master.wav`, res.lim.L, res.lim.R, SR);
console.log('各段响度（相对开头钩子，压低前）和施加的增益:');
for (const s of SECTIONS) console.log(`  窗口 ${s.from}-${s.to - 1}  ${s.lu.toFixed(1).padStart(6)} LU  增益 ${s.g.toFixed(1).padStart(5)} dB  -> 目标 ${s.target}`);
console.log(`时长 ${DURATION.toFixed(2)} s`);
