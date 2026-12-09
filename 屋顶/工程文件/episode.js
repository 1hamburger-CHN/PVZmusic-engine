// 第 17 期 · Graze the Roof（屋顶关）。这是整个系列的标准模板，其他地图都照它做。
// 一期的全部内容都在这个文件里：曲目怎么切、层怎么分、时间线、字幕、场景、混音目标、封面。
// 画面（浏览器）和音频工具（Node）都直接 import 它。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// mainmusic.mo3 里屋顶关从 order 0xB8 开始（Music.cpp: MUSIC_TUNE_ROOF_GRAZETHEROOF），速度 2、tempo 80：
// 每行 3000 帧 = 62.5 ms，8 行一拍 = 120 BPM，64 行一个窗口 = 2 小节 = 4 秒。
export const 曲目 = {
  title: 'Graze the Roof',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 2, rowFrames: 3000, renderBlock: 750,
  // 窗口：P = order c3（pattern 162，前面是 163），Q = c2（163，前面是 162），R = c4（164），O = c5（165）
  // from = 从哪个 order 开始连续播放再切出这个窗口（和第 17 期原工程一样，都从 c0 播起）
  windows: { P: { order: 0xc3, from: 0xc0 }, Q: { order: 0xc2, from: 0xc0 }, R: { order: 0xc4, from: 0xc0 }, O: { order: 0xc5, from: 0xc0 } },
  // 层：声道 0 起算，乐器 1 起算。游戏里：主文件开 0–17，鼓文件开 18–20，hihats 文件开 21
  layers: [
    { name: 'hat', channels: [21] },
    { name: 'kick', channels: [19], muteInstruments: [79] },
    { name: 'snare', channels: [20], muteInstruments: [79] },
    { name: 'bass', channels: [18] },
    { name: 'gtr', channels: [4, 5, 6, 7] },
    { name: 'sine', channels: [8, 9] },
    { name: 'mel', channels: [0, 1, 2, 3, 10, 11] },
    { name: 'color', channels: [12, 13, 14, 15, 16, 17] },
    { name: 'scratch', channels: [19, 20], muteInstruments: [25, 29] },
  ],
  echoChannels: [2, 6, 7, 9, 17],   // 只放手写回声的声道
};

// ---------------------------------------------------------------- 时间线
export const SEQ = ['P', 'Q', 'P', 'Q', 'P', 'Q', 'P', 'Q', 'P', 'Q', 'P', 'Q', 'P', 'Q', 'P', 'R', 'O'];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 14, OUTRO = 16;

// 从下往上的行序（第一个 = 最下面一行 = drop 之后唯一还在的层）
export const LAYER_ORDER = ['hat', 'kick', 'snare', 'bass', 'gtr', 'sine', 'mel', 'color', 'scratch'];
// 每层在 drop 之后哪个窗口、哪一行回来（钩子段和 FINAL 之后全开）
export const ENTRY = {
  hat: [2, 0], kick: [3, 0], snare: [4, 0], bass: [6, 0], gtr: [8, 0], sine: [9, 0],
  mel: [9, 56],            // 弱起 D#–E，在第 10 个窗口前一拍
  color: [12, 0], scratch: [13, 0],
};
export const layerOn = makeLayerOn(T, DROP, ENTRY);

// 字幕（主字幕 92 px）。sub 是第二行小字。kind: title 开场标题 / burst 游戏机制说明 / full 全部归位
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Graze the Roof', sub: '植物大战僵尸 · 屋顶关卡BGM', hook: '僵尸一多，它才燃起来' },
  { t0: T(2), t1: T(3), layer: 'hat', text: '踩镲：每拍4下，拍头那下是闭镲' },
  { t0: T(3), t1: T(4), layer: 'kick', text: '底鼓：每小节只有第1下踩在拍上' },
  { t0: T(4), t1: T(5), layer: 'snare', text: '军鼓：守住第2、4拍' },
  { t0: T(5), t1: T(6), layer: 'snare', text: '踩镲＋底鼓＋军鼓：鼓组到齐' },
  { t0: T(6), t1: T(7), layer: 'bass', text: '贝斯：在高低八度之间来回跳' },
  { t0: T(7), t1: T(8), kind: 'burst', text: '游戏里，这4轨平时是静音的', sub: '屏幕上僵尸≥10只，它们才会响起', rows: ['bass', 'snare', 'kick', 'hat'] },
  { t0: T(8), t1: T(9), layer: 'gtr', text: '吉他的回声是手写的', sub: '晚半拍再弹一遍，音量只剩约1/10', echoArrows: 2 },
  { t0: T(9), t1: T(9, 56), layer: 'sine', text: '正弦波：最纯的音色，几乎只敲A' },
  { t0: T(9, 56), t1: T(11), layer: 'mel', text: 'D#：A小调里的“蓝调音”', blueNote: 'D#' },
  { t0: T(11), t1: T(12), layer: 'mel', text: '钢琴和拨弦，齐奏同一条旋律' },
  { t0: T(12), t1: T(13), layer: 'color', text: '人声和管钟：每小节只出一个音' },
  { t0: T(13), t1: T(14), layer: 'scratch', text: '搓碟：每4小节一次，给乐句收尾' },
  { t0: T(14), t1: T(16), kind: 'full', text: '22个声道，全部归位' },
];

// ---------------------------------------------------------------- 场景
// 屋顶即音序器：一行瓦片 = 一层，16 格 = 1 小节的 16 分音符。白天 background5，夜里 background6boss。
// 每行左边一只花盆里的蘑菇（屋顶上种东西要花盆）。蘑菇白天睡觉，咖啡豆叫醒。
export const 场景 = {
  map: 'roof',
  day: 'IMAGE_BACKGROUND5', night: 'IMAGE_BACKGROUND6BOSS',
  pot: true,
  LAYER: {
    hat: { name: '踩镲', ch: 'CH 21', plant: 'Puffshroom', scale: 1.3, color: '#ffe45c', dx: 6, dy: 4, pad: 'hat' },
    kick: { name: '底鼓', ch: 'CH 19', plant: 'DoomShroom', scale: 0.74, color: '#ff4f6d', dx: 0, dy: 10, pad: 'kick' },
    snare: { name: '军鼓', ch: 'CH 20', plant: 'Fumeshroom', scale: 0.8, color: '#ff9cf1', dx: -4, dy: 6, pad: 'snare' },
    bass: { name: '贝斯', ch: 'CH 18', plant: 'GloomShroom', scale: 0.74, color: '#b98cff', dx: 0, dy: 8 },
    gtr: { name: '吉他', ch: 'CH 4–7', plant: 'ScaredyShroom', scale: 0.86, color: '#6fb7ff', dx: 0, dy: 4 },
    sine: { name: '正弦波', ch: 'CH 8–9', plant: 'Hypnoshroom', scale: 0.8, color: '#5cf2d6', dx: 0, dy: 6 },
    mel: { name: '旋律', ch: 'CH 0–3 10–11', plant: 'SunShroom', anim: 'anim_bigidle', sleep: 'anim_bigsleep', scale: 0.95, color: '#8dff6b', dx: 0, dy: 6 },
    color: { name: '人声管钟', ch: 'CH 12–17', plant: 'Iceshroom', scale: 0.78, color: '#c8f4ff', dx: 0, dy: 6, pad: 'ring' },
    scratch: { name: '搓碟', ch: 'CH 19–20', plant: 'Magnetshroom', scale: 0.78, color: '#ffb347', dx: 0, dy: 6, pad: 'scratch' },
  },
  hatClosedIns: 32,                 // 踩镲里拍头的闭镲（乐器 32）画大一号
  cameraShake: 'scratch',           // 这一层的音符让整个画面左右一抖
  cameraPulse: 'kick',              // 这一层的音符让画面轻轻一缩放
  preRollFlash: 'scratch',          // 预备拍里暗场随这一层一亮
  // 片尾天亮后蘑菇依次睡去：先睡没在响的，最后睡还在响的（秒，从 OUTRO 窗口第 8 行算）
  OUTRO_SLEEP: { kick: 0.0, snare: 0.2, scratch: 0.4, color: 0.6, sine: 0.8, mel: 1.6, gtr: 2.4, bass: 2.7, hat: 3.0 },
};

export const 片尾 = ['Graze the Roof', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL, 2.52],              // 取哪一刻的画面（窗口, 秒）：夜里全开
  // 每行：[文字, 字号, 颜色, 样式(g=绿描边标题 latin=英文字体), y]；横版文字中心 x = hx
  hx: 1010,
  h: [['屋顶关BGM', 112, '#b8f24a', 'g', 330], ['拆成', 120, '#ffe45c', '', 500], ['22个声道', 140, '#ffe45c', '', 650], ['鼓和贝斯平时是静音的？', 54, '#ff8f6b', '', 790], ['Graze the Roof', 56, '#fff3c4', 'latin', 880]],
  v: [['屋顶关BGM', 112, '#b8f24a', 'g', 170], ['拆成22个声道', 140, '#ffe45c', '', 330], ['鼓和贝斯，平时是静音的？', 68, '#ff8f6b', '', 470], ['Graze the Roof', 58, '#fff3c4', 'latin', 560]],
};

// ---------------------------------------------------------------- 混音
// SECTIONS：每段相对开头钩子（窗口 0–1）的响度目标（LU）。null = 沿用上一段的增益。
export const 混音 = {
  pre: 'Q',                         // 预备拍取 Q 的最后 8 行（搓碟 + D#–E 弱起）
  SECTIONS: [
    { from: 0, to: 2, target: 0 }, { from: 2, to: 3, target: -10 }, { from: 3, to: 4, target: -6.5 },
    { from: 4, to: 6, target: -5 }, { from: 6, to: 8, target: -4 }, { from: 8, to: 9, target: -3 },
    { from: 9, to: 10, target: -2.5 }, { from: 10, to: 12, target: -1.5 }, { from: 12, to: 13, target: -1 },
    { from: 13, to: 14, target: -0.5 }, { from: 14, to: 16, target: 0 }, { from: 16, to: 17, target: null },
  ],
  DUCK_DB: -3.5, noDuck: ['scratch'],
  target: -14, ceiling: -2.8,
  outroFade: [OUTRO, 8, OUTRO, 56],
};
