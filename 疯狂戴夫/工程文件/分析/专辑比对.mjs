// 原声专辑 Crazy Dave (Intro Theme) 和游戏文件比对：从 order 98 起连续渲染，按 0.5 秒 RMS 包络找最佳偏移和相关
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Module } from '../../../引擎/mpt/mpt.mjs';
import { GAME } from '../../../工具/paths.mjs';
const SR = 8000;
import { fileURLToPath } from 'node:url';
const FF = fileURLToPath(new URL('../../../工具/环境/ffmpeg/ffmpeg.exe', import.meta.url));
const album = execFileSync(FF, ['-v', 'quiet', '-i', '../music/Laura Shigihara - Crazy Dave (Intro Theme)_L.ogg', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
const A = new Float32Array(album.buffer, album.byteOffset, album.length / 4);
const m = new Module(fs.readFileSync(`${GAME}/sounds/mainmusic.mo3`));
m.setRepeat(-1); m.setPosition(0x98, 0);
const r = m.render(SR * 100, SR, null, 1024); m.destroy();
const G = r.L.map((v, i) => (v + r.R[i]) / 2);
const env = (x, hop = SR / 4) => { const o = []; for (let i = 0; i + hop <= x.length; i += hop) { let s = 0; for (let j = 0; j < hop; j++) s += x[i + j] ** 2; o.push(Math.sqrt(s / hop)); } return o; };
const ea = env(A), eg = env(G);
const corr = (a, b) => { const n = Math.min(a.length, b.length); let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n; let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; } return sab / Math.sqrt(saa * sbb); };
let best = [-1, 0];
for (let off = -40; off <= 40; off++) { const c = off >= 0 ? corr(ea.slice(off), eg) : corr(ea, eg.slice(-off)); if (c > best[0]) best = [c, off]; }
console.log('album', (A.length / SR).toFixed(2), 's  最佳偏移', best[1] / 4, 's  相关', best[0].toFixed(3));
// 分段相关：每 8 秒
const off = best[1];
for (let s = 0; s < ea.length; s += 32) { const a = ea.slice(s, s + 32), g = eg.slice(s - off, s - off + 32); if (g.length < 32 || s - off < 0) continue; console.log(`专辑 ${(s / 4).toFixed(0).padStart(4)}s  游戏 ${((s - off) / 4).toFixed(1).padStart(6)}s  相关 ${corr(a, g).toFixed(2)}  响度比 ${(20 * Math.log10(a.reduce((x, y) => x + y) / g.reduce((x, y) => x + y))).toFixed(1)} dB`); }
