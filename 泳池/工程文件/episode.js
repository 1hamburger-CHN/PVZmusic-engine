// 泳池 · Watery Graves（后院泳池关）。按第 17 期屋顶的模板做：9 行 = 上 3 行草地 + 中间 3 行水道 + 下 3 行草地。
// 一期的全部内容都在这个文件里：曲目怎么切、层怎么分、时间线、字幕、场景、混音目标、封面。
// 画面（浏览器）和音频工具（Node）都直接 import 它。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// mainmusic.mo3 里泳池曲是 order 0x5E–0x74（Music.cpp: MUSIC_TUNE_POOL_WATERYGRAVES），74 结尾 B5E 跳回 5E；70 只有半个 pattern。
// speed 2、tempo 71：每行 3380 帧 = 70.4 ms，8 行一拍 ≈ 106.5 BPM，64 行一个窗口 = 2 小节 = 4.51 秒。
// 原曲没有短循环，全片按原曲顺序走：钩子 71、72（全曲最满的一段），drop 切回 61，一路往下到 6F。
export const 曲目 = {
  title: 'Watery Graves',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 2, rowFrames: 3380,
  windows: {
    H0: { order: 0x70 }, H1: { order: 0x71 }, H2: { order: 0x72 },
    O61: { order: 0x61 }, O62: { order: 0x62 }, O63: { order: 0x63 }, O64: { order: 0x64 }, O65: { order: 0x65 },
    O66: { order: 0x66 }, O67: { order: 0x67 }, O68: { order: 0x68 }, O69: { order: 0x69 }, O6A: { order: 0x6a },
    O6B: { order: 0x6b }, O6C: { order: 0x6c }, O6D: { order: 0x6d }, O6E: { order: 0x6e }, O6F: { order: 0x6f },
  },
  // 层按乐器分（乐器从 1 数）：同一声道里会换乐器（声道 0–2 是钢琴 + 弦乐 + 拨弦，3–7 是竖琴 + 正弦波 + 弦乐）。
  // 游戏里：主文件开 0–17，鼓文件开 25–28（僵尸≥10 只才响），hihats 文件开 18–24、29（hihats 文件在 18–24 上没声音）
  layers: [
    // 打击乐 = 踩镲（29）+ 手鼓、铃鼓、管钟、激光镲、反向镲（13 16 17 25 26 里的打击乐器）
    { name: 'hat', channels: [13, 16, 17, 25, 26, 29], onlyInstruments: [32, 24, 33, 13, 34, 35, 36, 37, 38, 26, 11, 12, 31, 41, 42, 43, 44] },
    { name: 'kick', channels: [27] },
    { name: 'snare', channels: [28] },
    { name: 'harp', channels: [3, 4, 5, 6, 7], onlyInstruments: [7, 27] },
    { name: 'bass', channels: [24] },
    { name: 'organ', channels: [15, 18, 19, 20, 21, 26], onlyInstruments: [28] },
    { name: 'piano', channels: [0, 1, 2], onlyInstruments: [1] },
    { name: 'strings', channels: [0, 1, 2, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 22, 23], onlyInstruments: [5, 21, 3] },
  ],
  echoVolBelow: 16,
};

// ---------------------------------------------------------------- 时间线
export const SEQ = ['H1', 'H2', 'O61', 'O62', 'O63', 'O64', 'O65', 'O66', 'O67', 'O68', 'O69', 'O6A', 'O6B', 'O6C', 'O6D', 'O6E', 'O6F'];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 14, OUTRO = 16;

// 从下往上：下 3 行草地（鼓），中间 3 行水道，上 2 行草地。8 行 = 泳池章节的 8 种植物各一只
export const LAYER_ORDER = ['hat', 'kick', 'snare', 'harp', 'bass', 'organ', 'piano', 'strings'];
// 每层在它该露面的窗口种下：贝斯 64 才忙起来（61–63 每 4.5 秒只有 2 个音），风琴 68 才第一次出现
export const ENTRY = {
  hat: [2, 0], kick: [3, 0], snare: [4, 0], bass: [5, 0], piano: [6, 0], harp: [7, 0], strings: [8, 0], organ: [9, 0],
};
export const layerOn = makeLayerOn(T, DROP, ENTRY);

// 声道 18–24 游戏里从来不响（按反编译源码）：贝斯 24、风琴 18–21（窗口 11 框出来，5 个），高八度拨弦 22–23（窗口 13，2 个）
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Watery Graves', sub: '植物大战僵尸 · 泳池关卡BGM', hook: '有7个声道，游戏里从没响过' },
  { t0: T(2), t1: T(3), layer: 'hat', text: '踩镲：拍头那下都是闭镲' },
  { t0: T(3), t1: T(4), layer: 'kick', text: '底鼓：只有第1下踩在拍上', sub: '其余全躲开了拍子' },
  { t0: T(4), t1: T(5), layer: 'snare', text: '军鼓：只打第2、4拍', sub: '结尾一串通鼓，从高到低' },
  { t0: T(5), t1: T(6), layer: 'bass', text: '贝斯：从这里才忙起来', sub: '乐器名叫“Attacker Bass”' },
  { t0: T(6), t1: T(7), layer: 'piano', text: '钢琴：一口气爬上9个音', sub: '再一路滑下来' },
  { t0: T(7), t1: T(8), layer: 'harp', text: '竖琴的回声是手写的', sub: '同一个音隔一格再弹两遍，一遍比一遍轻', echoArrows: 1 },
  { t0: T(8), t1: T(9), layer: 'strings', text: '拨弦：一拍只拨一下' },
  { t0: T(9), t1: T(10), layer: 'organ', text: '风琴：一次按好几个音', sub: '一个声道只能放一个音，和弦得拆到几个声道里' },
  { t0: T(10), t1: T(11), kind: 'burst', text: '游戏里，这两轨平时是静音的', sub: '屏幕上僵尸≥10只，它们才会响起', rows: ['kick', 'snare'] },
  { t0: T(11), t1: T(12), kind: 'burst', banner: false, frame: '#fff27b', text: '这5个声道，游戏里从来不响', sub: '贝斯：声道24　风琴：声道18、19、20、21', subSize: 64, rows: ['bass', 'organ'] },
  { t0: T(12), t1: T(13), layer: 'bass', text: '贝斯：最后一小节一路往上爬', sub: '一格一个音，连爬7个' },
  { t0: T(13), t1: T(14), layer: 'strings', text: '拨弦：又叠上一层高八度', sub: '声道22、23也听不到，加上贝斯和风琴，正好7个' },
  // 只有 8 行：没有自己一行的声道在这里交代一句（手鼓 16/25、铃鼓 16/17、管钟 17 并在打击乐；弦乐、双簧管并在拨弦）
  { t0: T(14), t1: T(16), kind: 'full', text: '30个声道，全部归位',
    subs: [[T(14), '8行装下30个声道，有的一行好几个'], [T(15), '打击乐里有手鼓、铃鼓、管钟；拨弦里有弦乐、双簧管']] },
];

// ---------------------------------------------------------------- 场景
export const 场景 = {
  map: 'pool',
  day: 'IMAGE_BACKGROUND3', night: 'IMAGE_BACKGROUND4',
  water: ['harp', 'bass', 'organ'],          // 这几行是水道
  // 泳池章节（冒险模式第 3 章）拿到的 8 种植物，不会睡觉，所以用“种植”讲故事：没轮到的行只有半透明的种植预览，轮到时种子包落下、种下去
  wake: 'plant', ground: true, rowH: 104,
  flip: true,                                // 白天关：钩子和全部归位是白天，叠层段在夜里，结尾天黑
  LAYER: {
    hat: { name: '打击乐', ch: 'CH 16 17 25 26 29', plant: 'Caltrop', scale: 0.95, color: '#ffe45c', dx: 0, dy: 0, pad: 'hat' },
    kick: { name: '底鼓', ch: 'CH 27', plant: 'Squash', scale: 0.8, color: '#ff4f6d', dx: 0, dy: 0, pad: 'kick' },
    snare: { name: '军鼓', ch: 'CH 28', plant: 'Jalapeno', scale: 0.85, color: '#ff9cf1', dx: 0, dy: 0, pad: 'snare' },
    harp: { name: '竖琴', ch: 'CH 3–7', plant: 'Tanglekelp', scale: 0.95, color: '#7bdcff', dx: 0, dy: 0 },
    bass: { name: '贝斯', ch: 'CH 24', plant: 'Lilypad', scale: 1.05, color: '#b98cff', dx: 0, dy: 0 },
    organ: { name: '风琴', ch: 'CH 18–21', plant: 'Tallnut', scale: 0.56, color: '#5cf2d6', dx: 0, dy: 0 },
    piano: { name: '钢琴', ch: 'CH 0–2', plant: 'ThreePeater', scale: 0.8, color: '#8dff6b', dx: 0, dy: 0 },
    strings: { name: '拨弦', ch: 'CH 8–9 22–23', plant: 'Torchwood', scale: 0.8, color: '#ffb347', dx: 0, dy: 0 },
  },
  hatClosedIns: 32,
  cameraPulse: 'kick',
  OUTRO_SLEEP: { organ: 0.2, strings: 0.4, snare: 0.6, kick: 0.8, harp: 1.2, bass: 1.6, piano: 2.2, hat: 2.8 },
};

export const 片尾 = ['Watery Graves', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL, 2.52],
  hx: 1010,
  h: [['泳池关BGM', 112, '#b8f24a', 'g', 330], ['拆成', 120, '#ffe45c', '', 500], ['30个声道', 140, '#ffe45c', '', 650], ['有7轨游戏里从没响过', 54, '#ff8f6b', '', 790], ['Watery Graves', 56, '#fff3c4', 'latin', 880]],
  v: [['泳池关BGM', 112, '#b8f24a', 'g', 170], ['拆成30个声道', 140, '#ffe45c', '', 330], ['有7轨，游戏里从没响过', 68, '#ff8f6b', '', 470], ['Watery Graves', 58, '#fff3c4', 'latin', 560]],
};

// ---------------------------------------------------------------- 混音
export const 混音 = {
  pre: 'H0',
  SECTIONS: [
    { from: 0, to: 2, target: 0 }, { from: 2, to: 3, target: -10 }, { from: 3, to: 4, target: -8 },
    { from: 4, to: 5, target: -6.5 }, { from: 5, to: 6, target: -5.5 }, { from: 6, to: 7, target: -4.5 },
    { from: 7, to: 8, target: -3.5 }, { from: 8, to: 9, target: -3 }, { from: 9, to: 14, target: -1.5 }, { from: 14, to: 16, target: 0 }, { from: 16, to: 17, target: null },
  ],
  DUCK_DB: -3.5, noDuck: [],
  target: -14, ceiling: -2.8,
  outroFade: [OUTRO, 8, OUTRO, 56],
};
