// 找一段乐曲里能反复循环的 2~4 个 pattern（每一步衔接都是原曲里本来就有的，包括 Bxx 跳转），
// 并给出每个窗口该用哪个 order（它在原曲里的前一个 pattern 正好是循环里的前一个）。
// 拆解视频用这样的循环做“副歌”，拼接处不会有假衔接。找不到就只能按原曲顺序一路往下走。
// 用法: node 引擎/分析/循环.mjs <起始order> <结束order>
import fs from 'node:fs';
import { Module, CMD } from '../mpt/mpt.mjs';
import { MO3 } from '../../工具/paths.mjs';

const [, , a, b] = process.argv;
if (!a || !b) { console.log('用法: 循环.mjs 起始order 结束order'); process.exit(2); }
const m = new Module(fs.readFileSync(MO3));
const o0 = parseInt(a, 16), o1 = parseInt(b, 16);
// 原曲的走向：有 Bxx 就跳，否则下一个 order
function next(o) {
  const p = m.orderPattern(o);
  for (let r = 0; r < m.patternRows(p); r++) for (let c = 0; c < m.numChannels; c++) {
    const s = m.fmt(p, r, c).trim().split(/\s+/).pop();
    if (/^B[0-9A-F]{2}$/.test(s)) return parseInt(s.slice(1), 16);
  }
  return o + 1;
}
const pat = (o) => m.orderPattern(o);
// 边：pattern p → q，记下“q 这个窗口用哪个 order（它的前一个是 p）”
const edges = new Map();
for (let o = o0; o <= o1; o++) {
  const n = next(o);
  if (n < o0 || n > o1) continue;
  const k = `${pat(o)}>${pat(n)}`;
  if (!edges.has(k)) edges.set(k, n);
}
const succ = new Map();
for (const k of edges.keys()) { const [p, q] = k.split('>').map(Number); if (!succ.has(p)) succ.set(p, []); succ.get(p).push(q); }
const act = (p) => {
  const s = [];
  for (let c = 0; c < m.numChannels; c++) { let n = 0; for (let r = 0; r < m.patternRows(p); r++) { const x = m.cell(p, r, c, CMD.NOTE); if (x && x < 120) n++; } if (n) s.push(`${c}:${n}`); }
  return s.join(' ');
};
const found = new Set();
let count = 0;
for (const start of succ.keys()) {
  const stack = [[start]];
  while (stack.length) {
    const path = stack.pop();
    for (const q of succ.get(path[path.length - 1]) || []) {
      if (q === start && path.length >= 1) {
        const key = [...path].sort((x, y) => x - y).join(',') + '|' + path.length;
        if (found.has(key)) continue;
        found.add(key); count++;
        const wins = path.map((p, i) => edges.get(`${path[(i - 1 + path.length) % path.length]}>${p}`));
        console.log(`${path.length} 段循环：pattern ${path.join(' → ')} → ${start}`);
        path.forEach((p, i) => console.log(`   窗口 order ${wins[i].toString(16)}（pattern ${p}）声道: ${act(p)}`));
      } else if (path.length < 4 && !path.includes(q)) stack.push([...path, q]);
    }
  }
}
if (!count) console.log('没有 4 段以内的循环：只能按原曲顺序走（每个窗口的前一个就是原曲里的前一个 order）。');
