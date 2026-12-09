// 僵王博士 · Brainiac Maniac（最终 Boss 关）。按第 17 期屋顶的模板做，换 Boss 战色调。
// 开头：钩子（没有僵王）→ 音乐停，安静一下 → 僵王像游戏里一样走进来（两脚落地两声），之后一直在场上 → “准备—放置—种植！”→ 每醒一层种一个西瓜投手，
// 六个种齐，僵王伸手把房车砸下来，音乐停住，压扁的瓜消失后接着放。
// 一期的全部内容都在这个文件里：曲目怎么切、层怎么分、时间线、字幕、场景、混音目标、封面。
// 画面（浏览器）和音频工具（Node）都直接 import 它。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// mainmusic.mo3 里 Boss 曲从 order 0x9E 开始（Music.cpp: MUSIC_TUNE_FINAL_BOSS_BRAINIAC_MANIAC），A4 结尾 B9E 跳回 9E。
// speed 2、tempo 80：每行 3000 帧 = 62.5 ms，8 行一拍 = 120 BPM。每个 pattern 256 行（16 秒），没有短循环，
// 所以窗口是 order 里的一段 64 行（row = 从第几行起），全片按原曲顺序走：A4 后半 → 9E → 9F → A0 → A1 → A2 → A3 → A4，放到 A4 末尾（跳回 9E 之前）整首结束。
const W64 = (order, k, from) => ({ order, row: 64 * k, rows: 64, ...(from !== undefined ? { from } : {}) });
export const 曲目 = {
  title: 'Brainiac Maniac',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 2, rowFrames: 3000,
  windows: {
    H0: W64(0xa4, 1), H1: W64(0xa4, 2), H2: W64(0xa4, 3),
    // 9E 从 A4 播起：A4 末尾 B9E 跳过来，和钩子之后的衔接一模一样
    E0: W64(0x9e, 0, 0xa4), E1: W64(0x9e, 1, 0xa4), E2: W64(0x9e, 2, 0xa4), E3: W64(0x9e, 3, 0xa4),
    F0: W64(0x9f, 0, 0x9e), F1: W64(0x9f, 1, 0x9e), F2: W64(0x9f, 2, 0x9e), F3: W64(0x9f, 3, 0x9e),
    A0: W64(0xa0, 0), A1: W64(0xa0, 1), A2: W64(0xa0, 2), A3: W64(0xa0, 3),
    B0: W64(0xa1, 0), B1: W64(0xa1, 1), B2: W64(0xa1, 2), B3: W64(0xa1, 3),
    C0: W64(0xa2, 0), C1: W64(0xa2, 1), C2: W64(0xa2, 2), C3: W64(0xa2, 3),
    D0: W64(0xa3, 0),   // A3 只有 64 行
    G0: W64(0xa4, 0),   // A4 第 0 段；A4 第 1–3 段就是 H0–H2，放完 B9E 跳回 9E，整首到头
  },
  // 层按乐器分（乐器从 1 数）：同一个声道里会换乐器（声道 6–8 是合成器，A0 段换成风琴；声道 7 在 A4 是 SH-101 贝斯）
  layers: [
    { name: 'piano', channels: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], onlyInstruments: [1] },
    { name: 'gtr', channels: [4, 5, 6], onlyInstruments: [73] },
    { name: 'kick', channels: [16, 17], onlyInstruments: [9, 25] },
    { name: 'snare', channels: [18], onlyInstruments: [70, 72, 61] },
    { name: 'hat', channels: [19], onlyInstruments: [71, 32, 24] },
    { name: 'bass', channels: [7, 9], onlyInstruments: [8, 75] },
    { name: 'synth', channels: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], onlyInstruments: [74, 28, 5, 7, 27] },
    { name: 'rev', channels: [16, 17, 18], onlyInstruments: [33] },
  ],
  echoVolBelow: 16,                 // 音量低于 16 的是手写回声
};

// ---------------------------------------------------------------- 时间线
// 窗口 2–3：drop 后的安静段（所有层都还没醒，音频静音，窗口名只是占位）；窗口 10：砸车后音乐停一个窗口（MUTE），出来接 F2——原曲本来的下一段
export const SEQ = ['H1', 'H2', 'E0', 'E0', 'E0', 'E1', 'E2', 'E3', 'F0', 'F1', 'F1', 'F2', 'F3', 'A0', 'A1', 'A2', 'A3', 'B0', 'B1', 'B2', 'B3',
  'C0', 'C1', 'C2', 'C3', 'D0', 'G0', 'H0', 'H1', 'H2'];
export const MUTE = [10];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 19, OUTRO = 29;   // 全部归位后把整首放完：A2–A4，最后一个窗口（A4 结尾）淡出

export const LAYER_ORDER = ['piano', 'gtr', 'kick', 'snare', 'hat', 'bass', 'synth', 'rev'];
// 每层在它真正开始弹的窗口醒来（贝斯只在 E2–F2、B1–B3 有音；反向镲每个 pattern 只在第 48 行响 1 下）。钢琴也等安静段过去才醒。
export const ENTRY = {
  piano: [4, 0], gtr: [5, 0], kick: [6, 0], synth: [7, 0], snare: [8, 0], bass: [9, 0], hat: [11, 0], rev: [12, 0],
};
export const layerOn = makeLayerOn(T, DROP, ENTRY, MUTE);
// 僵王入场：anim_enter 40 帧 12 fps（源码 PlayZombieReanim("anim_enter", ..., 12.0f)），走完落在 T(3, 24) 的拍点上；
// 外脚第 13 帧、内脚第 31 帧落地（脚的轨迹在这两帧停住）
const ENTER_END = T(3, 24);
export const 僵王 = { enterEnd: ENTER_END, enter0: ENTER_END - 39 / 12, steps: [13, 31] };

export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Brainiac Maniac', sub: '植物大战僵尸 · 僵王博士关卡BGM', hook: '20个声道，一个都没闲着' },
  { t0: T(4), t1: T(5), layer: 'piano', text: '钢琴：只有C、F、G、A#四个音', sub: '同样的两小节，连弹7遍' },
  { t0: T(5), t1: T(6), layer: 'gtr', text: '吉他：几乎只弹C和A#' },
  { t0: T(6), t1: T(7), layer: 'kick', text: '底鼓：每小节3下，只有第1下在拍上' },
  { t0: T(7), t1: T(8), layer: 'synth', text: '合成器：几乎都在D#、F、G上', sub: '乐器名叫“Analog Power”' },
  { t0: T(8), t1: T(9), layer: 'snare', text: '军鼓：一小节两种声音', sub: '先一下“laser dabs”，再两下“industrial snare”' },
  { t0: T(9), t1: T(10), layer: 'bass', text: '贝斯：一小节只弹一两个音' },
  { t0: T(10), t1: T(11), text: '一车下去，六个瓜全扁了', sub: '房车砸中2行×3列，格子里的植物全部压扁' },
  { t0: T(11), t1: T(12), layer: 'hat', text: '激光：每拍4格响3格', sub: '乐器名就叫“laser crabs”' },
  { t0: T(12), t1: T(13), layer: 'rev', text: '反向镲：16秒才响1下', sub: '乐器名就叫“reverse cymbal”' },
  { t0: T(13), t1: T(14), layer: 'synth', text: '合成器：这8小节换成风琴', sub: '乐器名“organc4”' },
  { t0: T(14), t1: T(15), layer: 'piano', text: '钢琴的回声是手写的', sub: '另两个声道晚半拍再弹，音量只有1/9', echoArrows: 2 },
  { t0: T(15), t1: T(17), text: '游戏里，这首不“加鼓”', sub: '别的关僵尸≥10只才加鼓，这首鼓一直都在' },
  { t0: T(17), t1: T(19), layer: 'piano', text: '钢琴：这4小节一个音都没有' },
  { t0: T(19), t1: T(21), kind: 'full', text: '20个声道，全部归位' },
  // 全部归位后整首放完，上方讲这一关（出处都是反编译源码，见 设计与计划.md）
  { t0: T(21), t1: T(22), text: '这是冒险模式的最后一关', sub: '第50关（5-10），夜里的屋顶' },
  { t0: T(22), t1: T(23), text: '僵王：40000点血', sub: '普通僵尸270点，约等于148只' },
  { t0: T(23), t1: T(24), text: '植物全靠传送带送来', sub: '花盆、西瓜、卷心菜、玉米、辣椒、寒冰菇' },
  { t0: T(24), t1: T(25), text: '它会低头吐球', sub: '一半是火球，一半是冰球，碾过一整行' },
  { t0: T(25), t1: T(26), text: '寒冰菇灭火球，辣椒化冰球', sub: '反过来不管用' },
  { t0: T(26), t1: T(27), text: '血掉到八成，放蹦极僵尸', sub: '掉到一半，马上砸一次车' },
  { t0: T(27), t1: T(28), text: '它还会亲手往场上放僵尸', sub: '先普通，再路障、铁桶，最后12种随机' },
  { t0: T(28), t1: T(29), text: '房车不止砸开场那一下', sub: '之后每次到点：1/4砸车，3/4放蹦极' },
];

// ---------------------------------------------------------------- 场景
export const 场景 = {
  map: 'boss',
  day: 'IMAGE_BACKGROUND5', night: 'IMAGE_BACKGROUND6BOSS',
  pot: true, rowH: 100, cellW: 82,     // 格宽收到 82，网格右边（x > 1500）留给僵王的腿
  LAYER: {
    piano: { name: '钢琴', ch: 'CH 0–3', plant: 'Puffshroom', scale: 1.3, color: '#7bdcff', dx: 6, dy: 4 },
    gtr: { name: '吉他', ch: 'CH 4–5', plant: 'ScaredyShroom', scale: 0.86, color: '#ffb347', dx: 0, dy: 4 },
    kick: { name: '底鼓', ch: 'CH 17', plant: 'DoomShroom', scale: 0.74, color: '#ff4f6d', dx: 0, dy: 10, pad: 'kick' },
    snare: { name: '军鼓', ch: 'CH 18', plant: 'Fumeshroom', scale: 0.8, color: '#ff9cf1', dx: -4, dy: 6, pad: 'snare' },
    hat: { name: '激光', ch: 'CH 19', plant: 'Hypnoshroom', scale: 0.8, color: '#9dff5c', dx: 0, dy: 6, pad: 'hat' },
    bass: { name: '贝斯', ch: 'CH 7 9', plant: 'GloomShroom', scale: 0.74, color: '#b98cff', dx: 0, dy: 8 },
    synth: { name: '合成器', ch: 'CH 6–16', plant: 'SunShroom', anim: 'anim_bigidle', sleep: 'anim_bigsleep', scale: 0.95, color: '#ffe45c', dx: 0, dy: 6 },
    rev: { name: '反向镲', ch: 'CH 16–18', plant: 'Iceshroom', scale: 0.78, color: '#c8f4ff', dx: 0, dy: 6, pad: 'ring', drum: true },
  },
  hatClosedIns: 32,
  cameraPulse: 'kick',
  OUTRO_SLEEP: { rev: 0.0, hat: 0.2, snare: 0.4, kick: 0.6, gtr: 0.8, bass: 1.2, synth: 1.8, piano: 2.6 },
};

export const 片尾 = ['Brainiac Maniac', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL, 2.52],
  hx: 1010,
  h: [['僵王博士BGM', 112, '#b8f24a', 'g', 330], ['拆成', 120, '#ffe45c', '', 500], ['20个声道', 140, '#ffe45c', '', 650], ['一车六瓜的背景音乐', 54, '#ff8f6b', '', 790], ['Brainiac Maniac', 56, '#fff3c4', 'latin', 880]],
  v: [['僵王博士BGM', 112, '#b8f24a', 'g', 170], ['拆成20个声道', 140, '#ffe45c', '', 330], ['一车六瓜的背景音乐', 68, '#ff8f6b', '', 470], ['Brainiac Maniac', 58, '#fff3c4', 'latin', 560]],
};

// ---------------------------------------------------------------- 混音
export const 混音 = {
  pre: 'H0',
  // 窗口 2–3（安静段）、10（砸车停顿）没有音乐，null = 沿用上一段的增益（只影响叠在上面的游戏音效）
  SECTIONS: [
    { from: 0, to: 2, target: 0 }, { from: 2, to: 4, target: null }, { from: 4, to: 5, target: -10 }, { from: 5, to: 6, target: -8 },
    { from: 6, to: 7, target: -6.5 }, { from: 7, to: 8, target: -5.5 }, { from: 8, to: 9, target: -4.5 },
    { from: 9, to: 10, target: -3.5 }, { from: 10, to: 11, target: null }, { from: 11, to: 12, target: -2.5 }, { from: 12, to: 19, target: -2 },
    { from: 19, to: 21, target: 0 }, { from: 21, to: 30, target: null },   // A2 以后沿用全开的增益，保留原曲自己的起伏
  ],
  DUCK_DB: -3.5, noDuck: ['rev'],
  target: -14, ceiling: -2.8,
  outroFade: [OUTRO, 16, OUTRO, 60],
  // 游戏原音效：僵王出场后“准备—放置—种植！”（CutScene：Boss 关先放僵王入场，再放 READYSETPLANT）；
  // 房车落地 SOUND_RVTHROW（源码 BossRVLanding）
  sfx: [
    // 入场两步：BossStompContact 踩地时放 FOLEY_THUMP（TodFoley：SOUND_GARGANTUAR_THUMP）
    ...僵王.steps.map((f) => ({ file: 'sounds/gargantuar_thump.ogg', t: 僵王.enter0 + f / 12, db: -10 })),
    { file: 'sounds/readysetplant.ogg', t: T(4) - 1.1, db: -9 },
    { file: 'sounds/RVthrow.ogg', t: T(10), db: -11 },
  ],
};
