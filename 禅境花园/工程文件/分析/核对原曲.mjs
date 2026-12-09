// 成片配乐和原曲直接渲染逐窗口比对：成片窗口 9–12（EA EB DD EB）全开时，应和原曲 EA→EB→DD 连续放一模一样（只差响度增益）
import fs from 'node:fs';
import { Module } from '../../../引擎/mpt/mpt.mjs';
import { GAME } from '../../../工具/paths.mjs';
import { readF32Stereo } from '../../../引擎/音频/dsp.mjs';
import { execFileSync } from 'node:child_process';
const SR = 48000;
const E = await import('../episode.js');
const wav = (process.env.SCORE_WAV || '禅境花园/工程文件/audio/score_master.wav');
const raw = execFileSync((process.env.FFMPEG_PATH || 'ffmpeg'), ['-v', 'quiet', '-i', wav, '-ac', '1', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
const F = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
const m = new Module(fs.readFileSync(`${GAME}/sounds/mainmusic.mo3`));
m.setRepeat(-1); m.setPosition(0xea, 0);
const r = m.render(SR * 16, SR, null, 1024); m.destroy();
const G = r.L.map((v, i) => (v + r.R[i]) / 2);
const corr = (a, b) => { let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < a.length; i++) { sab += a[i] * b[i]; saa += a[i] ** 2; sbb += b[i] ** 2; } return sab / Math.sqrt(saa * sbb); };
const f0 = Math.round(E.T(9) * SR);
for (let k = 0; k < 6; k++) {
  const n = SR * 2, a = F.subarray(f0 + k * n, f0 + (k + 1) * n), b = G.slice(k * n, (k + 1) * n);
  let best = [-2, 0]; for (const lag of [-480, -48, -1, 0, 1, 48, 480]) { const bb = G.slice(k * n + lag, (k + 1) * n + lag); const c = corr(a, bb); if (c > best[0]) best = [c, lag]; }
  console.log(`成片 ${(E.T(9) + 2 * k).toFixed(1)}–${(E.T(9) + 2 * k + 2).toFixed(1)} s vs 原曲 EA 起 ${2 * k}–${2 * k + 2} s：波形相关 ${best[0].toFixed(4)}（错位 ${best[1]} 采样）`);
}
