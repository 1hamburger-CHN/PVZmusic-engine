// 片尾曲 · Zombies on Your Lawn（向日葵演唱）。叠层段直接用往期引擎 film.js 画，音符垫、植物、咖啡豆、字幕和往期一致。
// 和往期不同：音频不是 mo3，是专辑立体声拆出来的 10 行（试验\PVZ2拆音轨\…\ZombiesOnYourLawn_分族11_人声），
// 音符来自分轨起音 + 扒谱音高，再参考网友扒的 MIDI（参考MIDI\高还原.mid）修正（音符_起音.py → 转引擎音符.mjs → audio/events.json）。
// 11-14 第六版：拍子改对。这首是 105 BPM 4/4、十六分音符（不是 140 BPM 三连音）：小节从原曲 0 秒起，每小节 2.2857 秒 = 32 行 = 16 格。
// 窗口 = 从第 n 小节起的 2 小节，叫 m<n>（m25 = 原曲 57.14 秒起），64 行。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// 调：B♭ 大调 / G 小调同一组音（Hooktheory 标 G 小调；叮咚的 A、F♯、D 正好是 G 小调的 D 大三和弦）。音名写法两者一样。
export const 调 = { key: 'B♭ major' };
export const BPM = 105, PH = 0;                       // PH = 第 0 小节在原曲里的秒数（底鼓重拍推出来 −0.001 s，MIDI −0.025 s）
export const 曲目 = { title: 'Zombies on Your Lawn', sr: 48000, rowFrames: (60 / BPM / 8) * 48000 };

// 段落（小节）：前奏 0–7（没有鼓）· 8 鼓进 · 副歌一 9–16 · 主歌 17–24 · 僵尸唱 25–32 · 副歌二 33–40 · 主歌二 41–48 · 僵尸再唱 49–56 · 副歌三 57–64 · 尾奏 65–69
// 钩子 = 副歌三开头 4 小节（m57 m59，130.29–139.43）：向日葵连唱两句（130.3–133.6、134.3–137.95）；
// 第三句的弱起 138.85 落在第 60 小节末拍，配乐.py 把 138.4 以后的人声拿掉，伴奏照常打到小节线再切（切在强拍上）。
// → drop 到第 17 小节（38.86，主歌）只剩踩镲 → 每 2–4 小节叫醒一层 → 副歌二第 37 小节全部归位 → 41–44 小节从上往下退场 → 红字 → 重放整首
// 11-14 第八版（用户：每层停留太短，贝斯响一下合成器就进来，突兀）：drop 从第 25 小节提前到第 17 小节，叠层段长 8 小节
const RSEQ = Array.from({ length: 35 }, (_, k) => 'm' + 2 * k);
export const SEQ = ['m57', 'm59', 'm17', 'm19', 'm21', 'm23', 'm25', 'm27', 'm29', 'm31', 'm33', 'm35', 'm37', 'm39', 'm41', 'm43', ...RSEQ];
export const MUTE = [];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const REPLAY_AT = 16;
export const HOOK_END = 2, DROP = 2, FINAL = 12, OUTRO = SEQ.length - 1;
const TS = (sec) => T(REPLAY_AT) + (sec - PH);        // 重放里原曲第 sec 秒在片子里的时刻
const BS = (bar) => TS(PH + bar * BAR);               // 重放里第 bar 小节

// 行序 = 醒来顺序（从下往上）。打击（踩镲、底鼓、拍手）→ 低音（贝斯）→ 铺底（合成器，整件一行）
// → 副歌才回来的点缀（叮咚、弹拨、木管）→ 主旋律最后（钢琴：副歌旋律）。每层在原曲真在弹的小节醒，醒在起音前 0.4 行（约 30 ms），
// 前面有长音没完就醒在那个长音的起音前（第三版：贝斯漏第一个音）。
// 11-14 第七版（用户：不要跳着解锁；弹拨前面没解锁就不要了）：去掉弹拨；合成器不按音高分两行（听着奇怪），8 行从下往上连着醒
// 第八版：叮咚是邦戈/康加（打击乐），主歌里一直在敲，跟鼓一起排在前面；小节：踩镲 17 · 底鼓 19 · 拍手 21 · 叮咚 23 · 贝斯 25 · 合成器 28 · 钢琴 35
// 11-14 第九版（用户：木管听不出来；第八版节奏和顺序很舒服）：木管原曲里比别的层轻 40 dB 上下，抬 24 dB 还是听不出 → 不要了，7 行；其它醒来时刻照第八版不动
// 11-14 第十版（用户：舞台段 32 秒有明显的搓碟）：搓碟（MIDI 轨 4 鼓 29，原来混在底鼓里）单独一行，第 24 小节最后一拍醒；贝斯往后挪一小节到 26，8 行
// 11-16 第十一版（用户：把正弦波拆出来）：合成器高音线是一条正弦波（MIDI 轨 10“陶笛”；量过泛音比基音低 57 dB 以上），单独成行，
// 第 30 小节醒（合成器 28、钢琴 35 之间，照“每两小节一层”）；其它醒来时刻照第八版不动，9 行
// 11-22 第十二版（用户：合成器里是啥声音？）：合成器分轨 79–94% 的能量就在正弦波同一时刻的音高上，网友 MIDI 也没有别的合成器——
// “合成器”只是同一条正弦波的低音部分 + 残余。并回正弦波一行，8 行；正弦波照第十版合成器的位置第 28 小节醒（F4 在小节线前 25 ms）
export const LAYER_ORDER = ['hat', 'kick', 'snare', 'ding', 'scratch', 'bass', 'synthHi', 'piano'];
export const ENTRY = {
  hat: [2, 0], kick: [3, -0.4], snare: [4, 7.6], ding: [5, -0.4], scratch: [5, 55.2], bass: [6, 31.6],
  synthHi: [7, 31.6], piano: [11, -0.6],   // 11-22 钢琴 -0.2 → -0.6：小节线上的 A♯5 比原来醒的时刻早 11 ms，没画出来
};
// 退场：第 41 小节（副歌二唱完，主歌二开始）起从上往下，每 12 行一层，踩镲一直打到红字
export const EXIT = {
  piano: [14, 0], synthHi: [14, 13], bass: [14, 26], scratch: [14, 39], ding: [14, 52],
  snare: [15, 0], kick: [15, 20], hat: [16, 0],
};
export const REPLAY_SPOT = 9.25;   // 原片尾动画聚光灯 9.3 秒亮（舞台版之后改）
export const REPLAY = { at: REPLAY_AT, spans: Object.fromEntries(LAYER_ORDER.map((l) => [l, [[REPLAY_AT, 0, SEQ.length, 0]]])) };
export const READY = T(REPLAY_AT) - 1.1;
export const layerOn = makeLayerOn(T, DROP, ENTRY, MUTE, { EXIT, REPLAY });
export const 叠加 = '片尾动画.js';

// 字幕：出处见 设计与计划.md「字幕依据表（第六版）」和「第八版」（每小节计数来自 audio/events_秒.json，按真小节数）
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Zombies on Your Lawn', sub: '植物大战僵尸 · 片尾曲', hook: '向日葵唱的这首歌，伴奏拆成8层' },
  { t0: T(2), t1: T(...ENTRY.kick), layer: 'hat', text: '踩镲：一小节12下', sub: '每拍第二格空着' },
  { t0: T(...ENTRY.kick), t1: T(...ENTRY.snare), layer: 'kick', text: '底鼓：一拍一下', sub: '四个拍子，一下不落' },
  { t0: T(...ENTRY.snare), t1: T(...ENTRY.ding), layer: 'snare', text: '拍手：拍在第2、4拍上' },
  { t0: T(...ENTRY.ding), t1: T(...ENTRY.scratch), layer: 'ding', text: '叮咚：一小节七到十下', sub: '下一段僵尸一唱，它就停了' },
  { t0: T(...ENTRY.scratch), t1: T(...ENTRY.bass), layer: 'scratch', text: '搓碟：每四小节搓两下', sub: '就在最后一拍上' },
  { t0: T(...ENTRY.bass), t1: T(...ENTRY.synthHi), layer: 'bass', text: '贝斯：一小节两到四个音', sub: '僵尸唱的这段，踩镲变成16下' },
  { t0: T(...ENTRY.synthHi), t1: T(9, 32), layer: 'synthHi', text: '正弦波：一小节7到8个音', sub: '最纯的音色，几乎没有泛音' },
  { t0: T(9, 32), t1: T(10, 0), text: '副歌前一小节，鼓和贝斯都加花', sub: '拍手5下，贝斯9个音' },
  { t0: T(10, 0), t1: T(...ENTRY.piano), text: '副歌来了，叮咚又敲起来' },
  { t0: T(...ENTRY.piano), t1: T(FINAL), layer: 'piano', text: '钢琴：副歌的旋律在这一行', sub: '比僵尸那段响了一截' },
  { t0: T(FINAL), t1: T(14), kind: 'full', text: '8层，全部归位' },
  { t0: T(14), t1: READY, text: '从上往下，一层层退场', sub: '钢琴先走，踩镲最后' },
  // 重放：只讲音乐，主要讲叠层段里没出现过的小节
  { t0: T(REPLAY_AT), t1: BS(4), text: '从头再放一遍', sub: '前奏没有鼓' },
  { t0: BS(4), t1: BS(8), text: '向日葵一开口，叮咚就进来了' },
  { t0: BS(8), t1: BS(12), text: '前奏8小节过后，鼓才进来', sub: '先搓一串碟，踩镲、底鼓、拍手跟上' },
  { t0: BS(12), t1: BS(17), text: '副歌一共三遍', sub: '片头放的是第三遍' },
  { t0: BS(17), t1: BS(25), text: '主歌：钢琴停了', sub: '刚才一层层叠起来的，就从这里开始' },
  { t0: BS(25), t1: BS(33), text: '这一段换僵尸来唱', sub: '叮咚停了，踩镲变成一小节16下' },
  { t0: BS(33), t1: BS(41), text: '第二遍副歌', sub: '叮咚又回来了' },
  { t0: BS(41), t1: BS(49), text: '第二段主歌', sub: '钢琴又停了' },
  { t0: BS(49), t1: BS(57), text: '僵尸再唱一段', sub: '底鼓又只剩每小节两下' },   // 11-22 用户：海豚叫不用配字幕
  { t0: BS(57), t1: BS(65), text: '第三遍副歌，就是片头那一段' },
  { t0: BS(65), t1: T(OUTRO, 30), text: '尾奏：鼓全停了', sub: '只剩钢琴、正弦波和贝斯' },
];

export const 场景 = {
  map: 'lawn',
  extraText: "'()-123:ABIMRSTWYabcdefghijklmnopqrstuvwyz",   // 歌词（audio/lyrics.json）用到的字母，字体按需取子集
  day: 'IMAGE_BACKGROUND1', night: 'IMAGE_BACKGROUND2',
  rowH: 74, cellW: 100, steps: 16, ground: true, shadowScale: 0,   // 一小节 16 格（十六分音符），一个音符一块草地；8 行（第十二版 66 → 74，同第十版）
  graves: [[1180, 0, 0.9], [1420, 2, 0.85], [1660, 1, 0.9]],
  // 11-14 第九版：重放开始篱笆（连墓碑）淡掉，原地长出舞台（片尾动画.js）；行高 84 给舞台和舞台前沿的歌词屏让地方
  fenceAlpha: (t) => 1 - Math.min(1, Math.max(0, (t - T(REPLAY_AT)) / 1.2)),
  LAYER: {
    hat: { name: '踩镲', ch: '鼓组', plant: 'Puffshroom', scale: 1.05, color: '#ffe45c', dx: 6, dy: 4, pad: 'hat' },
    kick: { name: '底鼓', ch: '鼓组', plant: 'DoomShroom', scale: 0.6, color: '#ff4f6d', dx: 0, dy: 8, pad: 'kick' },
    snare: { name: '拍手', ch: '鼓组', plant: 'Fumeshroom', scale: 0.65, color: '#ff9cf1', dx: -4, dy: 5, pad: 'snare' },
    scratch: { name: '搓碟', ch: '鼓组', plant: 'SunShroom', anim: 'anim_bigidle', sleep: 'anim_bigsleep', scale: 0.77, color: '#ffb347', dx: 0, dy: 5, pad: 'scratch' },
    bass: { name: '贝斯', ch: '低音', plant: 'Magnetshroom', scale: 0.65, color: '#7bd389', dx: 0, dy: 5 },
    ding: { name: '叮咚', ch: '鼓组', plant: 'Iceshroom', scale: 0.63, color: '#4fd1e8', dx: 0, dy: 5, pad: 'ring', drum: true },
    synthHi: { name: '正弦波', ch: '合成器', plant: 'GloomShroom', scale: 0.6, color: '#ff8fb3', dx: 0, dy: 4 },
    piano: { name: '钢琴', ch: '键盘', plant: 'Hypnoshroom', scale: 0.65, color: '#8fa8ff', dx: 0, dy: 5 },
  },
  cameraPulse: 'kick',
  OUTRO_SLEEP: { hat: 0, kick: 0, snare: 0, ding: 0, scratch: 0, bass: 0.2, synthHi: 0.4, piano: 1.2 },
};

export const 片尾 = ['Zombies on Your Lawn', '作曲、演唱 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自原声专辑 · 分轨为模型拆分'];
export const 封面 = { time: [REPLAY_AT, 26.3], layout: 'bottom', cx: 960, zoom: { h: 1.1, v: 1 }, y0: { h: 40, v: 30 }, shadeFrom: { h: 0.415, v: 0.385 }, hx: 720,
  h: [['植物大战僵尸片尾曲', 104, '#b8f24a', 'g', 610], ['拆成8层', 150, '#ffe45c', '', 780], ['向日葵唱，伴奏一层层叠回来', 56, '#ff8f6b', '', 885], ['Zombies on Your Lawn', 64, '#fff3c4', 'latin', 995]],
  v: [['植物大战僵尸', 112, '#b8f24a', 'g', 720], ['片尾曲', 112, '#b8f24a', 'g', 850], ['拆成8层', 150, '#ffe45c', '', 1020], ['向日葵唱，伴奏一层层叠回来', 58, '#ff8f6b', '', 1140], ['Zombies on Your Lawn', 62, '#fff3c4', 'latin', 1250]] };
export const 混音 = { pre: 'm55' };
