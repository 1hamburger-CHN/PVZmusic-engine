// 调试：打开片子页面，跑一段 JS 打印结果。node eval.mjs "<js 表达式>"
import { serve } from '../../../引擎/出片/serve.mjs';
import { launchChrome, closeChrome, openPage } from '../../../引擎/出片/cdp.mjs';
import { ROOT } from '../../../工具/paths.mjs';
const { server, port } = await serve(ROOT);
const chrome = await launchChrome();
try {
  const pg = await openPage(chrome, `http://127.0.0.1:${port}/${encodeURIComponent('引擎')}/${encodeURIComponent('画面')}/index.html?ep=${encodeURIComponent('排山倒海')}`, { onConsole: (t, m) => console.log(`[${t}] ${m}`) });
  await pg.waitFor('window.__ready === true || !!window.__error', 400000);
  console.log(JSON.stringify(await pg.evaluate(process.argv[2]), null, 1));
  pg.close();
} finally { await closeChrome(chrome); server.close(); }
