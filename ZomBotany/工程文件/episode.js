// ZomBotany · 僵王博士没用上的战斗曲（Laura Shigihara）。画面照「僵王重置」那期（僵王重置/工程文件/episode.js + fight.js），
// 用户 11-29：只换音乐和音轨，其他画面内容都不变。
// 结构照旧：钩子 → 僵王进场、准备—放置—种植 → 从铃鼓开始一层层叠（每窗口种一个西瓜）→ 房车砸下、静音一窗 → 接着叠 → 全部归位 → 逐层退场
// → 红字 → 整首从头放一遍，僵王战全在这里（放僵尸、三次低头吐球、寒冰菇/辣椒、冻住）→ 曲子放完僵王倒下 → 银向日葵奖杯 → finalfanfare → 片尾。
// 曲子不在游戏 mainmusic.mo3 里，音频是录音（参考/原曲.flac）拆出来的 9 行（工程文件/分行.py），音符是 定稿.mid（网友 MIDI 逐个核过）。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// 原曲 78 秒，120 BPM，4/4，39 小节（第 0 小节从 0.035 秒起，一小节 2 秒）。和 Brainiac Maniac 一样快：8 行一拍、32 行一小节、64 行（2 小节）一个窗口。
// 窗口名 'b<起始小节>' = 原曲从这一小节起 2 小节（小节从 0 数）；'x' = 静音占位。
// 段落：前奏 b0–4（分解和弦，通鼓）→ A b5–11（风琴主旋律）→ 停顿 b12–13 → B b14–22（拨弦）→ C b23–31（钢琴接旋律）→ 尾声 b32–38（只剩底鼓连打）
export const 调 = { key: 'C minor', 拼写: { 'E': 'E', 'F#': 'F♯', 'C#': 'C♯' } };   // 理由见 设计与计划.md「乐理」
export const 曲目 = {
  kind: 'external1',
  title: 'ZomBotany',
  sr: 48000, rowFrames: 3000, bpm: 120, offset: 0.035,
  stemDir: 'ZomBotany/工程文件/分行', midi: 'ZomBotany/定稿.mid',
  // tracks = 定稿.mid 的轨号（0 号是速度轨）；补的漏音并回各自乐器那一行，风琴低八度并进风琴行（原曲风琴是八度叠音）
  layers: [
    { name: 'hat', stem: 'hat.wav', tracks: [4] },                          // Tamb high
    { name: 'kick', stem: 'kick.wav', tracks: [18, 11] },                   // percussion - bass drum + Turbo Kick
    { name: 'rev', stem: 'rev.wav', tracks: [5, 6] },                       // rewind（4 下）+ Gtr FX（1 下）
    { name: 'snare', stem: 'snare.wav', tracks: [7, 12, 8, 13, 14, 15, 16, 17] },   // Macho Snare、East Snare、SideStiker；TR707 通鼓（只在 b1–4）
    { name: 'bass', stem: 'bass.wav', tracks: [2, 25] },                    // Beef FM Bs + 补的漏音
    { name: 'choir', stem: 'choir.wav', tracks: [9, 10] },                  // Choir Aahs + Warm Pad（Pad 只在合唱底下垫）
    { name: 'pizz', stem: 'pizz.wav', tracks: [3] },                        // Violas Pizzicato（只在 b14–21）
    { name: 'piano', stem: 'piano.wav', tracks: [1, 21, 24] },              // Concert Piano + 补的漏音
    { name: 'organ', stem: 'organ.wav', tracks: [19, 20, 22, 23, 26] },     // DetuneOr.2 + 低八度 + 补的漏音
  ],
};

// ---------------------------------------------------------------- 时间线
// 前半：钩子 b27–30（C 段第二遍，最满）→ 安静两窗（僵王走进来）→ 准备—放置—种植 → b5 起一层层叠，每窗口种一个西瓜
// → b15–16 放完房车砸下，静音一窗 → 接 b17（原曲本来的下一段）→ b23–26 全部归位 → b27–30 逐层退场
// 后半（重放）：b0 → b38 整首一遍（这首没有原声专辑版，就是原曲本身），放完静音五窗：死亡动画 → 奖杯 → 通关音乐 → 片尾
const LAYER_SEQ = ['b27', 'b29', 'x', 'x', 'b05', 'b07', 'b09', 'b11', 'b13', 'b15', 'x', 'b17', 'b19', 'b21', 'b23', 'b25', 'b27', 'b29'];
export const REPLAY_AT = LAYER_SEQ.length;          // 18
const ALBUM = Array.from({ length: 20 }, (_, k) => 'b' + String(2 * k).padStart(2, '0'));   // b00 … b38（b38 后一小节是空的）
export const SEQ = [...LAYER_SEQ, ...ALBUM, 'x', 'x', 'x', 'x', 'x'];
const R = (k) => REPLAY_AT + k;                      // 重放第 k 个窗口（= 原曲第 2k、2k+1 小节）
export const RV_MUTE = 10;                            // b15–16 放完房车砸下，音乐停一个窗口，接 b17
export const FREEZE = [];                             // 停的这一窗音符垫清空（同僵王重置）
export const ALBUM_END = R(19);                       // b38：最后一小节（钢琴四下 D），放完僵王倒下
export const MUTE = [RV_MUTE, R(20), R(21), R(22), R(23), R(24)];
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 14, OUTRO = R(24);

// 行序 = 醒来顺序（从下往上）。依据见 设计与计划.md「分层」：
// 晦涩难懂：铃鼓、底鼓、倒放、军鼓 → 初见端倪：贝斯、合唱 → 渐入佳境：拨弦、钢琴 → 恍然大悟：风琴主旋律
export const LAYER_ORDER = ['hat', 'kick', 'rev', 'snare', 'bass', 'choir', 'pizz', 'piano', 'organ'];
export const ENTRY = {
  hat: [4, 0],          // b5
  kick: [5, 0],         // b7
  rev: [5, 56],         // b8 第 4 拍那一下 rewind（全曲 4 下，都在新一段前一拍）
  snare: [6, 0],        // b9
  bass: [7, 0],         // b11：A → A♭ → G
  choir: [8, 0],        // b13：停顿里的一个和弦
  pizz: [9, 0],         // b15
  piano: [11, 0],       // b17（砸车之后）
  organ: [12, 0],       // b19：B 段旋律
};
export const EXIT = {
  organ: [16, 0], piano: [16, 16], pizz: [16, 32], choir: [16, 48], bass: [17, 0], snare: [17, 8], rev: [17, 16], kick: [17, 24], hat: [17, 56],
};
// 重放：每层在重放里第一次有音时叫醒，之后不再睡（起点照 events 里第一个音）
const END = ALBUM_END + 1;
export const REPLAY = {
  at: REPLAY_AT,
  spans: {
    hat: [[R(0), 0, END, 0]], bass: [[R(0), 0, END, 0]], choir: [[R(0), 0, END, 0]], piano: [[R(0), 0, END, 0]], organ: [[R(0), 0, END, 0]],
    kick: [[R(0), 8, END, 0]],
    snare: [[R(0), 50, END, 0]],      // b1 第 9 格：通鼓
    rev: [[R(2), 56, END, 0]],        // b4 第 4 拍 rewind
    pizz: [[R(7), 16, END, 0]],       // b14 第 9 格
  },
};
export const READY = T(REPLAY_AT) - 1.1;
export const layerOn = makeLayerOn(T, DROP, ENTRY, MUTE, { EXIT, REPLAY });

// ---------------------------------------------------------------- 僵王战（画法在 fight.js；和僵王重置同一套，时刻按这首的长度重排）
const ENTER_END = T(3, 24);
export const 僵王 = { enterEnd: ENTER_END, enter0: ENTER_END - 39 / 12, steps: [13, 31], ready: T(4) - 1.1 };
const STEP_X0 = 24 + 2 * 82, SWEEP = 16 * 82, HEAD_X = 1340;
const sweepAt = (x, t0, t1) => {
  const out = [], ph = (x - STEP_X0) / SWEEP;
  for (let b = Math.floor((t0 - PRE) / BAR) - 1; PRE + b * BAR < t1 + BAR; b++) {
    const tt = PRE + (b + ph) * BAR;
    if (tt >= t0 && tt < t1 && !MUTE.some((m) => tt >= T(m) && tt < T(m + 1))) out.push(tt);
  }
  return out;
};
const HEAD = { enter: 57 / 12, idle1: 1.0, spit: 40 / 12, idle2: 1.33, leave: 45 / 12, contact: 0.42 * 40 / 12 };
const head = (w, r, ball, row, extra = {}) => {
  const t = T(w, r), down = t + HEAD.enter, spit = down + HEAD.idle1, up = spit + HEAD.spit + HEAD.idle2;
  return { t, down, spit, contact: spit + HEAD.contact, up, end: up + HEAD.leave, ball, row, ...extra };
};
// 曲子只有 78 秒（Brainiac Maniac 专辑版 100 秒），三次低头的间隔从 7 个窗口缩到 5–7 个；每次一行，三行都不同
const heads = [
  head(R(4), 8, 'fire', 'pizz'),
  head(R(11), 8, 'ice', 'snare'),
  head(R(16), 8, 'fire', 'piano', { last: true }),
];
const FADE_END = T(ALBUM_END, 32);                 // 原曲最后一小节放完
const FREEZE_S = 5;
for (const h of heads) {
  if (h.last) h.up = h.end = Infinity;
  h.plant = h.contact + 1.2; h.counter = h.ball === 'fire' ? 'ice' : 'jalapeno'; h.kill = h.plant + (h.ball === 'fire' ? 0.6 : 0.9);
  h.up0 = h.up;
  if (h.counter === 'ice') { h.freeze = [h.kill, h.kill + FREEZE_S]; h.chillEnd = h.kill + 10; h.up += FREEZE_S; h.end += FREEZE_S; }
  const until = h.last ? FADE_END : h.up;
  h.hits = sweepAt(HEAD_X, h.down, until);
}
// 放僵尸：六只六个不同的行（手够不到最下面三行），都避开低头的时段
const SPAWN_ROWS = ['organ', 'bass', 'choir', 'piano', 'snare', 'pizz'];
const spawns = [
  { t: T(R(2), 40), row: 'organ', kind: 'normal' },
  { t: T(R(3), 8), row: 'bass', kind: 'normal' },
  { t: T(R(9), 8), row: 'choir', kind: 'cone' },
  { t: T(R(9), 56), row: 'piano', kind: 'cone' },
  { t: T(R(14), 56), row: 'snare', kind: 'bucket' },
  { t: T(R(15), 40), row: 'pizz', kind: 'bucket' },
];
const waveX = (t) => STEP_X0 + SWEEP * (((((t - PRE) / BAR) % 1) + 1) % 1);
for (const z of spawns) {
  z.contact = z.t + 9 / 12; z.x0 = 600 * 2 + 240; z.v = 22;
  z.xAt = (t) => z.x0 - z.v * Math.max(0, t - z.contact);
  let t = z.contact + 1.0;
  while (!(waveX(t) >= z.xAt(t) - 20 && waveX(t - 1 / 240) < z.xAt(t) - 20) || MUTE.some((m) => t >= T(m) && t < T(m + 1))) t += 1 / 240;
  z.die = t;
}
const DEATH = FADE_END + 0.15;
const HITS = heads.flatMap((h) => h.hits);
export const 战斗 = {
  STEP_X0, SWEEP, HEAD_X, HEAD,
  melons: [4, 5, 6, 7, 8, 9].map((w) => T(w, 8)),
  melonRows: ['rev', 'kick'],       // 画面照僵王重置：瓜种在从下往上第 2、3 行（那一期是底鼓、军鼓；这一期第 3 行是倒放）
  rvLand: T(RV_MUTE),
  spawns, SPAWN_ROWS,
  heads, hits: HITS, death: DEATH,
  deathLeave: 45 / 24, deathAnim: 107 / 18,
  booms: [0.1, 0.12, 0.15, 0.19, 0.2, 0.26, 0.3, 0.4, 0.42, 0.5, 0.58, 0.61, 0.71],
  hp: 40000, dmg: 40000 / HITS.length,
};
{
  const drop = 战斗.death + 战斗.deathLeave + 战斗.deathAnim - 0.4;
  战斗.award = { drop, land: drop + 0.75, collect: drop + 2.4, fanfare: 6.26 };
}
export const 僵王战 = 'fight.js';

// ---------------------------------------------------------------- 字幕（出处见 设计与计划.md「字幕依据」）
const F_ = 战斗;
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'ZomBotany', sub: '植物大战僵尸 · 没用上的僵王战曲', hook: '这首，游戏里从来没放过' },
  { t0: T(2), t1: T(4), text: '它原本要在最后一关放', sub: '冒险模式第50关（5-10），打僵王的时候' },
  { t0: T(4), t1: T(5), layer: 'hat', text: '铃鼓：每拍4格响3格', sub: '只空每拍的第2格' },
  { t0: T(5), t1: T(5, 48), layer: 'kick', text: '底鼓：一小节只踩2下' },
  { t0: T(5, 48), t1: T(6, 24), layer: 'rev', text: '倒放：全曲只响4下', sub: '每次都在下一段开始前一拍' },
  { t0: T(6, 24), t1: T(7), layer: 'snare', text: '军鼓：打在第2、4拍' },
  { t0: T(7), t1: T(8), layer: 'bass', text: '贝斯：一小节往下走一步', sub: 'A → A♭ → G' },
  { t0: T(8), t1: T(9), layer: 'choir', text: '合唱：鼓停下来，只唱一个和弦' },
  { t0: T(9), t1: T(10), layer: 'pizz', text: '拨弦：每小节后半拨4下', sub: 'G、A♭、F、A♭' },
  { t0: T(10), t1: T(11), text: '一车下去，六个瓜全扁了', sub: '房车砸中2行×3列，格子里的植物全部压扁' },
  { t0: T(11), t1: T(12), layer: 'piano', text: '钢琴：前半小节连按4个和弦' },
  { t0: T(12), t1: T(14), layer: 'organ', text: '风琴：就是这首歌的旋律', sub: '每个音底下还叠着低八度' },
  { t0: T(14), t1: T(16), kind: 'full', text: '9行，全部归位', sub: '合唱那一行，底下还垫着一层Pad' },
  { t0: T(16), t1: T(18), text: '从上往下，一层层退场', sub: '旋律先走，铃鼓最后' },
  // 重放：整首从头放一遍。僵王战的说明照僵王重置；音乐的讲前面没听到的段落
  { t0: T(R(0)), t1: T(R(1)), text: '从头完整放一遍', sub: '开头钢琴一直在弹分解和弦' },
  { t0: T(R(1)), t1: T(R(2)), layer: 'snare', text: '通鼓：只在开头这4小节出现' },
  { t0: T(R(2)), t1: T(R(2), 40), text: '第6小节，军鼓才进来' },
  { t0: T(R(2), 40), t1: T(R(4)), text: '僵王会亲手往场上放僵尸', sub: '先普通，再路障、铁桶' },
  { t0: T(R(4)), t1: F_.heads[0].down, layer: 'organ', text: '风琴：这一小节一口气16个音', sub: '鼓全停，只剩风琴和贝斯' },
  { t0: F_.heads[0].down, t1: F_.heads[0].spit + 4 / 12, text: '它低头了', sub: '只有低头的时候，音波才打得到它' },
  { t0: F_.heads[0].spit + 4 / 12, t1: F_.heads[0].kill, text: '眼睛一红，吐火球，种寒冰菇', sub: '寒冰菇灭火球，辣椒化冰球，反过来不管用' },
  { t0: F_.heads[0].kill, t1: T(R(7)), text: '寒冰菇连僵王也冻住了', sub: '冻住这几秒，它的头一直低着' },
  { t0: T(R(7)), t1: T(R(9)), layer: 'pizz', text: '拨弦：只在这8小节出现' },
  { t0: T(R(9)), t1: T(R(11)), layer: 'choir', text: '合唱：这里一次只唱两个音' },
  { t0: T(R(11)), t1: F_.heads[1].spit + 4 / 12, layer: 'piano', text: '旋律交给钢琴', sub: '风琴改成按住和弦' },
  { t0: F_.heads[1].spit + 4 / 12, t1: T(R(13), 32), text: '眼睛变蓝，吐冰球，种火爆辣椒', sub: '辣椒烧一整行，得种在冰球那一行' },
  { t0: T(R(13), 32), t1: T(R(15), 32), text: '这就是片头那一段' },
  { t0: T(R(15), 32), t1: T(R(16)), text: '它的头越打越烂', sub: '血掉到八成、一半，各换一张受伤的贴图' },
  { t0: T(R(16)), t1: T(R(16), 40), layer: 'rev', text: '吉他音效：全曲就这一下' },
  { t0: T(R(16), 40), t1: T(R(18)), layer: 'kick', text: '尾声：只剩底鼓一直连打', sub: '铃鼓和军鼓都停了' },
  { t0: T(R(18)), t1: T(R(19)), layer: 'piano', text: '钢琴：每小节往下走3个音' },
  { t0: T(R(19)), t1: F_.death, layer: 'piano', text: '钢琴：最后4下，全是D' },
  { t0: F_.death, t1: F_.award.drop, text: '僵王倒下', sub: '游戏里它一倒，背景音乐2秒淡出' },
  { t0: F_.award.drop, t1: F_.award.collect + 0.3, text: '通关奖励：银向日葵奖杯', sub: '第一次打通冒险模式掉这个，以后再打掉钱袋' },
  { t0: F_.award.collect + 0.3, t1: T(OUTRO, 30), text: '通关音乐只有这一关放', sub: '别的关放“winmusic”，最后一关放“finalfanfare”' },
];

// ---------------------------------------------------------------- 场景（植物、颜色按行的位置照僵王重置，画面不变）
export const 场景 = {
  map: 'boss',
  day: 'IMAGE_BACKGROUND5', night: 'IMAGE_BACKGROUND6BOSS',
  pot: true, cellW: 82,
  LAYER: {
    hat: { name: '铃鼓', ch: '轨 4', plant: 'Hypnoshroom', scale: 0.78, color: '#9dff5c', dx: 0, dy: 6, pad: 'hat' },
    kick: { name: '底鼓', ch: '轨 11 18', plant: 'DoomShroom', scale: 0.7, color: '#ff4f6d', dx: 0, dy: 10, pad: 'kick' },
    rev: { name: '倒放', ch: '轨 5 6', plant: 'Fumeshroom', scale: 0.76, color: '#ff9cf1', dx: -4, dy: 6, pad: 'ring', drum: true,
      rename: [[T(R(16)), T(R(16), 40), '吉他音效']] },
    snare: { name: '军鼓', ch: '轨 7 8 12', plant: 'GloomShroom', scale: 0.7, color: '#b98cff', dx: 0, dy: 8, pad: 'snare',
      rename: [[T(R(0), 32), T(R(2), 32), '通鼓']] },
    bass: { name: '贝斯', ch: '轨 2', plant: 'Iceshroom', scale: 0.74, color: '#c8f4ff', dx: 0, dy: 6, ins: [2], sameIns: [25] },
    choir: { name: '合唱', ch: '轨 9 10', plant: 'Magnetshroom', scale: 0.78, color: '#5cf2d6', dx: 0, dy: 6, ins: [9], sameIns: [10] },
    pizz: { name: '拨弦', ch: '轨 3', plant: 'Puffshroom', scale: 1.22, color: '#ffb347', dx: 6, dy: 14, ins: [3] },
    piano: { name: '钢琴', ch: '轨 1', plant: 'ScaredyShroom', scale: 0.82, color: '#7bdcff', dx: 0, dy: 4, ins: [1], sameIns: [21, 24] },
    organ: { name: '风琴', ch: '轨 19 20', plant: 'SunShroom', anim: 'anim_bigidle', sleep: 'anim_bigsleep', scale: 0.9, color: '#ffe45c', dx: 0, dy: 6,
      ins: [19], sameIns: [20, 22, 23, 26] },
  },
  cameraPulse: 'kick',
  OUTRO_SLEEP: { rev: 0, hat: 0, snare: 0, kick: 0, pizz: 0, bass: 0, choir: 0, organ: 0, piano: 0 },
};

export const 片尾 = ['ZomBotany', '作曲 Laura Shigihara · 为《植物大战僵尸》写的未用曲', '分行音频从录音拆出 · 音符按网友 MIDI 逐个核对'];
export const 封面 = {
  time: [FINAL, 2.52],
  hx: 1010,
  h: [['僵王博士', 112, '#b8f24a', 'g', 300], ['没用上的BGM', 80, '#ffffff', '', 420], ['拆成', 110, '#ffe45c', '', 550], ['9条音轨', 140, '#ffe45c', '', 690], ['ZomBotany', 56, '#fff3c4', 'latin', 860]],
  v: [['僵王博士', 112, '#b8f24a', 'g', 170], ['没用上的BGM', 80, '#ffffff', '', 270], ['拆成9条音轨', 130, '#ffe45c', '', 410], ['ZomBotany', 58, '#fff3c4', 'latin', 540]],
};

// ---------------------------------------------------------------- 混音
const B = 僵王;
export const 混音 = {
  pre: 'b25',          // 钩子 b27 前一拍 = b26 第 4 拍（rewind 那一下就在这里）
  SECTIONS: [
    { from: 0, to: 2, target: 0 }, { from: 2, to: 4, target: null }, { from: 4, to: 5, target: -10 }, { from: 5, to: 6, target: -8 },
    { from: 6, to: 7, target: -6.5 }, { from: 7, to: 8, target: -6 }, { from: 8, to: 9, target: -5.5 }, { from: 9, to: 10, target: -5 },
    { from: 10, to: 11, target: null }, { from: 11, to: 12, target: -4 }, { from: 12, to: 14, target: -2.5 }, { from: 14, to: 16, target: 0 },
    { from: 16, to: REPLAY_AT, target: null },
    { from: REPLAY_AT, to: SEQ.length, target: -1 },     // 重放整首一个增益，原曲自己的强弱（前奏、尾声轻）不拉平
  ],
  DUCK_DB: -3.5, noDuck: ['rev'],
  target: -14, ceiling: -2.8,
  outroFade: [ALBUM_END, 32, ALBUM_END, 48],
  sfx: [
    ...B.steps.map((f) => ({ file: 'sounds/gargantuar_thump.ogg', t: B.enter0 + f / 12, db: -10 })),
    { file: 'sounds/readysetplant.ogg', t: 僵王.ready, db: -9 },
    { file: 'sounds/readysetplant.ogg', t: READY, db: -9 },
    ...战斗.melons.map((t) => ({ file: 'sounds/plant.ogg', t, db: -10 })),
    { file: 'sounds/RVthrow.ogg', t: 战斗.rvLand, db: -11 },
    ...战斗.spawns.flatMap((z) => [
      { file: 'sounds/hydraulic_short.ogg', t: z.t, db: -14 },
      { file: 'sounds/splat.ogg', t: z.die, db: -12 },
      { file: 'sounds/limbs_pop.ogg', t: z.die + 0.05, db: -14 },
    ]),
    ...战斗.heads.flatMap((h) => [
      { file: 'sounds/hydraulic_short.ogg', t: h.t, db: -14 },
      { file: 'sounds/hydraulic.ogg', t: h.t + 0.55 * 战斗.HEAD.enter, db: -14 },
      { file: 'sounds/hydraulic_short.ogg', t: h.contact, db: -14 },
      { file: 'sounds/plant.ogg', t: h.plant, db: -10 },
      { file: h.ball === 'fire' ? 'sounds/frozen.ogg' : 'sounds/jalapeno.ogg', t: h.kill, db: -16 },
      ...(isFinite(h.up) ? [0.48, 0.8].map((f) => ({ file: 'sounds/gargantuar_thump.ogg', t: h.up + f * 战斗.HEAD.leave, db: -14 })) : []),
    ]),
    ...战斗.hits.filter((t) => t !== 战斗.death).map((t) => ({ file: 'sounds/splat2.ogg', t, db: -13 })),
    { file: 'sounds/bossexplosion.ogg', t: 战斗.death, db: -11 },
    { file: 'sounds/gargantudeath.ogg', t: 战斗.death + 0.05, db: -13 },
    ...战斗.booms.map((f) => ({ file: 'sounds/explosion.ogg', t: 战斗.death + 战斗.deathLeave + f * 战斗.deathAnim, db: -16 })),
    { file: 'sounds/finalfanfare.ogg', t: 战斗.award.collect, db: -6 },
  ],
};
