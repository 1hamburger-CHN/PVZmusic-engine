// 保龄球 · Loonboon（小游戏曲：坚果保龄球、锤僵尸、小僵尸大麻烦、蹦极闪电战都放它，Music.cpp StartGameMusic）。
// 场景：白天前院 + 保龄球关的红线；植物不睡觉，没开的行是暗的；开一行 = 从红线左边滚出一颗坚果，滚过的格子亮起来（wake: 'bowl'）。
// drop = 一颗爆炸坚果滚进来炸开，灯全灭；全部归位 = 8 行同时滚出坚果。用户 11-13 定：植物必须有红坚果（爆炸坚果）和坚果。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// mainmusic.mo3 里 Loonboon 是 order A6–AF（Music.cpp：入口 0xA6），AF 结尾 BA6 跳回 A6。没有加鼓机制（主文件全开）。
// speed 3、tempo 160：每行 2250 帧 = 46.875 ms，8 行一拍 = 160 BPM，32 行一小节 = 1.5 秒；pattern 是 256 行（8 小节），
// 这里按 64 行（2 小节，3 秒）切成子窗口。A6 是引子：64 行但每行只有一半长（1.5 秒），在时间线上算 32 行（rowsOf + rowScale）。
// 段落：A6 引子 → A7 A 段 → A8 B 段 → A9 A 段（多了男童合唱、铃声）→ AA B 段（最后一小节不同）→ AB C 段（没鼓）→ AC C 段加鼓（192 行）
// → AD C 段收尾 + D 段 → AE D 段 → AF D 段 + 铁皮打击乐 → 跳回 A6。
// 原声专辑（music\Laura Shigihara - Loonboon (In-Game)_L.ogg，2:04.4）= 从 A6 起和游戏同速一路放到 AF，再 A6、A7，在 A7 里淡出（包络比对见 设计与计划.md）
const hex = (o) => o.toString(16);
const W64 = (order, k, extra = {}) => ({ order, row: 64 * k, rows: 64, from: Math.max(0xa6, order - 2), ...extra });
const NWIN = { 0xa7: 4, 0xa8: 4, 0xa9: 4, 0xaa: 4, 0xab: 4, 0xac: 3, 0xad: 4, 0xae: 4, 0xaf: 4 };
const ALL = Array.from({ length: 30 }, (_, k) => k);
// 调：G♯ 小调（5 个升号）。拿不准的调外音见 设计与计划.md「乐理」
export const 调 = { key: 'G# minor', 拼写: { D: 'D♮' } };
export const 曲目 = {
  title: 'Loonboon',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 3, rowFrames: 2250,
  windows: {
    ...Object.fromEntries(Object.entries(NWIN).flatMap(([o, n]) => Array.from({ length: n }, (_, k) => [hex(+o) + k, W64(+o, k)]))),
    a6: { order: 0xa6, from: 0xa6, rowScale: 0.5 },            // 重放开头：引子
    a6b: { order: 0xa6, from: 0xaf, rowScale: 0.5 },           // AF 跳回来的那一遍
  },
  // 层按乐器分（乐器从 1 数），不按声道：同一个声道在不同段落换乐器（声道 4–7 在 C 段是钢琴，声道 11 在 D 段是贝斯）
  layers: [
    { name: 'hat', channels: ALL, onlyInstruments: [32, 24, 33, 39] },        // 闭镲、开镲、反向镲、bellvox 铃声
    { name: 'kick', channels: ALL, onlyInstruments: [25, 65, 68, 69] },       // 底鼓；AE 末尾起是 smash bass drum、metal loud/light
    { name: 'snare', channels: ALL, onlyInstruments: [29, 61, 66, 67] },      // A 段军鼓、B/C 段拍手；AF 是 oil drum snare、industrial bass
    { name: 'bass', channels: ALL, onlyInstruments: [6] },                    // Attacker Bass
    { name: 'harp', channels: ALL, onlyInstruments: [7, 2] },                 // 竖琴 + 拨弦
    { name: 'sine', channels: ALL, onlyInstruments: [27] },                   // 正弦波 sinewaveg3
    { name: 'strings', channels: ALL, onlyInstruments: [62, 63, 5, 64] },     // 中提琴、中提琴组、弦乐、男童合唱
    { name: 'piano', channels: ALL, onlyInstruments: [1] },
  ],
  echoVolBelow: 16,
};

// ---------------------------------------------------------------- 时间线
// 钩子 A7 后半（A 段，主旋律在钢琴上）→ drop 进 B 段（A8），只剩踩镲 → 底鼓 → 拍手 → 回到 A 段（A9）叫醒贝斯、竖琴、正弦波
// → B 段（AA）叫醒中提琴 → AA 前 3 个窗口接 A8 最后一个窗口（AA 和 A8 只有最后一小节不同，A8 → A9 是原曲的衔接）→ A9 叫醒钢琴
// → A9 后半全部归位 → AA 前半逐层退场 → “准备—放置—种植！” → 照原声专辑从引子重放一遍
const R_ = (o) => Array.from({ length: NWIN[o] }, (_, k) => hex(o) + k);
const STACK = ['a72', 'a73', 'a80', 'a81', 'a82', 'a83', 'a90', 'a91', 'a92', 'a93', 'aa0', 'aa1', 'aa2', 'a83', 'a90', 'a91', 'a92', 'a93', 'aa0', 'aa1'];
const RSEQ = ['a6', ...R_(0xa7), ...R_(0xa8), ...R_(0xa9), ...R_(0xaa), ...R_(0xab), ...R_(0xac), ...R_(0xad), ...R_(0xae), ...R_(0xaf), 'a6b', ...R_(0xa7)];
export const SEQ = [...STACK, ...RSEQ];
export const MUTE = [];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ, rowsOf: { a6: 32, a6b: 32 }, tail: 1.5 });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 16, OUTRO = SEQ.length - 1;
export const REPLAY_AT = STACK.length;                   // 20
// 重放里某个 order 第 k 个窗口的窗口号（第一圈）
const RP = (o, k = 0) => { const name = hex(o) + k; return REPLAY_AT + RSEQ.indexOf(o === 0xa6 ? 'a6' : name); };
const A6B = REPLAY_AT + RSEQ.indexOf('a6b');
const END = SEQ.length;

// 行序 = 醒来顺序（从下往上）：踩镲 → 底鼓 → 拍手/军鼓 → 贝斯 → 竖琴（+拨弦）→ 正弦波 → 中提琴 → 钢琴（主旋律）
export const LAYER_ORDER = ['hat', 'kick', 'snare', 'bass', 'harp', 'sine', 'strings', 'piano'];
export const ENTRY = {
  hat: [2, 0],        // A8：B 段，踩镲第一次出现
  kick: [3, 0], snare: [4, 0],
  bass: [6, 0],       // A9：A 段，贝斯只在 A 段有
  harp: [7, 0], sine: [8, 0],
  strings: [10, 0],   // AA：B 段的中提琴旋律
  piano: [14, 0],     // A9：A 段主旋律
};
export const EXIT = {
  piano: [18, 0], strings: [18, 16], sine: [18, 32], harp: [18, 48], bass: [19, 0], snare: [19, 16], kick: [19, 32], hat: [REPLAY_AT, 0],
};
// 重放：每层在重放里第一次有音时滚一颗坚果叫醒，之后不再收
export const REPLAY = {
  at: REPLAY_AT,
  spans: {
    piano: [[RP(0xa6), 0, END, 0]],
    kick: [[RP(0xa7), 0, END, 0]], snare: [[RP(0xa7), 8, END, 0]], bass: [[RP(0xa7), 0, END, 0]],
    sine: [[RP(0xa7), 0, END, 0]], harp: [[RP(0xa7), 4, END, 0]],
    strings: [[RP(0xa7, 2), 8, END, 0]],   // A7 第 4 小节第 8 行：中提琴 A♯
    hat: [[RP(0xa8), 0, END, 0]],
  },
};
export const READY = T(REPLAY_AT) - 1.1;
export const layerOn = makeLayerOn(T, DROP, ENTRY, MUTE, { EXIT, REPLAY });

// 滚坚果：醒来时刻前 lead 秒从植物前面出发，dur 秒滚出画面；drop 的爆炸坚果在 boom 那一刻炸（= drop）
export const 保龄 = { lead: 0.12, dur: 1.2, dropRow: 'bass', dropX: 1060, dropRoll: 0.95 };
const BL = 保龄;

// 字幕：出处见 设计与计划.md「字幕依据」。没新东西讲的地方让上一条挂着，不留空档
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Loonboon', sub: '植物大战僵尸 · 坚果保龄球BGM', hook: '保龄球、锤僵尸，放的都是它' },
  { t0: T(2), t1: T(3), layer: 'hat', text: '踩镲：第1、3拍是闭镲', sub: '其余全是开镲' },
  { t0: T(3), t1: T(4), layer: 'kick', text: '底鼓：一小节只踩两三下', sub: '第1拍一下，第2拍后半一下' },
  { t0: T(4), t1: T(5), layer: 'snare', text: '拍手：一小节只拍1下', sub: '落在第3拍上' },
  { t0: T(5), t1: T(6), text: '鼓先凑齐了', sub: '这一段，贝斯一个音都没有' },
  { t0: T(6), t1: T(7), text: '贝斯和人声铃一起进来', subs: [[T(6), '贝斯：半拍一个音，一刻不停'], [T(6, 32), '人声铃在踩镲那行，一声“噢——”拖好几秒']] },
  { t0: T(7), t1: T(8), layer: 'harp', text: '竖琴：G♯、B、D♯，一个个往上', sub: '拨弦从高处一路往下' },
  { t0: T(8), t1: T(9), layer: 'sine', text: '正弦波：和竖琴同一组音', sub: '低一个八度，抢先半拍' },
  { t0: T(9), t1: T(10), layer: 'snare', text: '军鼓：每4小节，末尾滚一串', sub: '这一段打第2、4拍，另一段换成拍手' },
  { t0: T(10), t1: T(11), layer: 'strings', text: '中提琴：D♯、E来回摇', sub: '这一段的旋律，就是它' },
  { t0: T(11), t1: T(13), text: '这一段，贝斯和拨弦都歇着', subs: [[T(11), '它们只在另一段出来'], [T(12), '还差最后一层：让人认出这首歌的那一层']] },
  { t0: T(13), t1: T(14), layer: 'harp', text: '拨弦：最后一小节，一串往下走', sub: '一高一低，一路往下' },
  { t0: T(14), t1: T(15), layer: 'piano', text: '钢琴：D♯、D♮来回颤', sub: '主旋律在它手上' },
  { t0: T(15), t1: T(16), layer: 'piano', text: '钢琴：一路往上跑', sub: 'G♯、A♯、B、C♯、D♯、E', 乐理: '这一窗第 3 小节：F𝄪(G)→G♯→A♯→B→C♯→D♯→E' },
  { t0: T(16), t1: T(18), kind: 'full', text: '8层，全部归位', subs: [[T(16), '开头那一声是男童合唱，在中提琴那行'], [T(16, 32), '一直拖着的“噢——”：踩镲那行的人声铃'], [T(17), '底鼓：一小节5到6下，大半不在拍上']] },
  { t0: T(18), t1: T(REPLAY_AT), text: '从上往下，一层层退场', sub: '钢琴先走，踩镲最后' },
  // 重放：照原声专辑（引子 → A B A B C C D D → 引子 → A 淡出）
  { t0: T(RP(0xa6)), t1: T(RP(0xa7)), text: '照原声专辑，从头放一遍', sub: '开头这串钢琴，比后面快一倍' },
  { t0: T(RP(0xa7)), t1: T(RP(0xa7, 2)), layer: 'piano', text: 'A段：主旋律在钢琴上', sub: 'D♯、D♮来回颤，再往上跑' },
  { t0: T(RP(0xa7, 2)), t1: T(RP(0xa8)), layer: 'strings', text: '中提琴插进来：A♯、G♯、E', sub: '每个音后面跟一声回声', echoArrows: 2 },
  { t0: T(RP(0xa8)), t1: T(RP(0xa8, 2)), layer: 'hat', text: 'B段：踩镲第一次出现', sub: '底鼓、军鼓都少了一半' },
  { t0: T(RP(0xa8, 2)), t1: T(RP(0xa9)), layer: 'piano', text: '钢琴：低音一下，和弦一下', sub: '左手低音，右手按和弦' },
  { t0: T(RP(0xa9)), t1: T(RP(0xa9, 2)), layer: 'strings', text: 'A段又来一遍', sub: '这次多了男童合唱和人声铃' },
  { t0: T(RP(0xa9, 2)), t1: T(RP(0xaa)), layer: 'piano', text: '钢琴：一路往上跑', subs: [[T(RP(0xa9, 2)), '开头又是一声男童合唱'], [T(RP(0xa9, 2), 32), 'G♯、A♯、B、C♯、D♯、E']], 乐理: '第 3、7 小节：F𝄪(G)→G♯→A♯→B→C♯→D♯→E' },
  { t0: T(RP(0xaa)), t1: T(RP(0xaa, 3)), text: 'B段又来一遍', sub: '旋律在中提琴上' },
  { t0: T(RP(0xaa, 3)), t1: T(RP(0xab)), layer: 'piano', text: '最后一小节不一样', sub: '钢琴一拍一下，一直敲D♯' },
  { t0: T(RP(0xab)), t1: T(RP(0xab, 2)), layer: 'piano', text: 'C段：鼓全停了', sub: '钢琴：E、D♯、E、F♯、G♯、A♯、B' },
  { t0: T(RP(0xab, 2)), t1: T(RP(0xac)), layer: 'strings', text: '弦乐垫上长音', sub: '中提琴加弦乐，一小节换一个和弦' },
  { t0: T(RP(0xac)), t1: T(RP(0xac, 2)), layer: 'hat', text: '鼓一样一样回来', sub: '先回来的是踩镲' },
  { t0: T(RP(0xac, 2)), t1: T(RP(0xad)), layer: 'kick', text: '底鼓、拍手也回来了', sub: '和B段一样，一小节两下' },
  { t0: T(RP(0xad)), t1: T(RP(0xad, 2)), layer: 'kick', text: '底鼓：每拍一下，踩满四拍', sub: '钢琴跟着一起砸' },
  { t0: T(RP(0xad, 2)), t1: T(RP(0xae)), layer: 'sine', text: 'D段：正弦波一点点往上蹭', sub: 'G♯、B、D♮、D♯、E，再退回来' },
  { t0: T(RP(0xae)), t1: T(RP(0xae, 2)), layer: 'harp', text: '竖琴：D♯、D♮来回绕', sub: '鼓又全停了' },
  { t0: T(RP(0xae, 2)), t1: T(RP(0xae, 3)), layer: 'strings', text: '中提琴拉出新的一句', sub: '一路爬到最高的E' },
  { t0: T(RP(0xae, 3)), t1: T(RP(0xaf)), layer: 'kick', text: '底鼓换成了铁皮声', sub: '乐器名：metal loud、metal light' },
  { t0: T(RP(0xaf)), t1: T(A6B), layer: 'snare', text: '拍子全换成铁皮桶、工业鼓', sub: '乐器名：oil drum、industrial bass' },
  { t0: T(A6B), t1: T(A6B + 1), text: '然后跳回开头', sub: '游戏里就这样一直循环' },
  { t0: T(A6B + 1), t1: T(END), text: '原声专辑在这里淡出', sub: '游戏里不会停' },
];

// ---------------------------------------------------------------- 场景
// 白天前院（冒险模式 1-5 坚果保龄球就在这里）。植物种在红线左边（游戏里保龄球关只能种在红线左边）。
// 植物：用户要的坚果（贝斯）、爆炸坚果（底鼓），加高坚果、南瓜头，和第 1 章的向日葵、豌豆射手、寒冰射手；
// 钢琴原本也是坚果，用户 11-13 嫌两个坚果重了，换成樱桃炸弹
export const 场景 = {
  map: 'bowling',
  day: 'IMAGE_BACKGROUND1', night: 'IMAGE_BACKGROUND2',
  rowH: 100, cellW: 100, ground: true, shadowScale: 0,
  wake: 'bowl', alwaysDay: true,
  LAYER: {
    hat: { name: '踩镲', ch: 'CH 15', plant: 'SunFlower', scale: 0.92, color: '#ffe45c', dx: 0, dy: 0, pad: 'hat', ins: [32], voiceIns: [39],
      // A 段（A9）没有镲，这一行只有 bellvox（人声+铃）唱一声：行名跟着换（用户 11-13 听到“空灵的噢噢”找不到是哪行）
      rename: [[T(6), T(7), '人声铃'], [T(8), T(9), '人声铃'], [T(14), T(15), '人声铃'], [T(16), T(17), '人声铃'], [T(RP(0xa9)), T(RP(0xa9, 1)), '人声铃'], [T(RP(0xa9, 2)), T(RP(0xa9, 3)), '人声铃']] },
    kick: { name: '底鼓', ch: 'CH 13', plant: 'Wallnut', tint: [1, 0.25, 0.25], scale: 0.92, color: '#ff4f6d', dx: 0, dy: 0, pad: 'kick', ins: [25],
      rename: [[T(RP(0xae, 3)), T(A6B), '铁皮']] },
    snare: { name: '军鼓', ch: 'CH 14', plant: 'PeaShooterSingle', scale: 0.95, color: '#ff9cf1', dx: 0, dy: 0, pad: 'snare', ins: [29],
      rename: [[T(2), T(6), '拍手'], [T(10), T(14), '拍手'], [T(18), T(REPLAY_AT), '拍手'],
        [T(RP(0xa8)), T(RP(0xa9)), '拍手'], [T(RP(0xaa)), T(RP(0xab)), '拍手'], [T(RP(0xac)), T(RP(0xad, 2)), '拍手'], [T(RP(0xaf)), T(A6B), '工业鼓']] },
    bass: { name: '贝斯', ch: 'CH 11 12', plant: 'Wallnut', scale: 1.28, color: '#b98cff', dx: 0, dy: 0, ins: [6] },
    harp: { name: '竖琴', ch: 'CH 6–11', plant: 'SnowPea', scale: 0.95, color: '#7bdcff', dx: 0, dy: 0, ins: [7], sameIns: [2] },
    sine: { name: '正弦波', ch: 'CH 4 5', plant: 'Pumpkin', scale: 0.9, color: '#5cf2d6', dx: 0, dy: 0, ins: [27] },
    strings: { name: '中提琴', ch: 'CH 8–23', plant: 'Tallnut', scale: 0.62, color: '#ffb347', dx: 0, dy: 0, ins: [63], sameIns: [62, 5],
      // Boy Choir 是人声，不算中提琴的同角色：a90 那一窗只有它一声，行名换成男童合唱；a92 开头那一声和中提琴混在一窗，靠字幕讲
      rename: [[T(14), T(15), '男童合唱'], [T(RP(0xa9)), T(RP(0xa9, 1)), '男童合唱']] },
    piano: { name: '钢琴', ch: 'CH 0–7', plant: 'CherryBomb', scale: 1.0, color: '#8dff6b', dx: 0, dy: 0, ins: [1] },
  },
  hatClosedIns: 32,
  cameraPulse: 'kick',
  OUTRO_SLEEP: { kick: 0, snare: 0, hat: 0, bass: 0.2, harp: 0.4, sine: 0.6, strings: 1.0, piano: 1.6 },
};

export const 片尾 = ['Loonboon', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL, 1.2],
  hx: 960,
  h: [['坚果保龄球BGM', 112, '#b8f24a', 'g', 300], ['拆成', 110, '#ffe45c', '', 450], ['8层', 150, '#ffe45c', '', 610], ['从鼓开始一层层叠', 60, '#ff8f6b', '', 740], ['Loonboon', 64, '#fff3c4', 'latin', 840]],
  v: [['坚果保龄球BGM', 112, '#b8f24a', 'g', 170], ['拆成8层', 140, '#ffe45c', '', 330], ['从鼓开始一层层叠', 66, '#ff8f6b', '', 450], ['Loonboon', 64, '#fff3c4', 'latin', 540]],
};

// ---------------------------------------------------------------- 混音
// 音效：drop 爆炸坚果炸开放 cherrybomb.ogg（游戏里爆炸坚果用樱桃炸弹的爆炸声）。
// 滚坚果的 bowling.ogg 用户 11-13 嫌像背景里一直有坚果碰撞声，不要了：滚坚果只有画面没有声音。
export const 混音 = {
  pre: 'a71',                       // 预备拍取 A7 第 2 个窗口的最后 8 行（原曲 a71 → a72）
  SECTIONS: [
    { from: -1, to: 0, target: -1 },
    { from: 0, to: 2, target: 0 }, { from: 2, to: 3, target: -10 }, { from: 3, to: 4, target: -8.5 },
    { from: 4, to: 6, target: -7.5 }, { from: 6, to: 7, target: -6 }, { from: 7, to: 8, target: -5 },
    { from: 8, to: 10, target: -4 }, { from: 10, to: 14, target: -3 }, { from: 14, to: 16, target: -1.5 },
    { from: 16, to: 18, target: 0 },
    { from: 18, to: REPLAY_AT, target: null },
    { from: REPLAY_AT, to: SEQ.length, target: -1 },
  ],
  sfx: [
    { file: 'sounds/cherrybomb.ogg', t: T(DROP), db: -7 },
    { file: 'sounds/readysetplant.ogg', t: READY, db: -9 },
  ],
  DUCK_DB: -3.5, noDuck: [],
  target: -14, ceiling: -3.2,
  outroFade: [END - 3, 0, OUTRO, 64],
};
