// Small DSP kit: BS.1770 loudness, true-peak estimate, look-ahead limiter, WAV I/O (float32 stereo).
import fs from 'node:fs';

function biquad(x, b, a) {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
// K-weighting coefficients for 48 kHz (ITU-R BS.1770-4)
const K1 = { b: [1.53512485958697, -2.69169618940638, 1.19839281085285], a: [1, -1.69065929318241, 0.73248077421585] };
const K2 = { b: [1, -2, 1], a: [1, -1.99004745483398, 0.99007225036621] };
const kw = (x) => biquad(biquad(x, K1.b, K1.a), K2.b, K2.a);

// Integrated loudness (LUFS) with absolute and relative gating; also returns block loudness for ranges.
export function loudness(L, R, sr = 48000, from = 0, to = L.length) {
  const l = kw(L.subarray(from, to)), r = kw(R.subarray(from, to));
  const blk = Math.round(0.4 * sr), hop = Math.round(0.1 * sr);
  const ms = [];
  for (let s = 0; s + blk <= l.length; s += hop) {
    let a = 0;
    for (let i = s; i < s + blk; i++) a += l[i] * l[i] + r[i] * r[i];
    ms.push(a / blk);
  }
  const lk = (m) => -0.691 + 10 * Math.log10(m + 1e-20);
  let g = ms.filter((m) => lk(m) > -70);
  if (!g.length) return -Infinity;
  const rel = lk(g.reduce((s, v) => s + v, 0) / g.length) - 10;
  g = g.filter((m) => lk(m) > rel);
  return lk(g.reduce((s, v) => s + v, 0) / g.length);
}

// True-peak estimate by 4x oversampling with a windowed-sinc interpolator.
export function truePeak(L, R) {
  const taps = 32, os = 4;
  const kern = [];
  for (let p = 0; p < os; p++) {
    const k = [];
    for (let j = -taps / 2; j < taps / 2; j++) {
      const x = j - p / os;
      const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
      const w = 0.5 + 0.5 * Math.cos((Math.PI * x) / (taps / 2 + 1));
      k.push(sinc * w);
    }
    kern.push(k);
  }
  let peak = 0;
  for (const ch of [L, R]) {
    for (let i = 0; i < ch.length; i++) {
      const v = Math.abs(ch[i]); if (v > peak) peak = v;
      if (v < peak * 0.5) continue; // interpolated peaks only matter near existing peaks
      for (let p = 1; p < os; p++) {
        let s = 0; const k = kern[p];
        for (let j = 0; j < taps; j++) { const idx = i + j - taps / 2 + 1; if (idx >= 0 && idx < ch.length) s += ch[idx] * k[j]; }
        const a = Math.abs(s); if (a > peak) peak = a;
      }
    }
  }
  return 20 * Math.log10(peak + 1e-20);
}

// Look-ahead peak limiter (stereo-linked). ceiling in dBFS; release in seconds.
export function limit(L, R, sr, ceilingDb = -3, lookahead = 0.005, release = 0.08) {
  const c = 10 ** (ceilingDb / 20);
  const n = L.length, la = Math.round(lookahead * sr);
  const need = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = Math.max(Math.abs(L[i]), Math.abs(R[i])); need[i] = p > c ? c / p : 1; }
  // minimum over the look-ahead window (sliding min with a deque)
  const minAhead = new Float32Array(n);
  const dq = []; let head = 0;
  for (let i = n - 1; i >= 0; i--) {
    while (dq.length > head && need[dq[dq.length - 1]] >= need[i]) dq.pop();
    dq.push(i);
    while (dq[head] > i + la) head++;
    minAhead[i] = need[dq[head]];
  }
  // drop instantly to the look-ahead minimum, recover with a one-pole release
  const rel = Math.exp(-1 / (release * sr));
  const g1 = new Float32Array(n);
  let g = 1;
  for (let i = 0; i < n; i++) { g = minAhead[i] < g ? minAhead[i] : minAhead[i] + (g - minAhead[i]) * rel; g1[i] = g; }
  // trailing box average over the look-ahead length turns each drop into a ramp that lands exactly on the peak
  const outL = new Float32Array(n), outR = new Float32Array(n);
  // 片头之前按 g1[0] 算（解谜期 11-13：预备拍一开头就很响，原来按 1 算，前 5 ms 压不下来，真峰值超标 → 每轮压低上限再加增益，越修越爆）。
  // 开头不超限时 g1[0] = 1，和原来逐字节相同
  let acc = la * (g1[0] - 1), gr = 0, worst = 0;
  for (let i = 0; i < n; i++) {
    acc += g1[i] - (i >= la ? g1[i - la] : g1[0]);
    const gg = acc / la + 1;
    outL[i] = L[i] * gg; outR[i] = R[i] * gg;
    const d = -20 * Math.log10(gg); if (d > gr) { gr = d; worst = i; }
  }
  return { L: outL, R: outR, maxGainReductionDb: gr, worstAt: worst };
}

export function readF32Stereo(file) {
  const b = fs.readFileSync(file);
  const f = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
  const n = f.length / 2, L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { L[i] = f[2 * i]; R[i] = f[2 * i + 1]; }
  return { L, R };
}

export function writeWav16(file, L, R, sr) {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  let seed = 22222;
  const tpdf = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; const a = seed / 0x7fffffff; seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (a - seed / 0x7fffffff); };
  for (let i = 0; i < n; i++) {
    for (const [k, ch] of [[0, L], [1, R]]) {
      const v = Math.max(-32768, Math.min(32767, Math.round(ch[i] * 32767 + tpdf())));
      buf.writeInt16LE(v, 44 + i * 4 + k * 2);
    }
  }
  fs.writeFileSync(file, buf);
}
