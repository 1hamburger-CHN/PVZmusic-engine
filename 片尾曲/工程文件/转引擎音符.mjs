// 把 audio/events_秒.json（{行名: [[秒, 力度, 时长, 音高|null]]}）转成引擎 film.js 用的 audio/events.json：
// {窗口名: [{row, tRow, note, name, vol, echo, len, ch, ins, layer}]}。
// 11-14 第六版：105 BPM 4/4。小节 k 起于原曲 PH + k × 2.2857 秒 = 32 行 = 16 格（十六分音符，一格 2 行）。
// 窗口 m<k> = 从第 k 小节起的 2 小节（64 行）；k 奇偶都生成，SEQ 可以从任何小节切。
// 垫子摆在格子正中（row = 格 × 2），闪的时刻用真实起音（tRow，film.js 认这个字段）。一格一层只留一个：旋律留最高、贝斯留最低、鼓留最响。
// 用法：node 转引擎音符.mjs   → 写 audio/events.json，并按音级出现次数打印估出的调
import fs from 'node:fs';
import { detectKey } from '../../引擎/画面/乐理.js';
import { BPM, PH } from './episode.js';

const BAR = 4 * 60 / BPM, ROW = BAR / 32, NBAR = 70;
const PICK = { piano: 'high', synthMid: 'high', synthHi: 'high', pluck: 'high', wind: 'high', bass: 'low' };
// 第七版：弹拨行去掉（用户），弹拨的音不画。11-16 第十一版：合成器高音线是一条正弦波（泛音比基音低 57 dB 以上），单独成行 synthHi
// 11-22 第十二版：合成器并进正弦波（合成器分轨就是正弦波），'合成器' 这一行的音不画；正弦波行的音全照 MIDI 轨 10（events_秒 的“合成器高音”）
const SKIP = new Set(['合成器', '弹拨', '木管']);
const ID = { '踩镲': 'hat', '拍手': 'snare', '底鼓': 'kick', '搓碟': 'scratch', '贝斯': 'bass', '合成器高音': 'synthHi', '叮咚': 'ding', '钢琴': 'piano' };
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const src = JSON.parse(fs.readFileSync('audio/events_秒.json', 'utf8'));
const out = {}, hist = Array(12).fill(0), last = {}, BEST = {};
for (let k = 0; k < NBAR; k++) out['m' + k] = [];
for (const [row名, arr] of Object.entries(src)) {
  if (SKIP.has(row名)) continue;
  const layer = ID[row名]; if (!layer) { console.log('不认识的行', row名); continue; }
  const best = (BEST[layer] ??= new Map());   // 按层合并：几个来源行进同一层时一格也只留一个
  for (const [t, vel, dur, pitch] of arr) {
    let bar = Math.floor((t - PH) / BAR), cell = Math.round((t - PH - bar * BAR) / ROW / 2);
    if (cell >= 16) { bar += 1; cell -= 16; }
    if (bar < 0 || bar >= NBAR) continue;
    const key = bar * 100 + cell, old = best.get(key), mode = PICK[layer];
    if (!old || (mode === 'high' ? pitch > old.pitch : mode === 'low' ? pitch < old.pitch : vel > old.vel)) best.set(key, { bar, cell, t, vel, dur, pitch });
  }
}
for (const [layer, best] of Object.entries(BEST)) {
  const sorted = [...best.values()].sort((a, b) => a.bar - b.bar || a.cell - b.cell);
  for (const e of sorted) {
    const note = e.pitch ?? last[layer] ?? 60;   // 测不出音高：垫子高度跟前一个音，不写音名
    if (e.pitch != null) last[layer] = e.pitch;
    const name = e.pitch == null ? '' : NAMES[note % 12] + (Math.floor(note / 12) - 1);
    for (const s of [e.bar - 1, e.bar]) {           // 这个音在 m<bar-1> 的后半、m<bar> 的前半
      if (s < 0 || s >= NBAR) continue;
      const off = (e.bar - s) * 32;
      out['m' + s].push({ row: off + e.cell * 2, tRow: Math.round((e.t - PH - s * BAR) / ROW * 100) / 100, note, name,
        vol: Math.round(Math.min(64, 16 + 48 * e.vel)), echo: false, len: Math.max(1, Math.round(e.dur / ROW)), ch: 0, ins: 1, layer });
    }
    if (e.pitch != null && layer !== 'ding') hist[note % 12] += e.dur;
  }
}
for (const w of Object.keys(out)) out[w].sort((a, b) => a.row - b.row || a.note - b.note);
fs.writeFileSync('audio/events.json', JSON.stringify(out));
const k = detectKey(hist);
console.log('窗口', Object.keys(out).length, '个；估调前三：', k.slice(0, 3).map((x) => `${x.key} ${x.r.toFixed(3)}`).join(' | '));
console.log('音级（按时值）：', NAMES.map((n, i) => `${n}:${hist[i].toFixed(0)}`).join(' '));
