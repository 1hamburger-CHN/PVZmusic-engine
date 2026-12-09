// 浓雾 · Rigor Mormist（浓雾关）。按 11-10 以后的新规矩：从鼓开始一层层叠（按原曲顺序）→ 全部归位 → 从上往下逐层退场
// → “准备—放置—种植！” → 照原声专辑版从头放一遍。
// 浓雾关全程是夜里（场景.alwaysNight）：植物一直醒着，不天亮、不撒咖啡豆。哪一层没在响 = 那一行盖着雾；
// 这一层醒来时种下一棵路灯花，只照亮自己那一行（用户 11-12 定）；全部归位时三叶草把雾吹散。见 引擎/画面/场景/fog.js。
// 乐器植物用冒险模式第 4 章（浓雾）解锁的植物，加几种夜里的蘑菇（用户 11-12：“可以放点小喷菇、胆小菇等”）；路灯花不当乐器植物。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// mainmusic.mo3 里浓雾关是 order 7D–96（96 结尾 B7E 跳回 7E；7D 只有 32 行）。speed 5、tempo 183：每行 3275 帧 ≈ 68.2 ms，
// 64 行一个窗口 ≈ 4.37 秒。游戏里主文件只开声道 0–15，鼓文件开 16–22，hihats 文件开 23（Music.cpp SetupMusicFileForTune）：
// 16–23 平时音量 0，屏幕上僵尸≥10 只才进来（UpdateMusicBurst 方案 1）。
const hex = (o) => o.toString(16);
const DRUM_CH = [16, 17, 18, 19, 20, 21, 22, 23];
export const 调 = { key: 'A minor' };
const BONK = [49, 50, 51, 52, 56];   // bonk、bonk2、bonk3、bonk4、plink：敲击声
export const 曲目 = {
  title: 'Rigor Mormist',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 5, rowFrames: 3275,
  windows: {
    // 带鼓（僵尸≥10 只时）：叠层段、全部归位、重放第二圈。7E 从 95 播起，前一个是 96（经 B7E 跳过来），和原曲一圈的衔接一样
    ...Object.fromEntries(Array.from({ length: 0x97 - 0x7e }, (_, k) => 0x7e + k).map((o) => ['o' + hex(o), { order: o, ...(o === 0x7e ? { from: 0x95 } : {}) }])),
    // 平时那一版（原声专辑第一圈）：鼓文件、hihats 文件的声道 16–23 静音；7D 从头播
    ...Object.fromEntries(Array.from({ length: 0x97 - 0x7d }, (_, k) => 0x7d + k).map((o) => ['r' + hex(o), { order: o, from: Math.max(0x7d, o - 2), muteChannels: DRUM_CH }])),
  },
  // 层按“声道 × 乐器”分（乐器从 1 数），出处见 设计与计划.md「分层」
  layers: [
    { name: 'hat', channels: [23] },                                                         // 24 开镲、32 闭镲，夹几下 bonk
    { name: 'drums', parts: [
      { channels: [16], onlyInstruments: [25, 58, ...BONK] },                               // 底鼓、军鼓、bonk
      { channels: [17, 18, 19, 20, 21, 22] },                                                // 底鼓、军鼓、通鼓、镲、激光
      { channels: [14], onlyInstruments: [33, ...BONK] },                                    // 声道 14 后半段的 bonk 和反向镲
      { channels: [24] },
    ] },
    { name: 'tamb', channels: [15] },                                                        // 14 高音铃鼓
    { name: 'bass', parts: [
      { channels: [16], onlyInstruments: [8] },                                              // 低音提琴（鼓文件）
      { channels: [12], onlyInstruments: [5] },                                              // 弦乐（主文件），和低音提琴同一条低音
      { channels: [7, 8], onlyInstruments: [6] },                                            // 7D 的 Attacker Bass
    ] },
    { name: 'vox', parts: [{ channels: [8, 9, 10, 11, 12], onlyInstruments: [39] }] },       // 人声采样 bellvox2
    { name: 'pizz', channels: [4, 5] },                                                      // 拨弦（夹几下钢琴）
    { name: 'piano', parts: [
      { channels: [0, 1, 2, 3] },                                                            // 钢琴 / 钟琴
      { channels: [6, 7, 8, 9], onlyInstruments: [1] },                                      // 90–96 声道 6–9 的钢琴
    ] },
    { name: 'oboe', parts: [{ channels: [13, 14], onlyInstruments: [3, 27] }] },             // 双簧管 / 正弦波
    { name: 'harp', parts: [{ channels: [6, 7], onlyInstruments: [7] }] },                   // 竖琴：主旋律
  ],
  // 回声：竖琴的回声音量 16（实音 48），其余层低于 16 的算回声；铃鼓、人声全是 16，是实音
  echoVolBelow: { harp: 17, piano: 16, pizz: 16, oboe: 16, drums: 16, bass: 16, hat: 16 },
};

// ---------------------------------------------------------------- 时间线
// B 段 88–8F 是四个 2 窗口的乐句：8C/8D 和 88/89 只差一条双簧管（逐行比过），所以 8D → 8A 就是原曲的 89 → 8A（只多一条双簧管）。
// 钩子 8C、8D（最满的一段）→ drop 进 8A → 8A–8D 来回（像第 17 期的 P/Q 循环）一层层叫醒 → 8C、8D 全部归位
// → 8E、8F 从上往下逐层退场 → “准备—放置—种植！” → 照原声专辑版重放：
// 专辑（music\Laura Shigihara - Rigor Mormist (In-Game)_L.ogg，239.7 秒）= 7D 起平时那一版一圈（7D … 96，没有 16–23）
// → 第二圈 7E … 96 鼓全加上 → 第三圈 7E 起淡出（比对见 设计与计划.md）
const O = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => 'o' + hex(a + k));
const R = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => 'r' + hex(a + k));
const BUILD = ['o8a', 'o8b', 'o8c', 'o8d', 'o8a', 'o8b', 'o8c', 'o8d', 'o8a', 'o8b'];   // 窗口 2–11
export const SEQ = ['o8c', 'o8d', ...BUILD, 'o8c', 'o8d', 'o8e', 'o8f', ...R(0x7d, 0x96), ...O(0x7e, 0x96), ...O(0x7e, 0x81)];
export const MUTE = [];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ, rowsOf: { r7d: 32 } });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 12, OUTRO = SEQ.length - 1;
export const REPLAY_AT = 16;
const P1 = (o) => REPLAY_AT + (o - 0x7d);          // 专辑第一圈（平时版）order o 的窗口号
const P2 = (o) => REPLAY_AT + 26 + (o - 0x7e);     // 第二圈（带鼓）
const P3 = (o) => REPLAY_AT + 51 + (o - 0x7e);     // 第三圈（淡出）
const END = SEQ.length;

// 行序 = 醒来顺序（从下往上）：晦涩难懂 踩镲 → 鼓 → 铃鼓｜初见端倪 低音 → 人声｜渐入佳境 拨弦 → 钢琴 → 双簧管｜恍然大悟 竖琴
export const LAYER_ORDER = ['hat', 'drums', 'tamb', 'bass', 'vox', 'pizz', 'piano', 'oboe', 'harp'];
// 窗口 2、6、10 = 8A，3、7、11 = 8B，4、8 = 8C，5、9 = 8D
export const ENTRY = {
  hat: [2, 0], drums: [3, 0], tamb: [4, 0], bass: [5, 0],
  vox: [6, 0], pizz: [7, 0], piano: [8, 0], oboe: [9, 0], harp: [10, 0],
};
export const EXIT = {
  harp: [14, 0], oboe: [14, 16], piano: [14, 32], pizz: [14, 48], vox: [15, 0], bass: [15, 16], tamb: [15, 32], drums: [15, 48], hat: [16, 0],
};
export const REPLAY = {
  at: REPLAY_AT,
  spans: {
    bass: [[P1(0x7d), 0, END, 0]], pizz: [[P1(0x7e), 0, END, 0]], piano: [[P1(0x7e), 8, END, 0]], harp: [[P1(0x80), 4, END, 0]],
    vox: [[P1(0x82), 32, END, 0]], tamb: [[P1(0x88), 0, END, 0]], oboe: [[P1(0x8b), 52, END, 0]],
    drums: [[P1(0x90), 0, END, 0]],      // 第一圈只有 90–93 声道 14 的 bonk（主文件，平时也响）
    hat: [[P2(0x7e), 0, END, 0]],        // 踩镲在 hihats 文件，第二圈才有
  },
};
export const READY = T(REPLAY_AT) - 1.1;
export const layerOn = makeLayerOn(T, DROP, ENTRY, MUTE, { EXIT, REPLAY });

const DRUM_ROWS = ['hat', 'drums', 'bass'];
// 字幕：出处见 设计与计划.md「字幕依据」。没新东西讲的地方让上一条挂着，不留空档
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Rigor Mormist', sub: '植物大战僵尸 · 浓雾关卡BGM', hook: '僵尸一多，鼓才进来' },
  { t0: T(2), t1: T(3), layer: 'hat', text: '踩镲：拍上是闭镲', sub: '雾盖住的行，都没在响' },
  { t0: T(3), t1: T(4), layer: 'drums', text: '鼓：底鼓开头连踩3下', sub: '军鼓只打第3拍' },
  { t0: T(4), t1: T(5), layer: 'tamb', text: '铃鼓：两拍才敲一下', sub: '音量只有满格的1/4' },
  { t0: T(5), t1: T(6), layer: 'bass', text: '低音：弦乐和低音提琴', sub: '弹同一条线，差一个八度' },
  { t0: T(6), t1: T(7), layer: 'vox', text: '人声采样：两个音一起唱', sub: '两小节只唱这一下' },
  { t0: T(7), t1: T(8), layer: 'pizz', text: '拨弦：A、E、D♯、E', sub: '一个比一个高，一拍半爬上去' },
  { t0: T(8), t1: T(9), layer: 'piano', text: '钢琴：两个音一起按', sub: '每隔一拍半按一下' },
  { t0: T(9), t1: T(10), layer: 'oboe', text: '双簧管：D、C、D、E', sub: '前三个音，都隔一拍半' },
  { t0: T(10), t1: T(11), layer: 'harp', text: '竖琴：E、D、E、F、G、A', sub: '一级级往上爬，这就是主旋律' },
  { t0: T(11), t1: T(12), kind: 'burst', text: '游戏里，CH 16–23平时是静音的', sub: '僵尸≥10只才响：鼓、踩镲、低音提琴', rows: DRUM_ROWS },
  { t0: T(12), t1: T(14), kind: 'full', text: '24个声道，全部归位', sub: '每一行的路灯花都亮了' },
  { t0: T(14), t1: T(16), text: '雾回来了，一行行退场', sub: '竖琴先走，踩镲最后' },
  // 重放：照原声专辑的顺序。第一圈 = 游戏平时那一版（16–23 静音），第二圈鼓全加上，第三圈淡出
  { t0: T(P1(0x7d)), t1: T(P1(0x7f)), text: '照原声专辑，从头放一遍', sub: '第一圈是游戏平时的样子：没有鼓' },
  { t0: T(P1(0x7f)), t1: T(P1(0x80)), layer: 'piano', text: '钢琴：每个和弦都有影子', sub: '早1行轻按一下，晚4行再回一声' },
  { t0: T(P1(0x80)), t1: T(P1(0x82)), layer: 'harp', text: '竖琴：C、G♯、B、A、E', sub: '主旋律第一次出现' },
  { t0: T(P1(0x82)), t1: T(P1(0x84)), layer: 'vox', text: '人声采样第一次出现', sub: '两小节只唱两个音' },
  { t0: T(P1(0x84)), t1: T(P1(0x87)), text: '这3段和前面一模一样', sub: '同一句，游戏又放了一遍' },
  { t0: T(P1(0x87)), t1: T(P1(0x88)), layer: 'harp', text: '过门：竖琴只弹了8个音' },
  { t0: T(P1(0x88)), t1: T(P1(0x8a)), layer: 'tamb', text: 'B段：铃鼓和弦乐进来', sub: '没有鼓，低音只剩弦乐' },
  { t0: T(P1(0x8a)), t1: T(P1(0x8b), 52), layer: 'harp', text: '竖琴：E、D、E、F、G、A', sub: '和前面叠层时是同一句' },
  { t0: T(P1(0x8b), 52), t1: T(P1(0x8c)), layer: 'oboe', text: '双簧管第一次出现', sub: 'E、A、C，顺着A小调和弦往上' },
  { t0: T(P1(0x8c)), t1: T(P1(0x8f)), layer: 'oboe', text: '这两段和前面两段一样', sub: '只多了一条双簧管' },
  { t0: T(P1(0x8f)), t1: T(P1(0x90)), layer: 'pizz', text: '拨弦这一行换成了钢琴', sub: '音量只有4，几乎听不见' },
  { t0: T(P1(0x90)), t1: T(P1(0x92)), layer: 'drums', text: '“咚咚”声：敲击音色bonk', sub: '在主文件里，平时也响' },
  { t0: T(P1(0x92)), t1: T(P1(0x94)), layer: 'piano', text: '钢琴这一行换成了钟琴', sub: '钢琴在下面一个音一个音往上走' },
  { t0: T(P1(0x94)), t1: T(P1(0x95)), layer: 'oboe', text: '正弦波：一下实音一下回声', sub: '回声音量只有1/4', echoArrows: 2 },
  { t0: T(P1(0x95)), t1: T(P2(0x7e)), layer: 'harp', text: '尾声：竖琴一直弹高音E', sub: '放完这里，跳回开头' },
  { t0: T(P2(0x7e)), t1: T(P2(0x7f)), kind: 'burst', text: '第二圈：鼓和踩镲全加上', sub: '游戏里，屏幕上僵尸≥10只就是这样', rows: ['hat', 'drums'] },
  { t0: T(P2(0x7f)), t1: T(P2(0x80)), layer: 'hat', text: '游戏里，踩镲是慢慢淡入的', sub: '鼓等到下一个小节线，一下子进来' },
  { t0: T(P2(0x80)), t1: T(P2(0x82)), layer: 'drums', text: '鼓：A段的军鼓', sub: '到B段会换另一种军鼓' },
  { t0: T(P2(0x82)), t1: T(P2(0x88)), layer: 'hat', text: '踩镲：拍上是闭镲', sub: '每拍后面跟着开镲' },
  { t0: T(P2(0x88)), t1: T(P2(0x8a)), layer: 'bass', text: '低音提琴加进来', sub: '和弦乐弹同一条线，差一个八度' },
  { t0: T(P2(0x8a)), t1: T(P2(0x8c)), text: '又到叠层那一段', sub: '前面就是在这里一层层叫醒的' },
  { t0: T(P2(0x8c)), t1: T(P2(0x90)), text: '片头就是这一段', sub: '24个声道一起响' },
  { t0: T(P2(0x90)), t1: T(P2(0x94)), layer: 'drums', text: '全曲最密：一段50多下', sub: '底鼓、军鼓、bonk、激光一起响' },
  { t0: T(P2(0x94)), t1: T(P2(0x96)), layer: 'drums', text: '鼓一下子收了一大半', sub: '从50多下，降到十几下' },
  { t0: T(P2(0x96)), t1: T(P3(0x7e)), text: '放完这一段，跳回开头', sub: '游戏里就这样一圈接一圈' },
  { t0: T(P3(0x7e)), t1: T(END), text: '原声专辑在第三圈淡出', sub: '游戏里不会停' },
];

// ---------------------------------------------------------------- 场景
// 夜里的后院泳池（background4）加游戏的雾。中间 3 行是水道（低音、人声、拨弦）。
export const 场景 = {
  map: 'fog',
  day: 'IMAGE_BACKGROUND3', night: 'IMAGE_BACKGROUND4',
  alwaysNight: true, ground: true, shadowScale: 0,
  cellW: 100, lampW: 90, noteRange: 14,   // 音符上下错开最多 14 px，不碰上下行的边（用户 11-12）
  water: ['bass', 'vox', 'pizz'],
  LAYER: {
    hat: { name: '踩镲', ch: 'CH 23', plant: 'Puffshroom', scale: 0.9, color: '#ffe45c', dx: 0, dy: 0, pad: 'hat' },
    drums: { name: '鼓', ch: 'CH 16–22', plant: 'Fumeshroom', scale: 0.72, color: '#ff4f6d', dx: 0, dy: 0, pad: 'kick' },
    tamb: { name: '铃鼓', ch: 'CH 15', plant: 'ScaredyShroom', scale: 0.72, color: '#ff9cf1', dx: 0, dy: 0, pad: 'ring', drum: true },
    bass: { name: '低音', ch: 'CH 12 16', plant: 'SeaShroom', scale: 0.9, color: '#b98cff', dx: 0, dy: 0, ins: [8], sameIns: [5, 6] },
    vox: { name: '人声', ch: 'CH 8–12', plant: 'Magnetshroom', scale: 0.6, color: '#c8f4ff', dx: 0, dy: 0, ins: [39] },
    pizz: { name: '拨弦', ch: 'CH 4–5', plant: 'Cactus', scale: 0.6, color: '#6fb7ff', dx: 0, dy: 0, ins: [2],
      rename: [P1, P2].map((P) => [T(P(0x8f)), T(P(0x90)), '钢琴']) },   // 8F 声道 4–5 是很轻的钢琴（音量 4）
    piano: { name: '钢琴', ch: 'CH 0–3', plant: 'SplitPea', scale: 0.72, color: '#8dff6b', dx: 0, dy: 0, ins: [1],
      rename: [P1, P2].map((P) => [T(P(0x90)), T(P(0x94)), '钟琴']) },   // 90–93 声道 0–3 换成钟琴，钢琴挪到声道 6–9
    oboe: { name: '双簧管', ch: 'CH 13–14', plant: 'Hypnoshroom', scale: 0.72, color: '#5cf2d6', dx: 0, dy: 0, ins: [3],
      rename: [[T(P1(0x94)), T(P2(0x7e)), '正弦波'], [T(P2(0x94)), T(P3(0x7e)), '正弦波']] },   // 94–96 是正弦波
    harp: { name: '竖琴', ch: 'CH 6–7', plant: 'Starfruit', scale: 0.66, color: '#ffb347', dx: 0, dy: 0, ins: [7] },
  },
  hatClosedIns: 32,
  cameraPulse: 'drums',
  OUTRO_SLEEP: { hat: 3.0, drums: 2.6, tamb: 2.2, bass: 1.8, vox: 1.4, pizz: 1.0, piano: 0.6, oboe: 0.3, harp: 0 },
};

export const 片尾 = ['Rigor Mormist', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL, 2.52],
  hx: 1010,
  h: [['浓雾关BGM', 112, '#b8f24a', 'g', 300], ['拆成', 110, '#ffe45c', '', 450], ['24个声道', 140, '#ffe45c', '', 600], ['路灯花照亮一行，就响一轨', 54, '#ff8f6b', '', 730], ['Rigor Mormist', 56, '#fff3c4', 'latin', 820]],
  v: [['浓雾关BGM', 112, '#b8f24a', 'g', 170], ['拆成24个声道', 130, '#ffe45c', '', 330], ['路灯花照亮一行，就响一轨', 60, '#ff8f6b', '', 450], ['Rigor Mormist', 58, '#fff3c4', 'latin', 535]],
};

// ---------------------------------------------------------------- 混音
export const 混音 = {
  pre: 'o8b',
  SECTIONS: [
    { from: -1, to: 0, target: -4 },
    { from: 0, to: 2, target: 0 }, { from: 2, to: 3, target: -10 }, { from: 3, to: 4, target: -8 },
    { from: 4, to: 5, target: -6.5 }, { from: 5, to: 6, target: -5.5 }, { from: 6, to: 7, target: -4.5 },
    { from: 7, to: 8, target: -3.5 }, { from: 8, to: 9, target: -2.5 }, { from: 9, to: 10, target: -1.5 },
    { from: 10, to: 12, target: -0.5 }, { from: 12, to: 14, target: 0 },
    { from: 14, to: REPLAY_AT, target: null },
    { from: REPLAY_AT, to: P2(0x7e), target: -3 },
    { from: P2(0x7e), to: SEQ.length, target: -0.5 },
  ],
  sfx: [{ file: 'sounds/readysetplant.ogg', t: READY, db: -9 }],
  DUCK_DB: -3.5,
  target: -14, ceiling: -3.2,
  outroFade: [OUTRO - 1, 32, OUTRO, 64],
};
