// 屋顶重置 · Graze the Roof（屋顶关）重置版。第 17 期（屋顶/）保持原样给 校验 用，这一期按 11-10 以后的新规矩重做：
// 从鼓开始一层层叠（按原曲顺序）→ 全部归位 → 从上往下逐层退场 → “准备—放置—种植！” → 照原声专辑版从头放一遍。
// 植物用冒险模式屋顶章（5-1 起，Lawnapp.cpp GetAwardSeedForLevel：卷心菜投手 … 西瓜投手）解锁的 6 种能站在格子上的，
// 另外借 3 种升级卡（冰西瓜、双子向日葵、机枪射手，用户 11-12 定）；都不会睡觉，用种子卡牌种下（照泳池期，wake: 'plant'），昼夜反过来（flip）。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// mainmusic.mo3 里屋顶关是 order B8–D2（Music.cpp: 入口 0xB8），D2 结尾 BB9 跳回 B9。speed 2、tempo 80：
// 每行 3000 帧 = 62.5 ms，8 行一拍 = 120 BPM，64 行一个窗口 = 2 小节 = 4 秒。
// 游戏里主文件只开声道 0–17，鼓文件开 18–20（贝斯、底鼓、军鼓/搓碟），hihats 文件开 21（踩镲）：
// 这 4 个声道平时音量 0，屏幕上僵尸≥10 只才进来（Music.cpp UpdateMusicBurst 方案 1）。
const hex = (o) => o.toString(16);
const DRUM_CH = [18, 19, 20, 21];
// A 小调。旋律里的 D♯ 往上进 E（蓝调音，写升）；其余调外音按走向拼，逐个见 乐理报告.md
// 黑键 D#/E♭：旋律、伴奏里都是往上进 E 的蓝调音（中间偶尔绕回 F 再落，按走向会拼出 D♯、E♭ 混着），统一写 D♯；
// 贝斯里它是副歌 F 和弦（F、A、C、E♭）的 ♭7，写 E♭。理由见 设计与计划.md「乐理」
export const 调 = { key: 'A minor', 拼写: { 'D#': 'D♯', 层: { bass: { 'D#': 'E♭' } } } };
export const 曲目 = {
  title: 'Graze the Roof',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 2, rowFrames: 3000,
  windows: {
    // 带鼓（游戏里僵尸≥10 只时的样子）：叠层段、全部归位、重放第二圈。B9 从 D1 播起，前一个是 D2（经 BB9 跳过来），和原曲一圈的衔接一样
    ...Object.fromEntries(Array.from({ length: 0xd3 - 0xb9 }, (_, k) => 0xb9 + k).map((o) => ['o' + hex(o), { order: o, ...(o === 0xb9 ? { from: 0xd1 } : {}) }])),
    // 平时那一版（原声专辑第一圈）：鼓文件、hihats 文件的声道 18–21 音量 0，静音；B8 从头播
    ...Object.fromEntries(Array.from({ length: 0xd3 - 0xb8 }, (_, k) => 0xb8 + k).map((o) => ['r' + hex(o), { order: o, from: Math.max(0xb8, o - 2), muteChannels: DRUM_CH }])),
  },
  // 层按“声道 × 乐器”分（乐器从 1 数）。同一组声道在曲子里换乐器（声道 0–2：拨弦 → 钢琴 → 竖琴 → 钢琴；声道 8–13 换得更多），
  // 所以按乐器归行，行名跟着当时在响的乐器换（场景.LAYER[层].rename）。parts = 一行由几组声道 × 乐器拼成（引擎 11-12 加的）。
  layers: [
    { name: 'hat', channels: [21] },                                          // 24 开镲、32 闭镲
    { name: 'kick', channels: [19], onlyInstruments: [25] },
    { name: 'snare', channels: [20], onlyInstruments: [29] },
    { name: 'scratch', channels: [19, 20], onlyInstruments: [79] },           // scratch standard 2
    { name: 'bass', channels: [18] },                                         // 76 cerebass（A 段）、40 resobass（副歌起）
    { name: 'gtr', channels: [4, 5, 6, 7], onlyInstruments: [78] },          // mute guitar
    { name: 'sine', channels: [8, 9], onlyInstruments: [27] },               // sinewaveg3
    // 点缀：管钟 26、人声 54，还有声道 8–15 的伴奏弦（21 Pizzicato、7 竖琴、5 弦乐、声道 12–13 的一下 2 拨弦）
    { name: 'color', parts: [
      { channels: [16, 17] },
      { channels: [4, 5, 8, 9, 10, 11, 14, 15], onlyInstruments: [54] },
      { channels: [8, 9, 10, 11], onlyInstruments: [21, 7, 5] },
      { channels: [12, 13, 14, 15], onlyInstruments: [2, 21, 5, 7] },
    ] },
    // 旋律：声道 0–3 全部（2 拨弦 / 1 钢琴 / 7 竖琴），加上副歌里和钢琴齐奏的声道 10–11 拨弦
    { name: 'mel', parts: [{ channels: [0, 1, 2, 3] }, { channels: [10, 11], onlyInstruments: [2] }] },
  ],
  echoVolBelow: 16,   // 手写回声：音量低于 16 的音（吉他回声 4–8、正弦波回声、旋律回声）
};

// ---------------------------------------------------------------- 时间线
// 照第 17 期：钩子和叠层段都在副歌 C3、C2 之间来回（原片 P/Q 循环 7 次），每层都在满编的副歌里醒来
// （11-12 第一版照原曲从 CF 一路往下走，叠层段落在稀疏的 A 段，用户：“断断续续的”“和原片差得多”）
// → C3、C4 全部归位 → C5、C6 从上往下逐层退场 → “准备—放置—种植！” → 照原声专辑版重放：
// 专辑（music\Laura Shigihara - Graze the Roof (In-Game)_L.ogg，3:48.8）= B8 起平时那一版一圈（B8 … D2，没有 18–21）
// → 第二圈 B9 … D2 四轨全加上 → 第三圈 B9 BA BB BC 淡出（比对见 设计与计划.md）
const O = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => 'o' + hex(a + k));
const R = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => 'r' + hex(a + k));
const LOOP = Array.from({ length: 14 }, (_, k) => (k % 2 ? 'oc2' : 'oc3'));   // C3 C2 C3 C2 …（窗口 0–13）
export const SEQ = [...LOOP, ...O(0xc3, 0xc6), ...R(0xb8, 0xd2), ...O(0xb9, 0xd2), ...O(0xb9, 0xbc)];
export const MUTE = [];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 14, OUTRO = SEQ.length - 1;
export const REPLAY_AT = 18;
const P1 = (o) => REPLAY_AT + (o - 0xb8);          // 专辑第一圈（平时版）order o 的窗口号
const P2 = (o) => REPLAY_AT + 27 + (o - 0xb9);     // 第二圈（带鼓）
const P3 = (o) => REPLAY_AT + 53 + (o - 0xb9);     // 第三圈（淡出）
const END = SEQ.length;

// 行序 = 醒来顺序（从下往上一行挨一行亮）：踩镲 → 底鼓 → 军鼓 → 搓碟 → 贝斯 → 吉他 → 正弦波 → 管钟人声 → 旋律
export const LAYER_ORDER = ['hat', 'kick', 'snare', 'scratch', 'bass', 'gtr', 'sine', 'color', 'mel'];
export const ENTRY = {
  // 偶数窗口 = C3，奇数 = C2
  hat: [2, 0], kick: [3, 0], snare: [4, 0],
  scratch: [5, 56],        // 搓碟只在 C2 第 56、60 行
  bass: [6, 0],            // 窗口 7：一大波横幅，不加层
  gtr: [8, 0], sine: [9, 0], color: [10, 0],
  mel: [11, 56],           // C2 第 56 行：D♯–E 弱起，接回 C3
};
export const EXIT = {
  mel: [16, 16], color: [16, 32], sine: [16, 48], gtr: [17, 0], bass: [17, 8], scratch: [17, 16], snare: [17, 32], kick: [17, 48], hat: [18, 0],
};
// 重放：每层在重放里第一次有音时种子卡牌落下种上，之后不再收。第二圈之前 18–21 静音，所以鼓、贝斯、搓碟在第二圈 B9 才种
export const REPLAY = {
  at: REPLAY_AT,
  spans: {
    mel: [[P1(0xb8), 56, END, 0]], gtr: [[P1(0xb8), 0, END, 0]], sine: [[P1(0xb9), 0, END, 0]], color: [[P1(0xbf), 0, END, 0]],
    hat: [[P2(0xb9), 0, END, 0]], kick: [[P2(0xb9), 0, END, 0]], snare: [[P2(0xb9), 0, END, 0]], bass: [[P2(0xb9), 4, END, 0]],
    scratch: [[P2(0xba), 56, END, 0]],
  },
};
export const READY = T(REPLAY_AT) - 1.1;
export const layerOn = makeLayerOn(T, DROP, ENTRY, MUTE, { EXIT, REPLAY });

// 字幕：出处见 设计与计划.md「字幕依据」。没新东西讲的地方让上一条挂着，不留空档
const DRUM_ROWS = ['hat', 'kick', 'snare', 'scratch', 'bass'];
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Graze the Roof', sub: '植物大战僵尸 · 屋顶关卡BGM', hook: '僵尸一多，它才燃起来' },
  { t0: T(2), t1: T(3), layer: 'hat', text: '踩镲：每拍4下', sub: '拍头那下是闭镲' },
  { t0: T(3), t1: T(4), layer: 'kick', text: '底鼓：只有第1下踩在拍上' },
  { t0: T(4), t1: T(5, 48), layer: 'snare', text: '军鼓：守住第2、4拍', sub: '每4小节，末尾加一次花' },
  { t0: T(5, 48), t1: T(6, 16), layer: 'scratch', text: '搓碟：每4小节搓两下' },
  { t0: T(6, 16), t1: T(7), layer: 'bass', text: '贝斯：在高低八度之间来回跳' },
  { t0: T(7), t1: T(8), kind: 'burst', text: '游戏里，这4个声道平时是静音的', sub: '屏幕上僵尸≥10只，它们才会响起', rows: DRUM_ROWS },
  { t0: T(8), t1: T(9), layer: 'gtr', text: '吉他的回声是手写的', sub: '晚半拍再弹一遍，音量只有1/12', echoArrows: 2 },
  { t0: T(9), t1: T(10), layer: 'sine', text: '正弦波：15个音里9个是A' },
  { t0: T(10), t1: T(11, 56), layer: 'color', text: '人声和管钟：每小节只出一个音', sub: '管钟一拍后跟一声回声，音量只有1/6' },
  { t0: T(11, 56), t1: T(13), layer: 'mel', text: 'D♯：A小调里的“蓝调音”', sub: '钢琴和拨弦，齐奏同一条旋律', blueNote: 'D♯' },
  { t0: T(13), t1: T(14), layer: 'mel', text: '钢琴：半拍后有一声回声', sub: '音量只有1/6', echoArrows: 2 },
  { t0: T(14), t1: T(16), kind: 'full', text: '20个声道，全部归位' },
  { t0: T(16), t1: T(18), text: '从上往下，一层层退场', sub: '旋律先走，踩镲最后' },
  // 重放：照原声专辑的顺序。第一圈 = 游戏平时那一版（18–21 静音），第二圈四轨全加上，第三圈淡出
  { t0: T(P1(0xb8)), t1: T(P1(0xb9)), text: '照原声专辑，从头放一遍', sub: '第一圈是游戏平时的样子：没有鼓和贝斯' },
  { t0: T(P1(0xb9)), t1: T(P1(0xbb)), layer: 'mel', text: '拨弦：A段一开口就是副歌那句', sub: 'A、D♯、E，后面钢琴会再弹一遍', blueNote: 'D♯' },
  { t0: T(P1(0xbb)), t1: T(P1(0xbd)), layer: 'gtr', text: '吉他：一下实音，半拍后一下回声', sub: '实音音量48，回声只有4', echoArrows: 2 },
  { t0: T(P1(0xbd)), t1: T(P1(0xbf)), layer: 'sine', text: '旋律歇了，只剩吉他和正弦波', sub: '正弦波几乎只敲A' },
  { t0: T(P1(0xbf)), t1: T(P1(0xc0)), layer: 'color', text: '管钟敲一下A', sub: '一拍后跟一声很轻的回声' },
  { t0: T(P1(0xc0)), t1: T(P1(0xc1)), layer: 'mel', text: '弱起：D♯、E', sub: '副歌从下一小节开始', blueNote: 'D♯' },
  { t0: T(P1(0xc1)), t1: T(P1(0xc2)), layer: 'mel', text: '副歌：钢琴接过旋律', sub: '拨弦还在，两件乐器齐奏' },
  { t0: T(P1(0xc2)), t1: T(P1(0xc4)), text: '这就是片头那一段', sub: '片头那时，鼓和贝斯都在' },
  { t0: T(P1(0xc4)), t1: T(P1(0xc5)), layer: 'color', text: '人声：每小节只唱一个音', sub: '管钟两小节只敲一下' },
  { t0: T(P1(0xc5)), t1: T(P1(0xc6)), layer: 'gtr', text: '间奏：只剩吉他', sub: '钢琴最后弹A、B，接进下一段', 乐理: 'A、B 是旋律行（钢琴）在这一窗口第 56、60 行弹的' },
  { t0: T(P1(0xc6)), t1: T(P1(0xc7)), layer: 'mel', text: '钢琴：一句新的旋律', sub: 'C、B、A、B、C，每个音半拍后有回声', echoArrows: 2 },
  { t0: T(P1(0xc7)), t1: T(P1(0xca)), layer: 'color', text: '这一行每2小节换一件乐器', sub: '拨弦、竖琴、弦乐、竖琴' },
  { t0: T(P1(0xca)), t1: T(P1(0xcb)), layer: 'mel', text: '竖琴接过旋律：从高音F往下走', sub: '一个音一个音，走到E' },
  { t0: T(P1(0xcb)), t1: T(P1(0xcd)), layer: 'sine', text: '正弦波回来：一拍4个音', sub: 'A、E来回，整整2小节一个样' },
  { t0: T(P1(0xcd)), t1: T(P1(0xce)), layer: 'color', text: '弦乐：每小节A、E、C、B', sub: '半拍后跟一声很轻的回声', echoArrows: 2 },
  { t0: T(P1(0xce)), t1: T(P1(0xcf)), layer: 'mel', text: '竖琴和弦乐都爬上D♯', sub: '最后落在高音E上', blueNote: 'D♯' },
  { t0: T(P1(0xcf)), t1: T(P1(0xd2)), layer: 'mel', text: '钢琴：一拍4个音，全曲最密', sub: '每个音半拍后都有一声回声', echoArrows: 2 },
  { t0: T(P1(0xd2)), t1: T(P2(0xb9)), layer: 'mel', text: '最后一小节：两下高音E', sub: '再用D♯、E接回A段开头', blueNote: 'D♯' },
  { t0: T(P2(0xb9)), t1: T(P2(0xba)), kind: 'burst', text: '第二圈：鼓和贝斯全加上', sub: '游戏里，屏幕上僵尸≥10只就是这样', rows: DRUM_ROWS },
  { t0: T(P2(0xba)), t1: T(P2(0xbb)), layer: 'hat', text: '游戏里，踩镲是慢慢淡入的', sub: '鼓和贝斯等到下一个小节线，一下子进来' },
  { t0: T(P2(0xbb)), t1: T(P2(0xbc)), layer: 'bass', text: '贝斯：高音一下，低八度两下', sub: '到副歌，会换一种贝斯音色' },
  { t0: T(P2(0xbc)), t1: T(P2(0xbe)), layer: 'snare', text: '军鼓：第2、4拍', sub: '每4小节，末尾加一次花' },
  { t0: T(P2(0xbe)), t1: T(P2(0xbf)), layer: 'scratch', text: '搓碟：每4小节搓两下', sub: '给乐句收个尾' },
  { t0: T(P2(0xbf)), t1: T(P2(0xc0)), layer: 'kick', text: '底鼓：每小节4下', sub: '只有第1下踩在拍上' },
  { t0: T(P2(0xc0)), t1: T(P2(0xc1)), layer: 'hat', text: '踩镲：拍头那下是闭镲', sub: '其余都是开镲' },
  { t0: T(P2(0xc1)), t1: T(P2(0xc2)), layer: 'bass', text: '副歌：贝斯换了音色', sub: '在高低八度之间来回跳' },
  { t0: T(P2(0xc2)), t1: T(P2(0xc4)), text: '又到片头那一段', sub: '开头听到的，就是这里' },
  { t0: T(P2(0xc4)), t1: T(P2(0xc5)), text: '副歌：20个声道一起响', sub: '和前面全部归位时一样' },
  { t0: T(P2(0xc5)), t1: T(P2(0xc6)), layer: 'bass', text: '间奏：底鼓和军鼓都停了', sub: '贝斯和踩镲还在' },
  { t0: T(P2(0xc6)), t1: T(P2(0xca)), layer: 'scratch', text: '搓碟：这一段一次搓6下', sub: '前面每次只搓2下' },
  { t0: T(P2(0xca)), t1: T(P2(0xcb)), layer: 'hat', text: '间奏：鼓只剩踩镲', sub: '一拍4下，一下都不落' },
  { t0: T(P2(0xcb)), t1: T(P2(0xcf)), layer: 'kick', text: '踩镲、底鼓都换了节奏', sub: '一小节踩镲10下、底鼓5下' },
  { t0: T(P2(0xcf)), t1: T(P2(0xd1)), layer: 'mel', text: '钢琴：一拍4个音，全曲最密', sub: '这一圈，鼓和贝斯都在' },
  { t0: T(P2(0xd1)), t1: T(P3(0xb9)), text: '放完这一段，跳回A段开头', sub: '游戏里就这样一圈接一圈' },
  { t0: T(P3(0xb9)), t1: T(END), text: '原声专辑在第三圈淡出', sub: '游戏里不会停' },
];

// ---------------------------------------------------------------- 场景
// 屋顶即音序器：一行瓦片 = 一层。白天 background5，夜里 background6boss。屋顶上种东西要花盆（照游戏几何放，potGame）。
export const 场景 = {
  map: 'roof',
  day: 'IMAGE_BACKGROUND5', night: 'IMAGE_BACKGROUND6BOSS',
  pot: true, potGame: true, shadowScale: 0,
  wake: 'plant', flip: true,
  LAYER: {
    hat: { name: '踩镲', ch: 'CH 21', plant: 'Marigold', scale: 0.9, color: '#ffe45c', dx: 0, dy: 0, pad: 'hat' },
    kick: { name: '底鼓', ch: 'CH 19', plant: 'Melonpult', scale: 0.8, color: '#ff4f6d', dx: 0, dy: 0, pad: 'kick' },
    snare: { name: '军鼓', ch: 'CH 20', plant: 'Cornpult', scale: 0.85, color: '#ff9cf1', dx: 0, dy: 0, pad: 'snare' },
    scratch: { name: '搓碟', ch: 'CH 19–20', plant: 'GatlingPea', scale: 0.85, color: '#ffb347', dx: 0, dy: 0, pad: 'scratch' },
    bass: { name: '贝斯', ch: 'CH 18', plant: 'WinterMelon', scale: 0.8, color: '#b98cff', dx: 0, dy: 0, ins: [76], sameIns: [40] },
    gtr: { name: '吉他', ch: 'CH 4–7', plant: 'Cabbagepult', scale: 0.85, color: '#6fb7ff', dx: 0, dy: 0, ins: [78] },
    sine: { name: '正弦波', ch: 'CH 8–9', plant: 'Garlic', scale: 0.9, color: '#5cf2d6', dx: 0, dy: 0, ins: [27] },
    // 管钟 + 人声（同一角色，sameIns）；C6–C9 每 2 小节换一件伴奏弦（拨弦、竖琴、弦乐、竖琴），CC–CE 弦乐，D2 拨弦——响的是什么就叫什么
    color: { name: '管钟人声', ch: 'CH 8–17', plant: 'Umbrellaleaf', scale: 0.85, color: '#c8f4ff', dx: 0, dy: 0, ins: [26], sameIns: [54],
      rename: [P1, P2].flatMap((P) => [
        [T(P(0xc6)), T(P(0xc7)), '拨弦'], [T(P(0xc7)), T(P(0xc8)), '竖琴'], [T(P(0xc8)), T(P(0xc9)), '弦乐'], [T(P(0xc9)), T(P(0xca)), '竖琴'],
        [T(P(0xcc)), T(P(0xcf)), '弦乐'], [T(P(0xd2)), T(P(0xd2) + 1), '拨弦'],
      ]) },
    // 旋律：A 段是拨弦弹（B8–BC），C0 起钢琴（拨弦齐奏），CA–CE 竖琴，CF 起钢琴
    mel: { name: '钢琴', ch: 'CH 0–3 10–11', plant: 'TwinSunFlower', scale: 0.85, color: '#8dff6b', dx: 0, dy: 0, ins: [1], sameIns: [],
      rename: [
        [T(P1(0xb8)), T(P1(0xc0), 56), '拨弦'], [T(P1(0xca)), T(P1(0xcf)), '竖琴'],
        [T(P2(0xb9)), T(P2(0xc0), 56), '拨弦'], [T(P2(0xca)), T(P2(0xcf)), '竖琴'],
        [T(P3(0xb9)), Infinity, '拨弦'],
      ] },
  },
  hatClosedIns: 32,
  cameraShake: 'scratch',
  cameraPulse: 'kick',
  OUTRO_SLEEP: { kick: 0, snare: 0, scratch: 0, hat: 0, bass: 0.2, color: 0.6, sine: 1.0, gtr: 1.6, mel: 2.2 },
};

export const 片尾 = ['Graze the Roof', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL, 2.52],
  hx: 1010,
  h: [['屋顶关BGM', 112, '#b8f24a', 'g', 300], ['重置版', 80, '#ffffff', '', 420], ['拆成', 110, '#ffe45c', '', 550], ['22个声道', 140, '#ffe45c', '', 690], ['僵尸一多，它才燃起来', 54, '#ff8f6b', '', 810], ['Graze the Roof', 56, '#fff3c4', 'latin', 890]],
  v: [['屋顶关BGM', 112, '#b8f24a', 'g', 170], ['重置版', 80, '#ffffff', '', 270], ['拆成22个声道', 130, '#ffe45c', '', 410], ['僵尸一多，它才燃起来', 66, '#ff8f6b', '', 530], ['Graze the Roof', 58, '#fff3c4', 'latin', 615]],
};

// ---------------------------------------------------------------- 混音
export const 混音 = {
  pre: 'oc2',                       // 预备拍取 C2 最后 8 行（搓碟 + D♯–E 弱起），和第 17 期一样
  SECTIONS: [
    { from: -1, to: 0, target: -4 },   // 预备拍第一下打在第 0 个采样上，限幅器的前视够不着，单独压低
    { from: 0, to: 2, target: 0 }, { from: 2, to: 3, target: -10 }, { from: 3, to: 4, target: -8 },
    { from: 4, to: 5, target: -6.5 }, { from: 5, to: 6, target: -6 }, { from: 6, to: 8, target: -4.5 },
    { from: 8, to: 9, target: -3.5 }, { from: 9, to: 10, target: -3 }, { from: 10, to: 11, target: -2.5 },
    { from: 11, to: 14, target: -1 }, { from: 14, to: 16, target: 0 },
    { from: 16, to: REPLAY_AT, target: null },    // 退场沿用全开的增益
    // 重放第一圈（平时版，没有鼓和贝斯）原样比钩子轻 3.6 LU，27 个窗口全这么轻会把整片响度拉低、母带只能把钩子压 16 dB；
    // 给到 -3：仍比带鼓的第二圈轻一截，两版的差别听得出
    { from: REPLAY_AT, to: P2(0xb9), target: -3 },
    { from: P2(0xb9), to: SEQ.length, target: -0.5 },
  ],
  sfx: [{ file: 'sounds/readysetplant.ogg', t: READY, db: -9 }],
  DUCK_DB: -3.5, noDuck: ['scratch'],
  target: -14, ceiling: -3.2,   // -2.8 时 AAC 编码后真峰值 -1.9，留 0.4 dB 余量
  outroFade: [OUTRO - 1, 32, OUTRO, 64],
};
