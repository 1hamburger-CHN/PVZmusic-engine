// 一条命令出一期：分轨 → 音符 → 混音 → 逐帧渲染并混入配乐 → 横竖两张封面。
// 用法: node 工具/出片.mjs <期名> [--只音频] [--不出封面]
// 屋顶（第 17 期原片）受保护：重渲写到 屋顶/工程文件/renders/成片_重渲.mp4，不覆盖 屋顶/成片.mp4 和原封面。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, epDir } from './paths.mjs';

const args = process.argv.slice(2);
const ep = args.find((a) => !a.startsWith('--'));
if (!ep) { console.log('用法: node 工具/出片.mjs 期名 [--只音频] [--不出封面]'); process.exit(2); }
const EPD = epDir(ep);
if (!fs.existsSync(`${EPD}/工程文件/episode.js`)) { console.log('没有', `${EPD}/工程文件/episode.js`); process.exit(1); }
const PROTECTED = path.basename(EPD) === '屋顶';
const run = (script, ...a) => {
  console.log(`\n=== ${script} ${a.join(' ')}`);
  const r = spawnSync(process.execPath, [`${ROOT}/${script}`, ...a], { stdio: 'inherit' });
  if (r.status) { console.log(`\n${script} 失败（退出码 ${r.status}），停下。`); process.exit(r.status || 1); }
};
const t0 = Date.now();
const E = await import(pathToFileURL(`${EPD}/工程文件/episode.js`).href);
if (E.曲目.kind === 'external1') run('引擎/音频/外部分轨一代.mjs', EPD);   // 录音分行 + MIDI，画面照一代 film.js（如 ZomBotany）
else { run('引擎/音频/分轨.mjs', EPD); run('引擎/音频/音符.mjs', EPD); }
if (!PROTECTED) run('工具/乐理.mjs', EPD);   // 定调 + 音名拼写 + 字幕音名核对，有错就停（屋顶第 17 期原样保留，不查）
if (!PROTECTED) run('工具/乐器.mjs', EPD);   // 每行中途换乐器 / 冒出新乐器，行名（rename）要跟着换，有错就停
if (!PROTECTED) run('工具/平时版.mjs', EPD);  // 平时版（专辑第一圈）只能有主文件声道：鼓文件、hihats 文件平时音量 0，漏静音就停
run('引擎/音频/混音.mjs', EPD);
if (!args.includes('--只音频')) {
  run('引擎/出片/渲染.mjs', EPD, PROTECTED ? `${EPD}/工程文件/renders/成片_重渲.mp4` : `${EPD}/成片.mp4`);
  if (!args.includes('--不出封面') && !PROTECTED && E.封面) run('引擎/出片/截图.mjs', EPD, 'cover');
}
console.log(`\n完成，用时 ${((Date.now() - t0) / 1000).toFixed(0)} 秒。`);
