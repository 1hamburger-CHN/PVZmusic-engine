// 解谜 · Cerebrawl（解谜模式曲：砸罐子、我是僵尸都放它，Music.cpp StartGameMusic）。
// 场景：黑夜前院（Board.cpp：砸罐子 1–9、无尽和我是僵尸 1–9、无尽都是 BACKGROUND_2_NIGHT）。整片夜里，植物不睡。
// 用户 11-13 定：左边的植物用罐子扣着，每解锁一层就把罐子敲烂（wake: 'vase'，见 引擎/画面/film.js「砸罐子」）；植物我自己选。
// 植物全挑砸罐子关卡里真能从罐子里砸出来的（Challenge.cpp ScaryPotterPopulate 各关的 SEED_ 列表）。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// mainmusic.mo3 里 Cerebrawl 是 order B1–B6（Music.cpp：入口 0xB1），B6 结尾 BB1 跳回 B1。没有加鼓机制（UpdateMusicBurst 只管白天、泳池、浓雾、屋顶、黑夜）。
// speed 3、tempo 100：每行 3600 帧 = 75 ms，8 行一拍 = 100 BPM，32 行一小节 = 2.4 秒。按 64 行（2 小节，4.8 秒）切子窗口。
// pattern 长度不一：B1–B3 各 224 行（7 小节，最后一个子窗口 32 行），B4 128 行，B5、B6 各 256 行。
// 段落：B1 A段（只有钟琴）→ B2 A段 + 鼓（钟琴和 B1 逐格相同）→ B3 A段 + 贝斯 + 14 个回声声道（其余和 B2 逐格相同）
// → B4 过门（竖琴、钟琴长音、弦乐和弦）→ B5 B段 → B6 B段（和 B5 逐格相同，只多了最后一格的 BB1 跳转）→ 回 B1。
// 原声专辑（music\Laura Shigihara - Cerebrawl (In-Game)_L.ogg，1:55.7）= 从 B1 起和游戏同速放到 B6，再回到 B1 淡出（包络相关 0.94，见 设计与计划.md）
const hex = (o) => o.toString(16);
const ROWS_OF = { 0xb1: 224, 0xb2: 224, 0xb3: 224, 0xb4: 128, 0xb5: 256, 0xb6: 256 };
const NW = (o) => Math.ceil(ROWS_OF[o] / 64);
const sub = (order, k, extra = {}) => ({ order, row: 64 * k, rows: Math.min(64, ROWS_OF[order] - 64 * k), from: Math.max(0xb1, order - 2), ...extra });
const ALL = Array.from({ length: 30 }, (_, k) => k);
// 调：A 小调。D♯ 是往上解决到 E 的（B 大三和弦 B–D♯–F♯ 是 E 的属和弦；A段 F–A–C–D♯ 落到 E），C♯ 是 A 大三和弦（B段第 2 小节）
export const 调 = { key: 'A minor' };
export const 曲目 = {
  title: 'Cerebrawl',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 3, rowFrames: 3600,
  windows: {
    ...Object.fromEntries([0xb1, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6].flatMap((o) => Array.from({ length: NW(o) }, (_, k) => [hex(o) + k, sub(o, k)]))),
    b10: sub(0xb1, 0, { from: 0xb1 }), b11: sub(0xb1, 1, { from: 0xb1 }), b12: sub(0xb1, 2, { from: 0xb1 }), b13: sub(0xb1, 3, { from: 0xb1 }),
    // B 段放完跳回 A 段：从 B5 播起，B5 → B6 → (BB1) → B1，和原曲一圈的衔接一样
    c10: sub(0xb1, 0, { from: 0xb5 }), c11: sub(0xb1, 1, { from: 0xb5 }), c12: sub(0xb1, 2, { from: 0xb5 }), c13: sub(0xb1, 3, { from: 0xb5 }),
    b2e: { order: 0xb2, row: 160, rows: 64, from: 0xb1 },   // 预备拍：B2 的最后 8 行
  },
  // 层按乐器分（乐器从 1 数）。钟琴分两行：声道 0（A段是低音、B段是每拍一个音的旋律）和其余声道（A段主旋律 + B3 的回声声道 14–27）
  layers: [
    { name: 'tennis', channels: ALL, onlyInstruments: [47] },     // 采样名 tennis（网球）
    { name: 'dice', channels: ALL, onlyInstruments: [45] },       // 采样名 dice（骰子）
    { name: 'snare', channels: ALL, onlyInstruments: [29] },      // percussion - snare E3
    { name: 'kick', channels: ALL, onlyInstruments: [60] },       // bass strong（底鼓）
    { name: 'bass', channels: ALL, onlyInstruments: [76, 6] },    // cerebass c3；B段第 4 小节 Attacker Bass 高八度跟一句
    { name: 'harp', channels: ALL, onlyInstruments: [7] },
    { name: 'strings', channels: ALL, onlyInstruments: [5] },
    { name: 'glock', channels: [0], onlyInstruments: [17] },
    { name: 'theme', channels: ALL.filter((c) => c !== 0), onlyInstruments: [17] },
  ],
  echoVolBelow: { theme: 16, harp: 16, glock: 16, strings: 0, bass: 0, tennis: 0, dice: 0, snare: 0, kick: 0 },
};

// ---------------------------------------------------------------- 时间线
// 钩子 B3 前 4 小节（A段最满的一遍）→ drop 进 B2，只剩网球 → 骰子 → 军鼓 → 底鼓 → B3 叫醒贝斯 → B4 过门叫醒竖琴、弦乐
// → B5 叫醒钟琴（声道 0，B段每拍一个音）→ 跳回 B1，主旋律最后醒（B1 只有钟琴）→ B2 鼓回来 → B3 全部归位 → B3 后半逐层退场
// → “准备—放置—种植！” → 照原声专辑从 B1 重放（B1…B6，再 B1 淡出）
// drop 那一刀：B3 第 4 小节 → B2 第 1 小节，这时只剩网球，网球在 B2、B3 里逐格相同（听不出）。B 段只放 B5 一遍（B6 和它逐格相同），
// 接回 A 段用 c1x（B5 → B6 → B1 原样渲染）。
const STACK = ['b30', 'b31', 'b20', 'b21', 'b22', 'b23', 'b30', 'b31', 'b32', 'b33', 'b40', 'b41', 'b50', 'b51', 'b52', 'b53',
  'c10', 'c11', 'c12', 'c13', 'b20', 'b21', 'b22', 'b23', 'b30', 'b31', 'b32', 'b33'];
const R_ = (o, p = hex(o)) => Array.from({ length: NW(o) }, (_, k) => p + k);
const RSEQ = [...R_(0xb1), ...R_(0xb2), ...R_(0xb3), ...R_(0xb4), ...R_(0xb5), ...R_(0xb6), 'c10', 'c11'];
export const SEQ = [...STACK, ...RSEQ];
export const MUTE = [];
const half = Object.fromEntries(['b13', 'b23', 'b33', 'c13'].map((n) => [n, 32]));
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ, rowsOf: half, tail: 1.5 });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 24, OUTRO = SEQ.length - 1;
export const REPLAY_AT = STACK.length;                   // 28
const RP = (name) => REPLAY_AT + RSEQ.indexOf(name);
const END = SEQ.length;

// 行序 = 醒来顺序（从下往上）：网球 → 骰子 → 军鼓 → 底鼓 → 贝斯 → 竖琴 → 弦乐 → 钟琴（声道 0）→ 主旋律
export const LAYER_ORDER = ['tennis', 'dice', 'snare', 'kick', 'bass', 'harp', 'strings', 'glock', 'theme'];
export const ENTRY = {
  tennis: [2, 0],     // B2：鼓第一次出现
  dice: [3, 0], snare: [4, 0], kick: [5, 0],
  bass: [6, 0],       // B3：贝斯只在 B3 和 B 段有
  harp: [10, 0],      // B4 过门：竖琴第一次出现
  strings: [11, 32],  // B4 第 4 小节：弦乐第一个和弦
  glock: [12, 0],     // B5 开头：钟琴这一句（前 4 小节第一个音 A、G、F、D♯；后 4 小节最后一个换成 C）
  theme: [16, 0],     // B1：A段主旋律，只有钟琴
};
export const EXIT = {
  theme: [26, 0], glock: [26, 16], strings: [26, 32], harp: [26, 48], bass: [27, 0], kick: [27, 8], snare: [27, 16], dice: [27, 24], tennis: [REPLAY_AT, 0],
};
// 重放：每层在重放里第一次有音时敲开罐子，之后不再扣回去
export const REPLAY = {
  at: REPLAY_AT,
  spans: {
    theme: [[RP('b10'), 0, END, 0]], glock: [[RP('b10'), 0, END, 0]],
    tennis: [[RP('b20'), 0, END, 0]], kick: [[RP('b20'), 0, END, 0]], dice: [[RP('b20'), 2, END, 0]], snare: [[RP('b20'), 8, END, 0]],
    bass: [[RP('b30'), 0, END, 0]],
    harp: [[RP('b40'), 0, END, 0]], strings: [[RP('b41'), 32, END, 0]],
  },
};
export const READY = T(REPLAY_AT) - 1.1;
export const layerOn = makeLayerOn(T, DROP, ENTRY, MUTE, { EXIT, REPLAY });
export const 罐子 = { fall: 0.34, scale: 0.95, col: 1 };

// 字幕：出处见 设计与计划.md「字幕依据」。没新东西讲的地方让上一条挂着，不留空档
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Cerebrawl', sub: '植物大战僵尸 · 解谜模式BGM', hook: '砸罐子、我是僵尸，放的都是它' },
  { t0: T(2), t1: T(3), layer: 'tennis', text: '网球：采样名就叫 tennis', sub: '差不多每半拍一下，像踩镲' },
  { t0: T(3), t1: T(4), layer: 'dice', text: '骰子：采样名叫 dice', sub: '前三拍，都在拍头后面紧跟一下' },
  { t0: T(4), t1: T(5), layer: 'snare', text: '军鼓：只打第2、4拍', sub: '一小节两下，最规矩的一层' },
  { t0: T(5), t1: T(6), layer: 'kick', text: '底鼓：7个小节，踩法换了5种', sub: '第1、3拍每小节都在' },
  { t0: T(6), t1: T(8), layer: 'bass', text: '贝斯：采样名 cerebass', subs: [[T(6), 'A、A、高八度的A、A，来回跳'], [T(7), '后面变成分解和弦，一路往上']] },
  { t0: T(8), t1: T(10), text: '鼓和贝斯都齐了', subs: [[T(8), '可这一段，旋律还一直藏在罐子里'], [T(9), '下面进一段过门：鼓全停']] },
  { t0: T(10), t1: T(11), layer: 'harp', text: '竖琴：A、C、D♯、E往上爬', sub: '每个音晚半拍，再弹一遍', echoArrows: 2 },
  { t0: T(11), t1: T(12), layer: 'strings', text: '弦乐：一个A小调和弦', sub: 'A、C、E、A，长长地拖着' },
  { t0: T(12), t1: T(14), layer: 'glock', text: '钟琴：四分音符，A、E、G♯、E', sub: '每小节第一个音往下挪：A、G、F、D♯' },
  { t0: T(14), t1: T(16), layer: 'strings', text: 'B段：鼓一下都没有', subs: [[T(14), '贝斯回来了：两拍换一个音'], [T(15), '弦乐在最高处：E、D、C，一路往下']] },
  { t0: T(16), t1: T(18), layer: 'theme', text: '主旋律：最后一个罐子', subs: [[T(16), '回到A段：这里只有钟琴'], [T(17), '音高忽高忽低，一下跳过一个八度']] },
  { t0: T(18), t1: T(20), layer: 'theme', text: '主旋律：里面藏着 D♯', subs: [[T(18), 'A小调的音阶里，本来没有它'], [T(19), '鼓和贝斯还在等']] },
  { t0: T(20), t1: T(22), layer: 'snare', text: '鼓回来了', subs: [[T(20), '原曲第二遍A段，就是这样加上鼓的'], [T(21), '钟琴和第一遍，只差一个音的音量']] },
  { t0: T(22), t1: T(24), text: '贝斯在下一遍才进来', sub: '再一遍，就全齐了' },
  { t0: T(24), t1: T(26), kind: 'full', text: '9层，全部归位', subs: [[T(24), '主旋律后面多了14个声道：全是回声'], [T(25), '竖琴和弦乐只在B段弹，这里歇着']] },
  { t0: T(26), t1: T(REPLAY_AT), text: '从上往下，一层层退场', sub: '罐子一个个扣回去，网球最后走' },
  // 重放：照原声专辑（A A A 过门 B B → A 淡出）
  { t0: T(RP('b10')), t1: T(RP('b20')), text: '照原声专辑，从头放一遍', subs: [[T(RP('b10')), '第一遍A段：只有钟琴'], [T(RP('b12')), '原曲自己，也是一层层叠上来的']] },
  { t0: T(RP('b20')), t1: T(RP('b30')), layer: 'snare', text: '第二遍A段：加上鼓', subs: [[T(RP('b20')), '网球、骰子、军鼓、底鼓一起进来'], [T(RP('b22')), '钟琴和第一遍，只差一个音的音量']] },
  { t0: T(RP('b30')), t1: T(RP('b40')), layer: 'bass', text: '第三遍A段：加上贝斯', subs: [[T(RP('b30')), '还多了14个声道的回声'], [T(RP('b32')), '这是A段最满的一遍']] },
  { t0: T(RP('b40')), t1: T(RP('b50')), layer: 'harp', text: '过门：鼓全停了', subs: [[T(RP('b40')), '竖琴：A、C、D♯、E往上爬'], [T(RP('b41'), 32), '弦乐垫一个A小调和弦']] },
  { t0: T(RP('b50')), t1: T(RP('b51')), layer: 'glock', text: 'B段：钟琴一拍一个音', sub: '贝斯两拍换一个音' },
  { t0: T(RP('b51')), t1: T(RP('b52')), layer: 'bass', text: '第4小节：贝斯跑起来', sub: '换成 Attacker Bass，高八度跟着弹' },
  { t0: T(RP('b52')), t1: T(RP('b60')), layer: 'glock', text: '这一句，再来一遍', sub: '钟琴第一个音，又从 A 开始' },
  { t0: T(RP('b60')), t1: T(RP('c10')), text: 'B段原样再来一遍', subs: [[T(RP('b60')), '两个 pattern，逐格相同'], [T(RP('b62')), '只差最后一格：跳回开头']] },
  { t0: T(RP('c10')), t1: T(END), text: '然后跳回开头', sub: '原声专辑在这里淡出，游戏里一直循环' },
];

// ---------------------------------------------------------------- 场景
// 黑夜前院（lawn.js，background2），整片夜里（alwaysNight）。植物全挑砸罐子关卡里能砸出来的：
// 小喷菇、土豆地雷、坚果、倭瓜、魅惑菇、三线射手、寒冰射手、豌豆射手、路灯花（路灯花在游戏里能照出罐子里装的是什么，放主旋律）
export const 场景 = {
  map: 'lawn',
  day: 'IMAGE_BACKGROUND1', night: 'IMAGE_BACKGROUND2',
  rowH: 92, cellW: 100, ground: true, shadowScale: 0,
  wake: 'vase', alwaysNight: true,
  LAYER: {
    tennis: { name: '网球', ch: 'CH 13', plant: 'PuffShroom', scale: 1.5, color: '#ffe45c', dx: 0, dy: 0, pad: 'hat', ins: [47] },
    dice: { name: '骰子', ch: 'CH 13', plant: 'PotatoMine', anim: 'anim_armed', scale: 0.85, color: '#ffb347', dx: 0, dy: 0, pad: 'scratch', ins: [45] },
    snare: { name: '军鼓', ch: 'CH 12', plant: 'Wallnut', scale: 0.8, color: '#ff9cf1', dx: 0, dy: 0, pad: 'snare', ins: [29] },
    kick: { name: '底鼓', ch: 'CH 11', plant: 'Squash', scale: 0.8, color: '#ff4f6d', dx: 0, dy: 0, pad: 'kick', ins: [60] },
    bass: { name: '贝斯', ch: 'CH 10 11', plant: 'HypnoShroom', scale: 0.9, color: '#b98cff', dx: 0, dy: 0, ins: [76], sameIns: [6] },
    harp: { name: '竖琴', ch: 'CH 6–9', plant: 'ThreePeater', scale: 0.8, color: '#7bdcff', dx: 0, dy: 0, ins: [7] },
    strings: { name: '弦乐', ch: 'CH 1–5', plant: 'SnowPea', scale: 0.85, color: '#5cf2d6', dx: 0, dy: 0, ins: [5] },
    glock: { name: '钟琴', ch: 'CH 0', plant: 'PeaShooterSingle', scale: 0.85, color: '#8dff6b', dx: 0, dy: 0, ins: [17] },
    theme: { name: '钟琴主旋律', ch: 'CH 1–6 14–27', plant: 'Plantern', scale: 0.8, color: '#fff3a8', dx: 0, dy: 0, ins: [17] },
  },
  hatClosedIns: 0,
  cameraPulse: 'kick',
  OUTRO_SLEEP: { tennis: 0, dice: 0, snare: 0, kick: 0, bass: 0.2, harp: 0.5, strings: 0.8, glock: 1.2, theme: 1.8 },
};

export const 片尾 = ['Cerebrawl', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL, 1.2],
  hx: 960,
  h: [['砸罐子BGM', 120, '#b8f24a', 'g', 300], ['拆成', 110, '#ffe45c', '', 450], ['9层', 150, '#ffe45c', '', 610], ['敲一个罐子，开一层', 60, '#ff8f6b', '', 740], ['Cerebrawl', 64, '#fff3c4', 'latin', 840]],
  v: [['砸罐子BGM', 120, '#b8f24a', 'g', 170], ['拆成9层', 140, '#ffe45c', '', 330], ['敲一个罐子，开一层', 66, '#ff8f6b', '', 450], ['Cerebrawl', 64, '#fff3c4', 'latin', 540]],
};

// ---------------------------------------------------------------- 混音
// 音效：每敲开一个罐子放 vase_breaking.ogg（Challenge::ScaryPotterOpenPot 里的 FOLEY_VASE_BREAKING）。游戏里同时还有 bonk 和挥锤的 swing，
// 这里只留碎罐子一声（保龄球期用户嫌滚坚果声像背景杂音，音效从少）。
const BREAKS = [];
for (const l of LAYER_ORDER) {
  if (!(l === LAYER_ORDER[0] && T(...ENTRY[l]) <= T(DROP))) BREAKS.push(T(...ENTRY[l]));
  for (const [w, r] of REPLAY.spans[l].map((s) => [s[0], s[1]])) BREAKS.push(T(w, r));
}
// 同一刻敲开几个罐子（重放 B2 开头网球和底鼓）只放一声
const BREAK_T = [...new Set(BREAKS.map((t) => Math.round(t * 100) / 100))].sort((a, b) => a - b);
export const 混音 = {
  pre: 'b2e',
  SECTIONS: [
    { from: -1, to: 0, target: -1 },
    { from: 0, to: 2, target: 0 }, { from: 2, to: 3, target: -10 }, { from: 3, to: 4, target: -8.5 },
    { from: 4, to: 5, target: -7.5 }, { from: 5, to: 6, target: -6.5 }, { from: 6, to: 10, target: -5 },
    { from: 10, to: 12, target: null }, { from: 12, to: 14, target: null }, { from: 14, to: 16, target: null },
    { from: 16, to: 20, target: null }, { from: 20, to: 24, target: -1.5 },
    { from: 24, to: 26, target: 0 },
    { from: 26, to: REPLAY_AT, target: null },
    { from: REPLAY_AT, to: SEQ.length, target: -1 },
  ],
  sfx: [
    ...BREAK_T.map((t) => ({ file: 'sounds/vase_breaking.ogg', t, db: -12 })),
    { file: 'sounds/readysetplant.ogg', t: READY, db: -9 },
  ],
  DUCK_DB: -3.5, noDuck: [],
  target: -14, ceiling: -3.2,
  outroFade: [RP('c10'), 0, OUTRO, 64],
};
