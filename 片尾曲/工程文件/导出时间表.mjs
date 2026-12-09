// 把 episode.js 的时间（片子秒）导出给 配乐.py，保证声音和画面同一个钟。写 audio/时间表.json
import fs from 'node:fs';
import * as E from './episode.js';
const blk = (name) => E.PH + +name.slice(1) * E.BAR;   // m<k> = 第 k 小节起（105 BPM，一小节 2.2857 s）
const LAY = E.LAYER_ORDER.filter((l) => E.T(...E.ENTRY[l]) < E.T(E.REPLAY_AT));
const out = {
  PH: E.PH,
  DURATION: E.DURATION, BAR: E.BAR, T0: E.T(0), TDROP: E.T(E.DROP), TREPLAY: E.T(E.REPLAY_AT), READY: E.READY,
  songHook0: blk(E.SEQ[0]), songDrop: blk(E.SEQ[E.DROP]),
  // 叠层段里醒的层（弹拨叠层段听不清，ENTRY 写在重放那一刻，不进叠层段的混音和自检）
  order: LAY,
  wake: Object.fromEntries(LAY.map((l) => [l, E.T(...E.ENTRY[l])])),
  exit: Object.fromEntries(LAY.map((l) => [l, E.T(...E.EXIT[l])])),
};
fs.writeFileSync(new URL('./audio/时间表.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out));
