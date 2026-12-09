// PvZ reanimation player for Canvas2D. Definitions come from tools/extract/reanim.mjs JSON,
// part images from the game's pak (ids resolved through assets/images.json).

const imageCache = new Map();
let imageMap = null;
let defaultRoot = '../game_pak/';

export async function loadImageMap(url = '../assets/images.json', root) {
  imageMap = await (await fetch(url)).json();
  if (root) defaultRoot = root;
}

function loadImg(src) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('img ' + src)); im.src = src; });
}

// Load an image id (or a path under game_pak/) as a canvas-drawable, merging jpg + alpha masks like PopCap does.
export async function getImage(id, root = defaultRoot) {
  if (imageCache.has(id)) return imageCache.get(id);
  const p = (async () => {
    const ent = imageMap[id] || { file: id };
    const im = await loadImg(root + ent.file);
    if (!ent.alpha) return im;
    const al = await loadImg(root + ent.alpha);
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height);
    const a = document.createElement('canvas'); a.width = c.width; a.height = c.height;
    const ag = a.getContext('2d'); ag.drawImage(al, 0, 0, c.width, c.height);
    const ad = ag.getImageData(0, 0, c.width, c.height).data;
    for (let i = 0; i < d.data.length; i += 4) d.data[i + 3] = ad[i];
    g.putImageData(d, 0, 0);
    return c;
  })();
  imageCache.set(id, p);
  return p;
}

export class ReanimDef {
  static async load(name, root = '../assets/reanim/', imgRoot = defaultRoot) {
    const def = new ReanimDef(await (await fetch(root + name + '.json')).json(), name);
    const ids = new Set();
    for (const t of def.tracks) for (const f of t.frames) if (f.i) ids.add(f.i);
    await Promise.all([...ids].map(async (id) => { def.images.set(id, await getImage(id, imgRoot)); }));
    return def;
  }
  constructor(json, name) {
    this.name = name; this.fps = json.fps; this.tracks = json.tracks; this.images = new Map();
    this.anims = {};
    for (const t of this.tracks) {
      if (!t.name.startsWith('anim_')) continue;
      let s = -1, e = -1;
      t.frames.forEach((fr, i) => { if (fr.f === 0) { if (s < 0) s = i; e = i; } });
      if (s >= 0 && !this.anims[t.name]) this.anims[t.name] = [s, e];
    }
    // every track that carries an image is drawn (anim_face / anim_sleep / anim_blink included);
    // per-frame f = -1 hides parts outside their range, exactly like the game.
    this.drawTracks = this.tracks.filter((t) => t.frames.some((f) => f.i));
  }
  range(anim) { return this.anims[anim] || [0, this.tracks[0].frames.length - 1]; }
}

const D2R = Math.PI / 180;

// Interpolated transform of a track at a fractional frame inside [s, e] (loop wraps e -> s).
function trackAt(track, s, e, ff, loop) {
  let f0 = Math.floor(ff), frac = ff - f0;
  let f1 = f0 + 1;
  if (f1 > e) { f1 = loop ? s : e; if (!loop) frac = 0; }
  const A = track.frames[f0], B = track.frames[f1];
  if (!A) return null;
  return {
    x: A.x + (B.x - A.x) * frac, y: A.y + (B.y - A.y) * frac,
    kx: A.kx + (B.kx - A.kx) * frac, ky: A.ky + (B.ky - A.ky) * frac,
    sx: A.sx + (B.sx - A.sx) * frac, sy: A.sy + (B.sy - A.sy) * frac,
    a: A.a + (B.a - A.a) * frac, f: A.f, i: A.i,
  };
}

// Draw `def` playing `anim` at `time` seconds (rate multiplies the definition fps).
// opts: {loop=true, rate=1, alpha=1, hide:Set of track names, only:Set, swap:{trackName:imageId}, frame: explicit fractional frame}
export function drawReanim(g, def, anim, time, opts = {}) {
  const [s, e] = def.range(anim);
  const n = e - s + 1;
  const loop = opts.loop !== false;
  let ff;
  if (opts.frame !== undefined) ff = s + Math.min(opts.frame, n - 1);
  else {
    const fpos = time * def.fps * (opts.rate ?? 1);
    ff = loop ? s + (((fpos % n) + n) % n) : s + Math.min(Math.max(fpos, 0), n - 1);
  }
  const alpha = opts.alpha ?? 1;
  for (const tr of def.drawTracks) {
    if (opts.hide && opts.hide.has(tr.name)) continue;
    if (opts.only && !opts.only.has(tr.name)) continue;
    const T = trackAt(tr, s, e, ff, loop);
    if (!T || T.f === -1 || !T.i) continue;
    const id = (opts.swap && opts.swap[tr.name]) || T.i;
    const img = def.images.get(id);
    if (!img) continue;
    const kx = T.kx * D2R, ky = T.ky * D2R;
    g.save();
    g.transform(Math.cos(kx) * T.sx, Math.sin(kx) * T.sx, -Math.sin(ky) * T.sy, Math.cos(ky) * T.sy, T.x, T.y);
    g.globalAlpha *= T.a * alpha;
    if (img.__s) g.scale(1 / img.__s, 1 / img.__s);   // 高分辨率替换图（如自定义红字）
    g.drawImage(img, 0, 0);
    g.restore();
  }
}

// Bounding box of the drawn parts over an anim (sampled), for placing a plant on a tile.
// 贴图里不透明像素的外框（游戏的零件图四周常有一圈透明边，按整张图算会让植物“脚底”比真的低，种下去就悬空）
const OPAQUE = new WeakMap();
function opaqueRect(img) {
  if (OPAQUE.has(img)) return OPAQUE.get(img);
  let r = { x0: 0, y0: 0, x1: img.width, y1: img.height };
  try {
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
    const d = cx.getImageData(0, 0, img.width, img.height).data;
    let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
    for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if (d[(y * img.width + x) * 4 + 3] > 24) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 >= 0) r = { x0, y0, x1: x1 + 1, y1: y1 + 1 };
  } catch (e) { /* 读不到像素就按整张图 */ }
  OPAQUE.set(img, r);
  return r;
}
// opaque = true：按贴图里不透明的部分算（种在地上/花盆上用）；默认按整张图（第 17 期屋顶的摆位按这个调过，不动）
export function reanimBounds(def, anim, samples = 12, opaque = false) {
  const [s, e] = def.range(anim);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let k = 0; k < samples; k++) {
    const ff = s + (e - s) * (k / Math.max(1, samples - 1));
    for (const tr of def.drawTracks) {
      const T = trackAt(tr, s, e, ff, false);
      if (!T || T.f === -1 || !T.i) continue;
      const img = def.images.get(T.i); if (!img) continue;
      const kx = T.kx * D2R, ky = T.ky * D2R;
      const a = Math.cos(kx) * T.sx, b = Math.sin(kx) * T.sx, c = -Math.sin(ky) * T.sy, d = Math.cos(ky) * T.sy;
      const o = opaque ? opaqueRect(img) : { x0: 0, y0: 0, x1: img.width, y1: img.height };
      for (const [px, py] of [[o.x0, o.y0], [o.x1, o.y0], [o.x0, o.y1], [o.x1, o.y1]]) {
        const X = a * px + c * py + T.x, Y = b * px + d * py + T.y;
        x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y);
      }
    }
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
