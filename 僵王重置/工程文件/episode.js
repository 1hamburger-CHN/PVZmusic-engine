// 僵王重置 · Brainiac Maniac（最终 Boss 关）重置版。第 31 期（僵王博士/）已发布、保持原样；这一期按 11-10 以后的新规矩重做：
// 前半段只讲音乐：钩子 → 从鼓开始一层层叠（晦涩难懂 → 初见端倪 → 渐入佳境 → 恍然大悟）→ 全部归位 → 逐层退场；
// 后半段（用户 11-15）：僵王入场 → “准备—放置—种植！” → 照原声专辑从头放一遍，僵王战全在这里：
// 种六个西瓜 → 一车六瓜 → 僵王放僵尸（音波扫过全倒）→ 低头吐火球/冰球（寒冰菇、火爆辣椒抵抗），只有低头时音波能打到它 → 专辑放完，僵王倒下，死亡动画当片尾。
import { timeline, makeLayerOn } from '../../引擎/画面/时间线.js';

// ---------------------------------------------------------------- 曲目
// mainmusic.mo3 里 Boss 曲是 order 9E–A4（Music.cpp：MUSIC_TUNE_FINAL_BOSS_BRAINIAC_MANIAC），A4 结尾 B9E 跳回 9E。
// speed 2、tempo 80：每行 3000 帧 = 62.5 ms，8 行一拍 = 120 BPM。每个 pattern 256 行（A3 只有 64 行），没有短循环，
// 窗口是 order 里的一段 64 行。游戏里这首 20 个声道一直全开（不“加鼓”）。
// 原声专辑（music\Laura Shigihara - Brainiac Maniac_L.ogg，102.6 秒）= 9E 起一路放到 A4 结尾（100 秒），再接 9E 开头 2.6 秒淡出（比对见 设计与计划.md）
const W64 = (order, k, from) => ({ order, row: 64 * k, rows: 64, ...(from !== undefined ? { from } : {}) });
export const 调 = { key: 'C minor' };
export const 曲目 = {
  title: 'Brainiac Maniac',
  file: 'sounds/mainmusic.mo3',
  sr: 48000, speed: 2, rowFrames: 3000,
  windows: {
    H0: W64(0xa4, 1), H1: W64(0xa4, 2), H2: W64(0xa4, 3),
    E0: W64(0x9e, 0, 0xa4), E1: W64(0x9e, 1, 0xa4), E2: W64(0x9e, 2, 0xa4), E3: W64(0x9e, 3, 0xa4),
    F0: W64(0x9f, 0, 0x9e), F1: W64(0x9f, 1, 0x9e), F2: W64(0x9f, 2, 0x9e), F3: W64(0x9f, 3, 0x9e),
    A0: W64(0xa0, 0), A1: W64(0xa0, 1), A2: W64(0xa0, 2), A3: W64(0xa0, 3),
    B0: W64(0xa1, 0), B1: W64(0xa1, 1), B2: W64(0xa1, 2), B3: W64(0xa1, 3),
    C0: W64(0xa2, 0), C1: W64(0xa2, 1), C2: W64(0xa2, 2), C3: W64(0xa2, 3),
    D0: W64(0xa3, 0),
    G0: W64(0xa4, 0),
  },
  // 层按“声道 × 乐器”分（乐器从 1 数）
  layers: [
    { name: 'hat', channels: [19], onlyInstruments: [71, 32, 24] },            // 71 laser crabs；C 段换踩镲
    { name: 'kick', channels: [16, 17], onlyInstruments: [9, 25] },
    { name: 'snare', channels: [18], onlyInstruments: [70, 72, 61] },          // 72 laser dabs + 70 industrial snare；C 段拍手
    { name: 'rev', channels: [16, 17, 18], onlyInstruments: [33] },            // 反向镲
    { name: 'bass', channels: [7, 9], onlyInstruments: [8] },                  // 8 Acoustic Bass
    { name: 'strings', channels: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], onlyInstruments: [5] },
    { name: 'gtr', channels: [4, 5, 6], onlyInstruments: [73] },
    { name: 'piano', channels: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], onlyInstruments: [1] },
    // 主旋律：74 Analog Power（A4 里声道 7 的 75 SH-101 和它同节奏、高一个八度）、A0 段 28 风琴、C 段 7 竖琴（夹 27 正弦波）
    { name: 'synth', channels: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], onlyInstruments: [74, 75, 28, 7, 27] },
  ],
  echoVolBelow: 16,
};

// ---------------------------------------------------------------- 时间线
// 前半（11-20 用户：僵王出场、一车六瓜放回前面，跟第一版一样）：钩子 H1 H2（A4 后半）→ 安静两个窗口，僵王走进来（窗口名只是占位）
// → “准备—放置—种植！”→ 9E 第 5 小节起从激光一层层叠，每个窗口种一个西瓜 → F3 放完房车砸下，音乐停一个窗口（MUTE）→ 接 A0（原曲本来的下一段）
// → B2 B3 全部归位 → C0 C1 逐层退场
// 后半（重放）：专辑顺序 9E → A4 一遍，僵王一直在场；A4 放完接 9E 开头淡出（专辑就是这样收的）；最后几个窗口静音，放完死亡动画、奖杯和片尾
const LAYER_SEQ = ['H1', 'H2', 'E0', 'E0', 'E2', 'E3', 'F0', 'F1', 'F2', 'F3', 'F3', 'A0', 'A1', 'A2', 'A3', 'B0', 'B1', 'B2', 'B3', 'C0', 'C1'];
export const REPLAY_AT = LAYER_SEQ.length;          // 21
const ALBUM = ['E0', 'E1', 'E2', 'E3', 'F0', 'F1', 'F2', 'F3', 'A0', 'A1', 'A2', 'A3', 'B0', 'B1', 'B2', 'B3',
  'C0', 'C1', 'C2', 'C3', 'D0', 'G0', 'H0', 'H1', 'H2', 'E0', 'E0', 'E0', 'E0', 'E0', 'E0'];
export const SEQ = [...LAYER_SEQ, ...ALBUM];
const R = (k) => REPLAY_AT + k;                      // 重放第 k 个窗口
export const RV_MUTE = 10;                            // F3 放完房车砸下，音乐停一个窗口（戛然而止，跟第一版一样），接 A0
export const FREEZE = [];                             // 停的这一窗音符垫跟第一版一样清空（用户 11-20：原先砸下去之后音符也没了）
export const ALBUM_END = R(25);                       // A4 放完 = 专辑主体结束，僵王在这一刻倒下；这个窗口是专辑的 9E 开头淡出
export const MUTE = [RV_MUTE, R(26), R(27), R(28), R(29), R(30)];   // 最后四个窗口静音：死亡动画 → 掉奖杯 → 通关音乐 → 片尾
const TL = timeline({ rowFrames: 曲目.rowFrames, winRows: 64, barRows: 32, preRows: 8, SEQ });
export const { FPS, W, H, ROW, WIN, BAR, PRE, T, DURATION, barRows } = TL;
export const HOOK_END = 2, DROP = 2, FINAL = 17, OUTRO = R(30);

// 行序 = 醒来顺序（从下往上）。依据见 设计与计划.md「分层」：
// 晦涩难懂：激光、底鼓、军鼓 → 初见端倪：贝斯、反向镲（只在 F3 响）、弦乐长音 → 渐入佳境：吉他、钢琴（固定音型伴奏）→ 恍然大悟：合成器主旋律
export const LAYER_ORDER = ['hat', 'kick', 'snare', 'bass', 'rev', 'strings', 'piano', 'gtr', 'synth'];
export const ENTRY = {
  hat: [4, 0], kick: [5, 0], snare: [6, 0],
  bass: [7, 0],          // 贝斯只在 9E 后半–9F 前半、A1 后半有音（A0 整段没有），所以在 F1 醒，排在反向镲前面
  rev: [9, 40],          // F3 第 48 行那一下（每个 pattern 只有 1 个）
  strings: [12, 0], piano: [13, 0], gtr: [14, 0],   // A2 钢琴是 C F G B♭ 那句固定音型
  synth: [15, 0],        // A1：前 4 小节钢琴一个音都没有，主旋律最清楚
};
export const EXIT = {
  synth: [19, 0], gtr: [19, 16], piano: [19, 32], strings: [19, 48], rev: [20, 0], bass: [20, 8], snare: [20, 16], kick: [20, 24], hat: [20, 56],
};
// 重放：每层在重放里第一次有音时叫醒，之后不再睡（spans 起点照 events 里第一个音定，见 设计与计划.md）
const END = ALBUM_END + 1;                            // 专辑淡出那个窗口也亮着（僵王在这里倒下）
export const REPLAY = {
  at: REPLAY_AT,
  spans: {
    piano: [[R(0), 0, END, 0]], gtr: [[R(0), 0, END, 0]],
    synth: [[R(1), 48, END, 0]], rev: [[R(1), 44, END, 0]],
    hat: [[R(2), 0, END, 0]], kick: [[R(2), 0, END, 0]], snare: [[R(2), 0, END, 0]], bass: [[R(2), 0, END, 0]],
    strings: [[R(9), 0, END, 0]],
  },
};
export const READY = T(REPLAY_AT) - 1.1;
export const layerOn = makeLayerOn(T, DROP, ENTRY, MUTE, { EXIT, REPLAY });

// ---------------------------------------------------------------- 僵王战（画法在 fight.js，时刻都在这里算，混音的音效用同一套）
// 入场：anim_enter 40 帧 12 fps，钩子后的安静段里走进来，走完落在 T(3, 24) 的拍点上，然后“准备—放置—种植！”
// （CutScene：Boss 关先 PlayBossEnter 再 READYSETPLANT）。之后一直在场，重放里也不走
const ENTER_END = T(3, 24);
export const 僵王 = { enterEnd: ENTER_END, enter0: ENTER_END - 39 / 12, steps: [13, 31], ready: T(4) - 1.1 };
// 动作一律从 idle 的第 0 帧开始（idle 一圈两拍，第 0 帧在每小节第 8、24 行），所以动作写成“第几窗口第几行”，行取 8 / 24 / 40 / 56。
// 音波 = 播放头：每小节从 STEP_X0 扫到右边（16 格 × 82）。僵王低头时头在 x ≈ HEAD_X，音波扫到这里算打中一下。
// 源码 Zombie::EffectedByDamage：僵王只在 HEAD_IDLE_BEFORE_SPIT / HEAD_SPIT / HEAD_IDLE_AFTER_SPIT 能受伤（“僵王博士只有在低头状态下才会受到攻击”）。
const STEP_X0 = 24 + 2 * 82, SWEEP = 16 * 82, HEAD_X = 1340;
const sweepAt = (x, t0, t1) => {           // [t0, t1) 里音波扫过 x 的时刻（MUTE 窗口里没有音波）
  const out = [], ph = (x - STEP_X0) / SWEEP;
  for (let b = Math.floor((t0 - PRE) / BAR) - 1; PRE + b * BAR < t1 + BAR; b++) {
    const tt = PRE + (b + ph) * BAR;
    if (tt >= t0 && tt < t1 && !MUTE.some((m) => tt >= T(m) && tt < T(m + 1))) out.push(tt);
  }
  return out;
};
// 低头一次的各段（游戏 12 fps；低头前后的待机按片子节奏缩短：游戏里是 5 秒、3 秒）
const HEAD = { enter: 57 / 12, idle1: 1.0, spit: 40 / 12, idle2: 1.33, leave: 45 / 12, contact: 0.42 * 40 / 12 };
const head = (w, r, ball, row, extra = {}) => {
  const t = T(w, r), down = t + HEAD.enter, spit = down + HEAD.idle1, up = spit + HEAD.spit + HEAD.idle2;
  return { t, down, spit, contact: spit + HEAD.contact, up, end: up + HEAD.leave, ball, row, ...extra };
};
// 三次，间隔 7 个窗口（用户 11-15：两次吐球间隔太短）；每次一行，三行都不同，同一行不会先后来两种球
const heads = [
  head(R(8), 8, 'fire', 'piano'),
  head(R(15), 8, 'ice', 'bass'),
  // 最后一次：专辑 A4 放完的那一刻音波最后一次打到头，僵王倒下（BossStartDeath）
  head(R(22), 8, 'fire', 'gtr', { last: true }),
];
const FADE_END = T(ALBUM_END, 42);                 // 专辑结尾 9E 开头淡出 42 行（2.6 秒）
const FREEZE_S = 5;                                // 寒冰菇冻住僵王的秒数（游戏 4–6 秒）
for (const h of heads) {
  if (h.last) h.up = h.end = Infinity;          // 最后一次不再抬头：打完直接倒下
  // 球：吐出来（anim_form）后往左滚；寒冰菇（火球）/ 火爆辣椒（冰球，必须种在球那一行）在吐出后 1.2 秒落下种上，再过 0.6 秒生效
  h.plant = h.contact + 1.2; h.counter = h.ball === 'fire' ? 'ice' : 'jalapeno'; h.kill = h.plant + (h.ball === 'fire' ? 0.6 : 0.9);
  // 寒冰菇连僵王一起冻住（Plant::IceZombies → Zombie::HitIceTrap：mIceTrapCounter 400–600 厘秒，动画停住、身上发蓝；ApplyChill 发蓝到 10 秒）。
  // 冻住时它还低着头（低头那几段都能挨打），所以抬头往后推 FREEZE_S 秒
  h.up0 = h.up;
  if (h.counter === 'ice') { h.freeze = [h.kill, h.kill + FREEZE_S]; h.chillEnd = h.kill + 10; h.up += FREEZE_S; h.end += FREEZE_S; }
  const until = h.last ? FADE_END : h.up;          // 最后一次：专辑淡出放完前的音波都算
  h.hits = sweepAt(HEAD_X, h.down, until);
}
// 放僵尸：手在 anim_spawn 第 9 帧落到行上（源码 BossSpawnContact：僵主放在 mPosX = 600，画面 x = 600 × 2 + 240），然后往左走；
// 音波扫到它就倒下（这一期不种植物，全靠音波）
const SPAWN_ROWS = ['synth', 'gtr', 'piano', 'strings', 'rev', 'bass'];
// 六只放在六个不同的行（用户 11-15：不要一直在一个轨道放），都避开低头的时段
const spawns = [
  { t: T(R(6), 40), row: 'synth', kind: 'normal' },
  { t: T(R(7), 8), row: 'rev', kind: 'normal' },
  { t: T(R(13), 8), row: 'strings', kind: 'cone' },          // 第一次低头被冻住、抬头晚 5 秒，往后挪
  { t: T(R(13), 56), row: 'gtr', kind: 'cone' },
  { t: T(R(19), 8), row: 'bass', kind: 'bucket' },
  { t: T(R(20), 8), row: 'piano', kind: 'bucket' },
];
const waveX = (t) => STEP_X0 + SWEEP * (((((t - PRE) / BAR) % 1) + 1) % 1);
for (const z of spawns) {
  z.contact = z.t + 9 / 12; z.x0 = 600 * 2 + 240; z.v = 22;
  z.xAt = (t) => z.x0 - z.v * Math.max(0, t - z.contact);
  let t = z.contact + 1.0;          // 落地先走一小会儿，下一次音波扫过来才倒
  while (!(waveX(t) >= z.xAt(t) - 20 && waveX(t - 1 / 240) < z.xAt(t) - 20) || MUTE.some((m) => t >= T(m) && t < T(m + 1))) t += 1 / 240;
  z.die = t;
}
const last = heads[heads.length - 1];
const DEATH = FADE_END + 0.15;                     // 音乐放完才倒下（用户 11-15）；最后一下音波在淡出里
const HITS = heads.flatMap((h) => h.hits);
export const 战斗 = {
  STEP_X0, SWEEP, HEAD_X, HEAD,
  melons: [4, 5, 6, 7, 8, 9].map((w) => T(w, 8)),     // 叠层时每个窗口种一个（第 4–9 窗口，军鼓、底鼓两行第 8–10 步没有音符）
  rvLand: T(RV_MUTE),
  // 放僵尸：anim_spawn_N（源码 BossSpawnAttack 按行选 1–5，12 fps，21 帧）。种类照 BossSpawnContact：先普通，再路障、铁桶
  spawns, SPAWN_ROWS,
  heads, hits: HITS, death: DEATH,
  // 死：BossStartDeath 收头（anim_head_leave 24 fps）+ 大爆炸 + SOUND_BOSSEXPLOSION + FOLEY_GARGANTUDEATH，
  // 然后 anim_death 18 fps（107 帧），播到这些进度各炸一下（Zombie::UpdateDeath 里 ZOMBIE_BOSS 那 13 个 timed event）
  deathLeave: 45 / 24, deathAnim: 107 / 18,
  booms: [0.1, 0.12, 0.15, 0.19, 0.2, 0.26, 0.3, 0.4, 0.42, 0.5, 0.58, 0.61, 0.71],
  hp: 40000, dmg: 40000 / HITS.length,     // 每下扣的血让最后一下正好打完（冒险模式 40000 点：Zombie.cpp ZOMBIE_BOSS）
};
// 散架以后：掉通关奖励（Zombie::DropLoot：冒险 5-10 第一次通关掉银向日葵奖杯 COIN_AWARD_SILVER_SUNFLOWER，
// COIN_MOTION_FROM_BOSS 从 (750,130) 抛出）→ 捡起：飞到画面中间放大两倍（Coin::UpdateCollected）→ Board::FadeOutLevel：
// 第 50 关放 FOLEY_FINAL_FANFARE（finalfanfare.ogg 6.3 秒，别的关是 winmusic）→ 片尾
{
  const drop = 战斗.death + 战斗.deathLeave + 战斗.deathAnim - 0.4;
  战斗.award = { drop, land: drop + 0.75, collect: drop + 2.4, fanfare: 6.26 };
}
export const 僵王战 = 'fight.js';

// ---------------------------------------------------------------- 字幕（出处见 设计与计划.md「字幕依据」）
const F_ = 战斗;
export const CAPTIONS = [
  { t0: T(0, -8), t1: T(2), kind: 'title', text: 'Brainiac Maniac', sub: '植物大战僵尸 · 僵王博士关卡BGM', hook: '20个声道，一个都没闲着' },
  { t0: T(2), t1: T(4), text: '这是冒险模式的最后一关', sub: '第50关（5-10），夜里的屋顶' },
  { t0: T(4), t1: T(5), layer: 'hat', text: '激光：每拍4格响3格', sub: '乐器名就叫“laser crabs”' },
  { t0: T(5), t1: T(6), layer: 'kick', text: '底鼓：每小节3下，只有第1下在拍上' },
  { t0: T(6), t1: T(7), layer: 'snare', text: '军鼓：一小节两种声音', sub: '先一下“laser dabs”，再两下“industrial snare”' },
  { t0: T(7), t1: T(9), layer: 'bass', text: '贝斯：一小节只弹一两个音' },
  { t0: T(9), t1: T(10), layer: 'rev', text: '反向镲：16秒才响1下', sub: '乐器名就叫“reverse cymbal”' },
  { t0: T(10), t1: T(11), text: '一车下去，六个瓜全扁了', sub: '房车砸中2行×3列，格子里的植物全部压扁' },
  { t0: T(11), t1: T(12), text: '游戏里，这首不“加鼓”', sub: '别的关僵尸≥10只才加鼓，这首鼓一直都在' },
  { t0: T(12), t1: T(13), layer: 'strings', text: '弦乐：轻轻垫在下面' },
  { t0: T(13), t1: T(14), layer: 'piano', text: '钢琴：同一句连弹好几遍', sub: 'C、F、G、B♭四个音来回' },
  { t0: T(14), t1: T(15), layer: 'gtr', text: '吉他：一个音连着扫好几下', sub: '每半小节换一个音' },
  { t0: T(15), t1: T(17), layer: 'synth', text: '合成器：就是这首歌的旋律', sub: '乐器名叫“Analog Power”' },
  { t0: T(17), t1: T(19), kind: 'full', text: '20个声道，全部归位' },
  { t0: T(19), t1: T(21), text: '从上往下，一层层退场', sub: '旋律先走，激光最后' },
  // 重放（专辑顺序）。僵王战的说明是用户要的（11-15）；音乐的照规矩讲前面没讲到的
  { t0: T(R(0)), t1: T(R(1)), text: '照原声专辑，从头放一遍', sub: '开头只有钢琴和吉他' },
  { t0: T(R(1)), t1: T(R(2)), layer: 'synth', text: '合成器：旋律在这里第一次出现' },
  { t0: T(R(2)), t1: T(R(3)), text: '鼓和贝斯，第5小节一起进来' },
  { t0: T(R(3)), t1: T(R(6), 40), layer: 'synth', text: '合成器：几乎都在E♭、F、G上' },
  { t0: T(R(6), 40), t1: T(R(8)), text: '僵王会亲手往场上放僵尸', sub: '先普通，再路障、铁桶' },
  { t0: T(R(8)), t1: F_.heads[0].down, layer: 'synth', text: '合成器：这8小节换成风琴', sub: '乐器名“organc4”' },
  { t0: F_.heads[0].down, t1: F_.heads[0].spit + 4 / 12, text: '它低头了', sub: '只有低头的时候，音波才打得到它' },
  { t0: F_.heads[0].spit + 4 / 12, t1: F_.heads[0].kill, text: '眼睛一红，吐火球，种寒冰菇', sub: '寒冰菇灭火球，辣椒化冰球，反过来不管用' },
  { t0: F_.heads[0].kill, t1: T(R(12)), text: '寒冰菇连僵王也冻住了', sub: '冻住这几秒，它的头一直低着' },
  { t0: T(R(12)), t1: T(R(16)), layer: 'piano', text: '钢琴：这4小节一个音都没有' },
  { t0: T(R(16)), t1: F_.heads[1].spit + 4 / 12, layer: 'synth', text: '合成器换成竖琴', sub: '军鼓换成拍手，激光换成踩镲' },
  { t0: F_.heads[1].spit + 4 / 12, t1: T(R(18)), text: '眼睛变蓝，吐冰球，种火爆辣椒', sub: '辣椒烧一整行，得种在冰球那一行' },
  { t0: T(R(18)), t1: T(R(20)), text: '它的头越打越烂', sub: '血掉到八成、一半，各换一张受伤的贴图' },
  { t0: T(R(20)), t1: T(R(21)), text: '这一段只有4秒', sub: '原曲里它就只有2小节' },
  { t0: T(R(21)), t1: T(R(23)), layer: 'synth', text: '合成器上叠了一层高八度', sub: '乐器名叫“SH-101 Bass”，弹的却是高音' },
  { t0: T(R(23)), t1: F_.death, text: '这就是片头那一段' },
  { t0: F_.death, t1: F_.award.drop, text: '僵王倒下', sub: '游戏里它一倒，背景音乐2秒淡出' },
  { t0: F_.award.drop, t1: F_.award.collect + 0.3, text: '通关奖励：银向日葵奖杯', sub: '第一次打通冒险模式掉这个，以后再打掉钱袋' },
  { t0: F_.award.collect + 0.3, t1: T(OUTRO, 30), text: '通关音乐只有这一关放', sub: '别的关放“winmusic”，最后一关放“finalfanfare”' },
];

// ---------------------------------------------------------------- 场景
// A2–A3（C0–D0）：合成器那行换成竖琴，军鼓换拍手，激光换踩镲（叠层段的退场 C0 C1、重放的 C0–D0）
const C_SPANS = [[T(19), T(21)], [T(R(16)), T(R(21))]];
export const 场景 = {
  map: 'boss',
  day: 'IMAGE_BACKGROUND5', night: 'IMAGE_BACKGROUND6BOSS',
  pot: true, cellW: 82,
  LAYER: {
    hat: { name: '激光', ch: 'CH 19', plant: 'Hypnoshroom', scale: 0.78, color: '#9dff5c', dx: 0, dy: 6, pad: 'hat', rename: C_SPANS.map(([a, b]) => [a, b, '踩镲']) },
    kick: { name: '底鼓', ch: 'CH 16–17', plant: 'DoomShroom', scale: 0.7, color: '#ff4f6d', dx: 0, dy: 10, pad: 'kick' },
    snare: { name: '军鼓', ch: 'CH 18', plant: 'Fumeshroom', scale: 0.76, color: '#ff9cf1', dx: -4, dy: 6, pad: 'snare', rename: C_SPANS.map(([a, b]) => [a, b, '拍手']) },
    rev: { name: '反向镲', ch: 'CH 16–18', plant: 'Iceshroom', scale: 0.74, color: '#c8f4ff', dx: 0, dy: 6, pad: 'ring', drum: true },
    bass: { name: '贝斯', ch: 'CH 7 9', plant: 'GloomShroom', scale: 0.7, color: '#b98cff', dx: 0, dy: 8, ins: [8] },
    strings: { name: '弦乐', ch: 'CH 6–16', plant: 'Magnetshroom', scale: 0.78, color: '#5cf2d6', dx: 0, dy: 6, ins: [5] },
    gtr: { name: '吉他', ch: 'CH 4–6', plant: 'ScaredyShroom', scale: 0.82, color: '#ffb347', dx: 0, dy: 4, ins: [73] },
    piano: { name: '钢琴', ch: 'CH 0–15', plant: 'Puffshroom', scale: 1.22, color: '#7bdcff', dx: 6, dy: 14, ins: [1] },
    synth: { name: '合成器', ch: 'CH 6–16', plant: 'SunShroom', anim: 'anim_bigidle', sleep: 'anim_bigsleep', scale: 0.9, color: '#ffe45c', dx: 0, dy: 6,
      ins: [74], sameIns: [75, 27],
      rename: [[T(R(8)), T(R(12)), '风琴'], ...C_SPANS.map(([a, b]) => [a, b, '竖琴'])] },
  },
  hatClosedIns: 32,
  cameraPulse: 'kick',
  OUTRO_SLEEP: { rev: 0, hat: 0, snare: 0, kick: 0, gtr: 0, bass: 0, strings: 0, synth: 0, piano: 0 },
};

export const 片尾 = ['Brainiac Maniac', '作曲 Laura Shigihara ·《植物大战僵尸》PopCap Games 2009', '音频取自游戏原文件 mainmusic.mo3 · 逐声道导出 · 音符未改动'];
export const 封面 = {
  time: [FINAL, 2.52],
  hx: 1010,
  h: [['僵王博士BGM', 112, '#b8f24a', 'g', 300], ['重置版', 80, '#ffffff', '', 420], ['拆成', 110, '#ffe45c', '', 550], ['20个声道', 140, '#ffe45c', '', 690], ['Brainiac Maniac', 56, '#fff3c4', 'latin', 860]],
  v: [['僵王博士BGM', 112, '#b8f24a', 'g', 170], ['重置版', 80, '#ffffff', '', 270], ['拆成20个声道', 130, '#ffe45c', '', 410], ['Brainiac Maniac', 58, '#fff3c4', 'latin', 540]],
};

// ---------------------------------------------------------------- 混音
const B = 僵王;
export const 混音 = {
  pre: 'H0',
  SECTIONS: [
    // 窗口 2–3 安静段、10 砸车停顿都没声音（null 沿用上一段）
    { from: 0, to: 2, target: 0 }, { from: 2, to: 4, target: null }, { from: 4, to: 5, target: -10 }, { from: 5, to: 6, target: -8 }, { from: 6, to: 9, target: -6.5 },
    { from: 9, to: 10, target: -6 }, { from: 10, to: 11, target: null }, { from: 11, to: 12, target: -5 }, { from: 12, to: 13, target: -4.5 }, { from: 13, to: 14, target: -3.5 },
    { from: 14, to: 15, target: -2.5 }, { from: 15, to: 17, target: -2 }, { from: 17, to: 19, target: 0 },
    { from: 19, to: REPLAY_AT, target: null },
    { from: REPLAY_AT, to: R(2), target: -3 },
    { from: R(2), to: R(22), target: -1 }, { from: R(22), to: SEQ.length, target: -2 },   // 片头那一段最满，压一点免得限幅压太多
  ],
  DUCK_DB: -3.5, noDuck: ['rev'],
  target: -14, ceiling: -2.8,
  outroFade: [ALBUM_END, 0, ALBUM_END, 42],   // 专辑：A4 放完接 9E 开头，2.6 秒淡出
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
