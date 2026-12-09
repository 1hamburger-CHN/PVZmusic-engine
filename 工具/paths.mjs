// 所有外部路径都从这里来。整个 PVZ专题 文件夹可以放在任何位置，不依赖本机其他目录。
// Chrome 打不开时，可以用环境变量 CHROME_PATH 指向别的 Chrome。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..').replace(/\\/g, '/');
export const GAME = `${ROOT}/游戏本体`;                 // 从 main.pak 解出来的游戏文件（只读）
export const DERIVED = `${GAME}/_派生`;                 // 由游戏文件转换出来的：images.json、reanim/*.json
export const ENGINE = `${ROOT}/引擎`;
export const NODE = process.env.NODE_EXE || process.execPath;
export const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
export const MO3 = `${GAME}/sounds/mainmusic.mo3`;
export const MO3_HIHATS = `${GAME}/sounds/mainmusic_hihats.mo3`;

// 期目录：可以写期名（白天、屋顶……）或完整路径
export function epDir(name) {
  if (!name) throw new Error('要指定一期，例如：白天');
  const p = path.isAbsolute(name) ? name : `${ROOT}/${name}`;
  return p.replace(/\\/g, '/');
}
