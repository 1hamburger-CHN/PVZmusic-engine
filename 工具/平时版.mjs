// 平时版静音检查：游戏“平时那一版”（原声专辑第一圈、僵尸不多时听到的）只有主文件的声道在响。
// 鼓文件、hihats 文件开播音量都是 0（Music.cpp PlayFromOffset(..., 0.0)），方案 1 只在屏幕上僵尸≥10 只时淡入。
// 起因（2026-11-15 泳池重置）：只看了声道归哪个文件，以为 hihats 文件里的踩镲 29 一直响，平时版漏静音 29，
// 重放第一圈多了踩镲、字幕也写错。白天、屋顶、浓雾都做对了，所以改成出片前自动对照。
// 规则：曲目.windows 里带 muteChannels 的窗口 = 平时版。主文件声道范围以外、曲子里有音的声道，必须全在 muteChannels 里。
// 用法: 工具/环境/node/node.exe 工具/平时版.mjs <期名>      出片会自动先跑它，有错就停。
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { epDir } from './paths.mjs';

// Music.cpp SetupMusicFileForTune：MUSIC_FILE_MAIN_MUSIC 的声道范围（方案 1 的四首；黑夜是方案 2，平时版/带鼓版是不同 order，不查）
const MAIN = {
  'Grasswalk': [0, 23],
  'Watery Graves': [0, 17],
  'Rigor Mormist': [0, 15],
  'Graze the Roof': [0, 17],
};
// 已发布、用户说不改的期：只提示，不拦
const KNOWN = {
  // 泳池重置：11-17 用户让去掉踩镲重出，已修好，不再例外
};

const ep = process.argv[2];
if (!ep) { console.log('用法: 平时版.mjs 期名'); process.exit(2); }
const EPD = epDir(ep);
const EP = await import(pathToFileURL(`${EPD}/工程文件/episode.js`).href);
const M = EP.曲目 || {};
const main = MAIN[M.title];
const normal = Object.entries(M.windows || {}).filter(([, w]) => Array.isArray(w.muteChannels));
if (!main || !normal.length) { console.log(`平时版：${M.title || '?'} 不在方案 1 的四首里，或没有平时版窗口，不查`); process.exit(0); }

const evPath = `${EPD}/工程文件/audio/events.json`;
const used = new Set();
if (fs.existsSync(evPath)) for (const xs of Object.values(JSON.parse(fs.readFileSync(evPath, 'utf8')))) for (const n of xs) if (n.ins > 0) used.add(n.ch);   // 乐器号 0 = 没指定乐器，发不出声（浓雾 7D 声道 24 就一个这样的）
const outside = [...used].filter((c) => c < main[0] || c > main[1]).sort((a, b) => a - b);

const errs = [];
for (const [k, w] of normal) {
  const miss = outside.filter((c) => !w.muteChannels.includes(c));
  if (miss.length) errs.push(`${k}：主文件是声道 ${main[0]}–${main[1]}，平时版还开着 ${miss.join('、')}`);
}
const name = EPD.replace(/\\/g, '/').split('/').pop();
if (!errs.length) { console.log(`✓ 平时版：${normal.length} 个窗口，主文件以外的声道（${outside.join('、') || '无'}）都静音了`); process.exit(0); }
const head = errs.slice(0, 3).join('\n  ') + (errs.length > 3 ? `\n  …共 ${errs.length} 个窗口` : '');
if (KNOWN[name]) { console.log(`! 平时版（已知、不改）：${KNOWN[name]}\n  ${head}`); process.exit(0); }
console.log(`✗ 平时版：鼓文件、hihats 文件的声道游戏平时音量是 0，平时版必须静音\n  ${head}`);
process.exit(1);
