// Minimal headless-Chrome driver over CDP (Node 24 built-in WebSocket).
// Every call has a timeout and all pending calls are rejected when the socket dies,
// so a crashed worker can never leave the caller waiting forever.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CHROME as CHROME_PATH } from '../../工具/paths.mjs';

export const CHROME = CHROME_PATH;   // 自带的 Chrome（工具/环境/chrome），或环境变量 CHROME_PATH
export const PROFILE_PREFIX = 'pvz-chrome-';   // 结束进程时只认这个前缀的临时目录，不碰用户自己的 Chrome

// 渲染被中途打断（超时、崩溃、手动停）时 closeChrome 不会跑，临时配置留在 Temp 里，
// 11-26 C 盘被这类残留塞满。所以每个进程第一次启动 Chrome 前扫一遍：
// 同前缀、建了 10 分钟以上、lockfile 没被占着（Chrome 已经退出）的就删掉。
// 正在跑的 Chrome 独占它的 lockfile，删不掉就说明还在用，跳过。
let swept = false;
export function sweepStaleProfiles({ prefix = PROFILE_PREFIX, minAgeMs = 10 * 60 * 1000 } = {}) {
  const tmp = os.tmpdir();
  let names = [];
  try { names = fs.readdirSync(tmp); } catch { return; }
  for (const name of names) {
    if (!name.startsWith(prefix)) continue;
    const dir = path.join(tmp, name);
    try {
      const st = fs.statSync(dir);
      if (!st.isDirectory() || Date.now() - st.birthtimeMs < minAgeMs) continue;
      try { fs.unlinkSync(path.join(dir, 'lockfile')); } catch (e) { if (e.code !== 'ENOENT') continue; }
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
}

export async function launchChrome({ width = 1920, height = 1080, extraArgs = [] } = {}) {
  if (!swept) { swept = true; sweepStaleProfiles(); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), PROFILE_PREFIX));
  const args = [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`,
    `--window-size=${width},${height}`, '--hide-scrollbars', '--mute-audio',
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--force-color-profile=srgb',
    '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--use-angle=' + (process.env.ANGLE || 'd3d11'),
    ...extraArgs, 'about:blank',
  ];
  const proc = spawn(CHROME, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('chrome start timeout')), 30000);
    proc.stderr.on('data', (d) => {
      buf += d.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(t); resolve(m[1]); }
    });
    proc.on('exit', (c) => { clearTimeout(t); reject(new Error('chrome exited ' + c)); });
  });
  proc.stderr.resume();
  return { proc, wsUrl, dir };
}

export async function closeChrome(chrome) {
  if (!chrome) return;
  try { chrome.proc.kill(); } catch {}
  await new Promise((r) => { if (chrome.proc.exitCode !== null) r(); else { chrome.proc.once('exit', r); setTimeout(r, 5000); } });
  for (let i = 0; i < 10; i++) {
    try { fs.rmSync(chrome.dir, { recursive: true, force: true }); break; } catch { await new Promise((r) => setTimeout(r, 300)); }
  }
}

export class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject, timer } = this.pending.get(msg.id);
        this.pending.delete(msg.id); clearTimeout(timer);
        if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
      } else if (msg.method) for (const h of this.handlers) h(msg);
    });
    const die = (why) => { for (const { reject, timer } of this.pending.values()) { clearTimeout(timer); reject(new Error('cdp socket ' + why)); } this.pending.clear(); this.dead = true; };
    ws.addEventListener('close', () => die('closed'));
    ws.addEventListener('error', () => die('error'));
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
    return new CDP(ws);
  }
  send(method, params = {}, sessionId, timeout = 60000) {
    if (this.dead) return Promise.reject(new Error('cdp dead'));
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`cdp timeout ${method}`)); }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  on(h) { this.handlers.push(h); }
  close() { try { this.ws.close(); } catch {} }
}

// Open a page in a fresh target; returns {cdp, session, eval, shot, close}
export async function openPage(chrome, url, { width = 1920, height = 1080, onConsole } = {}) {
  const cdp = await CDP.connect(chrome.wsUrl);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p, t) => cdp.send(m, p, sessionId, t);
  await s('Page.enable'); await s('Runtime.enable');
  if (onConsole) cdp.on((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Runtime.consoleAPICalled') onConsole(msg.params.type, msg.params.args.map((a) => a.value ?? a.description).join(' '));
    if (msg.method === 'Runtime.exceptionThrown') onConsole('exception', msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text);
  });
  await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await s('Page.navigate', { url });
  const evaluate = async (expr, timeout = 60000) => {
    const r = await s('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, timeout);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const shot = async (format = 'png', quality = 92) => {
    const r = await s('Page.captureScreenshot', { format, quality: format === 'jpeg' ? quality : undefined, captureBeyondViewport: false, optimizeForSpeed: true });
    return Buffer.from(r.data, 'base64');
  };
  const waitFor = async (expr, timeout = 120000) => {
    const t0 = Date.now();
    for (;;) {
      try { if (await evaluate(expr, 10000)) return; } catch {}
      if (Date.now() - t0 > timeout) throw new Error('waitFor timeout: ' + expr);
      await new Promise((r) => setTimeout(r, 200));
    }
  };
  return { cdp, sessionId, evaluate, shot, waitFor, close: () => cdp.close() };
}
