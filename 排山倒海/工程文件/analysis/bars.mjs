// 每小节（32 行）每个声道的音符数，看编排怎么走。用法: node bars.mjs d4 db
import fs from 'node:fs';
import { Module, CMD } from '../../../引擎/mpt/mpt.mjs';
import { MO3 } from '../../../工具/paths.mjs';
const m = new Module(fs.readFileSync(MO3));
const [a, b] = process.argv.slice(2).map((x) => parseInt(x, 16));
const CH = [...Array(20).keys()];
console.log('bar     ' + CH.map((c) => String(c).padStart(3)).join(''));
for (let o = a; o <= b; o++) {
  const p = m.orderPattern(o), rows = m.patternRows(p);
  for (let bar = 0; bar * 32 < rows; bar++) {
    const cnt = CH.map((c) => { let n = 0; for (let r = bar * 32; r < bar * 32 + 32; r++) { const x = m.cell(p, r, c, CMD.NOTE); if (x && x < 120) n++; } return n; });
    console.log(`${o.toString(16)}.${bar}   ` + cnt.map((n) => (n ? String(n) : '.').padStart(3)).join(''));
  }
}
