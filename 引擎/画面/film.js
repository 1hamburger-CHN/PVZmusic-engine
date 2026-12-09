// PvZ 音乐拆解片的通用画面（第 17 期 Graze the Roof 的做法，推广到所有地图）。
// 地图铺成音序器：一行 = 原曲的一层，16 格 = 1 小节的 16 分音符；每行左边一只蘑菇。
// 游戏规则讲故事：夜里蘑菇全醒（完整音乐）；天亮睡着（静音）；咖啡豆一层一层叫醒；再入夜全部归位。
// renderFrame(t) 只依赖 t，所以多个渲染进程可以按任意顺序画帧。
// 一期的全部差异都在 <期>/工程文件/episode.js；地图的画法在 场景/<map>.js。
import { loadImageMap, getImage, ReanimDef, drawReanim, reanimBounds } from './reanim.js';
import { parseKey, spellEvents, MUSIC_CHARS } from './乐理.js';

const q = new URLSearchParams(location.search);
const EPNAME = q.get('ep');
// 模块加载失败也要让渲染器知道（否则只会等到超时）
const fail = (e) => { console.error('boot failed', e.stack || e); window.__error = String(e.stack || e); throw e; };
const EP = await import(`/${encodeURIComponent(EPNAME)}/工程文件/episode.js`).catch(fail);
const { FPS, W, H, ROW, WIN, BAR, PRE, SEQ, T, DURATION, LAYER_ORDER, ENTRY, DROP, FINAL, OUTRO, layerOn, CAPTIONS } = EP;
const SC = EP.场景;
const SCENE = (await import(`./场景/${SC.map}.js`).catch(fail)).default;
// 叠加层（可选）：episode.js 导出 叠加 = '3d/scene3d.js' 之类，在世界画完、字幕之前画上去（排山倒海的 3D 段）
const OV = EP.叠加 ? await import(`/${encodeURIComponent(EPNAME)}/工程文件/${EP.叠加}`).catch(fail) : null;

const cv = document.getElementById('c');
cv.addEventListener('contextlost', () => { window.__lost = true; });
const g = cv.getContext('2d');

// ---------------------------------------------------------------- layout
const ROWS = LAYER_ORDER.length;
const ROW_H = SC.rowH || 92;
const GRID_TOP = SC.gridTop ?? (1040 - ROWS * ROW_H);   // 网格底边固定在 1040（第 17 期：9 行 × 92 = 212..1040）
const CELL_W = SC.cellW || 104, COL0_X = 24;   // col 0 = label, col 1 = plant, cols 2..17 = sixteenth steps（场景.cellW 可以收窄，给右边留地方）
// 场景.lampW：植物和音符格之间再空一窄列（浓雾期放路灯花），音符格整体右移
const LAMP_W = SC.lampW || 0;
// 场景.labelW / plantW：行名列、植物列的宽度（默认各一格）。选卡期一小节 24 格、格子很窄，植物列单独放宽
const LABEL_W = SC.labelW || CELL_W, PLANT_W = SC.plantW || CELL_W;
const STEP_X0 = COL0_X + LABEL_W + PLANT_W + LAMP_W;
const rowTop = (r) => GRID_TOP + (ROWS - 1 - r) * ROW_H;
const rowMid = (r) => rowTop(r) + ROW_H / 2;
const GRID_BOTTOM = GRID_TOP + ROWS * ROW_H;
// 场景.steps：一小节几格（默认 16 = 16 分音符；片尾曲是三连音节奏，用 12 = 每拍 3 格）
const STEPS = SC.steps || 16, STEP_ROWS = EP.barRows / STEPS;   // tracker rows per step
const GRID_W = STEPS * CELL_W + LABEL_W + PLANT_W + LAMP_W;


const LAYER = {};
LAYER_ORDER.forEach((l, i) => { LAYER[l] = { ...SC.LAYER[l], row: i }; });
const DRUM_PADS = new Set(['hat', 'kick', 'snare', 'scratch', 'drum']);
const isDrum = (l) => LAYER[l].drum ?? DRUM_PADS.has(LAYER[l].pad);
// 场景.wake = 'plant'：左边是不会睡觉的植物（比如泳池章节的植物）。没轮到的行只画半透明的种植预览（游戏里拿着种子包时格子上的虚影），
// 轮到时种子包落下、植物种下去（草地溅土，水里溅水花）。默认（蘑菇）是咖啡豆叫醒。
const PLANT_MODE = SC.wake === 'plant';
// 场景.wake = 'bowl'（坚果保龄球期 11-13）：植物不睡（白天关、不是蘑菇），没开的行只是暗着、植物自己慢慢待机；
// 开一行 = 从植物前面滚出一颗坚果（游戏保龄球的 anim_face 转着滚），滚过的格子亮起来；drop = 一颗爆炸坚果滚进来炸开，灯全灭。
// 参数在 episode 的 保龄 = { lead, dur, dropRow, dropX, dropRoll }
const BOWL_MODE = SC.wake === 'bowl';
const BL = EP.保龄 || { lead: 0.12, dur: 1.2 };
// 场景.wake = 'vase'（解谜 Cerebrawl 期 11-13）：整片夜里（砸罐子、我是僵尸都在黑夜前院，Board.cpp）。没开的行，植物扣在罐子里
// （Scary_Pot.png 绿叶罐 = 里面是植物）；开一行 = 锤子敲下（Hammer.reanim anim_open_pot，40 fps 放一遍），罐子碎（VaseShatterLeaf 粒子），
// 植物露出来。drop = 罐子从天上落下、从上往下一个个扣住（第一层除外）；退场、片尾也是罐子落回来扣住。参数 episode 的 罐子 = { fall, scale, col }
const VASE_MODE = SC.wake === 'vase';
const VS = { fall: 0.34, scale: 0.95, col: 1, ...(EP.罐子 || {}) };
// 场景.wake = 'phono'（禅境花园期 11-18）：植物不睡（禅境花园温室，白天植物），没开的行 = 植物有需求：头上冒“想听音乐”气泡
// （ZenGarden::DrawPlantOverlay：plantspeechbubble + zen_need_icons 第 3 格留声机），这一行暗着；开一行 = 留声机放给它听
// （ZenGarden_phonograph 动画，mAnimRate 20），放完需求满足 → 开心（STATE_ZEN_GARDEN_HAPPY）：花盆冒光点（PottedZenGlow 粒子）。
// drop = 气泡从上往下一个个冒出来（第一层除外）；退场、片尾气泡回来。参数在 episode 的 留声机 = { lead }
const PHONO_MODE = SC.wake === 'phono';
const PH = { lead: 37 / 20, ...(EP.留声机 || {}) };
// 场景.ground = true：按每只植物动画的实际包围盒，把它的最低点放到锚点上（不再靠手调 dy，避免悬空）
const GROUND = !!SC.ground;

// ---------------------------------------------------------------- helpers
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const easeOutBack = (x) => { x = clamp(x); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const hash = (a, b = 0) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function mix(a, b, k) {
  const A1 = parseInt(a.slice(1), 16), B1 = parseInt(b.slice(1), 16);
  const r = Math.round((A1 >> 16) * (1 - k) + (B1 >> 16) * k), gg = Math.round(((A1 >> 8) & 255) * (1 - k) + ((B1 >> 8) & 255) * k), bb = Math.round((A1 & 255) * (1 - k) + (B1 & 255) * k);
  return '#' + ((r << 16) | (gg << 8) | bb).toString(16).padStart(6, '0');
}
function roundRect(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
// Chrome 显存紧张时会回收 2D canvas 的 GPU 存储（contextlost），恢复后是空白的：缓存的天空、瓦片就画不出来，整帧发黑
// （屋顶重置 11-12：5 分钟的片子跑到后段，8 个渲染进程里有一个坏掉，约 1/7 的帧黑底）。
// 记下来，渲染器每帧查 window.__lost，丢了就重启这个进程再画这一帧。
window.__lost = false;
const watchLost = (c) => c.addEventListener('contextlost', () => { window.__lost = true; });
function canvas(w = W, h = H) { const c = document.createElement('canvas'); c.width = w; c.height = h; watchLost(c); return c; }
// 不发 contextlost 就把内容丢了的情况也要抓：一块和缓存背景一样大的金丝雀 canvas 填固定颜色，每帧取一个像素对一下
const CANARY = canvas(), PROBE = document.createElement('canvas');
{ const k = CANARY.getContext('2d'); k.fillStyle = 'rgb(18,52,86)'; k.fillRect(0, 0, W, H); PROBE.width = PROBE.height = 1; }
window.__canaryOk = () => {
  const p = PROBE.getContext('2d', { willReadFrequently: true });
  p.clearRect(0, 0, 1, 1); p.drawImage(CANARY, W / 2, H / 2, 1, 1, 0, 0, 1, 1);
  const d = p.getImageData(0, 0, 1, 1).data;
  return d[0] === 18 && d[1] === 52 && d[2] === 86;
};

// ---------------------------------------------------------------- assets
const FONT_CN = 'ZCOOL KuaiLe';
const FONT_LATIN = 'Luckiest Guy';
const TITLE = EP.曲目.title;
const END_LINES = EP.片尾;
async function loadFonts() {
  const texts = [];
  for (const c of CAPTIONS) texts.push(c.text, c.sub || '', c.hook || '', ...(c.subs || []).map((x) => x[1]));
  for (const l of Object.values(LAYER)) texts.push(l.name, l.ch, ...(l.rename || []).map((r) => r[2]));
  texts.push(END_LINES.join(''), '0123456789CH–·ABCDEFG#' + MUSIC_CHARS, '蓝调音回声');
  if (EP.封面) for (const k of ['h', 'v']) for (const L of EP.封面[k] || []) texts.push(L[0]);
  if (SC.extraText) texts.push(SC.extraText);
  if (EP.READY_TEXT) texts.push(EP.READY_TEXT.join(''));
  const chars = [...new Set(texts.join(''))].join('');
  const href = `https://fonts.googleapis.com/css2?family=${FONT_CN.replace(/ /g, '+')}&family=${FONT_LATIN.replace(/ /g, '+')}&text=${encodeURIComponent(chars + TITLE.replace(/ /g, ''))}&display=block`;
  const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = href; document.head.appendChild(link);
  await new Promise((r, j) => { link.onload = r; link.onerror = r; setTimeout(() => j(new Error('Google Fonts 30 秒没响应（要联网）')), 30000); });
  await document.fonts.load(`92px "${FONT_CN}"`, chars);
  await document.fonts.load(`120px "${FONT_LATIN}"`, TITLE);
  const fams = [...document.fonts];
  const ok = fams.filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, ''));
  if (!ok.includes(FONT_CN) || !ok.includes(FONT_LATIN) || fams.some((f) => f.status === 'error')) throw new Error('fonts not loaded（字体从 Google Fonts 在线取，要联网）: ' + ok.join(','));
}

const GAME = '/' + encodeURIComponent('游戏本体') + '/';
const DER = GAME + encodeURIComponent('_派生') + '/';
const A = {};
const img = (id) => getImage(id, GAME);
async function loadAssets() {
  await loadImageMap(DER + 'images.json', GAME);
  const names = [...new Set(Object.values(LAYER).map((l) => l.plant)), 'Pot', 'Coffeebean', 'Z', ...(PLANT_MODE ? ['splash'] : []), ...(SCENE.reanims || []), ...(EP.READY !== undefined ? ['StartReadySetPlant'] : [])];
  await Promise.all(names.map(async (n) => { A[n] = await ReanimDef.load(n, DER + 'reanim/', GAME); }));
  A.approaching = await img('images/APPROACHING.png');
  if (BOWL_MODE) {
    A.powie = await img('particles/ExplosionPowie.png'); A.cloud = await img('particles/ExplosionCloud.png');
    if (!A.Wallnut) A.Wallnut = await ReanimDef.load('Wallnut', DER + 'reanim/', GAME);
  }
  if (PLANT_MODE) { A.seeds = await img('IMAGE_SEEDS'); A.dirt = await img('IMAGE_DIRTSMALL'); }
  if (VASE_MODE) {
    A.pot = await img('IMAGE_SCARY_POT'); A.chunks = await img('IMAGE_VASE_CHUNKS');
    A.Hammer = await ReanimDef.load('Hammer', DER + 'reanim/', GAME);
  }
  if (PHONO_MODE) {
    A.Phono = await ReanimDef.load('ZenGarden_phonograph', DER + 'reanim/', GAME);
    A.bubble = await img('IMAGE_PLANTSPEECHBUBBLE'); A.needIcons = await img('images/zen_need_icons.png');
    A.glowP = await img('particles/Glow_particle2.png');
  }
  A.clouds = await Promise.all([4, 5, 7, 6].map((k) => img('IMAGE_REANIM_SELECTORSCREEN_CLOUD' + k)));
  A.events = await (await fetch(`/${encodeURIComponent(EPNAME)}/工程文件/audio/events.json`)).json();
  // 写了 调 的工程按调拼音名（见 乐理.js）；没写的老工程照旧用 tracker 原名
  if (EP.调) spellEvents(A.events, parseKey(EP.调.key), EP.调.拼写, (l) => !LAYER[l] || isDrum(l), EP.SEQ);
  await SCENE.load(ctx);
}

// 场景模块拿到的上下文
const S = {};
const ctx = {
  EP, SC, A, S, g, img, W, H, ROWS, ROW_H, GRID_TOP, GRID_BOTTOM, GRID_W, CELL_W, COL0_X, STEP_X0, LAMP_W, LABEL_W, PLANT_W, LAYER, LAYER_ORDER, DURATION,
  rowTop, rowMid, hash, hexA, mix, canvas, clamp, ease, drawReanim, T, PRE, BAR, FINAL, OUTRO, DROP,
  get night() { return night; }, get awake() { return awake; }, get hitEnv() { return hitEnv; }, get NOTES() { return NOTES; },
};

// ---------------------------------------------------------------- music data on the film clock
const NOTES = {};
function buildNotes() {
  for (const l of LAYER_ORDER) NOTES[l] = [];
  const push = (w, k, from = 0) => {
    for (const e of A.events[w]) {
      if (e.row < from) continue;
      const t = T(k, e.tRow ?? e.row);   // tRow：真实起音的行号（片尾曲：垫子吸到格子上，闪的时刻不吸），没有就用 row
      if (!LAYER[e.layer] || !layerOn(e.layer, t + 1e-6)) continue;
      NOTES[e.layer].push({ t, step: (e.row % EP.barRows) / STEP_ROWS, bar: Math.floor((T(k, e.row) - PRE + 1e-6) / BAR), note: e.note, name: e.spelled ?? e.name.replace(/-?\d+$/, ''), vol: e.vol, echo: e.echo, len: e.len * ROW, ch: e.ch, ins: e.ins });
    }
  };
  if (EP.混音.pre) push(EP.混音.pre, -1, Math.round(WIN / ROW) - Math.round(PRE / ROW));
  SEQ.forEach((w, k) => push(w, k));
  for (const l of LAYER_ORDER) NOTES[l].sort((a, b) => a.t - b.t);
}
function lastBefore(arr, t) { let lo = 0, hi = arr.length - 1, ans = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { ans = m; lo = m + 1; } else hi = m - 1; } return ans; }
function hitEnv(layer, t, tau = 0.12) {
  const arr = NOTES[layer]; if (!arr) return 0;
  let i = lastBefore(arr, t), v = 0;
  for (let k = 0; k < 8 && i >= 0; k++, i--) { const n = arr[i]; if (n.echo) continue; if (t - n.t > 6 * tau) break; v = Math.max(v, (n.vol / 64) * Math.exp(-(t - n.t) / tau)); }
  return v;
}

// ---------------------------------------------------------------- day / night and who is awake
const DAWN_END = T(OUTRO, 20);
// 场景.flip = true：昼夜反过来（白天关，比如泳池）——钩子和全部归位是白天，drop 后的叠层段是夜里，结尾天黑。
// 舞台效果（全部归位的聚光灯）跟着 stageNight 走，不受 flip 影响。
// 场景.alwaysNight = true：整片都是夜里（浓雾关）——蘑菇一直醒着，不天亮、不撒咖啡豆；哪一层没响由场景自己表现（雾）
function night(t) { return SC.alwaysDay ? 0 : SC.alwaysNight ? 1 : SC.flip ? flipNight(t) : stageNight(t); }
// 翻转后的昼夜都是慢慢变的（用户要平滑过渡，不要一下切换）：
// 天黑：钩子第二个窗口后半 → drop 后半小节；天亮：全部归位前半个窗口 → 进去后半小节；片尾：OUTRO 开头 → 第 40 行
function flipNight(t) {
  const ramp = (a, b) => ease((t - a) / (b - a));
  if (t < T(FINAL - 1, 32)) return ramp(T(DROP - 1, 32), T(DROP, 16));
  if (t < T(OUTRO)) return 1 - ramp(T(FINAL - 1, 32), T(FINAL, 16));
  return ramp(T(OUTRO), T(OUTRO, 40));
}
function stageNight(t) {
  if (t < T(DROP)) return 1;
  if (t < T(DROP) + 0.35) return 1 - ease((t - T(DROP)) / 0.35);
  if (t < T(FINAL)) return 0;
  if (t < T(OUTRO, 4)) return ease((t - T(FINAL)) / 0.45);
  return 1 - ease((t - T(OUTRO, 4)) / (DAWN_END - T(OUTRO, 4)));
}
const FIRST = LAYER_ORDER[0];
// 夜里蘑菇不睡（不翻转昼夜的场景才按这个走）
const nightUp = (t) => !SC.flip && !PLANT_MODE && night(t) > 0.5;
// 第一层一般在 drop 那一下就醒；ENTRY 写得比 drop 晚（drop 后先安静一段，比如僵王博士期），就和别的层一样到点才醒
function wakeTime(l) { const [w, r] = ENTRY[l]; return l === FIRST && T(w, r) <= T(DROP) ? T(DROP) : T(w, r); }
// 没有音乐的时候（drop 后还没有层醒、或 episode 的 MUTE 窗口）播放头不扫
const MUTE = EP.MUTE || [];
const FIRST_SOUND = Math.min(...LAYER_ORDER.map((l) => T(...ENTRY[l])));
const quiet = (t) => (t >= T(DROP) && t < Math.max(T(DROP), FIRST_SOUND)) || MUTE.some((m) => t >= T(m) && t < T(m + 1));
// at dawn after the song they fall asleep: the silent ones first, the last players last
const OUTRO_SLEEP = SC.OUTRO_SLEEP;
const sleepAtEnd = (l) => T(OUTRO, 8) + OUTRO_SLEEP[l];
// 新结尾（episode 可选）：EXIT = {层: [窗口, 行]} 全部归位后逐层退场；REPLAY = { at: 窗口, layers: [...] } 从这个窗口起重放
// 重放时谁醒着由 REPLAY.spans = { 层: [[窗口, 行, 窗口, 行], ...] } 决定：一段里第一次有音时咖啡豆叫醒，这段放完睡回去
const EXIT = EP.EXIT || {}, REPLAY = EP.REPLAY || null;
const exitT = (l) => (EXIT[l] ? T(...EXIT[l]) : Infinity);
const EXIT_START = Math.min(...LAYER_ORDER.map(exitT));
const REPLAY_T = REPLAY ? T(REPLAY.at) : Infinity;
const SPANS = Object.fromEntries(LAYER_ORDER.map((l) => [l, ((REPLAY && REPLAY.spans && REPLAY.spans[l]) || []).map(([w0, r0, w1, r1]) => [T(w0, r0), T(w1, r1)])]));
const replaySpan = (l, t) => SPANS[l].find(([a, b]) => t >= a && t < b);
const replayLastEnd = (l, t) => { let e = null; for (const [, b] of SPANS[l]) if (b <= t) e = b; return e; };
const replayStarts = (l) => SPANS[l].map((s) => s[0]);
function curWake(l, t) { if (t >= REPLAY_T) { const s = replaySpan(l, t); return s ? s[0] : REPLAY_T; } return wakeTime(l); }
function awake(l, t) {
  if (t >= sleepAtEnd(l)) return false;
  if (t >= REPLAY_T) return !!replaySpan(l, t);
  if (t >= exitT(l)) return false;
  if (t < T(DROP) || t >= T(FINAL)) return true;
  return t >= wakeTime(l);
}
function rowLight(l, t) {
  if (awake(l, t)) {
    const tw = curWake(l, t);
    return t >= tw && t < tw + sweepDur(l, tw) && (l !== FIRST || tw > T(DROP)) ? -1 : 1;  // -1 = sweeping on
  }
  const le = t >= REPLAY_T ? replayLastEnd(l, t) : null;
  const ts = t >= sleepAtEnd(l) ? sleepAtEnd(l) : le !== null ? le : t >= exitT(l) ? exitT(l) : T(DROP);
  const since = t - ts - (ts === T(DROP) ? (ROWS - 1 - LAYER[l].row) * 0.025 : 0); // drop: lights go out top-down
  return since < 0 ? 1 : since < 0.22 ? 1 - since / 0.22 : 0;
}

// ---------------------------------------------------------------- drawing
function drawGrid(t) {
  const nt = night(t);
  const layer = (canvasDay, canvasNight, sx, sy, sw, sh) => {
    if (nt < 1) g.drawImage(canvasDay, sx, sy, sw, sh, sx, sy, sw, sh);
    if (nt > 0) { g.globalAlpha *= nt; g.drawImage(canvasNight, sx, sy, sw, sh, sx, sy, sw, sh); g.globalAlpha = 1; }
  };
  layer(S.day.dark, S.night.dark, 0, GRID_TOP - 4, W, H - GRID_TOP + 4);
  for (const l of LAYER_ORDER) {
    const y = rowTop(LAYER[l].row) - 1;
    const lit = rowLight(l, t);
    if (lit === -1) {
      const tw = curWake(l, t), p = (t - tw) / 0.3, wx = BOWL_MODE ? ballX(l, tw, t) : COL0_X + p * GRID_W;
      g.save(); g.beginPath(); g.rect(0, y, Math.max(0, wx), ROW_H + 2); g.clip();
      layer(S.day.lit, S.night.lit, 0, y, W, ROW_H + 2); g.restore();
      // bright leading edge of the sweep
      const lg = g.createLinearGradient(wx - 140, 0, wx, 0); lg.addColorStop(0, hexA(LAYER[l].color, 0)); lg.addColorStop(1, hexA(LAYER[l].color, 0.55));
      g.globalCompositeOperation = 'lighter'; g.fillStyle = lg; g.fillRect(wx - 140, y, 140, ROW_H + 2); g.globalCompositeOperation = 'source-over';
      continue;
    }
    if (lit <= 0) continue;
    g.globalAlpha = lit; layer(S.day.lit, S.night.lit, 0, y, W, ROW_H + 2); g.globalAlpha = 1;
  }
  if (SCENE.afterGrid) SCENE.afterGrid(ctx, t, nt);
}

function barOf(t) { return Math.floor((t - PRE) / BAR); }
// 场景.LAYER[层].voiceIns：鼓类行里混进来的人声采样（保龄球踩镲行的 bellvox），画成带音名的垫子 + 拖音期间从植物发出的声波
// （2026-11-13：bellvox 一声拖 5 秒，原来只画一个小圆点、一闪就没，用户听到“噢——”找不到是哪行）
const isVoiceNote = (l, n) => (LAYER[l].voiceIns || []).includes(n.ins);
function padSize(l, n) {
  const p = LAYER[l].pad;
  if (isVoiceNote(l, n)) return [64, 46];
  if (p === 'hat') return n.ins === SC.hatClosedIns ? [50, 50] : [34, 34];   // closed hat on the beat is the big one
  if (p === 'kick') return [76, 60];
  if (p === 'snare') return [70, 52];
  if (p === 'scratch') return [78, 48];
  if (p === 'drum') return [60, 46];
  return [64, 46];
}
function capNow(t) { return CAPTIONS.find((c) => t >= c.t0 && t < c.t1); }

// episode 的 FREEZE = [窗口号]：这些（静音）窗口里音符垫停在前一个窗口最后一小节，不消失（僵王重置：砸车停的那一窗）
const FREEZE = EP.FREEZE || [];
function drawPads(tReal) {
  const fz = FREEZE.find((m) => tReal >= T(m) && tReal < T(m + 1));
  const t = fz === undefined ? tReal : T(fz) - 1e-3;
  const bar = barOf(t), phase = (t - PRE) / BAR - bar;
  const cap = capNow(t);
  const blueName = cap && cap.blueNote;
  const echoLayer = cap && cap.echoArrows ? cap.layer : null;
  const showEcho = !!echoLayer;   // 讲回声时，所有回声垫都加粗
  const fx = []; // deferred additive glows
  for (const l of LAYER_ORDER) {
    const L = LAYER[l];
    const lightK = rowLight(l, t);
    if (lightK === 0) continue;
    const arr = NOTES[l];
    const y0 = rowMid(L.row);
    const lo = lastBefore(arr, PRE + bar * BAR - 0.5) + 1, hiT = PRE + (bar + 1) * BAR + 0.5;   // 11-28：tRow 可能比格子早/晚，按 n.bar 过滤
    let pmin = 999, pmax = -999;
    for (let i = lo; i < arr.length && arr[i].t < hiT; i++) if (arr[i].bar === bar && !arr[i].echo) { pmin = Math.min(pmin, arr[i].note); pmax = Math.max(pmax, arr[i].note); }
    const pmid = (pmin + pmax) / 2, pspan = Math.max(7, pmax - pmin);
    const melodic = !isDrum(l);
    const drawn = new Set();
    const mains = [];
    for (let i = lo; i < arr.length && arr[i].t < hiT; i++) {
      const n = arr[i];
      if (n.bar !== bar) continue;
      const key = Math.round(n.step * 4) + (n.echo ? 1000 : 0);
      if (drawn.has(key)) continue; drawn.add(key);
      const x = STEP_X0 + n.step * CELL_W + CELL_W / 2;
      // 场景.noteRange：音高把垫子上下错开的最大幅度（px）。默认 24（第 17 期），垫子高 46 时会碰到上下行的边；浓雾期起收小
    const off = melodic && !n.echo ? -((n.note - pmid) / pspan) * (SC.noteRange ?? ROW_H * 24 / 92) : 0;
      const y = y0 + off;
      const dt = tReal - n.t;
      const flash = dt >= 0 ? Math.exp(-dt / 0.16) : 0;
      const pop = dt >= 0 ? 1 + 0.2 * Math.exp(-dt / 0.08) : 1;
      let [w, h] = padSize(l, n);
      const vol = n.echo ? 0.62 : 0.78 + 0.22 * n.vol / 64;
      w *= pop * vol; h *= pop * vol;
      const alphaK = lightK === -1 ? 1 : lightK;
      g.save(); g.globalAlpha = alphaK;
      if (n.echo) {
        g.strokeStyle = hexA(L.color, showEcho ? 1 : 0.7); g.lineWidth = showEcho ? 4 : 3; g.setLineDash([7, 6]);
        roundRect(x - w / 2, y - h / 2, w, h, 12); g.stroke(); g.setLineDash([]);
        g.fillStyle = hexA(L.color, 0.1 + 0.45 * flash); roundRect(x - w / 2, y - h / 2, w, h, 12); g.fill();
      } else {
        mains.push({ x, y, n });
        g.fillStyle = 'rgba(15,4,10,.45)'; roundRect(x - w / 2 + 4, y - h / 2 + 6, w, h, 13); g.fill();
        const fill = flash > 0 ? mix(L.color, '#ffffff', flash * 0.8) : L.color;
        g.fillStyle = hexA(fill, (dt < 0 ? 0.62 : 0.88) + 0.12 * flash); roundRect(x - w / 2, y - h / 2, w, h, 13); g.fill();
        g.strokeStyle = `rgba(255,255,255,${0.55 + 0.45 * flash})`; g.lineWidth = 3; roundRect(x - w / 2, y - h / 2, w, h, 13); g.stroke();
        const p = L.pad;
        if (p === 'hat' && n.ins === SC.hatClosedIns) { g.strokeStyle = 'rgba(80,40,0,.6)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, w * 0.24, 0, Math.PI * 2); g.stroke(); }
        if (p === 'kick') { g.fillStyle = 'rgba(90,10,30,.55)'; g.beginPath(); g.arc(x, y, h * 0.26, 0, Math.PI * 2); g.fill(); }
        if (p === 'snare') { g.strokeStyle = 'rgba(110,20,90,.6)'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 12, y - 10); g.lineTo(x + 12, y + 10); g.moveTo(x + 12, y - 10); g.lineTo(x - 12, y + 10); g.stroke(); }
        if (p === 'scratch') { g.strokeStyle = 'rgba(110,50,0,.7)'; g.lineWidth = 4; g.beginPath(); for (let k = 0; k <= 6; k++) { const xx = x - 24 + k * 8, yy = y + (k % 2 ? -9 : 9); k ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } g.stroke(); }
        if (p === 'drum') { g.strokeStyle = 'rgba(60,30,10,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 14, y); g.lineTo(x + 14, y); g.stroke(); }
        if (melodic || isVoiceNote(l, n)) {
          const blue = blueName && n.name === blueName;
          g.font = `${blue ? 38 : 30}px "${FONT_CN}"`; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.lineWidth = 6; g.strokeStyle = 'rgba(30,10,20,.85)'; g.strokeText(n.name, x, y + 2);
          g.fillStyle = blue ? '#bfe3ff' : '#fff'; g.fillText(n.name, x, y + 2);
          if (blue) fx.push({ kind: 'blue', x, y, w, h, flash });
        }
        if (flash > 0.03) fx.push({ kind: 'glow', x, y, color: L.color, flash, l, p, dt });
      }
      g.restore();
    }
    if (L.voiceIns) {
      // 拖音期间：植物往右一圈圈发声波，越到尾巴越淡
      const P = plantAnchor(l), cy = rowMid(L.row);
      for (let i = lastBefore(arr, t), k = 0; i >= 0 && k < 40; i--, k++) {
        const n = arr[i], dt = t - n.t;
        if (n.echo || !isVoiceNote(l, n) || dt < 0 || dt > n.len) continue;
        const fade = Math.min(1, dt / 0.08) * (1 - dt / n.len) * (lightK === -1 ? 1 : lightK);
        g.save(); g.strokeStyle = L.voiceColor || '#e7d4ff'; g.lineCap = 'round';
        g.shadowColor = L.voiceColor || '#e7d4ff'; g.shadowBlur = 14;
        for (let r = 0; r < 5; r++) {
          const ph = ((dt / 1.4) + r / 5) % 1, rad = 40 + ph * 420;
          g.globalAlpha = fade * Math.min(1, ph * 6) * (1 - ph) * 0.95; g.lineWidth = 7 - 3 * ph;
          g.beginPath(); g.arc(P.x, cy, rad, -Math.min(0.42, 38 / rad), Math.min(0.42, 38 / rad)); g.stroke();
        }
        g.restore();
        break;
      }
    }
    if (echoLayer === l) {
      // arrows main -> its echo (cap.echoArrows steps later)
      const k = cap.echoArrows;
      g.save(); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; g.fillStyle = 'rgba(255,255,255,.85)';
      for (const m of mains) {
        const ex = m.x + k * CELL_W;
        if (ex > STEP_X0 + STEPS * CELL_W) continue;
        const yy = rowTop(L.row) + 14;
        g.beginPath(); g.moveTo(m.x + 10, yy); g.quadraticCurveTo((m.x + ex) / 2, yy - 18, ex - 14, yy); g.stroke();
        g.beginPath(); g.moveTo(ex - 6, yy + 1); g.lineTo(ex - 18, yy - 7); g.lineTo(ex - 16, yy + 7); g.fill();
      }
      g.restore();
    }
  }
  // additive glows / per-instrument hits
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const f of fx) {
    if (f.kind === 'blue') {
      const rg = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, 70);
      rg.addColorStop(0, 'rgba(90,160,255,.55)'); rg.addColorStop(1, 'rgba(90,160,255,0)');
      g.fillStyle = rg; g.fillRect(f.x - 80, f.y - 80, 160, 160);
      continue;
    }
    const r = 95 * (0.55 + f.flash);
    const rg = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
    rg.addColorStop(0, hexA(f.color, 0.6 * f.flash)); rg.addColorStop(1, hexA(f.color, 0));
    g.fillStyle = rg; g.fillRect(f.x - r, f.y - r, 2 * r, 2 * r);
    if (f.p === 'kick') { // shockwave ring
      const rr = 30 + f.dt * 520;
      g.strokeStyle = hexA(f.color, 0.7 * f.flash); g.lineWidth = 6 * f.flash + 1;
      g.beginPath(); g.ellipse(f.x, f.y, rr, rr * 0.55, 0, 0, Math.PI * 2); g.stroke();
    }
    if (f.p === 'snare') { // streak along the row
      const len = 120 + f.dt * 1400;
      const lg = g.createLinearGradient(f.x - len, 0, f.x + len, 0);
      lg.addColorStop(0, hexA(f.color, 0)); lg.addColorStop(0.5, hexA('#ffffff', 0.55 * f.flash)); lg.addColorStop(1, hexA(f.color, 0));
      g.fillStyle = lg; g.fillRect(f.x - len, f.y - 5, 2 * len, 10);
    }
    if (f.p === 'ring') { const rr = 20 + f.dt * 220; g.strokeStyle = hexA('#ffffff', 0.5 * f.flash); g.lineWidth = 3; g.beginPath(); g.arc(f.x, f.y, rr, 0, Math.PI * 2); g.stroke(); }
  }
  g.restore();
  // playhead: bright over awake rows, a thin thread over sleeping ones
  if (quiet(t)) return;
  const px = STEP_X0 + phase * STEPS * CELL_W;
  const beatPulse = Math.exp(-((phase * 4) % 1) * 5);
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const l of LAYER_ORDER) {
    const y = rowTop(LAYER[l].row), lk = rowLight(l, t);
    const a = lk === 0 ? 0.05 : 0.14 + 0.12 * beatPulse;
    const lg = g.createLinearGradient(px - 70, 0, px + 24, 0);
    lg.addColorStop(0, 'rgba(255,250,220,0)'); lg.addColorStop(0.85, `rgba(255,250,220,${a})`); lg.addColorStop(1, 'rgba(255,250,220,0)');
    g.fillStyle = lg; g.fillRect(px - 70, y, 94, ROW_H);
  }
  g.restore();
}

function drawParticles(t) {
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const l of LAYER_ORDER) {
    const L = LAYER[l], arr = NOTES[l];
    let i = lastBefore(arr, t);
    for (let k = 0; k < 10 && i >= 0; k++, i--) {
      const n = arr[i], dt = t - n.t;
      if (dt > 0.7) break;
      if (n.echo || !awake(l, n.t + 0.01)) continue;
      const x = STEP_X0 + n.step * CELL_W + CELL_W / 2, y = rowMid(L.row);
      const cnt = L.pad === 'kick' ? 12 : L.pad === 'hat' ? 3 : 6;
      for (let p = 0; p < cnt; p++) {
        const a = hash(i * 13 + p, L.row) * Math.PI * 2, sp = 70 + 180 * hash(p, i * 7 + L.row);
        const px = x + Math.cos(a) * sp * dt, py = y + Math.sin(a) * sp * dt + 160 * dt * dt;
        g.fillStyle = hexA(L.color, (1 - dt / 0.7) * 0.85);
        g.beginPath(); g.arc(px, py, (L.pad === 'kick' ? 5 : 3.5) * (1 - dt / 0.9), 0, Math.PI * 2); g.fill();
      }
    }
  }
  g.restore();
}

// 场景.potRaise：植物和花盆一起往上抬（禅境花园：花盆要放在竹垫上，不是格子底边）
function plantAnchor(l) { const L = LAYER[l]; return { x: COL0_X + LABEL_W + PLANT_W / 2 + L.dx, y: rowTop(L.row) + ROW_H - 10 - (SC.potRaise || 0) }; }
const BOUNDS = {};
// 场景.potGame = true：按游戏的几何把植物种在花盆上（Plant.cpp PlantDrawHeightOffset）。
// 花盆比格子低 26；盆上的植物 PlantFlowerPotHeightOffset = -5（胆小菇 +5），再加各自的偏移（小喷菇 +5、胆小菇 -14），其余蘑菇合计 -5。
// 引擎画花盆：translate(a) scale(0.82) translate(-40,-62)，所以格子原点 = a + 0.82*(-40, -62-26)。根部 = 植物 anim_idle 包围盒的底边中点。
const POT_K = SC.potScale || 0.82, POT_OFF = { Puffshroom: 0, ScaredyShroom: -14 };
function potFoot(l, a) {
  const L = LAYER[l], b = plantBox(l, L.anim || 'anim_idle'), off = POT_OFF[L.plant] ?? -5, cx = (b.x0 + b.x1) / 2;
  return { x: a.x + POT_K * (-40 + cx), y: a.y + POT_K * (-62 - 26 + off + b.y1), cx, y1: b.y1 };
}
function plantBox(l, anim) { const k = l + '|' + anim; return BOUNDS[k] || (BOUNDS[k] = reanimBounds(A[LAYER[l].plant], anim, 24, GROUND && !SC.potGame)); }
// 种植模式：这一行此刻是不是“还没种”（只画虚影）。钩子和全部归位之后都是种好的
// 有新结尾（EXIT + REPLAY）时：退场那一刻植物变回虚影，“准备—放置—种植”之后重放里这一层第一次有音时种子包落下、重新种上（像开一关新的）
const firstReplay = (l) => (SPANS[l].length ? SPANS[l][0][0] : Infinity);
const replayUnplanted = (l, t) => PLANT_MODE && REPLAY && t >= exitT(l) && t < firstReplay(l);
function unplanted(l, t) { return PLANT_MODE && ((t >= T(DROP) && t < T(FINAL) && l !== FIRST && t < wakeTime(l)) || replayUnplanted(l, t)); }
// drop 那一刻植物从上往下依次变成虚影
function ghostAmount(l, t) {
  if (!unplanted(l, t)) return 0;
  if (replayUnplanted(l, t)) return clamp((t - exitT(l)) / 0.9);
  const since = t - T(DROP) - (ROWS - 1 - LAYER[l].row) * 0.025;
  return clamp(since / (SC.flip ? 0.9 : 0.25));
}
// 射手类植物的头是另一段动画挂在身体的某条轨道上（游戏里 AttachToAnotherReanimation，身体以 anim_idle 为基准姿势）：
// 豌豆射手 anim_head_idle → anim_stem；三线射手 anim_head_idle1/2/3 → anim_head1/2/3。头跟着挂点相对基准帧的位移走。
// 裂荚射手朝后的那个头 anim_splitpea_idle 也挂在 anim_stem 上（浓雾期 11-12 补）
const HEADS = [['anim_head_idle', 'anim_stem'], ['anim_splitpea_idle', 'anim_stem'], ['anim_head_idle1', 'anim_head1'], ['anim_head_idle2', 'anim_head2'], ['anim_head_idle3', 'anim_head3']];
function drawPlantAnim(gg, def, anim, time, opts) {
  drawReanim(gg, def, anim, time, opts);
  // 身体没有 anim_stem 轨道时，游戏把头挂在 anim_idle 轨道上（Plant.cpp PlantInitialize，机枪射手就是这样）
  const has = (k) => def.tracks.some((tr) => tr.name === k);
  const heads = HEADS.map(([h, k]) => [h, k === 'anim_stem' && !has(k) ? 'anim_idle' : k]).filter(([h, k]) => def.anims[h] && has(k));
  if (!heads.length) return;
  const [s, e] = def.range(anim), n = e - s + 1;
  const ff = opts.frame !== undefined ? Math.min(opts.frame, n - 1) : ((time * def.fps * (opts.rate ?? 1)) % n + n) % n;
  for (const [h, k] of heads) {
    const tr = def.tracks.find((x) => x.name === k);
    const f0 = s + Math.floor(ff), f1 = Math.min(f0 + 1, e), fr = ff - Math.floor(ff);
    const A0 = tr.frames[f0], A1 = tr.frames[f1], B = tr.frames[s];
    const dx = A0.x + (A1.x - A0.x) * fr - B.x, dy = A0.y + (A1.y - A0.y) * fr - B.y;
    const [hs, he] = def.range(h);
    gg.save(); gg.translate(dx, dy);
    drawReanim(gg, def, h, time, { ...opts, frame: (ff / n) * (he - hs + 1) });
    gg.restore();
  }
}
function drawPlant(l, t, r, a, isAwake, hit, ghost, sleeping = !isAwake) {
  const L = LAYER[l], def = A[L.plant];
  const live = PLANT_MODE || BOWL_MODE ? true : !sleeping;
  const anim = live ? (L.anim || 'anim_idle') : (L.sleep || 'anim_sleep');
  const [s, e] = def.range(anim); const n = e - s + 1;
  // awake: the idle loop is locked to the tempo (one loop per two beats); asleep: its own slow pace
  let opts = live && (isAwake || PLANT_MODE) ? { frame: ((((t - PRE) / (BAR / 2) + r * 0.13) % 1) + 1) % 1 * n } : { rate: 0.8 };
  if (ghost >= 1) opts = { frame: 0, loop: false };
  const sq = 1 - 0.17 * hit, st = 1 + 0.11 * hit;
  let pop = 0;
  const tw = t >= REPLAY_T ? curWake(l, t) : wakeTime(l);
  if (isAwake && t >= tw && t < tw + 0.5 && (t < T(FINAL) || t >= REPLAY_T)) pop = Math.sin(Math.PI * (t - tw) / 0.5) * 0.25;
  if (SC.potGame) {
    // 照游戏摆在花盆上：根部落在游戏算出来的位置，再以根部为中心按这一行的缩放画
    const f = potFoot(l, a);
    g.save(); g.translate(f.x, f.y); g.scale(L.scale * st * (1 + pop), L.scale * sq * (1 + pop)); g.translate(-f.cx, -f.y1);
  } else {
    g.save(); g.translate(a.x, a.y - (SCENE.plantLift ? SCENE.plantLift(ctx, l) : 30));
    g.scale(L.scale * st * (1 + pop), L.scale * sq * (1 + pop));
    if (GROUND) { const b = plantBox(l, anim); g.translate(-(b.x0 + b.x1) / 2, -b.y1 + (L.dy || 0)); }
    else g.translate(-40, -78 + L.dy);
  }
  // L.tint = [r, g, b]：游戏里同一套动画乘上颜色（爆炸坚果 = 坚果 × (255, 64, 64)，Plant.cpp mColorOverride）
  const fl = [L.tint ? tintFilter(L.tint) : '', !PLANT_MODE && !isAwake ? 'saturate(0.6) brightness(0.82)' : ''].filter(Boolean).join(' ');
  if (fl) g.filter = fl;
  if (ghost > 0) g.globalAlpha *= 1 - 0.62 * ghost;
  drawPlantAnim(g, def, anim, t + r * 0.37, opts);
  g.filter = 'none';
  g.restore();
}
// 场景.columnWake = 窗口号：小游戏「排山倒海」里种一个就种满一整列（Board.cpp GAMEMODE_CHALLENGE_COLUMN）。
// 这个窗口开头醒的几行一起落咖啡豆；先让植物那一列从上往下亮起一道光柱，豆子落地时睡着的格子各闪一下，然后慢慢退掉。
function drawColumnWake(t) {
  if (SC.columnWake === undefined) return;
  const te = T(SC.columnWake), dt = t - te;
  if (dt < -1.1 || dt > 1.6) return;
  const x0 = COL0_X + LABEL_W, top = 0, bot = GRID_TOP + ROWS * ROW_H, CW = PLANT_W;
  const grow = ease(clamp((dt + 1.1) / 0.45)), fade = 1 - ease(clamp((dt - 0.35) / 1.25));
  const yEdge = top + (bot - top) * grow;
  g.save(); g.globalCompositeOperation = 'lighter';
  const lg = g.createLinearGradient(x0, 0, x0 + CW, 0);
  lg.addColorStop(0, 'rgba(255,214,90,0)'); lg.addColorStop(0.5, `rgba(255,230,130,${0.5 * fade})`); lg.addColorStop(1, 'rgba(255,214,90,0)');
  g.fillStyle = lg; g.fillRect(x0 - 6, top, CW + 12, yEdge - top);
  g.fillStyle = `rgba(255,210,100,${0.16 * fade})`; g.fillRect(x0, top, CW, yEdge - top);
  // 柱子两边的光晕
  const hl = g.createLinearGradient(x0 - 60, 0, x0 + CW + 60, 0);
  hl.addColorStop(0, "rgba(255,200,90,0)"); hl.addColorStop(0.3, `rgba(255,200,90,${0.14 * fade})`); hl.addColorStop(0.7, `rgba(255,200,90,${0.14 * fade})`); hl.addColorStop(1, "rgba(255,200,90,0)");
  g.fillStyle = hl; g.fillRect(x0 - 60, top, CW + 120, yEdge - top);
  // 往下长的那一头亮一点
  if (grow < 1) {
    const hg = g.createRadialGradient(x0 + CW / 2, yEdge, 0, x0 + CW / 2, yEdge, 70);
    hg.addColorStop(0, `rgba(255,240,180,${0.7 * fade})`); hg.addColorStop(1, 'rgba(255,240,180,0)');
    g.fillStyle = hg; g.fillRect(x0 - 40, yEdge - 70, CW + 80, 140);
  }
  // 每格一个描边，睡着的那几格在豆子落地时（-0.1 s）闪一下
  for (const l of LAYER_ORDER) {
    const y = rowTop(LAYER[l].row);
    if (y + ROW_H > yEdge + 1) continue;
    const woke = ENTRY[l] && ENTRY[l][0] === SC.columnWake;
    const flash = woke ? Math.exp(-Math.max(0, dt + 0.1) * 5) * (dt > -0.1 ? 1 : 0) : 0;
    g.strokeStyle = `rgba(255,236,150,${(0.5 + 0.5 * flash) * fade})`; g.lineWidth = 3;
    g.strokeRect(x0 + 4, y + 4, CW - 8, ROW_H - 8);
    if (flash > 0) { g.fillStyle = `rgba(255,250,210,${0.45 * flash * fade})`; g.fillRect(x0 + 4, y + 4, CW - 8, ROW_H - 8); }
  }
  g.restore();
}

function drawBand(t) {
  for (let r = ROWS - 1; r >= 0; r--) {
    const l = LAYER_ORDER[r], a = plantAnchor(l);
    const isAwake = awake(l, t);
    const hit = isAwake && !unplanted(l, t) ? hitEnv(l, t, LAYER[l].pad === 'hat' ? 0.07 : 0.12) : 0;
    const ghost = ghostAmount(l, t);
    g.save(); if (ghost > 0) g.globalAlpha = 1 - 0.62 * ghost;
    SCENE.underPlant(ctx, l, a, t);
    g.restore();
    // 夜里蘑菇自己醒着（游戏规则：只有白天才睡）：没解锁的行只是不亮，植物不睡、不跟拍子动
    const sleeping = !isAwake && !nightUp(t) && !BOWL_MODE && !PHONO_MODE;
    if (PHONO_MODE) {
      if (isAwake) drawZenGlow(l, a, t);
      drawPlant(l, t, r, a, isAwake, hit, ghost, false);
      if (SCENE.overPlant) SCENE.overPlant(ctx, l, a, t);
      continue;
    }
    if (VASE_MODE) {
      const v = vaseState(l, t);
      if (!v.covered) drawPlant(l, t, r, a, isAwake, hit, ghost, sleeping);
      if (v.covered || v.falling !== null) drawVase(l, a, t, v);
      continue;
    }
    drawPlant(l, t, r, a, isAwake, hit, ghost, sleeping);
    if (SCENE.overPlant) SCENE.overPlant(ctx, l, a, t);
    if (!PLANT_MODE && sleeping) {
      const zr = A.Z, zanim = Object.keys(zr.anims)[0];
      g.save(); g.translate(a.x + 34, a.y - 74); g.scale(1.25, 1.25);
      drawReanim(g, zr, zanim, t * 0.9 + r * 0.53, { rate: 1 });
      g.restore();
    }
  }
  if (PLANT_MODE) { drawPlanting(t); return; }
  if (BOWL_MODE) { drawBowling(t); return; }
  if (VASE_MODE) { drawVaseFx(t); return; }
  if (PHONO_MODE) { drawPhonoFx(t); return; }
  // coffee beans: fall onto the mushroom so they land on its entry, then crumble
  for (const l of LAYER_ORDER) for (const te of [wakeTime(l), ...replayStarts(l)]) {
    if (te > T(DROP) && nightUp(te)) continue;   // 夜里本来就醒着，不用咖啡豆
    const dt = t - te;
    if (dt < -0.65 || dt > 1.3) continue;
    const a = plantAnchor(l);
    const land = -0.1;
    let y, anim, frame;
    if (dt < land) { const p = clamp((dt + 0.65) / (0.65 + land)); y = a.y - 330 + 250 * p * p; anim = 'anim_idle'; frame = 0; }
    else { y = a.y - 80; anim = 'anim_crumble'; frame = (dt - land) * 12; }
    const def = A.Coffeebean, [s, e] = def.range(anim);
    if (anim === 'anim_crumble' && frame > e - s) continue;
    g.save(); g.translate(a.x - 6, y); g.scale(0.9, 0.9); g.translate(-30, -50);
    drawReanim(g, def, anim, 0, { frame: Math.min(frame, e - s), loop: false });
    g.restore();
  }
}

// ---------------------------------------------------------------- 砸罐子（wake: 'vase'）
// 每行一串事件：land = 罐子落地扣住植物，break = 锤子敲碎。drop 时除第一层外都落下（从上往下，一行晚 0.04 秒）；
// 醒来、重放里第一次有音时敲碎；退场、片尾（OUTRO_SLEEP）落回来。
let VEV = null;
function vaseEvents(l) {
  if (!VEV) {
    VEV = {};
    for (const k of LAYER_ORDER) {
      const r = LAYER[k].row, ev = [];
      const wokeAtDrop = k === FIRST && wakeTime(k) <= T(DROP);
      if (!wokeAtDrop) { ev.push({ t: T(DROP) + (ROWS - 1 - r) * 0.04, k: 'land' }); ev.push({ t: wakeTime(k), k: 'break' }); }
      if (EXIT[k]) ev.push({ t: exitT(k), k: 'land' });
      for (const s of replayStarts(k)) ev.push({ t: s, k: 'break' });
      ev.push({ t: sleepAtEnd(k), k: 'land' });
      ev.sort((a, b) => a.t - b.t);
      VEV[k] = ev;
    }
  }
  return VEV[l];
}
// covered：罐子扣着；falling：正在往下落（0..1）；since：落地后过了多久（落地那一下压扁弹回）
function vaseState(l, t) {
  const ev = vaseEvents(l);
  let last = null, next = null;
  for (const e of ev) { if (e.t <= t) last = e; else { next = e; break; } }
  const covered = !!last && last.k === 'land';
  const falling = !covered && next && next.k === 'land' && t > next.t - VS.fall ? (t - (next.t - VS.fall)) / VS.fall : null;
  return { covered, falling, since: covered ? t - last.t : Infinity };
}
// 罐子的几何（游戏单位，原点 = 植物锚点，k = VS.scale）：Scary_Pot.png 一格 80×101，第 2 行是正面；
// 游戏里罐子画在格子左上角 (-5, -15)（GridItem::DrawScaryPot），罐底在格子底边上 14 px。锚点在格子底边上 10 px，所以罐底 = 锚点上 4。
const POT_W = 80, POT_H = 101, POT_BOTTOM = -4;
const CELL_O = { x: -POT_W / 2 + 5, y: POT_BOTTOM - POT_H + 15 };   // 游戏格子的左上角（锤子和碎片都以它为原点）
function drawVase(l, a, t, v, highlight = 0) {
  const k = VS.scale;
  let dy = 0, sx = 1, sy = 1;
  if (v.falling !== null) { const p = clamp(v.falling); dy = -460 * (1 - p * p); }
  else if (v.since < 0.18) { const q = Math.sin(Math.PI * v.since / 0.18) * Math.exp(-v.since * 6); sx = 1 + 0.12 * q; sy = 1 - 0.14 * q; }
  g.save(); g.translate(a.x, a.y + POT_BOTTOM * k + dy); g.scale(k * sx, k * sy);
  g.drawImage(A.pot, VS.col * POT_W, POT_H, POT_W, POT_H, -POT_W / 2, -POT_H, POT_W, POT_H);
  if (highlight > 0) {   // 游戏里鼠标移到罐子上：同一张图加亮叠一遍（DRAWMODE_ADDITIVE，alpha 196）
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = (196 / 255) * highlight;
    g.drawImage(A.pot, VS.col * POT_W, POT_H, POT_W, POT_H, -POT_W / 2, -POT_H, POT_W, POT_H);
  }
  g.restore();
}
// 每次敲碎：锤子 anim_open_pot 按 40 fps 放一遍（Challenge::ScaryPotterMalletPot），放完那一刻罐子开（ScaryPotterOpenPot）= 醒来时刻
function hammerDur() { const [s, e] = A.Hammer.range('anim_open_pot'); return (e - s + 1) / 40; }
// VaseShatterLeaf.xml：16 块碎片，发射框 X[-10,40] Y[0,70]（相对 格子+(20,0)），速度 [40,80]，加速度 Y 7（每 1/100 秒），
// 地面 Y[65,78] 反弹 0.4，自旋 [-1120,1120]°/s 到一半时停，最后 10% 淡出，1 秒；碎片图 vase_chunks.png 9 格 × 3 行（第 2 行绿罐）
function drawShatter(a, te, t, seed) {
  const d = t - te;
  if (d < 0 || d >= 1) return;
  const k = VS.scale, ox = CELL_O.x + 20, oy = CELL_O.y;
  g.save(); g.translate(a.x, a.y); g.scale(k, k);
  for (let i = 0; i < 16; i++) {
    const h = (j) => hash(seed * 97 + i, j);
    let x = ox - 10 + 50 * h(1), y = oy + 70 * h(2);
    const ang = h(3) * Math.PI * 2, sp = 40 + 40 * h(4);
    let vx = Math.cos(ang) * sp, vy = Math.sin(ang) * sp;
    const ground = oy + 65 + 13 * h(5);
    const steps = Math.floor(d * 100);
    for (let s = 0; s < steps; s++) {
      vy += 7; x += vx * 0.01; y += vy * 0.01;
      if (y > ground) { y = ground; vy = -vy * 0.4; vx *= 0.6; }
    }
    const spin = (h(6) * 2 - 1) * 1120, ts = Math.min(d, 0.5);
    const rot = (spin * (ts - ts * ts)) * Math.PI / 180;    // 自旋速度在前一半线性降到 0
    const alpha = d < 0.9 ? 1 : 1 - (d - 0.9) / 0.1;
    const sc = 0.8 + 0.1 * h(7), f = Math.floor(9 * h(8));
    g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(rot); g.scale(sc, sc);
    g.drawImage(A.chunks, f * 32, VS.col * 32, 32, 32, -16, -16, 32, 32);
    g.restore();
  }
  g.restore();
}
function drawVaseFx(t) {
  const hd = hammerDur(), [hs, he] = A.Hammer.range('anim_open_pot');
  for (const l of LAYER_ORDER) {
    const a = plantAnchor(l);
    vaseEvents(l).forEach((e, i) => {
      if (e.k !== 'break') return;
      const d = t - e.t;
      // 锤子：敲之前一小会儿罐子先亮（鼠标移上去），然后一锤
      if (d >= -hd - 0.12 && d < 0) drawVase(l, a, t, { covered: true, falling: null, since: Infinity }, clamp((d + hd + 0.12) / 0.12));
      if (d >= -hd && d < 0.1) {
        const fr = Math.min((d + hd) * 40, he - hs);
        const k = VS.scale;
        g.save(); g.translate(a.x + CELL_O.x * k, a.y + CELL_O.y * k); g.scale(k, k);
        drawReanim(g, A.Hammer, 'anim_open_pot', 0, { frame: fr, loop: false });
        g.restore();
      }
      drawShatter(a, e.t, t, LAYER[l].row * 31 + i);
    });
  }
}

// ---------------------------------------------------------------- 禅境花园留声机（wake: 'phono'）
// 植物在 tt 时刻有没有需求（气泡）：没醒就有；drop 那一下气泡从上往下一个个冒（一行晚 0.06 秒）
function needy(l, tt) {
  if (awake(l, tt)) return false;
  const d = tt - T(DROP);
  return !(d >= 0 && d < (ROWS - 1 - LAYER[l].row) * 0.06);
}
// 气泡：ZenGarden::DrawPlantOverlay，植物格子原点 (50, 0) 画 plantspeechbubble（50×50），(60, 7) 画留声机图标（zen_need_icons 第 3 格，30×30）。
// 格子原点 = 锚点往左 40、往上（植物高度）；这里按植物包围盒的右上角放
function drawNeedBubble(l, a, t) {
  // 出现 / 消失：往回看 0.3 秒，算这个状态持续了多久
  let on = 0, off = 0;
  const now = needy(l, t);
  for (let k = 1; k <= 12; k++) { if (needy(l, t - k * 0.025) === now) (now ? on++ : off++); else break; }
  let s;
  if (now) s = easeOutBack(Math.min(1, (on * 0.025) / 0.25));
  else { if (off >= 8) return; s = 1 - ease((off * 0.025) / 0.2); }
  if (s <= 0.01) return;
  const L = LAYER[l];
  const k = SC.bubbleScale || 1.2, bob = Math.sin((t + L.row * 0.7) * 2.4) * 3;
  // 气泡左下角（尖）对着植物头的右上方，整个气泡留在本行里
  const x = a.x + 16 + (SC.bubbleDx || 0), y = rowTop(L.row) + 50 * k + 2 + bob + (SC.bubbleDy || 0);
  g.save(); g.translate(x, y); g.scale(k * s, k * s); g.translate(0, -25);
  g.drawImage(A.bubble, 0, -25, 50, 50);
  g.drawImage(A.needIcons, 60, 0, 30, 30, 10, -25 + 7, 30, 30);
  g.restore();
}
// 开心的光点：particles/PottedZenGlow.xml —— 每秒 30 个，圆周发射（半径 40–50，偏移 Y +20），速度 40–70、带摩擦，
// 0.3–0.6 秒，透明度 30% 起淡出到 70% 为 0；图 Glow_particle2，缩放 0.7–0.9，叠加混合
function drawZenGlow(l, a, t) {
  const L = LAYER[l], k = SC.potScale || 0.82, cx = a.x, cy = a.y - 26 * k;
  const n0 = Math.floor(t * 30);
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let n = n0 - 18; n <= n0; n++) {
    const t0 = n / 30, dur = 0.3 + 0.3 * hash(n, L.row * 5 + 1), u = (t - t0) / dur;
    if (u < 0 || u >= 1) continue;
    const ang = hash(n, L.row * 5 + 2) * Math.PI * 2, rad = (40 + 10 * hash(n, L.row * 5 + 3)) * k;
    const la = (90 + 180 * hash(n, L.row * 5 + 4)) * Math.PI / 180, sp = (40 + 30 * hash(n, L.row * 5 + 5)) * k;
    const d = t - t0, dist = sp * (1 - Math.exp(-1.5 * d)) / 1.5;
    const x = cx + Math.cos(ang) * rad * 1.15 + Math.cos(la) * dist, y = cy + Math.sin(ang) * rad * 0.45 - Math.abs(Math.sin(la)) * dist - 12 * d;
    const al = u < 0.3 ? 1 : u < 0.7 ? 1 - (u - 0.3) / 0.4 : 0;
    if (al <= 0) continue;
    // 原图只有 4×5 像素（游戏 800×600 里是小亮点）；放大到和这里的格子比例相当，再加一圈淡光晕
    const sc = (0.7 + 0.2 * hash(n, L.row * 5 + 6)) * k * 2.4;
    g.globalAlpha = al; g.drawImage(A.glowP, x - A.glowP.width * sc / 2, y - A.glowP.height * sc / 2, A.glowP.width * sc, A.glowP.height * sc);
    const hr = 9 * sc / 2.4, rg = g.createRadialGradient(x, y, 0, x, y, hr);
    rg.addColorStop(0, 'rgba(255,250,190,.5)'); rg.addColorStop(1, 'rgba(255,250,190,0)');
    g.fillStyle = rg; g.fillRect(x - hr, y - hr, 2 * hr, 2 * hr);
  }
  g.restore();
}
// 留声机：每次叫醒前 PH.lead 秒放到植物右下（游戏里放在植物 (+20, +34)），唱片转一遍，放完 = 醒来；之后 0.25 秒淡出
function drawPhonoFx(t) {
  for (const l of LAYER_ORDER) drawNeedBubble(l, plantAnchor(l), t);
  const def = A.Phono, [s, e] = def.range(undefined), n = e - s + 1;
  for (const l of LAYER_ORDER) for (const te of [wakeTime(l), ...replayStarts(l)]) {
    if (l === FIRST && te <= T(DROP)) continue;
    const d = t - (te - PH.lead);
    if (d < 0 || d > PH.lead + 0.25) continue;
    const a = plantAnchor(l);
    const pop = easeOutBack(Math.min(1, d / 0.2)), fade = d > PH.lead ? 1 - (d - PH.lead) / 0.25 : 1;
    const fr = Math.min(d, PH.lead) * 20 % n;
    g.save(); g.globalAlpha = fade; g.translate(a.x + 44 + (SC.phonoDx || 0), a.y + (SC.phonoDy || 0)); g.scale(1.15 * pop, 1.15 * pop); g.translate(-40, -80);
    drawReanim(g, def, undefined, 0, { frame: fr, loop: false });
    g.restore();
  }
}

// ---------------------------------------------------------------- 坚果保龄球（wake: 'bowl'）
// 颜色乘法滤镜：SVG feColorMatrix，canvas 的 filter 用 url(#id) 引用
const TINTS = {};
function tintFilter(rgb) {
  const id = 'tint_' + rgb.map((v) => Math.round(v * 1000)).join('_');
  if (TINTS[id]) return TINTS[id];
  const ns = 'http://www.w3.org/2000/svg';
  let svg = document.getElementById('tintdefs');
  if (!svg) { svg = document.createElementNS(ns, 'svg'); svg.id = 'tintdefs'; svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute'; document.body.appendChild(svg); }
  const f = document.createElementNS(ns, 'filter'); f.id = id; f.setAttribute('color-interpolation-filters', 'sRGB');
  const m = document.createElementNS(ns, 'feColorMatrix'); m.setAttribute('type', 'matrix');
  m.setAttribute('values', `${rgb[0]} 0 0 0 0  0 ${rgb[1]} 0 0 0  0 0 ${rgb[2]} 0 0  0 0 0 1 0`);
  f.appendChild(m); svg.appendChild(f);
  return (TINTS[id] = `url(#${id})`);
}
// 一颗坚果：te = 这一行醒来的时刻；从植物前面出发（te - lead），dur 秒匀速滚出画面右边
const BALL_X0 = (l) => plantAnchor(l).x + 48, BALL_X1 = W + 90;
const ballX = (l, te, t) => BALL_X0(l) + (BALL_X1 - BALL_X0(l)) * (t - (te - BL.lead)) / BL.dur;
// 亮起来的扫光跟着坚果走：坚果滚过网格右边就算扫完
function sweepDur(l, tw) {
  if (!BOWL_MODE) return 0.3;
  const v = (BALL_X1 - BALL_X0(l)) / BL.dur;
  return Math.max(0.05, (COL0_X + GRID_W - ballX(l, tw, tw)) / v);
}
let FACE = null;
function faceBox() { return FACE || (FACE = reanimBounds(A.Wallnut, 'anim_face', 24, true)); }
// 画一颗滚动的坚果：x 中心、行 r、k = 出场缩放、tint、size = 相对大小
function drawBall(x, r, ang, k = 1, tint = null, size = 1) {
  const b = faceBox(), y = rowTop(r) + ROW_H - 12;
  const s = 0.95 * size * (ROW_H / 100);
  const rad = (b.y1 - b.y0) * s / 2;
  // 影子
  g.save(); g.globalAlpha = 0.35 * k; g.fillStyle = '#1a2a05';
  g.beginPath(); g.ellipse(x, y + 2, rad * 0.95, rad * 0.28, 0, 0, Math.PI * 2); g.fill(); g.restore();
  g.save(); g.translate(x, y - rad); g.rotate(ang); g.scale(s * k, s * k);
  g.translate(-(b.x0 + b.x1) / 2, -(b.y0 + b.y1) / 2);
  if (tint) g.filter = tintFilter(tint);
  drawReanim(g, A.Wallnut, 'anim_face', 0, { frame: 0, loop: false });
  g.filter = 'none';
  g.restore();
  return rad;
}
function rollingBall(l, te, t, tint = null) {
  const tl = te - BL.lead;
  if (t < tl - 0.14 || t > tl + BL.dur) return;
  const r = LAYER[l].row;
  if (t < tl) { drawBall(BALL_X0(l), r, 0, easeOutBack((t - tl + 0.14) / 0.14), tint); return; }   // 放下来
  const x = ballX(l, te, t), rad = faceBox().y1 - faceBox().y0;
  drawBall(x, r, (x - BALL_X0(l)) / (rad * 0.45), 1, tint);
}
const RED = [1, 0.25, 0.25];
// 爆炸坚果炸开的云：照 particles/Powie.xml（大云 14 个橙黄、小云 14 个橙红，带摩擦飞出，0.4–0.6 秒缩小淡出）+ “POWIE” 字
const CLOUDS = {};
function cloudTinted(gk) {
  const key = Math.round(gk * 10);
  if (CLOUDS[key]) return CLOUDS[key];
  const c = canvas(80, 80), x = c.getContext('2d');
  x.drawImage(A.cloud, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = `rgb(255,${Math.round(255 * key / 10)},0)`; x.fillRect(0, 0, 80, 80);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(A.cloud, 0, 0);
  return (CLOUDS[key] = c);
}
function drawPowie(cx, cy, t) {
  const d = t - T(DROP);
  if (d < 0 || d > 0.9) return;
  for (const [n, spMin, spMax, scA, scB, g0, g1, seed] of [[14, 600, 1300, 1.2, 1.6, 0.9, 0.4, 3], [14, 1500, 2300, 0.5, 0.5, 0.7, 0, 7]]) {
    for (let i = 0; i < n; i++) {
      const life = 0.4 + 0.2 * hash(i, seed), u = d / life;
      if (u >= 1) continue;
      const ang = hash(i, seed + 1) * Math.PI * 2, sp = (spMin + (spMax - spMin) * hash(i, seed + 2)) * 0.25;
      const fr = 6, dist = sp * (1 - Math.exp(-fr * d)) / fr * 2.2;
      const r0 = 10 + 40 * hash(i, seed + 3);
      const x = cx + Math.cos(ang) * (r0 + dist), y = cy + Math.sin(ang) * (r0 + dist) * 0.8;
      const sc = (scA + (scB - scA) * hash(i, seed + 4)) * (1 - u) * 1.6;
      const img2 = cloudTinted(g0 + (g1 - g0) * u);
      g.save(); g.globalAlpha = 1 - u; g.translate(x, y); g.rotate((hash(i, seed + 5) - 0.5) * 7 * d); g.scale(sc, sc);
      g.drawImage(img2, -40, -40); g.restore();
    }
  }
  if (d < 0.6) {
    const k = easeOutBack(d / 0.12) * 1.5, a = d < 0.45 ? 1 : 1 - (d - 0.45) / 0.15;
    g.save(); g.globalAlpha = a; g.translate(cx, cy); g.scale(k, k); g.drawImage(A.powie, -100, -100); g.restore();
  }
}
function drawBowling(t) {
  // drop：爆炸坚果从植物前面滚到 dropX，到 drop 那一刻炸开
  const dl = BL.dropRow || LAYER_ORDER[Math.floor(ROWS / 2)], dr = LAYER[dl].row;
  const te = T(DROP), tl = te - BL.dropRoll, x0 = BALL_X0(dl), xd = BL.dropX || 1000;
  if (t >= tl - 0.14 && t < te) {
    const x = t < tl ? x0 : x0 + (xd - x0) * (t - tl) / BL.dropRoll;
    drawBall(x, dr, (x - x0) / 40, t < tl ? easeOutBack((t - tl + 0.14) / 0.14) : 1, RED);
  }
  drawPowie(xd, rowTop(dr) + ROW_H / 2 - 20, t);
  // 每行醒来、重放里第一次有音时：滚一颗坚果
  for (const l of LAYER_ORDER) for (const tw of [wakeTime(l), ...replayStarts(l)]) {
    if (l === FIRST && tw <= T(DROP)) continue;
    rollingBall(l, tw, t);
  }
  // 全部归位：8 行同时滚出坚果（一行比一行晚 0.03 秒，从下往上）
  for (const l of LAYER_ORDER) rollingBall(l, T(FINAL) + LAYER[l].row * 0.03, t);
}

// 种植：种子包（游戏的 seeds.png 第 0 格 + 缩小的植物）从上方落到格子里，落地一闪消失，同时溅土（Planting 粒子：dirtsmall 8 帧）或溅水花（splash 动画）
function drawPlanting(t) {
  for (const l of LAYER_ORDER) for (const te of [l === FIRST ? Infinity : wakeTime(l), REPLAY ? firstReplay(l) : Infinity]) {
    const dt = t - te;
    if (dt < -0.6 || dt > 1.0 || (te >= T(FINAL) && te < REPLAY_T)) continue;
    const L = LAYER[l], a = plantAnchor(l);
    if (dt < 0) {
      const p = clamp((dt + 0.6) / 0.6), y = a.y - 60 - 300 * (1 - p * p), sc = 1.5;
      g.save(); g.translate(a.x, y); g.rotate((1 - p) * 0.5); g.scale(sc, sc);
      g.drawImage(A.seeds, 0, 0, 50, 70, -25, -35, 50, 70);
      // 包上的植物图：游戏里也是把植物动画缩小画在包上
      const def = A[L.plant], b = plantBox(l, L.anim || 'anim_idle'), k = Math.min(36 / b.w, 40 / b.h);
      g.save(); g.translate(0, 6); g.scale(k, k); g.translate(-(b.x0 + b.x1) / 2, -b.y1);
      drawPlantAnim(g, def, L.anim || 'anim_idle', 0, { frame: 0, loop: false }); g.restore();
      g.restore();
      continue;
    }
    // 落地白闪
    if (dt < 0.18) {
      const k = 1 - dt / 0.18;
      g.save(); g.globalCompositeOperation = 'lighter';
      const rg = g.createRadialGradient(a.x, a.y - 40, 0, a.x, a.y - 40, 90);
      rg.addColorStop(0, `rgba(255,255,230,${0.8 * k})`); rg.addColorStop(1, 'rgba(255,255,230,0)');
      g.fillStyle = rg; g.fillRect(a.x - 90, a.y - 130, 180, 180); g.restore();
    }
    const water = (SC.water || []).includes(l);
    if (water) {
      const def = A.splash, [s, e] = def.range('anim_x');
      const fr = dt * def.fps;
      if (fr <= e - s) { g.save(); g.translate(a.x, a.y - 10); g.scale(1.2, 1.2); g.translate(-40, -60); drawReanim(g, def, 'anim_x', 0, { frame: fr, loop: false }); g.restore(); }
    } else {
      // Planting 粒子：8 块土，向上 110–250 度方向飞出，带摩擦和重力，0.85 秒淡出
      for (let i = 0; i < 8; i++) {
        const ang = (110 + 140 * hash(i, L.row * 7 + 1)) * Math.PI / 180, sp = 300 + 200 * hash(i, L.row * 7 + 2);
        const fr = Math.exp(-0.08 * dt * 100);
        const dist = sp * (1 - fr) / 8;
        const x = a.x + Math.cos(ang) * dist, y = a.y - 8 - Math.sin(ang) * dist * 0.6 + 0.5 * 800 * dt * dt;
        const alpha = clamp(1 - dt / 0.85);
        if (alpha <= 0) continue;
        g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(dt * (hash(i, 9) - 0.5) * 18);
        const s0 = 0.7 + 0.2 * hash(i, 3), fi = i % 8;
        g.drawImage(A.dirt, fi * 40, 0, 40, 40, -20 * s0, -20 * s0, 40 * s0, 40 * s0);
        g.restore();
      }
    }
  }
}

function drawLabels(t) {
  for (const l of LAYER_ORDER) {
    const L = LAYER[l], cx = COL0_X + LABEL_W / 2, cy = rowMid(L.row);
    const on = awake(l, t);
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle';
    // L.rename = [[t0, t1, '新名'], ...]：这一行在这段时间换了乐器，行名跟着换（旧名压扁、新名弹开，0.4 秒）
    const nameAt = (tt) => { const r = (L.rename || []).find(([a, b]) => tt >= a && tt < b); return r ? r[2] : L.name; };
    let cur = nameAt(t), sy = 1, glow = 0;
    for (const [a, b] of L.rename || []) for (const e of [a, b]) {
      const d = t - e;
      if (d >= -0.2 && d < 0.2) { cur = nameAt(e + (d < 0 ? -1e-3 : 1e-3)); sy = Math.abs(d) / 0.2; }
      if (d >= 0 && d < 0.8) glow = Math.max(glow, 1 - d / 0.8);
    }
    sy = Math.max(sy, 0.02);
    const name = cur.length > 3 ? [cur.slice(0, 2), cur.slice(2)] : [cur];
    g.font = `${name.length > 1 ? 26 : 30}px "${FONT_CN}"`;
    g.lineWidth = 6; g.strokeStyle = 'rgba(25,8,10,.9)';
    g.fillStyle = on ? '#fff3c4' : 'rgba(255,243,196,.5)';
    if (glow > 0) { g.shadowColor = L.color; g.shadowBlur = 24 * glow; }
    g.save(); g.translate(cx, cy - 12); g.scale(1 + 0.12 * glow, sy * (1 + 0.12 * glow));
    name.forEach((s, i) => { const yy = (i - (name.length - 1) / 2) * 27; g.strokeText(s, 0, yy); g.fillText(s, 0, yy); });
    g.restore(); g.shadowBlur = 0;
    // burst 字幕框住这一行时，声道号放大、染成框的颜色，让观众看清说的是哪几个声道
    const bc = CAPTIONS.find((c) => c.kind === 'burst' && c.rows && c.rows.includes(l) && t >= c.t0 && t < c.t1);
    const big = bc ? ease((t - bc.t0) / 0.3) * ease((bc.t1 - t) / 0.2) : 0;
    let fs = 16 + 8 * big; g.font = `${fs}px "${FONT_CN}"`;
    while (g.measureText(L.ch).width > LABEL_W - 6 && fs > 10) { fs--; g.font = `${fs}px "${FONT_CN}"`; }
    g.lineWidth = 4; g.fillStyle = big > 0.5 ? (bc.frame || '#ff3b3b') : on ? L.color : 'rgba(255,255,255,.35)';
    const chY = cy + (name.length > 1 ? 30 : 22);
    g.strokeText(L.ch, cx, chY); g.fillText(L.ch, cx, chY);
    g.restore();
  }
}

// spotlights and sparkles for the night finale
function drawFinaleFx(t) {
  const nt = (t >= T(FINAL) ? stageNight(t) : 0) * (t >= EXIT_START ? 1 - ease((t - EXIT_START) / 1.5) : 1);
  if (nt <= 0) return;
  const dt = t - T(FINAL);
  g.save(); g.globalCompositeOperation = 'lighter';
  const beams = [[260, '#ff7bd5'], [760, '#7bdcff'], [1160, '#fff27b'], [1660, '#a07bff']];
  beams.forEach(([bx, col], i) => {
    const ang = Math.sin((t - PRE) * Math.PI / (BAR) + i * 1.7) * 0.42;
    g.save(); g.translate(bx, -40); g.rotate(ang);
    const lg = g.createLinearGradient(0, 0, 0, 1150);
    lg.addColorStop(0, hexA(col, 0.2 * nt)); lg.addColorStop(1, hexA(col, 0));
    g.fillStyle = lg; g.beginPath(); g.moveTo(-14, 0); g.lineTo(14, 0); g.lineTo(190, 1150); g.lineTo(-190, 1150); g.closePath(); g.fill();
    g.restore();
  });
  g.restore();
  // drifting sparkles in the stage light, twinkling on the beat
  g.save(); g.globalCompositeOperation = 'lighter';
  const beat = Math.exp(-(((t - PRE) / (BAR / 4)) % 1) * 4);
  const cols = ['#ffffff', '#ffe45c', '#7bdcff', '#ff9cf1'];
  for (let i = 0; i < 70; i++) {
    const life = 3 + 3 * hash(i, 92), t0 = hash(i, 91) * life;
    if (dt < t0 * 0.5) continue;
    const u = ((dt - t0) % life + life) % life / life;
    const x = hash(i, 93) * W + Math.sin(u * 5 + i) * 40, y = H + 20 - u * (H + 60);
    const r = (1.5 + 2.5 * hash(i, 94)) * (0.6 + 0.6 * beat) * Math.sin(Math.PI * u);
    const rg = g.createRadialGradient(x, y, 0, x, y, r * 4);
    rg.addColorStop(0, hexA(cols[i % 4], 0.9 * nt)); rg.addColorStop(1, hexA(cols[i % 4], 0));
    g.fillStyle = rg; g.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
  }
  g.restore();
}

// ---------------------------------------------------------------- captions
function textBlock(text, x, y, size, opts = {}) {
  g.save();
  g.font = `${size}px "${opts.font || FONT_CN}"`;
  g.textAlign = opts.align || 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  g.lineWidth = size * 0.2; g.strokeStyle = opts.stroke || '#2a1405';
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowOffsetY = size * 0.07; g.shadowBlur = size * 0.1;
  g.strokeText(text, x, y);
  g.shadowColor = 'transparent';
  g.fillStyle = opts.fill || '#fff3c4'; g.fillText(text, x, y);
  g.restore();
}
function drawCaptions(t) {
  for (const c of CAPTIONS) {
    if (t < c.t0 || t >= c.t1) continue;
    if (c.kind === 'title') { drawTitle(t, c); continue; }
    if (c.kind === 'burst') { drawBurst(t, c); continue; }
    drawTopCaption(t, c, c.t0);
  }
}
// 上方字幕区（网格上沿以上）：所有字幕都放这里，不压音轨
function drawTopCaption(t, c, t0, subFill) {
  {
    const k = Math.min(ease((t - t0) / 0.18), ease((c.t1 - t) / 0.15));
    const sc = 0.82 + 0.18 * easeOutBack((t - t0) / 0.3);
    g.save(); g.globalAlpha = k; g.translate(W / 2, c.sub || c.subs ? 100 : 126); g.scale(sc, sc);
    const color = c.layer ? LAYER[c.layer].color : '#fff3c4';
    const parts = c.text.split('：');
    if (parts.length === 2) {
      g.font = `92px "${FONT_CN}"`;
      const w1 = g.measureText(parts[0] + '：').width, w2 = g.measureText(parts[1]).width, x0 = -(w1 + w2) / 2;
      textBlock(parts[0] + '：', x0 + w1 / 2, 0, 92, { fill: mix(color, '#ffffff', 0.2) });
      textBlock(parts[1], x0 + w1 + w2 / 2, 0, 92);
    } else textBlock(c.text, 0, 0, 92, { fill: c.kind === 'full' ? '#ffe45c' : '#fff3c4' });
    // subs: [[时刻, 副字幕], …]——主字幕不动，副字幕到点换下一句（淡出淡入）
    if (c.subs) {
      const i = c.subs.filter(([at]) => t >= at).length - 1;
      if (i >= 0) {
        const [at, text] = c.subs[i], next = c.subs[i + 1];
        const a = Math.min(ease((t - at) / 0.25), next ? ease((next[0] - t) / 0.2) : 1);
        g.save(); g.globalAlpha *= a; textBlock(text, 0, 80, 58, { fill: mix(color, '#ffffff', 0.35) }); g.restore();
      }
    } else if (c.sub) textBlock(c.sub, 0, 80, 58, { fill: subFill || mix(color, '#ffffff', 0.35) });
    g.restore();
  }
}
function drawTitle(t, c) {
  const t1 = T(0), hookAt = T(1);
  if (t < t1) return;
  if (t < hookAt) {
    const k1 = easeOutBack((t - t1) / 0.35), fade = ease((hookAt - t) / 0.2);
    g.save(); g.globalAlpha = fade; g.translate(W / 2, 116); g.scale(0.6 + 0.4 * k1, 0.6 + 0.4 * k1);
    textBlock(TITLE, 0, 0, SC.titleSize || 120, { font: FONT_LATIN, fill: '#b8f24a', stroke: '#1d3a08' });
    g.restore();
    g.save(); g.globalAlpha = fade * ease((t - t1 - 0.25) / 0.3); textBlock(c.sub, W / 2, 188, 46, { fill: '#fff3c4' }); g.restore();
  } else {
    const k = easeOutBack((t - hookAt) / 0.3), out = ease((c.t1 - t) / 0.15);
    g.save(); g.globalAlpha = out; g.translate(W / 2, 130); g.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k);
    textBlock(c.hook, 0, 0, 96, { fill: '#ffe45c' });
    g.restore();
  }
}
function drawBurst(t, c) {
  const dt = t - c.t0, out = ease((c.t1 - t) / 0.2);
  // banner: false = 不放“一大群僵尸即将来袭！”横幅，框和说明一起出来；frame = 框的颜色（默认红）
  const tb = c.banner === false ? 0.1 : 1.05;
  // “一大群僵尸即将来袭！”放在上方字幕区，不压音轨和红框
  if (c.banner !== false && dt < 1.3) {
    const k = easeOutBack(dt / 0.25), o = ease((1.3 - dt) / 0.2), shake = Math.sin(dt * 70) * 7 * Math.exp(-dt * 4);
    const s0 = Math.min(1.9, (GRID_TOP - 40) / A.approaching.height, (W - 200) / A.approaching.width);
    g.save(); g.globalAlpha = o; g.translate(W / 2 + shake, (GRID_TOP - 30) / 2); g.scale(s0 * k, s0 * k);
    g.drawImage(A.approaching, -A.approaching.width / 2, -A.approaching.height / 2);
    g.restore();
  }
  const pulse = 0.5 + 0.5 * Math.sin(dt * Math.PI * 2 * 2);  // pulses on the beat
  g.save(); g.globalAlpha = out * (0.55 + 0.45 * pulse) * ease(dt / 0.2);
  g.strokeStyle = c.frame || '#ff3b3b'; g.lineWidth = 7; g.shadowColor = c.frame || '#ff2020'; g.shadowBlur = 26;
  for (const [r0, r1] of burstSpans(c.rows || [])) { roundRect(COL0_X - 6, rowTop(r1) - 6, GRID_W + 12, (r1 - r0 + 1) * ROW_H + 12, 18); g.stroke(); }
  g.restore();
  if (dt > tb) drawTopCaption(t, c, c.t0 + tb, '#ff8f6b');
}
// 框出 burst 字幕说到的那些层：相邻的行合成一个框
function burstSpans(names) {
  const rows = names.map((n) => LAYER[n].row).sort((a, b) => a - b);
  const spans = [];
  for (const r of rows) { const s = spans[spans.length - 1]; if (s && r === s[1] + 1) s[1] = r; else spans.push([r, r]); }
  return spans;
}
function drawEnd(t) {
  const t0 = T(OUTRO, 30);
  if (t < t0) return;
  const k = ease((t - t0) / 0.9);
  g.save(); g.globalAlpha = k * 0.74; g.fillStyle = '#120802'; g.fillRect(0, 0, W, H); g.restore();
  g.save(); g.globalAlpha = k;
  textBlock(END_LINES[0], W / 2, 470, SC.endTitleSize || 126, { font: FONT_LATIN, fill: '#b8f24a', stroke: '#1d3a08' });
  textBlock(END_LINES[1], W / 2, 612, 50);
  textBlock(END_LINES[2], W / 2, 692, 44, { fill: '#e8d9b0' });
  g.restore();
}

// ---------------------------------------------------------------- camera
function camera(t) {
  let z = 1, fx = W / 2, fy = H / 2, sx = 0;
  if (t < T(0) + 2.2) { const p = ease((t - T(0) + 0.5) / 2.7); z *= 1.16 - 0.16 * p; fx = 1000; fy = 640; }
  if (SC.cameraPulse !== null) z *= 1 + 0.008 * hitEnv(SC.cameraPulse || 'kick', t, 0.09);
  // 爆炸坚果炸开：震一下屏
  if (BOWL_MODE) { const d = t - T(DROP); if (d >= 0 && d < 0.7) { sx += Math.sin(d * 62) * 16 * Math.exp(-d * 6); z *= 1 + 0.03 * Math.exp(-d * 8); } }
  // the shake layer (record scratch on the roof) nudges the whole scene back and forth
  if (SC.cameraShake) {
    const sc = NOTES[SC.cameraShake], i = lastBefore(sc, t);
    if (i >= 0) { const d = t - sc[i].t; if (d < 0.22) sx = Math.sin(d * 75) * 9 * (1 - d / 0.22); }
  }
  let sy = 0;
  if (SCENE.camera) { const c = SCENE.camera(ctx, t) || {}; z *= c.z || 1; sx += c.sx || 0; sy += c.sy || 0; }   // 场景自己的镜头动作（震屏）
  return { z, fx, fy, sx, sy };
}

// episode.READY = 秒：游戏的“准备—放置—种植！”（StartReadySetPlant，12 fps，22 帧）从这一刻起放在屏幕中间（僵王期 boss.js 同款）
// episode.READY_TEXT = [三句]：动画不变（三段一段接一段），只把“准备/放置/开始”三张图换成这三句红字（照原图的红字黑描边画）
let READY_SWAP = null;
function readyImages() {
  if (READY_SWAP || !EP.READY_TEXT) return READY_SWAP;
  const def = A.StartReadySetPlant, S = 3;
  READY_SWAP = {};
  ['Ready', 'Set', 'Plant'].forEach((track, i) => {
    const c = canvas(300 * S, 133 * S), x = c.getContext('2d'), txt = EP.READY_TEXT[i];
    x.scale(S, S); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    let fs = 92; x.font = `${fs}px "${FONT_CN}"`;
    while (x.measureText(txt).width > 262 && fs > 40) { fs -= 2; x.font = `${fs}px "${FONT_CN}"`; }
    const cx = 150, cy = 70;
    x.fillStyle = 'rgba(0,0,0,.55)'; x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 15; x.strokeText(txt, cx + 4, cy + 5); x.fillText(txt, cx + 4, cy + 5);   // 落地阴影
    x.strokeStyle = '#000'; x.lineWidth = 15; x.strokeText(txt, cx, cy);                                        // 粗黑描边
    const gr = x.createLinearGradient(0, cy - fs / 2, 0, cy + fs / 2);
    gr.addColorStop(0, '#ff3b2b'); gr.addColorStop(0.55, '#f40d0d'); gr.addColorStop(1, '#c70000');
    x.fillStyle = gr; x.fillText(txt, cx, cy);
    c.__s = S; const id = 'READY_TEXT_' + i; def.images.set(id, c); READY_SWAP[track] = id;
  });
  return READY_SWAP;
}
function drawReady(t) {
  const fr = (t - EP.READY) * 12;
  if (fr < 0 || fr > 21.99) return;
  g.save(); g.translate(W / 2, H / 2 + 20); g.scale(2.2, 2.2);
  drawReanim(g, A.StartReadySetPlant, undefined, 0, { frame: fr, loop: false, swap: readyImages() || undefined });
  g.restore();
}

function renderFrame(t, opts = {}) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const cam = camera(t);
  g.setTransform(cam.z, 0, 0, cam.z, cam.fx - cam.fx * cam.z + cam.sx, cam.fy - cam.fy * cam.z + (cam.sy || 0));
  SCENE.drawSky(ctx, t, night(t));
  drawGrid(t);
  drawColumnWake(t);
  drawFinaleFx(t);
  drawPads(t);
  drawParticles(t);
  drawBand(t);
  drawLabels(t);
  if (SCENE.overlay) SCENE.overlay(ctx, t, night(t));
  if (OV && OV.drawWorld) OV.drawWorld(ctx, t);   // 跟着镜头的叠加（泳池重置：海豚骑士僵尸），画在字幕下面
  // downbeat flashes: big on the hook and the finale, a short faint one on the drop (the lights going out carry it)
  for (const [tf, a, len] of [[T(0), 0.55, 0.28], [T(DROP), BOWL_MODE ? 0.6 : 0.22, BOWL_MODE ? 0.25 : 0.1], [T(FINAL), 0.55, 0.28]]) {
    const d = t - tf;
    if (d >= 0 && d < len) { g.fillStyle = `rgba(255,255,240,${a * (1 - d / len)})`; g.fillRect(-50, -50, W + 100, H + 100); }
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (OV && OV.active && OV.active(t)) OV.draw(g, cv, t);
  // pre-roll: the night scene waits in the dark while the pickup plays
  if (t < T(0)) { g.fillStyle = `rgba(0,0,0,${0.45 - 0.35 * (SC.preRollFlash ? hitEnv(SC.preRollFlash, t, 0.07) : 0)})`; g.fillRect(0, 0, W, H); }
  if (EP.READY !== undefined) drawReady(t);
  if (opts.captions !== false) { drawCaptions(t); drawEnd(t); }
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.36)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------- covers (4:3 and 3:4)
function renderCover(kind) {
  const C = EP.封面;
  renderFrame(T(C.time[0]) + C.time[1], { captions: false });     // night finale, every row lit
  const scene = canvas(); scene.getContext('2d').drawImage(cv, 0, 0);
  const CW = kind === 'v' ? 1080 : 1440, CH = kind === 'v' ? 1440 : 1080;
  cv.width = CW; cv.height = CH;
  g.setTransform(1, 0, 0, 1, 0, 0);
  const shade = C.shade || '8,4,30';
  if (C.layout === 'bottom') {                             // 主体在画面上半（如片尾曲的舞台）：以 C.cx 为中心铺满，字压在下方
    const pick = (v, d) => (v && typeof v === 'object' ? v[kind] : v) ?? d;   // zoom/y0 可以写 {h, v} 两版各一个
    const s = Math.max(CW / W, CH / H) * pick(C.zoom, 1), cx = C.cx ?? W / 2;
    g.drawImage(scene, 0, 0, W, H, CW / 2 - cx * s, -pick(C.y0, 0) * s, W * s, H * s);
    const f = pick(C.shadeFrom, 0.38);
    const gr = g.createLinearGradient(0, 0, 0, CH);
    gr.addColorStop(f, `rgba(${shade},0)`); gr.addColorStop(f + 0.07, `rgba(${shade},.82)`); gr.addColorStop(1, `rgba(${shade},.92)`);
    g.fillStyle = gr; g.fillRect(0, 0, CW, CH);
  } else if (C.layout === 'top') {                              // 主体在画面中间（如 3D 段）：居中铺满，字压在上方
    const s = Math.max(CW / W, CH / H);
    g.drawImage(scene, 0, 0, W, H, (CW - W * s) / 2, (CH - H * s) / 2, W * s, H * s);
    const gr = g.createLinearGradient(0, 0, 0, CH);
    gr.addColorStop(0, `rgba(${shade},.88)`); gr.addColorStop(C.shadeTo || 0.3, `rgba(${shade},.6)`); gr.addColorStop((C.shadeTo || 0.3) + 0.14, `rgba(${shade},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, CW, CH);
  } else if (kind === 'v') {
    const s = CH / H * 1.0;                                // fill the height, keep the band on the left
    g.drawImage(scene, 0, 0, W, H, -10, 0, W * s, H * s);
    const gr = g.createLinearGradient(0, 0, 0, CH);
    gr.addColorStop(0, `rgba(${shade},.92)`); gr.addColorStop(0.42, `rgba(${shade},.78)`); gr.addColorStop(0.62, `rgba(${shade},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, CW, CH);
  } else {
    g.drawImage(scene, 0, 0, W, H, 0, 0, W, H);
    const gr = g.createLinearGradient(0, 0, CW, 0);
    gr.addColorStop(0, `rgba(${shade},0)`); gr.addColorStop(0.36, `rgba(${shade},.55)`); gr.addColorStop(0.55, `rgba(${shade},.85)`);
    g.fillStyle = gr; g.fillRect(0, 0, CW, CH);
  }
  const cx = kind === 'v' || C.layout === 'top' ? CW / 2 : (C.hx || 1010);
  for (const [text, size, fill, style, y] of C[kind]) {
    textBlock(text, cx, y, size, { fill, font: style === 'latin' ? FONT_LATIN : FONT_CN, stroke: style === 'g' ? '#1d3a08' : undefined });
  }
}

// ---------------------------------------------------------------- boot
try {
  await loadFonts();
  await loadAssets();
  await SCENE.build(ctx);
  if (OV) await OV.init({ W, H, T, EP, ctx });
  buildNotes();
  window.renderFrame = renderFrame;
  window.FILM = { FPS, W, H, DURATION, frames: Math.round(DURATION * FPS) };
  const cover = q.get('cover');
  if (cover) renderCover(cover); else renderFrame(T(0) + 1);
  window.__ready = true;
} catch (e) {
  console.error('boot failed', e.stack || e);
  window.__error = String(e.stack || e);
}
