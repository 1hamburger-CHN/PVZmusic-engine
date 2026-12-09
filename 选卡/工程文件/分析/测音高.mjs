// 钢琴（乐器 1）和弦乐（乐器 5 strings - e4）实际音高：单声道渲染，按音切段，谐波积谱找基频，和 tracker 音名对比
import fs from 'node:fs';
import { Module } from '../../../引擎/mpt/mpt.mjs';
import { GAME } from '../../../工具/paths.mjs';
const SR = 48000, ROW = 3600, NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function fftMag(x) { const n = 1 << Math.ceil(Math.log2(x.length)) + 2; const re = new Float64Array(n), im = new Float64Array(n); x.forEach((v, i) => re[i] = v * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / x.length))); for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } } for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + len / 2; const vr = re[q] * c - im[q] * s, vi = re[q] * s + im[q] * c; re[q] = re[p] - vr; im[q] = im[p] - vi; re[p] += vr; im[p] += vi; } } return { mag: Array.from({ length: n / 2 }, (_, k) => Math.hypot(re[k], im[k])), n }; }
// [声道, 起始行, 段长(行), tracker 音名]
for (const [ch, r0, len, tr] of [[0, 0, 12, 'E4'], [0, 12, 12, 'B4'], [0, 24, 12, 'B3'], [1, 12, 24, 'G4'], [3, 16, 8, 'G6'], [3, 24, 16, 'B6'], [8, 0, 36, 'B6(弦)'], [9, 36, 12, 'E7(弦)']]) {
  const m = new Module(fs.readFileSync(`${GAME}/sounds/mainmusic.mo3`));
  for (let c = 0; c < 30; c++) m.mute(c, c !== ch);
  m.setPosition(0x7b, 0);
  const r = m.render(ROW * 48, SR, null, 1024); m.destroy();
  const x = r.L.map((v, i) => v + r.R[i]);
  const seg = x.slice(r0 * ROW + 600, (r0 + len) * ROW - 200);
  const { mag, n } = fftMag(seg); const hz = (b) => b * SR / n;
  let best = [0, 0];
  for (let b = Math.ceil(30 * n / SR); hz(b) < 4200; b++) { let p = 1; for (let h = 1; h <= 4; h++) p *= (mag[b * h] || 0) + 1e-9; if (p > best[0]) best = [p, b]; }
  const f = hz(best[1]), nn = Math.round(69 + 12 * Math.log2(f / 440));
  console.log(`声道 ${ch} 行 ${r0}: tracker ${tr} → 实测 ${f.toFixed(1)} Hz = ${NAMES[(nn % 12 + 12) % 12]}${Math.floor(nn / 12) - 1}`);
}
