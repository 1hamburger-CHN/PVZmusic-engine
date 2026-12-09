// 单独渲染某声道/乐器的一个音，FFT 找基频，和 tracker 音名对比（采样名带音名的乐器可能没调准）
import fs from 'node:fs';
import { Module } from '../../../引擎/mpt/mpt.mjs';
import { GAME } from '../../../工具/paths.mjs';
const SR = 48000;
const cases = [ // [名, 声道, order, 行, tracker 音名]
  ['贝斯 resobass', 14, 0x9a, 0, 'C5'], ['贝斯 resobass', 14, 0x9a, 8, 'D#5'], ['贝斯 resobass', 14, 0x9a, 16, 'F5'],
  ['正弦 sinewaveg3', 0, 0x98, 0, 'G4'], ['正弦 sinewaveg3', 0, 0x98, 16, 'F5'],
  ['拨弦 pizz', 2, 0x98, 0, 'A#6'], ['竖琴', 4, 0x98, 0, 'C#7'], ['人声 vox', 7, 0x98, 128 + 3 * 32 + 27 - 128, 'A#6'],
  ['风琴', 9, 0x9a, 0, 'D6/G6'], ['钢琴', 2, 0x9a, 0, 'G6'],
];
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
for (const [nm, ch, ord, row, tn] of cases) {
  const m = new Module(fs.readFileSync(`${GAME}/sounds/mainmusic.mo3`));
  for (let c = 0; c < 32; c++) m.mute(c, c !== ch);
  m.setPosition(ord, row);
  const r = m.render(Math.round(SR * 0.6), SR, null, 1024); m.destroy();
  const x = r.L.map((v, i) => v + r.R[i]).slice(Math.round(SR * 0.03));
  // 自相关找基频（50–2000 Hz）
  const N = Math.min(x.length, 16384); let best = [0, 0];
  for (let lag = Math.floor(SR / 2000); lag < SR / 40; lag++) { let s = 0; for (let i = 0; i + lag < N; i++) s += x[i] * x[i + lag]; if (s > best[0]) best = [s, lag]; }
  const f = SR / best[1]; const midi = 69 + 12 * Math.log2(f / 440); const n = Math.round(midi);
  console.log(`${nm.padEnd(16)} ord ${ord.toString(16)} 行 ${row}  tracker ${tn.padEnd(6)} 实测 ${f.toFixed(1)} Hz ≈ ${NAMES[(n % 12 + 12) % 12]}${Math.floor(n / 12) - 1} (偏 ${((midi - n) * 100).toFixed(0)} 音分)`);
}
