// 疯狂戴夫 · Crazy Dave（主菜单曲）。Music.cpp：MUSIC_TUNE_TITLE_CRAZY_DAVE_MAIN_THEME，入口 0x98。
// 源码里放它的地方：标题画面（MusicTitleScreenInit）、主菜单（GameSelector）、戴夫的商店（StoreScreen::Update）、
// 关卡里戴夫说话时（CutScene.cpp：mCrazyDaveTime > 0）。没有加鼓机制（UpdateMusicBurst 不管这首），游戏里 18 个声道一直全开。
// 画面：白天前院（用户 11-18 定），照白天期用“种植”叫醒（wake: 'plant'）；植物全用前面各期没上过场的 8 种（用户 11-18 定）。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// order 98–9C 各 256 行（8 小节），9C 末格 B98 跳回 98。speed 5、tempo 183：每行 3275 帧 = 68.2 ms，8 行一拍 ≈ 110 BPM，
// 32 行一小节 = 2.18 秒，64 行一个窗口 = 2 小节 = 4.37 秒，每个 order 4 个窗口。
// 段落：98 前半 A段引子（竖琴 + 正弦波 + 拨弦，没有鼓和贝斯）→ 98 后半 加打击、贝斯、人声 → 99 前半同 98 后半 → 99 后半 回到引子
// → 9A B段（全部进来：钢琴主旋律、风琴、底鼓军鼓）→ 9B B段再一遍（风琴换成四音和弦、补旋律）→ 9C C段（风琴快跑，没有竖琴和人声）→ 回 98。
// 原声专辑（music\Laura Shigihara - Crazy Dave (Intro Theme)_L.ogg，87.37 s）= 从 98 起原样放到 9C 末尾，正好一圈
// （分析/专辑比对.mjs 偏移 0；分析/频谱比对.mjs 每 4 秒相关 0.88–0.97，都高于错开一个 pattern 的对照）。
// 贝斯采样（40 resobass - c2b）没调准：实测比 tracker 音名低纯四度（tracker C5 → 实际 G1，分析/测贝斯.mjs），音名按实际发声算（insTranspose）。
const hex = (o) => o.toString(16);
const sub = (order, k, extra = {}) => ({ order, row: 64 * k, rows: 64, from: Math.max(0x98, order - 2), ...extra });
const ORD = [0x98, 0x99, 0x9a, 0x9b, 0x9c];
const ALL = Array.from({ length: 18 }, (_, k) => k);
// 调：G 小调（两个降号 B♭ E♭）。F♯ 是导音；C♯ 是往上进 D 的 ♯4（引子竖琴 C♯ D C♯ D、正弦波 D C♯ D，贝斯 C C♯ D）
export const 调 = { key: 'G minor' };
export const 曲目 = {
  title: 'Crazy Dave',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 5, rowFrames: 3275,
  windows: {
    ...Object.fromEntries(ORD.flatMap((o) => [0, 1, 2, 3].map((k) => [hex(o) + k, sub(o, k)]))),
    // 叠层段 9C 放完回到 98：从 9B 播起，9B → 9C → (B98) → 98，和原曲一圈的衔接一样
    ...Object.fromEntries([0, 1, 2, 3].map((k) => ['c98' + k, sub(0x98, k, { from: 0x9b })])),
  },
  // 层按乐器分（乐器从 1 数）
  layers: [
    { name: 'perc', channels: ALL, onlyInstruments: [45, 46, 47, 33, 30] },  // dice、dice2、tennis；reverse cymbal、rewind
    { name: 'drums', channels: ALL, onlyInstruments: [60, 48] },             // bass strong（底鼓）、loud snare（军鼓）
    { name: 'bass', channels: ALL, onlyInstruments: [40] },                  // resobass - c2b
    { name: 'harp', channels: ALL, onlyInstruments: [7] },
    { name: 'organ', channels: ALL, onlyInstruments: [28] },                 // organc4
    { name: 'vox', channels: ALL, onlyInstruments: [54] },                   // vox - c4（人声采样）
    { name: 'sine', channels: ALL, onlyInstruments: [27] },                  // sinewaveg3（正弦波）
    { name: 'piano', channels: ALL, onlyInstruments: [1, 2] },               // Piano；A段是 pizzicato - c3（拨弦）
  ],
  insTranspose: { 40: -5 },
  echoVolBelow: 16,
};

// ---------------------------------------------------------------- 时间线
// 钩子 9A 前 4 小节（B段，全开）→ drop 进 9B 只剩打击 → 9B 叫醒鼓、贝斯、竖琴 → 9C 叫醒风琴 → 回 98 引子（这时只有竖琴在弹）
// → 人声弱起 → 98 后半正弦波 → 99 → 9A 钢琴主旋律最后醒 → 9B 全部归位、后半逐层退场 → “准备—放置—种植！” → 照原声专辑从 98 重放一圈。
// drop 那一刀：9A 第 4 小节 → 9B 第 1 小节，这时只剩打击，打击在 9A、9B 里逐格相同（听不出）。
const W4 = (o, p = hex(o)) => [0, 1, 2, 3].map((k) => p + k);
const STACK = ['9a0', '9a1', ...W4(0x9b), ...W4(0x9c), ...W4(0x98, 'c98'), ...W4(0x99), ...W4(0x9a), ...W4(0x9b)];
const RSEQ = ORD.flatMap((o) => W4(o));
export const SEQ = [...STACK, ...RSEQ];
export const MUTE = [];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ, tail: 1.5 });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 22, OUTRO = SEQ.length - 1;
export const REPLAY_AT = STACK.length;                   // 26
const RP = (name) => REPLAY_AT + RSEQ.indexOf(name);
const END = SEQ.length;

// 行序 = 醒来顺序（从下往上）：打击 → 鼓 → 贝斯 → 竖琴 → 风琴 → 人声 → 正弦波 → 钢琴（主旋律）
export const LAYER_ORDER = ['perc', 'drums', 'bass', 'harp', 'organ', 'vox', 'sine', 'piano'];
export const ENTRY = {
  perc: [2, 0],       // 9B 开头
  drums: [3, 0],      // 9B 第 3 小节
  bass: [4, 0],       // 9B 第 5 小节
  harp: [5, 0],       // 9B 第 7 小节：竖琴 B♭ G D D G B♭
  organ: [6, 4],      // 9C 第 1 小节第 4 行：风琴第一个和弦
  vox: [11, 47],      // 98 第 4 小节第 15 行：人声弱起 C♯ D G B♭
  sine: [12, 0],      // 98 第 5 小节：正弦波 G D C♯ D F D
  piano: [18, 0],     // 9A：钢琴主旋律 G D B♭ G F
};
export const EXIT = {
  piano: [24, 0], sine: [24, 16], vox: [24, 32], organ: [24, 48], harp: [25, 0], bass: [25, 16], drums: [25, 32], perc: [REPLAY_AT, 0],
};
// 重放：每层在重放里第一次有音时种下，之后不再收。98 开头：竖琴、正弦波、拨弦；98 第 4 小节人声弱起；98 第 5 小节打击、贝斯；9A 鼓、风琴
export const REPLAY = {
  at: REPLAY_AT,
  spans: {
    harp: [[RP('980'), 0, END, 0]], sine: [[RP('980'), 0, END, 0]], piano: [[RP('980'), 0, END, 0]],
    vox: [[RP('981'), 47, END, 0]],
    perc: [[RP('982'), 0, END, 0]], bass: [[RP('982'), 0, END, 0]],
    drums: [[RP('9a0'), 0, END, 0]], organ: [[RP('9a0'), 0, END, 0]],
  },
};
export const READY = T(REPLAY_AT) - 1.1;
export const layerOn = makeLayerOn(T, DROP, ENTRY, MUTE, { EXIT, REPLAY });

// 字幕：出处见 设计与计划.md「字幕依据」。没新东西讲的地方让上一条挂着，不留空档
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Crazy Dave', sub: '植物大战僵尸 · 主菜单BGM', hook: '戴夫一开口，放的就是它' },
  { t0: T(2), t1: T(3), layer: 'perc', text: '打击：采样名叫 dice、tennis', sub: '骰子和网球，每半拍一下' },
  { t0: T(3), t1: T(4), layer: 'drums', text: '鼓：军鼓打第2、4拍', sub: '底鼓在第3拍多踩一下' },
  { t0: T(4), t1: T(5), layer: 'bass', text: '贝斯：G、B♭、C、C♯、D', sub: '一路往上走，走到 D 再落回 G' },
  { t0: T(5), t1: T(6), layer: 'harp', text: '竖琴：B♭、G、D', sub: 'G小调的三个音，拆开一个个弹' },
  { t0: T(6), t1: T(8), layer: 'organ', text: '风琴：C段，它是主角', subs: [[T(6), '先按几下和弦'], [T(7), '然后一格一个音，一小节16个']] },
  { t0: T(8), t1: T(10), layer: 'bass', text: '贝斯：谱上写的 C', subs: [[T(8), '响出来却是 G：采样低了四度'], [T(9), '最后两小节鼓停了，只剩网球']] },
  { t0: T(10), t1: T(11), layer: 'harp', text: '回到开头：主菜单就从这里响起', sub: '竖琴：C♯、D、C♯、D、B♭、G' },
  { t0: T(11), t1: T(12), layer: 'vox', text: '人声：采样名叫 vox', sub: 'C♯、D、G、B♭，往上爬进来' },
  { t0: T(12), t1: T(14), layer: 'sine', text: '正弦波：G、D、C♯、D、F、D', subs: [[T(12), '最纯的波形，压在最下面'], [T(13), '人声：一个音拖两拍']] },
  { t0: T(14), t1: T(17), text: '前四小节，和上一段几乎一样', subs: [[T(14), '人声、贝斯、打击都在'], [T(16), '然后又回到竖琴那一句']] },
  { t0: T(17), t1: T(18), layer: 'perc', text: '反向镲：采样名 reverse cymbal', sub: '倒着放的镲，把人推进下一段' },
  { t0: T(18), t1: T(19), layer: 'piano', text: '钢琴：G、D、B♭、G、F', sub: '正弦波一直在下面弹同一条旋律' },
  { t0: T(19), t1: T(20), layer: 'vox', text: '人声：D、C、B♭，一级级往下', sub: '两拍一个音，接着前面往下走' },
  { t0: T(20), t1: T(22), layer: 'organ', text: '风琴：每拍按一个和弦', subs: [[T(20), '和贝斯一起，四小节转一圈'], [T(21), '这就是戴夫的主题']] },
  { t0: T(22), t1: T(24), kind: 'full', text: '8层，全部归位', subs: [[T(22), '风琴这一遍，一次按四个音'], [T(22, 32), '和弦后面还补一句：E♭、B♭、A、G'], [T(23), '其他声部，和上一遍一样']] },
  { t0: T(24), t1: T(REPLAY_AT), text: '从上往下，一层层退场', sub: '打击最后走' },
  // 重放：照原声专辑（98 99 9A 9B 9C 一圈）
  { t0: T(RP('980')), t1: T(RP('982')), layer: 'piano', text: '照原声专辑，从头放一遍', subs: [[T(RP('980')), '这一行开头不是钢琴：是拨弦'], [T(RP('981')), '拨弦：B♭、G，跟着竖琴']] },
  { t0: T(RP('982')), t1: T(RP('990')), text: '打击、贝斯、人声进来', sub: '鼓和风琴，还要等一会儿' },
  { t0: T(RP('990')), t1: T(RP('9a0')), text: '前四小节，再来一遍', subs: [[T(RP('990')), '叠层时听过的就是这一段'], [T(RP('992')), '又回到竖琴那一句']] },
  { t0: T(RP('9a0')), t1: T(RP('9b0')), layer: 'piano', text: 'B段：拨弦换成钢琴', subs: [[T(RP('9a0')), '鼓和风琴，这时才进来'], [T(RP('9a2')), '全曲最满的一段']] },
  { t0: T(RP('9b0')), t1: T(RP('9c0')), layer: 'organ', text: 'B段再一遍：风琴换了按法', subs: [[T(RP('9b0')), '一次按四个音'], [T(RP('9b2')), '其他声部，和上一遍一样']] },
  { t0: T(RP('9c0')), t1: T(RP('9c3')), layer: 'organ', text: 'C段：风琴跑起来', subs: [[T(RP('9c0')), '竖琴和人声，这一段都歇着'], [T(RP('9c2')), '钢琴和正弦波也跟着跑']] },
  { t0: T(RP('9c3')), t1: T(END), layer: 'perc', text: '最后：一声倒带', sub: '采样名 rewind，然后跳回开头' },
];

// ---------------------------------------------------------------- 场景
// 白天前院（lawn.js），照白天期：background1 白天、background2 夜里，flip（白天关昼夜反过来），种植叫醒。
// 植物：前面各期都没用过的 8 种（咖啡豆、玉米加农炮、地刺王、吸金磁、墓碑吞噬者、三叶草、花盆、模仿者）
const PIANO_RENAME = [[T(RP('980')), T(RP('9a0')), '拨弦']];
export const 场景 = {
  map: 'lawn',
  day: 'IMAGE_BACKGROUND1', night: 'IMAGE_BACKGROUND2',
  rowH: 94, cellW: 100, ground: true, shadowScale: 0,
  wake: 'plant', flip: true,
  LAYER: {
    perc: { name: '打击', ch: 'CH 15–17', plant: 'Coffeebean', scale: 1.3, color: '#ffe45c', dx: 0, dy: 0, pad: 'hat', ins: [45], sameIns: [46, 47, 33, 30] },
    drums: { name: '鼓', ch: 'CH 17', plant: 'CobCannon', scale: 0.62, color: '#ff4f6d', dx: 0, dy: 0, pad: 'kick', ins: [60], sameIns: [48] },
    bass: { name: '贝斯', ch: 'CH 14', plant: 'SpikeRock', scale: 1.0, color: '#b98cff', dx: 0, dy: 0, ins: [40] },
    harp: { name: '竖琴', ch: 'CH 4–6 13', plant: 'GoldMagnet', scale: 0.95, color: '#7bdcff', dx: 0, dy: 0, ins: [7] },
    organ: { name: '风琴', ch: 'CH 9–12', plant: 'Gravebuster', scale: 0.95, color: '#ffb347', dx: 0, dy: 0, ins: [28] },
    vox: { name: '人声', ch: 'CH 7–13', plant: 'Blover', scale: 0.95, color: '#ff9cf1', dx: 0, dy: 0, ins: [54] },
    sine: { name: '正弦波', ch: 'CH 0 1', plant: 'Pot', scale: 1.1, color: '#5cf2d6', dx: 0, dy: 0, ins: [27] },
    piano: { name: '钢琴', ch: 'CH 2–4', plant: 'Imitater', scale: 1.0, color: '#8dff6b', dx: 0, dy: 0, ins: [1], rename: PIANO_RENAME },
  },
  hatClosedIns: 45,
  cameraPulse: 'drums',
  OUTRO_SLEEP: { perc: 0, drums: 0, bass: 0.2, harp: 0.5, organ: 0.8, vox: 1.1, sine: 1.4, piano: 1.8 },
};

export const 片尾 = ['Crazy Dave', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL, 1.2],
  hx: 960,
  h: [['主菜单BGM', 120, '#b8f24a', 'g', 300], ['拆成', 110, '#ffe45c', '', 450], ['8层', 150, '#ffe45c', '', 610], ['戴夫一开口就是它', 60, '#ff8f6b', '', 740], ['Crazy Dave', 64, '#fff3c4', 'latin', 840]],
  v: [['主菜单BGM', 120, '#b8f24a', 'g', 170], ['拆成8层', 140, '#ffe45c', '', 330], ['戴夫一开口就是它', 66, '#ff8f6b', '', 450], ['Crazy Dave', 64, '#fff3c4', 'latin', 540]],
};

// ---------------------------------------------------------------- 混音
export const 混音 = {
  pre: '993',
  SECTIONS: [
    { from: -1, to: 0, target: -2 },
    { from: 0, to: 2, target: 0 }, { from: 2, to: 3, target: -10 }, { from: 3, to: 4, target: -8 },
    { from: 4, to: 5, target: -6.5 }, { from: 5, to: 6, target: -5 }, { from: 6, to: 10, target: -3.5 },
    { from: 10, to: 18, target: null },   // 回到引子：原曲本来就轻，沿用增益，保留原曲的起伏
    { from: 18, to: 22, target: -0.5 },
    { from: 22, to: 24, target: 0 },
    { from: 24, to: REPLAY_AT, target: null },
    { from: REPLAY_AT, to: SEQ.length, target: null },
  ],
  sfx: [{ file: 'sounds/readysetplant.ogg', t: READY, db: -9 }],
  DUCK_DB: -3.5, noDuck: [],
  target: -14, ceiling: -3.2,
  outroFade: [OUTRO, 48, OUTRO, 64],
};
