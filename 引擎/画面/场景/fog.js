import pool from './pool.js';
import { reanimBounds } from '../reanim.js';
// 浓雾（夜里的后院泳池 + 游戏的雾）。网格、水道、睡莲全用 pool.js；这里加两样：
// 1. 雾：整片是一张连续的雾（游戏的 IMAGE_FOG 云块按全网格铺，不按行各铺各的），行和行之间没有缝；慢慢往左漂。
//    整片都是夜里（场景.alwaysNight），植物一直醒着；哪一层没在响 = 那一行盖着雾。左边的乐器植物那两列永远不盖。
//    drop 时整片雾从屏幕右边推进来（云跟着一起平移，照原版开局）；之后云只慢慢往左漂。
//    哪行盖不盖由一张软遮罩决定：每行一条，左沿起伏、从淡到浓，上下沿是一串小云团鼓出来——
//    灯亮时这一行的前沿往右退散出画，灯灭（退场、片尾）前沿再从右边涌回来。
//    用户 11-12：雾不能有缝、不像一条条卫生纸、退了不留痕迹、没有黑边；第二版被说“特别不自然”（平的一张纸、直线切边）→
//    现在云块保留原图明暗（暗处蓝灰、亮处近白）、前沿和上下沿都是软的云边。
// 2. 路灯花：每行在植物和音符格之间的那一窄列（场景.lampW）。醒来时种子包落下种上，灯一亮推走自己那一行的雾
//    （只照自己那一行，用户 11-12 定）。水道里垫睡莲（比乐器植物那边小一号，用户说这样挺可爱，不改）。
// 一层“亮没亮”直接读引擎的 awake(l, t)；切换的时刻在 build 时按 1/60 秒扫一遍记下来，动画从切换时刻算。
const FOG_TILE = 210, FOG_TH = 190;
const IN_DROP = 1.8, OUT_ON = 1.1, IN_OFF = 1.4;   // 开局推进来 / 灯亮退出去 / 灯灭涌回来用的秒数
const PACKET = 0.6;                                // 种子包下落用的秒数
const SHADE = [126, 133, 170], HI = [212, 217, 238]; // 云块暗处（蓝灰）/ 亮处（近白），夜里的雾
const BASE = 'rgba(176,182,212,0.6)';             // 云块底下垫一层，保证没有缝
const MS = 4, PAD = 24, EXT = 260;  // EXT：雾层往右多画一截（镜头轻微拉远时右边不露底）                            // 遮罩按 1/4 分辨率画再放大（边自然变软）；雾层上下多留一点给云边
const FRONT = 90;                                  // 雾的前沿从淡到浓的宽度

export default {
  reanims: [...pool.reanims, 'Plantern'],
  async load(c) {
    await pool.load(c);
    c.A.fog = await c.img('IMAGE_FOG');
    c.A.seeds = c.A.seeds || await c.img('IMAGE_SEEDS');
  },

  async build(c) {
    await pool.build(c);
    const { T, DROP, LAYER_ORDER, DURATION, canvas, W, GRID_TOP, GRID_BOTTOM } = c;
    c.S.toggles = {};
    for (const l of LAYER_ORDER) {
      const arr = []; let prev = null;
      for (let t = 0; t <= DURATION; t += 1 / 60) {
        const on = t < T(DROP) ? false : c.awake(l, t);
        if (on !== prev) { arr.push([t, on]); prev = on; }
      }
      c.S.toggles[l] = arr;
    }
    // 云块：原图的灰度明暗保留，映射到“暗处蓝灰 → 亮处近白”，透明度用原图的云形（不出黑边，也不是一张平纸）
    const tc = canvas(FOG_TILE * 8, FOG_TH), tg = tc.getContext('2d');
    tg.drawImage(c.A.fog, 0, 0, FOG_TILE * 8, FOG_TH);
    const id = tg.getImageData(0, 0, tc.width, tc.height), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const L = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
      const k = Math.min(1, Math.max(0, (L - 0.35) / 0.6));
      for (let ch = 0; ch < 3; ch++) d[i + ch] = SHADE[ch] + (HI[ch] - SHADE[ch]) * k;
    }
    tg.putImageData(id, 0, 0);
    c.S.fogTiles = tc;
    const FH = GRID_BOTTOM - GRID_TOP + 2 * PAD;
    c.S.fogBuf = canvas(W + EXT, FH);
    c.S.maskA = canvas(Math.ceil((W + EXT) / MS), Math.ceil(FH / MS));
    c.S.maskB = canvas(Math.ceil((W + EXT) / MS), Math.ceil(FH / MS));
    c.S.lampBox = reanimBounds(c.A.Plantern, 'anim_idle', 24, true);
  },

  drawSky: pool.drawSky,
  underPlant: pool.underPlant,
  plantLift: pool.plantLift,
  afterGrid: pool.afterGrid,

  overlay(c, t) {
    drawFog(c, t);
    for (const l of c.LAYER_ORDER) drawLamp(c, l, t);
  },
};

function lastToggle(c, l, t) {
  const arr = c.S.toggles[l]; let k = -1;
  for (let i = 0; i < arr.length && arr[i][0] <= t; i++) k = i;
  return k < 0 ? [0, false] : arr[k];
}
const fogLeft = (c) => c.COL0_X + 2 * c.CELL_W - 4;   // 雾的最左边：路灯花那一列的左沿

// 这一行的雾往右平移了多少（0 = 整行盖满；≥ far = 全推出画面）
function fogShift(c, l, t) {
  const { T, DROP, clamp, ease } = c;
  const far = c.W - fogLeft(c) + 320;
  if (t < T(DROP)) return far;                       // 钩子：雾还没来
  const [tt, on] = lastToggle(c, l, t), dt = t - tt;
  if (on) {
    if (tt <= T(DROP) + 0.02) return far;            // 第一层：雾推进来时它的灯已经亮着
    const p = clamp((dt + 0.05) / OUT_ON);
    return far * p * p * (3 - 2 * p);                // 灯亮：雾往右退散，慢起慢停
  }
  // 灯灭 / 开局：从右边推进来，先快后慢停住
  const p = tt <= T(DROP) + 0.02 ? clamp((t - T(DROP)) / IN_DROP) : clamp(dt / IN_OFF);
  return far * (1 - ease(p));
}

// 整片雾一层画完：先画一张连续的云（全网格一张，云块重叠、带原图明暗），再用一张软遮罩决定哪儿露出来。
// 遮罩每行一条，左沿是起伏的软前沿（不是一刀切的直线），上下沿是一串小云团鼓出来的边；遮罩放大时自然变软。
// 所以相邻两行都盖着时连成一片；一行退开时，前沿像一团雾往右散，不是一条纸被抽走。
function lump(y, t, r) {
  return 30 + 20 * Math.sin(y * 0.031 + t * 0.45 + r * 1.7) + 9 * Math.sin(y * 0.067 - t * 0.6 + r * 0.9);
}
function drawFog(c, t) {
  const { g, S, LAYER, LAYER_ORDER, ROW_H, rowTop, GRID_TOP, T, DROP, clamp, ease, hash } = c;
  const W = c.W + EXT, fl = fogLeft(c), far = c.W - fl + 320;
  const fronts = [];
  let minX = Infinity;
  for (const l of LAYER_ORDER) {
    const x0 = fl + fogShift(c, l, t);
    if (x0 < W + 40) { fronts.push([LAYER[l].row, x0]); minX = Math.min(minX, x0); }
  }
  if (!fronts.length) return;
  const Y0 = GRID_TOP - PAD;
  // 开局整片从右边推进来：云的内容跟着一起平移（之后不再整体动，只慢慢往左漂）
  const pin = t < T(DROP) ? far : far * (1 - ease(clamp((t - T(DROP)) / IN_DROP)));
  // ---- 云
  const b = S.fogBuf, bg = b.getContext('2d');
  bg.setTransform(1, 0, 0, 1, 0, 0); bg.globalCompositeOperation = 'source-over'; bg.globalAlpha = 1; bg.filter = 'none';
  bg.clearRect(0, 0, b.width, b.height);
  const xL = Math.max(0, minX - 40);
  bg.fillStyle = BASE; bg.fillRect(xL, 0, W - xL, b.height);
  const SX = 118, SY = 70, drift = t * 9;
  const i0 = Math.floor((xL - 160 - pin + drift) / SX) - 1;
  for (let j = -2; j * SY < b.height + 120; j++) {
    for (let i = i0; ; i++) {
      const h1 = hash(i, j * 7 + 1), h2 = hash(i, j * 7 + 2), h3 = hash(i, j * 7 + 3), h4 = hash(i, j * 7 + 4);
      const cx = i * SX + (j & 1) * SX / 2 + (h4 - 0.5) * 36 - drift + pin;
      if (cx > W + 160) break;
      if (cx < xL - 160) continue;
      const cy = j * SY + (h2 - 0.5) * 22 + 5 * Math.sin(t * 0.7 + i * 1.3 + j * 0.7);
      const s = (1.0 + 0.4 * h2) * (1 + 0.05 * Math.sin(t * 0.9 + h3 * 6.28));
      const w = FOG_TILE * s, h = FOG_TH * s * 0.6;
      bg.globalAlpha = 0.62 + 0.25 * h3;
      bg.drawImage(S.fogTiles, Math.floor(h1 * 8) * FOG_TILE, 0, FOG_TILE, FOG_TH, cx - w / 2, cy - h / 2, w, h);
    }
  }
  // ---- 遮罩（1/4 分辨率）
  const m = S.maskA, mg = m.getContext('2d');
  mg.setTransform(1, 0, 0, 1, 0, 0); mg.globalCompositeOperation = 'source-over'; mg.globalAlpha = 1; mg.filter = 'none';
  mg.clearRect(0, 0, m.width, m.height);
  mg.setTransform(1 / MS, 0, 0, 1 / MS, 0, 0);
  for (const [r, x0] of fronts) {
    const top = rowTop(r) - Y0;
    // 起伏的前沿：一条条扫描线，每条的起点按 lump 摆，前 FRONT 像素从淡到浓
    for (let y = top; y < top + ROW_H; y += MS) {
      const xf = x0 + lump(y + Y0, t, r);
      const gr = mg.createLinearGradient(xf, 0, xf + FRONT, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
      mg.fillStyle = gr; mg.fillRect(xf, y, FRONT, MS);
      mg.fillStyle = '#000'; mg.fillRect(xf + FRONT - 1, y, W - xf, MS);
    }
    // 上下沿：一串小云团往外鼓一点（最多鼓出 ~10 像素，不压到隔壁行的音符）
    mg.fillStyle = '#000';
    for (const edge of [top, top + ROW_H]) {
      for (let k = Math.floor((x0 + FRONT) / 30); k * 30 < W + 30; k++) {
        const hk = hash(k, r * 3 + (edge === top ? 1 : 2));
        const ex = k * 30 + (hk - 0.5) * 16 - (drift % 30);
        const er = 7 + 6 * hk + 2 * Math.sin(t * 0.8 + k);
        mg.beginPath(); mg.ellipse(ex, edge, er * 1.6, er, 0, 0, Math.PI * 2); mg.fill();
      }
    }
  }
  const m2 = S.maskB, m2g = m2.getContext('2d');
  m2g.setTransform(1, 0, 0, 1, 0, 0); m2g.clearRect(0, 0, m2.width, m2.height);
  m2g.filter = 'blur(2.4px)'; m2g.drawImage(m, 0, 0); m2g.filter = 'none';
  bg.globalAlpha = 1; bg.globalCompositeOperation = 'destination-in';
  bg.imageSmoothingEnabled = true; bg.imageSmoothingQuality = 'high';
  bg.drawImage(m2, 0, 0, m2.width * MS, m2.height * MS);
  bg.globalCompositeOperation = 'source-over';
  g.save(); g.globalAlpha = 0.97; g.drawImage(b, 0, Y0); g.restore();
}

// ---------------------------------------------------------------- 路灯花
function lampAnchor(c, l) {
  const { LAYER, COL0_X, CELL_W, LAMP_W, rowTop, ROW_H } = c;
  return { x: COL0_X + 2 * CELL_W + LAMP_W / 2, y: rowTop(LAYER[l].row) + ROW_H - 8 };
}
function drawLamp(c, l, t) {
  const { g, A, S, T, DROP, SC, LAYER, clamp, ease, hash } = c;
  if (t < T(DROP) - PACKET) return;
  const [tt, on] = lastToggle(c, l, t), dt = t - tt;
  const a = lampAnchor(c, l), water = (SC.water || []).includes(l);
  const next = S.toggles[l].find(([x, o]) => o && x > t);
  if (next && next[0] - t < PACKET) drawPacket(c, a, 1 - (next[0] - t) / PACKET);
  let alpha = on ? 1 : clamp(1 - dt / 0.6);
  if (!on && tt < T(DROP) + 0.02) alpha = 0;
  if (alpha <= 0) return;
  const pop = on && dt < 0.5 ? Math.sin(Math.PI * clamp(dt / 0.5)) * 0.22 : 0;
  const light = on ? ease(clamp((dt + 0.1) / 0.3)) : clamp(1 - dt / 0.35);
  g.save(); g.globalAlpha = alpha;
  if (water) {
    const lb = reanimBounds(A.Lilypad, 'anim_idle', 24), s = 0.7;
    g.save(); g.translate(a.x, a.y + 4); g.scale(s, s); g.translate(-(lb.x0 + lb.x1) / 2, -lb.y1);
    c.drawReanim(g, A.Lilypad, 'anim_idle', 0, { frame: 0, loop: false }); g.restore();
  }
  const b = S.lampBox, sc = 0.62 * (1 + pop), lift = water ? 14 : 0;
  g.save(); g.translate(a.x, a.y - lift); g.scale(sc, sc * (1 - pop * 0.3)); g.translate(-(b.x0 + b.x1) / 2, -b.y1);
  c.drawReanim(g, A.Plantern, 'anim_idle', t + LAYER[l].row * 0.41, { rate: 1 });
  g.restore();
  // 灯头一团暖光（不再沿行铺光，免得像雾退了留下一道痕迹）
  if (light > 0) {
    const hx = a.x, hy = a.y - lift - b.h * sc * 0.62, fl = 0.92 + 0.08 * Math.sin(t * 9 + LAYER[l].row) * hash(Math.floor(t * 6), LAYER[l].row);
    g.globalCompositeOperation = 'lighter';
    const rg = g.createRadialGradient(hx, hy, 0, hx, hy, 110);
    rg.addColorStop(0, `rgba(255,236,160,${0.5 * light * fl})`); rg.addColorStop(0.35, `rgba(255,200,110,${0.2 * light * fl})`); rg.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = rg; g.fillRect(hx - 110, hy - 110, 220, 220);
  }
  g.restore();
}
function drawPacket(c, a, p) {
  const { g, A, S } = c;
  const y = a.y - 50 - 300 * (1 - p * p), sc = 1.3;
  g.save(); g.translate(a.x, y); g.rotate((1 - p) * 0.5); g.scale(sc, sc);
  g.drawImage(A.seeds, 0, 0, 50, 70, -25, -35, 50, 70);
  const b = S.lampBox, k = Math.min(36 / b.w, 40 / b.h);
  g.save(); g.translate(0, 6); g.scale(k, k); g.translate(-(b.x0 + b.x1) / 2, -b.y1);
  c.drawReanim(g, A.Plantern, 'anim_idle', 0, { frame: 0, loop: false }); g.restore();
  g.restore();
}
