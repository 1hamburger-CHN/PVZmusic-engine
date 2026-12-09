// 量一段乐曲的精确速度：从某个 order 开始播，逐帧找每个 order 的起点，报每行多少帧、每个窗口多少帧、speed/tempo。
// episode.js 的 曲目.rowFrames、曲目.speed 就填这里量出来的数。
// libopenmpt 每个 tick 取整数采样（48 kHz 下 tick = floor(48000 × 2.5 / tempo) 帧，向下取整），所以每行帧数是整数、各窗口一样长。
// 用法: node 引擎/分析/节拍.mjs <起始order十六进制> [量几个order，默认 4]
import fs from 'node:fs';
import { Module, libopenmpt as M } from '../mpt/mpt.mjs';
import { MO3 } from '../../工具/paths.mjs';

const [, , a, nArg = '4'] = process.argv;
if (!a) { console.log('用法: 节拍.mjs 起始order [个数]'); process.exit(2); }
const m = new Module(fs.readFileSync(MO3));
m.setRepeat(-1);
m.setPosition(parseInt(a, 16), 0);
const lp = M._malloc(4096 * 4), rp = M._malloc(4096 * 4);
let done = 0, lastOrder = m.order, lastStart = 0, rowStart = 0, lastRow = m.row;
const rowLens = new Map();
const want = +nArg;
let seen = 0;
M._openmpt_module_read_float_stereo(m.mod, 48000, 1, lp, rp); done = 1; // 第一帧之后才报出速度
console.log(`起点 order ${a}：speed ${m.speed}，tempo ${m.tempo}，按公式每行 ≈ ${m.speed} × floor(48000×2.5/${m.tempo}) = ${m.speed * Math.floor(120000 / m.tempo)} 帧（以下面实测为准）`);
while (seen < want) {
  const got = M._openmpt_module_read_float_stereo(m.mod, 48000, 1, lp, rp);
  if (!got) break;
  if (m.row !== lastRow || m.order !== lastOrder) { const len = done - rowStart; rowLens.set(len, (rowLens.get(len) || 0) + 1); rowStart = done; lastRow = m.row; }
  if (m.order !== lastOrder) {
    console.log(`order ${lastOrder.toString(16)}（pattern ${m.orderPattern(lastOrder)}）: ${done - lastStart} 帧 = ${((done - lastStart) / 48000).toFixed(4)} 秒  → 接着放 order ${m.order.toString(16)}`);
    lastOrder = m.order; lastStart = done; seen++;
  }
  done += got;
}
console.log('每行帧数（帧数: 出现次数）:', [...rowLens].map(([k, v]) => `${k}:${v}`).join('  '));
M._free(lp); M._free(rp);
