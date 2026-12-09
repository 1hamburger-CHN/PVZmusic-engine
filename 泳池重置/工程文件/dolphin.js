// 海豚骑士僵尸（泳池重置期，叠层段窗口 69）。film.js 在镜头变换里、字幕之前调 drawWorld(ctx, t)。
// 时刻全在 episode.js 的 海豚 里算好（和混音的音效同一套）：
//   enter 从右边水道骑进来（anim_ride）→ jump 起跳（anim_dolphinjump，最高点压在第一次音波上，越过去）
//   → land 落回水里，海豚没了，人在水里往左蹚（anim_swim）→ hit 第二次音波从左边扫过来打中：
//   闪白、头飞出去（游戏的 ZombieDolphinRiderHead 粒子图）、anim_death 倒下、沉进水里。
// 水下部分按游戏 Zombie::GetDrawPos 的裁切做：水面以下不画。
import { ReanimDef, drawReanim, getImage } from '/引擎/画面/reanim.js';

const GAME = '/' + encodeURIComponent('游戏本体') + '/';
const DER = GAME + encodeURIComponent('_派生') + '/';
let D, EP, Z, HEAD, SPLASH;
const LAB = new URLSearchParams(location.search).has('lab');

export async function init({ EP: ep, ctx }) {
  EP = ep; D = ep.海豚;
  Z = await ReanimDef.load('Zombie_dolphinrider', DER + 'reanim/', GAME);
  HEAD = await getImage('particles/ZombieDolphinRiderHead.png', GAME);
  SPLASH = ctx.A.splash || null;
}
export const active = () => false;
export function draw() {}

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const S = 1.35;                        // 僵尸缩放（游戏一格 80×100；这里行高 92，放大到一眼能认出）
const SWIM_DY = 22;                    // anim_swim 画在锚点上方 50 px 左右，往下挪到齐水面
const HEAD_TRACKS = new Set(['anim_head1', 'anim_head2', 'Zombie_dolphinrider_jaw', 'Zombie_dolphinrider_head']);

// 画一帧：x = 锚点（游戏 mPosX 对应的位置），yG = 这一行的“地面”（水道里 = 水面），clip = 水面往下多少 px 以下不画（null = 不裁）
// 各段动画里人身子（body1）在本地坐标的位置不一样：跳跃末尾在 −148，游泳在 +26。
// 直接切动画人会往右闪回 ~230 px，所以按 body1 逐帧对齐，让身子始终在 xAt(t) 上（游戏是用 mPosX/mImageOffset 补的）。
const REF0 = -42;                      // anim_ride 里 body1 的 x，作为基准
function refAt(anim, frame, key) {
  const tr = Z.tracks.find((t) => t.name === 'Zombie_dolphinrider_body1');
  const [s, e] = Z.range(anim); const f = s + Math.min(frame, e - s);
  const a = Math.floor(f), b = Math.min(a + 1, e), u = f - a;
  return tr.frames[a][key] * (1 - u) + tr.frames[b][key] * u;
}
function body(g, anim, opts, x, yG, clipY, filter, dx = 0, dy = 0) {
  g.save();
  if (clipY !== null) { g.beginPath(); g.rect(x - 400, yG - 600, 800, 600 + clipY); g.clip(); }
  if (filter) g.filter = filter;
  g.translate(x + dx, yG + dy); g.scale(S, S); g.translate(-40, -110);
  drawReanim(g, Z, anim, 0, opts);
  g.restore();
}

export function drawWorld(ctx, t) {
  const { g, LAYER, rowTop, ROW_H } = ctx;
  if (LAB) return lab(ctx);
  if (t < D.enter - 0.1 || t > D.hit + D.die) return;
  const r = LAYER[D.row].row, yW = rowTop(r) + ROW_H * 0.78;       // 水面（僵尸的“地面”）
  const x = D.xAt(t);
  if (t < D.jump) {
    // 骑海豚：anim_ride 5 帧循环（游戏 12 fps），水面以下裁掉
    const f = ((t - D.enter) * 12) % 5;
    body(g, 'anim_ride', { frame: f }, x, yW, 10, null, -S * (refAt('anim_ride', f, 'x') - REF0));
  } else if (t < D.land) {
    const k = (t - D.jump) / D.J;
    const f = Math.min(k * 22, 21.99);
    body(g, 'anim_dolphinjump', { frame: f, loop: false }, x, yW, 10, null, -S * (refAt('anim_dolphinjump', f, 'x') - REF0));
    splash(ctx, t - (D.jump + 0.06 * D.J), x - 30, yW);            // 出水
    splash(ctx, t - (D.jump + 0.48 * D.J), x - 20, yW);            // 落回水里
  } else if (t < D.hit) {
    splash(ctx, t - (D.jump + 0.48 * D.J), x - 20, yW);
    // 落水时身子在水下（跳跃末帧 body1 y=101），游泳里浮上来：0.4 秒内从水下升到游泳高度，不跳
    const f = ((t - D.land) * 12) % 42;
    const y0 = S * (refAt('anim_dolphinjump', 21.99, 'y') - refAt('anim_swim', 0, 'y')) - SWIM_DY;
    const rise = y0 * (1 - ease((t - D.land) / 0.4));
    body(g, 'anim_swim', { frame: f }, x, yW + SWIM_DY, 8, null, -S * (refAt('anim_swim', f, 'x') - REF0), rise);
  } else {
    const d = t - D.hit;
    const flash = d < 0.18 ? `brightness(${1 + 2.2 * (1 - d / 0.18)})` : null;
    const sink = ease((d - 1.2) / 0.9) * 90;                        // 倒下后沉下去
    const fade = 1 - ease((d - 1.6) / 0.6);
    g.save(); g.globalAlpha = fade;
    // 倒地动画自己带往后仰的位移，只对齐第 0 帧（和游泳同一个 body1 起点），之后让它自己倒
    body(g, 'anim_death', { frame: Math.min(d * 18, 38.99), loop: false, hide: HEAD_TRACKS }, x, yW + SWIM_DY + sink, 8 - sink, flash, -S * (refAt('anim_death', 0, 'x') - REF0));
    g.restore();
    // 头飞出去：往右上抛，转着落进水里
    if (d < 1.1) {
      const hx = x + 10 + d * 160, hy = yW - 95 + (-420 * d + 900 * d * d) * 0.55, rot = d * 7;
      if (hy < yW + 10) { g.save(); g.translate(hx, hy); g.rotate(rot); g.scale(S, S); g.drawImage(HEAD, -HEAD.width / 2, -HEAD.height / 2); g.restore(); }
    }
    // 激光打中的一下：沿音波竖着一道白光
    if (d < 0.3) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const a = 0.8 * (1 - d / 0.3), y0 = rowTop(r);
      const gr = g.createRadialGradient(x, y0 + ROW_H * 0.4, 4, x, y0 + ROW_H * 0.4, 120);
      gr.addColorStop(0, `rgba(255,255,230,${a})`); gr.addColorStop(1, 'rgba(255,255,230,0)');
      g.fillStyle = gr; g.fillRect(x - 130, y0 - 80, 260, ROW_H + 160);
      g.restore();
    }
  }
}

// 游戏的水花（REANIM_SPLASH，放大 1.2 × 0.8）
function splash(ctx, d, x, y) {
  if (!SPLASH || d < 0 || d > 1.2) return;
  const { g } = ctx;
  g.save(); g.translate(x, y); g.scale(1.2 * S, 0.8 * S); g.translate(-40, -70);
  ctx.drawReanim(g, SPLASH, undefined, 0, { frame: d * 15, loop: false });
  g.restore();
}

// ?lab：把几段动画摊开看（调裁切和锚点用）
function lab(ctx) {
  const { g } = ctx;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#335'; g.fillRect(0, 0, 1920, 1080); g.restore();
  const rows = [['anim_ride', [0, 1, 2, 3, 4]], ['anim_dolphinjump', [0, 3, 6, 9, 11, 13, 15, 17, 19, 22]], ['anim_swim', [0, 10, 20, 30]], ['anim_death', [0, 8, 16, 24, 32, 38]]];
  rows.forEach(([anim, frames], i) => {
    const yG = 200 + i * 250;
    g.fillStyle = '#9cf'; g.fillRect(0, yG, 1920, 2);
    frames.forEach((f, j) => {
      const x = 120 + j * 175;
      g.save(); g.translate(x, yG); g.translate(-40, -110);
      drawReanim(g, Z, anim, 0, { frame: f, loop: false });
      g.restore();
      g.fillStyle = '#fff'; g.font = '18px sans-serif'; g.fillText(anim.replace('anim_', '') + ' ' + f, x - 40, yG + 40);
    });
  });
}
