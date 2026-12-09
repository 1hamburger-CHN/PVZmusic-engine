// 按小节（32 行）列出各组声道的音符：行号:音名(乐器号)，· 表示音量 < 16 的弱音（常是手写回声）。
// 用法: node 引擎/分析/小节.mjs <起始order> <结束order> 组名=声道,声道 组名=声道... [--rows=32] [--file=mo3]
import fs from 'node:fs';
import { Module, CMD } from '../mpt/mpt.mjs';
import { MO3 } from '../../工具/paths.mjs';

const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const pos = args.filter((a) => !a.startsWith('--'));
const [a, b, ...groupArgs] = pos;
const m = new Module(fs.readFileSync(opt.file || MO3));
const o0 = parseInt(a, 16), o1 = parseInt(b, 16), BAR = +(opt.rows || 32);
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const nn = (n) => NAMES[(n - 1) % 12] + Math.floor((n - 1) / 12);
const groups = groupArgs.map((g) => { const [k, v] = g.split('='); return [k, v.split(',').map(Number)]; });
for (let o = o0; o <= o1; o++) {
  const p = m.orderPattern(o), rows = m.patternRows(p);
  for (let bar = 0; bar * BAR < rows; bar++) {
    const line = [`${o.toString(16)}.${bar}`];
    for (const [g, chs] of groups) {
      const ev = [];
      for (let r = bar * BAR; r < Math.min(rows, bar * BAR + BAR); r++) for (const c of chs) {
        const n = m.cell(p, r, c, CMD.NOTE), ins = m.cell(p, r, c, CMD.INSTRUMENT);
        const vol = m.cell(p, r, c, CMD.VOLUME), vfx = m.cell(p, r, c, CMD.VOLUMEFFECT);
        if (n && n < 120) ev.push(`${r % BAR}:${nn(n)}${ins ? '(' + ins + ')' : ''}${vfx === 1 && vol < 16 ? '·' : ''}`);
      }
      if (ev.length) line.push(`${g}[${ev.join(' ')}]`);
    }
    console.log(line.join('  '));
  }
}
