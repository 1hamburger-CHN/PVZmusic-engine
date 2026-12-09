// 屋顶（第 17 期原样）：瓦片取自 background5（白天）/ background6boss（夜晚），4×4 种瓦片随机铺；
// 下面是屋檐和封檐板；天空是渐变 + 菜单界面的云，夜里加星星和 boss 关的月亮；每只蘑菇种在花盆里。
const TILE_XS = [665, 747, 820, 901, 981], TILE_YS = [172, 259, 343, 425, 513];

export default {
  async load(c) {
    c.A.day = await c.img(c.SC.day);
    c.A.night = await c.img(c.SC.night);
  },

  async build(c) {
    c.S.day = buildGrid(c, c.A.day, true);
    c.S.night = buildGrid(c, c.A.night, false);
    buildSkies(c);
  },

  drawSky(c, t, nt) {
    const { g, S, A, W } = c;
    if (nt < 1) g.drawImage(S.daySky, 0, 0);
    if (nt > 0) { g.globalAlpha = nt; g.drawImage(S.nightSky, 0, 0); g.globalAlpha = 1; }
    drawClouds(c, t, nt);
  },

  // 屋顶上要种在花盆里
  underPlant(c, l, a) {
    const { g, A, drawReanim } = c;
    g.save(); g.translate(a.x, a.y); g.scale(0.82, 0.82); g.translate(-40, -62);
    drawReanim(g, A.Pot, 'anim_idle', 0, { frame: 0, loop: false });
    g.restore();
  },
};

// 菜单界面的云，慢慢飘（夜里变淡）
export function drawClouds(c, t, nt) {
  const { g, A, W } = c;
  const cl = [[0, 120, 30, 1.25, 9], [1, 760, 6, 1.0, 6], [2, 1380, 60, 1.1, 11], [3, 420, 120, 0.9, 7]];
  for (const [k, x0, y, s, sp] of cl) {
    const im = A.clouds[k], w = im.width * s * 1.4, h = im.height * s * 1.4;
    const x = ((x0 + t * sp) % (W + w)) - w * 0.5;
    g.globalAlpha = 0.95 - 0.7 * nt; g.drawImage(im, x, y, w, h); g.globalAlpha = 1;
  }
}

export function buildGrid(c, src, isDay, cols = 18) {
  const { canvas, hash, ROWS, CELL_W, COL0_X, ROW_H, STEP_X0, GRID_TOP, GRID_BOTTOM, rowTop, W, H } = c;
  const lit = canvas(), gl = lit.getContext('2d');
  gl.imageSmoothingQuality = 'high';
  for (let r = 0; r < ROWS; r++) for (let col = 0; col < cols; col++) {
    const k = Math.floor(hash(r * 31 + 7, col * 17 + 3) * 16);
    const tx = k % 4, ty = Math.floor(k / 4);
    const sx = TILE_XS[tx] + 1, sy = TILE_YS[ty] + 1, sw = TILE_XS[tx + 1] - TILE_XS[tx] - 2, sh = TILE_YS[ty + 1] - TILE_YS[ty] - 2;
    const x = COL0_X + col * CELL_W, y = rowTop(r);
    gl.drawImage(src, sx, sy, sw, sh, x - 1, y - 1, CELL_W + 2, ROW_H + 2);
    if (col === 0) { gl.fillStyle = 'rgba(30,8,10,.5)'; gl.fillRect(x, y, CELL_W, ROW_H); }
  }
  gl.fillStyle = 'rgba(25,5,10,.35)';
  for (let s = 0; s <= 16; s += 4) gl.fillRect(STEP_X0 + s * CELL_W - 3, GRID_TOP, 6, ROWS * ROW_H);
  // eave: a dark lip and a fascia board under the last row
  const eg = gl.createLinearGradient(0, GRID_BOTTOM, 0, H);
  eg.addColorStop(0, 'rgba(30,8,4,1)'); eg.addColorStop(0.25, isDay ? '#8a4a2c' : '#4a2c6a'); eg.addColorStop(1, isDay ? '#4e2616' : '#24143e');
  gl.fillStyle = eg; gl.fillRect(0, GRID_BOTTOM, W, H - GRID_BOTTOM);
  gl.fillStyle = 'rgba(255,230,190,.18)'; gl.fillRect(0, GRID_BOTTOM + 12, W, 3);
  const dark = canvas(), gd = dark.getContext('2d');
  gd.filter = 'brightness(0.42) saturate(0.55)'; gd.drawImage(lit, 0, 0); gd.filter = 'none';
  return { lit, dark };
}

// 白天：蓝天渐变；夜里：深蓝渐变 + 星星 + boss 关夜空里的月亮
export function buildSkies(c, moonFrom = c.A.night, moonRect = [225, 75, 95, 100]) {
  const { canvas, hash, W, H, GRID_TOP, S } = c;
  const day = canvas(), d = day.getContext('2d');
  let grd = d.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#2c74d4'); grd.addColorStop(0.22, '#79b9ef'); grd.addColorStop(1, '#a9d6f7');
  d.fillStyle = grd; d.fillRect(0, 0, W, H);
  const night = canvas(), n = night.getContext('2d');
  grd = n.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#05062a'); grd.addColorStop(0.22, '#16207a'); grd.addColorStop(1, '#2a2f9a');
  n.fillStyle = grd; n.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) {
    const x = hash(i, 1) * W, y = hash(i, 2) * GRID_TOP * 1.1, r = 0.6 + 1.6 * hash(i, 3) ** 3;
    n.fillStyle = `rgba(255,255,240,${0.4 + 0.6 * hash(i, 4)})`; n.beginPath(); n.arc(x, y, r, 0, Math.PI * 2); n.fill();
  }
  if (moonFrom) {
    const moon = canvas(190, 200);
    const mg = moon.getContext('2d');
    mg.drawImage(moonFrom, ...moonRect, 0, 0, 190, 200);
    const mask = mg.createRadialGradient(95, 100, 40, 95, 100, 95);
    mask.addColorStop(0, 'rgba(0,0,0,1)'); mask.addColorStop(1, 'rgba(0,0,0,0)');
    mg.globalCompositeOperation = 'destination-in'; mg.fillStyle = mask; mg.fillRect(0, 0, 190, 200);
    n.globalCompositeOperation = 'lighter'; n.drawImage(moon, 1600, 6); n.globalCompositeOperation = 'source-over';
  }
  S.daySky = day; S.nightSky = night;
}
