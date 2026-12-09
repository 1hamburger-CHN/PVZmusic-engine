// 不用出整片就能把一期从头看到尾：每个窗口截一帧（窗口中间偏后），外加开头、drop、片尾卡，拼成一张总览图。
// 用法: 工具/环境/node/node.exe 工具/总览.mjs <期名> [列数，默认 5]
// 输出 <期>/工程文件/preview/总览.png（单帧在同目录 f-<秒>.png）
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT, epDir } from './paths.mjs';
import { contact } from '../引擎/出片/png.mjs';

const [, , ep, colsArg = '5'] = process.argv;
if (!ep) { console.log('用法: 总览.mjs 期名 [列数]'); process.exit(2); }
const EPD = epDir(ep);
const E = await import(pathToFileURL(`${EPD}/工程文件/episode.js`).href);
const ts = [E.T(0, -4)];
for (let w = 0; w < E.SEQ.length; w++) ts.push(E.T(w) + E.WIN * 0.62);
ts.push(E.T(E.DROP) + 0.1, E.DURATION - 0.3);
const list = [...new Set(ts.map((t) => +t.toFixed(2)))].sort((a, b) => a - b);
const r = spawnSync(process.execPath, [`${ROOT}/引擎/出片/截图.mjs`, EPD, list.join(',')], { stdio: 'inherit' });
if (r.status) process.exit(r.status);
const out = `${EPD}/工程文件/preview/总览.png`;
contact(list.map((t) => `${EPD}/工程文件/preview/f-${t}.png`), +colsArg, 384, out);
console.log('总览:', out, `（${list.length} 帧，时刻 ${list.join(' ')} 秒）`);
