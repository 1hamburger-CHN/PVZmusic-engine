// 禅境花园 · Zen Garden（Music.cpp：禅境花园和智慧树都放 MUSIC_TUNE_ZEN_GARDEN，入口 0xDD）。
// 场景：禅境花园的温室（Background_Greenhouse.jpg），植物种在禅境花盆里，整片白天。
// 用户 11-18 定：叫醒方式用留声机（wake: 'phono'）。ZenGarden.cpp：植物有需求时头上冒气泡，其中一种是留声机（PLANTNEED_PHONOGRAPH）；
// 用留声机放给它听（ZenGarden_phonograph 动画，FOLEY_PHONOGRAPH），需求满足 → 开心状态（STATE_ZEN_GARDEN_HAPPY）、花盆冒光点（PottedZenGlow）。
// 蘑菇在温室里白天一直睡、没有需求（GetPlantsNeed 对 GARDEN_MAIN 里的夜间植物返回 PLANTNEED_NONE），所以左边不用蘑菇。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// order DD–EB（15 个，每个 64 行），EB 末格 BDD 跳回 DD；speed 2、tempo 80：每行 3000 帧 = 62.5 ms，8 行一拍 = 120 BPM，一圈正好 60 秒。
// 段落（分析/逐声道.mjs）：A = DD DE（钢琴、竖琴、竖琴高音、正弦波、人声）→ B = DF E0 E1 E2（竖琴、竖琴高音、正弦波；189/190 来回两遍）
// → C = E3 E4 E5 E6（B 段加双簧管；192/193/192）→ D = E7 E8 E9（竖琴和弦变了 A–G–F、人声、正弦波长音）→ A′ = EA EB（EA = pattern 187 = DD）→ 回 DD。
// 没有鼓、没有贝斯：用到的乐器只有 1 Piano、3 Oboe、7 Harp、27 sinewaveg3、54 vox - c4。hihats 文件在 DD–EB 里一个音都没有；
// Music.cpp 禅境花园只开主文件，没有加鼓机制。
// 原声专辑（music\Laura Shigihara - Zen Garden_L.ogg，60.1 秒）= 从 DD 起原样放到 EB（包络相关 0.87，偏移 0，见 设计与计划.md）。
const ALL = Array.from({ length: 30 }, (_, k) => k);
export const 调 = { key: 'C major' };
export const 曲目 = {
  title: 'Zen Garden',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 3, rowFrames: 3000,
  windows: {
    dd: { order: 0xdd, from: 0xea },   // DD 在原曲里的前一个是 EB（BDD 跳回来）
    de: { order: 0xde, from: 0xea },
    df: { order: 0xdf }, e0: { order: 0xe0 }, e1: { order: 0xe1 }, e2: { order: 0xe2 },
    e3: { order: 0xe3 }, e4: { order: 0xe4 }, e5: { order: 0xe5 }, e6: { order: 0xe6 },
    e7: { order: 0xe7 }, e8: { order: 0xe8 }, e9: { order: 0xe9 }, ea: { order: 0xea }, eb: { order: 0xeb },
  },
  // 声道和乐器：钢琴/双簧管 0–5（0 主音，1–5 回声）；竖琴 6–10（6、7 主音，8–10 回声）；竖琴高音 11–15（11、12 主音，13–15 回声）；
  // 正弦波 16（主音）、17（回声）；人声 vox 18–21（18、19 主音，20、21 回声）
  layers: [
    { name: 'harp', channels: [6, 7, 8, 9, 10] },
    { name: 'harpHi', channels: [11, 12, 13, 14, 15] },
    { name: 'keys', channels: [0, 1, 2, 3, 4, 5] },
    { name: 'vox', channels: [18, 19, 20, 21] },
    { name: 'sine', channels: [16, 17], },
  ],
  echoVolBelow: 20,   // 主音音量 32–48，回声 1–16
};

// ---------------------------------------------------------------- 时间线
// 钩子 DD DE（A 段全开）→ drop 进 DF（B 段），只剩竖琴 → E0 竖琴高音 → E3 双簧管（C 段；E0→E3 = 190→191，原曲 E2→E3 同 pattern）
// → E4 → E7 人声（D 段；E4→E7 = 192→194，原曲 E6→E7 同 pattern）→ E8 E9 → EA 钢琴（同一行换回钢琴）→ EB 正弦波主旋律最后醒
// → DD EB 全部归位（187↔197 循环：EA→EB、EB→DD）→ DD EB 逐层退场 → 准备—放置—种植 → 照专辑从 DD 放一圈到 EB
const STACK = ['dd', 'de', 'df', 'e0', 'e3', 'e4', 'e7', 'e8', 'e9', 'ea', 'eb', 'dd', 'eb', 'dd', 'eb'];
const RSEQ = ['dd', 'de', 'df', 'e0', 'e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9', 'ea', 'eb'];
export const SEQ = [...STACK, ...RSEQ];
export const MUTE = [];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ, tail: 1.5 });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 11, OUTRO = SEQ.length - 1;
export const REPLAY_AT = STACK.length;                   // 15
const RP = (name) => REPLAY_AT + RSEQ.indexOf(name);
const END = SEQ.length;

// 行序 = 醒来顺序（从下往上）
export const LAYER_ORDER = ['harp', 'harpHi', 'keys', 'vox', 'sine'];
export const ENTRY = {
  harp: [2, 0],      // drop：竖琴分解和弦，整首每个窗口都在
  harpHi: [3, 8],    // E0 第 8 行：竖琴高音第一个音 E
  keys: [4, 0],      // E3：双簧管 E 拖五拍
  vox: [6, 0],       // E7：人声 C
  sine: [10, 0],     // EB：主旋律
};
export const EXIT = { sine: [13, 0], vox: [13, 32], keys: [14, 0], harpHi: [14, 16], harp: [14, 48] };
export const REPLAY = {
  at: REPLAY_AT,
  spans: {
    harp: [[RP('dd'), 0, END, 0]], keys: [[RP('dd'), 0, END, 0]], vox: [[RP('dd'), 0, END, 0]], sine: [[RP('dd'), 0, END, 0]],
    harpHi: [[RP('de'), 8, END, 0]],
  },
};
export const READY = T(REPLAY_AT) - 1.1;
export const layerOn = makeLayerOn(T, DROP, ENTRY, MUTE, { EXIT, REPLAY });
// 留声机：游戏里放两遍（mAnimRate 20，37 帧，ZenToolUpdate aPlayTime = 2，共 3.7 秒）才满足需求；这里放一遍（1.85 秒），放完那一刻醒
export const 留声机 = { lead: 37 / 20 };

// 字幕：出处见 设计与计划.md「字幕依据」
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Zen Garden', sub: '植物大战僵尸 · 禅境花园BGM', hook: '这首BGM，一个鼓都没有' },
  { t0: T(2), t1: T(3), layer: 'harp', text: '竖琴：C、C、B、G', subs: [[T(2), '一拍一个音，从头弹到尾'], [T(2, 32), '每个音后面，跟着几声回声']], echoArrows: 2 },
  { t0: T(3), t1: T(4), layer: 'harpHi', text: '竖琴高音：E、D、B', sub: '往下走三步，每四小节来一次' },
  { t0: T(4), t1: T(5), layer: 'keys', text: '双簧管：E、D、F、E', sub: '第一个音，拖了五拍' },
  { t0: T(5), t1: T(6), layer: 'harp', text: '竖琴：原曲前40秒', sub: '弹的都是这同一句' },
  { t0: T(6), t1: T(7), layer: 'vox', text: '人声：采样名叫 vox', subs: [[T(6), '一个音拖满一小节：C'], [T(6, 32), '下一小节：B']] },
  { t0: T(7), t1: T(8), layer: 'vox', text: '人声：C、B、A，往下走', sub: '这个A，拖满两小节', 乐理: 'C、B 在上一个窗口 E7，A 在这个窗口 E8' },
  { t0: T(8), t1: T(9), layer: 'harp', text: '竖琴：和弦终于变了', sub: '低音一小节换一个：A、G' },
  { t0: T(9), t1: T(10), layer: 'keys', text: '这一行换成了钢琴', sub: 'C、G、F、E，两拍一个音' },
  { t0: T(10), t1: T(FINAL), layer: 'sine', text: '正弦波：主旋律', subs: [[T(10), 'C、G、F、E、C，一路往下'], [T(10, 32), '前四个音，和钢琴是同一组']] },
  { t0: T(FINAL), t1: T(13), kind: 'full', text: '5层，全部归位', subs: [[T(FINAL), '没有鼓，也没有贝斯'], [T(12), '每一层，都带着自己的回声声道']] },
  { t0: T(13), t1: T(REPLAY_AT), text: '从上往下，一层层退场', sub: '竖琴最后走' },
  // 重放：照原声专辑（= 游戏一圈 DD→EB）
  { t0: T(RP('dd')), t1: T(RP('df')), text: '照原声专辑，从头放一遍', subs: [[T(RP('dd')), '专辑就是游戏里的一整圈：60秒'], [T(RP('de')), '开头这一段，就是钩子']] },
  { t0: T(RP('df')), t1: T(RP('e1')), layer: 'sine', text: '正弦波：弹两个音，停五拍', subs: [[T(RP('df')), '再接四个音：C、B、D、E'], [T(RP('e0')), '第二遍，换成高处的E、D、F、E']] },
  { t0: T(RP('e1')), t1: T(RP('e3')), text: '这8秒和前8秒，逐格相同', sub: '钢琴和人声，一直歇着' },
  { t0: T(RP('e3')), t1: T(RP('e5')), layer: 'keys', text: '双簧管进来：E、D、F、E', sub: '这一行，在这里换成双簧管' },
  { t0: T(RP('e5')), t1: T(RP('e7')), layer: 'keys', text: '双簧管：同一句，再吹一遍', sub: '竖琴还是那一句' },
  { t0: T(RP('e7')), t1: T(RP('ea')), layer: 'vox', text: '最后一段：人声回来了', subs: [[T(RP('e7')), '竖琴的和弦，第一次变'], [T(RP('e8')), '人声：C、B、A，再从E往下：E、D、B']], 乐理: '人声 C、B 在 E7，A 在 E8，E、D、B 在 E9' },
  { t0: T(RP('ea')), t1: T(END), text: '回到开头那一段', subs: [[T(RP('ea')), '钢琴换回来了'], [T(RP('eb')), '游戏里放到这，跳回开头一直循环']] },
];

// ---------------------------------------------------------------- 场景
// 温室（greenhouse.js）：每一格是温室花架上的竹垫，左边第二列是禅境花盆。植物都是能种进禅境花园的白天植物，按音色配：
// 金盏花（禅境花园专属植物）= 竖琴，杨桃 = 竖琴高音，玉米投手 = 钢琴/双簧管，大嘴花（有嘴）= 人声，向日葵 = 主旋律
export const 场景 = {
  map: 'greenhouse',
  day: 'IMAGE_BACKGROUND_GREENHOUSE', night: 'IMAGE_BACKGROUND_GREENHOUSE',
  rowH: 136, cellW: 100, potGame: true, potScale: 1.2, potRaise: 36, alwaysDay: true, shadowScale: 0,
  wake: 'phono',
  noteRange: 34,
  LAYER: {
    harp: { name: '竖琴', ch: 'CH 6–10', plant: 'Marigold', scale: 1.3, color: '#ffd04a', dx: 0, dy: 0, ins: [7] },
    harpHi: { name: '竖琴高音', ch: 'CH 11–15', plant: 'Starfruit', scale: 1.25, color: '#ff9cf1', dx: 0, dy: 0, ins: [7] },
    keys: { name: '钢琴', ch: 'CH 0–5', plant: 'Cornpult', scale: 1.15, color: '#7bdcff', dx: 0, dy: 0, ins: [1], sameIns: [],
      rename: [[T(4), T(9), '双簧管'], [T(RP('e3')), T(RP('e7')), '双簧管']] },
    vox: { name: '人声', ch: 'CH 18–21', plant: 'Chomper', scale: 0.95, color: '#c79bff', dx: 0, dy: 0, ins: [54] },
    sine: { name: '正弦波', ch: 'CH 16 17', plant: 'SunFlower', scale: 1.12, color: '#8dff6b', dx: 0, dy: 0, ins: [27] },
  },
  hatClosedIns: 0,
  cameraPulse: null,
  OUTRO_SLEEP: { harp: 2.6, harpHi: 1.0, keys: 1.4, vox: 1.8, sine: 2.2 },
};

export const 片尾 = ['Zen Garden', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL, 1.2],
  hx: 1010,
  h: [['禅境花园BGM', 116, '#b8f24a', 'g', 300], ['拆成', 110, '#ffe45c', '', 450], ['5层', 150, '#ffe45c', '', 610], ['一个鼓都没有', 64, '#ff8f6b', '', 740], ['Zen Garden', 64, '#fff3c4', 'latin', 840]],
  v: [['禅境花园BGM', 116, '#b8f24a', 'g', 170], ['拆成5层', 140, '#ffe45c', '', 330], ['一个鼓都没有', 66, '#ff8f6b', '', 450], ['Zen Garden', 64, '#fff3c4', 'latin', 540]],
};

// ---------------------------------------------------------------- 混音
// 音效：留声机只有动画没有声音（用户 11-18：phonograph.ogg 四个音不在调上、像乐器混进曲子，去掉）。
export const 混音 = {
  pre: 'eb',
  SECTIONS: [
    { from: -1, to: 0, target: -1 },
    { from: 0, to: 2, target: 0 }, { from: 2, to: 3, target: -10 }, { from: 3, to: 4, target: -8.5 },
    { from: 4, to: 6, target: -7 }, { from: 6, to: 9, target: -5.5 }, { from: 9, to: 10, target: -4 },
    { from: 10, to: FINAL, target: -2 }, { from: FINAL, to: 13, target: 0 },
    { from: 13, to: REPLAY_AT, target: null },
    { from: REPLAY_AT, to: SEQ.length, target: -1 },
  ],
  sfx: [
    { file: 'sounds/readysetplant.ogg', t: READY, db: -9 },
  ],
  DUCK_DB: -3.5, noDuck: [],
  target: -14, ceiling: -3.2,
  outroFade: [OUTRO, 16, OUTRO, 64],
};
