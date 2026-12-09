// 逐 order 逐声道列音符：行:音名(乐器)v音量。用法: node 逐声道.mjs dd eb [声道,声道]
import fs from 'node:fs';
import { Module, CMD } from '../../../引擎/mpt/mpt.mjs';
import { MO3 } from '../../../工具/paths.mjs';
const [a, b, chArg, file] = process.argv.slice(2);
const m = new Module(fs.readFileSync(file || MO3));
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const nn = (n) => NAMES[(n - 1) % 12] + Math.floor((n - 1) / 12);
const chs = chArg ? chArg.split(',').map(Number) : Array.from({ length: 30 }, (_, k) => k);
for (let o = parseInt(a, 16); o <= parseInt(b, 16); o++) {
  const p = m.orderPattern(o), rows = m.patternRows(p);
  console.log(`== order ${o.toString(16)} pattern ${p}`);
  for (const c of chs) {
    const ev = [];
    for (let r = 0; r < rows; r++) {
      const n = m.cell(p, r, c, CMD.NOTE), ins = m.cell(p, r, c, CMD.INSTRUMENT);
      const vol = m.cell(p, r, c, CMD.VOLUME), vfx = m.cell(p, r, c, CMD.VOLUMEFFECT);
      const fx = m.cell(p, r, c, CMD.EFFECT), prm = m.cell(p, r, c, CMD.PARAMETER);
      if (n && n < 120) ev.push(`${r}:${nn(n)}(${ins})${vfx === 1 ? 'v' + vol : ''}`);
      else if (n >= 120) ev.push(`${r}:off`);
      if (fx) ev.push(`${r}:fx${fx}/${prm}`);
    }
    if (ev.length) console.log(`ch${c}: ${ev.join(' ')}`);
  }
}
