// 开一期新工程。起点是第 17 期屋顶的完整配置（原样复制），建好后直接能出一遍屋顶片，用来确认这台机器能跑通；
// 然后按 CLAUDE.md「做新一期」把 episode.js 改成新地图的曲目、层、场景和字幕。
// 用法: 工具/环境/node/node.exe 工具/新一期.mjs <期名>       例如 白天、黑夜、泳池、浓雾
import fs from 'node:fs';
import { ROOT } from './paths.mjs';

const name = process.argv[2];
if (!name || /[\\/:*?"<>|]/.test(name)) { console.log('用法: 新一期.mjs 期名（不要带路径符号）'); process.exit(2); }
const DST = `${ROOT}/${name}`;
if (fs.existsSync(DST)) { console.log('已存在', DST); process.exit(1); }
fs.mkdirSync(`${DST}/工程文件/audio`, { recursive: true });
fs.mkdirSync(`${DST}/发布包`, { recursive: true });

let ep = fs.readFileSync(`${ROOT}/屋顶/工程文件/episode.js`, 'utf8');
ep = ep.replace(/^\/\/ 第 17 期 · Graze the Roof（屋顶关）。.*\n/, `// ${name} · 由 工具/新一期.mjs 从第 17 期屋顶的配置复制而来，现在还是屋顶的内容。\n// 按 CLAUDE.md「做新一期」逐段改：曲目 → 时间线 → 字幕 → 场景 → 封面 → 混音。改完删掉这两行。\n`);
fs.writeFileSync(`${DST}/工程文件/episode.js`, ep);

fs.writeFileSync(`${DST}/工程文件/设计与计划.md`, `# ${name}

## 曲目
- 游戏里的入口（Music.cpp）：offset = ，主文件声道 ，鼓文件声道 ，hihats 文件声道 ，加鼓方式：
- 用到的 order 和 pattern：
- 速度（引擎/分析/节拍.mjs 实测）：每行  帧，speed ，tempo

## 拆层（行数 = 层数，和场景一起定）
| 行 | 层 | 声道 / 乐器 | 植物 | 入场窗口 |
|---|---|---|---|---|

## 字幕依据（每条都要有 pattern 数据或源码出处）
| 字幕 | 依据（order/行/声道/乐器/音量） |
|---|---|

## 场景
- 地图、贴图来源、行怎么对应地图（水道、墓碑、雾……）

## 校验记录
- 各层相加 vs 完整混音：
- 母带（编码后）：LUFS / dBTP
- 总览图看过：
- 没验证的：
`);
fs.writeFileSync(`${DST}/工程文件/CREDITS.txt`, `<曲名> — music by Laura Shigihara, from Plants vs. Zombies (PopCap Games, 2009).
Audio: per-channel export of the game's own sounds/mainmusic.mo3. Notes unchanged.
Art: the game's own images and reanimations from main.pak.
In-game music logic: decompiled source, github.com/Patoke/re-plants-vs-zombies (Lawn/System/Music.cpp).
Module playback: libopenmpt (BSD-3-Clause) via the chiptune3 npm package (wasm build).
Fonts: ZCOOL KuaiLe (SIL OFL 1.1), Luckiest Guy (Apache 2.0), via Google Fonts.
Encoding: ffmpeg.
`);
console.log('已创建', DST);
console.log('先出一遍确认能跑：工具/环境/node/node.exe 工具/出片.mjs', name, '（这时出来的还是屋顶片）');
console.log('然后按 CLAUDE.md「做新一期」改 episode.js。');
