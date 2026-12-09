// 乐理检查：定调、按调拼音名、核对字幕里的音名。出片会自动先跑它，有错就停。
// 用法: 工具/环境/node/node.exe 工具/乐理.mjs <期名>
// 输出: <期>/工程文件/乐理报告.md —— 写明的调 vs 按音高统计估出的调、每个音级的写法和身份、
//       每个调外音在哪里出现（前后音）、每条字幕这一窗口里这一层实际弹了哪些音（核对“半音往上爬”“隔三个全音”这类说法用）。
// 错误（退出码 1）：没写 调；写的调和估出的调调号不同；字幕/blueNote 里的音名在那段时间这一层没弹，或用了 # / b 而不是 ♯ / ♭。
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { epDir } from './paths.mjs';
import { parseKey, spellEvents, detectKey, sameSignature, captionNotes, isRawSpelling, SHARP, FLAT } from '../引擎/画面/乐理.js';

const ep = process.argv[2];
if (!ep) { console.log('用法: 乐理.mjs 期名'); process.exit(2); }
const EPD = epDir(ep);
const EP = await import(pathToFileURL(`${EPD}/工程文件/episode.js`).href);
const errors = [], warns = [], out = [];
const err = (s) => { errors.push(s); }, warn = (s) => { warns.push(s); };

if (!EP.调 || !EP.调.key) {
  console.log(`✗ ${ep}/工程文件/episode.js 没写 调。先定调再写字幕，例如：\n  export const 调 = { key: 'C minor' };   // 关系大小调都行，写听感上的主音\n然后再跑一次（它会告诉你按音高统计估出来的是什么调）。`);
  process.exit(1);
}
const key = parseKey(EP.调.key);
const override = EP.调.拼写 || {};
const SC = EP.场景 || {};
const DRUM_PADS = new Set(['hat', 'kick', 'snare', 'scratch', 'drum']);
const isDrum = (l) => { const L = SC.LAYER && SC.LAYER[l]; return !L || (L.drum ?? DRUM_PADS.has(L.pad)); };
const events = JSON.parse(fs.readFileSync(`${EPD}/工程文件/audio/events.json`, 'utf8'));
spellEvents(events, key, override, isDrum, EP.SEQ || []);

// 片子里实际出现的音（照 SEQ 排到片子时间上）
const notes = [];
(EP.SEQ || Object.keys(events)).forEach((w, k) => {
  for (const e of events[w] || []) if (e.spelled) notes.push({ ...e, w, k, t: EP.T ? EP.T(k, e.row) : k });
});
if (!notes.length) { console.log('events.json 里没有旋律音（先跑 音符 / 外部分轨）'); process.exit(1); }

// 1. 定调
const hist = new Array(12).fill(0);
for (const n of notes) if (!n.echo) hist[n.note % 12] += Math.max(0.25, Math.min(n.len || 1, 8));
const ranked = detectKey(hist);
const top = ranked.slice(0, 3).map((r) => parseKey(r.key));
out.push(`# 乐理报告：${ep}`, '', `- 写明的调：**${key.cn}**（${key.signature}，音阶 ${key.degrees.map((d) => d.name).join(' ')}）`);
out.push(`- 按音高统计估出来的前三：${ranked.slice(0, 3).map((r) => `${parseKey(r.key).cn} ${r.r.toFixed(2)}`).join('、')}`);
if (!top.some((k) => sameSignature(k, key))) err(`写明的调 ${key.cn}（${key.signature}）和估出来的前三（${top.map((k) => k.cn).join('、')}）调号都不一样，先确认调`);
else if (!sameSignature(top[0], key)) warn(`估出来最像的是 ${top[0].cn}，写的是 ${key.cn}：调号不同，听一下主音再定`);

// 2. 音级表
const pcs = {};
for (const n of notes) {
  const p = n.note % 12, r = (pcs[p] ||= { count: 0, names: {}, roles: {} });
  r.count++; r.names[n.spelled] = (r.names[n.spelled] || 0) + 1; r.roles[n.role] = (r.roles[n.role] || 0) + 1;
}
const RAW = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
out.push('', '## 音级', '', '| tracker 原名 | 写成 | 次数 | 身份 |', '|---|---|---|---|');
for (const p of Object.keys(pcs).map(Number).sort((a, b) => (a - key.tonic + 12) % 12 - (b - key.tonic + 12) % 12)) {
  const r = pcs[p];
  out.push(`| ${RAW[p]} | ${Object.entries(r.names).map(([n, c]) => `${n}${Object.keys(r.names).length > 1 ? `×${c}` : ''}`).join(' / ')} | ${r.count} | ${Object.entries(r.roles).map(([n, c]) => `${n}${Object.keys(r.roles).length > 1 ? `×${c}` : ''}`).join('、')} |`);
}

// 3. 调外音逐个列（同一层同一音型只列一次）
const outside = notes.filter((n) => !n.inKey);
out.push('', `## 调外音（${outside.length} 个）`, '', '写法由上下文定的要人看一眼：往上走写升、往下走写降；拿不准的在 episode.js 的 调.拼写 里指定，理由写进 设计与计划.md。', '');
const byLayer = {};
for (const n of notes) (byLayer[n.layer] ||= []).push(n);
for (const a of Object.values(byLayer)) a.sort((x, y) => x.t - y.t || x.note - y.note);
const seen = new Set();
for (const n of outside) {
  const a = byLayer[n.layer], i = a.indexOf(n);
  const ctx = a.slice(Math.max(0, i - 3), i + 4).map((m) => (m === n ? `**${m.spelled}**` : m.spelled)).join(' ');
  const sig = `${n.layer}|${ctx}`;
  if (seen.has(sig)) continue; seen.add(sig);
  out.push(`- ${n.layer} 窗口${n.k}（${n.w}）行${n.row}：${ctx} —— ${n.role}`);
}

// 4. 字幕
out.push('', '## 字幕里的音名', '');
const caps = EP.CAPTIONS || [];
let checked = 0;
for (const c of caps) {
  if (c.kind === 'title') continue;
  const texts = [c.text, c.sub, ...(c.subs || []).map((s) => s[1])].filter(Boolean);
  const toks = texts.flatMap(captionNotes);
  if (c.blueNote) toks.push(c.blueNote);
  if (!toks.length) continue;
  checked++;
  const inWin = (n) => n.t >= c.t0 - 1e-6 && n.t < c.t1;
  const layerNotes = notes.filter((n) => inWin(n) && (!c.layer || n.layer === c.layer)).sort((a, b) => a.t - b.t);
  const anyNotes = notes.filter(inWin);
  const have = new Set(layerNotes.map((n) => n.spelled)), haveAny = new Set(anyNotes.map((n) => n.spelled));
  const where = `字幕「${texts.join(' / ')}」（${c.t0.toFixed(1)}–${c.t1.toFixed(1)} 秒）`;
  for (const tk of new Set(toks)) {
    const norm = tk.replace('#', SHARP).replace(/b$/, FLAT);
    if (isRawSpelling(tk)) err(`${where}：${tk} 要写成 ${norm}`);
    if (have.has(norm)) continue;
    const plain = norm.replace('♮', '');
    if (have.has(plain)) continue;
    if (haveAny.has(norm) || haveAny.has(plain)) warn(`${where}：${norm} 不在 ${c.layer || '这一'} 层里，在别的层（字幕说的是哪一层？）`);
    else err(`${where}：这段时间${c.layer ? ` ${c.layer} 层` : ''}没有 ${norm}，实际有 ${[...have].join(' ') || '（没音）'}${c.乐理 ? `；已注明：${c.乐理}` : ''}`);
  }
  const seq = [];
  for (const n of layerNotes) if (!n.echo && seq[seq.length - 1] !== n.spelled) seq.push(n.spelled);
  out.push(`- ${where}`, `  - 这一层实际（去回声、去连续重复）：${seq.slice(0, 48).join(' ')}${seq.length > 48 ? ' …' : ''}`);
}
// 写了 乐理 说明的字幕：说明里讲的是窗口外的音，错误降成提醒
for (let i = errors.length - 1; i >= 0; i--) if (/已注明：/.test(errors[i])) warns.push(errors.splice(i, 1)[0]);

out.splice(4, 0, '', errors.length ? `**✗ ${errors.length} 个错误**` : '**✓ 没有错误**', ...errors.map((e) => `- ✗ ${e}`), ...warns.map((w) => `- ⚠ ${w}`));
fs.writeFileSync(`${EPD}/工程文件/乐理报告.md`, out.join('\n') + '\n');
console.log(`${key.cn}（${key.signature}）｜估调：${ranked.slice(0, 3).map((r) => parseKey(r.key).cn).join(' / ')}｜调外音 ${outside.length}｜查了 ${checked} 条字幕`);
for (const e of errors) console.log('✗', e);
for (const w of warns) console.log('⚠', w);
console.log(`报告：${EPD}/工程文件/乐理报告.md`);
process.exit(errors.length ? 1 : 0);
