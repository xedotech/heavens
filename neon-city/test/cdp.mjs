// Minimal CDP driver for testing the game in headless Chromium (no deps).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidates = process.platform === 'win32'
    ? [
        process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        process.env.PROGRAMFILES && join(process.env.PROGRAMFILES, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        process.env['PROGRAMFILES(X86)'] && join(process.env['PROGRAMFILES(X86)'], 'Google', 'Chrome', 'Application', 'chrome.exe'),
        process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Chromium', 'Application', 'chrome.exe'),
        process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      ]
    : process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Chromium.app/Contents/MacOS/Chromium',
        ]
      : [
          '/usr/bin/google-chrome',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser',
          '/snap/bin/chromium',
        ];
  return candidates.find((p) => p && existsSync(p)) || 'google-chrome';
}

const SHOTS_DIR = join(tmpdir(), 'neon-city-shots');
export function shotPath(name) {
  mkdirSync(SHOTS_DIR, { recursive: true });
  return join(SHOTS_DIR, name);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function vk(code) {
  if (code.startsWith('Key')) return code.charCodeAt(3);
  if (code.startsWith('Digit')) return code.charCodeAt(5);
  const m = { Space: 32, Escape: 27, Enter: 13, Tab: 9, ShiftLeft: 160, ControlLeft: 162,
    ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39 };
  return m[code] ?? 0;
}

export class Game {
  constructor(cdp) { this.c = cdp; }
  async eval(expr) { return this.c.eval(expr); }
  async waitFor(expr, timeoutMs = 15000, everyMs = 200) {
    const t0 = Date.now();
    for (;;) {
      let v = false;
      try { v = await this.c.eval(`!!(${expr})`); } catch {}
      if (v) return true;
      if (Date.now() - t0 > timeoutMs) throw new Error('waitFor timeout: ' + expr);
      await sleep(everyMs);
    }
  }
  async shot(file) { await this.c.screenshot(file); }
  async press(code, ms = 120) {
    await this.c.key(code, 'keyDown');
    await sleep(ms);
    await this.c.key(code, 'keyUp');
  }
  async hold(code, ms) { return this.press(code, ms); }
  // game-state snapshot helper (bare identifiers — top-level consts aren't window props)
  async state() {
    return this.eval(`JSON.stringify((() => ({ state: G.state, err: (document.getElementById('errtrap')?.textContent || '').trim(),
      cash: E.player.cash|0, hp: E.player.hp|0, armor: E.player.armor|0, w: E.player.weapon,
      ammo: (() => { const w = E.player.weapons[E.player.weapon]; return w && w.mag !== undefined ? (w.mag + '/' + w.reserve) : 'melee'; })(),
      inCar: !!E.player.inCar, px: +E.player.pos[0].toFixed(1), pz: +E.player.pos[2].toFixed(1),
      peds: E.peds.length|0, cars: E.cars.length|0, heat: +((E.wanted && E.wanted.heat) || 0).toFixed(2),
      mission: Story.idx|0, toasts: document.getElementById('toasts')?.innerText?.slice(0,120) }))())`);
  }
  async errors() { return this.eval(`(document.getElementById('errtrap')?.textContent || '')`); }
}

export async function launchGame({ width = 1280, height = 720, port = 20000 + (Math.random() * 20000 | 0), soft = false, url = 'http://localhost:8077/index.html' } = {}) {
  const args = [
    '--headless=new', `--remote-debugging-port=${port}`,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'hg-test-'))}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
    `--window-size=${width},${height}`, 'about:blank',
  ];
  if (soft) args.splice(1, 0, '--use-angle=swiftshader', '--enable-unsafe-swiftshader');
  const proc = spawn(findChrome(), args, { stdio: 'ignore' });
  // wait for devtools endpoint
  let ok = false;
  for (let i = 0; i < 60 && !ok; i++) {
    try { await fetch(`http://127.0.0.1:${port}/json/version`); ok = true; } catch { await sleep(250); }
  }
  if (!ok) { try { proc.kill(); } catch {} throw new Error('devtools endpoint never came up'); }
  let page = null;
  for (let i = 0; i < 40 && !page; i++) {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    page = list.find((t) => t.type === 'page') || null;
    if (!page) await sleep(250);
  }
  if (!page) { try { proc.kill(); } catch {} throw new Error('no page target'); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const cdp = new CDPConn(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url });
  await sleep(1500);
  const g = new Game(cdp);
  g.proc = proc;
  g.webgl = await g.eval(`(() => { const c = document.createElement('canvas'); return !!(c.getContext('webgl2')); })()`).catch(() => false);
  // wait out the full boot sequence before any game interaction
  await g.waitFor(`G && G.state === 'title'`, 30000).catch(() => {});
  return g;
}

export class CDPConn {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.console = [];
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
      if (m.id && this.pending.has(m.id)) {
        const { resolve, reject } = this.pending.get(m.id); this.pending.delete(m.id);
        if (m.error) reject(new Error(m.error.message)); else resolve(m.result);
      } else if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails;
        this.console.push('EXC: ' + (d?.exception?.description || d?.text || '?'));
      } else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) {
        this.console.push(m.params.type.toUpperCase() + ': ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('page eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
  async screenshot(file) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(r.data, 'base64'));
  }
  async key(code, type) {
    const base = { code, key: code.replace('Key', '').replace('Digit', ''), windowsVirtualKeyCode: vk(code) };
    if (type === 'keyDown' && base.key.length === 1) base.text = base.key;
    await this.send('Input.dispatchKeyEvent', { type, ...base });
  }
  async click(x, y) {
    for (const type of ['mousePressed', 'mouseReleased']) {
      await this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mousePressed' ? 1 : 0 });
      await sleep(40);
    }
  }
  close() { try { this.ws.close(); } catch {} }
}

export async function shutdown(g) {
  try { await g.eval('window.close()'); } catch {}
  try { g.proc.kill(); } catch {}
  await sleep(300);
}
