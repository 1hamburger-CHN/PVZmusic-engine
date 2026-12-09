// 截单帧或封面。画面是时间的纯函数，检查不用等全片。
// 用法:
//   node 引擎/出片/截图.mjs <期名> 秒,秒,...        写到 <期>/工程文件/preview/f-<秒>.png
//   node 引擎/出片/截图.mjs <期名> cover            写 <期>/发布包/封面_横版.png（1440×1080）和 封面_竖版.png（1080×1440）
import path from 'node:path';
import fs from 'node:fs';
import { serve } from './serve.mjs';
import { launchChrome, closeChrome, openPage } from './cdp.mjs';
import { ROOT, epDir } from '../../工具/paths.mjs';

const [, , ep, what = '1'] = process.argv;
const EPD = epDir(ep);
const { server, port } = await serve(ROOT);
const base = `http://127.0.0.1:${port}/${encodeURIComponent('引擎')}/${encodeURIComponent('画面')}/index.html?ep=${encodeURIComponent(path.basename(EPD))}`;
const jobs = what === 'cover'
  ? [{ q: '&cover=h', w: 1440, h: 1080, out: `${EPD}/发布包/封面_横版.png` }, { q: '&cover=v', w: 1080, h: 1440, out: `${EPD}/发布包/封面_竖版.png` }]
  : what.split(',').map((s) => ({ t: +s, w: 1920, h: 1080, out: `${EPD}/工程文件/preview/f-${s}.png` }));
let ok = true;
const chrome = await launchChrome();
try {
  let pg = null, lastQ = null;
  for (const j of jobs) {
    const qs = j.q || '';
    if (!pg || qs !== lastQ || j.q) {
      if (pg) pg.close();
      pg = await openPage(chrome, base + qs, { width: j.w, height: j.h, onConsole: (t, m) => { if (t === 'error' || t === 'exception') console.log(`[${t}] ${m}`); } });
      await pg.waitFor('window.__ready === true || !!window.__error', 120000);
      const err = await pg.evaluate('window.__error || null');
      if (err) throw new Error(err);
      lastQ = qs;
    }
    if (j.t !== undefined) await pg.evaluate(`window.renderFrame(${j.t})`);
    fs.mkdirSync(path.dirname(j.out), { recursive: true });
    fs.writeFileSync(j.out, await pg.shot('png'));
    console.log('写入', j.out);
  }
  if (pg) pg.close();
} catch (e) { ok = false; console.error(e.message || e); }
await closeChrome(chrome);
server.close();
process.exit(ok ? 0 : 1);
