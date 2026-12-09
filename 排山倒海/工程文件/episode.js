// 排山倒海 · Ultimate Battle（小游戏「排山倒海」Column Like You See 'Em 的配乐）。照第 17 期屋顶的模板做。
// 一期的全部内容都在这个文件里：曲目怎么切、层怎么分、时间线、字幕、场景、混音目标、封面。
// 画面（浏览器）和音频工具（Node）都直接 import 它。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// 游戏里：GAMEMODE_CHALLENGE_COLUMN 放 MUSIC_TUNE_CONVEYER（Music.cpp StartGameMusic），从 order 0xD4 开始，主文件 0–29 全开、不加鼓。
// 背景是屋顶 BACKGROUND_5_ROOF（Board.cpp PickBackground）。速度 2、tempo 80：每行 3000 帧 = 62.5 ms，8 行一拍 = 120 BPM。
// 这首的 pattern 是 256 行（16 秒）一个，窗口取其中 64 行（2 小节 = 4 秒）。
// 原曲顺序 d4 d5 d6 d7 d8 d9 da db → 跳回 d5。本期从 d9 一路连续放到 d5：d9/da 是同一段两小节律动反复 8 遍，用来一层层叫醒。
// 重放的窗口：d4–da 各 4 个，db 只有 2 个（128 行）
const RPL = [0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xdb].flatMap((o) => (o === 0xdb ? [0, 1] : [0, 1, 2, 3]).map((i) => [o, i]));
const w = (order, i, from) => ({ order, row: i * 64, rows: 64, ...(from !== undefined ? { from } : {}) });
// 调：A 小调（完整版重渲时补上，乐理报告.md 核对）
export const 调 = { key: 'A minor' };
export const 曲目 = {
  title: 'Ultimate Battle',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 2, rowFrames: 3000,
  windows: {
    P: w(0xd8, 3),                                  // 预备拍：d8 最后 8 行
    A: w(0xd9, 0), B: w(0xd9, 1), C: w(0xd9, 2), D: w(0xd9, 3),
    E: w(0xda, 0), F: w(0xda, 1), G: w(0xda, 2), H: w(0xda, 3),
    I: w(0xdb, 0), J: w(0xdb, 1),
    K: w(0xd5, 0, 0xdb), L: w(0xd5, 1, 0xdb), M: w(0xd5, 2, 0xdb),   // d5 是 db 末尾 BD5 跳过来的，从 db 开始播
    N: w(0xd5, 3, 0xdb), O: w(0xd6, 0, 0xdb),       // 3D 段接着原曲往下放：d5 → d6
    // 重放：从头 d4 一路放到 db（原声专辑 In-Game 版就是这个顺序放一遍，见 设计与计划.md）。每个窗口从前一个 order 播起，尾音是真的
    ...Object.fromEntries(RPL.map(([o, i]) => ['r' + o.toString(16) + i, w(o, i, Math.max(0xd4, o - 1))])),
  },
  // 层：声道 0 起算，乐器 1 起算。这首只用到声道 0–19
  layers: [
    { name: 'crab', channels: [19] },            // 乐器 71 laser crabs
    { name: 'kick', channels: [16] },            // 65 smash bass drum
    { name: 'snare', channels: [17] },           // 70 industrial snare
    { name: 'bass', channels: [6, 7] },          // 40 resobass（d9/da 两个声道都是它）、6 Attacker Bass
    { name: 'piano', channels: [0, 1, 2] },      // 1 Piano
    { name: 'harp', channels: [3, 4, 5] },       // db/d5 马林巴 77（d9/da 里是竖琴 7，这一行到 db 才醒）
    { name: 'synth', channels: [8, 9, 10, 11, 12, 13] },   // d5 gamebox 80，d9/da 弦乐 5
    { name: 'perc', channels: [18] },            // 72 laser dabs、82 snarish drum
    { name: 'metal', channels: [14, 15] },       // 68/69 metal、24 open hat
  ],
  echoVolBelow: 16,                 // 音量低于 16 的是手写回声（钢琴、马林巴每个音后面那个小音）
};

// ---------------------------------------------------------------- 时间线
export const SEQ = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', ...RPL.map(([o, i]) => 'r' + o.toString(16) + i)];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 10, OUTRO = SEQ.length - 1;
// 12–14 是 3D 段；14 的第 24 行西瓜砸中，汁水糊满屏幕 → 红字“没听够？/那我们/再来一次！” → 15 起从头重放
export const REPLAY_AT = 15;
const R = (o, i) => REPLAY_AT + RPL.findIndex(([a, b]) => a === o && b === i);   // 重放里某个 order 的第 i 个窗口 → 窗口号
const END = SEQ.length;

// 3D 段（2026-11-11 重置）：归位以后，原版屋顶关从音轨上长出来 → 西瓜投手 → 砸橄榄球僵尸 → 汁水溅回音轨。见 3d/scene3d.js
export const 叠加 = '3d/scene3d.js';
export const 三维 = { at: 12, len: 12 };

// 从下往上的行序（第一个 = 最下面一行 = drop 之后唯一还在的层）
export const LAYER_ORDER = ['crab', 'kick', 'snare', 'bass', 'metal', 'piano', 'harp', 'synth', 'perc'];
// 最后两行睡到 FINAL：一颗咖啡豆种下去，按这一关的规则整列都种上，两只一起醒（旋律正好在 d5 进来）
export const ENTRY = {
  crab: [2, 0], kick: [3, 0], snare: [4, 0], bass: [5, 0], metal: [6, 0], piano: [7, 0], harp: [8, 0],
  synth: [FINAL, 0], perc: [FINAL, 0],
};
// 西瓜砸中（窗口 14 第 24 行）起，整首在 2.5 秒里缓缓淡出，红字压在淡出上，重放第一拍重新开始（用户定）
export const EXIT = Object.fromEntries(['crab', 'kick', 'snare', 'bass', 'metal', 'piano', 'harp', 'synth', 'perc'].map((l) => [l, [REPLAY_AT, 0]]));
// 重放：每层在重放里第一次有音时咖啡豆叫醒，醒了不再睡（layers.mjs：钢琴、马林巴 d4:0 第 0 行；
// 电子镲 d4:1 第 48 行、军鼓 50、金属 50、底鼓 54、打击乐 58，贝斯 d4:1 第 0 行；合成器 d5:0 第 0 行）
export const REPLAY = {
  at: REPLAY_AT,
  spans: {
    piano: [[R(0xd4, 0), 0, END, 0]], harp: [[R(0xd4, 0), 0, END, 0]], bass: [[R(0xd4, 1), 0, END, 0]],
    crab: [[R(0xd4, 1), 48, END, 0]], snare: [[R(0xd4, 1), 50, END, 0]], metal: [[R(0xd4, 1), 50, END, 0]],
    kick: [[R(0xd4, 1), 54, END, 0]], perc: [[R(0xd4, 1), 58, END, 0]], synth: [[R(0xd5, 0), 0, END, 0]],
  },
};
// 红字：游戏的“准备—放置—开始！”动画（三段一段接一段），三张图换成这三句；第三段落在重放第一拍
export const READY = T(REPLAY_AT) - 1.1;
export const READY_TEXT = ['没听够？', '那我们', '再来一次！'];
export const layerOn = makeLayerOn(T, DROP, ENTRY, [], { EXIT, REPLAY });

// 字幕（主字幕 92 px）。sub 是第二行小字。kind: title 开场标题 / full 全部归位
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Ultimate Battle', sub: '植物大战僵尸 · 排山倒海关卡BGM', hook: '这一关，种一颗就长一整列' },
  { t0: T(2), t1: T(3), layer: 'crab', text: '电子镲：每小节敲11下', sub: '鼓全停的那一段，它也没停' },
  { t0: T(3), t1: T(4), layer: 'kick', text: '底鼓：每小节只有第1下踩在拍上' },
  { t0: T(4), t1: T(5), layer: 'snare', text: '军鼓：只打第2、4拍' },
  { t0: T(5), t1: T(6), layer: 'bass', text: '贝斯：两个声道弹同一条线', sub: '几乎每个16分音符都有一个音' },
  { t0: T(6), t1: T(7), layer: 'metal', text: '金属：两小节只敲2下' },
  { t0: T(7), t1: T(8), layer: 'piano', text: '钢琴的回声是手写的', sub: '晚一个八分音符再弹一遍，音量只有1/6', echoArrows: 2 },
  { t0: T(8), t1: T(9), layer: 'harp', text: '马林巴：每个音都带一个小回声', sub: '也是晚一个八分音符，音量只有1/4', echoArrows: 2 },
  { t0: T(9), t1: T(10), text: '这首没有结尾', sub: '放到这里，跳回第2段接着循环' },
  { t0: T(10), t1: T(11), kind: 'full', text: '这一关种一颗，整列都种上', sub: '咖啡豆也一样：剩下2只一起醒' },
  { t0: T(11), t1: T(12), kind: 'full', text: '全部归位', sub: '20个声道，分在这9行里' },
  { t0: T(12, 24), t1: T(13, 32), text: '原版关卡：屋顶上先摆好8列花盆', sub: '传送带发西瓜投手、大嘴花、南瓜头……' },
  // 重放：只讲音乐，主要讲前面叠层没放过的小节（出处见 设计与计划.md）
  { t0: T(R(0xd4, 0), 20), t1: T(R(0xd4, 2)), layer: 'piano', text: '开头只有钢琴和马林巴', sub: '第3小节贝斯进来一个音，第4小节末打击乐先来一段过门' },
  { t0: T(R(0xd4, 2)), t1: T(R(0xd5, 0)), layer: 'kick', text: '第5小节，鼓才进来', sub: '照原声专辑的顺序，从头放到尾' },
  { t0: T(R(0xd6, 0)), t1: T(R(0xd6, 2)), layer: 'bass', text: '这16秒又放一遍，只有贝斯不一样', sub: '第一遍前4小节贝斯一个音没有，这一遍它弹起来了' },
  { t0: T(R(0xd7, 0)), t1: T(R(0xd7, 2)), layer: 'snare', text: '鼓换了一套', sub: '军鼓换了音色，底鼓2小节从8下变成11下' },
  { t0: T(R(0xd7, 3)), t1: T(R(0xd8, 0)), layer: 'harp', text: '竖琴：接过马林巴这一行', sub: '同样3个声道换了乐器，一直弹到最后8秒前' },
  { t0: T(R(0xd8, 0)), t1: T(R(0xd8, 1)), layer: 'crab', text: '鼓全停，只剩电子镲', sub: '合成器那一行也空了，下一小节换人' },
  { t0: T(R(0xd8, 1)), t1: T(R(0xd9, 0)), layer: 'synth', text: '弦乐：第3小节拉进来', sub: '合成器那6个声道换了乐器，一直拉到最后8秒前' },
  { t0: T(R(0xd9, 0)), t1: T(R(0xd9, 2)), text: '前面一层层叫醒用的，就是这一段', sub: '原曲里紧接着再放一遍，弦乐每个和弦多叠一个高音' },
  { t0: T(R(0xdb, 0)), t1: T(OUTRO), text: '最后8秒，和开头第5到8小节几乎一样', sub: '游戏里放完跳回第2段，一直循环' },
];

// ---------------------------------------------------------------- 场景
// 屋顶即音序器：一行瓦片 = 一层，16 格 = 1 小节的 16 分音符。白天 background5，夜里 background6boss。
// 每行左边一只花盆里的蘑菇（屋顶上种东西要花盆）。蘑菇白天睡觉，咖啡豆叫醒。
// 这一关的规则（Board.cpp：GAMEMODE_CHALLENGE_COLUMN 种下时对同一列每一行都种一遍）：FINAL 那一下画成整列一起种。
export const 场景 = {
  map: 'roof',
  day: 'IMAGE_BACKGROUND5', night: 'IMAGE_BACKGROUND6BOSS',
  pot: true, potGame: true,     // 蘑菇照游戏的偏移种进花盆（用户：植物没有种到花盆上）
  columnWake: FINAL,                // 这个窗口开头醒的几行：整列一道光，咖啡豆一起落下
  LAYER: {
    crab: { name: '电子镲', ch: 'CH 19', plant: 'Puffshroom', scale: 1.3, color: '#ffe45c', dx: 6, dy: 4, pad: 'hat' },
    kick: { name: '底鼓', ch: 'CH 16', plant: 'DoomShroom', scale: 0.74, color: '#ff4f6d', dx: 0, dy: 10, pad: 'kick' },
    snare: { name: '军鼓', ch: 'CH 17', plant: 'Fumeshroom', scale: 0.8, color: '#ff9cf1', dx: -4, dy: 6, pad: 'snare' },
    bass: { name: '贝斯', ch: 'CH 6–7', plant: 'GloomShroom', scale: 0.74, color: '#b98cff', dx: 0, dy: 8, ins: [6, 40] },   // 两种贝斯音色
    piano: { name: '钢琴', ch: 'CH 0–2', plant: 'SunShroom', anim: 'anim_bigidle', sleep: 'anim_bigsleep', scale: 0.95, color: '#8dff6b', dx: 0, dy: 6 },
    // 这两行中途换乐器，行名跟着换（工具/乐器.mjs 查；ins = 行名代表的乐器号）：
    // 声道 3–5 在 d7 最后两小节到 da 是竖琴 7（钩子 A/B 是 d9，也是竖琴）；声道 8–13 在 d8 第 3 小节到 da 是弦乐 5（钩子里也是）
    harp: { name: '马林巴', ch: 'CH 3–5', plant: 'ScaredyShroom', scale: 0.86, color: '#6fb7ff', dx: 0, dy: 4, ins: [77],
      rename: [[-Infinity, T(DROP), '竖琴'], [T(R(0xd7, 3)), T(R(0xdb, 0)), '竖琴']] },
    synth: { name: '合成器', ch: 'CH 8–13', plant: 'Hypnoshroom', scale: 0.8, color: '#5cf2d6', dx: 0, dy: 6, ins: [80],
      rename: [[-Infinity, T(DROP), '弦乐'], [T(R(0xd8, 1)), Infinity, '弦乐']] },
    perc: { name: '打击乐', ch: 'CH 18', plant: 'Iceshroom', scale: 0.78, color: '#c8f4ff', dx: 0, dy: 6, pad: 'scratch' },
    metal: { name: '金属', ch: 'CH 14–15', plant: 'Magnetshroom', scale: 0.78, color: '#ffb347', dx: 0, dy: 6, pad: 'ring' },
  },
  hatClosedIns: -1,                 // 电子镲只有一种乐器，都画一样大
  cameraPulse: 'kick',              // 底鼓让画面轻轻一缩放
  preRollFlash: 'crab',             // 预备拍里暗场随电子镲一亮
  // 片尾天亮后蘑菇依次睡去：先睡没在响的，最后睡还在响的（秒，从 OUTRO 窗口第 8 行算）
  OUTRO_SLEEP: { metal: 0.0, bass: 0.2, perc: 0.4, kick: 0.6, snare: 0.8, synth: 1.6, harp: 2.2, piano: 2.6, crab: 3.0 },
};

export const 片尾 = ['Ultimate Battle', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL + 1, 2.52],          // 夜里全开（完整版沿用原版封面，只加“完整版”三个字，用户 11-11）
  hx: 1010,
  h: [['完整版', 104, '#ff6b4a', '', 195], ['排山倒海关BGM', 112, '#b8f24a', 'g', 330], ['拆成', 120, '#ffe45c', '', 500], ['20个声道', 140, '#ffe45c', '', 650], ['种一颗，长一整列', 58, '#ff8f6b', '', 790], ['Ultimate Battle', 56, '#fff3c4', 'latin', 880]],
  v: [['排山倒海关BGM', 112, '#b8f24a', 'g', 140], ['完整版', 104, '#ff6b4a', '', 275], ['拆成20个声道', 140, '#ffe45c', '', 425], ['种一颗，长一整列', 68, '#ff8f6b', '', 565], ['Ultimate Battle', 58, '#fff3c4', 'latin', 655]],
};

// ---------------------------------------------------------------- 混音
// SECTIONS：每段相对开头钩子（窗口 0–1）的响度目标（LU）。null = 沿用上一段的增益。
export const 混音 = {
  pre: 'P',                         // 预备拍取 d8 的最后 8 行
  SECTIONS: [
    { from: 0, to: 2, target: 0 }, { from: 2, to: 3, target: -10 }, { from: 3, to: 4, target: -7 },
    { from: 4, to: 5, target: -5.5 }, { from: 5, to: 6, target: -4 }, { from: 6, to: 7, target: -3 },
    { from: 7, to: 8, target: -2.5 }, { from: 8, to: 10, target: -2 }, { from: 10, to: 15, target: -1 },
    { from: 15, to: SEQ.length, target: null },   // 重放沿用全开的增益（和黑夜一样）；重放里底鼓的瞬态会被限幅压 6 dB 左右
  ],
  exitFade: 2.5,                    // 砸中起 2.5 秒淡出到重放

  DUCK_DB: -3.5, noDuck: [],
  target: -14, ceiling: -2.8, truePeakMax: -2.8,   // 编码成 AAC 后会冒 0.7 dB 左右，留余量
  outroFade: [OUTRO, 8, OUTRO, 60],
  // 3D 段的游戏原音效：投臂甩出、砸中、汁水糊上镜头（时间和 3d/scene3d.js 的 K 对齐）
  // 3D 段的游戏原音效：一排投臂一起甩出、一排西瓜砸开（游戏原文件 melonimpact、melonimpact2）、汁水糊上镜头；然后红字
  sfx: [{ file: 'sounds/throw.ogg', t: T(12) + 7.4, db: -6 }, { file: 'sounds/throw2.ogg', t: T(12) + 7.43, db: -9 },
    { file: 'sounds/melonimpact.ogg', t: T(14, 24), db: -9 }, { file: 'sounds/melonimpact2.ogg', t: T(14, 24) + 0.06, db: -13 }, { file: 'sounds/melonimpact.ogg', t: T(14, 24) + 0.13, db: -15 },
    { file: 'sounds/splat2.ogg', t: T(14, 24) + 0.12, db: -11 },
    { file: 'sounds/readysetplant.ogg', t: T(REPLAY_AT) - 1.1, db: -9 }],
};
