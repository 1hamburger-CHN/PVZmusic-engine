// 纯 JS 的 PNG 读写（8 bit RGB / RGBA，不隔行），给比对和拼图用，不依赖任何 npm 包。
import fs from 'node:fs';
import zlib from 'node:zlib';

export function readPng(file) {
  const b = fs.readFileSync(file);
  let p = 8, W, H, ct, idat = [];
  while (p < b.length) {
    const len = b.readUInt32BE(p), type = b.toString('latin1', p + 4, p + 8), data = b.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { W = data.readUInt32BE(0); H = data.readUInt32BE(4); ct = data[9]; if (data[8] !== 8 || data[12]) throw new Error('只支持 8 bit 不隔行 PNG'); }
    else if (type === 'IDAT') idat.push(data);
    p += 12 + len;
  }
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : 0;
  if (!bpp) throw new Error('只支持 RGB/RGBA PNG');
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = W * bpp, img = Buffer.alloc(W * H * bpp);
  for (let y = 0; y < H; y++) {
    const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const prev = y ? img.subarray((y - 1) * stride, y * stride) : null, cur = img.subarray(y * stride, (y + 1) * stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, up = prev ? prev[i] : 0, c = prev && i >= bpp ? prev[i - bpp] : 0;
      let v = row[i];
      if (f === 1) v += a; else if (f === 2) v += up; else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) { const pp = a + up - c, pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      cur[i] = v & 255;
    }
  }
  // 统一成 RGB
  const rgb = Buffer.alloc(W * H * 3);
  for (let i = 0, j = 0; i < W * H; i++, j += bpp) { rgb[3 * i] = img[j]; rgb[3 * i + 1] = img[j + 1]; rgb[3 * i + 2] = img[j + 2]; }
  return { W, H, rgb };
}

export function writePng(file, W, H, rgb) {
  const o = Buffer.alloc(H * (W * 3 + 1));
  for (let y = 0; y < H; y++) { o[y * (W * 3 + 1)] = 0; rgb.copy(o, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3); }
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const L = Buffer.alloc(4); L.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t, 'latin1'), d]); const C = Buffer.alloc(4); C.writeUInt32BE(crc(td)); return Buffer.concat([L, td, C]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(o, { level: 6 })), chunk('IEND', Buffer.alloc(0))]));
}

// 两张同尺寸图：相同像素比例、PSNR（dB，完全相同为 Infinity）、最大差
export function compare(a, b) {
  if (a.W !== b.W || a.H !== b.H) throw new Error('尺寸不同');
  let se = 0, diffPx = 0, maxd = 0;
  for (let i = 0; i < a.W * a.H; i++) {
    let d0 = 0;
    for (let k = 0; k < 3; k++) { const d = a.rgb[3 * i + k] - b.rgb[3 * i + k]; se += d * d; d0 = Math.max(d0, Math.abs(d)); }
    if (d0) diffPx++; maxd = Math.max(maxd, d0);
  }
  const mse = se / (a.W * a.H * 3);
  return { psnr: mse ? 10 * Math.log10(255 * 255 / mse) : Infinity, diffPx, diffRatio: diffPx / (a.W * a.H), maxd };
}

// 拼图：把若干张图缩小后排成网格（最近邻），给“每段一帧”的总览用
export function contact(files, cols, cellW, out) {
  const imgs = files.map(readPng);
  const s = cellW / imgs[0].W, cellH = Math.round(imgs[0].H * s), rows = Math.ceil(imgs.length / cols);
  const W = cols * cellW, H = rows * cellH, rgb = Buffer.alloc(W * H * 3, 20);
  imgs.forEach((im, k) => {
    const ox = (k % cols) * cellW, oy = Math.floor(k / cols) * cellH;
    for (let y = 0; y < cellH; y++) for (let x = 0; x < cellW; x++) {
      const sx = Math.min(im.W - 1, Math.floor(x / s)), sy = Math.min(im.H - 1, Math.floor(y / s));
      const si = 3 * (sy * im.W + sx), di = 3 * ((oy + y) * W + ox + x);
      rgb[di] = im.rgb[si]; rgb[di + 1] = im.rgb[si + 1]; rgb[di + 2] = im.rgb[si + 2];
    }
  });
  writePng(out, W, H, rgb);
}
