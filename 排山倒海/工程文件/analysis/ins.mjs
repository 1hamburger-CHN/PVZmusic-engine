// 每个 order 里每个声道用了哪些乐器（乐器号:音符数），含沿用上一个乐器的音
import fs from 'node:fs';
import { Module, CMD } from '../../../引擎/mpt/mpt.mjs';
import { MO3 } from '../../../工具/paths.mjs';
const m = new Module(fs.readFileSync(MO3));
const [a, b] = process.argv.slice(2).map((x) => parseInt(x, 16));
for (let c = 0; c < 20; c++) {
  const line = [];
  let last = 0;
  for (let o = a; o <= b; o++) {
    const p = m.orderPattern(o), rows = m.patternRows(p), cnt = {};
    for (let r = 0; r < rows; r++) { const n = m.cell(p, r, c, CMD.NOTE), i = m.cell(p, r, c, CMD.INSTRUMENT); if (i) last = i; if (n && n < 120) cnt[last] = (cnt[last] || 0) + 1; }
    line.push(o.toString(16) + '{' + Object.entries(cnt).map(([k, v]) => k + ':' + v).join(',') + '}');
  }
  console.log('ch' + c, line.join(' '));
}
