// 僵王博士（最终 Boss 关）：版式照屋顶（同一张 background6boss、花盆），换成 Boss 战的色调。
// 僵王只画游戏里看得见的部分：游戏画面上沿（y = 0）以上的身体从来不出现在屏幕里，所以这里也让 y = 0 落在画面上沿以上——
// 平时只有两条腿（源码 BossSetupReanim：Boss_innerleg / Boss_outerleg / Boss_body2 是腿的渲染组），
// 扔房车时多一只手臂和房车（Boss_innerarm / Boss_RV 是“后臂”渲染组，DrawBossBackArm 按目标格平移）。
// 开头：钩子里没有僵王 → 音乐停，安静一下 → anim_enter（12 fps，和游戏一样）从右边走进来，之后一直站在场上，
// 两脚落地各一声 FOLEY_THUMP + 轻震（源码 BossStompContact：ShakeBoard(1, 4) + FOLEY_THUMP）→ “准备—放置—种植！”
// → 每醒一层，种子包落下种一个西瓜投手 → 六个种齐，anim_RV_1（16 fps）把房车砸在 2×3 的瓜上 → 压扁（游戏：纵向压成 1/4）
// → 音乐停一个窗口，瓜消失后接着放。落地闪屏用游戏的 ScreenFlash 粒子（小游戏获胜掉奖杯时那一下）。
// 画面是 t 的纯函数；随机一律用 hash。
import roof from './roof.js';
import { drawClouds } from './roof.js';

// 游戏坐标 → 画面：film = game · K + (OX, OY)。游戏屏幕 800×600，僵王的腿伸到 x = 975、身体在 y < 0——游戏里右边和上面都被屏幕裁掉。
// 这里一样：游戏的右边 x = 800 对齐画面右边，y = 0 在画面上沿以上一点，所以只露出游戏里露出的那部分（腿、扔车时的手臂）
const K = 2, OX = 1920 - 800 * K - 80, OY = -10;     // 往左挪 80，多露一点腿（右边仍被画面裁掉）
const PLANT_LIFT = 20;                       // 植物往花盆里坐深一点（引擎默认抬 30）
// 六个瓜：军鼓、底鼓两行 × 第 8–10 步（从 0 数 7–9）。种瓜到砸车这段时间（窗口 4–9）这六格都没有音符：
// 底鼓只在第 1、4、11 步，军鼓只在第 3、5、13 步
const MELON_LAYERS = ['snare', 'kick'], MELON_STEPS = [7, 8, 9], MELON_LIFT = -20;
const RV_LAND_FRAME = 24;                    // anim_RV_1 落地帧（源码 timed event 0.65）

// 重置期（僵王重置）：episode 导出 僵王战 = 'fight.js'，僵王、植物、特效全交给那一期自己的模块画（时刻表在 episode 的 战斗 里），
// 这里只留网格、天空和花盆。没写的老一期（僵王博士）行为不变。
const EPNAME = new URLSearchParams(location.search).get('ep');
let FIGHT = null;

export default {
  reanims: ['Zombie_boss', 'Melonpult', 'StartReadySetPlant'],

  async load(c) {
    await roof.load(c);
    if (c.EP.僵王战) {
      FIGHT = await import(`/${encodeURIComponent(EPNAME)}/工程文件/${c.EP.僵王战}`);
      await FIGHT.load(c, { K, OX, OY });
    }
    c.A.seeds = await c.img('IMAGE_SEEDS');
    c.A.dirt = await c.img('IMAGE_DIRTSMALL');
  },

  async build(c) {
    const { S, T, A, ROW_H, CELL_W, STEP_X0, rowTop, LAYER } = c;
    await roof.build(c);
    // 瓦片一直铺到画面右边（僵王站在网格右边的屋顶上）
    const { buildGrid } = await import('./roof.js');
    const cols = Math.ceil((c.W - c.COL0_X) / CELL_W) + 1;
    S.day = buildGrid(c, A.day, true, cols);
    S.night = buildGrid(c, A.night, false, cols);
    for (const k of ['lit', 'dark']) {
      tint(c, S.night[k], 'saturate(0.22) brightness(0.95)', '#8fa4c8');
      tint(c, S.day[k], 'saturate(0.55)', '#d0d9e6');
    }
    buildBossSkies(c);
    if (FIGHT) { await FIGHT.build(c); return; }

    const def = A.Zombie_boss, names = def.tracks.map((t) => t.name);
    const pick = (...pre) => new Set(names.filter((n) => pre.some((p) => n.startsWith(p))));
    S.LEGS = pick('Boss_innerleg', 'Boss_outerleg', 'Boss_body2');
    S.ARM = pick('Boss_innerarm');
    S.RV = pick('Boss_RV');

    // 六个瓜：先种后排（上面一行）从左到右，再种前排
    S.melons = [];
    const rows = MELON_LAYERS.map((l) => LAYER[l].row).sort((a, b) => rowTop(a) - rowTop(b));
    rows.forEach((r, ri) => MELON_STEPS.forEach((st, si) => S.melons.push({
      x: STEP_X0 + (st + 0.5) * CELL_W, y: rowTop(r) + ROW_H - 8, r, k: si - 1, tp: T(4 + S.melons.length),
    })));
    S.melons.forEach((m, i) => { m.tp = T(4 + i); });

    // 时间
    // 入场的时间在 episode.js 的 僵王 里（混音的脚步音效也用它）
    const B = c.EP.僵王;
    S.enterEnd = B.enterEnd; S.enter0 = B.enter0;       // anim_enter 40 帧 12 fps，走完正好落在 idle 第 0 帧的拍点上
    S.steps = B.steps.map((f) => S.enter0 + f / 12);    // 两脚落地
    S.rspT = T(4) - 1.1;                                // “种植！”的声音落在钢琴进来的下拍上
    S.landT = T(10);                                    // 房车落地 = F1 最后一拍结束，音乐在这里停
    S.rv0 = S.landT - RV_LAND_FRAME / 16;               // = T(9, 40)，idle 正好在第 0 帧
    S.rvHold = T(10, 24);                               // 第 37 帧（手臂已经收出画面）停到下一个 idle 循环起点
    S.goneT = T(11) - 0.3;                              // 压扁的瓜消失；T(11) 音乐接着放

    // 手臂平移：让第 25 帧的房车中心落在六格中间（游戏里是 DrawBossBackArm 按目标行列平移）
    const [s] = def.range('anim_RV_1');
    const F = def.tracks.find((t) => t.name === 'Boss_RV').frames[s + 25];
    const D = Math.PI / 180, w = 299, h = 170;
    const a = Math.cos(F.kx * D) * F.sx, b = Math.sin(F.kx * D) * F.sx, cc = -Math.sin(F.ky * D) * F.sy, d = Math.cos(F.ky * D) * F.sy;
    const rvc = { x: F.x + a * w / 2 + cc * h / 2, y: F.y + b * w / 2 + d * h / 2 };
    const tx = STEP_X0 + (MELON_STEPS[1] + 0.5) * CELL_W, ty = rowTop(rows[1]) + 20;
    S.arm = { dx: tx - (rvc.x * K + OX), dy: ty - (rvc.y * K + OY) };
    const up = def.tracks.find((t) => t.name === 'Boss_innerarm_upper').frames;
    const lowest = Math.max(...up.slice(s, s + 38).map((f) => f.y));
    console.log(`[boss] 手臂平移 ${S.arm.dx.toFixed(0)},${S.arm.dy.toFixed(0)}；上臂图最低时左上角在画面 y=${(lowest * K + OY + S.arm.dy).toFixed(0)}`);
  },

  drawSky(c, t, nt) {
    const { g, S } = c;
    if (nt < 1) g.drawImage(S.daySky, 0, 0);
    if (nt > 0) { g.globalAlpha = nt; g.drawImage(S.nightSky, 0, 0); g.globalAlpha = 1; }
    g.globalAlpha = 0.55; drawClouds(c, t, Math.min(1, nt + 0.35)); g.globalAlpha = 1;
  },

  underPlant: roof.underPlant,
  plantLift: () => PLANT_LIFT,

  // 房车落地 ShakeBoard(1, 2)、入场踩地 ShakeBoard(1, 4)：都是很轻的一抖（踩地以竖向为主）
  camera(c, t) {
    if (FIGHT) return FIGHT.camera(c, t);
    const d = t - c.S.landT;
    if (d >= 0 && d < 0.4) {
      const k = Math.exp(-d * 9);
      return { sx: Math.sin(d * 63) * 9 * k, sy: Math.cos(d * 51) * 7 * k, z: 1 + 0.02 * k };
    }
    for (const ts of c.S.steps) {
      const e = t - ts;
      if (e >= 0 && e < 0.35) { const k = Math.exp(-e * 10); return { sx: Math.sin(e * 60) * 3 * k, sy: Math.cos(e * 55) * 9 * k, z: 1 + 0.015 * k }; }
    }
    return null;
  },

  // 腿、瓜、手臂和房车都画在音符垫下面：音符一直看得见
  afterGrid(c, t) {
    if (FIGHT) return FIGHT.under(c, t);
    drawBoss(c, t, 'legs');
    drawMelons(c, t);
    drawBoss(c, t, 'arm');
  },

  overlay(c, t) {
    if (FIGHT) return FIGHT.over(c, t);
    drawSeedPackets(c, t);
    drawReadySetPlant(c, t);
    drawScreenFlash(c, t);
  },
};

// ---------------------------------------------------------------- 僵王
// 踩拍的 idle：一个循环两拍，第 0 帧落在每拍对的第二拍上（这样入场结束、扔车开始和结束都接得上）
function idleFrame(c, t) {
  const p = (t - c.T(0, 8)) / (c.BAR / 2);
  return (((p % 1) + 1) % 1) * 15;
}
function bossState(c, t) {
  const { S } = c;
  if (t < S.enter0) return null;
  if (t < S.enterEnd) return ['anim_enter', Math.min(39, (t - S.enter0) * 12)];
  if (t >= S.rv0 && t < S.rvHold) return ['anim_RV_1', Math.min(37, (t - S.rv0) * 16)];
  return ['anim_idle', idleFrame(c, t)];
}
function drawBoss(c, t, part) {
  const { g, A, S, drawReanim } = c;
  const st = bossState(c, t);
  if (!st) return;
  const [anim, frame] = st;
  if (part === 'legs') {
    g.save(); g.translate(OX, OY); g.scale(K, K);
    drawReanim(g, A.Zombie_boss, anim, 0, { frame, loop: anim === 'anim_idle', only: S.LEGS });
    g.restore();
    return;
  }
  if (anim !== 'anim_RV_1') return;
  // 房车落地后翻滚出去：第 27–33 帧淡掉（游戏里它滚出屏幕左边，这里画面更宽，滚不出去）
  const rvA = 1 - c.clamp((frame - 27) / 6);
  g.save(); g.translate(OX + S.arm.dx, OY + S.arm.dy); g.scale(K, K);
  if (rvA > 0) { g.save(); g.globalAlpha = rvA; drawReanim(g, A.Zombie_boss, anim, 0, { frame, loop: false, only: S.RV }); g.restore(); }
  drawReanim(g, A.Zombie_boss, anim, 0, { frame, loop: false, only: S.ARM });
  g.restore();
}

// ---------------------------------------------------------------- 西瓜投手
function drawMelons(c, t) {
  const { g, A, S, drawReanim, clamp, ease } = c;
  if (t > S.goneT + 0.3) return;
  const def = A.Melonpult, [s, e] = def.range('anim_idle'), n = e - s + 1;
  const d = t - S.landT;
  for (const m of [...S.melons].sort((a, b) => a.y - b.y)) {
    const dt = t - m.tp;
    if (dt < 0) continue;
    g.save(); g.translate(m.x, m.y);
    if (d >= 0) {                                          // 游戏 Squish：纵向压成 1/4，5 秒后消失（这里停一个窗口）
      const k = ease(clamp(d / 0.06));
      g.scale(1 + 0.1 * k, 1 - 0.75 * k);
      g.globalAlpha = 1 - clamp((t - S.goneT) / 0.3);
    } else {                                               // 种下：从小弹到正常大小
      const p = c.clamp(dt / 0.22), sc = 0.55 + 0.45 * easeOutBack(p);
      g.scale(sc, sc);
    }
    g.save(); g.scale(0.82, 0.82); g.translate(-40, -62); drawReanim(g, A.Pot, 'anim_idle', 0, { frame: 0, loop: false }); g.restore();
    g.translate(0, MELON_LIFT); g.scale(0.88, 0.88); g.translate(-40, -78);
    const fr = d >= 0 ? 0 : ((((t - c.PRE) / (c.BAR / 2) + m.k * 0.21 + m.r * 0.13) % 1) + 1) % 1 * n;
    drawReanim(g, def, 'anim_idle', 0, { frame: fr });
    g.restore();
  }
}
function easeOutBack(x) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }

// 种子包（seeds.png 第 0 格 + 缩小的西瓜投手）从上方落到格子里，落地一闪消失，同时溅土（Planting 粒子：dirtsmall）
function drawSeedPackets(c, t) {
  const { g, A, S, drawReanim, clamp, hash } = c;
  S.melons.forEach((m, i) => {
    const dt = t - m.tp;
    if (dt < -0.6 || dt > 0.9) return;
    if (dt < 0) {
      const p = clamp((dt + 0.6) / 0.6), y = m.y - 60 - 320 * (1 - p * p);
      g.save(); g.translate(m.x, y); g.rotate((1 - p) * 0.5); g.scale(1.5, 1.5);
      g.drawImage(A.seeds, 0, 0, 50, 70, -25, -35, 50, 70);
      g.save(); g.translate(0, 8); g.scale(0.36, 0.36); g.translate(-40, -78);
      drawReanim(g, A.Melonpult, 'anim_idle', 0, { frame: 0, loop: false }); g.restore();
      g.restore();
      return;
    }
    if (dt < 0.18) {
      const k = 1 - dt / 0.18;
      g.save(); g.globalCompositeOperation = 'lighter';
      const rg = g.createRadialGradient(m.x, m.y - 40, 0, m.x, m.y - 40, 90);
      rg.addColorStop(0, `rgba(255,255,230,${0.8 * k})`); rg.addColorStop(1, 'rgba(255,255,230,0)');
      g.fillStyle = rg; g.fillRect(m.x - 90, m.y - 130, 180, 180); g.restore();
    }
    for (let j = 0; j < 8; j++) {
      const ang = (110 + 140 * hash(j, i * 7 + 1)) * Math.PI / 180, sp = 300 + 200 * hash(j, i * 7 + 2);
      const dist = sp * (1 - Math.exp(-8 * dt)) / 8;
      const x = m.x + Math.cos(ang) * dist, y = m.y - 8 - Math.sin(ang) * dist * 0.6 + 400 * dt * dt;
      const al = clamp(1 - dt / 0.85);
      if (al <= 0) continue;
      g.save(); g.globalAlpha = al; g.translate(x, y); g.rotate(dt * (hash(j, 9) - 0.5) * 18);
      const s0 = 0.7 + 0.2 * hash(j, 3);
      g.drawImage(A.dirt, (j % 8) * 40, 0, 40, 40, -20 * s0, -20 * s0, 40 * s0, 40 * s0);
      g.restore();
    }
  });
}

// 游戏的“准备—放置—种植！”（StartReadySetPlant，12 fps，22 帧），游戏里放在屏幕中间
function drawReadySetPlant(c, t) {
  const { g, A, S, W, H, drawReanim } = c;
  const fr = (t - S.rspT) * 12;
  if (fr < 0 || fr > 21.99) return;
  g.save(); g.translate(W / 2, H / 2 + 20); g.scale(2.2, 2.2);
  drawReanim(g, A.StartReadySetPlant, undefined, 0, { frame: fr, loop: false });
  g.restore();
}
// 游戏的 ScreenFlash 粒子：全屏 (1, 1, 0.8) 的白，透明度 0.5 → 0，0.5 秒（Challenge::SpawnLevelAward 掉奖杯时就是这一下）
function drawScreenFlash(c, t) {
  const { g, S, W, H } = c;
  const d = t - S.landT;
  if (d >= 0 && d < 0.5) { g.fillStyle = `rgba(255,255,204,${0.5 * (1 - d / 0.5)})`; g.fillRect(-80, -80, W + 160, H + 160); }
}

// ---------------------------------------------------------------- Boss 战色调
// 夜：近黑的紫红天空、红月；白天：阴天的冷灰蓝（和屋顶期的晴天、紫夜分开）
function buildBossSkies(c) {
  const { canvas, hash, W, H, GRID_TOP, S, A } = c;
  const day = canvas(), d = day.getContext('2d');
  let grd = d.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#46566e'); grd.addColorStop(0.25, '#7d8ea6'); grd.addColorStop(1, '#a9b6c6');
  d.fillStyle = grd; d.fillRect(0, 0, W, H);
  const night = canvas(), n = night.getContext('2d');
  grd = n.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#07030c'); grd.addColorStop(0.2, '#2a0a24'); grd.addColorStop(1, '#4a1430');
  n.fillStyle = grd; n.fillRect(0, 0, W, H);
  for (let i = 0; i < 140; i++) {
    const x = hash(i, 1) * W, y = hash(i, 2) * GRID_TOP * 1.1, r = 0.6 + 1.5 * hash(i, 3) ** 3;
    n.fillStyle = `rgba(255,235,235,${0.3 + 0.6 * hash(i, 4)})`; n.beginPath(); n.arc(x, y, r, 0, Math.PI * 2); n.fill();
  }
  // boss 关夜空里的月亮，染成血红
  const moon = canvas(190, 200), mg = moon.getContext('2d');
  mg.drawImage(A.night, 225, 75, 95, 100, 0, 0, 190, 200);
  mg.globalCompositeOperation = 'source-atop'; mg.fillStyle = 'rgba(255,60,40,.55)'; mg.fillRect(0, 0, 190, 200);
  const mask = mg.createRadialGradient(95, 100, 40, 95, 100, 95);
  mask.addColorStop(0, 'rgba(0,0,0,1)'); mask.addColorStop(1, 'rgba(0,0,0,0)');
  mg.globalCompositeOperation = 'destination-in'; mg.fillStyle = mask; mg.fillRect(0, 0, 190, 200);
  n.globalCompositeOperation = 'lighter'; n.drawImage(moon, 120, 8); n.globalCompositeOperation = 'source-over';
  S.daySky = day; S.nightSky = night;
}

function tint(c, cv, filter, mul) {
  const tmp = c.canvas(cv.width, cv.height), tg = tmp.getContext('2d');
  tg.filter = filter; tg.drawImage(cv, 0, 0); tg.filter = 'none';
  tg.globalCompositeOperation = 'multiply'; tg.fillStyle = mul; tg.fillRect(0, 0, cv.width, cv.height);
  tg.globalCompositeOperation = 'destination-in'; tg.drawImage(cv, 0, 0);   // 透明的地方保持透明
  const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(tmp, 0, 0);
}
