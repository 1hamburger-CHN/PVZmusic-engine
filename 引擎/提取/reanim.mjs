// PvZ GOTY compiled reanim (.reanim.compiled) -> JSON.
// File: u32 0xDEADFED4, u32 uncompressedSize, zlib stream. Payload = the game's DefMap cache:
// u32 schemaHash, ReanimatorDefinition {tracksPtr, trackCount, fps, atlasPtr},
// u32 sizeof(track)=12, tracks[n] {namePtr, transformsPtr, transformCount},
// then per track: name string, u32 sizeof(transform)=44, transforms[k] {x,y,kx,ky,sx,sy,f,a, imgPtr, fontPtr, textPtr},
// then per transform: image, font, text strings (u32 len + bytes).
// Missing fields are -10000 and inherit from the previous frame (filled here, like the game does).
// usage: node reanim.mjs <inDir> <outDir> [names...]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PH = -10000;

export function parseReanim(buf) {
  if (buf.readUInt32LE(0) !== 0xdeadfed4) throw new Error('bad cookie');
  const d = zlib.inflateSync(buf.subarray(8));
  let p = 0;
  const u32 = () => { const v = d.readUInt32LE(p); p += 4; return v; };
  const f32 = () => { const v = d.readFloatLE(p); p += 4; return v; };
  const str = () => { const n = u32(); const s = d.subarray(p, p + n).toString('latin1'); p += n; return s; };
  u32(); // schema hash
  u32(); const trackCount = u32(); const fps = f32(); u32();
  if (u32() !== 12) throw new Error('track size');
  const counts = [];
  for (let i = 0; i < trackCount; i++) { u32(); u32(); counts.push(u32()); }
  const tracks = [];
  for (let i = 0; i < trackCount; i++) {
    const name = str();
    if (u32() !== 44) throw new Error('transform size');
    const raw = [];
    for (let k = 0; k < counts[i]; k++) {
      const t = { x: f32(), y: f32(), kx: f32(), ky: f32(), sx: f32(), sy: f32(), f: f32(), a: f32() };
      p += 12;
      raw.push(t);
    }
    for (const t of raw) { t.i = str(); t.font = str(); t.text = str(); }
    tracks.push({ name, raw });
  }
  if (p !== d.length) throw new Error(`trailing bytes ${d.length - p}`);
  // fill inheritance: first frame defaults x,y,kx,ky=0 sx,sy=1 f=0 a=1, then carry previous
  for (const tr of tracks) {
    let prev = { x: 0, y: 0, kx: 0, ky: 0, sx: 1, sy: 1, f: 0, a: 1, i: '', font: '', text: '' };
    tr.frames = tr.raw.map((t) => {
      const o = {};
      for (const k of ['x', 'y', 'kx', 'ky', 'sx', 'sy', 'f', 'a']) o[k] = t[k] === PH ? prev[k] : t[k];
      for (const k of ['i', 'font', 'text']) o[k] = t[k] === '' ? prev[k] : t[k];
      prev = o;
      return o;
    });
    delete tr.raw;
  }
  return { fps, tracks };
}

if (process.argv[1] && process.argv[1].endsWith('reanim.mjs')) {
  const [, , inDir, outDir, ...names] = process.argv;
  fs.mkdirSync(outDir, { recursive: true });
  const files = fs.readdirSync(inDir).filter((f) => f.endsWith('.reanim.compiled'));
  for (const f of files) {
    const base = f.replace('.reanim.compiled', '');
    if (names.length && !names.includes(base)) continue;
    const r = parseReanim(fs.readFileSync(path.join(inDir, f)));
    fs.writeFileSync(path.join(outDir, base + '.json'), JSON.stringify(r));
    const anims = r.tracks.filter((t) => t.name.startsWith('anim_')).map((t) => {
      const on = t.frames.map((fr, i) => (fr.f === 0 ? i : -1)).filter((i) => i >= 0);
      return `${t.name}[${on[0]}-${on[on.length - 1]}]`;
    });
    console.log(`${base}: fps ${r.fps}, ${r.tracks.length} tracks, ${r.tracks[0]?.frames.length} frames; ${anims.join(' ')}`);
  }
}
