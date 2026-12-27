'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function removeDirSafe(dir) {
  if (!dir) return;
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 }); } catch (_) {}
}

function killProcTree(proc) {
  return new Promise(resolve => {
    if (!proc || proc.exitCode !== null) return resolve();
    let settled = false;
    const done = () => { if (!settled) { settled = true; clearTimeout(t); resolve(); } };
    proc.once('exit', done);
    const t = setTimeout(() => {
      if (process.platform === 'win32' && proc.pid) {
        try {
          const killer = spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
          killer.once('exit', done);
          killer.once('error', () => { try { proc.kill('SIGKILL'); } catch (_) {} done(); });
          return;
        } catch (_) {}
      }
      try { proc.kill('SIGKILL'); } catch (_) {}
      done();
    }, 2000);
    try { proc.kill(); } catch (_) { done(); }
  });
}

function findBrowserExecutable() {
  const env = process.env.CHROME_PATH || process.env.BROWSER_PATH;
  if (env && fs.existsSync(env)) return env;
  const candidates = process.platform === 'win32'
    ? [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
      ]
    : process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          '/Applications/Chromium.app/Contents/MacOS/Chromium'
        ]
      : [
          '/usr/bin/google-chrome',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser',
          '/usr/bin/microsoft-edge'
        ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return null;
}

class CdpSession {
  constructor(wsUrl, proc, userDataDir) {
    this.wsUrl = wsUrl;
    this.proc = proc || null;
    this.userDataDir = userDataDir || null;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.closed = false;
    this.events = [];
  }

  async connect() {
    if (typeof WebSocket !== 'function') {
      throw new Error(`Node ${process.version} lacks global WebSocket; Node 22+ is required.`);
    }
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      const timer = setTimeout(() => {
        try { ws.close(); } catch (_) {}
        reject(new Error('Timed out connecting to Chrome DevTools WebSocket.'));
      }, 15000);
      ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      ws.addEventListener('error', e => {
        clearTimeout(timer);
        reject(new Error('WebSocket error connecting to CDP: ' + (e.message || 'failed')));
      }, { once: true });
      ws.addEventListener('message', ev => this._onMessage(ev.data));
      ws.addEventListener('close', () => {
        this.closed = true;
        for (const [, p] of this.pending) p.reject(new Error('CDP connection closed.'));
        this.pending.clear();
      });
    });
  }

  _onMessage(raw) {
    let msg;
    try { msg = JSON.parse(typeof raw === 'string' ? raw : Buffer.from(raw).toString('utf8')); }
    catch (_) { return; }
    if (msg.id && this.pending.has(msg.id)) {
      const p = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      if (msg.error) p.reject(new Error(`CDP ${p.method} failed: ${msg.error.message || JSON.stringify(msg.error)}`));
      else p.resolve(msg.result || {});
    }
  }

  send(method, params = {}, timeoutMs = 30000) {
    if (this.closed || !this.ws) return Promise.reject(new Error('Browser session is closed.'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP ${method} timed out after ${timeoutMs}ms`));
        }
      }, timeoutMs);
      this.pending.set(id, {
        method,
        resolve: r => { clearTimeout(timer); resolve(r); },
        reject: e => { clearTimeout(timer); reject(e); }
      });
      try { this.ws.send(JSON.stringify({ id, method, params })); }
      catch (err) { clearTimeout(timer); this.pending.delete(id); reject(err); }
    });
  }

  async eval(expression, timeoutMs = 30000) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true
    }, timeoutMs);
    if (res.exceptionDetails) {
      const ex = res.exceptionDetails;
      const msg = (ex.exception && (ex.exception.description || ex.exception.value)) || ex.text || 'Script error';
      throw new Error(String(msg));
    }
    return res.result ? res.result.value : undefined;
  }

  async setFileInputFiles(selector, files) {
    await this.send('DOM.enable');
    const { root } = await this.send('DOM.getDocument', { depth: 0 });
    const { nodeId } = await this.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    if (!nodeId) throw new Error(`File input not found for selector: ${selector}`);
    await this.send('DOM.setFileInputFiles', { nodeId, files });
    return { nodeId, files };
  }

  async screenshot(clip) {
    const params = { format: 'png' };
    if (clip) params.clip = clip;
    const { data } = await this.send('Page.captureScreenshot', params, 30000);
    return data;
  }

  async close() {
    this.closed = true;
    try { if (this.ws) this.ws.close(); } catch (_) {}
    this.ws = null;
    if (this.proc) {
      const p = this.proc;
      this.proc = null;
      await killProcTree(p);
    }
    if (this.userDataDir) {
      const dir = this.userDataDir;
      this.userDataDir = null;
      removeDirSafe(dir);
    }
  }
}

async function resolveTargetWs(cdpUrl) {
  if (/^wss?:\/\//i.test(cdpUrl)) return cdpUrl;
  const base = cdpUrl.replace(/\/+$/, '');
  const listRes = await fetch(`${base}/json/list`);
  if (!listRes.ok) throw new Error(`Failed to fetch ${base}/json/list: HTTP ${listRes.status}`);
  const targets = await listRes.json();
  const page = targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl) || targets.find(t => t.webSocketDebuggerUrl);
  if (!page) throw new Error('No inspectable page target found at ' + cdpUrl);
  return page.webSocketDebuggerUrl;
}

async function launchBrowser({ appUrl, headless = true, hookSource = '', downloadsDir = '', cdpUrl = '' }) {
  if (cdpUrl) {
    const wsUrl = await resolveTargetWs(cdpUrl);
    const session = new CdpSession(wsUrl, null, null);
    await session.connect();
    await session.send('Page.enable');
    await session.send('Runtime.enable');
    await session.send('DOM.enable');
    if (hookSource) {
      await session.send('Page.addScriptToEvaluateOnNewDocument', { source: hookSource });
      await session.eval(hookSource);
    }
    if (appUrl) {
      await session.send('Page.navigate', { url: appUrl });
      const deadline = Date.now() + 25000;
      while (Date.now() < deadline) {
        const ready = await session.eval(`document.readyState === 'complete' && !!window.__pdfcMcp && document.querySelectorAll('#tabs [data-panel]').length > 0`).catch(() => false);
        if (ready) break;
        await new Promise(r => setTimeout(r, 120));
      }
      await new Promise(r => setTimeout(r, 250));
    }
    return session;
  }

  const exe = findBrowserExecutable();
  if (!exe) {
    throw new Error('Could not find Chrome or Edge. Set CHROME_PATH environment variable to your browser executable.');
  }

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfc-mcp-'));
  const args = [
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-extensions',
    '--disable-sync',
    '--metrics-recording-only',
    '--window-size=1440,900',
    'about:blank'
  ];
  if (headless) {
    args.unshift('--headless=new', '--disable-gpu');
  }

  const proc = spawn(exe, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const browserWsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => {
      reject(new Error(`Browser (${path.basename(exe)}) did not expose DevTools endpoint within 20s. Output: ${buf.slice(-500)}`));
    }, 20000);
    proc.stderr.on('data', chunk => {
      buf += chunk.toString('utf8');
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.once('exit', code => {
      clearTimeout(timer);
      reject(new Error(`Browser exited early (code ${code}). Output: ${buf.slice(-500)}`));
    });
    proc.once('error', err => {
      clearTimeout(timer);
      reject(err);
    });
  });

  // Fetch the page target WebSocket from the browser debugging HTTP endpoint
  const parsed = new URL(browserWsUrl);
  const httpBase = `http://127.0.0.1:${parsed.port}`;
  let pageWsUrl = null;
  for (let i = 0; i < 25; i++) {
    try {
      const r = await fetch(`${httpBase}/json/list`);
      if (r.ok) {
        const list = await r.json();
        const pg = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
        if (pg) { pageWsUrl = pg.webSocketDebuggerUrl; break; }
      }
    } catch (_) {}
    await new Promise(r => setTimeout(r, 100));
  }
  if (!pageWsUrl) {
    await killProcTree(proc);
    removeDirSafe(userDataDir);
    throw new Error('Browser started but no page target became available.');
  }

  const session = new CdpSession(pageWsUrl, proc, userDataDir);
  try {
    await session.connect();
    await session.send('Page.enable');
    await session.send('Runtime.enable');
    await session.send('DOM.enable');
    if (downloadsDir) {
      fs.mkdirSync(downloadsDir, { recursive: true });
      try {
        await session.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadsDir, eventsEnabled: false });
      } catch (_) {}
    }
    if (hookSource) {
      await session.send('Page.addScriptToEvaluateOnNewDocument', { source: hookSource });
    }
    if (appUrl) {
      await session.send('Page.navigate', { url: appUrl });
      // Wait for DOM ready and app core initialization
      const deadline = Date.now() + 25000;
      while (Date.now() < deadline) {
        const ready = await session.eval(`document.readyState === 'complete' && !!window.__pdfcMcp && document.querySelectorAll('#tabs [data-panel]').length > 0`).catch(() => false);
        if (ready) break;
        await new Promise(r => setTimeout(r, 120));
      }
      // Give boot splash / deferred scripts a moment to settle
      await new Promise(r => setTimeout(r, 250));
    }
    return session;
  } catch (err) {
    await session.close();
    throw err;
  }
}

module.exports = { CdpSession, launchBrowser, findBrowserExecutable };
