'use strict';
const { app, BrowserWindow, Menu, shell, dialog, ipcMain, protocol, session, clipboard, nativeTheme } = require('electron');
const path = require('node:path'), fs = require('node:fs'), fsp = fs.promises, net = require('node:net'), crypto = require('node:crypto');

const REPO_URL = 'https://github.com/A2004-a/pdf-controller';
const WEB = app.isPackaged ? path.join(__dirname, 'www') : path.join(__dirname, '..');
const ORIGIN = 'app://pdf-controller';
const isMac = process.platform === 'darwin';
const arg = n => { const a = process.argv.find(x => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : null; };
const HEADLESS = process.argv.includes('--mcp-headless');

app.setName('PDF Controller');
/* The hidden copy works for one assistant. If that program closes, even halfway through start-up, leave quietly:
   no error window, and no copy left running. */
for (const s of [process.stdout, process.stderr]) s.on('error', () => { if (HEADLESS) app.exit(0); });
if (HEADLESS) {
  const note = e => { try { fs.writeSync(2, 'PDF Controller (hidden): ' + (e && e.stack || e) + '\n'); } catch (_) {} };
  process.on('uncaughtException', e => { note(e); app.exit(1); }); process.on('unhandledRejection', note);
  const parent = Number(arg('mcp-parent'));
  if (parent > 0) setInterval(() => { try { process.kill(parent, 0); } catch (e) { if (e.code === 'ESRCH') app.exit(0); } }, 2000);
}
if (arg('user-data-dir')) app.setPath('userData', arg('user-data-dir'));
if (HEADLESS && isMac) app.dock.hide();
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
if (!HEADLESS && !app.requestSingleInstanceLock()) app.exit(0);

/* ---------- settings ---------- */
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
let settings = { recent: [], mcp: false, bounds: null };
function loadSettings() { try { settings = { ...settings, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch (_) {} }
function saveSettings() { try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(settings)); } catch (_) {} }

/* ---------- files: the page can only touch paths the user (or an approved MCP client) picked ---------- */
const allowed = new Set();
const approve = p => { const r = path.resolve(p); allowed.add(r); return r; };
function remember(p) {
  if (HEADLESS) return;
  settings.recent = [{ path: p, name: path.basename(p) }, ...settings.recent.filter(r => r.path !== p)].slice(0, 12);
  saveSettings(); app.addRecentDocument(p);
}
async function writeAtomic(p, bytes) {
  const tmp = path.join(path.dirname(p), '.' + path.basename(p) + '.' + crypto.randomBytes(4).toString('hex') + '.tmp');
  try {
    const mode = await fsp.stat(p).then(s => s.mode, () => undefined);
    const f = await fsp.open(tmp, 'w', mode); try { await f.writeFile(bytes); await f.sync(); } finally { await f.close(); }
    await fsp.rename(tmp, p);
  } catch (e) { await fsp.rm(tmp, { force: true }).catch(() => {}); throw new Error('Could not save "' + path.basename(p) + '": ' + (e.code === 'EACCES' || e.code === 'EPERM' ? 'you do not have permission to write there.' : e.code === 'ENOSPC' ? 'the disk is full.' : e.message)); }
}

/* ---------- window ---------- */
let win = null, pageReady = false, pending = [], state = { dirty: [] }, quitting = false, closing = false;
const send = (ch, v) => { if (win && !win.isDestroyed()) win.webContents.send(ch, v); };
function openFiles(list) {
  const l = list.filter(p => /\.pdf$/i.test(p) && fs.existsSync(p)).map(approve); if (!l.length) return;
  if (!win) createWindow();
  if (pageReady) { send('open', l); if (win.isMinimized()) win.restore(); win.show(); } else pending.push(...l);
}
function createWindow() {
  pageReady = false;
  const b = settings.bounds || { width: 1360, height: 880 };
  win = new BrowserWindow({
    ...b, minWidth: 560, minHeight: 480, show: false, title: 'PDF Controller',
    icon: path.join(WEB, 'icon.png'), backgroundColor: nativeTheme.shouldUseDarkColors ? '#12161f' : '#f4f7f6',
    ...(isMac ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 16, y: 16 } } : {}),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, offscreen: HEADLESS, spellcheck: true, preload: path.join(__dirname, 'preload.js') }
  });
  const wc = win.webContents;
  if (!HEADLESS) win.once('ready-to-show', () => win.show());
  wc.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: url.startsWith('blob:' + ORIGIN) ? 'allow' : 'deny' }; });
  wc.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN + '/')) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  wc.on('will-attach-webview', e => e.preventDefault());
  wc.on('did-start-navigation', d => { if (d.isMainFrame && !d.isSameDocument) pageReady = false; });
  if (!HEADLESS) wc.on('render-process-gone', (_, d) => { if (d.reason !== 'clean-exit') dialog.showMessageBox(win, { type: 'error', message: 'The window stopped working.', detail: 'It will be reloaded. Changes that were not saved are lost.' }).then(() => wc.reload()); });
  win.on('close', async e => {
    if (HEADLESS) return;
    settings.bounds = win.getNormalBounds(); saveSettings();
    if (!state.dirty.length || closing) return;
    e.preventDefault();
    const n = state.dirty.length, { response } = await dialog.showMessageBox(win, { type: 'warning', message: n === 1 ? `Save changes to "${state.dirty[0]}"?` : `Save changes to ${n} documents?`, detail: 'Your changes will be lost if you don’t save them.', buttons: ['Save', 'Cancel', 'Don’t Save'], defaultId: 0, cancelId: 1 });
    if (response === 1) { quitting = false; return; }
    if (response === 0) { send('save-all'); if (!await new Promise(r => ipcMain.once('close-answer', (_, ok) => r(ok)))) { quitting = false; return; } }
    closing = true; win.close(); if (quitting) app.quit();
  });
  win.on('closed', () => { win = null; closing = false; state = { dirty: [] }; });
  win.loadURL(ORIGIN + '/index.html');
}

/* ---------- page <-> app ---------- */
const H = {
  async read(p) { p = path.resolve(String(p)); if (!allowed.has(p) && !settings.recent.some(r => r.path === p)) throw new Error('This file was not opened by you.'); let bytes; try { bytes = await fsp.readFile(p); } catch (e) { settings.recent = settings.recent.filter(r => r.path !== p); saveSettings(); throw new Error('"' + path.basename(p) + '" could not be opened. It may have been moved or deleted.'); } allowed.add(p); remember(p); return { bytes, name: path.basename(p), path: p }; },
  async write(p, bytes) { p = path.resolve(String(p)); if (!allowed.has(p)) throw new Error('This location was not chosen by you.'); await writeAtomic(p, bytes); remember(p); return true; },
  async openDialog() { const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'PDF documents', extensions: ['pdf'] }] }); return r.canceled ? [] : r.filePaths.map(approve); },
  async saveAs(name, bytes) { const r = await dialog.showSaveDialog(win, { defaultPath: state.path ? path.join(path.dirname(state.path), path.basename(String(name))) : path.join(app.getPath('documents'), path.basename(String(name))), filters: [{ name: 'PDF document', extensions: ['pdf'] }] }); if (r.canceled) return null; const p = approve(r.filePath); await writeAtomic(p, bytes); remember(p); return { path: p, name: path.basename(p) }; },
  recent() { return settings.recent.filter(r => fs.existsSync(r.path)); }
};
const trusted = e => win && e.sender === win.webContents && e.senderFrame && e.senderFrame.url.startsWith(ORIGIN + '/');
for (const k of Object.keys(H)) ipcMain.handle('fs:' + k, (e, ...a) => { if (!trusted(e)) throw new Error('Blocked.'); return H[k](...a); });
ipcMain.on('dropped', (e, p) => { if (trusted(e) && /\.pdf$/i.test(p)) approve(p); });
ipcMain.on('state', (e, s) => {
  if (!trusted(e)) return; const was = state.visible; state = { dirty: [], ...s }; if (HEADLESS || !win) return;
  win.setTitle(s.visible && s.name ? s.name : 'PDF Controller'); if (isMac) { win.setRepresentedFilename(s.visible && s.path || ''); win.setDocumentEdited(!!s.cur); }
  if (was !== s.visible) buildMenu();
});
ipcMain.on('ready', e => { if (!trusted(e)) return; pageReady = true; if (pending.length) { send('open', pending); pending = []; } });

/* ---------- MCP: a private local socket that proxies the DevTools protocol of this one window ---------- */
const sockPath = () => arg('mcp-socket') || (process.platform === 'win32' ? '\\\\.\\pipe\\pdf-controller-' + crypto.createHash('sha256').update(app.getPath('userData')).digest('hex').slice(0, 16) : path.join(app.getPath('userData'), 'mcp.sock'));
let mcp = null; const clients = new Set();
function startMcp() {
  if (mcp) return; const p = sockPath(); if (process.platform !== 'win32') { try { fs.unlinkSync(p); } catch (_) {} }
  mcp = net.createServer(s => {
    clients.add(s); buildMenu(); let buf = ''; s.setEncoding('utf8');
    const reply = o => { if (!s.destroyed) s.write(JSON.stringify(o) + '\n'); };
    s.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(l); } catch (_) { continue; } handle(m).then(r => reply({ id: m.id, result: r || {} }), e => reply({ id: m.id, error: { message: e.message } })); } });
    s.on('error', () => {}); s.on('close', () => { clients.delete(s); buildMenu(); if (!clients.size && win && !win.isDestroyed() && win.webContents.debugger.isAttached()) win.webContents.debugger.detach(); if (HEADLESS && !clients.size) app.exit(0); });
  });
  mcp.on('error', e => { console.error('MCP socket:', e.message); mcp = null; });
  const mask = process.umask(0o077); mcp.listen(p, () => { process.umask(mask); if (process.platform !== 'win32') fs.chmodSync(p, 0o600); if (HEADLESS) { process.stdout.write('PDFC_READY\n'); setTimeout(() => { if (!clients.size) app.exit(0); }, 60000); } });
}
function stopMcp() { if (!mcp) return; clients.forEach(c => c.destroy()); mcp.close(); mcp = null; }
async function handle({ method, params = {} }) {
  if (method === 'Host.info') return { version: app.getVersion(), headless: HEADLESS, pid: process.pid };
  if (method === 'Host.approve') { approve(params.path); return { ok: true }; }
  if (method === 'Host.show') { if (!HEADLESS && win) { win.show(); win.focus(); } return { ok: true }; }
  if (!win) createWindow();
  const t = Date.now(); while (!pageReady && Date.now() - t < 50000) await new Promise(r => setTimeout(r, 25));
  if (method === 'Host.ready') return { ok: pageReady };
  if (method === 'Page.captureScreenshot') { const im = await win.webContents.capturePage(params.clip ? { x: Math.round(params.clip.x), y: Math.round(params.clip.y), width: Math.round(params.clip.width), height: Math.round(params.clip.height) } : undefined); return { data: im.toPNG().toString('base64') }; }
  if (/^(Browser|Target|Storage|Network|Fetch|Security)\./.test(method)) throw new Error(method + ' is not available.');
  const dbg = win.webContents.debugger; if (!dbg.isAttached()) dbg.attach('1.3');
  return dbg.sendCommand(method, params);
}
async function askMcp() {
  if (settings.mcp) { startMcp(); return; }
  if (win) win.show();
  const { response, checkboxChecked } = await dialog.showMessageBox(win || undefined, { type: 'question', message: 'Allow an AI assistant to control PDF Controller?', detail: 'A program on this Mac is asking to connect. It will be able to open, read, edit and save PDF files through this app while you watch. You can turn this off in the AI menu.', buttons: ['Allow', 'Don’t Allow'], defaultId: 1, cancelId: 1, checkboxLabel: 'Always allow' });
  if (response === 0) { if (checkboxChecked) { settings.mcp = true; saveSettings(); } startMcp(); buildMenu(); }
}
function mcpConfig() {
  const server = path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, '..'), 'mcp', 'server.js');
  return { mcpServers: { 'pdf-controller': { command: process.execPath, args: [server], env: { ELECTRON_RUN_AS_NODE: '1' } } } };
}
const CLIENTS = {
  'Claude Code': (c, s) => `claude mcp add pdf-controller --scope user --env ELECTRON_RUN_AS_NODE=1 -- "${c}" "${s}"`,
  'Codex': (c, s) => `codex mcp add pdf-controller --env ELECTRON_RUN_AS_NODE=1 -- "${c}" "${s}"`,
  'OpenCode': (c, s) => `opencode mcp add pdf-controller --global --env ELECTRON_RUN_AS_NODE=1 -- "${c}" "${s}"`
};
async function setupHelp() {
  const c = mcpConfig().mcpServers['pdf-controller'], names = Object.keys(CLIENTS);
  const { response } = await dialog.showMessageBox(win || undefined, { type: 'info', message: 'Connect an AI assistant to PDF Controller', detail: 'Claude Code, Codex and OpenCode: copy the command, run it in Terminal, then restart the assistant.\n\nClaude Desktop and other apps: copy the JSON into the app’s MCP settings.\n\nNo browser or Node.js is needed.', buttons: [...names.map(n => 'Copy ' + n + ' Command'), 'Copy JSON', 'Close'], defaultId: 0, cancelId: names.length + 1 });
  if (names[response]) clipboard.writeText(CLIENTS[names[response]](c.command, c.args[0])); if (response === names.length) clipboard.writeText(JSON.stringify(mcpConfig(), null, 2));
}

/* ---------- menu ---------- */
function buildMenu() {
  if (HEADLESS) return;
  const on = !!state.visible, c = (label, cmd, accelerator, enabled = on) => ({ label, accelerator, enabled, registerAccelerator: false, click: () => send('cmd', cmd) });
  const t = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [{ ...c('Open…', 'open', 'CmdOrCtrl+O', true), registerAccelerator: true, click: () => { if (!win) createWindow(); H.openDialog().then(openFiles); } }, ...(isMac ? [{ role: 'recentDocuments', submenu: [{ role: 'clearRecentDocuments' }] }] : []), { type: 'separator' }, c('Save', 'save', 'CmdOrCtrl+S'), c('Save As…', 'saveAs', 'CmdOrCtrl+Shift+S'), c('Export Flattened Copy…', 'exportFlat'), { type: 'separator' }, c('Insert Pages from File…', 'insertFile'), { type: 'separator' }, c('Print…', 'print', 'CmdOrCtrl+P'), { type: 'separator' }, on ? { label: 'Close Document', accelerator: 'CmdOrCtrl+W', click: () => send('cmd', 'close') } : { role: 'close' }, ...(isMac ? [] : [{ role: 'quit' }])] },
    { label: 'Edit', submenu: [...(on ? [c('Undo', 'undo', 'CmdOrCtrl+Z'), c('Redo', 'redo', isMac ? 'Cmd+Shift+Z' : 'Ctrl+Y')] : [{ role: 'undo' }, { role: 'redo' }]), { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }, { type: 'separator' }, c('Find and Replace…', 'find', 'CmdOrCtrl+F'), c('Commands…', 'palette', 'CmdOrCtrl+K')] },
    { label: 'View', submenu: [c('Zoom In', 'zoomIn', 'CmdOrCtrl+Plus'), c('Zoom Out', 'zoomOut', 'CmdOrCtrl+-'), c('Actual Size', 'actual'), c('Fit Width', 'fitWidth', 'CmdOrCtrl+0'), c('Fit Page', 'fitPage', 'CmdOrCtrl+9'), { type: 'separator' }, c('Sidebar', 'sidebar'), c('Inspector', 'inspector'), c('Light / Dark Appearance', 'theme', undefined, true), { type: 'separator' }, c('All Tools', 'tools'), { type: 'separator' }, { role: 'togglefullscreen' }, ...(app.isPackaged ? [] : [{ role: 'reload' }, { role: 'toggleDevTools' }])] },
    { label: 'Page', submenu: [c('Rotate Right', 'rotate'), c('Duplicate', 'duplicatePages'), c('Insert Blank Page', 'insertBlank'), c('Extract to New Document', 'extractPages'), { type: 'separator' }, c('Delete', 'deletePages')] },
    { label: 'AI', submenu: [{ label: clients.size ? 'An assistant is connected' : mcp ? 'Waiting for an assistant' : 'AI control is off', enabled: false }, { type: 'separator' }, { label: 'Allow AI Control (MCP)', type: 'checkbox', checked: !!mcp, click: i => { settings.mcp = i.checked; saveSettings(); if (i.checked) startMcp(); else stopMcp(); buildMenu(); } }, { label: 'Connect an AI Assistant…', click: setupHelp }] },
    { role: 'windowMenu' },
    { label: 'Help', submenu: [{ label: 'Keyboard Shortcuts', enabled: on, click: () => send('cmd', 'shortcuts') }, { label: 'PDF Controller on GitHub', click: () => shell.openExternal(REPO_URL) }, { label: 'Report an Issue', click: () => shell.openExternal(REPO_URL + '/issues') }] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(t));
}

/* ---------- start ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.json': 'application/json', '.pfb': 'application/octet-stream', '.ttf': 'font/ttf' };
const CSP = "default-src 'self'; script-src 'self' blob: 'wasm-unsafe-eval' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https:; font-src 'self' data: blob:; media-src 'self' blob: data:; worker-src 'self' blob:; frame-src 'self' blob: data:; connect-src 'self' blob: data: https: http://localhost:* http://127.0.0.1:*; object-src 'none'; base-uri 'self'; form-action 'none'";
app.on('open-file', (e, p) => { e.preventDefault(); if (app.isReady()) openFiles([p]); else pending.push(approve(p)); });
app.on('second-instance', (_, argv, cwd) => { if (argv.includes('--mcp-live')) askMcp(); else if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } else createWindow(); openFiles(argv.slice(1).filter(a => /\.pdf$/i.test(a)).map(a => path.resolve(cwd, a))); });
app.on('before-quit', () => { quitting = true; });
app.on('will-quit', stopMcp);
app.whenReady().then(() => {
  loadSettings();
  protocol.handle('app', async req => {
    const u = new URL(req.url), rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html', f = path.resolve(WEB, rel);
    if (u.host !== 'pdf-controller' || !f.startsWith(WEB + path.sep) || rel.split('/').some(s => s.startsWith('.')) || (!app.isPackaged && /^(desktop|mcp|node_modules)\//.test(rel))) return new Response('Not found', { status: 404 });
    try { return new Response(await fsp.readFile(f), { headers: { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff' } }); } catch (_) { return new Response('Not found', { status: 404 }); }
  });
  const ses = session.defaultSession, ok = new Set(['clipboard-sanitized-write', 'fullscreen', 'media']);
  ses.setPermissionRequestHandler((wc, p, cb, d) => cb(ok.has(p) && String(d.requestingUrl || '').startsWith(ORIGIN + '/')));
  ses.setPermissionCheckHandler((wc, p, o) => ok.has(p) && String(o).startsWith(ORIGIN));
  ses.on('will-download', (_, item) => { const n = item.getFilename() || 'output.pdf'; if (HEADLESS) { item.cancel(); return; } item.setSaveDialogOptions({ title: 'Save file', defaultPath: path.join(app.getPath('downloads'), n) }); });
  buildMenu(); createWindow();
  openFiles(process.argv.slice(app.isPackaged ? 1 : 2).filter(a => !a.startsWith('-')).map(a => path.resolve(a)));
  if (HEADLESS) startMcp(); else if (settings.mcp) startMcp(); else if (process.argv.includes('--mcp-live')) askMcp();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (!isMac || HEADLESS) app.quit(); });
