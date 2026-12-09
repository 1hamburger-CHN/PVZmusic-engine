// 时间线的公共部分：画面（浏览器）和混音（Node）都 import 这个文件，保证两边的时间完全一致。
// 一期的 episode.js 调用 timeline({...}) 拿到 T() 等，再写自己的字幕、层的入场时间。
//
// 单位：窗口 = 原曲的一个 order（通常 64 行 = 2 小节），行 = tracker 的一行。
// T(w, r) = 第 w 个窗口第 r 行在成片里的秒数；r 可以是小数或负数（负数用于预备拍）。
// rowsOf = {窗口名: 行数}：个别窗口不是 winRows 行（白天 order 19 只有半个 pattern，32 行）。行数要是整小节，小节线才对得上。
export function timeline({ sr = 48000, rowFrames, winRows = 64, barRows = 32, preRows = 8, SEQ, tail = 1.5, fps = 30, rowsOf = {} }) {
  const ROW = rowFrames / sr;
  const WIN = winRows * ROW;
  const BAR = barRows * ROW;
  const PRE = preRows * ROW;
  const start = [0];
  for (const n of SEQ) start.push(start[start.length - 1] + (rowsOf[n] ?? winRows));
  // 窗口号超出 SEQ（负数 = 预备拍，≥ 长度 = 片尾之后）按标准窗口长度外推
  const T = (w, r = 0) => {
    if (w < 0) return PRE + w * WIN + r * ROW;
    if (w >= SEQ.length) return PRE + (start[SEQ.length] + (w - SEQ.length) * winRows + r) * ROW;
    const k = Math.floor(w);
    return PRE + (start[k] + (w - k) * (start[k + 1] - start[k]) + r) * ROW;
  };
  const DURATION = T(SEQ.length) + tail;
  return { FPS: fps, W: 1920, H: 1080, SR: sr, ROW, WIN, BAR, PRE, T, DURATION, rowFrames, winRows, barRows, preRows, SEQ };
}

// 层在 t 时刻是否在响：DROP 之前全开；之后按 ENTRY 依次回来；FINAL 起全开（由 episode 的 ENTRY 决定）
// MUTE：整窗静音的窗口号（比如僵王砸车后音乐停一个窗口），这些窗口里所有层都不响
// opt.EXIT = {层: [窗口, 行]}：到点退场；opt.REPLAY = { at: 窗口, layers }：从这个窗口起只有 layers 里的层响（重放游戏开局那一版）
export function makeLayerOn(T, DROP, ENTRY, MUTE = [], opt = {}) {
  const EXIT = opt.EXIT || {}, RP = opt.REPLAY;
  return (layer, t) => {
    if (MUTE.some((m) => t >= T(m) && t < T(m + 1))) return false;
    if (RP && t >= T(RP.at)) return RP.layers ? RP.layers.includes(layer) : true;
    if (EXIT[layer] && t >= T(...EXIT[layer])) return false;
    if (t < T(DROP)) return true;
    const [w, r] = ENTRY[layer];
    return t >= T(w, r);
  };
}
