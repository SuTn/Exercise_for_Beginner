#!/usr/bin/env node
/**
 * 极简 CDP 驱动（零依赖，用 Node 内置 WebSocket）。
 * 用于在真实 Chrome 里加载页面、执行 JS、截图、模拟点击。
 *
 *   node cdp.js eval "document.title"
 *   node cdp.js shot out.png
 *   node cdp.js run script.js       # 执行脚本文件里的表达式
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

// Chrome 路径：优先 CHROME_PATH，然后按平台常见安装位置找。
// 这只是个开发期辅助脚本（在真 Chrome 里跑页面、截图），不参与构建，
// 找不到 Chrome 时给出提示即可。
function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
          // Edge 走同一套 CDP 协议，可以当备用
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Chromium.app/Contents/MacOS/Chromium',
          ]
        : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  for (const c of candidates) {
    try {
      if (c && fs.existsSync(c)) return c;
    } catch (_) {
      /* ignore */
    }
  }
  console.error('找不到 Chrome。用 CHROME_PATH 指定：');
  console.error('  Windows   set CHROME_PATH=C:\\path\\to\\chrome.exe');
  console.error('  macOS     export CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"');
  process.exit(1);
}

const CHROME = findChrome();
const PORT = Number(process.env.CDP_PORT) || 9333;

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function httpJSON(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let b = '';
      res.on('data', (d) => (b += d));
      res.on('end', () => {
        try { resolve(JSON.parse(b)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

async function launch() {
  const userDir = path.join(require('os').tmpdir(), 'dsh-cdp-profile');
  const child = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + userDir,
    '--window-size=390,844',
    'about:blank',
  ], { stdio: 'ignore', detached: false });

  for (let i = 0; i < 60; i++) {
    try {
      const list = await httpJSON('http://127.0.0.1:' + PORT + '/json/list');
      const page = list.find((t) => t.type === 'page');
      if (page) return { child, wsUrl: page.webSocketDebuggerUrl };
    } catch (_) { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('Chrome 没有起来');
}

class Session {
  constructor(ws, child) {
    this.ws = ws;
    this.child = child;
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }

  send(method, params) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error('timeout ' + method));
        }
      }, 30000);
    });
  }

  async evaluate(expr, awaitPromise) {
    const r = await this.send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: !!awaitPromise,
      userGesture: true,
    });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception
        ? JSON.stringify(r.exceptionDetails.exception.description || r.exceptionDetails.text)
        : r.exceptionDetails.text);
    }
    return r.result.value;
  }

  async goto(url, waitMs) {
    await this.send('Page.enable');
    await this.send('Page.navigate', { url });
    await sleep(waitMs == null ? 1200 : waitMs);
  }

  async screenshot(file, fullPage) {
    const params = { format: 'png' };
    if (fullPage) {
      const m = await this.send('Page.getLayoutMetrics');
      const cs = m.cssContentSize || m.contentSize;
      params.clip = { x: 0, y: 0, width: cs.width, height: cs.height, scale: 2 };
      params.captureBeyondViewport = true;
    }
    const r = await this.send('Page.captureScreenshot', params);
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    return fs.statSync(file).size;
  }

  /** 通过 CDP 真实触摸事件点击坐标（CSS px） */
  async tap(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await sleep(30);
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await sleep(400);
  }

  async typeText(text) {
    for (const ch of text) {
      await this.send('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, unmodifiedText: ch });
      await this.send('Input.dispatchKeyEvent', { type: 'keyUp' });
    }
    await sleep(400);
  }

  close() {
    try { this.ws.close(); } catch (_) {}
    try { this.child.kill(); } catch (_) {}
  }
}

async function open(opts) {
  const { child, wsUrl } = await launch();
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  const s = new Session(ws, child);
  await s.send('Page.enable');
  await s.send('Runtime.enable');
  await s.send('Emulation.setDeviceMetricsOverride', {
    width: (opts && opts.width) || 390,
    height: (opts && opts.height) || 844,
    deviceScaleFactor: 2,
    mobile: true,
  });
  if (opts && opts.url) await s.goto(opts.url, opts.wait);
  return s;
}

module.exports = { open, sleep };

// ── CLI ──────────────────────────────────────────────
if (require.main === module) {
  (async () => {
    const [, , cmd, a1, a2] = process.argv;
    const url = process.env.URL || 'http://127.0.0.1:8080/app.html';
    const s = await open({ url });
    try {
      if (cmd === 'eval') {
        const v = await s.evaluate(a1, true);
        console.log(typeof v === 'string' ? v : JSON.stringify(v, null, 2));
      } else if (cmd === 'shot') {
        const n = await s.screenshot(a1 || '_shot.png');
        console.log('saved ' + n + ' bytes');
      } else if (cmd === 'run') {
        const src = fs.readFileSync(a1, 'utf8');
        const v = await s.evaluate(src, true);
        console.log(typeof v === 'string' ? v : JSON.stringify(v, null, 2));
      } else {
        console.log('用法: node cdp.js [eval <expr> | shot <file> | run <script.js>]');
      }
    } finally {
      s.close();
    }
  })().catch((e) => { console.error('ERR', e.message); process.exit(1); });
}
