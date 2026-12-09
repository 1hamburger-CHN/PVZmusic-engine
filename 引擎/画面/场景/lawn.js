// 前院草坪（白天 background1 / 夜晚 background2，几何完全相同）：
// 草坪格按原图的 2×2 明暗棋盘取样（源格 80×100，左上角 (260, 80)），横向每 8 格连续取，接缝落在第 3 拍分隔线上；
// 上方是原图的白色尖桩篱笆，下方是石板路；植物种在草上，脚下画游戏的植物影子。
// 场景配置（episode.js 的 场景）可选：fence:false 不画篱笆；graves:[[x, 墓碑样式0-4, 缩放], ...] 在篱笆前摆墓碑（黑夜关）。
import { drawClouds } from './roof.js';

const SX0 = 260, SY0 = 80, SW = 80, SH = 100;      // 草坪网格在原图里的位置（9 列 × 5 行）

export default {
  reanims: [],
  async load(c) {
    c.A.day = await c.img(c.SC.day || 'IMAGE_BACKGROUND1');
    c.A.night = await c.img(c.SC.night || 'IMAGE_BACKGROUND2');
    c.A.shadow = await c.img('IMAGE_PLANTSHADOW');
    if (c.SC.graves) c.A.tomb = await c.img('IMAGE_TOMBSTONES');
  },

  async build(c) {
    c.S.day = buildGrid(c, c.A.day, true);
    c.S.night = buildGrid(c, c.A.night, false);
    buildSkies(c);
  },

  drawSky(c, t, nt) {
    const { g, S } = c;
    if (nt < 1) g.drawImage(S.daySky, 0, 0);
    if (nt > 0) { g.globalAlpha = nt; g.drawImage(S.nightSky, 0, 0); g.globalAlpha = 1; }
    drawClouds(c, t, nt);
    // fenceAlpha(t)：篱笆在某段时间淡掉（片尾曲：重放时篱笆的位置长出舞台）；不写 = 一直画
    const fa = c.SC.fenceAlpha ? c.SC.fenceAlpha(t) : 1;
    if (c.SC.fence !== false && fa > 0) {
      if (nt < 1) { g.globalAlpha = fa; g.drawImage(S.fenceDay, 0, 0); }
      if (nt > 0) { g.globalAlpha = nt * fa; g.drawImage(S.fenceNight, 0, 0); }
      g.globalAlpha = 1;
    }
  },

  // 草地上直接种，脚下一块影子
  underPlant(c, l, a) {
    const { g, A } = c;
    const s = c.SC.shadowScale ?? 1;   // 0 = 不画影子（以前写成 || 1，0 也照画）
    if (!s) return;
    g.save(); g.globalAlpha = 0.85; g.drawImage(A.shadow, a.x - A.shadow.width * s / 2 - 2, a.y - 14 - A.shadow.height * s / 2, A.shadow.width * s, A.shadow.height * s); g.restore();
  },
  // 场景.ground 时植物不透明部分的最低点（脚/根）放在 锚点 − plantLift：锚点在格子底边上 10 px，脚踩在格子下沿往上约 18 px
  plantLift: (c) => c.SC.plantLift ?? 8,
};

function buildGrid(c, src, isDay) {
  const { canvas, ROWS, CELL_W, COL0_X, ROW_H, STEP_X0, GRID_TOP, GRID_BOTTOM, rowTop, W, H, SC } = c;
  // 格子对齐音符格：默认（行名、植物列各一格）X0 = COL0_X；植物列放宽时（场景.plantW）整片地板跟着音符格走
  const X0 = STEP_X0 - (c.LAMP_W || 0) - 2 * CELL_W, LABEL_END = COL0_X + (c.LABEL_W || CELL_W);
  const lit = canvas(), gl = lit.getContext('2d');
  gl.imageSmoothingQuality = 'high';
  // 等比缩放：源格宽 80 → CELL_W，高度按同样比例从源格中间截
  const k = CELL_W / SW, sh = Math.min(SH - 4, ROW_H / k);
  // 地板铺满整个画面宽度（左右各多铺一格），音符画到网格边上也还在草地上
  const colMin = -Math.ceil(X0 / CELL_W), colMax = Math.ceil((W - X0) / CELL_W);
  for (let r = 0; r < ROWS; r++) for (let col = colMin; col < colMax; col++) {
    const sr = (ROWS - 1 - r) % 4;                       // 从上往下对应原图的行，奇偶不变
    const sc = ((col - 2) % 8 + 8) % 8;                  // 每 8 格连续，奇偶不变
    const sx = SX0 + sc * SW, sy = SY0 + sr * SH + (SH - sh) / 2;
    const x = X0 + col * CELL_W, y = rowTop(r);
    if (isDay && SC.dayFilter) gl.filter = SC.dayFilter;   // 例如黑夜关的“天亮”偏暖
    gl.drawImage(src, sx, sy, SW, sh, x - 1, y - 1, CELL_W + 2, ROW_H + 2);
    gl.filter = 'none';
    if (x < LABEL_END) { gl.fillStyle = isDay ? 'rgba(20,30,6,.5)' : 'rgba(6,10,24,.5)'; gl.fillRect(x, y, Math.min(CELL_W, LABEL_END - x), ROW_H); }   // 行名那一列压暗
  }
  // 不画分拍竖条（用户：地板上的竖线太明显）
  // 草坪下沿的石板路：取原图底部的石板
  const by = GRID_BOTTOM, bh = H - GRID_BOTTOM;
  if (bh > 0) {
    for (let x = 0; x < W; x += 300) gl.drawImage(src, 330, 576, 300, 24, x, by, 300, Math.max(bh, 24));
    const eg = gl.createLinearGradient(0, by, 0, H);
    eg.addColorStop(0, 'rgba(20,14,6,.65)'); eg.addColorStop(0.3, 'rgba(20,14,6,.15)'); eg.addColorStop(1, 'rgba(20,14,6,.35)');
    gl.fillStyle = eg; gl.fillRect(0, by, W, bh);
  }
  const dark = canvas(), gd = dark.getContext('2d');
  gd.filter = 'brightness(0.42) saturate(0.55)'; gd.drawImage(lit, 0, 0); gd.filter = 'none';
  return { lit, dark };
}

function buildSkies(c) {
  const { canvas, hash, W, H, GRID_TOP, S, A, SC } = c;
  const day = canvas(), d = day.getContext('2d');
  let grd = d.createLinearGradient(0, 0, 0, GRID_TOP + 40);
  const ds = SC.daySky || ['#2c74d4', '#79b9ef', '#bfe3fa'];
  grd.addColorStop(0, ds[0]); grd.addColorStop(0.5, ds[1]); grd.addColorStop(1, ds[2]);
  d.fillStyle = grd; d.fillRect(0, 0, W, H);
  const night = canvas(), n = night.getContext('2d');
  grd = n.createLinearGradient(0, 0, 0, GRID_TOP + 40);
  grd.addColorStop(0, '#05062a'); grd.addColorStop(0.5, '#16207a'); grd.addColorStop(1, '#2a2f9a');
  n.fillStyle = grd; n.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) {
    const x = hash(i, 1) * W, y = hash(i, 2) * GRID_TOP * 1.1, r = 0.6 + 1.6 * hash(i, 3) ** 3;
    n.fillStyle = `rgba(255,255,240,${0.4 + 0.6 * hash(i, 4)})`; n.beginPath(); n.arc(x, y, r, 0, Math.PI * 2); n.fill();
  }
  // 夜景原图右上角的弯月，放大 3 倍
  const moon = canvas(180, 156), mg = moon.getContext('2d');
  mg.drawImage(A.night, 1025, 0, 60, 52, 0, 0, 180, 156);
  const mask = mg.createRadialGradient(90, 78, 30, 90, 78, 86);
  mask.addColorStop(0, 'rgba(0,0,0,1)'); mask.addColorStop(1, 'rgba(0,0,0,0)');
  mg.globalCompositeOperation = 'destination-in'; mg.fillStyle = mask; mg.fillRect(0, 0, 180, 156);
  n.globalCompositeOperation = 'lighter'; n.drawImage(moon, 1640, 4); n.globalCompositeOperation = 'source-over';
  S.daySky = day; S.nightSky = night;
  // 篱笆：原图 x 215–995 的尖桩（再往左是房子），底边压在网格上沿，横向镜像交替铺满（接缝两边对称，看不出断口）。
  // 先在原图分辨率上抠：按白天图的颜色分类（白天夜晚几何相同，共用一个遮罩）——天（偏蓝）、木条后面的灌木（黄绿）去掉；
  // 下面的草留着；深色轮廓线只留贴着木条的；再去掉孤立小点。顶上 6 像素羽化（个别木条被原图上边缘切平）。
  const SXF = 215, SWF = 780, SHF = 76;
  const cut = (src) => {
    const dc = canvas(SWF, SHF), dg = dc.getContext('2d'); dg.drawImage(A.day, SXF, 0, SWF, SHF, 0, 0, SWF, SHF);
    const dd = dg.getImageData(0, 0, SWF, SHF).data, cls = new Uint8Array(SWF * SHF);
    for (let i = 0; i < SWF * SHF; i++) {
      const r = dd[i * 4], g2 = dd[i * 4 + 1], b = dd[i * 4 + 2], y = Math.floor(i / SWF);
      cls[i] = b > r + 18 && b > g2 + 4 ? 0 : g2 > r + 20 && g2 > b + 10 ? (y > 40 ? 1 : 0) : r - b > 58 && g2 - b > 45 && r < 238 ? 0 : Math.max(r, g2, b) < 110 ? 2 : 1;
    }
    const near = (x, y, want, rad) => { let n = 0; for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < SWF && yy < SHF && want(xx, yy)) n++; } return n; };
    const keep = new Uint8Array(SWF * SHF);
    for (let y = 0; y < SHF; y++) for (let x = 0; x < SWF; x++) { const c = cls[y * SWF + x]; keep[y * SWF + x] = c === 1 || (c === 2 && near(x, y, (a, b2) => cls[b2 * SWF + a] === 1, 2) >= 3) ? 1 : 0; }
    const out = canvas(SWF, SHF), og = out.getContext('2d'); og.drawImage(src, SXF, 0, SWF, SHF, 0, 0, SWF, SHF);
    const id = og.getImageData(0, 0, SWF, SHF), p = id.data;
    for (let y = 0; y < SHF; y++) for (let x = 0; x < SWF; x++) {
      const k = keep[y * SWF + x] && near(x, y, (a, b2) => keep[b2 * SWF + a] === 1, 1) >= 4;
      p[(y * SWF + x) * 4 + 3] = k ? Math.round(255 * Math.min(1, (y + 1) / 6)) : 0;
    }
    og.putImageData(id, 0, 0);
    return out;
  };
  const fh = 104, fs = fh / SHF, fw = Math.round(SWF * fs), fy = GRID_TOP - fh + 8;
  const fence = (src) => {
    const piece = cut(src), f = canvas(), fg = f.getContext('2d');
    fg.imageSmoothingQuality = 'high';
    for (let k = 0, x = -60; x < W; k++, x += fw) {
      fg.save();
      if (k % 2) { fg.translate(x + fw, 0); fg.scale(-1, 1); fg.drawImage(piece, 0, fy, fw, fh); }
      else fg.drawImage(piece, x, fy, fw, fh);
      fg.restore();
    }
    if (SC.graves) for (const [x, k, s] of SC.graves) {
      const tw = 86, th = 91;
      fg.drawImage(A.tomb, k * tw, 0, tw, th, x - tw * s / 2, GRID_TOP + 8 - th * s, tw * s, th * s);
    }
    return f;
  };
  S.fenceDay = fence(A.day); S.fenceNight = fence(A.night);
}
