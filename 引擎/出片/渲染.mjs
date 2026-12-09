// 逐帧渲染一期：N 个无头 Chrome 并行画帧，按顺序送进 x264，再混入 audio/score_master.wav。
// 用法: node 引擎/出片/渲染.mjs <期名> [输出.mp4]      环境变量：WORKERS=8 并行数，FRAMES=a-b 只渲一段（不混音）
// 默认输出 <期>/成片.mp4（先写 <期>/工程文件/renders/video_only.mp4）。
import path from 'node:path';
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { serve } from './serve.mjs';
import { launchChrome, closeChrome, openPage } from './cdp.mjs';
import { ROOT, FFMPEG, epDir } from '../../工具/paths.mjs';

const ep = process.argv[2];
const EPD = epDir(ep);
const out = path.resolve(process.argv[3] || `${EPD}/成片.mp4`);
const videoOnly = process.env.FRAMES && process.argv[3] ? out : `${EPD}/工程文件/renders/video_only.mp4`;
const NW = +(process.env.WORKERS || 8);
const { server, port } = await serve(ROOT);
const url = `http://127.0.0.1:${port}/${encodeURIComponent('引擎')}/${encodeURIComponent('画面')}/index.html?ep=${encodeURIComponent(path.relative(ROOT, EPD).split(path.sep).join('/'))}` + (process.env.PVZ_SAMPLE === '1' ? '&sample=1' : '') + (process.env.CAP ? `&cap=${encodeURIComponent(process.env.CAP)}` : '');   // CAP = 换掉字幕的 JSON（12-03）

async function startWorker(id) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const chrome = await launchChrome();
    try {
      const pg = await openPage(chrome, url, { onConsole: (t, m) => { if (t === 'error' || t === 'exception') console.log(`[w${id} ${t}] ${m}`); } });
      await pg.waitFor('window.__ready === true || !!window.__error', 180000);
      const err = await pg.evaluate('window.__error || null');
      if (err) throw new Error(err);
      return { id, chrome, pg };
    } catch (e) {
      console.log(`进程 ${id} 没起来（${e.message}），重试`);
      await closeChrome(chrome);
    }
  }
  throw new Error('渲染进程起不来');
}

const workers = await Promise.all([...Array(NW)].map((_, i) => startWorker(i)));
const info = await workers[0].pg.evaluate('window.FILM');
let [f0, f1] = [0, info.frames - 1];
if (process.env.FRAMES) { const m = process.env.FRAMES.match(/^(\d+)-(\d+)$/); if (!m) throw new Error('FRAMES=a-b'); [f0, f1] = [+m[1], +m[2]]; }
console.log(`渲染第 ${f0}-${f1} 帧（共 ${info.frames} 帧，${info.DURATION.toFixed(2)} 秒），${NW} 个进程 -> ${videoOnly}`);

fs.mkdirSync(path.dirname(videoOnly), { recursive: true });
const ff = spawn(FFMPEG, ['-y', '-f', 'image2pipe', '-framerate', String(info.FPS), '-c:v', 'mjpeg', '-i', '-',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
  '-movflags', '+faststart', videoOnly], { stdio: ['pipe', 'ignore', 'pipe'] });
let fflog = ''; ff.stderr.on('data', (d) => { fflog = (fflog + d).slice(-4000); });

const done = new Map();
let next = f0, written = f0;
const t0 = Date.now();
async function writeReady() {
  while (done.has(written)) {
    const buf = done.get(written); done.delete(written);
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    written++;
    if (written % 150 === 0) { const fps = (written - f0) / ((Date.now() - t0) / 1000); console.log(`  ${written - f0}/${f1 - f0 + 1} 帧，${fps.toFixed(1)} 帧/秒`); }
  }
}
async function run(w) {
  while (next <= f1) {
    const f = next++;
    for (let attempt = 0; ; attempt++) {
      try {
        await w.pg.evaluate(`window.renderFrame(${f} / ${info.FPS})`, 30000);
        const shot = await w.pg.shot('jpeg', 95);
        // canvas 显存被回收过（film.js 记在 window.__lost）：缓存的背景已经空了，这一帧和以后的帧都会发黑——重启进程重画
        if (await w.pg.evaluate('window.__lost === true || (window.__canaryOk && !window.__canaryOk())')) throw new Error('canvas 显存被回收（contextlost / 金丝雀变色）');
        done.set(f, shot);
        break;
      } catch (e) {
        if (attempt >= 2) throw e;
        console.log(`进程 ${w.id} 第 ${f} 帧：${e.message}；重启进程`);
        await closeChrome(w.chrome);
        Object.assign(w, await startWorker(w.id));
      }
    }
    while (done.size > NW * 6) await writeReady().then(() => new Promise((r) => setTimeout(r, 5)));
    await writeReady();
  }
}
await Promise.all(workers.map(run));
await writeReady();
ff.stdin.end();
await new Promise((r) => ff.on('close', r));
console.log(`画面完成，用时 ${((Date.now() - t0) / 1000).toFixed(1)} 秒`);
if (ff.exitCode) console.log(fflog);
for (const w of workers) { w.pg.close(); await closeChrome(w.chrome); }
server.close();
if (ff.exitCode) process.exit(1);

// 混入配乐：画面直接复制，音频 AAC 256k
if (!process.env.FRAMES) {
  const wav = `${EPD}/工程文件/audio/score_master.wav`;
  const videoDuration = (f1 - f0 + 1) / info.FPS;
  const r = spawnSync(FFMPEG, ['-y', '-i', videoOnly, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-t', String(videoDuration), '-movflags', '+faststart', out], { encoding: 'utf8' });
  if (r.status) { console.log(r.stderr.slice(-3000)); process.exit(1); }
  console.log('成片:', out);
  // 编码后实测响度和真峰值
  const m = spawnSync(FFMPEG, ['-hide_banner', '-nostats', '-i', out, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const sum = m.stderr.split('Summary:').pop() || '';   // 只看最后的汇总，前面是逐 100 ms 的日志
  const I = /I:\s+(-?[\d.]+) LUFS/.exec(sum), P = /Peak:\s+(-?[\d.]+) dBFS/.exec(sum.split('True peak:').pop() || '');
  console.log(`编码后：${I ? I[1] : '?'} LUFS，真峰值 ${P ? P[1] : '?'} dBTP`);
}
