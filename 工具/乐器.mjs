// 乐器检查：每一行（层）在片子里真正响的时候，用的是不是行名写的那件乐器。出片会自动先跑它，有错就停。
// 起因（2026-11-11 排山倒海完整版）：重放到 d8，声道 3–5 从马林巴换成竖琴、声道 8–13 从 gamebox 换成弦乐，
// 行名还写着“马林巴”“合成器”，观众听到提琴、屏幕上找不到。曲子中途换乐器 / 冒出新乐器，屏幕上必须说清楚。
// 用法: 工具/环境/node/node.exe 工具/乐器.mjs <期名>
// 输出: <期>/工程文件/乐器报告.md —— 每一行按窗口列出主奏乐器（tracker 乐器号和名字）、片子时间、屏幕上这一行当时叫什么。
// 规则：
//   场景.LAYER[层].ins: [乐器号...] 写明行名代表哪件乐器（没写就取主奏窗口最多的那件）。某个窗口这一层的主奏乐器不是它：
//   - 旋律层：这段时间必须有 场景.LAYER[层].rename 把行名改成新乐器，否则算错，停。
//   - 鼓类层（pad 是 hat/kick/snare/scratch/drum，或 drum: true）：换音色只提醒（“军鼓换了一套”仍叫军鼓），字幕里讲。
//   - 同一个角色的变体（同一件乐器的两个采样等）写进 场景.LAYER[层].sameIns: [乐器号...]，不再报。
//   行名改了、实际又换回基准乐器了，也算错（名字和声音对不上）。
//   主奏 = 这个窗口里发声时长（音长加起来）最多的乐器；少于 16 行（1/4 窗口）的零星几下不算换。
//   旋律层里混进来 ≥4 个音的别的乐器、零星几下的别的乐器，列为提醒：看一眼要不要在字幕里提。
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { epDir, MO3, GAME } from './paths.mjs';
import { Module } from '../引擎/mpt/mpt.mjs';

const ep = process.argv[2];
if (!ep) { console.log('用法: 乐器.mjs 期名'); process.exit(2); }
const EPD = epDir(ep);
const EP = await import(pathToFileURL(`${EPD}/工程文件/episode.js`).href);
if (EP.曲目 && EP.曲目.kind === 'external1') { console.log('外部分轨（录音分行 + MIDI）：每行固定几条 MIDI 轨，不查乐器号；换乐器的 rename 人工对 MIDI 轨核（见 设计与计划.md）'); process.exit(0); }
if (EP.曲目 && EP.曲目.kind === 'external') { console.log('外部分轨（PVZ2）：每层一条分轨，不查乐器号'); process.exit(0); }

const file = EP.曲目 && EP.曲目.file && EP.曲目.file !== 'sounds/mainmusic.mo3' ? `${GAME}/${EP.曲目.file}` : MO3;
const mod = new Module(fs.readFileSync(file));
const insName = (i) => `${i}:${(mod.instrumentName(i - 1) || '').trim() || '?'}`;
const events = JSON.parse(fs.readFileSync(`${EPD}/工程文件/audio/events.json`, 'utf8'));
const { SEQ, T, LAYER_ORDER } = EP;
const SC = EP.场景 || {}, LAYER = SC.LAYER || {};
const DRUM_PADS = new Set(['hat', 'kick', 'snare', 'scratch', 'drum', 'ring']);   // 打击类：换音色只提醒
const isDrum = (l) => { const L = LAYER[l]; return !L || (L.drum ?? DRUM_PADS.has(L.pad)); };
// 2026-11-13 保龄球：踩镲行里的 bellvox（人声+铃）只算“鼓类换音色”提醒、中提琴行里的 Boy Choir 被写进 sameIns 不报，
// 用户听到“空灵的噢噢噢”在屏幕上找不到。所以：
//   人声类采样（名字里有 choir/vox/voice/vocal/aah/ooh）只要响了，这一行当时的名字或同时挂着的字幕必须提到它（合唱/人声/唱），sameIns 也不豁免；
//   鼓类行换成的不是打击乐（名字里没有鼓、镲、拍手之类），按旋律层算：要 rename。
const VOICE = /choir|vox|voice|vocal|aah|ooh/i, VOICE_ZH = /合唱|人声|唱|哼/;
const PERC = /hat|drum|snare|cymbal|clap|kick|perc|metal|tom|shaker|crash|ride|cowbell|tamb|scratch|industrial|smash|oil|bonk|laser|dabs|crabs|block|click|zap|hit/i;
const isVoice = (i) => VOICE.test(mod.instrumentName(i - 1) || '');
const isPerc = (i) => PERC.test(mod.instrumentName(i - 1) || '');
const capText = (c) => [c.text, c.sub, c.hook, ...(c.subs || []).map((s) => s[1])].filter(Boolean).join(' ');

// 醒着 = 屏幕上这一行亮着、声音放出来（和 film.js 一样：重放后看 REPLAY.spans）
const REPLAY = EP.REPLAY || null, REPLAY_T = REPLAY ? T(REPLAY.at) : Infinity;
const SPANS = Object.fromEntries(LAYER_ORDER.map((l) => [l, ((REPLAY && REPLAY.spans && REPLAY.spans[l]) || []).map(([w0, r0, w1, r1]) => [T(w0, r0), T(w1, r1)])]));
const awake = (l, t) => (t >= REPLAY_T && REPLAY && REPLAY.spans ? SPANS[l].some(([a, b]) => t >= a && t < b) : EP.layerOn(l, t));
const labelAt = (l, t) => { const L = LAYER[l] || {}; const r = (L.rename || []).find(([a, b]) => t >= a && t < b); return r ? r[2] : L.name || l; };
const mmss = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

// 每层每个窗口：醒着时各乐器的发声量 = 每个音的长度（行，最多 16 = 半小节）加起来，长音铺底的弦乐不会因为音少被忽略；n = 音数
const per = Object.fromEntries(LAYER_ORDER.map((l) => [l, []]));
SEQ.forEach((w, k) => {
  const cnt = {};
  for (const e of events[w] || []) {
    const t = T(k, e.row);
    if (!per[e.layer] || !awake(e.layer, t)) continue;
    const c = ((cnt[e.layer] ||= {})[e.ins] ||= { n: 0, t0: t });
    c.n++; c.d = (c.d || 0) + Math.min(Math.max(e.len || 1, 1), 16); c.t0 = Math.min(c.t0, t);
  }
  for (const l of LAYER_ORDER) if (cnt[l]) per[l].push({ k, w, cnt: cnt[l] });
});

const errors = [], warns = [], out = [`# 乐器报告：${ep}`, ''];
for (const l of LAYER_ORDER) {
  const L = LAYER[l] || {}, same = new Set(L.sameIns || []), drum = isDrum(l);
  const rows = per[l].map((r) => {
    const sorted = Object.entries(r.cnt).sort((a, b) => b[1].d - a[1].d);
    return { ...r, main: +sorted[0][0], mainN: sorted[0][1].n, mainD: sorted[0][1].d, t0: sorted[0][1].t0, others: sorted.slice(1).filter(([, c]) => c.n >= 4).map(([i, c]) => [+i, c.n]) };
  });
  if (!rows.length) continue;
  // 行名代表的乐器：场景.LAYER[层].ins 写明；没写就取主奏窗口最多的那件（并提醒补上）
  let base = (L.ins || [])[0];
  if (base === undefined) {
    const votes = {};
    for (const r of rows) votes[r.main] = (votes[r.main] || 0) + 1;
    base = +Object.entries(votes).sort((a, b) => b[1] - a[1])[0][0];
    if (!drum && Object.keys(votes).length > 1) warns.push(`${L.name || l}：没写 场景.LAYER.${l}.ins，按出现最多的 ${insName(base)} 当行名代表的乐器`);
  }
  for (const i of L.ins || []) same.add(i);
  out.push(`## ${L.name || l}（${l}${drum ? '，鼓类' : ''}）`, '', `行名代表 ${insName(base)}${same.size > 1 || (same.size && !same.has(base)) ? `；同角色 ${[...same].filter((i) => i !== base).map(insName).join('、')}` : ''}`, '', '| 窗口 | 片子时间 | 主奏乐器 | 屏幕上叫 | 其他乐器（≥4 个音） |', '|---|---|---|---|---|');
  let prev = null;
  for (const r of rows) {
    const t = T(r.k), changed = r.main !== base && !same.has(r.main) && r.mainD >= 16, label = labelAt(l, r.t0), renamed = label !== (L.name || l);   // 一个窗口里加起来不到 16 行（1/4 窗口）的零星几下只提醒
    out.push(`| ${r.k}（${r.w}） | ${mmss(t)} | ${insName(r.main)}${changed ? ' **换了**' : ''} | ${label} | ${r.others.map(([i, n]) => `${insName(i)}×${n}`).join('、')} |`);
    const where = `${L.name || l} 第 ${r.k} 个窗口（${r.w}，${mmss(r.t0)}）`;
    if (changed && !renamed) {
      const msg = `${where}：主奏从 ${insName(base)} 换成 ${insName(r.main)}，行名还叫“${L.name || l}”`;
      if (drum && isPerc(r.main)) { if (prev !== r.main) warns.push(`${msg}（鼓类：字幕里讲一下换了音色）`); }
      else if (drum) { if (prev !== r.main) errors.push(`${msg}：鼓类行换成的不是打击乐，观众听得出是另一件乐器。给这一行加 场景.LAYER.${l}.rename，并在字幕里讲`); }
      else if (prev !== r.main) errors.push(`${msg}。给这一行加 场景.LAYER.${l}.rename: [[开始秒, 结束秒, '新乐器名']]（引擎会在这一刻换行名），并加一条字幕讲它进来；同一角色的变体写进 sameIns`);
    }
    if ((r.main === base || same.has(r.main)) && renamed && !drum) errors.push(`${where}：实际是基准乐器 ${insName(r.main)}，行名却改成了“${label}”`);
    if (r.main !== base && !same.has(r.main) && !changed && !drum) warns.push(`${where}：这一行这一窗口只有零星几个 ${insName(r.main)}（${r.mainN} 个音），看要不要提`);
    if (!drum) for (const [i, n] of r.others) if (i !== base && !same.has(i) && i !== r.main) warns.push(`${where}：混进 ${insName(i)} ${n} 个音（不是主奏），看要不要在字幕里提`);
    prev = changed ? r.main : null;
  }
  out.push('');
}
// 人声类采样：逐个音查（窗口内同一层同一件乐器只报一次）
{
  const CAPS = EP.CAPTIONS || [], seen = new Set();
  SEQ.forEach((w, k) => {
    for (const e of events[w] || []) {
      if (!isVoice(e.ins)) continue;
      const t = T(k, e.row);
      if (!per[e.layer] || !awake(e.layer, t) || seen.has(`${k}/${e.layer}/${e.ins}`)) continue;
      const label = labelAt(e.layer, t);
      const cap = CAPS.some((c) => t >= c.t0 && t < c.t1 && VOICE_ZH.test(capText(c)));
      if (VOICE_ZH.test(label) || cap) continue;
      seen.add(`${k}/${e.layer}/${e.ins}`);
      errors.push(`${(LAYER[e.layer] || {}).name || e.layer} 第 ${k} 个窗口（${w}，${mmss(t)}）：响了人声采样 ${insName(e.ins)}，行名叫“${label}”，同时的字幕也没提——观众听到人声找不到。rename 成人声名字，或让这时的字幕讲它（带“合唱/人声/唱”）`);
    }
  });
}
const uniq = (a) => [...new Set(a)];
out.splice(2, 0, errors.length ? `**✗ ${errors.length} 处错误**\n\n${errors.map((s) => `- ${s}`).join('\n')}\n` : '**✓ 没有错误**\n', ...(warns.length ? [`提醒：\n\n${uniq(warns).map((s) => `- ${s}`).join('\n')}\n`] : []));
fs.writeFileSync(`${EPD}/工程文件/乐器报告.md`, out.join('\n'));
for (const s of errors) console.log('✗', s);
for (const s of uniq(warns)) console.log('·', s);
console.log(`${errors.length ? '✗' : '✓'} 乐器：${errors.length} 处错误，${uniq(warns).length} 条提醒`);
console.log(`报告：${EPD}/工程文件/乐器报告.md`);
process.exit(errors.length ? 1 : 0);
