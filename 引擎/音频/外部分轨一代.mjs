// 外部分轨 + 一代画面（film.js）：曲子不在 mainmusic.mo3 里（ZomBotany 废稿曲，11-29 起），音频是录音拆出来的分行 wav，
// 音符来自 MIDI，但画面照一代的期（僵王重置）走 film.js，所以窗口还是一代的格式：64 行 = 2 小节，32 行一小节，8 行一拍。
// episode.js：曲目.kind = 'external1'，SEQ 里每个窗口写 'b<起始小节>'（原曲从这一小节起 2 小节，小节从 0 数），'x' = 静音占位。
//   曲目 = { sr: 48000, rowFrames, bpm, offset: 原曲第 0 小节的秒数, stemDir: 相对包根目录, midi: 相对包根目录,
//           layers: [{ name, stem: 'xx.wav', tracks: [MIDI 轨号（从 0 数，含 0 号速度轨）] }] }
// 输出：audio/stems/<层>.f32（片子 0 秒起的连续音频，stems.json continuous）；audio/events.json {窗口名: [{layer, ch, row, note, name, vol, ins, echo, len}]}，
//   ins = MIDI 轨号（rename / 乐器检查按轨区分乐器）。相邻窗口在原曲里也相邻的整段切；段和段之间前段收 10 ms、后段起 3 ms。
// 用法: node 引擎/音频/外部分轨一代.mjs <期名>
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT, FFMPEG, epDir } from '../../工具/paths.mjs';

const EP = `${epDir(process.argv[2])}/工程文件`;
const E = await import(pathToFileURL(`${EP}/episode.js`).href);
const MU = E.曲目, SR = MU.sr || 48000;
const OUT = `${EP}/audio/stems`;
fs.mkdirSync(OUT, { recursive: true });
const BAR_S = 240 / MU.bpm, OFF = MU.offset || 0;
const N = Math.round(E.DURATION * SR);
const barOf = (w) => (w === 'x' ? null : +w.slice(1));
const lenOf = (w) => (E.rowsOf && E.rowsOf[w] ? E.rowsOf[w] / 32 : 2);   // 窗口几小节
const RUNS = [];
E.SEQ.forEach((w, k) => {
  const b = barOf(w), r = RUNS[RUNS.length - 1];
  if (r && b !== null && r.bar !== null && b === r.next) { r.k1 = k + 1; r.next = b + lenOf(w); }
  else RUNS.push({ k0: k, k1: k + 1, bar: b, next: b === null ? null : b + lenOf(w) });
});
for (const [i, r] of RUNS.entries()) {
  r.f0 = i === 0 ? 0 : Math.round(E.T(r.k0) * SR);
  r.f1 = i + 1 < RUNS.length ? Math.round(E.T(r.k1) * SR) : N;
  r.src = r.bar === null ? null : OFF + r.bar * BAR_S - (i === 0 ? E.PRE : 0);
}
console.log('拼接：' + RUNS.map((r) => (r.bar === null ? `静音 → ${(r.f0 / SR).toFixed(2)}–${(r.f1 / SR).toFixed(2)} 秒` : `原曲第 ${r.bar}–${r.next - 1} 小节 → 片子 ${(r.f0 / SR).toFixed(2)}–${(r.f1 / SR).toFixed(2)} 秒`)).join('\n      '));

function decodeRange(file, ss, frames) {
  const pre = Math.min(0, ss), s0 = Math.max(0, ss);
  const r = spawnSync(FFMPEG, ['-v', 'error', '-i', file, '-ss', s0.toFixed(6), '-t', (frames / SR + 0.05).toFixed(6), '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], { maxBuffer: 1 << 30 });
  if (r.status) throw new Error('解码失败 ' + file + ' ' + r.stderr);
  const f = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length >> 2);
  if (!pre) return f;
  const pad = Math.round(-pre * SR) * 2, o = new Float32Array(pad + f.length); o.set(f, pad); return o;
}
function decode(file) {
  const out = new Float32Array(N * 2);
  const fo = Math.round(0.010 * SR), fi = Math.round(0.003 * SR);
  RUNS.forEach((r, i) => {
    if (r.bar === null) return;
    const n = r.f1 - r.f0, f = decodeRange(file, r.src, n);
    for (let k = 0; k < n && 2 * k + 1 < f.length && r.f0 + k < N; k++) {
      let gg = 1;
      if (i > 0 && k < fi) gg *= k / fi;
      if (i + 1 < RUNS.length && n - k <= fo) gg *= (n - k) / fo;
      out[2 * (r.f0 + k)] += f[2 * k] * gg; out[2 * (r.f0 + k) + 1] += f[2 * k + 1] * gg;
    }
  });
  return out;
}
const peakOf = (a) => { let p = 0; for (let i = 0; i < a.length; i++) p = Math.max(p, Math.abs(a[i])); return p; };
const meta = { sr: SR, continuous: true, frames: N, runs: RUNS, layers: {} };
for (const L of MU.layers) {
  const a = decode(`${ROOT}/${MU.stemDir}/${L.stem}`);
  fs.writeFileSync(`${OUT}/${L.name}.f32`, Buffer.from(a.buffer));
  let ss = 0; for (let i = 0; i < a.length; i++) ss += a[i] * a[i];
  meta.layers[L.name] = { peak: peakOf(a), rmsDb: 20 * Math.log10(Math.sqrt(ss / a.length) + 1e-12) };
  console.log(`${L.name.padEnd(6)} 峰值 ${meta.layers[L.name].peak.toFixed(3)}  RMS ${meta.layers[L.name].rmsDb.toFixed(1)} dBFS`);
}
fs.writeFileSync(`${OUT}/stems.json`, JSON.stringify(meta, null, 1));

// ---------------------------------------------------------------- MIDI → 一代 events
function readMidi(buf) {
  let p = 0;
  const u32 = () => { const v = buf.readUInt32BE(p); p += 4; return v; }, u16 = () => { const v = buf.readUInt16BE(p); p += 2; return v; };
  const vlq = () => { let v = 0, b; do { b = buf[p++]; v = (v << 7) | (b & 127); } while (b & 128); return v; };
  p = 4; const hl = u32(); u16(); const ntr = u16(), div = u16(); p = 8 + hl;
  const tracks = [];
  for (let k = 0; k < ntr; k++) {
    while (buf.toString('latin1', p, p + 4) !== 'MTrk') p += 8 + buf.readUInt32BE(p + 4);
    p += 4; const len = u32(), end = p + len;
    const tr = { name: '', notes: [] }, open = new Map();
    let tick = 0, run = 0;
    while (p < end) {
      tick += vlq();
      let st = buf[p];
      if (st & 128) { p++; if (st < 0xf0) run = st; } else st = run;
      if (st === 0xff) { const type = buf[p++], l = vlq(); if (type === 3) tr.name = buf.toString('utf8', p, p + l); p += l; }
      else if (st === 0xf0 || st === 0xf7) p += vlq();
      else {
        const hi = st & 0xf0, ch = st & 15, a = buf[p++], b = (hi === 0xc0 || hi === 0xd0) ? 0 : buf[p++];
        if (hi === 0x90 && b > 0) { const o = open.get(ch * 128 + a); if (o) tr.notes.push({ on: o[0], off: tick, ch, key: a, vel: o[3] }); open.set(ch * 128 + a, [tick, ch, a, b]); }
        else if (hi === 0x80 || (hi === 0x90 && b === 0)) { const o = open.get(ch * 128 + a); if (o) { tr.notes.push({ on: o[0], off: tick, ch, key: a, vel: o[3] }); open.delete(ch * 128 + a); } }
      }
    }
    for (const o of open.values()) tr.notes.push({ on: o[0], off: o[0] + div, ch: o[1], key: o[2], vel: o[3] });
    p = end; tracks.push(tr);
  }
  return { div, tracks };
}
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const mid = readMidi(fs.readFileSync(`${ROOT}/${MU.midi}`));
const TB = mid.div * 4, TR = TB / 32;
const names = new Set([...E.SEQ, ...(E.混音 && E.混音.pre ? [E.混音.pre] : [])]);
const events = {};
const used = new Set();
for (const w of names) {
  events[w] = [];
  const b = barOf(w); if (b === null) continue;
  const t0 = b * TB, t1 = (b + lenOf(w)) * TB;
  for (const L of MU.layers) for (const ti of L.tracks) {
    used.add(ti);
    for (const n of mid.tracks[ti].notes) {
      if (n.on < t0 || n.on >= t1) continue;
      events[w].push({ layer: L.name, ch: n.ch, row: (n.on - t0) / TR, note: n.key, name: NAMES[n.key % 12] + (Math.floor(n.key / 12) - 1), vol: Math.round(n.vel / 127 * 64), ins: ti, echo: false, len: (n.off - n.on) / TR });
    }
  }
  events[w].sort((a, c) => a.row - c.row || a.ch - c.ch || a.note - c.note);
}
const unused = mid.tracks.map((t, i) => [t, i]).filter(([t, i]) => t.notes.length && !used.has(i)).map(([t, i]) => `${i}:${t.name}(${t.notes.length})`);
if (unused.length) console.log('MIDI 里没进任何一行的轨：', unused.join(' '));
for (const w of names) { const by = {}; for (const e of events[w]) by[e.layer] = (by[e.layer] || 0) + 1; console.log(w, events[w].length, JSON.stringify(by)); }
fs.writeFileSync(`${EP}/audio/events.json`, JSON.stringify(events));
console.log(`${(N / SR).toFixed(2)} 秒，${N} 帧`);
