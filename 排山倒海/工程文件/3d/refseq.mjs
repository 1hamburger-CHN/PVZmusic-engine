// 原版动画逐帧：node refseq.mjs <名> <anim> <帧,帧,...>  → ref/seq/<名>_<anim>_<帧>.png
import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
import { serve } from '../../../引擎/出片/serve.mjs';
import { launchChrome, closeChrome, openPage } from '../../../引擎/出片/cdp.mjs';
import { ROOT } from '../../../工具/paths.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const [n, a, fs_] = process.argv.slice(2);
const { server, port } = await serve(ROOT);
const base = `http://127.0.0.1:${port}/${encodeURIComponent('排山倒海')}/${encodeURIComponent('工程文件')}/3d/ref.html?`;
const chrome = await launchChrome({ width: 1024, height: 1024 });
fs.mkdirSync(path.join(HERE, 'ref', 'seq'), { recursive: true });
try {
  for (const f of fs_.split(',')) {
    const pg = await openPage(chrome, base + `n=${n}&a=${a}&f=${f}`, { width: 1024, height: 1024 });
    await pg.waitFor('window.__ready === true || !!window.__error', 60000);
    const err = await pg.evaluate('window.__error || null'); if (err) { console.log('ERR', err); pg.close(); continue; }
    fs.writeFileSync(path.join(HERE, 'ref', 'seq', `${n}_${a}_${f}.png`), await pg.shot('png')); pg.close();
  }
} finally { await closeChrome(chrome); server.close(); }
