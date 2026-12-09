// 选卡 · Choose Your Seeds（重置版）。Music.cpp：MUSIC_TUNE_CHOOSE_YOUR_SEEDS，入口 0x7A。主文件 0–29 全开，没有加鼓机制（UpdateMusicBurst 不管这首）。
// 老版是第 18 期（11-01，做法和模板不同）；这一版照第 17 期模板：白天前院、6 只蘑菇夜里全醒 → 天亮睡 → 咖啡豆叫醒 → 再入夜（用户 11-25 定方案 A）。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// speed 3、tempo 100：每行 3600 帧 = 75 ms（节拍.mjs 实测）。12/8 拍：一拍 12 行（附点四分 = 0.9 秒，≈ 66.7 BPM），一小节 48 行 = 3.6 秒。
// order 7A（pattern 104）第 47 行 D00：只放 48 行 = 1 小节（A）。order 7B（pattern 105）240 行 = 5 小节 A B C D A，第 239 行 B7B 跳回自己。
// 游戏里实际放的：A │ A B C D A │ A B C D A │ …… 真正不同的只有 4 小节。
// 7B 最后一小节（第 192–239 行）和第一小节音符相同，只少了声道 8 第 0 行弦乐的 B。
// 采样实际音高（分析/测音高.mjs）：钢琴（乐器 1）比 tracker 低 1 个八度，弦乐（乐器 5 strings - e4）低 2 个八度。
// 声道 10–29 在 7A、7B 里一个音都没有，但 libopenmpt 从 order 0 跳到 7A 时，order 0 第 0 行声道 24 的 C-6（乐器 9）没被掐掉，
// 一直挂着（峰值 0.054，整首都在）——是跳播带出来的，不是这首曲子的音，所以全部窗口静音 10–29。
const QUIET = Array.from({ length: 20 }, (_, k) => 10 + k);
const B7 = (row, occurrence = 1) => ({ order: 0x7b, row, rows: 48, from: 0x7a, occurrence, muteChannels: QUIET });
// 调：E 小调（一个升号 F♯）。D♯ 是导音；A♯ 往上解决到 B（A 段 B A♯ … A♯ B）；C 段 F♯ 大三和弦里的 C♯、A♯（往 B 去）
export const 调 = { key: 'E minor' };
export const 曲目 = {
  title: 'Choose Your Seeds',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 3, rowFrames: 3600,
  windows: {
    S: { order: 0x7a, from: 0x7a, muteChannels: QUIET },   // 游戏开局：7A 从静音开始（前一个 order 79 是空的分隔 pattern 199）
    G0: B7(0, 0),                     // 7A 之后第一次进 7B
    A0: B7(0), B: B7(48), C: B7(96), D: B7(144), A4: B7(192),   // 循环里的一圈（第二次进 7B），衔接和原曲一样
    // 层醒来的那一小节：这一层从小节第一行冷启动，不带前一小节的尾音（11-25 用户：弦乐一开就已经响了半个音——C 段最后的 E 拖进 D 段约 8 行）
    C_chord: { ...B7(96), cold: ['chord'] }, D_strings: { ...B7(144), cold: ['strings'] }, A4_echo: { ...B7(192), cold: ['echo'] },
    A0_counter: { ...B7(0), cold: ['counter'] }, A4_melody: { ...B7(192), cold: ['melody'] },
  },
  layers: [
    { name: 'bass', channels: [0] },
    { name: 'chord', channels: [1] },
    { name: 'strings', channels: [8, 9] },
    { name: 'echo', channels: [4, 5, 6, 7] },
    { name: 'counter', channels: [2] },
    { name: 'melody', channels: [3] },
  ],
  insTranspose: { 1: -12, 5: -24 },
  echoVolBelow: 16,
};

// ---------------------------------------------------------------- 时间线
// 一窗 = 1 小节。全程顺着游戏的顺序往下放（D → A → A → B → C → D → A → A …），不跳回。
// 钩子 = 每圈交界的两个 A（7B 最后一小节 + 下一圈第一小节）→ drop 到 B 只剩低音 → 每窗叫醒一层 → 主旋律在 A 醒
// → B C 全部归位 → D 从上往下退场 → “准备—放置—种植！” → 照游戏开局重放一圈：7A、7B 的 A B C D A。
// drop 那一刀：A0 → B，原曲本来就这么接，只是除低音外全切掉。
const STACK = ['A4', 'A0', 'B', 'C_chord', 'D_strings', 'A4_echo', 'A0_counter', 'B', 'C', 'D', 'A4_melody', 'A0', 'B', 'C', 'D'];
const RSEQ = ['S', 'G0', 'B', 'C', 'D', 'A4'];
export const SEQ = [...STACK, ...RSEQ];
export const MUTE = [];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 48, barRows: 48, preRows: 12, SEQ, tail: 1.5 });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 12, OUTRO = SEQ.length - 1;
export const REPLAY_AT = STACK.length;   // 15
const END = SEQ.length;

// 行序 = 醒来顺序（从下往上）：低音 → 和弦 → 弦乐 → 回声与和声 → 副旋律 → 主旋律
export const LAYER_ORDER = ['bass', 'chord', 'strings', 'echo', 'counter', 'melody'];
export const ENTRY = {
  bass: [2, 0],      // B：A C B F♯
  chord: [3, 0],     // C：第 12 行 G、第 36 行 A♯
  strings: [4, 0],   // D：第 0 行 C、第 24 行 B
  echo: [5, 0],      // A：全是弱音回声
  counter: [6, 0],   // A：B A♯ E A♯
  melody: [10, 0],   // A：C B G B
};
// 退场：D（窗口 14）从上往下每 8 行一层，低音一直弹到红字
export const EXIT = { melody: [14, 0], counter: [14, 8], echo: [14, 16], strings: [14, 24], chord: [14, 32], bass: [REPLAY_AT, 0] };
// 重放：7A 里六层都有音，每层在它第一个音的时候叫醒
export const REPLAY = {
  at: REPLAY_AT,
  spans: {
    bass: [[REPLAY_AT, 0, END, 0]], strings: [[REPLAY_AT, 0, END, 0]], counter: [[REPLAY_AT, 0, END, 0]],
    echo: [[REPLAY_AT, 4, END, 0]], melody: [[REPLAY_AT, 6, END, 0]], chord: [[REPLAY_AT, 12, END, 0]],
  },
};
export const READY = T(REPLAY_AT) - 1.1;
export const layerOn = makeLayerOn(T, DROP, ENTRY, MUTE, { EXIT, REPLAY });

// 字幕：出处见 设计与计划.md「字幕依据」
export const CAPTIONS = [
  { t0: T(0, -12), t1: T(2), kind: 'title', text: 'Choose Your Seeds', sub: '植物大战僵尸 · 选卡BGM', hook: '整首只有4小节' },
  { t0: T(2), t1: T(3), layer: 'bass', text: '低音：每拍一个音', sub: 'A、C、B、F♯' },
  { t0: T(3), t1: T(4), layer: 'chord', text: '和弦：只弹第2、4拍', sub: 'G、A♯，和低音凑成和弦' },
  { t0: T(4), t1: T(5), layer: 'strings', text: '弦乐：一小节只拉一两个音', sub: 'C、B，拖得很长' },
  { t0: T(5), t1: T(6), layer: 'echo', text: '回声：音量只有原声的1/8', sub: '原声还没出场，回声先到了' },
  { t0: T(6), t1: T(7), layer: 'counter', text: '副旋律：B、A♯、E、A♯', sub: '回声晚4行，跟着再弹一遍', echoArrows: 2 },
  { t0: T(7), t1: T(8), layer: 'echo', text: '回声这一行，到这里不只是回声', sub: '和声音，音量和主旋律一样' },
  { t0: T(8), t1: T(9), layer: 'chord', text: '和弦：G、A♯', sub: '后半小节，几层合起来是 F♯、A♯、C♯、E', 乐理: 'F♯ 在低音、C♯ E 在主旋律和回声行（第 24 行起）' },
  { t0: T(9), t1: T(10), layer: 'bass', text: '第4小节：A、E、B、D♯', sub: '落在 D♯，把人推回开头' },
  { t0: T(10), t1: T(11), layer: 'melody', text: '主旋律：C、B、G、B', sub: '和副旋律一人一下交替' },
  { t0: T(11), t1: T(12), layer: 'melody', text: '开头这小节，每圈连弹两遍', sub: '循环的最后一小节就是它' },
  { t0: T(12), t1: T(14), kind: 'full', text: '6层，全部归位', subs: [[T(12), '主旋律：E、C、F♯'], [T(13), 'E、D♯、C♯，一级级往下']] },
  { t0: T(14), t1: T(REPLAY_AT), text: '从上往下，一层层退场', sub: '低音最后走' },
  // 重放：照游戏开局，7A 一小节 + 7B 一圈
  { t0: T(REPLAY_AT), t1: T(REPLAY_AT + 1), text: '从游戏开局放一遍', sub: '先弹一小节开头' },
  { t0: T(REPLAY_AT + 1), t1: T(REPLAY_AT + 2), text: '然后进循环：一圈5小节', sub: '第一小节，又是开头' },
  { t0: T(REPLAY_AT + 2), t1: T(REPLAY_AT + 5), text: '中间3小节，主旋律一路往下', subs: [[T(REPLAY_AT + 2), 'E、C、F♯'], [T(REPLAY_AT + 3), 'E、D♯、C♯'], [T(REPLAY_AT + 4), 'C、B、A、F♯']] },
  { t0: T(REPLAY_AT + 5), t1: T(END), text: '第5小节回到开头', sub: '只少了弦乐的一个 B' },
];

// ---------------------------------------------------------------- 场景
// 白天前院（lawn.js）：background1 白天、background2 夜里。照片尾曲那期，蘑菇夜里醒、白天睡、咖啡豆叫醒。
// 一小节 24 格 = 12/8 拍的十六分音符（一格 2 行，6 格一拍）：主旋律和回声有落在第 6、10、22、26、46 行的音，12 格放不准
export const 场景 = {
  map: 'lawn',
  day: 'IMAGE_BACKGROUND1', night: 'IMAGE_BACKGROUND2',
  rowH: 112, cellW: 66, labelW: 120, plantW: 160, steps: 24, ground: true, shadowScale: 0,
  LAYER: {
    bass: { name: '低音', ch: 'CH 0', plant: 'DoomShroom', scale: 0.72, color: '#b98cff', dx: 0, dy: 6, ins: [1] },
    chord: { name: '和弦', ch: 'CH 1', plant: 'Fumeshroom', scale: 0.82, color: '#ff9cf1', dx: -2, dy: 5, ins: [1] },
    strings: { name: '弦乐', ch: 'CH 8 9', plant: 'Iceshroom', scale: 0.82, color: '#4fd1e8', dx: 0, dy: 5, ins: [5] },
    echo: { name: '回声与和声', ch: 'CH 4–7', plant: 'ScaredyShroom', scale: 0.85, color: '#ffb347', dx: 0, dy: 5, ins: [1] },
    counter: { name: '副旋律', ch: 'CH 2', plant: 'Puffshroom', scale: 1.4, color: '#ffe45c', dx: 4, dy: 4, ins: [1] },
    melody: { name: '主旋律', ch: 'CH 3', plant: 'Hypnoshroom', scale: 0.82, color: '#8dff6b', dx: 0, dy: 5, ins: [1] },
  },
  OUTRO_SLEEP: { bass: 0, chord: 0.3, strings: 0.6, echo: 0.9, counter: 1.2, melody: 1.6 },
};

export const 片尾 = ['Choose Your Seeds', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL, 1.2],
  hx: 960,
  h: [['选卡BGM', 130, '#b8f24a', 'g', 300], ['拆成', 110, '#ffe45c', '', 450], ['6层', 150, '#ffe45c', '', 610], ['整首只有4小节', 64, '#ff8f6b', '', 740], ['Choose Your Seeds', 64, '#fff3c4', 'latin', 840]],
  v: [['选卡BGM', 130, '#b8f24a', 'g', 170], ['拆成6层', 140, '#ffe45c', '', 330], ['整首只有4小节', 70, '#ff8f6b', '', 450], ['Choose Your Seeds', 60, '#fff3c4', 'latin', 540]],
};

// ---------------------------------------------------------------- 混音
export const 混音 = {
  pre: 'D',
  SECTIONS: [
    { from: -1, to: 0, target: -2 },
    { from: 0, to: 2, target: 0 }, { from: 2, to: 3, target: -10 }, { from: 3, to: 4, target: -8 },
    { from: 4, to: 5, target: -6.5 }, { from: 5, to: 6, target: -5.5 }, { from: 6, to: 10, target: -3.5 },
    { from: 10, to: 12, target: -1 },
    { from: 12, to: 14, target: 0 },
    { from: 14, to: REPLAY_AT, target: null },
    { from: REPLAY_AT, to: SEQ.length, target: null },
  ],
  sfx: [{ file: 'sounds/readysetplant.ogg', t: READY, db: -9 }],
  // 11-25 用户：“弦乐出来的那一下有点抢那个音了”。弦乐音量 40（钢琴 32）又是长音，进场时其他层还被压 3.5 dB，
  // D 段第 0 行低音的 A 被弦乐的 C 盖住 → 弦乐进场不压别的层，弦乐整层 −3 dB
  DUCK_DB: -3.5, noDuck: ['strings'],
  layerDb: { strings: -3 },
  target: -14, ceiling: -3.2,
  outroFade: [OUTRO, 24, OUTRO, 48],
};
