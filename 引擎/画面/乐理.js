// 乐理：定调、按调拼写音名、检查字幕里的音名。
// 画面（浏览器，film.js）和检查工具（Node，工具/乐理.mjs）都 import 这个文件，保证屏幕上和检查用的是同一套拼法。
//
// episode.js 里写：
//   export const 调 = { key: 'C minor' };                       // 必填：主音 + major/minor
//   export const 调 = { key: 'A minor', 拼写: { 'D#': 'E♭' } };   // 某个调外音要换写法（理由写进 设计与计划.md）
// 没写 调 的老工程（屋顶第 17 期等）照旧显示 tracker 原名（只有升号），所以校验不受影响。
//
// 拼写规则（照通行乐理教材）：
// 1. 调内七个音：七个字母各用一次，升降号跟调号走（C 小调 = C D E♭ F G A♭ B♭）。
// 2. 小调里升高的六级、七级（旋律小调/和声小调，含导音）：写成本字母升高（C 小调 A♮ B♮，A 小调 F♯ G♯）。
// 3. 其他调外音看走向：下一个音高半音 → 写成下面那个字母升高（往上解决）；低半音 → 写成上面那个字母降低（往下解决）。
// 4. 走向看不出来时用默认：♭2（拿波里）、♭3 ♭6 ♭7（大调借小调）写降；♯4 写升；小调的大三度写本字母升高。
// 5. episode.js 的 调.拼写 覆盖以上全部（按 tracker 原名对照，例如蓝调音 'D#' → 'E♭'）。

export const FLAT = '♭', SHARP = '♯', NATURAL = '♮';
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const RAW = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const STEPS = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
const MODE_CN = { major: '大调', minor: '小调' };

const mod12 = (x) => ((x % 12) + 12) % 12;
const accStr = (d) => (d === 0 ? '' : d > 0 ? SHARP.repeat(d) : FLAT.repeat(-d));

// 'C minor' / 'Eb major' / 'F# minor' / 'A小调'
export function parseKey(s) {
  if (!s) return null;
  const m = String(s).trim().match(/^([A-G])([#♯b♭]?)\s*(major|minor|大调|小调)$/i);
  if (!m) throw new Error(`调写不出来：${s}（写成 'C minor' / 'E♭ major' 这种）`);
  const letter = m[1].toUpperCase(), acc = m[2] === '#' || m[2] === SHARP ? 1 : m[2] ? -1 : 0;
  const mode = /minor|小调/i.test(m[3]) ? 'minor' : 'major';
  const tonic = mod12(LETTER_PC[letter] + acc);
  const li = LETTERS.indexOf(letter);
  const degrees = STEPS[mode].map((st, i) => {
    const L = LETTERS[(li + i) % 7], pc = mod12(tonic + st);
    let d = mod12(pc - LETTER_PC[L]); if (d > 6) d -= 12;
    return { pc, letter: L, acc: d, name: L + accStr(d) };
  });
  const sig = degrees.reduce((s, x) => s + x.acc, 0);
  return { tonic, mode, letter, degrees, name: letter + accStr(acc) + ' ' + mode, cn: letter + accStr(acc) + MODE_CN[mode], signature: sig === 0 ? '无升降号' : `${Math.abs(sig)}个${sig > 0 ? '升' : '降'}号` };
}

// 把 pc 写到某个字母上（自动算升降）
function onLetter(pc, letter) {
  let d = mod12(pc - LETTER_PC[letter]); if (d > 6) d -= 12;
  return letter + (d === 0 ? '' : accStr(d));
}
const letterAt = (key, deg) => key.degrees[((deg % 7) + 7) % 7].letter;

// 一个音级在这个调里的身份：{ name, inKey, role }
export function spellPc(pc, key, ctx = {}) {
  pc = mod12(pc);
  const raw = RAW[pc];
  if (ctx.override && ctx.override[raw]) return { name: ctx.override[raw], inKey: false, role: '指定写法' };
  const d = key.degrees.find((x) => x.pc === pc);
  if (d) return { name: d.name, inKey: true, role: `${key.degrees.indexOf(d) + 1}级` };
  const iv = mod12(pc - key.tonic);
  // 小调升高的六、七级
  if (key.mode === 'minor' && (iv === 9 || iv === 11)) {
    const deg = iv === 9 ? 5 : 6;
    return { name: onLetter(pc, letterAt(key, deg)), inKey: false, role: iv === 11 ? '导音（升高的7级）' : '升高的6级' };
  }
  // 走向
  if (ctx.next != null) {
    const step = ctx.next - ctx.note;
    const below = key.degrees.find((x) => x.pc === mod12(pc - 1)), above = key.degrees.find((x) => x.pc === mod12(pc + 1));
    if (step === 1 && below) return { name: onLetter(pc, below.letter), inKey: false, role: '上行半音（往上解决）' };
    if (step === -1 && above) return { name: onLetter(pc, above.letter), inKey: false, role: '下行半音（往下解决）' };
  }
  // 默认
  const DEF = key.mode === 'major'
    ? { 1: [1, '♭2'], 3: [2, '♭3'], 6: [3, '♯4'], 8: [5, '♭6'], 10: [6, '♭7'] }
    : { 1: [1, '♭2'], 4: [2, '大三度（升高的3级）'], 6: [3, '♯4'] };
  const [deg, role] = DEF[iv];
  return { name: onLetter(pc, letterAt(key, deg)), inKey: false, role };
}

// 给一串音（按时间排好，同一声道）逐个拼写；notes: [{ note, ch }]，返回名字数组
// “下一个音”= 这一层里时间上下一个起音（不算回声、不算同音重复），同一时刻有几个音时取音高最近的那个——
// 一条旋律常在两个声道之间来回（白天的大提琴走 10、11 声道），所以不按声道分。
// tail 是接在后面的音（片子里下一个窗口），跨窗口也能看走向。notes 和 tail 都要按 row 排好。
export function spellSeq(notes, key, override, tail = []) {
  const all = notes.map((n) => ({ n, at: n.row })).concat(tail.map((n) => ({ n, at: n.row + 1e6 })));
  const nextOf = (i) => {
    const me = all[i];
    let at = null, best = null;
    for (let j = 0; j < all.length; j++) {
      const o = all[j];
      if (o.at <= me.at || o.n.echo || o.n.note === me.n.note) continue;
      if (at !== null && o.at > at) continue;
      if (at === null || o.at < at || Math.abs(o.n.note - me.n.note) < Math.abs(best - me.n.note)) { at = o.at; best = o.n.note; }
    }
    return best;
  };
  return notes.map((n, i) => spellPc(n.note, key, { override, note: n.note, next: nextOf(i) }));
}

// Krumhansl–Kessler 调性轮廓，按音级出现次数（可加权时值）估调
const KK = {
  major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
};
const TONIC_NAMES = { major: ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'], minor: ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'] };
function corr(a, b) {
  const ma = a.reduce((s, x) => s + x, 0) / 12, mb = b.reduce((s, x) => s + x, 0) / 12;
  let n = 0, da = 0, db = 0;
  for (let i = 0; i < 12; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return n / Math.sqrt(da * db || 1);
}
export function detectKey(hist) {
  const out = [];
  for (const mode of ['major', 'minor']) for (let t = 0; t < 12; t++) {
    const prof = Array.from({ length: 12 }, (_, i) => KK[mode][mod12(i - t)]);
    out.push({ key: `${TONIC_NAMES[mode][t]} ${mode}`, tonic: t, mode, r: corr(hist, prof) });
  }
  return out.sort((a, b) => b.r - a.r);
}

// 关系大小调算同一个调号；判调只要求调号一致 + 主音在前三名里
export function sameSignature(a, b) {
  const rel = (k) => (k.mode === 'minor' ? mod12(k.tonic + 3) : k.tonic);
  return rel(a) === rel(b);
}

// 字幕里的音名：前后不挨着别的拉丁字母的 A–G（可带 # b ♯ ♭ ♮）；“A段”“A小调”“C大调”是段落名/调名，不算
export function captionNotes(text) {
  const out = [];
  const re = /(?<![A-Za-z])([A-G])([#♯♭♮]|b(?![A-Za-z]))?(?![A-Za-z#♯♭♮])(?!\s*(?:段|小调|大调|调))/g;
  let m;
  while ((m = re.exec(text || ''))) out.push(m[0]);
  return out;
}
export const isRawSpelling = (s) => /#|b$/.test(s);   // 用了 ASCII 的 # / b，不是正式写法

// 给 events.json（{窗口:[事件]}）里的旋律音加 spelled（不带八度的正式音名）；鼓层不动。
// film.js 和 工具/乐理.mjs 都用这一个函数，屏幕上和检查报告的拼法一定一样。
// seq（片子的窗口顺序，EP.SEQ）给了的话，每个窗口末尾的音会看它在片子里下一个窗口的开头来定走向。
export function spellEvents(events, key, override, isDrum = () => false, seq = []) {
  const byWin = {};
  for (const w of Object.keys(events)) {
    const by = (byWin[w] = {});
    for (const e of events[w]) if (!isDrum(e.layer)) (by[e.layer] ||= []).push(e);
    for (const arr of Object.values(by)) arr.sort((a, b) => a.row - b.row || a.note - b.note);
  }
  const after = {};
  seq.forEach((w, k) => { if (after[w] === undefined && k + 1 < seq.length) after[w] = seq[k + 1]; });
  for (const w of Object.keys(events)) {
    for (const [l, arr] of Object.entries(byWin[w])) {
      const tail = (after[w] && byWin[after[w]] && byWin[after[w]][l]) || [];
      // 调.拼写.层 = { 层名: { 'D#': 'E♭' } }：只对这一层换写法（屋顶重置：旋律的 D♯ 往上进 E，贝斯 F 和弦里同一个键是 E♭）
      let ov = override && override.层 && override.层[l] ? { ...override, ...override.层[l] } : override;
      // 调.拼写.窗口 = { 窗口名: { 'G#': 'A♭' } }：只在这几个窗口换写法（侏罗纪 11-20：22–25 小节转到 C 小调写 A♭，别处 E 和弦里的同一个键是导音 G♯）
      if (override && override.窗口 && override.窗口[w]) ov = { ...ov, ...override.窗口[w] };
      const names = spellSeq(arr, key, ov, tail);
      arr.forEach((e, i) => { e.spelled = names[i].name; e.role = names[i].role; e.inKey = names[i].inKey; });
    }
  }
  return events;
}
export const MUSIC_CHARS = FLAT + SHARP + NATURAL;
