// 叠加层（11-14 第九版）：重放不再放原片尾动画。篱笆的位置原地长出游戏片尾的舞台（Credits_stage 的贴图），
// 舞台上摆音箱、灯、话筒、聚光灯，向日葵从原片里摘出来（SunFlower anim_idle + 唱歌头 SUNFLOWER_HEAD_SING1–5）站在中间一直唱到结束；
// 歌词写在舞台前沿的屏上。全部用游戏自己的图。
// 生长：重放开始（原曲 0 秒）→ 第一声 Sunflower（原曲 9.23 秒）之间按小节长出来：
//   第 0 小节 台面 + 屏从地里升起来（篱笆同时淡掉，episode.js 场景.fenceAlpha）· 第 1 小节 两边立柱往上长、顶上桁架从两头往中间合拢
//   第 2 小节 灯按十六分音符一盏盏挂上、音箱按拍子一个个弹出来 · 第 3 小节 向日葵从台面上长出来、话筒升起 · 9.23 前聚光灯和屏亮
// 口型：audio/口型全曲.json（口型.py：原版 gCreditsTiming 有的照原版，没有的按主唱分轨自己做；僵尸唱的两段闭嘴笑）。
// film.js 在镜头变换里、字幕之前调 drawWorld(ctx, t)。
import { getImage, ReanimDef } from '/引擎/画面/reanim.js';

const GAME = '/' + encodeURIComponent('游戏本体') + '/';
const DER = GAME + encodeURIComponent('_派生') + '/';
const EPD = '/' + encodeURIComponent('片尾曲') + '/' + encodeURIComponent('工程文件') + '/';
const FONT_LATIN = 'Luckiest Guy';
let W, H, T, EP, C;
let LRC = [], MOUTH = null;
const HEAD = 'IMAGE_REANIM_SUNFLOWER_HEAD', WINK = HEAD + '_WINK';
const SING = [HEAD, 1, 2, 3, 4, 5].map((k) => (k === HEAD ? HEAD : HEAD + '_SING' + k));
const headImg = {}, IM = {};
let SUN = null, FULL = null, LAMPS = [];
const TINT = {};
// 每组灯的灯口（在 Credits_lights 裁出来的小图里的位置，放大看过）和颜色；0、1 朝右，2、3 朝左
const LENS = [[[31, 39, 'red']], [[20, 20, 'yellow'], [45, 26, 'blue']], [[12.5, 19, 'yellow']], [[14, 37, 'red']]];
const lampType = (i) => (i < 6 ? [0, 1][i % 2] : [2, 3][i % 2]);   // 左边的灯朝右、右边的朝左，都朝着台中间

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const back = (x) => { x = clamp01(x); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2; };
const BEAT = 60 / 105, BARS = 4 * BEAT;

// ---------------- 舞台几何（屏幕坐标）：原图 Credits_stage.png 303×182，放大 S 倍 ----------------
// 原图：顶上桁架 y 0–36，两边立柱 x 0–42 / 261–303，台面木板 y 103–151（梯形），前沿 151–158，下面的腿不要（换成歌词屏）
const S = 1.4, LED_H = 56;
let GT, Y0;                                   // 网格上沿；原图 y=0 在屏幕上的 y
const sy = (iy) => Y0 + iy * S;               // 原图 y → 屏幕 y
const CENTER = 960;

function buildStage(stage) {
  // 横向铺满：左端 = 原图 x 0–100，中间重复 x 100–200，右端 = x 200–303；只取 y 0–158
  const Wi = Math.ceil(W / S), Hi = 158;
  const c = document.createElement('canvas'); c.width = Wi; c.height = Hi;
  const g = c.getContext('2d');
  g.drawImage(stage, 0, 0, 100, Hi, 0, 0, 100, Hi);
  for (let x = 100; x < Wi - 103; x += 100) g.drawImage(stage, 100, 0, 100, Hi, x, 0, Math.min(100, Wi - 103 - x) + 1, Hi);
  g.drawImage(stage, 200, 0, 103, Hi, Wi - 103, 0, 103, Hi);
  return c;
}

// ---------------- 素材 ----------------
async function img(id) {
  try { return await getImage(id, GAME); } catch (e) { console.warn('缺图', id); return null; }
}
async function file(p) {
  return await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { console.warn('缺图', p); ok(null); }; i.src = GAME + p; });
}

export async function init(o) {
  ({ W, H, T, EP } = o); C = o.ctx;
  GT = C.GRID_TOP; Y0 = GT - LED_H - 158 * S;
  for (const [k, id] of Object.entries({ stage: 'IMAGE_REANIM_CREDITS_STAGE', speaker: 'IMAGE_REANIM_CREDITS_SPEAKER', cone: 'IMAGE_REANIM_CREDITS_SPEAKER_OVERLAY',
    lights: 'IMAGE_REANIM_CREDITS_LIGHTS', red: 'IMAGE_REANIM_CREDITS_LIGHT_RED', yellow: 'IMAGE_REANIM_CREDITS_LIGHT_YELLOW', blue: 'IMAGE_REANIM_CREDITS_LIGHT_BLUE',
    mic: 'IMAGE_REANIM_CREDITS_MIC' })) IM[k] = await img(id);
  IM.spot = await file('images/spotlight.png'); IM.spot2 = await file('images/spotlight2.png');
  for (const [k, col] of Object.entries({ red: '#ff5a4a', yellow: '#ffe35a', blue: '#5ab8ff' })) {   // 光束按灯片颜色染
    const c = document.createElement('canvas'); c.width = IM.spot.width; c.height = IM.spot.height;
    const x = c.getContext('2d'); x.drawImage(IM.spot, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = 0.8; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
    TINT[k] = c;
  }
  FULL = buildStage(IM.stage);
  // 灯：Credits_lights.png 里的 4 组灯（连通块，量过）
  for (const [x0, y0, x1, y1] of [[29, 31, 75, 91], [80, 31, 140, 85], [165, 31, 197, 66], [229, 31, 275, 91]]) {
    const c = document.createElement('canvas'); c.width = x1 - x0; c.height = y1 - y0;
    c.getContext('2d').drawImage(IM.lights, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0); LAMPS.push(c);
  }
  const res = await fetch(DER + 'reanim/SunFlower.json');
  SUN = new ReanimDef(await res.json(), 'SunFlower');
  const ids = new Set(); for (const t of SUN.tracks) for (const f of t.frames) if (f.i) ids.add(f.i);
  await Promise.all([...ids].map(async (id) => { const im = await img(id); if (im) SUN.images.set(id, im); }));
  for (const id of [...SING, WINK]) headImg[id] = await img(id);
  LRC = await (await fetch(EPD + 'audio/lyrics.json')).json();
  MOUTH = await (await fetch(EPD + 'audio/口型全曲.json')).json();
}

// ---------------- 向日葵 ----------------
const D2R = Math.PI / 180;
function drawSun(g, time, mouth) {
  const [s, e] = SUN.range('anim_idle'), n = e - s + 1;
  const ff = s + ((time / (2 * BEAT)) * n % n + n) % n;     // 两拍一个循环（原片 21.875 fps 差不多也是这个速度），锁在拍子上
  const f0 = Math.floor(ff), frac = ff - f0, f1 = f0 + 1 > e ? s : f0 + 1;
  for (const tr of SUN.tracks) {
    const A = tr.frames[f0], B = tr.frames[f1] || A;
    if (!A || A.f === -1 || !A.i) continue;
    if (tr.name === 'anim_blink') continue;                  // 唱歌时不眨眼（嘴是程序换的头图）
    const L = (k) => A[k] + (B[k] - A[k]) * frac;
    const kx = L('kx') * D2R, ky = L('ky') * D2R, sx = L('sx'), sy2 = L('sy');
    const im = (A.i === HEAD && mouth && headImg[mouth === 9 ? WINK : SING[mouth]]) || SUN.images.get(A.i); if (!im) continue;
    g.save(); g.transform(Math.cos(kx) * sx, Math.sin(kx) * sx, -Math.sin(ky) * sy2, Math.cos(ky) * sy2, L('x'), L('y'));
    g.globalAlpha *= L('a'); g.drawImage(im, 0, 0); g.restore();
  }
}
function mouthAt(song) {
  if (!MOUTH) return 0;
  const k = Math.round(song * MOUTH.fps);
  return k >= 0 && k < MOUTH.frames.length ? MOUTH.frames[k] : 0;
}

// ---------------- 摆设 ----------------
// 音箱：[x, 叠几个, 缩放, 第几拍弹出来]；右半边镜像（原 reanim speaker2 kx=180）
const SPK = [[150, 2, 1.25, 0], [1770, 2, 1.25, 1], [CENTER - 250, 1, 1.45, 2], [CENTER + 250, 1, 1.45, 3]];
// 灯：左右各 6 盏，向日葵头顶后面空出来（不挡脸）
const LAMP_X = [...Array.from({ length: 6 }, (_, i) => 250 + i * 116), ...Array.from({ length: 6 }, (_, i) => 1090 + i * 116)];
function drawSpeaker(g, x, base, sc, flip, pump, k) {
  if (k <= 0) return;
  const w = IM.speaker.width * sc, h = IM.speaker.height * sc;
  g.save(); g.translate(x, base); g.scale(flip ? -1 : 1, 1); g.scale(back(k), back(k));
  g.drawImage(IM.speaker, -w / 2, -h, w, h);
  // 喇叭盆跟着底鼓鼓一下（原图 speaker_overlay 在 speaker 里偏 (13.4, 11.4)、大 1.05 倍）
  const cw = IM.cone.width * sc * 1.05 * (1 + 0.1 * pump), ch = IM.cone.height * sc * 1.05 * (1 + 0.1 * pump);
  const cx = -w / 2 + 13.4 * sc + IM.cone.width * sc * 1.05 / 2, cy = -h + 11.4 * sc + IM.cone.height * sc * 1.05 / 2;
  g.globalAlpha = 0.85 + 0.15 * pump; g.drawImage(IM.cone, cx - cw / 2, cy - ch / 2, cw, ch);
  g.restore();
}

// ---------------- 歌词屏 ----------------
function lyricAt(song) { let i = -1; LRC.forEach(([lt], k) => { if (lt <= song + 0.05) i = k; }); return i; }
function drawLED(g, song, on) {
  const y = GT - LED_H;
  g.save();
  g.fillStyle = '#0b0a12'; g.fillRect(0, y, W, LED_H);
  g.fillStyle = 'rgba(255,255,255,.05)';
  for (let x = 4; x < W; x += 8) for (let yy = y + 4; yy < GT; yy += 8) g.fillRect(x, yy, 2, 2);   // 屏上的小灯点
  g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, GT - 3, W, 3);
  if (on > 0) {
    const i = lyricAt(song);
    if (i >= 0) {
      const [t0, line] = LRC[i], t1 = i + 1 < LRC.length ? LRC[i + 1][0] : t0 + 6;
      const a = on * Math.min(ease((song - t0 + 0.05) / 0.15), ease((t1 - song) / 0.12), ease((t1 + 0.6 - song) / 0.2));
      if (a > 0) {
        let sz = 44; g.font = `${sz}px "${FONT_LATIN}"`;
        while (g.measureText(line).width > W - 120 && sz > 26) { sz -= 2; g.font = `${sz}px "${FONT_LATIN}"`; }
        g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.shadowColor = 'rgba(255,190,60,.9)'; g.shadowBlur = 14; g.fillStyle = '#ffe9a0';
        g.fillText(line, W / 2, y + LED_H / 2 + 3);
      }
    }
  }
  g.restore();
}

// ---------------- film.js 接口 ----------------
export function drawWorld(ctx, t) {
  const RP = T(EP.REPLAY.at);
  if (t < RP) return;
  const g = ctx.g, u = t - RP;                 // u = 原曲秒（重放从原曲 0 秒起，PH = 0）
  const kP = back((u - 0.15) / 1.7);            // 第 0 小节：台面 + 屏从地里升起
  const kC = ease((u - BARS * 0.8) / 1.2);       // 第 1 小节：立柱往上长
  const kB = ease((u - BARS * 1.3) / 1.0);       // 顶上桁架从两头往中间合拢
  const kSun = (u - 3 * BARS) / 1.1;            // 第 3 小节：向日葵长出来
  const kMic = ease((u - 3 * BARS - 0.5) / 0.8);
  const kSpot = ease((u - 8.4) / 0.8), kLed = ease((u - 8.6) / 0.5);
  const kick = ctx.hitEnv('kick', t, 0.1), snare = ctx.hitEnv('snare', t, 0.14), hat = ctx.hitEnv('hat', t, 0.06);
  const y96 = sy(96), yTop = sy(0), yBar = sy(37);

  g.save();
  // 舞台背后一层暖光（亮起后跟着拍子呼吸）
  if (kSpot > 0) {
    const gr = g.createLinearGradient(0, yTop, 0, GT);
    gr.addColorStop(0, 'rgba(255,200,120,0)'); gr.addColorStop(1, `rgba(255,190,110,${0.16 * kSpot * (0.8 + 0.4 * kick)})`);
    g.fillStyle = gr; g.fillRect(0, yTop, W, GT - yTop);
  }
  // 立柱（从台面往上长）
  if (kC > 0) {
    g.save(); g.beginPath();
    const yc = y96 - kC * (y96 - yTop), cw = 44 * S;
    g.rect(0, yc, cw, y96 - yc + 2); g.rect(W - cw, yc, cw, y96 - yc + 2); g.clip();
    g.drawImage(FULL, 0, Y0, FULL.width * S, FULL.height * S); g.restore();
  }
  // 顶上桁架（从两头往中间）
  if (kB > 0) {
    g.save(); g.beginPath(); const half = kB * W / 2;
    g.rect(0, yTop - 2, half + 1, yBar - yTop + 2); g.rect(W - half - 1, yTop - 2, half + 1, yBar - yTop + 2); g.clip();
    g.drawImage(FULL, 0, Y0, FULL.width * S, FULL.height * S); g.restore();
  }
  // 灯：十六分音符一盏，从中间往两边挂上去；亮起后按拍子闪三色
  const lens = [];   // 亮起后每个灯口：[屏幕 x, y, 颜色, 第几盏]
  const order = LAMP_X.map((x, i) => i).sort((a, b) => Math.abs(LAMP_X[a] - CENTER) - Math.abs(LAMP_X[b] - CENTER));
  order.forEach((i, rank) => {
    const k = (u - 2 * BARS - rank * BEAT / 4) / 0.35; if (k <= 0) return;
    const ty = lampType(i), lp = LAMPS[ty], x = LAMP_X[i], w = lp.width * S, h = lp.height * S;
    const swing = (1 - clamp01(k / 3)) * Math.sin(k * 7) * 0.25;
    g.save(); g.translate(x, yBar - 8 - (1 - back(k)) * 50); g.rotate(swing); g.globalAlpha = clamp01(k * 2);
    g.drawImage(lp, -w / 2, 0, w, h);
    g.restore();
    if (k > 3) for (const [lx, ly, col] of LENS[ty]) lens.push([x - w / 2 + lx * S, yBar - 8 + ly * S, col, i]);
  });
  // 台面 + 歌词屏（从网格上沿以下升上来，裁在网格上沿以上）
  if (kP > 0) {
    const dy = (1 - kP) * (GT - y96 + 10);
    g.save(); g.beginPath(); g.rect(0, y96, W, GT - y96); g.clip(); g.translate(0, dy);
    g.drawImage(FULL, 0, 96, FULL.width, FULL.height - 96, 0, y96, FULL.width * S, (FULL.height - 96) * S);
    drawLED(g, u, kLed);
    g.restore();
  }
  // 聚光灯：光束从灯口出来，台面上一圈光
  const sunX = CENTER, sunBase = sy(141);
  if (kSpot > 0) {
    g.save(); g.globalCompositeOperation = 'lighter';
    // 光从每个灯口打出来：中间四盏打向日葵（白光，跟着踩镲微微闪），其它的照着灯口朝向打到台面上（灯片的颜色，跟着鼓一拍一闪）
    const beatN = Math.floor(u / BEAT);
    for (const [lx, ly, col, i] of lens) {
      const main = i >= 4 && i <= 7, dir = i < 6 ? 1 : -1;
      const tx = main ? sunX + (lx < sunX ? -18 : 18) : lx + dir * 170, tyy = main ? sunBase - 40 : sy(132);
      const dx = tx - lx, dy = tyy - ly, len = Math.hypot(dx, dy);
      const pulse = main ? 0.85 + 0.3 * hat : 0.35 + 0.65 * ((i + beatN) % 2 ? snare : kick);
      g.save(); g.translate(lx, ly); g.rotate(Math.atan2(dy, dx) - Math.PI / 2);
      g.globalAlpha = (main ? 0.85 : 0.6) * kSpot * pulse;
      g.drawImage(main ? IM.spot : TINT[col], -(main ? 70 : 50), -4, main ? 140 : 100, len * 1.08);
      g.restore();
      // 灯口一团亮
      const rgb = { red: '255,90,74', yellow: '255,227,90', blue: '90,184,255' }[col];
      const rg = g.createRadialGradient(lx, ly, 0, lx, ly, 26);
      rg.addColorStop(0, `rgba(255,255,235,${kSpot * (0.5 + 0.5 * pulse)})`); rg.addColorStop(0.35, `rgba(${rgb},${kSpot * 0.6 * pulse})`); rg.addColorStop(1, `rgba(${rgb},0)`);
      g.globalAlpha = 1; g.fillStyle = rg; g.fillRect(lx - 26, ly - 26, 52, 52);
    }
    g.globalAlpha = 0.7 * kSpot; g.drawImage(IM.spot2, sunX - 130, sunBase - 22, 260, 44);
    g.restore();
  }
  // 音箱：第 2 小节按拍子一个个弹出来
  for (const [x, n, sc, beat] of SPK) {
    const k = (u - 2 * BARS - beat * BEAT) / 0.4;
    for (let j = 0; j < n; j++) drawSpeaker(g, x, sy(138) - j * IM.speaker.height * sc * 0.98, sc, x > CENTER, kick, k - j * 0.5);
  }
  // 向日葵（从台面上长出来）+ 话筒
  if (kSun > 0) {
    const SC = 1.9, gs = back(kSun);
    g.save(); g.translate(sunX, sunBase); g.scale(SC * Math.min(1, 0.4 + 0.6 * gs), SC * gs);
    g.translate(-40, -78);                      // SunFlower 原点在左上，身子约 80×80，脚在 (40, 78)
    drawSun(g, u, kSun >= 1 ? mouthAt(u) : 0);
    g.restore();
  }
  if (kMic > 0) {
    const mw = IM.mic.width * 1.5, mh = IM.mic.height * 1.5;
    g.save(); g.beginPath(); g.rect(0, 0, W, sunBase + 4); g.clip();
    g.drawImage(IM.mic, sunX + 34, sunBase - mh + (1 - kMic) * mh, mw, mh); g.restore();
  }
  g.restore();
}
