// 坚果保龄球（冒险模式 1-5、小游戏“坚果保龄球”）：前院白天草坪（lawn.js 原样）+ 游戏里那条红线 images/Wallnut_bowlingstripe.png。
// 游戏里只能把坚果种在红线左边，坚果从那里滚出去。这里红线画在植物列和音符格之间：植物在线左边，坚果滚过线进到音符格。
import lawn from './lawn.js';

export default {
  ...lawn,
  async load(c) {
    await lawn.load(c);
    c.A.stripe = await c.img('IMAGE_WALLNUT_BOWLINGSTRIPE');
  },
  afterGrid(c, t, nt) {
    const { g, A, STEP_X0, GRID_TOP, GRID_BOTTOM } = c;
    const w = A.stripe.width * 1.25, x = STEP_X0 - w / 2 - 2;
    g.save(); g.globalAlpha = 0.95;
    g.drawImage(A.stripe, x, GRID_TOP - 6, w, GRID_BOTTOM - GRID_TOP + 10);
    g.restore();
  },
};
