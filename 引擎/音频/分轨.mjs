// 把一期要用的“窗口”（每个窗口 = 原曲的一个 order，通常 2 小节）按层渲染出来。
// 每个窗口都从原曲里它前面几个 order 开始连续播放再切出来，所以尾音是真的；切点精确到采样
// （libopenmpt 每个 tick 取整数采样，窗口边界用逐帧读取定位）。
// 输出：<期>/工程文件/audio/stems/<层>.f32（交错立体声 float32，窗口按 曲目.windows 的顺序首尾相接）+ stems.json
// 用法: node 引擎/音频/分轨.mjs <期名>
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Module, libopenmpt as M, writeWav } from '../mpt/mpt.mjs';
import { GAME, epDir } from '../../工具/paths.mjs';

const EP = `${epDir(process.argv[2])}/工程文件`;
const { 曲目: MUSIC } = await import(pathToFileURL(`${EP}/episode.js`).href);
const SR = MUSIC.sr || 48000;
const OUT = `${EP}/audio/stems`;
fs.mkdirSync(OUT, { recursive: true });
const data = fs.readFileSync(`${GAME}/${MUSIC.file || 'sounds/mainmusic.mo3'}`);

// 找每个窗口的精确起止帧（相对于开始播放的 order）
function locate(win) {
  const m = new Module(data);
  m.setRepeat(-1);
  const from = win.from ?? Math.max(0, win.order - (MUSIC.preRoll ?? 2));
  m.setPosition(from, 0);
  const lp = M._malloc(4096 * 4), rp = M._malloc(4096 * 4);
  const breakRows = (p) => { // 这一行之后可能换 order：最后一行，或有 Bxx/Dxx
    const s = new Set([m.patternRows(p) - 1]);
    for (let r = 0; r < m.patternRows(p); r++) for (let c = 0; c < m.numChannels; c++) if (/[BD][0-9A-F]{2}\s*$/.test(m.fmt(p, r, c))) s.add(r);
    return s;
  };
  const cache = new Map();
  let done = 0, start = -1, end = -1, seen = 0;
  const prevOrders = [];
  // 子窗口：row = 从这个 order 的第几行开始，rows = 取几行（不写 = 到这个 order 结束）
  const r0 = win.row || 0, r1 = win.rows ? r0 + win.rows : Infinity;
  if (from === win.order && r0 === 0) start = 0;
  const limit = SR * 60 * 4;
  while (done < limit) {
    const o = m.order, r = m.row, p = m.orderPattern(o);
    if (!cache.has(p)) cache.set(p, breakRows(p));
    const edge = o === win.order && (r + 1 === r0 || r === r0 || r + 1 === r1 || r === r1);
    const near = edge || cache.get(p).has(r) || cache.get(p).has(r + 1);
    const got = M._openmpt_module_read_float_stereo(m.mod, SR, near ? 1 : 64, lp, rp);
    if (!got) break;
    // 跳回同一个 order（选卡 7B 末行 B7B）：order 号不变、行号变小，也算换了一遍 order。只认跳转行，E6x 之类的行内循环不算
    const selfJump = m.order === o && m.row < r && cache.get(p).has(r);
    const changed = m.order !== o || selfJump;
    if (changed) prevOrders.push(o);
    const enteredOrder = changed && m.order === win.order;
    if (start < 0 && m.order === win.order && m.row === r0 && (enteredOrder || (r0 > 0 && r !== r0))) {
      if (seen++ === (win.occurrence || 0)) start = done;
    } else if (start >= 0 && (changed || (m.order === win.order && m.row === r1 && r !== r1))) { end = done; break; }
    done += got;
  }
  M._free(lp); M._free(rp); m.destroy();
  if (start < 0 || end < 0) throw new Error(`窗口 order ${win.order.toString(16)} 没找到`);
  const before = prevOrders[prevOrders.indexOf(win.order) - 1];
  return { from, start, end, frames: end - start, prevOrder: before };
}

// muteChannels：这个窗口里额外静音的声道（白天重放“平时那一版”：鼓文件和 hihats 文件的声道 24–27 音量是 0）
// layer.parts = [{ channels, onlyInstruments?, muteInstruments? }, ...]：一行由几组“声道 × 乐器”拼成（屋顶重置版：
// 同一个乐器在不同声道里分属两行，比如声道 10–11 的拨弦跟钢琴齐奏、归旋律行）。分别渲染再相加。
function renderLayer(layer, from, frames, muteChannels = [], fromRow = null) {
  if (layer.parts) {
    let acc = null;
    for (const p of layer.parts) {
      const r = renderLayer(p, from, frames, muteChannels, fromRow);
      if (!acc) acc = r; else for (let i = 0; i < r.L.length; i++) { acc.L[i] += r.L[i]; acc.R[i] += r.R[i]; }
    }
    return acc;
  }
  const m = new Module(data);
  m.setRepeat(-1);
  for (let c = 0; c < m.numChannels; c++) m.mute(c, (layer.channels ? !layer.channels.includes(c) : false) || muteChannels.includes(c));
  for (const i of layer.muteInstruments || []) m.muteInstrument(i - 1, true);
  if (layer.onlyInstruments) for (let i = 1; i <= m.numInstruments; i++) if (!layer.onlyInstruments.includes(i)) m.muteInstrument(i - 1, true);
  m.setPosition(from, fromRow ?? 0);
  // 冷启动（fromRow 给了值，见下面 cold）：libopenmpt 跳到小节中间时会把之前还按着的音补回来（seek.sync_samples 关不掉），
  // 所以跳过去之后、播第一帧之前，把所有声道（含 NNA 后台声道）上的音掐掉；这一小节第一行的音在第一帧才触发，不受影响
  if (fromRow !== null) for (let c = 0; c < 256; c++) m.fn.stop_note(m.ext, c);
  // 分块大小会让浮点求和顺序有 1e-6 量级的差别（听不出）；屋顶用 750 才能和第 17 期原工程逐字节相同
  const r = m.render(frames, SR, null, MUSIC.renderBlock || 1024);
  m.destroy();
  return r;
}

const names = Object.keys(MUSIC.windows);
const wins = names.map((n) => ({ name: n, ...MUSIC.windows[n], ...locate(MUSIC.windows[n]) }));
for (const w of wins) console.log(`窗口 ${w.name.padEnd(3)} order ${w.order.toString(16)}  从 ${w.from.toString(16)} 开始播  前一个 order ${w.prevOrder?.toString(16)}  ${w.frames} 帧 (${(w.frames / SR).toFixed(4)} s)`);
const layers = [...MUSIC.layers, { name: 'full' }];
const meta = { sr: SR, windows: wins.map((w) => ({ name: w.name, order: w.order, from: w.from, prevOrder: w.prevOrder, frames: w.frames, offset: 0 })), layers: {} };
let off = 0;
for (const w of meta.windows) { w.offset = off; off += w.frames; }
const total = off;
const sum = { L: new Float32Array(total), R: new Float32Array(total) };
let full = null;
// 窗口.cold = [层...]（可选，选卡 11-25 用户：“声道开的时候，弦乐已经响了半个音”）：这些层在这个窗口里从窗口第一行冷启动渲染，
// 前面小节起的音（长音的后半截、钢琴的余音）不带进来——层醒来的那一小节用，醒来前没弹过的音不该先响。
// 完整混音也换成这一份（减去普通渲染、加上冷启动），所以“各层相加 vs 完整混音”照样要对上。
const coldFix = wins.map((w) => ({ L: new Float32Array(w.frames), R: new Float32Array(w.frames) }));
for (const layer of layers) {
  const out = new Float32Array(total * 2);
  let peak = 0, ss = 0;
  wins.forEach((w, k) => {
    let r = renderLayer(layer, w.from, w.end, w.muteChannels), s0 = w.start;
    if ((w.cold || []).includes(layer.name)) {
      const c = renderLayer(layer, w.order, w.frames, w.muteChannels, w.row || 0);
      for (let i = 0; i < w.frames; i++) { coldFix[k].L[i] += c.L[i] - r.L[s0 + i]; coldFix[k].R[i] += c.R[i] - r.R[s0 + i]; }
      r = c; s0 = 0;
    }
    if (layer.name === 'full') { r = { L: r.L.slice(), R: r.R.slice() }; for (let i = 0; i < w.frames; i++) { r.L[s0 + i] += coldFix[k].L[i]; r.R[s0 + i] += coldFix[k].R[i]; } }
    const o = meta.windows[k].offset;
    for (let i = 0; i < w.frames; i++) {
      const l = r.L[s0 + i], rr = r.R[s0 + i];
      out[2 * (o + i)] = l; out[2 * (o + i) + 1] = rr;
      peak = Math.max(peak, Math.abs(l), Math.abs(rr)); ss += l * l + rr * rr;
      if (layer.name !== 'full') { sum.L[o + i] += l; sum.R[o + i] += rr; }
    }
  });
  if (layer.name === 'full') full = out;
  fs.writeFileSync(`${OUT}/${layer.name}.f32`, Buffer.from(out.buffer));
  const rmsDb = 20 * Math.log10(Math.sqrt(ss / out.length) + 1e-12);
  meta.layers[layer.name] = { peak, rmsDb };
  console.log(`${layer.name.padEnd(8)} 峰值 ${peak.toFixed(3)}  RMS ${rmsDb.toFixed(1)} dBFS`);
}
let maxDiff = 0;
for (let i = 0; i < total; i++) maxDiff = Math.max(maxDiff, Math.abs(sum.L[i] - full[2 * i]), Math.abs(sum.R[i] - full[2 * i + 1]));
meta.sumVsFullMaxDiff = maxDiff;
console.log(`各层相加 vs 完整混音：最大差 ${maxDiff.toExponential(2)}${maxDiff > 1e-4 ? '  ← 有声道没分到任何层，或被两层重复计入' : ''}`);
fs.writeFileSync(`${OUT}/stems.json`, JSON.stringify(meta, null, 1));
// 试听用：全部窗口按顺序拼起来的完整混音
const L = new Float32Array(total), R = new Float32Array(total);
for (let i = 0; i < total; i++) { L[i] = full[2 * i]; R[i] = full[2 * i + 1]; }
writeWav(`${OUT}/full_windows.wav`, L, R, SR, fs);
