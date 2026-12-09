// 专辑 vs 游戏（从 order 98 起渲染）：每 0.25 秒算 48 个对数频带能量，逐 4 秒比余弦相似度；对照组 = 游戏错开 17.47 秒（下一个 pattern）
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Module } from '../../../引擎/mpt/mpt.mjs';
import { GAME } from '../../../工具/paths.mjs';
const SR = 16000, N = 2048, HOP = 4000;
const FF = fileURLToPath(new URL('../../../工具/环境/ffmpeg/ffmpeg.exe', import.meta.url));
const buf = execFileSync(FF, ['-v', 'quiet', '-i', '../music/Laura Shigihara - Crazy Dave (Intro Theme)_L.ogg', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
const A = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
const m = new Module(fs.readFileSync(`${GAME}/sounds/mainmusic.mo3`)); m.setRepeat(-1); m.setPosition(0x98, 0);
const r = m.render(SR * 110, SR, null, 1024); m.destroy();
const G = r.L.map((v, i) => (v + r.R[i]) / 2);
function spec(x) { const out = []; for (let s = 0; s + N <= x.length; s += HOP) { const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = x[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); fft(re, im); const b = new Float64Array(48); for (let k = 2; k < N / 2; k++) { const f = k * SR / N; const j = Math.floor(48 * Math.log(f / 15) / Math.log(7900 / 15)); if (j >= 0 && j < 48) b[j] += re[k] ** 2 + im[k] ** 2; } out.push(b.map((v) => Math.log10(v + 1e-9))); } return out; }
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } } for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); const ur = re[i + k], ui = im[i + k]; const vr = re[i + k + len / 2] * c - im[i + k + len / 2] * s, vi = re[i + k + len / 2] * s + im[i + k + len / 2] * c; re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi; } } }
const SA = spec(A), SG = spec(G);
const corr = (a, b) => { const x = a.flatMap((v) => [...v]), y = b.flatMap((v) => [...v]); const n = x.length; const mx = x.reduce((p, q) => p + q) / n, my = y.reduce((p, q) => p + q) / n; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; } return sxy / Math.sqrt(sxx * syy); };
const P = Math.round(17.4667 * SR / HOP);
for (let s = 0; s + 16 <= SA.length; s += 16) { const a = SA.slice(s, s + 16); const same = corr(a, SG.slice(s, s + 16)); const other = SG.length >= s + P + 16 ? corr(a, SG.slice(s + P, s + P + 16)) : NaN; console.log(`${(s * HOP / SR).toFixed(0).padStart(3)}s  同位置 ${same.toFixed(2)}  错开一个pattern ${other.toFixed(2)}`); }
