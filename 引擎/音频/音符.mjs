// 每个窗口里各层的音符，直接读 pattern 数据，给画面用（音符垫的时间、音高、音量、回声）。
// 输出：<期>/工程文件/audio/events.json {窗口名:[{layer, ch, row, note, name, vol, ins, echo, len}]}
// 回声：曲目.echoChannels 里的声道全算回声；曲目.echoVolBelow 设了的话，音量低于它的音符也算（手写回声常用很低的音量）。
// 用法: node 引擎/音频/音符.mjs <期名>
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Module, CMD } from '../mpt/mpt.mjs';
import { GAME, epDir } from '../../工具/paths.mjs';

const EP = `${epDir(process.argv[2])}/工程文件`;
const { 曲目: MUSIC } = await import(pathToFileURL(`${EP}/episode.js`).href);
const m = new Module(fs.readFileSync(`${GAME}/${MUSIC.file || 'sounds/mainmusic.mo3'}`));
const ECHO_CH = new Set(MUSIC.echoChannels || []);
const EVB = MUSIC.echoVolBelow;   // 数字 = 所有层；{层名: 阈值} = 只对这些层
const echoThr = (layer) => (typeof EVB === 'number' ? EVB : (EVB && EVB[layer]) || 0);
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// 一个音符归哪一层：按层的顺序找第一个包含该声道、且没把这个乐器排除掉的层；层可以用 onlyInstruments 只收某些乐器
function layerOf(ch, ins) {
  const hit = (L) => L.channels.includes(ch) && !(L.muteInstruments && L.muteInstruments.includes(ins)) && !(L.onlyInstruments && !L.onlyInstruments.includes(ins));
  // 层可以由几组 parts 拼成（见 分轨.mjs）
  for (const L of MUSIC.layers) if (L.parts ? L.parts.some(hit) : hit(L)) return L.name;
  return null;
}
// 下一个 order（跟着 Bxx 跳转走），用来算最后几个音的时值
function nextOrder(o) {
  const p = m.orderPattern(o);
  for (let r = m.patternRows(p) - 1; r >= 0; r--) for (let c = 0; c < m.numChannels; c++) {
    const s = m.fmt(p, r, c).trim().split(/\s+/).pop();
    if (/^B[0-9A-F]{2}$/.test(s)) return parseInt(s.slice(1), 16);
  }
  return o + 1;
}

const out = {};
for (const [w, spec] of Object.entries(MUSIC.windows)) {
  const order = spec.order, p = m.orderPattern(order), rows = m.patternRows(p);
  const np = m.orderPattern(nextOrder(order)), nrows = m.patternRows(np);
  const ev = [];
  // 子窗口（spec.row / spec.rows）：只取这一段，行号从 0 算
  const r0 = spec.row || 0, r1 = spec.rows ? Math.min(rows, r0 + spec.rows) : rows;
  for (let c = 0; c < m.numChannels; c++) {
    if ((spec.muteChannels || []).includes(c)) continue;
    const noteAt = (r) => r < rows ? m.cell(p, r, c, CMD.NOTE) : (r - rows < nrows ? m.cell(np, r - rows, c, CMD.NOTE) : 0);
    let lastIns = 0;
    for (let r = 0; r < r1; r++) {
      const n = m.cell(p, r, c, CMD.NOTE);
      const ins = m.cell(p, r, c, CMD.INSTRUMENT) || lastIns;
      if (m.cell(p, r, c, CMD.INSTRUMENT)) lastIns = ins;
      if (r < r0 || !n || n >= 120) continue;
      const vf = m.cell(p, r, c, CMD.VOLUMEFFECT), v = m.cell(p, r, c, CMD.VOLUME);
      const fx = m.fmt(p, r, c).trim().split(/\s+/).pop();
      const delay = /^ED[0-9A-F]$/.test(fx) ? parseInt(fx[2], 16) : 0;
      let end = r + 1;
      while (end < rows + nrows && !noteAt(end)) end++;
      const layer = layerOf(c, ins);
      if (!layer) continue;
      const vol = vf === 1 ? v : 64;
      const echo = ECHO_CH.has(c) || vol < echoThr(layer);
      // spec.rowScale：这个 order 每行比别的 order 短（保龄球 A6 引子每行只有一半长），行号按时间折算
      const rs = spec.rowScale || 1;
      // MUSIC.insTranspose：采样没调准的乐器（实测发声和 tracker 音名差几个半音），音名按实际发声算。只改显示，不改声音
      const nn = n - 1 + ((MUSIC.insTranspose || {})[ins] || 0);
      ev.push({ layer, ch: c, row: (r - r0 + delay / (spec.speed || MUSIC.speed || 2)) * rs, note: nn, name: NAMES[nn % 12] + Math.floor(nn / 12), vol, ins, echo, len: (end - r) * rs });
    }
  }
  ev.sort((a, b) => a.row - b.row || a.ch - b.ch);
  out[w] = ev;
  const byLayer = {};
  for (const e of ev) byLayer[e.layer] = (byLayer[e.layer] || 0) + 1;
  console.log(w, order.toString(16), ev.length, JSON.stringify(byLayer));
}
fs.writeFileSync(`${EP}/audio/events.json`, JSON.stringify(out));
