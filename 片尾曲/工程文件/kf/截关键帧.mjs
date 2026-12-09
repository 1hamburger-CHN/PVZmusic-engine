// 用法: node 片尾曲/工程文件/kf/截关键帧.mjs  → 写 片尾曲/工程文件/preview/kf1.png kf2.png kf3.png
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '../../../引擎/出片/serve.mjs';
import { launchChrome, closeChrome, openPage } from '../../../引擎/出片/cdp.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const OUT = path.resolve(HERE, '../preview');
const SHOTS = [[1, 131.6], [2, 76.6], [3, 85.2]];
const { server, port } = await serve(ROOT);
const chrome = await launchChrome();
let ok = true;
try {
  for (const [k, t] of SHOTS) {
    const url = `http://127.0.0.1:${port}/${encodeURIComponent('片尾曲')}/${encodeURIComponent('工程文件')}/kf/keyframes.html?kf=${k}`;
    const pg = await openPage(chrome, url, { onConsole: (ty, m) => { if (ty !== 'log') console.log(`[${ty}] ${m}`); } });
    await pg.waitFor('window.__ready === true || !!window.__error', 120000);
    const err = await pg.evaluate('window.__error || null'); if (err) throw new Error(err);
    await pg.evaluate(`window.renderFrame(${t})`);
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, `kf${k}.png`), await pg.shot('png'));
    console.log('写入', `kf${k}.png`);
    pg.close();
  }
} catch (e) { ok = false; console.error(e.message || e); }
await closeChrome(chrome); server.close(); process.exit(ok ? 0 : 1);
