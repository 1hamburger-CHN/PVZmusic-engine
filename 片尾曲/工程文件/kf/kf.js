// 片尾曲关键帧：?kf=1 钩子（原片尾动画还原）、?kf=2 叠层中、?kf=3 向日葵登台。window.renderFrame(t) 画音乐时间 t 的那一帧。
import { loadImageMap, getImage, ReanimDef } from '/引擎/画面/reanim.js';

const GAME = '/' + encodeURIComponent('游戏本体') + '/';
const DER = GAME + encodeURIComponent('_派生') + '/';
const EPD = '/' + encodeURIComponent('片尾曲') + '/' + encodeURIComponent('工程文件') + '/';
const cv = document.getElementById('c'), g = cv.getContext('2d');
const W = 1920, H = 1080;
const FONT_CN = 'ZCOOL KuaiLe', FONT_LATIN = 'Luckiest Guy';

// ---------------- 素材 ----------------
let IMAP;
const imgCache = new Map();
async function tryImg(p) { try { return await getImage(p, GAME); } catch (e) { return null; } }
async function img(id) {
  if (imgCache.has(id)) return imgCache.get(id);
  const p = (async () => {
    if (IMAP[id]) return tryImg(id);
    const bare = id.replace(/^IMAGE_REANIM_/, '').replace(/^IMAGE_/, '');
    for (const c of ['IMAGE_' + bare]) if (IMAP[c]) { const r = await tryImg(c); if (r) return r; }
    for (const f of [`reanim/${bare}.png`, `images/${bare.toLowerCase()}.png`, `images/${bare.toLowerCase()}.jpg`, `reanim/${bare}.jpg`]) { const r = await tryImg(f); if (r) return r; }
    console.warn('缺图', id); return null;
  })();
  imgCache.set(id, p); return p;
}
const defs = new Map();
async function loadDef(name) {
  const key = name.toLowerCase();
  if (defs.has(key)) return defs.get(key);
  const p = (async () => {
    const res = await fetch(DER + 'reanim/' + name + '.json'); if (!res.ok) { console.warn('缺动画', name); return null; }
    const json = await res.json();
    const def = new ReanimDef(json, name);
    const ids = new Set(), subs = new Set();
    for (const t of def.tracks) for (const f of t.frames) { if (f.i) ids.add(f.i); if (f.text && f.text.startsWith('attacher__')) subs.add(parseAtt(f.text).name); }
    await Promise.all([...ids].map(async (id) => { const im = await img(id); if (im) def.images.set(id, im); }));
    def.allTracks = def.tracks;
    await Promise.all([...subs].map(loadDef));
    return def;
  })();
  defs.set(key, p); return p;
}
const D = (n) => defs.get(n.toLowerCase());   // 已加载的 promise
const R = {};                                   // 同步取用
function parseAtt(text) {   // attacher__Name__anim[hold][21.875]
  const t = text.trim(), fi = t.indexOf('[');
  const body = fi >= 0 ? t.slice(0, fi) : t, fl = fi >= 0 ? t.slice(fi) : '';
  const parts = body.split('__');
  const flags = [...fl.matchAll(/\[([^\]]*)\]/g)].map((x) => x[1]);
  const num = flags.find((f) => /^[\d.]+$/.test(f));
  return { name: parts[1] || '', anim: parts[2] || null, fps: num ? +num : null, hold: flags.includes('hold') };
}

// ---------------- reanim 递归绘制（含 attacher） ----------------
const D2R = Math.PI / 180;
function lerpF(tr, f0, f1, frac) {
  const A = tr.frames[f0], B = tr.frames[f1] || A;
  if (!A) return null;
  return { x: A.x + (B.x - A.x) * frac, y: A.y + (B.y - A.y) * frac, kx: A.kx + (B.kx - A.kx) * frac, ky: A.ky + (B.ky - A.ky) * frac,
    sx: A.sx + (B.sx - A.sx) * frac, sy: A.sy + (B.sy - A.sy) * frac, a: A.a + (B.a - A.a) * frac, f: A.f, i: A.i, text: A.text };
}
function applyT(T) {
  const kx = T.kx * D2R, ky = T.ky * D2R;
  g.transform(Math.cos(kx) * T.sx, Math.sin(kx) * T.sx, -Math.sin(ky) * T.sy, Math.cos(ky) * T.sy, T.x, T.y);
}
// time 秒；fps 覆盖定义的帧率；hold 不循环；opts.hide(trackName) 返回 true 就不画；opts.group(trackName) 只画这一组
function drawDeep(def, anim, time, fps, hold, opts = {}) {
  const [s, e] = def.range(anim || '');
  const n = e - s + 1;
  const fpos = time * (fps || def.fps);
  const ff = hold ? s + Math.min(Math.max(fpos, 0), n - 1) : s + (((fpos % n) + n) % n);
  const f0 = Math.floor(ff), frac = ff - f0;
  let f1 = f0 + 1; if (f1 > e) f1 = hold ? e : s;
  for (const tr of def.tracks) {
    if (tr.name.startsWith('anim_') && !tr.frames.some((f) => f.i)) continue;
    if (opts.hide && opts.hide(tr.name)) continue;
    if (opts.group && opts.group(tr.name) === false) continue;
    const T = lerpF(tr, f0, f1, (hold && f0 >= e) ? 0 : frac);
    if (!T || T.f === -1) continue;
    if (T.text && T.text.startsWith('attacher__')) {
      // 这段 attacher 从哪一帧开始（同一段文字连续不断）
      let k = f0; while (k - 1 >= s && tr.frames[k - 1].text === T.text && tr.frames[k - 1].f !== -1) k--;
      const local = (ff - k) / (fps || def.fps);
      const at = parseAtt(T.text), sub = R[at.name.toLowerCase()];
      if (sub) { g.save(); applyT(T); g.globalAlpha *= T.a; drawDeep(sub, at.anim, local, at.fps, at.hold, { hide: opts.subHide }); g.restore(); }
      continue;
    }
    if (!T.i) continue;
    const im = def.images.get(T.i); if (!im) continue;
    g.save(); applyT(T); g.globalAlpha *= T.a; g.drawImage(im, 0, 0); g.restore();
  }
}

// ---------------- 原片尾动画（音乐时间 → 三段） ----------------
const MV = ['Credits_Main', 'Credits_Main2', 'Credits_Main3'];
const MV_OFFSET = 0;   // 片尾动画时间 = 音乐时间 + 偏移（歌词字比 LRC 早约 0.85 s，整片时再对）
function groupOf(name) {
  if (name.startsWith('Background')) return 1;
  if (name.startsWith('attacher__Zombie') || name.startsWith('attacher__undead') || name.startsWith('attacher__DiscoLights')) return 2;
  if (name.startsWith('Words') || name.startsWith('SpotFront') || name.startsWith('attacher__cattail')) return 3;
  return 0;
}
function drawMV(t) {
  let mt = t + MV_OFFSET, i = 0;
  for (; i < 3; i++) { const d = R[MV[i].toLowerCase()]; const len = d.tracks[0].frames.length / d.fps; if (mt < len || i === 2) break; mt -= len; }
  const d = R[MV[i].toLowerCase()];
  for (const grp of [1, 0, 2, 3]) drawDeep(d, null, mt, d.fps, true, { group: (n) => groupOf(n) === grp, hide: (n) => n.startsWith('Words') });
}

// ---------------- 叠层：行 ----------------
const ROWS = [   // 从下往上 = 醒来顺序
  { name: '军鼓+踩镲', wake: 58.43, color: '#ffd23f', drum: 'snare', plant: 'Puffshroom', scale: 1.25 },
  { name: '底鼓', wake: 61.86, color: '#ff8a3d', drum: 'kick', plant: 'DoomShroom', scale: 0.95 },
  { name: '贝斯', wake: 65.28, color: '#7bd389', plant: 'Fumeshroom', scale: 0.95 },
  { name: '高音点缀', wake: 68.71, color: '#c58bff', plant: 'ScaredyShroom', scale: 0.95 },
  { name: '钢琴', wake: 72.14, color: '#8fa8ff', plant: 'Hypnoshroom', scale: 0.95 },
  { name: '叮咚', wake: 75.40, color: '#4fd1e8', drum: 'ring', plant: 'IceShroom', scale: 0.95 },   // B 段不敲，副歌 75.4 回来
  { name: '和声', wake: 79.37, color: '#ff7ac6', plant: 'Magnetshroom', scale: 0.9 },     // 79.39 句首
  { name: '向日葵', wake: 83.91, color: '#ffe066', plant: 'SunShroom', scale: 1.0, awakeAnim: 'anim_bigidle' },
];
const T_BEAT = 0.42857, PH = 0.142, BAR = 4 * T_BEAT;
const NR = ROWS.length, GRID_TOP = 236, GRID_BOTTOM = 1030, ROW_H = (GRID_BOTTOM - GRID_TOP) / NR;
const ZX = 0, ZW = 176, COL0 = 184, CELLS = 16, CELL = 66, GRID_R = COL0 + CELLS * CELL;
const STAGE_X = GRID_R + 14;
const rowTop = (r) => GRID_BOTTOM - (r + 1) * ROW_H;
let EV = {};
const LRC = [];

function drawLawn(t) {
  const bg = A.lawn;
  // 草坪：按原图 2×2 明暗棋盘取格子
  for (let r = 0; r < NR; r++) for (let c = -3; c < CELLS; c++) {
    const sr = (NR - 1 - r) % 4, sc = ((c - 2) % 8 + 8) % 8;
    const sy = 80 + sr * 100 + 8;
    g.drawImage(bg, 260 + sc * 80, sy, 80, 84, COL0 + c * CELL - 1, rowTop(r) - 1, CELL + 2, ROW_H + 2);
  }
  // 篱笆后面：夜空
  const sky = g.createLinearGradient(0, 0, 0, GRID_TOP);
  sky.addColorStop(0, '#07082a'); sky.addColorStop(1, '#1d2370');
  g.fillStyle = sky; g.fillRect(0, 0, STAGE_X, GRID_TOP);
  // 石板路
  for (let x = 0; x < STAGE_X; x += 300) g.drawImage(bg, 330, 576, 300, 24, x, GRID_BOTTOM, 300, H - GRID_BOTTOM);
}
function awake(row, t) { return t >= row.wake; }
function drawRows(t) {
  const bar0 = PH + Math.floor((t - PH) / BAR) * BAR;
  const ph = (t - bar0) / BAR;
  for (let r = 0; r < NR; r++) {
    const row = ROWS[r], on = awake(row, t), y0 = rowTop(r);
    if (!on) { g.fillStyle = 'rgba(4,6,20,.55)'; g.fillRect(COL0 - 2, y0, GRID_R - COL0 + 4, ROW_H); }
    // 行名
    g.font = `34px "${FONT_CN}"`; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.75)'; g.fillStyle = on ? row.color : 'rgba(200,200,210,.45)';
    g.strokeText(row.name, COL0 + 10, y0 + 22); g.fillText(row.name, COL0 + 10, y0 + 22);
    if (!on) continue;
    // 音符垫
    const ev = EV[row.name] || [];
    const ps = ev.filter((e) => e[3] != null).map((e) => e[3]).sort((a, b) => a - b);
    const pMin = ps.length ? ps[Math.floor(ps.length * 0.03)] : 60, pMax = ps.length ? Math.max(pMin + 6, ps[Math.floor(ps.length * 0.97)]) : 72;
    for (let ei = 0; ei < ev.length; ei++) {
      const [et, vel, dur0, pitch0] = ev[ei];
      const pitch = pitch0 == null ? null : Math.min(pMax, Math.max(pMin, pitch0));
      const dur = Math.max(0.06, dur0);
      if (et < bar0 - 0.05 || et >= bar0 + BAR) continue;
      if (et < row.wake - 0.02) continue;
      const x = COL0 + ((et - bar0) / BAR) * CELLS * CELL;
      const passed = et <= t;
      const yc = pitch != null ? y0 + ROW_H - 14 - ((pitch - pMin) / (pMax - pMin)) * (ROW_H - 46) : y0 + ROW_H * 0.6;
      const a = passed ? 1 : 0.45;
      g.save(); g.globalAlpha = a;
      if (row.drum === 'kick') { const rr = 12 + 14 * vel; g.fillStyle = row.color; g.beginPath(); g.arc(x + 12, yc, rr, 0, Math.PI * 2); g.fill(); }
      else if (row.drum === 'snare') { const rr = 9 + 9 * vel; g.strokeStyle = row.color; g.lineWidth = 6; g.beginPath(); g.moveTo(x + 4, yc - rr); g.lineTo(x + 4 + 2 * rr, yc + rr); g.moveTo(x + 4 + 2 * rr, yc - rr); g.lineTo(x + 4, yc + rr); g.stroke(); }
      else if (row.drum === 'ring') { g.strokeStyle = row.color; g.lineWidth = 5; g.beginPath(); g.arc(x + 12, yc, 10 + 10 * vel, 0, Math.PI * 2); g.stroke(); }
      else {
        const w = Math.max(14, Math.min(dur, BAR) / BAR * CELLS * CELL - 4), h = pitch != null ? 14 : 18 + 16 * vel;
        g.fillStyle = row.color; roundRect(x, yc - h / 2, Math.min(w, GRID_R - x - 2), h, 6); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2; g.stroke();
      }
      g.restore();
    }
  }
  // 播放头
  const px = COL0 + ph * CELLS * CELL;
  const pg = g.createLinearGradient(px - 30, 0, px + 4, 0);
  pg.addColorStop(0, 'rgba(255,255,255,0)'); pg.addColorStop(1, 'rgba(255,255,255,.55)');
  g.fillStyle = pg; g.fillRect(px - 30, GRID_TOP, 34, GRID_BOTTOM - GRID_TOP);
}
function roundRect(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

function drawPlants(t) {
  // 每行一只蘑菇：没醒 = 游戏里的睡觉动画 + 暗；醒了 = 待机动画
  for (let r = NR - 1; r >= 0; r--) {
    const row = ROWS[r], on = awake(row, t), y0 = rowTop(r);
    const footY = y0 + ROW_H - 10, cx = 96, d = R[row.plant.toLowerCase()];
    g.save();
    g.globalAlpha = 0.85; g.drawImage(A.shadow, cx - 40, footY - 18, 80, 28); g.globalAlpha = 1;
    const s = row.scale || 1.1, an = on ? (row.awakeAnim || 'anim_idle') : 'anim_sleep';
    g.translate(cx - 40 * s, footY - 78 * s); g.scale(s, s);
    if (!on) g.filter = 'brightness(0.55) saturate(0.6)';
    drawDeep(d, an, t, null, false);
    g.restore();
    if (!on) {   // Zzz
      g.save(); g.globalAlpha = 0.85; g.font = `30px "${FONT_LATIN}"`; g.fillStyle = '#cfe0ff'; g.textAlign = 'left';
      const k = ((t * 0.6 + r * 0.37) % 1);
      g.fillText('z', cx + 26 + 10 * k, y0 + 30 - 18 * k); g.restore();
    }
  }
}

// 右边舞台：原片尾的舞台、音箱、彩灯；向日葵在台上唱（醒了才出来）
function drawStage(t) {
  const x0 = STAGE_X, w = W - x0;
  const bgG = g.createLinearGradient(0, 0, 0, H);
  bgG.addColorStop(0, '#05030f'); bgG.addColorStop(1, '#140a26');
  g.fillStyle = bgG; g.fillRect(x0, 0, w, H);
  const sun = ROWS[NR - 1], on = t >= sun.wake;
  const lit = on ? Math.min(1, (t - sun.wake) / 0.6) : 0;
  // 舞台、向日葵、麦克风照原片尾里的相对位置摆（Credits_Main：舞台 attacher (121.1,−38.4)，向日葵 (358.4,129.5)，麦克风 (404.7,140.1)×0.8）
  const k = 1.95, cx = x0 + w / 2, tx = cx - 396 * k, ty = 300 - 65.7 * k;
  const st = R['credits_stage'];
  g.save(); g.translate(tx, ty); g.scale(k, k);
  if (!on) g.filter = 'brightness(0.32) saturate(0.4)';
  g.save(); g.translate(121.1, -38.4); drawDeep(st, null, on ? t - sun.wake : 0, on ? 12.25 : 0.0001, false); g.restore();
  g.restore();
  if (lit > 0) {
    // 聚光灯
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 * lit;
    const rg = g.createRadialGradient(cx, ty + 200 * k, 20, cx, ty + 200 * k, 360);
    rg.addColorStop(0, 'rgba(255,240,190,.8)'); rg.addColorStop(1, 'rgba(255,240,190,0)');
    g.fillStyle = rg; g.beginPath(); g.moveTo(cx - 60, 0); g.lineTo(cx + 60, 0); g.lineTo(cx + 230, ty + 250 * k); g.lineTo(cx - 230, ty + 250 * k); g.closePath(); g.fill();
    g.restore();
    // 向日葵从台下升起 + 麦克风
    const rise = (1 - lit) * 60;
    g.save(); g.translate(tx, ty); g.scale(k, k);
    g.beginPath(); g.rect(0, -400, 1000, 400 + 230); g.clip();   // 升起时台面以下不露
    g.save(); g.translate(358.4, 129.5 + rise); drawDeep(R['sunflower'], 'anim_idle', t - sun.wake, 21.875, false); g.restore();
    g.restore();
    g.save(); g.translate(tx, ty); g.scale(k, k);
    const m = A.mic; g.drawImage(m, 404.7, 140.1, m.width * 0.8, m.height * 0.8);
    g.restore();
  }
}

// ---------------- 字幕 ----------------
function stroked(text, x, y, font, fill, lw = 10, align = 'center') {
  g.font = font; g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = lw; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(text, x, y);
  g.fillStyle = fill; g.fillText(text, x, y);
}
function caption(text, sub, cx) {
  const i = text.indexOf('：');
  g.font = `92px "${FONT_CN}"`;
  if (i > 0) {
    const a = text.slice(0, i + 1), b = text.slice(i + 1);
    const wa = g.measureText(a).width, wb = g.measureText(b).width, x = cx - (wa + wb) / 2;
    stroked(a, x, 92, `92px "${FONT_CN}"`, CAPC, 12, 'left'); stroked(b, x + wa, 92, `92px "${FONT_CN}"`, '#fff', 12, 'left');
  } else stroked(text, cx, 92, `92px "${FONT_CN}"`, '#fff', 12);
  if (sub) stroked(sub, cx, 178, `58px "${FONT_CN}"`, '#e8e8f0', 9);
}
let CAPC = '#fff';
function lyric(t, cx, y, size = 64, maxW = 1800) {
  let cur = null; for (const [lt, s] of LRC) if (lt <= t + 0.05) cur = s;
  if (!cur) return;
  let sz = size; g.font = `${sz}px "${FONT_LATIN}"`;
  while (g.measureText(cur).width > maxW && sz > 20) { sz -= 2; g.font = `${sz}px "${FONT_LATIN}"`; }
  stroked(cur, cx, y, `${sz}px "${FONT_LATIN}"`, '#fff6c8', 11);
}

// ---------------- 三张关键帧 ----------------
const KF = +(new URLSearchParams(location.search).get('kf') || 1);
const A = {};
window.renderFrame = (t) => {
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.filter = 'none'; g.globalAlpha = 1;
  if (KF === 1) {
    // 原片尾 800×600 等比放大铺满宽，上下裁掉
    const s = 1.9;
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.save(); g.translate(125, -30); g.scale(s, s); drawMV(t); g.restore();
    const top = g.createLinearGradient(0, 0, 0, 250); top.addColorStop(0, 'rgba(0,0,0,.6)'); top.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = top; g.fillRect(0, 0, W, 250);
    stroked('Zombies on Your Lawn', W / 2, 92, `110px "${FONT_LATIN}"`, '#ffe066', 14);
    stroked('植物大战僵尸 · 片尾曲', W / 2, 190, `58px "${FONT_CN}"`, '#fff', 9);
    lyric(t, W / 2, 1010, 72);
    return;
  }
  drawLawn(t); drawRows(t); drawPlants(t); drawStage(t);
  const bot = g.createLinearGradient(0, H - 150, 0, H); bot.addColorStop(0, 'rgba(0,0,0,0)'); bot.addColorStop(1, 'rgba(0,0,0,.7)');
  g.fillStyle = bot; g.fillRect(STAGE_X, H - 150, W - STAGE_X, 150);
  if (KF === 2) { CAPC = ROWS[5].color; caption('叮咚：只敲 D、F♯、A 三个音', null, STAGE_X / 2); }
  if (KF === 3) { CAPC = ROWS[7].color; caption('向日葵：最后一个开口', null, STAGE_X / 2); lyric(t, STAGE_X + (W - STAGE_X) / 2, 985, 56, W - STAGE_X - 50); }
};

async function loadFonts() {
  const chars = '植物大战僵尸·片尾曲叮咚：只敲三个音向日葵最后一开口底鼓军踩镲贝斯钢琴高点缀和声D、F♯A';
  const href = `https://fonts.googleapis.com/css2?family=${FONT_CN.replace(/ /g, '+')}&family=${FONT_LATIN.replace(/ /g, '+')}&text=${encodeURIComponent(chars + "ZombiesonYourLawnThere'sazombieonyourlawn+")}&display=block`;
  const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = href; document.head.appendChild(link);
  await new Promise((r) => { link.onload = r; link.onerror = r; setTimeout(r, 30000); });
  await document.fonts.load(`92px "${FONT_CN}"`, chars);
  await document.fonts.load(`110px "${FONT_LATIN}"`, 'Zombies');
}
(async () => {
  try {
    IMAP = await (await fetch(DER + 'images.json')).json();
    await loadImageMap(DER + 'images.json', GAME);
    const names = [...MV, 'Credits_stage', 'SunFlower', 'DoomShroom', 'Puffshroom', 'Fumeshroom', 'IceShroom', 'Hypnoshroom', 'ScaredyShroom', 'Magnetshroom', 'SunShroom'];
    await Promise.all(names.map(loadDef));
    for (const [k, p] of defs) { const d = await p; if (d) R[k] = d; }
    A.lawn = await img('IMAGE_BACKGROUND2');
    A.shadow = await img('IMAGE_PLANTSHADOW');
    A.mic = await img('IMAGE_REANIM_CREDITS_MIC');
    EV = await (await fetch(EPD + 'audio/events_秒.json')).json();
    const lrc = await (await fetch(EPD + 'audio/lyrics.json')).json();
    LRC.push(...lrc);
    await loadFonts();
    window.__ready = true;
  } catch (e) { window.__error = String(e && e.stack || e); console.error(e); }
})();
