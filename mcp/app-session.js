'use strict';
// Connects to the PDF Controller desktop app over its private socket. No browser needed.
const net = require('node:net'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { CdpSession } = require('./cdp');

function findApp() {
  const env = process.env.PDFC_APP_PATH; if (env && fs.existsSync(env)) return { exe: env, args: [] };
  if (process.versions.electron && process.env.ELECTRON_RUN_AS_NODE) return { exe: process.execPath, args: [] };
  const c = process.platform === 'darwin' ? ['/Applications', path.join(os.homedir(), 'Applications')].map(d => path.join(d, 'PDF Controller.app/Contents/MacOS/PDF Controller'))
    : process.platform === 'win32' ? [path.join(process.env.LOCALAPPDATA || '', 'Programs/PDF Controller/PDF Controller.exe'), 'C:\\Program Files\\PDF Controller\\PDF Controller.exe'] : ['/opt/PDF Controller/pdf-controller-desktop'];
  const dev = path.join(__dirname, '..', 'desktop');
  try { return { exe: require(path.join(dev, 'node_modules', 'electron')), args: [dev] }; } catch (_) {}
  for (const p of c) if (fs.existsSync(p)) return { exe: p, args: [] };
  return null;
}
const userData = () => process.platform === 'darwin' ? path.join(os.homedir(), 'Library/Application Support/PDF Controller') : process.platform === 'win32' ? path.join(process.env.APPDATA || '', 'PDF Controller') : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'PDF Controller');
const liveSocket = () => process.env.PDFC_LIVE_SOCKET || (process.platform === 'win32' ? '\\\\.\\pipe\\pdf-controller-' + require('node:crypto').createHash('sha256').update(userData()).digest('hex').slice(0, 16) : path.join(userData(), 'mcp.sock'));
const connect = p => new Promise((res, rej) => { const s = net.connect(p); s.once('connect', () => { s.removeAllListeners('error'); res(s); }); s.once('error', rej); });

class AppSession extends CdpSession {
  constructor(sock, proc, dir, live) {
    super('', proc, dir); this.sock = sock; this.live = live; this.desktop = true; this.ws = { send: s => sock.write(s + '\n'), close: () => sock.destroy() };
    let buf = ''; sock.setEncoding('utf8');
    sock.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); this._onMessage(l); } });
    sock.on('error', () => {}); sock.on('close', () => { this.closed = true; for (const [, p] of this.pending) p.reject(new Error('PDF Controller was closed.')); this.pending.clear(); });
  }
}
async function openApp({ live = false, hookSource = '' } = {}) {
  let sock = null, proc = null, dir = null; const app = findApp();
  if (live) {
    const p = liveSocket(); sock = await connect(p).catch(() => null);
    if (!sock) {
      if (!app) throw new Error('PDF Controller is not installed. Install the app, or use headless mode.');
      const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; spawn(app.exe, [...app.args, '--mcp-live'], { detached: true, stdio: 'ignore', env }).unref();
      const end = Date.now() + 60000; while (!sock && Date.now() < end) { await new Promise(r => setTimeout(r, 250)); sock = await connect(p).catch(() => null); }
      if (!sock) throw new Error('PDF Controller did not allow the connection. Click Allow in the app, or turn on AI > Allow AI Control (MCP).');
    }
  } else {
    if (!app) return null;
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfc-')); const p = process.platform === 'win32' ? '\\\\.\\pipe\\' + path.basename(dir) : path.join(dir, 's');
    const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
    proc = spawn(app.exe, [...app.args, '--mcp-headless', '--mcp-parent=' + process.pid, '--mcp-socket=' + p, '--user-data-dir=' + dir], { stdio: ['ignore', 'pipe', 'ignore'], env });
    await new Promise((res, rej) => { const t = setTimeout(() => { proc.kill(); rej(new Error('PDF Controller did not start within 30 seconds.')); }, 30000); let b = ''; proc.stdout.on('data', d => { b += d; if (b.includes('PDFC_READY')) { clearTimeout(t); res(); } }); proc.once('exit', c => { clearTimeout(t); rej(new Error('PDF Controller exited early (code ' + c + ').')); }); });
    sock = await connect(p);
  }
  const s = new AppSession(sock, proc, dir, live);
  const r = await s.send('Host.ready', {}, 30000); if (!r.ok) { await s.close(); throw new Error('The app window did not finish loading.'); }
  for (const d of ['Page', 'Runtime', 'DOM']) await s.send(d + '.enable');
  if (hookSource) { await s.send('Page.addScriptToEvaluateOnNewDocument', { source: hookSource }); if (!await s.eval('!!window.__pdfcMcp')) await s.eval(hookSource + ';1'); }
  return s;
}
module.exports = { openApp, findApp };
