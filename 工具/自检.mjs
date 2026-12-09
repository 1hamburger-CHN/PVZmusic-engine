// 环境和完整性自检。第一次拿到这个仓库并解包完游戏文件后先跑它（不联网、不开浏览器，几秒钟）。
// node 工具/自检.mjs
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, GAME, DERIVED, NODE, CHROME, FFMPEG, MO3, MO3_HIHATS } from './paths.mjs';

let bad = 0;
const ok = (c, msg, extra = '') => { console.log(`${c ? ' OK ' : 'FAIL'}  ${msg}${extra ? '  ' + extra : ''}`); if (!c) bad++; };
const has = (p) => fs.existsSync(p);

console.log('位置:', ROOT);
console.log('系统:', process.platform, process.arch, ' Node:', process.version);
ok(process.platform === 'win32' && process.arch === 'x64', '需要 Windows x64（其他系统未测试）');
ok(+process.versions.node.split('.')[0] >= 22, 'Node 22 以上（渲染用到内置 WebSocket）');

// 运行环境
ok(has(NODE), 'Node', NODE);
ok(has(CHROME), 'Chrome', CHROME);
if (has(path.dirname(CHROME))) console.log('      Chrome 版本目录:', fs.readdirSync(path.dirname(CHROME)).filter((n) => /^\d+\./.test(n)).join(' ') || '（没有）');
{
  const r = spawnSync(FFMPEG, ['-hide_banner', '-version'], { encoding: 'utf8' });
  ok(!r.error && r.status === 0, 'ffmpeg 能运行', r.error ? `${FFMPEG} (${r.error.message})` : (r.stdout || '').split('\n')[0].trim());
}

// 游戏文件
ok(has(MO3), '音乐 mainmusic.mo3');
ok(has(MO3_HIHATS), '音乐 mainmusic_hihats.mo3');
for (const b of ['background1.jpg', 'background2.jpg', 'background3.jpg', 'background4.jpg', 'background5.jpg', 'background6boss.jpg', 'pool.jpg', 'fog.jpg', 'Tombstones.jpg', 'APPROACHING.png']) ok(has(`${GAME}/images/${b}`), `游戏图 images/${b}`);
ok(has(`${GAME}/properties/resources.xml`), '资源表 properties/resources.xml');
ok(has(`${DERIVED}/images.json`), '派生 images.json（图片 id → 文件）');
const rj = has(`${DERIVED}/reanim`) ? fs.readdirSync(`${DERIVED}/reanim`).filter((f) => f.endsWith('.json')).length : 0;
ok(rj >= 140, '派生 reanim 动画', `${rj} 个`);
for (const n of ['Coffeebean', 'Z', 'Pot', 'Puffshroom', 'SunShroom', 'SeaShroom', 'Lilypad', 'Plantern']) ok(has(`${DERIVED}/reanim/${n}.json`), `动画 ${n}`);

// libopenmpt 能打开音乐
try {
  const { Module } = await import('../引擎/mpt/mpt.mjs');
  const m = new Module(fs.readFileSync(MO3));
  ok(m.numOrders === 236 && m.numChannels === 30, 'libopenmpt 能读 mainmusic.mo3', `${m.numChannels} 声道，${m.numOrders} 个 order`);
  m.destroy();
} catch (e) { ok(false, 'libopenmpt 能读 mainmusic.mo3', e.message); }

// 引擎、工具、样板、说明
const files = [
  'README.md',
  '引擎/mpt/mpt.mjs', '引擎/mpt/libopenmpt.mjs', '引擎/分析/概览.mjs', '引擎/分析/小节.mjs', '引擎/分析/循环.mjs', '引擎/分析/节拍.mjs',
  '引擎/音频/分轨.mjs', '引擎/音频/音符.mjs', '引擎/音频/混音.mjs', '引擎/音频/dsp.mjs',
  '引擎/画面/index.html', '引擎/画面/film.js', '引擎/画面/reanim.js', '引擎/画面/时间线.js', '引擎/画面/场景/roof.js', '引擎/画面/场景/lawn.js',
  '引擎/出片/渲染.mjs', '引擎/出片/截图.mjs', '引擎/出片/cdp.mjs', '引擎/出片/serve.mjs', '引擎/出片/png.mjs',
  '引擎/提取/pak.mjs', '引擎/提取/reanim.mjs', '引擎/提取/resources.mjs',
  '工具/新一期.mjs', '工具/出片.mjs', '工具/总览.mjs',
  '屋顶/工程文件/episode.js',
  '知识库/README.md', '知识库/曲目资料.md', '知识库/场景资料.md', '知识库/踩过的坑.md',
];
for (const f of files) ok(has(`${ROOT}/${f}`), f);

// 代码和文档里不许有指向本机私人目录的路径
const OUT = /[A-Za-z]:[\\/](?:B[\\/]|AI[\\/]|Users[\\/]|vibe知识大赏)/;
const TEXT = /\.(mjs|js|json|txt|md|html)$/;
const SKIP = /^(游戏本体|环境|renders|preview|stems|\.git)$/;
const hits = [];
(function walk(d) {
  for (const n of fs.readdirSync(d, { withFileTypes: true })) {
    if (n.isDirectory()) { if (!SKIP.test(n.name)) walk(`${d}/${n.name}`); continue; }
    if (!TEXT.test(n.name) || n.name === '自检.mjs' || n.name === 'libopenmpt.mjs' || n.name.endsWith('_17期原文.md')) continue;
    const f = `${d}/${n.name}`;
    if (OUT.test(fs.readFileSync(f, 'utf8'))) hits.push(path.relative(ROOT, f));
  }
})(ROOT);
ok(hits.length === 0, '代码和说明里没有指向本机私人目录的路径', hits.join(' '));

console.log(bad ? `\n有 ${bad} 项没通过。` : '\n全部通过。下一步：node 工具/新一期.mjs <期名>，再 node 工具/出片.mjs <期名>。');
process.exit(bad ? 1 : 0);
