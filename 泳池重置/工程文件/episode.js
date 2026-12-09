// 泳池重置 · Watery Graves（后院泳池关）重置版。第 29 期（泳池/）已发布、保持原样；这一期按 11-10 以后的新规矩重做：
// 从鼓开始一层层叠（原曲 61 → 6F）→ 全部归位 → 从上往下逐层退场 → “准备—放置—种植！” → 照原声专辑版从头放一遍。
// 这一关的特色：海豚骑士僵尸（用户 11-12）。它只在叠层段出现一次（重放完整版留给纯享）：一大波横幅之后，
// 从右边水道骑进来，第一次音波（播放头，当激光用）扫过来时跳过去，下一小节的音波从左边再扫过来，把它打倒。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// mainmusic.mo3 里泳池曲是 order 5E–74（Music.cpp：入口 0x5E），74 结尾 B5E 跳回 5E；70 只有半个 pattern（32 行）。
// speed 2、tempo 71：每行 3380 帧 = 70.4 ms，8 行一拍 ≈ 106.5 BPM，64 行一个窗口 = 2 小节 = 4.51 秒。
// 游戏里主文件只开声道 0–17；鼓文件开 25–28（底鼓、军鼓、手鼓、激光镲），屏幕上僵尸≥10 只才进来；
// hihats 文件开 18–24 和 29，但 hihats 文件在 18–24 上没有声音 → 风琴 18–21、高八度拨弦 22–23、贝斯 24 游戏里从来不响。
// 原声专辑（music\Laura Shigihara - Watery Graves (In-Game)_L.ogg，3:41.1）= 5E 起平时那一版一圈（18–29 都没有）
// → 第二圈 30 个声道全开（18–24 也在）→ 第三圈 5E–61 淡出（比对见 设计与计划.md）
const hex = (o) => o.toString(16);
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => a + k);
const SILENT_CH = range(18, 29);          // 平时那一版只有主文件 0–17：18–24 永远不响，25–29 等僵尸≥10 只（11-17 补上踩镲 29：hihats 文件开播音量也是 0）
export const 调 = { key: 'G minor' };
export const 曲目 = {
  title: 'Watery Graves',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 2, rowFrames: 3380,
  windows: {
    // o = 30 个声道全开（叠层段）；f = 同样全开（专辑第二、三圈）；n = 平时那一版（专辑第一圈）
    ...Object.fromEntries(range(0x5e, 0x74).map((o) => ['o' + hex(o), { order: o, ...(o < 0x60 ? { from: 0x5e } : {}) }])),
    ...Object.fromEntries(range(0x5e, 0x74).map((o) => ['f' + hex(o), { order: o, ...(o === 0x5e ? { from: 0x73 } : o === 0x5f ? { from: 0x74 } : {}) }])),
    ...Object.fromEntries(range(0x5e, 0x74).map((o) => ['n' + hex(o), { order: o, from: Math.max(0x5e, o - 2), muteChannels: SILENT_CH }])),
  },
  // 层按“声道 × 乐器”分（乐器从 1 数）。parts = 一行由几组声道 × 乐器拼成
  layers: [
    // 打击乐：踩镲 29（hihats 文件，平时音量 0）+ 手鼓、铃鼓、管钟、激光镲、反向镲、小军鼓（16 17 25 26，加上 13 的一下反向镲）
    { name: 'hat', channels: [13, 16, 17, 25, 26, 29], onlyInstruments: [32, 24, 33, 13, 34, 35, 36, 37, 38, 26, 11, 12, 31, 41, 42, 43, 44] },
    { name: 'kick', channels: [27] },                                   // 25 底鼓 + 一串通鼓
    { name: 'snare', channels: [28] },                                  // 29 军鼓 + 通鼓
    { name: 'bass', channels: [24] },                                   // 6 Attacker Bass
    { name: 'pizz', channels: [8, 9], onlyInstruments: [21] },          // 拨弦（低音区的伴奏）
    { name: 'harp', channels: [3, 4, 5, 6, 7], onlyInstruments: [7, 27] },   // 竖琴 + 正弦波（分解和弦）
    // 弦乐：所有声道里的 5 号弦乐长音，加上 10–11 的双簧管
    { name: 'strings', parts: [
      { channels: [0, 1, 2, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 22, 23], onlyInstruments: [5] },
      { channels: [10, 11], onlyInstruments: [3] },
    ] },
    { name: 'organ', channels: [15, 18, 19, 20, 21, 26], onlyInstruments: [28] },
    // 主旋律：声道 0–2 的钢琴（6C 起有一段改用拨弦弹）+ 22–23 高八度拨弦（6C 起和 0–1 同音高八度）
    { name: 'piano', parts: [{ channels: [0, 1, 2], onlyInstruments: [1, 21] }, { channels: [22, 23], onlyInstruments: [21] }] },
  ],
  echoVolBelow: 16,
};

// ---------------------------------------------------------------- 时间线
// 照原片第 29 期：钩子 71、72（全曲最满），drop 切回 61，按原曲顺序一路到 6F（原曲没有短循环）→ 6D、6E 全部归位 → 6F、70 退场
// → “准备—放置—种植！” → 照原声专辑重放：平时版一圈（5E…74）→ 全开一圈 → 5E–61 淡出
const O = (a, b) => range(a, b).map((o) => 'o' + hex(o));
const F = (a, b) => range(a, b).map((o) => 'f' + hex(o));
const N = (a, b) => range(a, b).map((o) => 'n' + hex(o));
export const SEQ = ['o71', 'o72', ...O(0x61, 0x70), ...N(0x5e, 0x74), ...F(0x5e, 0x74), ...F(0x5e, 0x61)];
export const MUTE = [];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ, rowsOf: { o70: 32, n70: 32, f70: 32 } });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 14, OUTRO = SEQ.length - 1;
export const REPLAY_AT = 18;
const P1 = (o) => REPLAY_AT + (o - 0x5e);          // 专辑第一圈（平时版）order o 的窗口号
const P2 = (o) => REPLAY_AT + 23 + (o - 0x5e);     // 第二圈（全开）
const P3 = (o) => REPLAY_AT + 46 + (o - 0x5e);     // 第三圈（淡出）
const END = SEQ.length;
const W_ = (o) => 2 + (o - 0x61);                  // 叠层段 order o 的窗口号（61 = 窗口 2）

// 行序 = 醒来顺序（从下往上）。用户 11-12：照第 29 期的顺序（“原顺序乐器出来的时间恰到好处”），钢琴 65 就进来。
// 29 期是 8 行（拨弦和弦乐并成一行，67 进来）；这里拆成两行：67 那行里只有拨弦，弦乐长音 68 才有，和风琴同时醒。
// 下 3 行草地、中 4 行水道（贝斯、钢琴、竖琴、拨弦）、上 2 行草地
export const LAYER_ORDER = ['hat', 'kick', 'snare', 'bass', 'piano', 'harp', 'pizz', 'strings', 'organ'];
export const ENTRY = {
  hat: [W_(0x61), 0], kick: [W_(0x62), 0], snare: [W_(0x63), 0],
  bass: [W_(0x64), 0],            // 61–63 每窗口只有 2 个音，64 起才忙
  piano: [W_(0x65), 0],           // 65：一口气爬上 9 个音再滑下来
  harp: [W_(0x66), 0],
  pizz: [W_(0x67), 0],
  strings: [W_(0x68), 0], organ: [W_(0x68), 0],   // 弦乐长音、风琴都是 68 第一次出现
  // 69：海豚骑士僵尸；6A：底鼓军鼓平时静音（横幅）；6B：贝斯连爬 7 个；6C：这 7 个声道游戏里从来不响（框出来）
};
export const EXIT = {
  organ: [16, 0], strings: [16, 16], pizz: [16, 32], harp: [16, 48], piano: [17, 0], bass: [17, 8], snare: [17, 16], kick: [17, 24], hat: [18, 0],
};
// 重放：每层在重放里第一次有音时种子卡牌落下种上，之后不再收（第一圈 18–29 静音，鼓、贝斯、风琴在第二圈才种）
export const REPLAY = {
  at: REPLAY_AT,
  spans: {
    hat: [[P1(0x60), 0, END, 0]],     // 第一圈踩镲不响（hihats 文件平时音量 0），打击乐第一下是 60 声道 17 的管钟
    piano: [[P1(0x5e), 0, END, 0]], harp: [[P1(0x5e), 0, END, 0]],
    pizz: [[P1(0x5f), 0, END, 0]], strings: [[P1(0x5f), 0, END, 0]],
    kick: [[P2(0x5e), 0, END, 0]], snare: [[P2(0x5e), 0, END, 0]], bass: [[P2(0x5e), 0, END, 0]],
    organ: [[P1(0x73), 0, END, 0]],   // 第一圈 73、74 声道 15 有风琴（主文件，平时能响）
  },
};
export const READY = T(REPLAY_AT) - 1.1;
export const layerOn = makeLayerOn(T, DROP, ENTRY, MUTE, { EXIT, REPLAY });

// ---------------------------------------------------------------- 海豚骑士僵尸（叠层段窗口 69，画法在 dolphin.js）
// 时刻都按音波（播放头）算：播放头每小节从左扫到右，x = STEP_X0 + 相位 × 16 格
// 画面和混音（音效时刻）都用这一套算出来的时刻
export const 海豚 = (() => {
  const win = W_(0x69);
  const X0 = 232, XW = 16 * 104;                       // 播放头：STEP_X0 = 24 + 2 × 104，16 格宽 104
  const Tb = T(win, 0), BARs = BAR;                    // 第一次音波：这一窗口第一小节；第二次：第二小节
  const sweep = (tb, t) => X0 + XW * (t - tb) / BARs;
  const enter = Tb + 0.05, x0 = 1990, v = 430;         // 从右边画面外骑进来（dolphin_appears），向左 430 px/s
  // 和第一次音波相遇：x0 - v(t - enter) = sweep(Tb, t)
  const meet = (x0 + v * enter + XW * Tb / BARs - X0) / (v + XW / BARs);
  const J = 2.0, apex = 0.27;                          // 跳跃动画 23 帧放 2 秒：第 2–11 帧在空中（最高点第 6 帧压在音波上），第 11 帧落回水里、海豚没了
  const jump = meet - apex * J, land = jump + J;
  const xJump = x0 - v * (jump - enter), hop = 150;    // 跳跃过程中再往前蹿 150 px
  const walk = 26;                                     // 落水后（没有海豚了）在水里往左走
  const xAt = (t) => t < jump ? x0 - v * (t - enter) : t < land ? xJump - (v * 0.35 + hop / J) * (t - jump) : xJump - (v * 0.35 * J + hop) - walk * (t - land);
  // 第二次音波从左边扫过来，扫到它（身体中心在锚点左 0 px 处）
  const Tb2 = Tb + BARs; let hit = Tb2;
  while (sweep(Tb2, hit) < xAt(hit) + 10) hit += 1 / 240;
  return { row: 'harp', win, enter, meet, jump, land, hit, xAt, sweep, Tb, Tb2, J, apex, die: 2.2 };
})();
export const 叠加 = 'dolphin.js';

// 字幕：出处见 设计与计划.md「字幕依据」。没新东西讲的地方让上一条挂着，不留空档
const DRUM_ROWS = ['kick', 'snare'];
const DL = 海豚;
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Watery Graves', sub: '植物大战僵尸 · 泳池关卡BGM', hook: '有7个声道，游戏里从没响过' },
  { t0: T(2), t1: T(3), layer: 'hat', text: '踩镲：拍头那下都是闭镲' },
  { t0: T(3), t1: T(4), layer: 'kick', text: '底鼓：只有第1下踩在拍上', sub: '其余全躲开了拍子' },
  { t0: T(4), t1: T(5), layer: 'snare', text: '军鼓：只打第2、4拍', sub: '每8小节，末尾一串通鼓，从高到低' },
  { t0: T(5), t1: T(6), layer: 'bass', text: '贝斯：从这里才忙起来', sub: '乐器名叫“Attacker Bass”' },
  { t0: T(6), t1: T(7), layer: 'piano', text: '钢琴：一口气爬上9个音', sub: '再一路滑下来' },
  { t0: T(7), t1: T(8), layer: 'harp', text: '竖琴的回声是手写的', sub: '同一个音隔一格再弹两遍，一遍比一遍轻', echoArrows: 1 },
  { t0: T(8), t1: T(9), layer: 'pizz', text: '拨弦：每拨一下，隔一格再拨一下', sub: '后面那下是轻的回声', echoArrows: 1 },
  // 68 的弦乐长音音量都低于 16（画成虚线小圈），所以这一窗讲风琴，第二句顺带说弦乐
  { t0: T(9), t1: DL.enter, layer: 'organ', text: '风琴：一次按好几个音', subs: [[T(9), '一个声道只能放一个音，和弦得拆到几个声道里'], [T(9) + BAR, '弦乐也进来了：很轻的长音，每半小节换一个']] },
  { t0: DL.enter, t1: T(11), text: '海豚骑士僵尸：3-8关登场', subs: [[DL.enter, '第一大波过后的那一波，必定来一只'], [DL.jump - 0.3, '碰到第一个挡路的，它会跳过去'], [DL.hit - 0.2, '音波第二次扫过来，躲不开了']] },
  { t0: T(11), t1: T(12), kind: 'burst', text: '游戏里，底鼓和军鼓平时是静音的', sub: '踩镲也是；屏幕上僵尸≥10只，它们才会响起', rows: DRUM_ROWS },
  { t0: T(12), t1: T(13), layer: 'bass', text: '贝斯：最后一小节一路往上爬', sub: '一格一个音，连爬7个' },
  { t0: T(13), t1: T(14), kind: 'burst', banner: false, frame: '#fff27b', text: '这7个声道，游戏里从来不响', sub: '贝斯24　风琴18–21　高音拨弦22、23', subSize: 64, rows: ['bass', 'organ', 'piano'] },
  { t0: T(14), t1: T(16), kind: 'full', text: '30个声道，全部归位',
    subs: [[T(14), '旋律换成拨弦，高八度再叠一层'], [T(15), '军鼓换成通鼓；打击乐里还有手鼓、铃鼓、管钟']] },
  { t0: T(16), t1: T(18), text: '从上往下，一层层退场', sub: '风琴先走，踩镲最后' },
  // 重放第一圈：游戏平时那一版（只有主文件 0–17；18–29 静音：踩镲、底鼓、军鼓都没有）
  { t0: T(P1(0x5e)), t1: T(P1(0x5f)), text: '照原声专辑，从头放一遍', sub: '第一圈是游戏平时的样子：没有踩镲，也没有底鼓军鼓' },
  { t0: T(P1(0x5f)), t1: T(P1(0x60)), layer: 'piano', text: '钢琴：G、F♯、D、F、E', sub: '弦乐在下面轻轻垫一个G小调和弦' },
  { t0: T(P1(0x60)), t1: T(P1(0x61)), layer: 'strings', text: '双簧管：全曲只在这几小节出现', sub: 'E♭、F、D、B♭、G，每个音跟一声回声' },
  // n60–n64 打击乐行只有声道 17 乐器 26 Tubular Bells：每窗口第 0 行一下 G6
  { t0: T(P1(0x61)), t1: T(P1(0x62)), layer: 'hat', text: '管钟：每2小节敲一下', sub: '都是同一个G；踩镲这一圈不响', 乐理: '管钟在打击乐行（声道 17 乐器 26，每窗口第 0 行 G6），乐理检查不收鼓类行的音高' },
  { t0: T(P1(0x62)), t1: T(P1(0x64)), layer: 'piano', text: '钢琴和弦乐：同一句', sub: 'G、A、B♭、C，两件乐器差两个八度' },
  { t0: T(P1(0x64)), t1: T(P1(0x65)), text: '第一圈听不到贝斯', sub: '游戏里，贝斯那一轨从来不响' },
  { t0: T(P1(0x65)), t1: T(P1(0x68)), layer: 'piano', text: '钢琴：一口气爬上9个音', sub: '再一路滑下来' },
  { t0: T(P1(0x68)), t1: T(P1(0x6b)), layer: 'hat', text: '打击乐：铃鼓、小军鼓加进来', sub: '它们在主文件里，平时也能听到' },
  { t0: T(P1(0x6b)), t1: T(P1(0x6c)), layer: 'piano', text: '钢琴：G、A、B♭、C、D、E♭', sub: '一级一级往上爬' },
  { t0: T(P1(0x6c)), t1: T(P1(0x70)), layer: 'piano', text: '旋律换成拨弦来弹', sub: '第一圈没有高八度那层：声道22、23游戏里不响' },
  { t0: T(P1(0x70)), t1: T(P1(0x71)), text: '这一段只有1小节', sub: '原曲里它就是半个' },
  { t0: T(P1(0x71)), t1: T(P1(0x73)), text: '这就是片头那一段', sub: '片头那时，30个声道全开' },
  { t0: T(P1(0x73)), t1: T(P2(0x5e)), layer: 'organ', text: '风琴：第一圈只在这里露面', sub: '声道15在主文件里，平时能响' },
  // 第二圈：30 个声道全开（专辑比对：18–24 也在）
  { t0: T(P2(0x5e)), t1: T(P2(0x5f)), kind: 'burst', text: '第二圈：30个声道全开', sub: '游戏里听不到的那7个，专辑里都在', rows: ['kick', 'snare', 'bass'] },
  { t0: T(P2(0x5f)), t1: T(P2(0x60)), layer: 'kick', text: '底鼓：只有第1下踩在拍上', sub: '其余全躲开了拍子' },
  { t0: T(P2(0x60)), t1: T(P2(0x61)), layer: 'snare', text: '军鼓：第2、4拍', sub: '每8小节，末尾一串通鼓' },
  { t0: T(P2(0x61)), t1: T(P2(0x64)), layer: 'bass', text: '贝斯：前面每2小节只弹2下', sub: '下一段才忙起来' },
  { t0: T(P2(0x64)), t1: T(P2(0x68)), layer: 'bass', text: '贝斯：乐器名叫“Attacker Bass”', sub: '游戏里它从来不响' },
  { t0: T(P2(0x68)), t1: T(P2(0x6b)), layer: 'organ', text: '风琴：游戏里从来不响', sub: '和弦拆在声道18、19、20、21里' },
  { t0: T(P2(0x6b)), t1: T(P2(0x6c)), layer: 'bass', text: '贝斯：最后一小节一路往上爬', sub: '一格一个音，连爬7个' },
  { t0: T(P2(0x6c)), t1: T(P2(0x6d)), layer: 'piano', text: '高音拨弦：叠上高八度', sub: '声道22、23，游戏里也听不到' },
  { t0: T(P2(0x6d)), t1: T(P2(0x71)), layer: 'snare', text: '军鼓换成了通鼓', sub: '一直到这一段结束' },
  { t0: T(P2(0x71)), t1: T(P2(0x72)), layer: 'hat', text: '手鼓：两个声道打一模一样的', sub: '一个平时就响，一个等僵尸多了才加进来' },
  { t0: T(P2(0x72)), t1: T(P3(0x5e)), text: '又到片头那一段', sub: '开头听到的，就是这里' },
  { t0: T(P3(0x5e)), t1: T(END), text: '原声专辑在第三圈淡出', sub: '游戏里不会停' },
];

// ---------------------------------------------------------------- 场景
// 植物：泳池章节（冒险模式第 3 章）拿到的 8 种 + 升级卡猫尾草（放水道，用户说不用垫睡莲）。都不会睡觉，用种子卡牌种下（wake: 'plant'），
// 昼夜反过来（flip：钩子、全部归位、重放在白天，叠层段在夜里）。
export const 场景 = {
  map: 'pool',
  day: 'IMAGE_BACKGROUND3', night: 'IMAGE_BACKGROUND4',
  water: ['bass', 'piano', 'harp', 'pizz'],
  wake: 'plant', ground: true, flip: true, shadowScale: 0,
  LAYER: {
    hat: { name: '打击乐', ch: 'CH 16 17 25 26 29', plant: 'Caltrop', scale: 0.9, color: '#ffe45c', dx: 0, dy: 0, pad: 'hat',
      rename: [[T(P1(0x60)), T(P1(0x68)), '管钟']] },   // 重放第一圈没有踩镲，60–64 这一行只有管钟
    kick: { name: '底鼓', ch: 'CH 27', plant: 'Squash', scale: 0.75, color: '#ff4f6d', dx: 0, dy: 0, pad: 'kick' },
    // 6C–70 主奏是 44 号通鼓
    snare: { name: '军鼓', ch: 'CH 28', plant: 'Jalapeno', scale: 0.8, color: '#ff9cf1', dx: 0, dy: 0, pad: 'snare',
      rename: [[T(W_(0x6c)), T(W_(0x70) + 1), '通鼓'], [T(P2(0x6c)), T(P2(0x70) + 1), '通鼓']] },
    bass: { name: '贝斯', ch: 'CH 24', plant: 'Lilypad', scale: 1.0, color: '#b98cff', dx: 0, dy: 0, ins: [6] },
    pizz: { name: '拨弦', ch: 'CH 8–9', plant: 'Tanglekelp', scale: 0.9, color: '#ffb347', dx: 0, dy: 0, ins: [21] },
    harp: { name: '竖琴', ch: 'CH 3–7', plant: 'Cattail', scale: 0.8, color: '#2f86e6', dx: 0, dy: 0, ins: [7], sameIns: [27] },
    // 60、61 主奏是声道 10–11 的双簧管（只在 60–63 出现）
    strings: { name: '弦乐', ch: 'CH 10–15', plant: 'Tallnut', scale: 0.5, color: '#c8f4ff', dx: 0, dy: 0, ins: [5],
      rename: [P1, P2, P3].map((P) => [T(P(0x60)), T(P(0x62)), '双簧管']) },
    organ: { name: '风琴', ch: 'CH 18–21', plant: 'Torchwood', scale: 0.75, color: '#5cf2d6', dx: 0, dy: 0, ins: [28] },
    // 6C–6F 旋律改用拨弦弹（声道 0–1 换 21 号 Pizzicato），22–23 高八度拨弦叠上去
    piano: { name: '钢琴', ch: 'CH 0–2 22–23', plant: 'ThreePeater', scale: 0.75, color: '#8dff6b', dx: 0, dy: 0, ins: [1],
      rename: [W_, P1, P2].map((P) => [T(P(0x6c)), T(P(0x70)), '高音拨弦']) },
  },
  hatClosedIns: 32,
  cameraPulse: 'kick',
  OUTRO_SLEEP: { kick: 0, snare: 0, hat: 0, bass: 0.2, organ: 0.4, strings: 0.6, pizz: 1.0, harp: 1.6, piano: 2.2 },
};

export const 片尾 = ['Watery Graves', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL, 2.52],
  hx: 960,
  h: [['泳池关BGM', 112, '#b8f24a', 'g', 300], ['重置版', 80, '#ffffff', '', 420], ['拆成', 110, '#ffe45c', '', 550], ['30个声道', 140, '#ffe45c', '', 690], ['有7轨游戏里从没响过', 54, '#ff8f6b', '', 810], ['Watery Graves', 56, '#fff3c4', 'latin', 890]],
  v: [['泳池关BGM', 112, '#b8f24a', 'g', 170], ['重置版', 80, '#ffffff', '', 270], ['拆成30个声道', 130, '#ffe45c', '', 410], ['有7轨，游戏里从没响过', 66, '#ff8f6b', '', 530], ['Watery Graves', 58, '#fff3c4', 'latin', 615]],
};

// ---------------------------------------------------------------- 混音
const D = 海豚;
export const 混音 = {
  pre: 'o70',                       // 预备拍取 70 的最后 8 行（原曲 70 → 71）
  SECTIONS: [
    { from: -1, to: 0, target: -4 },
    { from: 0, to: 2, target: 0 }, { from: 2, to: 3, target: -10 }, { from: 3, to: 4, target: -8 },
    { from: 4, to: 5, target: -6.5 }, { from: 5, to: 6, target: -5.5 }, { from: 6, to: 7, target: -4.5 },
    { from: 7, to: 9, target: -3.5 }, { from: 9, to: 11, target: -3 }, { from: 11, to: 12, target: -2.5 },
    { from: 12, to: 14, target: -1.5 }, { from: 14, to: 16, target: 0 },
    { from: 16, to: REPLAY_AT, target: null },
    { from: REPLAY_AT, to: P2(0x5e), target: -3 },
    { from: P2(0x5e), to: SEQ.length, target: -0.5 },
  ],
  // 海豚的音效时刻由 dolphin.js 按同一套公式算（见 海豚时刻）
  sfx: [
    { file: 'sounds/dolphin_appears.ogg', t: D.enter, db: -6 },
    { file: 'sounds/dolphin_before_jumping.ogg', t: D.jump, db: -6 },
    { file: 'sounds/zombie_entering_water.ogg', t: D.jump + 0.48 * D.J, db: -10 },   // 落回水里溅水（游戏 FOLEY_ZOMBIE_ENTERING_WATER）
    { file: 'sounds/splat.ogg', t: D.hit, db: -6 },                                         // 音波打中
    { file: 'sounds/limbs_pop.ogg', t: D.hit + 0.05, db: -8 },                              // 头掉下来
    { file: 'sounds/zombiesplash.ogg', t: D.hit + 1.3, db: -10 },                           // 倒进水里
    { file: 'sounds/readysetplant.ogg', t: READY, db: -9 },
  ],
  DUCK_DB: -3.5, noDuck: [],
  target: -14, ceiling: -3.2,
  outroFade: [P3(0x60), 0, OUTRO, 64],
};
