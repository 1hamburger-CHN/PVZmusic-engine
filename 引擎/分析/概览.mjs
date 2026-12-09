// 一段乐曲的总览：每个 order 的 pattern、行数、起始秒、行长，以及每个声道在每个 order 里的音符数和乐器。
// 用法: node 引擎/分析/概览.mjs <起始order十六进制> <结束order十六进制> [mo3文件]
import fs from 'node:fs';
import { Module, CMD } from '../mpt/mpt.mjs';
import { MO3 } from '../../工具/paths.mjs';

const [, , a, b, file = MO3] = process.argv;
if (!a || !b) { console.log('用法: 概览.mjs 起始order 结束order [mo3]'); process.exit(2); }
const m = new Module(fs.readFileSync(file));
const o0 = parseInt(a, 16), o1 = parseInt(b, 16);
console.log('order  pat rows   起始秒   时长   行长ms');
for (let o = o0; o <= o1; o++) {
  const p = m.orderPattern(o), rows = m.patternRows(p);
  const t0 = m.timeAt(o, 0), t1 = o < m.numOrders - 1 ? m.timeAt(o + 1, 0) : NaN;
  const d = t1 - t0;
  console.log(`${o.toString(16).padStart(5)} ${String(p).padStart(4)} ${String(rows).padStart(4)} ${t0.toFixed(3).padStart(8)} ${d.toFixed(3).padStart(6)} ${(1000 * d / rows).toFixed(2).padStart(8)}`);
}
const nc = m.numChannels;
console.log('\n声道  ' + [...Array(o1 - o0 + 1)].map((_, i) => (o0 + i).toString(16).padStart(3)).join(''));
for (let c = 0; c < nc; c++) {
  const cells = [], ins = new Map();
  let any = false;
  for (let o = o0; o <= o1; o++) {
    const p = m.orderPattern(o);
    let n = 0, last = 0;
    for (let r = 0; r < m.patternRows(p); r++) {
      const note = m.cell(p, r, c, CMD.NOTE), i = m.cell(p, r, c, CMD.INSTRUMENT) || last;
      if (m.cell(p, r, c, CMD.INSTRUMENT)) last = i;
      if (note && note < 120) { n++; ins.set(i, (ins.get(i) || 0) + 1); }
    }
    if (n) any = true;
    cells.push(n ? String(n).padStart(3) : '  .');
  }
  if (any) console.log(`ch${String(c).padStart(2)}  ${cells.join('')}  ${[...ins].map(([i, k]) => `${i}:${m.instrumentName(i - 1)}(${k})`).join(', ')}`);
}
