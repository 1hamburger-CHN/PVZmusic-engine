// 截游戏原图当 Codex 参考：node ref.mjs   → 3d/ref/<名>.png
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '../../../引擎/出片/serve.mjs';
import { launchChrome, closeChrome, openPage } from '../../../引擎/出片/cdp.mjs';
import { ROOT } from '../../../工具/paths.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const jobs = {
  melonpult: 'n=Melonpult', melon: 'img=IMAGE_REANIM_MELONPULT_MELON', pot: 'n=Pot',
  magnet: 'n=Magnetshroom', chomper: 'n=Chomper', tallnut: 'n=Tallnut', pumpkin: 'n=Pumpkin',
  football: 'n=Zombie_football&a=anim_walk',
  zombie: 'n=Zombie&a=anim_walk&hide=Zombie_flaghand,Zombie_innerarm_screendoor,anim_screendoor,Zombie_innerarm_screendoor_hand,Zombie_outerarm_screendoor,Zombie_duckytube,Zombie_whitewater,Zombie_whitewater2,Zombie_mustache,anim_tongue,anim_cone,anim_bucket',
  conehead: 'n=Zombie&a=anim_walk&hide=Zombie_flaghand,Zombie_innerarm_screendoor,anim_screendoor,Zombie_innerarm_screendoor_hand,Zombie_outerarm_screendoor,Zombie_duckytube,Zombie_whitewater,Zombie_whitewater2,Zombie_mustache,anim_tongue,anim_bucket',
  buckethead: 'n=Zombie&a=anim_walk&hide=Zombie_flaghand,Zombie_innerarm_screendoor,anim_screendoor,Zombie_innerarm_screendoor_hand,Zombie_outerarm_screendoor,Zombie_duckytube,Zombie_whitewater,Zombie_whitewater2,Zombie_mustache,anim_tongue,anim_cone',
};
const only = process.argv.slice(2); if (only.length) for (const k of Object.keys(jobs)) if (!only.includes(k)) delete jobs[k];
const { server, port } = await serve(ROOT);
const base = `http://127.0.0.1:${port}/${encodeURIComponent('排山倒海')}/${encodeURIComponent('工程文件')}/3d/ref.html?`;
const chrome = await launchChrome({ width: 1024, height: 1024 });
fs.mkdirSync(path.join(HERE, 'ref'), { recursive: true });
try {
  for (const [k, q] of Object.entries(jobs)) {
    const pg = await openPage(chrome, base + q, { width: 1024, height: 1024, onConsole: (t, m) => { if (t === 'error' || t === 'exception') console.log(`[${t}] ${m}`); } });
    await pg.waitFor('window.__ready === true || !!window.__error', 60000);
    const err = await pg.evaluate('window.__error || null');
    if (err) { console.log(k, 'ERR', err); pg.close(); continue; }
    fs.writeFileSync(path.join(HERE, 'ref', k + '.png'), await pg.shot('png'));
    console.log('写入', k); pg.close();
  }
} finally { await closeChrome(chrome); server.close(); }
