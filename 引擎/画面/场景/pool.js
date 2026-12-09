import { reanimBounds } from '../reanim.js';
// 后院泳池（白天 background3 / 夜晚 background4，几何相同）：
// 草地行按原图上半块草坪的 2×2 明暗棋盘取样（源格 80×85，左上角 (260, 85)）；
// 场景配置 water: [层名…] 指定哪几行是水道（必须相邻）——水面用 pool.jpg / pool_night.jpg 平铺，上下沿取原图的池边石沿，
// 水面上叠游戏的波光贴图 pool_caustic_effect 慢慢漂；水道里的陆地植物种在睡莲上（水生植物直接种在水里）。
// 网格上方是原图后院的木栅栏（只有一块，不用平铺）。
const SX0 = 260, SY0 = 85, SW = 80, SH = 85;           // 草坪格在原图里的位置（上半块 2 行）
const WX = 24, WY = 14, WW = 670, WH = 145;             // pool.jpg 里水面的范围（去掉黑描边和石沿）
const FENCE = [258, 0, 740, 82];                        // 原图栅栏 + 草坪上沿的草尖

export default {
  reanims: ['Lilypad'],
  async load(c) {
    c.A.day = await c.img(c.SC.day || 'IMAGE_BACKGROUND3');
    c.A.night = await c.img(c.SC.night || 'IMAGE_BACKGROUND4');
    c.A.poolDay = await c.img('IMAGE_POOL');
    c.A.poolNight = await c.img('IMAGE_POOL_NIGHT');
    c.A.caustic = await c.img('IMAGE_POOL_CAUSTIC_EFFECT');
    c.A.shadow = await c.img('IMAGE_PLANTSHADOW');
  },

  async build(c) {
    c.S.day = buildGrid(c, c.A.day, c.A.poolDay, true);
    c.S.night = buildGrid(c, c.A.night, c.A.poolNight, false);
    c.S.fenceDay = fence(c, c.A.day); c.S.fenceNight = fence(c, c.A.night);
    // 波光：256×256 的灰度图，平铺成一张大图，画的时候用 lighter 叠上去
    const { canvas } = c, cs = canvas(1024, 1024), cg = cs.getContext('2d');
    for (let y = 0; y < 1024; y += 256) for (let x = 0; x < 1024; x += 256) cg.drawImage(c.A.caustic, x, y);
    c.S.caustic = cs;
  },

  drawSky(c, t, nt) {
    const { g, S } = c;
    if (nt < 1) g.drawImage(S.fenceDay, 0, 0);
    if (nt > 0) { g.globalAlpha = nt; g.drawImage(S.fenceNight, 0, 0); g.globalAlpha = 1; }
  },

  // 水道：睡莲（本来就长在水里的海蘑菇、缠绕水草，以及睡莲自己除外）；草地上直接种，不画单独的影子图层。
  // 场景.ground 时植物的最低点放在 a.y - plantLift；睡莲也按包围盒放，最低点压进水面一点
  underPlant(c, l, a) {
    const { g, A } = c;
    if (isWater(c, l)) {
      if (!needsPad(c, l)) return;
      const b = padBox(c), s = PAD_S;
      g.save(); g.translate(a.x, a.y + 2); g.scale(s, s); g.translate(-(b.x0 + b.x1) / 2, -b.y1);
      c.drawReanim(g, A.Lilypad, 'anim_idle', 0, { frame: 0, loop: false });
      g.restore();
      return;
    }
  },
  // 种在睡莲上的植物：脚放在睡莲面中间（睡莲高度的 45%）；自己在水里的：最低点略沉进水里
  plantLift: (c, l) => isWater(c, l) ? (needsPad(c, l) ? padBox(c).h * PAD_S * 0.45 : -2) : 4,

  // 水面波光：两层反向慢漂，醒着的行亮、睡着的行暗
  afterGrid(c, t, nt) {
    const { g, S, LAYER, ROW_H, rowTop, COL0_X, GRID_W, awake } = c;
    for (const l of c.SC.water || []) {
      const y = rowTop(LAYER[l].row), on = awake(l, t) ? 1 : 0.35;
      g.save(); g.beginPath(); g.rect(COL0_X, y, GRID_W, ROW_H); g.clip();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = (0.13 - 0.05 * nt) * on;
      const ox = (t * 14) % 512, oy = (t * 6) % 512;
      g.drawImage(S.caustic, -ox, -oy - 300 + y * 0.3, 1024 * 2.2, 1024 * 2.2);
      g.globalAlpha = (0.09 - 0.03 * nt) * on;
      g.drawImage(S.caustic, -512 + ((t * 9) % 512), -200 - ((t * 5) % 512), 1024 * 2.2, 1024 * 2.2);
      g.restore();
    }
  },
};

function isWater(c, l) { return (c.SC.water || []).includes(l); }
const AQUATIC = new Set(['SeaShroom', 'Tanglekelp', 'Lilypad', 'Cattail']);   // 猫尾草自己的贴图带着睡莲（升级卡，替换睡莲），不另垫
function needsPad(c, l) { return !AQUATIC.has(c.LAYER[l].plant); }
const PAD_S = 0.95;
let PAD_BOX;
function padBox(c) { return PAD_BOX || (PAD_BOX = reanimBounds(c.A.Lilypad, 'anim_idle', 24)); }

function buildGrid(c, src, pool, isDay) {
  const { canvas, ROWS, CELL_W, COL0_X, ROW_H, STEP_X0, GRID_TOP, GRID_BOTTOM, rowTop, W, H, SC, LAYER } = c;
  const lit = canvas(), gl = lit.getContext('2d');
  gl.imageSmoothingQuality = 'high';
  const waterRows = (SC.water || []).map((l) => LAYER[l].row).sort((a, b) => a - b);
  const wr0 = waterRows[0], wr1 = waterRows[waterRows.length - 1];
  const k = CELL_W / SW, sh = Math.min(SH - 2, ROW_H / k);
  // 草地行
  for (let r = 0; r < ROWS; r++) {
    if (waterRows.includes(r)) continue;
    for (let col = 0; col < (c.LAMP_W ? Math.ceil((W - COL0_X) / CELL_W) + 1 : 18); col++) {
      const sr = (ROWS - 1 - r) % 2, sc = ((col - 2) % 8 + 8) % 8;
      const sx = SX0 + sc * SW, sy = SY0 + sr * SH + (SH - sh) / 2;
      const x = COL0_X + col * CELL_W, y = rowTop(r);
      gl.drawImage(src, sx, sy, SW, sh, x - 1, y - 1, CELL_W + 2, ROW_H + 2);
    }
  }
  // 水道：pool.jpg 的水面放大铺满水道
  let wTop = 0, wBot = 0;
  if (waterRows.length) {
    wTop = rowTop(wr1); wBot = rowTop(wr0) + ROW_H;
    // 整条水道只用一张水面横向拉满（不拼接，没有接缝）
    gl.drawImage(pool, WX, WY, WW, WH, 0, wTop, W, wBot - wTop);
  }
  // 标签列压暗
  for (let r = 0; r < ROWS; r++) {
    gl.fillStyle = waterRows.includes(r) ? (isDay ? 'rgba(4,20,40,.5)' : 'rgba(4,8,30,.5)') : (isDay ? 'rgba(20,30,6,.5)' : 'rgba(6,10,24,.5)');
    gl.fillRect(COL0_X, rowTop(r), CELL_W, ROW_H);
  }
  // 拍线
  gl.fillStyle = isDay ? 'rgba(10,30,4,.32)' : 'rgba(4,6,20,.4)';
  // 拍线只画在草地上，水面是一整块，不切开
  for (let r = 0; r < ROWS; r++) {
    if (waterRows.includes(r)) continue;
    for (let s = 0; s <= 16; s += 4) gl.fillRect(STEP_X0 + s * CELL_W - 3, rowTop(r), 6, ROW_H);
  }
  // 池边石沿：原图泳池上沿（草尖 + 石沿，y 258–278）和下沿（y 432–453），横向镜像交替铺
  if (waterRows.length) {
    const kk = 1.3, stripW = 640 * kk;
    const strip = (sy, shh, dy) => {
      for (let i = 0, x = -30; x < W; i++, x += stripW) {
        gl.save();
        if (i % 2) { gl.translate(x + stripW, 0); gl.scale(-1, 1); gl.drawImage(src, 300, sy, 640, shh, 0, dy, stripW, shh * kk); }
        else gl.drawImage(src, 300, sy, 640, shh, x, dy, stripW, shh * kk);
        gl.restore();
      }
    };
    strip(258, 20, wTop - 3 * kk);                         // 源 y 261 是草和石沿的分界，对齐水道上沿（只取草尖 + 石沿，不要内壁阴影）
    strip(433, 20, wBot - 14 * kk);                        // 源 y 447 是石沿和草的分界，对齐水道下沿
  }
  // 网格下沿：原图下半块草坪的最下面一条，压暗
  const by = GRID_BOTTOM, bh = H - GRID_BOTTOM;
  if (bh > 0) {
    gl.drawImage(src, 260, 560, 720, 40, 0, by, W, bh);
    gl.fillStyle = 'rgba(10,20,4,.45)'; gl.fillRect(0, by, W, bh);
  }
  // 夜里（叠层段）：没轮到的行就是原本的夜景，不额外压暗；轮到的行提亮。白天：所有行本来就亮着，暗版只在片尾天黑时过渡用
  if (!isDay && SC.flip) {
    const bright = canvas(), gb = bright.getContext('2d');
    gb.filter = 'brightness(1.45) saturate(1.15)'; gb.drawImage(lit, 0, 0); gb.filter = 'none';
    return { lit: bright, dark: lit };
  }
  if (SC.flip) return { lit, dark: lit };              // 翻转时白天所有行都亮着，行熄灯不另外压暗（不出现单独的阴影层）
  const dark = canvas(), gd = dark.getContext('2d');
  gd.filter = 'brightness(0.42) saturate(0.55)'; gd.drawImage(lit, 0, 0); gd.filter = 'none';
  return { lit, dark };
}

// 网格上方：原图的后院木栅栏（连同草坪上沿的草尖），一块放大铺满，草尖压在网格上沿
function fence(c, src) {
  const { canvas, W, GRID_TOP } = c;
  const f = canvas(), fg = f.getContext('2d');
  fg.imageSmoothingQuality = 'high';
  const [sx, sy, sw, sh] = FENCE, h = GRID_TOP + 14, s = h / sh, w = sw * s;
  fg.drawImage(src, sx, sy, sw, sh, (W - w) / 2, 0, w, h);
  // 上半部分压暗一点，字幕更清楚
  const gr = fg.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, 'rgba(20,10,4,.42)'); gr.addColorStop(0.75, 'rgba(20,10,4,.12)'); gr.addColorStop(1, 'rgba(20,10,4,0)');
  fg.fillStyle = gr; fg.fillRect(0, 0, W, h);
  return f;
}
