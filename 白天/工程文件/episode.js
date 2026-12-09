// 白天 · Grasswalk（前院白天关）。照黑夜那期走：从鼓开始一层层叠、按原曲顺序、全部归位后逐层退场 → “准备—放置—种植” → 重放。
// 植物用冒险模式第 1 章（白天）拿到的植物：不会睡觉，用“种植”讲故事（照泳池期，wake: 'plant'），白天关昼夜反过来（flip）。
// 一期的全部内容都在这个文件里：曲目怎么切、层怎么分、时间线、字幕、场景、混音目标、封面。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// mainmusic.mo3 里 Grasswalk 是 order 0x00–0x2D，2D 结尾 B0C 跳回 0C；19 只有半个 pattern（D00，32 行）。
// speed 3、tempo 115：每行 3129 帧 = 65.2 ms，8 行一拍 ≈ 115 BPM，64 行一个窗口 = 2 小节 = 4.17 秒。
// 游戏里主文件只开声道 0–23，鼓文件开 24–26，hihats 文件开 27：铃鼓、底鼓、军鼓平时音量 0，屏幕上僵尸≥10 只才进来（Music.cpp 方案 1）。
const O = (order, extra = {}) => ({ order, ...extra });
const ORDERS = Array.from({ length: 0x24 - 0x0c }, (_, k) => 0x0c + k);   // 0C … 23
// 调：A 小调（无升降号）。G♯ 是导音、F♯ 是升高的 6 级、同一个黑键一般写 D♯（♯4，钢琴/双簧管往上进 E），
// 只有重放 A 段末尾大提琴 F→E→?→D 一路半音往下那一下写 E♭（下行半音写降）。逐个见 乐理报告.md
export const 调 = { key: 'A minor' };
export const 曲目 = {
  title: 'Grasswalk',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 3, rowFrames: 3129,
  windows: {
    ...Object.fromEntries(ORDERS.map((o) => ['o' + o.toString(16).padStart(2, '0'), O(o, o === 0x19 ? { rows: 32 } : {})])),
    o0b: O(0x0b),
    // 重放 = 游戏平时那一版（原声专辑版就是它）：鼓文件 24–26、hihats 文件 27 音量是 0，所以这几个声道静音；00 从头播
    ...Object.fromEntries(Array.from({ length: 0x22 }, (_, o) => ['r' + o.toString(16).padStart(2, '0'),
      O(o, { from: Math.max(0, o - 2), muteChannels: [24, 25, 26, 27], ...(o === 0x19 ? { rows: 32 } : {}) })])),
  },
  // 层按乐器分（乐器从 1 数）：声道 25 里底鼓和军鼓混着放，声道 18 在 B 段是进行曲底鼓、在 1A 是一个弦乐长音
  layers: [
    { name: 'tamb', channels: [27] },
    { name: 'kick', channels: [18, 24, 25], onlyInstruments: [9] },
    { name: 'snare', channels: [19, 20, 21, 25, 26], onlyInstruments: [10, 11, 12, 15, 16] },
    { name: 'cello', channels: [10, 11] },
    { name: 'strings', channels: [6, 7, 8, 9, 12, 13, 14, 15, 18], onlyInstruments: [2, 5] },   // 拨弦 + 弦乐长音
    { name: 'oboe', channels: [16, 17] },
    { name: 'piano', channels: [0, 1, 2, 3, 4, 5] },
  ],
  // 手写回声：钢琴声道 4、5 音量 12；双簧管声道 17 音量 16（主音在声道 16，音量 24–64）
  echoVolBelow: { piano: 16, oboe: 17 },
};

// ---------------------------------------------------------------- 时间线
// 钩子 0C、0D（B 段收尾，鼓已经在）→ drop 0E 只剩铃鼓 → 按原曲顺序 0F … 1D 叫醒各层（C 段拨弦大提琴 → 弦乐 → 16 双簧管旋律 → 1A D 段钢琴）
// → 1E、1F 全部归位 → 20、21 从上往下逐层退场 → “准备—放置—种植！” → 重放游戏平时那一版（没有 24–27 的鼓）
// 重放照原声专辑版（music\Laura Shigihara - Grasswalk_L.ogg，2:28）：从 00 起和游戏同速一路放到 21，
// 只是 D 段比游戏多 2 个窗口（比对见 设计与计划.md），用原曲有的衔接 1F→20、20→1F 多绕一圈：… 1E 1F 20 1F 20 21
const RSEQ = Array.from({ length: 0x22 }, (_, o) => 'r' + o.toString(16).padStart(2, '0'));
RSEQ.splice(0x21, 0, 'r1f', 'r20');
export const SEQ = ['o0c', 'o0d', 'o0e', 'o0f', 'o10', 'o11', 'o12', 'o13', 'o14', 'o15', 'o16', 'o17', 'o18', 'o19',
  'o1a', 'o1b', 'o1c', 'o1d', 'o1e', 'o1f', 'o20', 'o21', ...RSEQ];
export const MUTE = [];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ, rowsOf: { o19: 32, r19: 32 } });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 18, OUTRO = SEQ.length - 1;
export const REPLAY_AT = 22;
const R = (o) => REPLAY_AT + o;                     // 重放里 order o（第一次出现）的窗口号
const END = SEQ.length;

// 行序 = 醒来顺序（从下往上一行挨一行亮）：鼓 → 大提琴（低音）→ 弦乐（拨弦伴奏 + 长音）→ 双簧管（旋律）→ 钢琴
export const LAYER_ORDER = ['tamb', 'kick', 'snare', 'cello', 'strings', 'oboe', 'piano'];
export const ENTRY = {
  tamb: [2, 0], kick: [3, 0], snare: [4, 0], cello: [5, 0], strings: [6, 0], oboe: [10, 0], piano: [14, 0],
};
export const EXIT = {
  piano: [20, 16], oboe: [20, 32], strings: [20, 48], cello: [21, 0], snare: [21, 16], kick: [21, 32], tamb: [22, 0],
};
// 重放：每层在重放里第一次有音时种子包落下种上，之后不再收。第一个音：钢琴 00:0、拨弦 01:0、大提琴 01:48、双簧管 06:0、
// 反向镲（军鼓那行）07:57、进行曲底鼓 08:0（声道 18，主文件）；铃鼓只在声道 27，平时那一版里一直不响，一直不种。
export const REPLAY = {
  at: REPLAY_AT,
  spans: {
    piano: [[R(0), 0, END, 0]], strings: [[R(1), 0, END, 0]], cello: [[R(1), 48, END, 0]], oboe: [[R(6), 0, END, 0]],
    snare: [[R(7), 57, END, 0]], kick: [[R(8), 0, END, 0]],
  },
};
export const READY = T(REPLAY_AT) - 1.1;
export const layerOn = makeLayerOn(T, DROP, ENTRY, MUTE, { EXIT, REPLAY });

// 字幕：出处见 设计与计划.md
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Grasswalk', sub: '植物大战僵尸 · 白天关卡BGM', hook: '僵尸不够多，铃鼓、底鼓、军鼓都不响' },
  { t0: T(2), t1: T(3), layer: 'tamb', text: '铃鼓：拍上低音，后半拍高音' },
  { t0: T(3), t1: T(4), layer: 'kick', text: '底鼓：一小节4到6下', sub: '大半不在拍上' },
  { t0: T(4), t1: T(5), layer: 'snare', text: '军鼓：第2拍和第4拍', sub: '是两只不同的鼓' },
  { t0: T(5), t1: T(6), layer: 'cello', text: '大提琴：8小节一圈', sub: '从A起，又落回A' },
  { t0: T(6), t1: T(7), layer: 'strings', text: '弦乐：拨弦一下单音、一下双音', sub: '高处垫着长音，音量只有6（满是64）' },
  { t0: T(7), t1: T(9), kind: 'burst', text: '游戏里，这4个声道平时是静音的', sub: '屏幕上僵尸≥10只，它们才会响起', rows: ['tamb', 'kick', 'snare'] },
  { t0: T(9), t1: T(10), layer: 'cello', text: '大提琴和拨弦，第二圈', sub: '和前8小节一个音不差' },
  { t0: T(10), t1: T(12), layer: 'oboe', text: '双簧管：第二圈才进来的旋律' },
  { t0: T(12), t1: T(14), layer: 'oboe', text: '双簧管的回声是手写的', sub: '晚半拍再吹一遍，音量只有1/4', echoArrows: 2 },
  { t0: T(14), t1: T(15), layer: 'piano', text: '钢琴：A小调和弦从高往低弹', sub: '下一小节换D小调' },
  { t0: T(15), t1: T(16), layer: 'piano', text: '钢琴的回声也是手写的', sub: '每个音晚3格再弹一遍，音量1/4', echoArrows: 3 },
  { t0: T(16), t1: T(18), layer: 'cello', text: '大提琴：一小节一个音', sub: 'A、B、C、D，一级级往上' },
  { t0: T(18), t1: T(20), kind: 'full', text: '16个声道，全部归位' },
  { t0: T(20), t1: T(22), text: '从上往下，一层层退场', sub: '钢琴先走，铃鼓最后' },
  // 重放：整首从头讲一遍，A、B 段是叠层段里没出现过的；空档不留，没新东西讲就让上一条挂着（出处见 设计与计划.md）
  { t0: T(R(0)), t1: T(R(1)), text: '整首从头放一遍：A段', sub: '僵尸不多时，游戏里就是这样，那4轨鼓不响' },
  { t0: T(R(1)), t1: T(R(2)), layer: 'cello', text: '大提琴：F、F♯、G、G♯', sub: '一个半音一个半音往上爬，爬到A' },
  { t0: T(R(2)), t1: T(R(3)), layer: 'piano', text: '钢琴：低音A上面，冒出一个D♯', sub: '隔着三个全音，听着有点怪', blueNote: 'D♯' },
  { t0: T(R(3)), t1: T(R(4)), layer: 'cello', text: '大提琴又一个半音一个半音往下走', sub: 'F、E、E♭' },
  { t0: T(R(4)), t1: T(R(6)), layer: 'piano', text: '钢琴：每个音后面1格，跟一个回声', sub: '回声音量只有8（满是64）', echoArrows: 1 },
  { t0: T(R(6)), t1: T(R(7)), layer: 'oboe', text: '双簧管进来，钢琴和它弹同一条旋律', sub: 'A、G♯、A、B、C' },
  { t0: T(R(7)), t1: T(R(8)), layer: 'piano', text: '钢琴：E、G♯、B，一路往上爬', sub: '把人领进下一段' },
  { t0: T(R(8)), t1: T(R(9)), layer: 'kick', text: 'B段：进行曲', sub: '这几下鼓写在主文件里，僵尸不多也会响' },
  { t0: T(R(9)), t1: T(R(10)), layer: 'snare', text: '军鼓几乎每拍都打', sub: '底鼓守着每小节第1拍' },
  { t0: T(R(10)), t1: T(R(11)), layer: 'piano', text: '钢琴最高音：A、G♯、G、F♯、F、E', sub: '一个半音一个半音往下走' },
  { t0: T(R(11)), t1: T(R(12)), layer: 'oboe', text: '双簧管：A、B、C往上走，又走回来', sub: '最后军鼓多敲一下，滚进下一段' },
  { t0: T(R(12)), t1: T(R(13)), text: '这两段，就是片头那两段', sub: '片头那时，4轨鼓都响着' },
  { t0: T(R(13)), t1: T(R(14)), layer: 'cello', text: '大提琴又一个半音一个半音往上爬', sub: 'E、F、F♯、G，爬到A，C段开始' },
  { t0: T(R(14)), t1: T(R(15)), layer: 'cello', text: 'C段：钢琴歇了，大提琴拉旋律', sub: '钢琴要整整歇23小节' },
  { t0: T(R(15)), t1: T(R(16)), layer: 'cello', text: '大提琴拉的，就是A段双簧管那句', sub: 'A、G♯、A、B、C，低了一个八度' },
  { t0: T(R(16)), t1: T(R(18)), layer: 'cello', text: '大提琴爬到F，又落回A', sub: '8小节一圈，到这里转完第一圈' },
  { t0: T(R(18)), t1: T(R(0x16)), layer: 'strings', text: '第二圈：一个音不差地再来一遍', sub: '高处多铺了一层弦乐长音，音量只有6' },
  { t0: T(R(0x16)), t1: T(R(0x17)), layer: 'oboe', text: '双簧管：E、A、C、E', sub: '顺着A小调和弦往上爬' },
  { t0: T(R(0x17)), t1: T(R(0x18)), layer: 'oboe', text: '双簧管顶到高音A，再一路下来', sub: '每个音晚半拍，跟一声很轻的回声', echoArrows: 2 },
  { t0: T(R(0x18)), t1: T(R(0x1a)), layer: 'oboe', text: '又是那个D♯，这次滑进E', sub: '下一段只有1小节，原曲只写了半段' },
  { t0: T(R(0x1a)), t1: T(R(0x1c)), layer: 'piano', text: 'D段：钢琴分解和弦，从高往低弹', sub: 'A小调、D小调，一小节一换' },
  { t0: T(R(0x1c)), t1: T(R(0x1e)), layer: 'cello', text: '大提琴：一小节一个音', sub: 'A、B、C、D，一级级往上' },
  { t0: T(R(0x1e)), t1: T(R(0x1f)), layer: 'oboe', text: '双簧管只吹长音：E、A、C', sub: '还是A小调和弦里的音' },
  { t0: T(R(0x1f)), t1: T(R(0x21)), layer: 'piano', text: '钢琴一直是这2小节，一遍遍转', sub: '大提琴、双簧管在下面换着音' },
  { t0: T(R(0x21)), t1: T(R(0x23)), text: '原声专辑在这里多放了4小节', sub: '游戏里D段16小节，专辑20小节' },
  { t0: T(R(0x23)), t1: T(END), text: '游戏里放完D段，回到A段开头', sub: '再走B段、C段，一直循环' },
];

// ---------------------------------------------------------------- 场景
// 前院白天即音序器：一行草坪 = 一层。白天 background1，夜里 background2。
export const 场景 = {
  map: 'lawn',
  day: 'IMAGE_BACKGROUND1', night: 'IMAGE_BACKGROUND2',
  rowH: 108, cellW: 100, ground: true, shadowScale: 0,
  wake: 'plant', flip: true,
  LAYER: {
    tamb: { name: '铃鼓', ch: 'CH 27', plant: 'PotatoMine', anim: 'anim_armed', scale: 1.15, color: '#ffe45c', dx: 0, dy: 0, pad: 'hat' },
    kick: { name: '底鼓', ch: 'CH 24 25', plant: 'CherryBomb', scale: 1.05, color: '#ff4f6d', dx: 0, dy: 0, pad: 'kick' },
    snare: { name: '军鼓', ch: 'CH 25 26', plant: 'PeaShooter', scale: 1.05, color: '#ff9cf1', dx: 0, dy: 0, pad: 'snare' },
    cello: { name: '大提琴', ch: 'CH 10–11', plant: 'Wallnut', scale: 0.98, color: '#b98cff', dx: 0, dy: 0 },
    // 这一行 = 弦乐长音（5 strings）+ 拨弦（2 pizzicato，也是弦乐器拨出来的），两种都叫“弦乐”；字幕里讲了拨弦（工具/乐器.mjs 11-11 核对）
    strings: { name: '弦乐', ch: 'CH 6–9 12–15', plant: 'SunFlower', scale: 1.02, color: '#ffb347', dx: 0, dy: 0, ins: [5], sameIns: [2] },
    oboe: { name: '双簧管', ch: 'CH 16–17', plant: 'SnowPea', scale: 1.05, color: '#7bdcff', dx: 0, dy: 0 },
    piano: { name: '钢琴', ch: 'CH 0–5', plant: 'PeaShooterSingle', scale: 1.05, color: '#8dff6b', dx: 0, dy: 0 },
  },
  hatClosedIns: 13,
  cameraPulse: 'kick',
  OUTRO_SLEEP: { tamb: 0, kick: 0, snare: 0, cello: 0.2, oboe: 0.6, strings: 1.4, piano: 2.2 },
};

export const 片尾 = ['Grasswalk', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL, 2.52],
  hx: 1010,
  h: [['白天关BGM', 112, '#b8f24a', 'g', 330], ['拆成', 120, '#ffe45c', '', 500], ['16个声道', 140, '#ffe45c', '', 650], ['僵尸不够多，鼓不响', 54, '#ff8f6b', '', 790], ['Grasswalk', 56, '#fff3c4', 'latin', 880]],
  v: [['白天关BGM', 112, '#b8f24a', 'g', 170], ['拆成16个声道', 140, '#ffe45c', '', 330], ['僵尸不够多，鼓不响', 68, '#ff8f6b', '', 470], ['Grasswalk', 58, '#fff3c4', 'latin', 560]],
};

// ---------------------------------------------------------------- 混音
export const 混音 = {
  pre: 'o0b',
  SECTIONS: [
    // 钩子 0C、0D 本来就比全开的 D 段轻 4.5 LU：目标照这个差往上爬，全开时增益回到 0（保留原曲自己的起伏）
    { from: -1, to: 0, target: 0 },
    { from: 0, to: 2, target: 0 }, { from: 2, to: 3, target: -8 }, { from: 3, to: 4, target: -5 },
    { from: 4, to: 5, target: -3.5 }, { from: 5, to: 6, target: -2 }, { from: 6, to: 10, target: -0.5 },
    { from: 10, to: 14, target: 2 }, { from: 14, to: 18, target: 3 }, { from: 18, to: 20, target: 4.5 },
    { from: 20, to: SEQ.length, target: null },   // 退场和重放沿用全开的增益：平时那一版没有鼓，本来就轻一截
  ],
  sfx: [{ file: 'sounds/readysetplant.ogg', t: READY, db: -9 }],
  DUCK_DB: -3.5,
  target: -14, ceiling: -2.8,
  outroFade: [OUTRO, 16, OUTRO, 60],
};
