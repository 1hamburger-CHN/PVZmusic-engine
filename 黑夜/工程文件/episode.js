// 黑夜 · Moongrains（前院夜晚关）。按第 17 期屋顶的模板做，场景换成前院夜景（lawn + 墓碑）。
// 一期的全部内容都在这个文件里：曲目怎么切、层怎么分、时间线、字幕、场景、混音目标、封面。
// 画面（浏览器）和音频工具（Node）都直接 import 它。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// mainmusic.mo3 里 Moongrains 有两版：平时版 order 0x30–0x4B（没有鼓、没有低音提琴），带鼓版 0x4C–0x5B。
// 游戏里僵尸≥10只时鼓文件跳进带鼓版、主文件淡出，整首换成这一版（Music.cpp UpdateMusicBurst 方案 2）。
// 本期全用带鼓版：5B 结尾 B4E 跳回 4E，所以原曲一圈是 4E → … → 5B。
// speed 3、tempo 120：每行 3000 帧 = 62.5 ms，8 行一拍 = 120 BPM，64 行一个窗口 = 2 小节 = 4 秒。
const O = (order, from) => (from !== undefined ? { order, from } : { order });
export const 曲目 = {
  title: 'Moongrains',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 3, rowFrames: 3000,
  windows: {
    o4e: O(0x4e, 0x5a), o4f: O(0x4f, 0x5a),   // 4E 从 5A 播起：5B 结尾 B4E 跳过来，和原曲一圈的衔接一样
    o50: O(0x50), o51: O(0x51), o52: O(0x52), o53: O(0x53), o54: O(0x54), o55: O(0x55),
    o56: O(0x56), o57: O(0x57), o58: O(0x58), o59: O(0x59), o5a: O(0x5a), o5b: O(0x5b),
    // 平时版（游戏开局放的那一版）：30 从头播，之后顺着往下
    ...Object.fromEntries(Array.from({ length: 28 }, (_, k) => 0x30 + k).map((o) => ['n' + o.toString(16), O(o, Math.max(0x30, o - 2))])),
    // 重放里换成带鼓版：游戏里主文件在偶数 order 时鼓文件跳到 4C（Music.cpp），4C 之前没有别的 order，所以从 4C 自己播起
    d4c: O(0x4c, 0x4c), d4d: O(0x4d, 0x4c), d4e: O(0x4e, 0x4c), d4f: O(0x4f, 0x4c),
    // 换回平时版接在 48：前面放的是带鼓版 57，没有平时版的尾音，从 48 自己播起
    m48: O(0x48, 0x48),
  },
  // 层按乐器分（乐器从 1 数）：带鼓版里乐器会换声道（铃鼓、底鼓在 13–16 之间换）
  layers: [
    { name: 'tamb', channels: [14, 15], onlyInstruments: [14] },
    { name: 'kick', channels: [13, 14, 15, 16], onlyInstruments: [20] },
    { name: 'snare', channels: [14, 16, 17], onlyInstruments: [18, 12, 19] },
    { name: 'strings', channels: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 18], onlyInstruments: [8, 5, 4, 0] },   // 低音提琴 + 弦乐长音
    { name: 'tuba', channels: [7, 8, 11, 12], onlyInstruments: [22] },
    { name: 'pluck', channels: [0, 1, 2, 3, 4], onlyInstruments: [2, 7] },
    { name: 'piano', channels: [9, 10, 11, 12, 13], onlyInstruments: [1] },
  ],
  echoVolBelow: 16,
};

// ---------------------------------------------------------------- 时间线
// 钩子 54、55（全曲最满）→ drop 56 只剩铃鼓 → 按原曲顺序一路走 57 … 5B → 4E … 53 叫醒各层 → 54、55 全部归位
// → 56、57 接着放，从上往下逐层退场 → 静一个窗口，“准备—放置—种植！” → 从头放一遍游戏开局的平时版 30 … 4B（没有鼓），4B 淡出
// 重放照原声专辑版（music\Moongrains-Laura Shigihara.mp3，2:26）的顺序：平时版 30–43 → 换带鼓版 4C–57 → 换回平时版 48–4B。
// 比对见 设计与计划.md；专辑在 51 和 52 之间多了 1 小节空档，游戏文件里没有，这里不放。
const NORMAL1 = Array.from({ length: 20 }, (_, k) => 'n' + (0x30 + k).toString(16));
const DRUMS = ['d4c', 'd4d', 'd4e', 'd4f', 'o50', 'o51', 'o52', 'o53', 'o54', 'o55', 'o56', 'o57'];
export const SEQ = ['o54', 'o55', 'o56', 'o57', 'o58', 'o59', 'o5a', 'o5b', 'o4e', 'o4f', 'o50', 'o51', 'o52', 'o53',
  'o54', 'o55', 'o56', 'o57', ...NORMAL1, ...DRUMS, 'm48', 'n49', 'n4a', 'n4b'];
export const MUTE = [];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 14, OUTRO = SEQ.length - 1;
export const REPLAY_AT = 18;
const N = (o) => REPLAY_AT + (o - 0x30);          // 平时版 30–43 → 窗口号
const DW = REPLAY_AT + 20;                          // 换带鼓版的窗口（4C）
const D = (o) => DW + (o - 0x4c);                   // 带鼓版 4C–57 → 窗口号
const BACK = DW + 12;                               // 换回平时版的窗口（48）
const END = SEQ.length;

// 行序 = 醒来顺序（从下往上一行挨一行亮，不隔着没醒的行）
export const LAYER_ORDER = ['tamb', 'kick', 'strings', 'pluck', 'tuba', 'snare', 'piano'];
export const ENTRY = {
  tamb: [2, 0], kick: [3, 0], strings: [4, 0], pluck: [10, 0],
  tuba: [12, 0], snare: [12, 32], piano: [13, 0],
};
// 全部归位后接着放 56、57，从最上面一行往下逐层退场（到点前 1 秒收到 0）；
// 铃鼓最后走，一直打到 57 结束，“准备—放置—种植”压在它最后一秒上，平时版接在下一个强拍（两版同速，拍子连着）
export const EXIT = {
  piano: [16, 16], snare: [16, 32], tuba: [16, 48], pluck: [17, 0], strings: [17, 16], kick: [17, 32], tamb: [18, 0],
};
// 重放：每层在重放里第一次有音时咖啡豆叫醒，醒了就不再睡（用户定）。
// 第一个音（scratchpad ana/first.mjs）：拨弦 30:0、弦乐 34:0、大号 3B:56（平时版）；底鼓 4C:0、军鼓 4C:4、铃鼓 4E:0、钢琴 51:58（带鼓版）
export const REPLAY = {
  at: REPLAY_AT,
  spans: {
    pluck: [[N(0x30), 0, END, 0]], strings: [[N(0x34), 0, END, 0]], tuba: [[N(0x3b), 56, END, 0]],
    kick: [[DW, 0, END, 0]], snare: [[DW, 4, END, 0]], tamb: [[D(0x4e), 0, END, 0]], piano: [[D(0x51), 58, END, 0]],
  },
};
export const READY = T(REPLAY_AT) - 1.1;          // “种植！”落在平时版第一拍
export const layerOn = makeLayerOn(T, DROP, ENTRY, MUTE, { EXIT, REPLAY });

// 字幕：草稿，每条上屏前都要从 events.json / 小节.mjs 核实，写进 设计与计划.md
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Moongrains', sub: '植物大战僵尸 · 黑夜关卡BGM', hook: '僵尸一多，整首换一版' },
  { t0: T(2), t1: T(3), layer: 'tamb', text: '铃鼓：每拍两下，有的拍尾再补一下' },
  { t0: T(3), t1: T(4), layer: 'kick', text: '底鼓：每小节6下，只有2下在拍上' },
  { t0: T(4), t1: T(5), layer: 'strings', text: '弦乐：低音提琴4小节一个循环' },
  { t0: T(5), t1: T(6), layer: 'strings', text: '弦乐：每半小节换一个和弦', sub: '4个音一起按住' },
  { t0: T(6), t1: T(8), layer: 'kick', text: '底鼓：整首几乎没换过节奏', sub: '28小节里，26小节是同样的6下' },
  { t0: T(8), t1: T(10), kind: 'burst', text: '游戏里，平时放的是没鼓的版本', sub: '僵尸≥10只，整首换成这一版', rows: ['strings', 'kick', 'tamb'] },
  { t0: T(10), t1: T(12), layer: 'pluck', text: '拨弦的回声是手写的', sub: '每个音晚半拍再弹一遍，音量只有1/6', echoArrows: 2 },
  { t0: T(12), t1: T(13), layer: 'tuba', text: '大号在拍上，军鼓在后半拍' },
  { t0: T(13), t1: T(14), layer: 'piano', text: '钢琴：2小节50个音，全曲最忙' },
  { t0: T(14), t1: T(16), kind: 'full', text: '18个声道，全部归位' },
  { t0: T(16), t1: T(18), text: '那游戏一开局，放的是哪一版？' },
  // 重放：只讲音乐，讲清楚什么时候换成带鼓版、什么时候换回来（出处见 设计与计划.md）
  { t0: T(N(0x30)), t1: T(N(0x32)), text: '游戏一开局，放的是没鼓的这一版', sub: '下面照原声专辑的顺序，从头放到尾' },
  { t0: T(N(0x32)), t1: T(N(0x34)), layer: 'pluck', text: '前8小节，拨弦和竖琴跟带鼓版一个音不差', sub: '带鼓版只是多了鼓和低音提琴' },
  { t0: T(N(0x34)), t1: T(N(0x38)), layer: 'strings', text: '第9到16小节，带鼓版里没有', sub: '弦乐第一次进来，拨弦竖琴也换了一套' },
  { t0: T(N(0x38)), t1: T(N(0x3c)), layer: 'pluck', text: '第17到24小节，又是开头那8小节', sub: '最后一拍，大号先探出两个音' },
  { t0: T(N(0x3c)), t1: T(N(0x3e)), layer: 'tuba', text: '大号：从第25小节起，这一版它吹旋律', sub: '带鼓版里，它只一个半音一个半音往下走' },
  { t0: T(N(0x3e)), t1: T(N(0x40)), layer: 'tuba', text: '大号也有手写回声', sub: '每个音晚半拍再吹一遍，很轻' },
  { t0: T(N(0x40)), t1: T(N(0x42)), layer: 'tuba', text: '第33小节，大号把旋律再吹一遍', sub: '这次弦乐在下面按住和弦' },
  { t0: T(N(0x42)), t1: T(DW), kind: 'burst', text: '游戏里僵尸≥10只，或“一大波”警告一出', sub: '等这两小节放完，就换成带鼓版', rows: ['pluck', 'strings', 'tuba'] },
  { t0: T(DW), t1: T(D(0x4d)), layer: 'kick', text: '换版：带鼓版从一段鼓的过门进来', sub: '平时版4秒内淡出，在后台没声音地接着走' },
  { t0: T(D(0x4d)), t1: T(D(0x4e)), layer: 'strings', text: '弦乐在E和F之间来回', sub: '第2小节低音提琴进来：E、G#、B、E，一级级往上' },
  { t0: T(D(0x4e)), t1: T(D(0x50)), layer: 'tamb', text: '铃鼓和拨弦进来，带鼓版正式开始', sub: '就是前面一层层叠起来的那一版' },
  { t0: T(D(0x50)), t1: T(D(0x52)), text: '换上以后，至少放8秒', sub: '之后屏幕上僵尸一少于4只，就换回去' },
  { t0: T(D(0x52)), t1: T(D(0x56)), layer: 'piano', text: '钢琴：2小节50个音，全曲最忙', sub: '平时版里，钢琴只在快结束时出来' },
  { t0: T(D(0x56)), t1: T(BACK), kind: 'burst', text: '换回去时，鼓8秒内淡出', sub: '平时版从后台淡回来', rows: ['tamb', 'kick', 'snare'] },
  { t0: T(BACK), t1: T(BACK + 2), layer: 'piano', text: '换回没鼓的这一版，最后8小节', sub: '钢琴从高往低一级级弹下来' },
  { t0: T(BACK + 2), t1: T(BACK + 3), layer: 'tuba', text: '大号在下面绕着E挪半音', sub: 'F、E、D#、E' },
  { t0: T(BACK + 3), t1: T(END), text: '游戏里放完接回第1小节，一直循环' },
];

// ---------------------------------------------------------------- 场景
// 前院夜景即音序器：一行草坪 = 一层。白天 background1，夜里 background2，篱笆前摆墓碑。
// 左边是冒险模式第 2 章（黑夜）拿到的蘑菇；蘑菇白天睡觉，咖啡豆叫醒。
export const 场景 = {
  map: 'lawn',
  day: 'IMAGE_BACKGROUND1', night: 'IMAGE_BACKGROUND2',
  rowH: 108, cellW: 100, ground: true, shadowScale: 0,   // 格子收窄到 100：第 62 行的音符画在网格右边上，要留出地方
  graves: [[1180, 0, 0.9], [1420, 2, 0.85], [1660, 1, 0.9]],
  LAYER: {
    tamb: { name: '铃鼓', ch: 'CH 14–15', plant: 'Puffshroom', scale: 1.3, color: '#ffe45c', dx: 6, dy: 4, pad: 'hat' },
    kick: { name: '底鼓', ch: 'CH 13–16', plant: 'DoomShroom', scale: 0.74, color: '#ff4f6d', dx: 0, dy: 10, pad: 'kick' },
    snare: { name: '军鼓', ch: 'CH 14 16 17', plant: 'Fumeshroom', scale: 0.8, color: '#ff9cf1', dx: -4, dy: 6, pad: 'snare' },
    strings: { name: '弦乐', ch: 'CH 4–13', plant: 'ScaredyShroom', scale: 0.86, color: '#b98cff', dx: 0, dy: 4 },
    tuba: { name: '大号', ch: 'CH 7–8', plant: 'Iceshroom', scale: 0.78, color: '#ffb347', dx: 0, dy: 6 },
    pluck: { name: '拨弦竖琴', ch: 'CH 0–4', plant: 'Hypnoshroom', scale: 0.8, color: '#5cf2d6', dx: 0, dy: 6 },
    piano: { name: '钢琴', ch: 'CH 9–13', plant: 'SunShroom', anim: 'anim_bigidle', sleep: 'anim_bigsleep', scale: 0.95, color: '#8dff6b', dx: 0, dy: 6 },
  },
  cameraPulse: 'kick',
  OUTRO_SLEEP: { tamb: 0, kick: 0, snare: 0, tuba: 0.2, piano: 0.6, strings: 1.4, pluck: 2.2 },
};

export const 片尾 = ['Moongrains', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL, 2.52],
  hx: 1010,
  h: [['黑夜关BGM', 112, '#b8f24a', 'g', 330], ['拆成', 120, '#ffe45c', '', 500], ['18个声道', 140, '#ffe45c', '', 650], ['僵尸一多，整首换一版', 54, '#ff8f6b', '', 790], ['Moongrains', 56, '#fff3c4', 'latin', 880]],
  v: [['黑夜关BGM', 112, '#b8f24a', 'g', 170], ['拆成18个声道', 140, '#ffe45c', '', 330], ['僵尸一多，整首换一版', 68, '#ff8f6b', '', 470], ['Moongrains', 58, '#fff3c4', 'latin', 560]],
};

// ---------------------------------------------------------------- 混音
export const 混音 = {
  pre: 'o53',
  SECTIONS: [
    { from: 0, to: 2, target: 0 }, { from: 2, to: 3, target: -10 }, { from: 3, to: 4, target: -8 },
    { from: 4, to: 10, target: -6 }, { from: 10, to: 12, target: -3.5 },
    { from: 12, to: 13, target: -2 }, { from: 13, to: 14, target: -1 }, { from: 14, to: 16, target: 0 },
    { from: 16, to: SEQ.length, target: null },   // 退场和重放沿用全开的增益：两版之间原有的音量差保留
  ],
  sfx: [{ file: 'sounds/readysetplant.ogg', t: READY, db: -9 }],
  DUCK_DB: -3.5,
  target: -14, ceiling: -2.8,
  outroFade: [OUTRO, 16, OUTRO, 60],
};
