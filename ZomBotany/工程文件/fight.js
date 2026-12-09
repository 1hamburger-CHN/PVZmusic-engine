// 僵王战（僵王重置期，只在重放段）。boss.js 在 episode 写了 僵王战 = 'fight.js' 时把僵王、植物、特效全交给这里画。
// 时刻全在 episode.js 的 僵王 / 战斗 里算好（混音的音效用同一套）。画面是 t 的纯函数；随机一律用 hash。
//   入场 anim_enter → idle（踩拍）→ 种六个西瓜 → anim_RV_1 砸车（2×3 压扁）→ 放僵尸 anim_spawn_N（音波扫过倒下）
//   → 低头 anim_head_enter / head_idle / head_attack_N / head_leave：吐火球、冰球，寒冰菇 / 火爆辣椒抵抗；低头时音波扫到头掉血
//   → 最后一下：收头 + 大爆炸 → anim_death（18 fps）+ 13 下小爆炸 → 片尾
// 僵王只画游戏里看得见的部分：游戏坐标 ×2，游戏右边对齐画面右边往左 80，y = 0 在画面上沿以上（boss.js 的 K、OX、OY）。
import { ReanimDef, drawReanim, getImage, reanimBounds } from '/引擎/画面/reanim.js';

const GAME = '/' + encodeURIComponent('游戏本体') + '/';
const DER = GAME + encodeURIComponent('_派生') + '/';
let K, OX, OY, B, F, EP;
const R = {};          // reanim 定义
const I = {};          // 图片
const D2R = Math.PI / 180;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const easeOutBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

export async function load(c, geo) {
  ({ K, OX, OY } = geo); EP = c.EP; B = EP.僵王; F = EP.战斗;
  const names = ['Zombie_Boss_driver', 'Zombie_boss_fireball', 'Zombie_boss_iceball', 'Jalapeno', 'Iceshroom', 'fire', 'Zombie'];
  await Promise.all(names.map(async (n) => { R[n] = await ReanimDef.load(n, DER + 'reanim/', GAME); }));
  for (const [k, id] of Object.entries({
    seeds: 'IMAGE_SEEDS', dirt: 'IMAGE_DIRTSMALL', head1: 'IMAGE_REANIM_ZOMBIE_BOSS_HEAD_DAMAGE1', head2: 'IMAGE_REANIM_ZOMBIE_BOSS_HEAD_DAMAGE2',
    zhead: 'particles/ZombieHead.png', boom1: 'particles/BossExplosion1.png', boom2: 'particles/BossExplosion2.png', boom3: 'particles/BossExplosion3.png',
    cone: 'IMAGE_REANIM_ZOMBIE_CONE1', bucket: 'IMAGE_REANIM_ZOMBIE_BUCKET1', icetrap: 'IMAGE_ICETRAP',
    eyeBlue: 'IMAGE_REANIM_ZOMBIE_BOSS_EYEGLOW_BLUE', mouthBlue: 'IMAGE_REANIM_ZOMBIE_BOSS_MOUTHGLOW_BLUE',
    eyeRed: 'IMAGE_REANIM_ZOMBIE_BOSS_EYEGLOW_RED', mouthRed: 'IMAGE_REANIM_ZOMBIE_BOSS_MOUTHGLOW_RED',
    trophy: 'IMAGE_SUNFLOWER_TROPHY', coinglow: 'IMAGE_REANIM_COINGLOW',
  })) I[k] = await getImage(id, GAME).catch(() => null);
}

export async function build(c) {
  const { S, A, LAYER, rowTop, ROW_H, STEP_X0, CELL_W } = c;
  const def = A.Zombie_boss, names = def.tracks.map((t) => t.name);
  S.ARM = new Set(names.filter((n) => n.startsWith('Boss_innerarm')));
  S.RV = new Set(names.filter((n) => n.startsWith('Boss_RV')));
  // 平时只画腿（游戏里身体在屏幕上沿以外；第 31 期用户：拼出来的上半身是空的、肩肘接口露馅）；放僵尸时加外侧手臂，低头和死的时候整只画
  S.LEGS = new Set(names.filter((n) => ['Boss_innerleg', 'Boss_outerleg', 'Boss_body2'].some((p) => n.startsWith(p))));
  S.OUTERARM = new Set(names.filter((n) => /^Boss[_-]outerarm/.test(n)));
  // 司机（Zombie_Boss_driver）挂在 Boss_head2 上（源码 BossSetupReanim：AttachReanim(…, 28, -84)，放大 1.2）：按绘制顺序把身体拆成两半，司机夹在中间
  const order = def.drawTracks.map((t) => t.name), hi = order.indexOf('Boss_head2');
  S.BODY_A = new Set(order.slice(0, hi + 1).filter((n) => !S.ARM.has(n) && !S.RV.has(n)));
  S.BODY_B = new Set(order.slice(hi + 1).filter((n) => !S.ARM.has(n) && !S.RV.has(n)));
  if (I.head1) def.images.set('BOSS_HEAD_D1', I.head1);
  if (I.head2) def.images.set('BOSS_HEAD_D2', I.head2);
  // 吐冰球时眼睛和嘴的红光换成蓝光（源码 Zombie::BossHeadSpit：mIsFireBall 为假时 SetImageOverride("Boss_eyeglow_red", EYEGLOW_BLUE)）
  if (I.eyeBlue) def.images.set('BOSS_EYE_BLUE', I.eyeBlue);
  if (I.mouthBlue) def.images.set('BOSS_MOUTH_BLUE', I.mouthBlue);
  if (I.eyeRed) def.images.set('BOSS_EYE_RED', I.eyeRed);
  if (I.mouthRed) def.images.set('BOSS_MOUTH_RED', I.mouthRed);
  // 僵尸、球按行高定大小，落在行里（用户 11-15：球太小、僵尸太大，要落在轨道上）
  const zh = ZHIDE.normal, zdef = R.Zombie;
  S.zbb = reanimBounds({ ...zdef, range: zdef.range.bind(zdef), drawTracks: zdef.drawTracks.filter((t) => !zh.has(t.name)) }, 'anim_walk', 12, true);
  S.zs = 1.15;          // 第一版 1.7 被嫌太大；现在大约一行高，整只落在自己那一行里
  for (const n of ['Zombie_boss_fireball', 'Zombie_boss_iceball']) {
    const d = R[n], bb = reanimBounds(d, 'anim_role', 12, true);
    d.__bb = bb; d.__s = 0.5;        // 球比一行矮一点，整个落在这一行里（1.1 时占两行，看不出和辣椒同行）
  }

  // 六个瓜：军鼓、底鼓两行 × 第 8–10 步。重放前 6 个窗口这六格没有音符（底鼓只在第 1、4、11 步，军鼓只在第 3、5、13 步）
  const rows = (F.melonRows || ['snare', 'kick']).map((l) => LAYER[l].row).sort((a, b) => rowTop(a) - rowTop(b));
  S.melons = [];
  rows.forEach((r) => [7, 8, 9].forEach((st, si) => S.melons.push({ x: STEP_X0 + (st + 0.5) * CELL_W, y: rowTop(r) + ROW_H - 8, r, k: si - 1 })));
  S.melons.forEach((m, i) => { m.tp = F.melons[i]; });
  S.rv0 = F.rvLand - 24 / 16; S.rvHold = S.rv0 + 37 / 16; S.goneT = c.T(EP.RV_MUTE + 1) - 0.3;
  // 房车平移：第 25 帧的房车中心落在六格中间（游戏 DrawBossBackArm 按目标行列平移）
  const [s] = def.range('anim_RV_1');
  const Fr = def.tracks.find((t) => t.name === 'Boss_RV').frames[s + 25];
  const w = 299, h = 170;
  const a = Math.cos(Fr.kx * D2R) * Fr.sx, b = Math.sin(Fr.kx * D2R) * Fr.sx, cc = -Math.sin(Fr.ky * D2R) * Fr.sy, d = Math.cos(Fr.ky * D2R) * Fr.sy;
  const rvc = { x: Fr.x + a * w / 2 + cc * h / 2, y: Fr.y + b * w / 2 + d * h / 2 };
  S.arm = { dx: STEP_X0 + 8.5 * CELL_W - (rvc.x * K + OX), dy: rowTop(rows[1]) + 20 - (rvc.y * K + OY) };

  // 放僵尸：按手落下的高度挑 anim_spawn_1–5（第 9 帧手的 y：40 196 338 484 697）
  const HAND = [40, 196, 338, 484, 697];
  const pick = (y) => HAND.reduce((bi, v, i) => (Math.abs(v - y) < Math.abs(HAND[bi] - y) ? i : bi), 0) + 1;
  for (const z of F.spawns) { z.r = LAYER[z.row].row; z.anim = 'anim_spawn_' + pick(rowTop(z.r) - 10); z.y = rowTop(z.r) + ROW_H - 6; }
  for (const h of F.heads) {
    h.r = LAYER[h.row].row; h.anim = 'anim_head_attack_' + pick(rowTop(h.r) - 10); h.y = rowTop(h.r) + ROW_H - 4;
    h.px = STEP_X0 + 2.5 * CELL_W;          // 寒冰菇 / 辣椒种在这一行第 3 格
  }
  S.idle0 = c.T(0, 8);
}

// ---------------------------------------------------------------- 僵王的状态
function idleFrame(c, t) { const p = (t - c.T(0, 8)) / (c.BAR / 2); return (((p % 1) + 1) % 1) * 15; }
const loopF = (dt, fps, n) => (((dt * fps) % n) + n) % n;
function bossState(c, t) {
  const { S } = c;
  if (t < B.enter0) return null;
  if (t < B.enterEnd) return { anim: 'anim_enter', frame: Math.min(39, (t - B.enter0) * 12) };
  if (t >= F.death) {
    const d = t - F.death;
    if (d < F.deathLeave) return { anim: 'anim_head_leave', frame: Math.min(44, d * 24), head: true, dying: true };
    return { anim: 'anim_death', frame: Math.min(106, (d - F.deathLeave) * 18), dying: true, dead: true };
  }
  if (t >= S.rv0 && t < S.rvHold) return { anim: 'anim_RV_1', frame: Math.min(37, (t - S.rv0) * 16), rv: true };
  for (const h of F.heads) {
    if (t < h.t || t >= h.end) continue;
    // 寒冰菇冻住：这几秒动画停在冻住那一帧，之后接着播（抬头整体晚 FREEZE 秒）
    const fz = h.freeze, frozen = !!fz && t >= fz[0] && t < fz[1];
    const tt = fz && t >= fz[0] ? Math.max(fz[0], t - (fz[1] - fz[0])) : t;
    const ex = { head: true, h, tt, frozen, chill: !!fz && t >= fz[0] && t < h.chillEnd };
    if (tt < h.down) return { anim: 'anim_head_enter', frame: Math.min(56, (tt - h.t) * 12), ...ex };
    if (tt < h.spit) return { anim: 'anim_head_idle', frame: loopF(tt - h.down, 12, 17), loop: true, down: true, ...ex };
    if (tt < h.spit + F.HEAD.spit) return { anim: h.anim, frame: Math.min(39, (tt - h.spit) * 12), down: true, ...ex };
    if (tt < h.up0) return { anim: 'anim_head_idle', frame: loopF(tt - h.spit - F.HEAD.spit, 12, 17), loop: true, down: true, ...ex };
    return { anim: 'anim_head_leave', frame: Math.min(44, (tt - h.up0) * 12), ...ex };
  }
  for (const z of F.spawns) if (t >= z.t && t < z.t + 21 / 12) return { anim: z.anim, frame: Math.min(20, (t - z.t) * 12), spawn: true };
  return { anim: 'anim_idle', frame: idleFrame(c, t), loop: true };
}

// 一条轨在某帧的变换矩阵（和 reanim.js 的插值一样）
function trackMat(def, anim, frame, loop, name) {
  const [s, e] = def.range(anim), tr = def.tracks.find((x) => x.name === name);
  const ff = s + Math.min(frame, e - s); let f0 = Math.floor(ff), u = ff - f0, f1 = f0 + 1;
  if (f1 > e) { f1 = loop ? s : e; if (!loop) u = 0; }
  const A0 = tr.frames[f0], B0 = tr.frames[f1];
  if (!A0 || A0.f === -1) return null;
  const L = (k) => A0[k] + (B0[k] - A0[k]) * u;
  const kx = L('kx') * D2R, ky = L('ky') * D2R, sx = L('sx'), sy = L('sy');
  return [Math.cos(kx) * sx, Math.sin(kx) * sx, -Math.sin(ky) * sy, Math.cos(ky) * sy, L('x'), L('y')];
}

const hp = (t) => F.hp - F.dmg * F.hits.filter((x) => x <= t).length;
const lastHit = (t) => { let v = -1e9; for (const x of F.hits) if (x <= t) v = x; return v; };

function driverState(t, st) {
  if (st.dying) return ['anim_death', Math.min(85, (t - F.death) * 18), false];
  const dh = t - lastHit(t);
  if (dh >= 0 && dh < 12 / 17) return ['anim_damage', dh * 17, false];
  const h = st.h;
  if (h && t >= h.contact && t < h.up) return ['anim_laugh', loopF(t - h.contact, 18, 13), true];
  return ['anim_idle', loopF(t, 18, 15), true];
}

function drawBoss(c, t) {
  const { g, A, S } = c;
  const st = bossState(c, t);
  if (!st) return;
  const def = A.Zombie_boss, loop = !!st.loop;
  const hpNow = hp(t);
  let swap = hpNow < F.hp / 2 ? { Boss_head: 'BOSS_HEAD_D2' } : hpNow < F.hp * 0.8 ? { Boss_head: 'BOSS_HEAD_D1' } : undefined;
  // 照游戏：红光只在 head_attack 第 4–30 帧（吐球前后那一下）亮；冰球那次换成蓝光
  if (st.h && st.h.ball === 'ice') swap = { ...(swap || {}), Boss_eyeglow_red: 'BOSS_EYE_BLUE', Boss_mouthglow_red: 'BOSS_MOUTH_BLUE' };
  const dh = t - lastHit(t), flash = dh >= 0 && dh < 0.2 && st.down;
  g.save(); g.translate(OX, OY); g.scale(K, K);
  // 冻住 / 减速时发蓝（游戏：颜色乘 (75,75,255) 再叠一层加亮）
  const fl = [];
  if (st.chill) fl.push(st.frozen ? 'grayscale(0.4) sepia(1) hue-rotate(170deg) saturate(3.2) brightness(1.15)' : 'sepia(0.7) hue-rotate(170deg) saturate(2.2)');
  if (flash) fl.push(`brightness(${1 + 1.6 * (1 - dh / 0.2)})`);
  if (fl.length) g.filter = fl.join(' ');
  if (!st.head && !st.dying) {
    drawReanim(g, def, st.anim, 0, { frame: st.frame, loop, only: st.spawn ? new Set([...S.LEGS, ...S.OUTERARM]) : S.LEGS });
    g.restore();
    if (st.rv) drawRV(c, st);
    return;
  }
  drawReanim(g, def, st.anim, 0, { frame: st.frame, loop, only: S.BODY_A, swap });
  const m = trackMat(def, st.anim, st.frame, loop, 'Boss_head2');
  if (m) {
    const [an, fr, lp] = st.frozen ? driverState(st.h.freeze[0], st) : driverState(t, st);
    g.save(); g.transform(...m); g.translate(28, -84); g.scale(1.2, 1.2);
    drawReanim(g, R.Zombie_Boss_driver, an, 0, { frame: fr, loop: lp });
    g.restore();
  }
  drawReanim(g, def, st.anim, 0, { frame: st.frame, loop, only: S.BODY_B, swap });
  g.restore();
}
function drawRV(c, st) {
  const { g, A, S } = c, def = A.Zombie_boss;
  {
    const rvA = 1 - clamp((st.frame - 27) / 6);
    g.save(); g.translate(OX + S.arm.dx, OY + S.arm.dy); g.scale(K, K);
    if (rvA > 0) { g.save(); g.globalAlpha = rvA; drawReanim(g, def, 'anim_RV_1', 0, { frame: st.frame, loop: false, only: S.RV }); g.restore(); }
    drawReanim(g, def, 'anim_RV_1', 0, { frame: st.frame, loop: false, only: S.ARM });
    g.restore();
  }
}

// ---------------------------------------------------------------- 西瓜投手（照第 31 期）
function drawMelons(c, t) {
  const { g, A, S } = c;
  if (t > S.goneT + 0.3) return;
  const def = A.Melonpult, [s, e] = def.range('anim_idle'), n = e - s + 1;
  const d = t - F.rvLand;
  for (const m of [...S.melons].sort((a, b) => a.y - b.y)) {
    const dt = t - m.tp;
    if (dt < 0) continue;
    g.save(); g.translate(m.x, m.y);
    if (d >= 0) { const k = ease(clamp(d / 0.06)); g.scale(1 + 0.1 * k, 1 - 0.75 * k); g.globalAlpha = 1 - clamp((t - S.goneT) / 0.3); }
    else { const sc = 0.55 + 0.45 * easeOutBack(clamp(dt / 0.22)); g.scale(sc, sc); }
    g.save(); g.scale(0.82, 0.82); g.translate(-40, -62); drawReanim(g, A.Pot, 'anim_idle', 0, { frame: 0, loop: false }); g.restore();
    g.translate(0, -20); g.scale(0.88, 0.88); g.translate(-40, -78);
    const fr = d >= 0 ? 0 : ((((t - c.PRE) / (c.BAR / 2) + m.k * 0.21 + m.r * 0.13) % 1) + 1) % 1 * n;
    drawReanim(g, def, 'anim_idle', 0, { frame: fr });
    g.restore();
  }
}

// 种子包从上方落到格子里，落地一闪消失，溅土（游戏 Planting 粒子：dirtsmall）
function seedDrop(c, t, tp, x, y, art, i) {
  const { g, hash } = c;
  const dt = t - tp;
  if (dt < -0.6 || dt > 0.9) return;
  if (dt < 0) {
    const p = clamp((dt + 0.6) / 0.6), yy = y - 60 - 320 * (1 - p * p);
    g.save(); g.translate(x, yy); g.rotate((1 - p) * 0.5); g.scale(1.5, 1.5);
    g.drawImage(I.seeds, 0, 0, 50, 70, -25, -35, 50, 70);
    g.save(); g.translate(0, 8); g.scale(0.36, 0.36); art(g); g.restore();
    g.restore();
    return;
  }
  if (dt < 0.18) {
    const k = 1 - dt / 0.18;
    g.save(); g.globalCompositeOperation = 'lighter';
    const rg = g.createRadialGradient(x, y - 40, 0, x, y - 40, 90);
    rg.addColorStop(0, `rgba(255,255,230,${0.8 * k})`); rg.addColorStop(1, 'rgba(255,255,230,0)');
    g.fillStyle = rg; g.fillRect(x - 90, y - 130, 180, 180); g.restore();
  }
  for (let j = 0; j < 8; j++) {
    const ang = (110 + 140 * hash(j, i * 7 + 1)) * Math.PI / 180, sp = 300 + 200 * hash(j, i * 7 + 2);
    const dist = sp * (1 - Math.exp(-8 * dt)) / 8;
    const xx = x + Math.cos(ang) * dist, yy = y - 8 - Math.sin(ang) * dist * 0.6 + 400 * dt * dt;
    const al = clamp(1 - dt / 0.85);
    if (al <= 0) continue;
    g.save(); g.globalAlpha = al; g.translate(xx, yy); g.rotate(dt * (hash(j, 9) - 0.5) * 18);
    const s0 = 0.7 + 0.2 * hash(j, 3);
    g.drawImage(I.dirt, (j % 8) * 40, 0, 40, 40, -20 * s0, -20 * s0, 40 * s0, 40 * s0);
    g.restore();
  }
}
const melonArt = (c) => (g) => { g.translate(-40, -78); drawReanim(g, c.A.Melonpult, 'anim_idle', 0, { frame: 0, loop: false }); };
const plantArt = (name, anim) => (g) => { g.translate(-40, -60); drawReanim(g, R[name], anim, 0, { frame: 0, loop: false }); };

// ---------------------------------------------------------------- 僵尸
const Z_HIDE_BASE = ['Zombie_flaghand', 'Zombie_innerarm_screendoor', 'Zombie_innerarm_screendoor_hand', 'Zombie_outerarm_screendoor', 'anim_screendoor',
  'Zombie_duckytube', 'Zombie_whitewater', 'Zombie_whitewater2', 'anim_tongue'];
const ZHIDE = {
  normal: new Set([...Z_HIDE_BASE, 'anim_cone', 'anim_bucket']),
  cone: new Set([...Z_HIDE_BASE, 'anim_bucket', 'anim_hair']),
  bucket: new Set([...Z_HIDE_BASE, 'anim_cone', 'anim_hair']),
};
const HEADLESS = (k) => new Set([...ZHIDE[k], 'anim_head1', 'anim_head2', 'anim_hair', 'anim_cone', 'anim_bucket', 'Zombie_mustache', 'anim_tongue']);
function drawZombies(c, t) {
  const { g, S } = c, ZS = S.zs;
  for (const z of F.spawns) {
    const ap = t - z.contact;
    if (ap < 0 || t > z.die + 2.2) continue;
    const x = z.xAt(Math.min(t, z.die));
    const drop = ap < 0.22 ? -90 * (1 - ease(ap / 0.22)) : 0;     // 从手里掉到行上
    const zb = S.zbb;
    g.save(); g.translate(x, z.y + 22 + drop); g.scale(ZS, ZS); g.translate(-(zb.x0 + zb.w / 2), -zb.y1);   // 外框底下多出一截隐藏轨，补 22 让身子落在这一行中间
    if (t < z.die) {
      drawReanim(g, R.Zombie, 'anim_walk', ap + z.r * 0.37, { hide: ZHIDE[z.kind] });
    } else {
      const d = t - z.die;
      if (d < 0.18) g.filter = `brightness(${1 + 2 * (1 - d / 0.18)})`;
      g.globalAlpha = 1 - ease((d - 1.6) / 0.6);
      drawReanim(g, R.Zombie, 'anim_death', 0, { frame: Math.min(38, d * 24), loop: false, hide: HEADLESS(z.kind) });
    }
    g.restore();
    if (t >= z.die) {         // 头（和帽子）飞出去
      const d = t - z.die, hx = x + 10 + 120 * d, hy = z.y - 110 * ZS + (-260 * d + 700 * d * d);
      if (hy < z.y + 10 && I.zhead) {
        g.save(); g.globalAlpha = 1 - ease((d - 1.2) / 0.5); g.translate(hx, Math.min(hy, z.y - 20)); g.rotate(d * 6);
        g.drawImage(I.zhead, -I.zhead.width * 0.6, -I.zhead.height * 0.6, I.zhead.width * 1.2, I.zhead.height * 1.2);
        g.restore();
      }
    }
  }
}

// ---------------------------------------------------------------- 火球、冰球、寒冰菇、火爆辣椒
const BALL_V = 160, BALL_X0 = 455 * 2 + 240, BALL_S = 0.7;
function drawBalls(c, t) {
  const { g, ROW_H, CELL_W, STEP_X0, rowTop } = c;
  for (const h of F.heads) {
    // 寒冰菇 / 火爆辣椒（种在这一行第 3 格）
    if (t >= h.plant && t < h.kill + 1.2) {
      const dt = t - h.plant, sc = 0.55 + 0.45 * easeOutBack(clamp(dt / 0.22));
      g.save(); g.translate(h.px, h.y - 4); g.scale(sc * 0.9, sc * 0.9);
      if (h.counter === 'jalapeno') {
        if (t < h.kill) {
          const pre = h.kill - 13 / 12;                              // anim_explode 13 帧，最后一帧点燃
          const fr = t < pre ? null : (t - pre) * 12;
          g.translate(-40, -78);
          drawReanim(g, R.Jalapeno, fr === null ? 'anim_idle' : 'anim_explode', fr === null ? dt : 0, fr === null ? {} : { frame: Math.min(12, fr), loop: false });
        }
      } else if (t < h.kill + 0.15) {
        g.globalAlpha = 1 - clamp((t - h.kill) / 0.15);
        g.translate(-40, -70); drawReanim(g, R.Iceshroom, 'anim_idle', dt, {});
      }
      g.restore();
    }
    // 辣椒烧一整行（游戏 fire 动画一格一个）
    if (h.counter === 'jalapeno' && t >= h.kill && t < h.kill + 13 / 12) {
      const fr = (t - h.kill) * 12;
      for (let k = 0; k < 18; k++) {
        const x = 24 + 2 * CELL_W + (k - 0.5) * CELL_W;
        g.save(); g.translate(x, h.y + 6); g.scale(1.1, 1.1); g.translate(-40, -110);
        drawReanim(g, R.fire, 'anim_flame', 0, { frame: Math.min(12, fr + (k % 3) * 0.7), loop: false });
        g.restore();
      }
    }
    // 球：吐出来 anim_form（16 fps），然后 anim_role 一路往左滚（游戏 2 fps 播的滚动帧，这里按滚过的距离转）
    if (t >= h.contact && t < h.kill + 0.5) {
      const def = h.ball === 'fire' ? R.Zombie_boss_fireball : R.Zombie_boss_iceball;
      const dt = t - h.contact, formT = 16 / 16;
      const x = BALL_X0 - BALL_V * Math.max(0, Math.min(t, h.kill) - h.contact - formT);
      const fade = t < h.kill ? 1 : 1 - clamp((t - h.kill) / 0.5);
      const bb = def.__bb;
      g.save(); g.globalAlpha = fade; g.translate(x, c.rowMid(h.r)); g.scale(def.__s, def.__s); g.translate(-(bb.x0 + bb.w / 2), -(bb.y0 + bb.h / 2));
      if (t >= h.kill) {            // 被灭掉：火球冻住发白缩掉，冰球烧化发红缩掉
        const k = ease((t - h.kill) / 0.5), cx = bb.x0 + bb.w / 2, cy = bb.y0 + bb.h / 2; g.translate(cx, cy); g.scale(1 - 0.6 * k, 1 - 0.6 * k); g.translate(-cx, -cy);
        g.filter = h.ball === 'fire' ? 'saturate(0) brightness(1.8)' : 'sepia(1) saturate(4) hue-rotate(-30deg) brightness(1.3)';
      }
      if (dt < formT) drawReanim(g, def, 'anim_form', 0, { frame: dt * 16, loop: false });
      else drawReanim(g, def, 'anim_role', (dt - formT) * 2, {});
      g.restore();
    }
  }
}

// ---------------------------------------------------------------- 血条（右上，僵王腿那一块）
function drawHp(c, t) {
  const { g, GRID_TOP } = c;
  if (t < F.melons[0] - 1 || t > F.death + F.deathLeave + 1.5) return;
  const a = clamp((t - (F.melons[0] - 1)) / 0.6) * (1 - clamp((t - F.death - F.deathLeave) / 1.5));
  const x0 = 1540, y0 = GRID_TOP - 46, w = 340, h = 22;
  const v = Math.max(0, hp(t)) / F.hp, dh = t - lastHit(t);
  g.save(); g.globalAlpha = a;
  g.fillStyle = 'rgba(20,6,14,.78)'; g.fillRect(x0 - 4, y0 - 4, w + 8, h + 8);
  g.fillStyle = '#3a1020'; g.fillRect(x0, y0, w, h);
  g.fillStyle = dh >= 0 && dh < 0.25 ? '#fff6c0' : '#e8323c'; g.fillRect(x0, y0, w * v, h);
  g.strokeStyle = '#000'; g.lineWidth = 3; g.strokeRect(x0 - 4, y0 - 4, w + 8, h + 8);
  g.font = '34px "ZCOOL KuaiLe"'; g.textAlign = 'right'; g.textBaseline = 'middle';
  g.lineWidth = 6; g.strokeStyle = '#1a0610'; g.strokeText('僵王', x0 - 14, y0 + h / 2 + 2);
  g.fillStyle = '#ffe9e0'; g.fillText('僵王', x0 - 14, y0 + h / 2 + 2);
  g.restore();
}

// ---------------------------------------------------------------- 全屏效果
function drawScreenFx(c, t) {
  const { g, W, H, hash } = c;
  // 房车落地：游戏 ScreenFlash（小游戏获胜掉奖杯那一下）
  let d = t - F.rvLand;
  if (d >= 0 && d < 0.5) { g.fillStyle = `rgba(255,255,204,${0.5 * (1 - d / 0.5)})`; g.fillRect(-80, -80, W + 160, H + 160); }
  for (const h of F.heads) {
    d = t - h.kill;
    if (h.counter === 'ice' && d >= 0 && d < 0.8) {          // 寒冰菇：全屏冻一下（游戏 IceZombies 时整屏闪白蓝）
      g.fillStyle = `rgba(200,235,255,${0.55 * (1 - d / 0.8)})`; g.fillRect(-80, -80, W + 160, H + 160);
    }
  }
  // 死：大爆炸 + 13 下小爆炸（游戏 BossExplosion 粒子：700,150 和 600–750 × 50–300 里随机）
  const booms = [[F.death, 700, 150, 1.6]].concat(F.booms.map((f, i) => [F.death + F.deathLeave + f * F.deathAnim, 600 + 150 * hash(i, 41), 50 + 250 * hash(i, 43), 1]));
  booms.forEach(([tb, gx, gy, sz], i) => {
    const e = t - tb;
    if (e < 0 || e > 0.9) return;
    const im = [I.boom1, I.boom2, I.boom3][i % 3]; if (!im) return;
    const s = (1.2 + 1.8 * ease(e / 0.5)) * sz, x = gx * K + OX, y = gy * K + OY;
    g.save(); g.globalAlpha = 1 - ease((e - 0.3) / 0.6); g.globalCompositeOperation = 'lighter';
    g.translate(x, y); g.rotate(hash(i, 47) * 6.28); g.drawImage(im, -im.width * s / 2, -im.height * s / 2, im.width * s, im.height * s);
    g.restore();
  });
  d = t - F.death;
  if (d >= 0 && d < 0.6) { g.fillStyle = `rgba(255,240,200,${0.6 * (1 - d / 0.6)})`; g.fillRect(-80, -80, W + 160, H + 160); }
}

// ---------------------------------------------------------------- 接口（boss.js 调）
// 腿、瓜、僵尸、球都画在音符垫下面：音符一直看得见
export function under(c, t) {
  drawMelons(c, t);
  drawZombies(c, t);
  drawBalls(c, t);
  drawBoss(c, t);
}
export function over(c, t) {
  const { S } = c;
  S.melons.forEach((m, i) => seedDrop(c, t, m.tp, m.x, m.y, melonArt(c), i));
  F.heads.forEach((h, i) => seedDrop(c, t, h.plant, h.px, h.y, h.counter === 'ice' ? plantArt('Iceshroom', 'anim_idle') : plantArt('Jalapeno', 'anim_idle'), 20 + i));
  drawScreenFx(c, t);
  drawAward(c, t);
  // 开场：僵王走完以后“准备—放置—种植！”（StartReadySetPlant，12 fps，22 帧，屏幕中间）；重放前那一次由引擎的 READY 画
  const fr = (t - B.ready) * 12;
  if (B.ready !== undefined && fr >= 0 && fr <= 21.99 && c.A.StartReadySetPlant) {
    const { g, W, H } = c;
    g.save(); g.translate(W / 2, H / 2 + 20); g.scale(2.2, 2.2);
    drawReanim(g, c.A.StartReadySetPlant, undefined, 0, { frame: fr, loop: false });
    g.restore();
  }
}

// ---------------------------------------------------------------- 通关奖励：银向日葵奖杯（Coin.cpp：COIN_MOTION_FROM_BOSS 从 (750,130) 往左上抛出，
// 落在下面 40 处；身后 COINGLOW 光晕；捡起后 3.5 秒飞到 (400,200)、4 秒放大到 2 倍；FadeOutLevel 后画面慢慢变白）
function drawAward(c, t) {
  const { g, W, H } = c, A_ = F.award;
  if (!A_ || t < A_.drop || !I.trophy) return;
  const P = (gx, gy) => [gx * K + OX, gy * K + OY];
  let gx, gy, sc = 1;
  const d = t - A_.drop;
  const fly = Math.min(d, A_.land - A_.drop);
  if (t < A_.collect) {
    // 抛物线：每 1/100 秒 vx −3、vy −5、重力 0.09（落到起点下面 40）
    const n = fly * 100, vy0 = -5, gr = 0.09;
    const nl = (A_.land - A_.drop) * 100, gfix = (40 - vy0 * nl) / (0.5 * nl * nl);
    gx = 750 - 3 * n * 0.6; gy = 130 + vy0 * n + 0.5 * (gr && gfix) * n * n;
    if (t >= A_.land) gy += Math.sin((t - A_.land) * 3) * 3;
  } else {
    const e = t - A_.collect, x0 = 750 - 3 * (A_.land - A_.drop) * 100 * 0.6, y0 = 170;
    const k1 = ease(clamp(e / 3.5)), k2 = ease(clamp(e / 4));
    // 终点：游戏里是 (400,200)＝游戏画面正中；我们的画面比例不同，直接取成片画面正中（用户 11-20）
    const cx = (W / 2 - OX) / K, cy = (H / 2 - OY) / K;
    gx = x0 + (cx - x0) * (1 - Math.pow(1 - k1, 2)); gy = y0 + (cy - y0) * (1 - Math.pow(1 - k1, 2));
    sc = 1.01 + 0.99 * k2;
  }
  // FadeOutLevel：画面慢慢变白（奖杯画在白光上面）
  const ew = t - (A_.collect + 2.5);
  const endK = 1 - ease((t - c.T(EP.OUTRO, 30)) / 0.9);       // 片尾卡出来时白光退掉，不和片尾的暗底混成灰
  if (ew > 0) { g.save(); g.fillStyle = `rgba(255,255,255,${0.55 * ease(ew / 3) * endK})`; g.fillRect(-80, -80, W + 160, H + 160); g.restore(); }
  const [x, y] = P(gx, gy);
  const tw = I.trophy.width / 2, th = I.trophy.height, s = K * 0.6 * sc;
  g.save();
  if (I.coinglow && t < A_.collect + 0.5) {
    const ga = (t < A_.collect ? 1 : 1 - (t - A_.collect) / 0.5) * (0.75 + 0.25 * Math.sin(t * 6));
    const gs = K * sc * 1.6;
    g.globalAlpha = ga; g.globalCompositeOperation = 'lighter';
    g.drawImage(I.coinglow, x - I.coinglow.width * gs / 2, y - I.coinglow.height * gs / 2, I.coinglow.width * gs, I.coinglow.height * gs);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  const pop = d < 0.25 ? 0.4 + 0.6 * easeOutBack(d / 0.25) : 1;
  g.translate(x, y); g.scale(s * pop, s * pop);
  g.drawImage(I.trophy, 0, 0, tw, th, -tw / 2, -th / 2, tw, th);
  g.restore();
}
// 镜头：入场两步、房车落地、低头收头踩地、死亡爆炸，都是轻震
export function camera(c, t) {
  const shakes = [...B.steps.map((f) => [B.enter0 + f / 12, 9, 3]), [F.rvLand, 7, 9],
    ...F.heads.filter((h) => isFinite(h.up)).flatMap((h) => [0.48, 0.8].map((f) => [h.up + f * F.HEAD.leave, 6, 2])),
    [F.death, 12, 12], ...F.booms.map((f) => [F.death + F.deathLeave + f * F.deathAnim, 4, 4])];
  let sx = 0, sy = 0, z = 1;
  for (const [ts, ay, ax] of shakes) {
    const e = t - ts;
    if (e >= 0 && e < 0.4) { const k = Math.exp(-e * 10); sx += Math.sin(e * 60) * ax * k; sy += Math.cos(e * 55) * ay * k; z *= 1 + 0.015 * k; }
  }
  return { sx, sy, z };
}
