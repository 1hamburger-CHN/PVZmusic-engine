// 禅境花园温室（禅境花园期 11-18）：Background_Greenhouse.jpg（800×600）。
// 游戏里温室是 4 层白色花架、每层 8 块竹垫，植物种在禅境花盆里放在竹垫上。这里每一行 = 一层花架，每一格 = 一块竹垫（音序器的 16 格也是竹垫），
// 第 0 列（层名）没有竹垫、压暗；第 1 列的竹垫上放禅境花盆（Pot.reanim anim_zengarden，ZenGarden::DrawPottedPlant），
// 植物开心（需求满足）时盆土换成湿的深色（ZenGarden::UpdatePlantEffectState：Pot_top → IMAGE_REANIM_POT_TOP_DARK）。
// 网格上方是温室的玻璃窗和后排花架（原图顶部），网格下面是花架的前沿。只有白天（alwaysDay）。
// 竹垫取自最下面一层花架左半边的两块（原图坐标，包含四周一点白色台面和竹垫腿的影子）
const MATS = [[112, 399, 100, 100], [203, 403, 98, 100]];
const PLANK = [24, 494, 360, 16];    // 竹垫下面一条干净的白色台面（横着拉长铺满一行的底）
const EDGE = [0, 500, 800, 40];      // 最下面一层花架的前沿和桌腿
const SKY_H = 150;                   // 原图顶部 150 行 = 玻璃窗 + 树 + 后排花架的上沿

export default {
  async load(c) {
    c.A.day = await c.img(c.SC.day);
    c.A.potDark = await c.img('IMAGE_REANIM_POT_TOP_DARK');
    c.A.Pot.images.set('IMAGE_REANIM_POT_TOP_DARK', c.A.potDark);
  },

  async build(c) {
    const { canvas, hash, ROWS, CELL_W, COL0_X, ROW_H, GRID_TOP, GRID_BOTTOM, rowTop, W, H, A, S } = c;
    const src = A.day;
    const lit = canvas(), gl = lit.getContext('2d');
    gl.imageSmoothingQuality = 'high';
    for (let r = 0; r < ROWS; r++) {
      const y = rowTop(r);
      // 台面：白色木板横着铺，上沿一条暗边（上一层花架的阴影）
      for (let x = 0; x < W; x += 360) gl.drawImage(src, ...PLANK, x, y, 362, ROW_H);
      const sh = gl.createLinearGradient(0, y, 0, y + 22);
      sh.addColorStop(0, 'rgba(60,50,40,.55)'); sh.addColorStop(1, 'rgba(60,50,40,0)');
      gl.fillStyle = sh; gl.fillRect(0, y, W, 22);
      // 竹垫：每格一块，左右随机镜像，竖直居中偏下（腿落在台面上）
      const cols = Math.ceil((W - COL0_X) / CELL_W);
      for (let col = 1; col < cols; col++) {
        const k = Math.floor(hash(r * 13 + 5, col * 7 + 1) * MATS.length), m = MATS[k];
        const flip = hash(r * 31 + 2, col * 3 + 9) < 0.5;
        const x = COL0_X + col * CELL_W, s = CELL_W / m[2];
        const mh = m[3] * s, my = y + ROW_H - mh - 4;
        gl.save(); gl.translate(x + (flip ? CELL_W : 0), my); gl.scale(flip ? -s : s, s);
        gl.drawImage(src, m[0], m[1], m[2], m[3], 0, 0, m[2], m[3]);
        gl.restore();
      }
      gl.fillStyle = 'rgba(40,30,20,.45)'; gl.fillRect(COL0_X, y, CELL_W, ROW_H);
    }
    // 花架前沿
    gl.drawImage(src, ...EDGE, 0, GRID_BOTTOM, W, H - GRID_BOTTOM);
    const dark = canvas(), gd = dark.getContext('2d');
    gd.filter = 'brightness(0.5) saturate(0.55)'; gd.drawImage(lit, 0, 0); gd.filter = 'none';
    S.day = { lit, dark }; S.night = S.day;
    // 天空：原图顶部（玻璃窗、窗外的树、后排花架），拉到网格上沿，略压暗让字幕清楚
    const sky = canvas(), k = sky.getContext('2d');
    k.drawImage(src, 0, 0, 800, SKY_H, 0, 0, W, GRID_TOP);
    const vg = k.createLinearGradient(0, 0, 0, GRID_TOP);
    vg.addColorStop(0, 'rgba(10,30,20,.35)'); vg.addColorStop(0.7, 'rgba(10,30,20,.18)'); vg.addColorStop(1, 'rgba(30,25,15,.45)');
    k.fillStyle = vg; k.fillRect(0, 0, W, GRID_TOP);
    S.sky = sky;
  },

  // 植物根部抬到盆土上（相对锚点，px）
  plantLift: (c) => c.SC.potLift ?? 40,

  drawSky(c) { c.g.drawImage(c.S.sky, 0, 0); },

  // 禅境花盆：开心（醒着）时盆土是湿的深色
  underPlant(c, l, a, t) {
    const { g, A, drawReanim } = c;
    const wet = c.awake(l, t);
    const K = c.SC.potScale || 1.2;
    g.save(); g.translate(a.x, a.y); g.scale(K, K); g.translate(-40, -62);
    drawReanim(g, A.Pot, 'anim_zengarden', 0, { frame: 0, loop: false, swap: wet ? { Pot_top: 'IMAGE_REANIM_POT_TOP_DARK' } : undefined });
    g.restore();
  },
};
