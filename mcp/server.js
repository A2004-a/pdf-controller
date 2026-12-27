#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { startStaticServer } = require('./static-server');
const { launchBrowser, findBrowserExecutable } = require('./cdp');
const { buildCatalog, PANEL_DEFAULTS } = require('./tool-catalog');

const ROOT_DIR = path.resolve(__dirname, '..');
const HOOK_SOURCE = fs.readFileSync(path.join(__dirname, 'page-hook.js'), 'utf8');
const DEFAULT_OUTPUT_DIR = path.resolve(process.env.PDFC_OUTPUT_DIR || path.join(ROOT_DIR, 'mcp-output'));
const ALLOW_EVAL = process.env.PDFC_MCP_ALLOW_EVAL === '1';
const SUPPORTED_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

const SERVER_INFO = {
  name: 'pdf-controller-mcp',
  version: '1.0.0'
};

let staticServer = null;
let session = null;
let sessionMeta = { headless: true, cdpUrl: '', url: '' };
let launchPromise = null;
const catalog = buildCatalog(ROOT_DIR);

function log(...args) {
  process.stderr.write('[pdfc-mcp] ' + args.map(a => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ') + '\n');
}

function sendJson(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

function jsonText(data, isError = false) {
  return {
    content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }],
    ...(isError ? { isError: true } : {})
  };
}

function validateFilePaths(files) {
  const arr = Array.isArray(files) ? files : [files];
  if (!arr.length) throw new Error('At least one file path is required.');
  const resolved = [];
  for (const f of arr) {
    if (typeof f !== 'string' || !f.trim()) throw new Error('Invalid file path: ' + String(f));
    const abs = path.resolve(f);
    if (!fs.existsSync(abs)) throw new Error(`File does not exist: ${abs}`);
    const st = fs.statSync(abs);
    if (!st.isFile()) throw new Error(`Path is not a file: ${abs}`);
    resolved.push(abs);
  }
  return resolved;
}

function sanitizeFileName(name) {
  const base = path.basename(String(name || 'output'));
  return base.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim() || 'output';
}

function uniqueOutputPath(dir, name) {
  fs.mkdirSync(dir, { recursive: true });
  const safe = sanitizeFileName(name);
  const ext = path.extname(safe);
  const stem = safe.slice(0, safe.length - ext.length) || 'output';
  let cand = path.join(dir, safe);
  let i = 2;
  while (fs.existsSync(cand)) {
    cand = path.join(dir, `${stem}-${i++}${ext}`);
  }
  return cand;
}

async function ensureSession(opts = {}) {
  if (session && !session.closed) return session;
  if (launchPromise) return launchPromise;
  launchPromise = (async () => {
    try {
      const cdpUrl = opts.cdpUrl || process.env.PDFC_CDP_URL || '';
      const headless = opts.headless !== undefined ? Boolean(opts.headless) : process.env.PDFC_HEADLESS !== '0';
      let appUrl = opts.url || '';
      if (!appUrl && !cdpUrl) {
        if (!staticServer) staticServer = await startStaticServer(ROOT_DIR);
        appUrl = staticServer.url;
      }
      const downloadsDir = path.join(DEFAULT_OUTPUT_DIR, '_browser-downloads');
      session = await launchBrowser({
        appUrl: appUrl || undefined,
        headless,
        hookSource: HOOK_SOURCE,
        downloadsDir,
        cdpUrl
      });
      sessionMeta = { headless: !cdpUrl && headless, cdpUrl, url: appUrl || 'attached' };
      log(`Browser ready (${cdpUrl ? 'attached' : (headless ? 'headless' : 'visible')}) -> ${sessionMeta.url}`);
      return session;
    } finally {
      launchPromise = null;
    }
  })();
  return launchPromise;
}

async function mcpEval(fnExpr, timeoutMs = 30000) {
  const s = await ensureSession();
  return s.eval(`(async () => {
    if (!window.__pdfcMcp) throw new Error('MCP page hook is not loaded in this tab.');
    return await (${fnExpr});
  })()`, timeoutMs);
}

async function closeSession() {
  if (session) {
    const old = session;
    session = null;
    await old.close();
  }
  if (staticServer) {
    const srv = staticServer;
    staticServer = null;
    await srv.close();
  }
  sessionMeta = { headless: true, cdpUrl: '', url: '' };
}

async function waitForFileLoad(panelId, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  // Brief initial tick so async change listeners enter "Reading..." state
  await new Promise(r => setTimeout(r, 200));
  while (Date.now() < deadline) {
    const st = await mcpEval(`window.__pdfcMcp.getStatusText(${JSON.stringify(panelId)})`);
    const reading = /^(reading|loading|checking|counting|parsing)/i.test(st.status || '');
    if (!st.busy && !reading) return st;
    await new Promise(r => setTimeout(r, 150));
  }
  return mcpEval(`window.__pdfcMcp.getStatusText(${JSON.stringify(panelId)})`);
}

async function waitForJob({ panelId = '', beforeDownloads = 0, expectDownload = false, timeoutMs = 60000, statusPattern = '' }) {
  const deadline = Date.now() + timeoutMs;
  const rx = statusPattern ? new RegExp(statusPattern, 'i') : null;
  let lastSt = null;
  await new Promise(r => setTimeout(r, 120));
  while (Date.now() < deadline) {
    const snap = await mcpEval(`({
      st: window.__pdfcMcp.getStatusText(${JSON.stringify(panelId)}),
      dl: window.__pdfcMcp.getDownloads()
    })`);
    lastSt = snap;
    const newDls = snap.dl.slice(beforeDownloads);
    if (rx && rx.test(snap.st.status || '') && !snap.st.busy) {
      return { done: true, ...snap.st, newDownloads: newDls };
    }
    if (expectDownload && newDls.length > 0 && !snap.st.busy) {
      // Allow status line and any additional immediate downloads to settle
      await new Promise(r => setTimeout(r, 120));
      const snap2 = await mcpEval(`({
        st: window.__pdfcMcp.getStatusText(${JSON.stringify(panelId)}),
        dl: window.__pdfcMcp.getDownloads()
      })`);
      return { done: true, ...snap2.st, newDownloads: snap2.dl.slice(beforeDownloads) };
    }
    if (!snap.st.busy) {
      const doneTone = snap.st.tone === 'ok' || snap.st.tone === 'err';
      const working = /(working|converting|compressing|merging|splitting|reading|loading|applying|saving|recognizing|preparing|scanning|checking|fixing|building|extracting|numbering|stamping|encrypting|unlocking|repairing|cleaning|comparing|creating)/i.test(snap.st.status || '');
      if (doneTone && (!expectDownload || snap.st.tone === 'err' || newDls.length > 0)) {
        return { done: true, ...snap.st, newDownloads: newDls };
      }
      if (!expectDownload && !working && snap.st.status) {
        return { done: true, ...snap.st, newDownloads: newDls };
      }
    }
    await new Promise(r => setTimeout(r, 180));
  }
  return {
    done: false,
    timedOut: true,
    ...(lastSt ? lastSt.st : {}),
    newDownloads: lastSt ? lastSt.dl.slice(beforeDownloads) : []
  };
}

async function saveDownloadToDisk(downloadId, outputPath, outputDir) {
  const CHUNK = 4 * 1024 * 1024;
  const first = await mcpEval(`window.__pdfcMcp.readDownloadChunk(${JSON.stringify(Number(downloadId))}, 0, ${CHUNK})`, 60000);
  if (!first || !first.ok) throw new Error((first && first.error) || `Download ${downloadId} not found.`);
  let dest;
  if (outputPath) {
    dest = path.resolve(outputPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
  } else {
    dest = uniqueOutputPath(outputDir ? path.resolve(outputDir) : DEFAULT_OUTPUT_DIR, first.name);
  }
  const fd = fs.openSync(dest, 'w');
  try {
    let buf = Buffer.from(first.base64, 'base64');
    fs.writeSync(fd, buf);
    let offset = first.end;
    while (offset < first.total) {
      const next = await mcpEval(`window.__pdfcMcp.readDownloadChunk(${JSON.stringify(Number(downloadId))}, ${offset}, ${CHUNK})`, 60000);
      if (!next || !next.ok) throw new Error((next && next.error) || 'Failed reading download chunk.');
      buf = Buffer.from(next.base64, 'base64');
      fs.writeSync(fd, buf);
      offset = next.end;
    }
  } finally {
    fs.closeSync(fd);
  }
  return { id: first.id, name: first.name, mime: first.mime, size: first.total, savedTo: dest };
}

async function uploadToInput(selector, files, panelId) {
  const absFiles = validateFilePaths(files);
  const s = await ensureSession();
  if (panelId) {
    const open = await mcpEval(`window.__pdfcMcp.openTool(${JSON.stringify(panelId)})`);
    if (!open.ok) throw new Error(open.error);
  }
  let sel = selector;
  if (!sel) {
    if (!panelId) throw new Error('Provide either "selector" (file input ID) or "tool" (panel ID).');
    const def = PANEL_DEFAULTS[panelId];
    sel = def && def.fileInput ? `#${def.fileInput}` : `#${panelId} input[type="file"]`;
  } else if (/^[A-Za-z_][A-Za-z0-9_-]*$/.test(sel)) {
    sel = `#${sel}`;
  }
  const meta = await mcpEval(`(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) return { ok: false, error: 'File input not found: ' + ${JSON.stringify(sel)} };
    return { ok: true, id: el.id, multiple: !!el.multiple, accept: el.accept || '' };
  })()`);
  if (!meta.ok) throw new Error(meta.error);
  if (!meta.multiple && absFiles.length > 1) {
    throw new Error(`Input "${sel}" accepts only 1 file, but ${absFiles.length} were given.`);
  }
  await s.setFileInputFiles(sel, absFiles);
  const statusAfter = panelId ? await waitForFileLoad(panelId) : null;
  return { ok: true, selector: sel, files: absFiles, statusAfter };
}

const SPECIAL_KEYS = {
  Enter: { key: 'Enter', code: 'Enter', vk: 13, text: '\r' },
  Escape: { key: 'Escape', code: 'Escape', vk: 27 },
  Tab: { key: 'Tab', code: 'Tab', vk: 9 },
  Backspace: { key: 'Backspace', code: 'Backspace', vk: 8 },
  Delete: { key: 'Delete', code: 'Delete', vk: 46 },
  Space: { key: ' ', code: 'Space', vk: 32, text: ' ' },
  ' ': { key: ' ', code: 'Space', vk: 32, text: ' ' },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', vk: 37 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', vk: 38 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', vk: 39 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', vk: 40 },
  Home: { key: 'Home', code: 'Home', vk: 36 },
  End: { key: 'End', code: 'End', vk: 35 },
  PageUp: { key: 'PageUp', code: 'PageUp', vk: 33 },
  PageDown: { key: 'PageDown', code: 'PageDown', vk: 34 }
};

function buildKeyEvent(key, mods = 0) {
  const s = String(key || '');
  if (SPECIAL_KEYS[s]) {
    const k = SPECIAL_KEYS[s];
    const ev = { key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: mods };
    if (k.text && (mods & (1 | 2 | 4)) === 0) ev.text = k.text;
    return ev;
  }
  if (/^[a-zA-Z]$/.test(s)) {
    const upper = s.toUpperCase();
    const vk = upper.charCodeAt(0);
    const ev = { key: s, code: `Key${upper}`, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: mods };
    if ((mods & (1 | 2 | 4)) === 0) ev.text = s;
    return ev;
  }
  if (/^[0-9]$/.test(s)) {
    const vk = s.charCodeAt(0);
    const ev = { key: s, code: `Digit${s}`, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: mods };
    if ((mods & (1 | 2 | 4)) === 0) ev.text = s;
    return ev;
  }
  const ev = { key: s, modifiers: mods };
  if (s.length === 1 && (mods & (1 | 2 | 4)) === 0) ev.text = s;
  return ev;
}

async function runPanelWorkflow({
  tool,
  files = [],
  fileInput = '',
  secondaryFiles = [],
  controls = {},
  preActions = [],
  action = '',
  expectDownload,
  outputPath = '',
  outputDir = '',
  wait = true,
  timeoutMs = 90000
}) {
  const def = PANEL_DEFAULTS[tool] || {};
  const open = await mcpEval(`window.__pdfcMcp.openTool(${JSON.stringify(tool)})`);
  if (!open.ok) throw new Error(open.error);

  const lastLogBefore = (await mcpEval(`window.__pdfcMcp.getLastLogId()`)) || 0;

  if (files && files.length) {
    await uploadToInput(fileInput || def.fileInput || '', files, tool);
  }
  if (Array.isArray(secondaryFiles)) {
    for (const sf of secondaryFiles) {
      if (sf && sf.files && sf.files.length) {
        await uploadToInput(sf.input || sf.selector, sf.files, tool);
      }
    }
  }

  let controlResults = [];
  if (controls && (Array.isArray(controls) ? controls.length : Object.keys(controls).length)) {
    controlResults = await mcpEval(`window.__pdfcMcp.setControls(${JSON.stringify(controls)}, ${JSON.stringify(tool)})`);
    const badCtrl = controlResults.find(r => !r.ok);
    if (badCtrl) throw new Error(`Failed setting control "${badCtrl.target}": ${badCtrl.error}`);
    // Small tick for live preview/hint updates after control changes
    await new Promise(r => setTimeout(r, 80));
  }

  for (const pa of preActions) {
    const pr = await mcpEval(`window.__pdfcMcp.click(${JSON.stringify(pa)}, ${JSON.stringify(tool)})`);
    if (!pr.ok) throw new Error(`Pre-action "${pa}" failed: ${pr.error}`);
    await new Promise(r => setTimeout(r, 100));
    const paDeadline = Date.now() + 25000;
    while (Date.now() < paDeadline) {
      const busy = await mcpEval(`window.__pdfcMcp.getStatusText(${JSON.stringify(tool)}).busy`);
      if (!busy) break;
      await new Promise(r => setTimeout(r, 120));
    }
  }

  const dlBefore = await mcpEval(`window.__pdfcMcp.getDownloads().length`);
  const catEntry = catalog.find(t => t.id === tool);
  const actionId = action || def.action || (catEntry && catEntry.primaryAction) || '';
  if (!actionId) throw new Error(`No primary action button found for tool "${tool}". Pass "action" explicitly or inspect with ui_inspect_tool.`);

  // If the file just finished uploading and the action button is still transitioning from disabled -> enabled, wait briefly
  if (files && files.length) {
    const enDeadline = Date.now() + 8000;
    while (Date.now() < enDeadline) {
      const ready = await mcpEval(`(() => {
        const b = document.getElementById(${JSON.stringify(actionId)});
        return !b || !b.disabled;
      })()`);
      if (ready) break;
      await new Promise(r => setTimeout(r, 120));
    }
  }

  const clk = await mcpEval(`window.__pdfcMcp.click(${JSON.stringify(actionId)}, ${JSON.stringify(tool)})`);
  if (!clk.ok) {
    const info = await mcpEval(`window.__pdfcMcp.inspectTool(${JSON.stringify(tool)})`);
    throw new Error(`Action "${actionId}" failed: ${clk.error} | status="${info.status}" hint="${info.hint}"`);
  }

  const wantsDl = expectDownload !== undefined ? Boolean(expectDownload) : Boolean(def.expectsDownload);
  let waitRes = null;
  const savedFiles = [];
  if (wait) {
    waitRes = await waitForJob({
      panelId: tool,
      beforeDownloads: dlBefore,
      expectDownload: wantsDl,
      timeoutMs
    });
    if (waitRes.newDownloads && waitRes.newDownloads.length) {
      for (let i = 0; i < waitRes.newDownloads.length; i++) {
        const dl = waitRes.newDownloads[i];
        const usePath = (outputPath && waitRes.newDownloads.length === 1) ? outputPath : '';
        savedFiles.push(await saveDownloadToDisk(dl.id, usePath, outputDir));
      }
    }
  }

  const newErrors = await mcpEval(`window.__pdfcMcp.getLogs('', ${JSON.stringify(lastLogBefore)}).filter(l => l.level === 'error' || l.level === 'pageerror' || l.level === 'unhandledrejection')`);
  const insp = await mcpEval(`window.__pdfcMcp.inspectTool(${JSON.stringify(tool)})`);

  return {
    ok: waitRes ? (waitRes.done && waitRes.tone !== 'err') : true,
    tool,
    action: clk.id || actionId,
    status: waitRes ? waitRes.status : insp.status,
    tone: waitRes ? waitRes.tone : insp.tone,
    hint: insp.hint,
    timedOut: waitRes ? Boolean(waitRes.timedOut) : false,
    savedFiles,
    reports: insp.reports,
    controlResults,
    consoleErrors: Array.isArray(newErrors) ? newErrors : []
  };
}

// Mouse / canvas helper
async function canvasAction({ selector, panelId, action, points, text, key }) {
  const s = await ensureSession();
  if (panelId) {
    const open = await mcpEval(`window.__pdfcMcp.openTool(${JSON.stringify(panelId)})`);
    if (!open.ok) throw new Error(open.error);
  }
  const rect = await mcpEval(`window.__pdfcMcp.getCanvasRect(${JSON.stringify(selector)}, ${JSON.stringify(panelId || '')}, ${JSON.stringify(points || [])})`);
  if (!rect.ok) throw new Error(rect.error);
  if (!rect.startInViewport) {
    throw new Error(`Canvas start point on "${selector}" is outside viewport (${rect.viewport.width}x${rect.viewport.height}).`);
  }
  const abs = pt => ({
    x: rect.x + Math.max(0, Math.min(1, pt.x)) * rect.width,
    y: rect.y + Math.max(0, Math.min(1, pt.y)) * rect.height
  });
  if (action === 'click') {
    const p = abs(points[0]);
    await s.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
    await s.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', buttons: 1, clickCount: 1 });
    await s.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 });
    if (text) {
      await s.send('Input.insertText', { text: String(text) });
      if (key) {
        const kev = buildKeyEvent(key, 0);
        await s.send('Input.dispatchKeyEvent', { type: 'keyDown', ...kev });
        await s.send('Input.dispatchKeyEvent', { type: 'keyUp', ...kev });
      }
    }
    return { ok: true, action, at: p, hit: rect.hitTag, hitMatches: rect.hitMatches };
  }
  if (action === 'drag' || action === 'stroke') {
    if (!Array.isArray(points) || points.length < 2) throw new Error(`${action} requires at least 2 normalized points [{x,y}, ...].`);
    const p0 = abs(points[0]);
    await s.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p0.x, y: p0.y });
    await s.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p0.x, y: p0.y, button: 'left', buttons: 1, clickCount: 1 });
    const steps = action === 'drag' && points.length === 2 ? 10 : 1;
    if (action === 'drag' && points.length === 2) {
      const p1 = abs(points[1]);
      for (let i = 1; i <= steps; i++) {
        await s.send('Input.dispatchMouseEvent', {
          type: 'mouseMoved',
          x: p0.x + (p1.x - p0.x) * (i / steps),
          y: p0.y + (p1.y - p0.y) * (i / steps),
          buttons: 1
        });
      }
      await s.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p1.x, y: p1.y, button: 'left', clickCount: 1 });
    } else {
      for (let i = 1; i < points.length; i++) {
        const pi = abs(points[i]);
        await s.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pi.x, y: pi.y, buttons: 1 });
      }
      const last = abs(points[points.length - 1]);
      await s.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: last.x, y: last.y, button: 'left', clickCount: 1 });
    }
    return { ok: true, action, pointsCount: points.length, hit: rect.hitTag, hitMatches: rect.hitMatches };
  }
  throw new Error(`Unknown canvas action "${action}". Use "click", "drag", or "stroke".`);
}

// =============================================================================
// MCP TOOL DEFINITIONS
// =============================================================================
const TOOLS = [
  {
    name: 'app_status',
    description: 'Get live PDF Controller status: URL, active tool, theme, layout, loaded libraries, tool count, downloads, and console error count. Launches the app automatically if not running.',
    inputSchema: { type: 'object', properties: { autoLaunch: { type: 'boolean', description: 'Launch browser if not already running (default false).' } } }
  },
  {
    name: 'app_launch',
    description: 'Launch PDF Controller in Chrome/Edge (headless by default, or visible window with headless: false), or attach to an existing DevTools endpoint via cdpUrl.',
    inputSchema: {
      type: 'object',
      properties: {
        headless: { type: 'boolean', description: 'Run browser headless (default true). Set false to open a visible window.' },
        cdpUrl: { type: 'string', description: 'Optional existing Chrome DevTools HTTP or ws:// URL to attach to.' },
        url: { type: 'string', description: 'Optional custom app URL (defaults to embedded localhost static server).' }
      }
    }
  },
  {
    name: 'app_close',
    description: 'Close the controlled browser session and stop the embedded static server.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'app_list_tools',
    description: 'List all 59 PDF Controller tools from the live catalog, including categories, file inputs, primary actions, status IDs, and hidden status.',
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string', description: 'Optional category substring filter.' },
        includeHidden: { type: 'boolean', description: 'Include tools hidden by js/core/hidden-tools.js (default true).' }
      }
    }
  },
  {
    name: 'app_search_tools',
    description: 'Search tools by keyword or alias (e.g. "word", "password", "bates", "ocr", "merge").',
    inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] }
  },
  {
    name: 'app_open_tool',
    description: 'Switch the app to any active tool panel by ID (e.g. "merge", "compress", "watermark", "pdf2md").',
    inputSchema: { type: 'object', properties: { tool: { type: 'string' } }, required: ['tool'] }
  },
  {
    name: 'app_set_theme',
    description: 'Set or toggle the app theme ("light", "dark", or "toggle").',
    inputSchema: { type: 'object', properties: { mode: { type: 'string', enum: ['light', 'dark', 'toggle'] } }, required: ['mode'] }
  },
  {
    name: 'app_set_layout',
    description: 'Switch between "app" layout (sidebar/home) and "classic" tab layout.',
    inputSchema: { type: 'object', properties: { mode: { type: 'string', enum: ['app', 'classic'] } }, required: ['mode'] }
  },
  {
    name: 'app_get_preferences',
    description: 'Read saved app preferences (filename prefix/suffix/date, default compress/redact quality).',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'app_set_preferences',
    description: 'Update app preferences (saved in browser localStorage).',
    inputSchema: {
      type: 'object',
      properties: {
        prefix: { type: 'string' },
        suffix: { type: 'string' },
        date: { type: 'boolean' },
        compress: { type: 'string', enum: ['', 'high', 'low'] },
        redact: { type: 'string', enum: ['', '1.5', '3'] }
      }
    }
  },
  {
    name: 'app_toggle_favorite',
    description: 'Pin or unpin a tool in the Favorites bar.',
    inputSchema: { type: 'object', properties: { tool: { type: 'string' } }, required: ['tool'] }
  },
  {
    name: 'app_get_history',
    description: 'Read recent task history (last 50 outputs recorded by the app).',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'app_clear_history',
    description: 'Clear the task history list.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'app_run_self_test',
    description: 'Run PDF Controller’s built-in diagnostic self-test (tab/panel links, duplicate IDs, libraries, storage, create/save/reload/render a 2-page PDF).',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'app_screenshot',
    description: 'Capture a PNG screenshot of the live PDF Controller app (or optionally save it to a file path).',
    inputSchema: {
      type: 'object',
      properties: {
        tool: { type: 'string', description: 'Optional tool panel ID to open before taking the screenshot.' },
        savePath: { type: 'string', description: 'Optional path on disk to also save the PNG.' }
      }
    }
  },
  {
    name: 'app_get_console_logs',
    description: 'Return captured console errors, warnings, page errors, and unhandled promise rejections from the app.',
    inputSchema: {
      type: 'object',
      properties: {
        level: { type: 'string', enum: ['error', 'warn', 'pageerror', 'unhandledrejection'] },
        sinceId: { type: 'number', description: 'Return only log entries with id > sinceId.' },
        clear: { type: 'boolean' }
      }
    }
  },
  ...(ALLOW_EVAL ? [{
    name: 'app_eval_js',
    description: 'Evaluate JavaScript in the controlled app page (only enabled when PDFC_MCP_ALLOW_EVAL=1).',
    inputSchema: { type: 'object', properties: { expression: { type: 'string' } }, required: ['expression'] }
  }] : []),
  {
    name: 'ui_inspect_tool',
    description: 'Inspect the complete live DOM control schema of any tool panel (all file inputs, controls, options, values, buttons, disabled states, canvases, status, hints, reports).',
    inputSchema: { type: 'object', properties: { tool: { type: 'string', description: 'Panel ID (defaults to active tool).' } } }
  },
  {
    name: 'ui_upload_files',
    description: 'Upload one or more real local files from disk into a tool’s file input (triggers the app’s authentic change/load handlers).',
    inputSchema: {
      type: 'object',
      properties: {
        tool: { type: 'string', description: 'Panel ID to open and wait for load status.' },
        selector: { type: 'string', description: 'Optional file input ID or CSS selector (defaults to primary input for tool).' },
        files: { type: 'array', items: { type: 'string' }, description: 'Absolute file path(s) on disk.' }
      },
      required: ['files']
    }
  },
  {
    name: 'ui_set_controls',
    description: 'Set one or many controls (inputs, selects, checkboxes, radios, textareas, color/range sliders) inside a tool panel, firing real input/change events.',
    inputSchema: {
      type: 'object',
      properties: {
        tool: { type: 'string', description: 'Panel ID scope (defaults to active panel).' },
        controls: {
          description: 'Map of { controlIdOrSelector: value } OR array of [{ target, value }].',
          oneOf: [
            { type: 'object', additionalProperties: true },
            { type: 'array', items: { type: 'object', properties: { target: { type: 'string' }, value: {} }, required: ['target', 'value'] } }
          ]
        }
      },
      required: ['controls']
    }
  },
  {
    name: 'ui_click',
    description: 'Click any button or element by ID, CSS selector, or visible button text inside a tool panel.',
    inputSchema: {
      type: 'object',
      properties: {
        tool: { type: 'string' },
        target: { type: 'string', description: 'Element ID, CSS selector, or partial button text.' }
      },
      required: ['target']
    }
  },
  {
    name: 'ui_press_key',
    description: 'Dispatch a real keyboard event (e.g. Enter, Escape, ArrowUp, Delete, or shortcuts like Ctrl+K).',
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string' },
        modifiers: { type: 'array', items: { type: 'string', enum: ['ctrl', 'shift', 'alt', 'meta'] } }
      },
      required: ['key']
    }
  },
  {
    name: 'ui_canvas_action',
    description: 'Perform trusted pointer click, drag, or multi-point stroke on any interactive canvas/overlay (Annotate, Redact, Crop handles, Stamp, Sign, Measure, Watermark Move). Coordinates are normalized 0..1.',
    inputSchema: {
      type: 'object',
      properties: {
        tool: { type: 'string' },
        selector: { type: 'string', description: 'Canvas/overlay ID or CSS selector (e.g. "an-ov", "redact-overlay", "crop-box", "stp-page").' },
        action: { type: 'string', enum: ['click', 'drag', 'stroke'] },
        points: { type: 'array', items: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] } },
        text: { type: 'string', description: 'Optional text to type after clicking.' },
        key: { type: 'string', description: 'Optional key to press after typing (e.g. Enter).' }
      },
      required: ['selector', 'action', 'points']
    }
  },
  {
    name: 'ui_wait_for_job',
    description: 'Wait until a running job finishes (no longer busy, status matches pattern, or download count increases).',
    inputSchema: {
      type: 'object',
      properties: {
        tool: { type: 'string' },
        expectDownload: { type: 'boolean' },
        afterDownloadCount: { type: 'number', description: 'Optional download count snapshot taken before starting the job.' },
        statusPattern: { type: 'string' },
        timeoutMs: { type: 'number' }
      }
    }
  },
  {
    name: 'ui_cancel_job',
    description: 'Cancel the currently running job in PDF Controller.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'downloads_list',
    description: 'List all files generated by tools during this session (ID, filename, MIME, size, tool, timestamp).',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'downloads_save',
    description: 'Save a captured download blob from the controlled browser session to disk.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'Download ID from downloads_list.' },
        outputPath: { type: 'string', description: 'Optional exact destination file path.' },
        outputDir: { type: 'string', description: 'Optional directory (uses PDFC_OUTPUT_DIR or ./mcp-output by default).' }
      },
      required: ['id']
    }
  },
  {
    name: 'downloads_use_in_tool',
    description: 'Pipe a captured output file straight from one tool into another tool inside the browser for multi-step pipelines.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number' },
        tool: { type: 'string', description: 'Target tool panel ID.' },
        selector: { type: 'string', description: 'Optional file input ID or CSS selector (e.g. "compare-input-b", "bgov-second").' }
      },
      required: ['id', 'tool']
    }
  },
  {
    name: 'downloads_clear',
    description: 'Clear captured downloads from MCP memory.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'pdf_run_tool',
    description: 'Universal end-to-end runner for ANY of the 55 active PDF Controller tools: opens panel, uploads files, sets controls, runs pre-actions & main action, waits, and saves generated outputs to disk.',
    inputSchema: {
      type: 'object',
      properties: {
        tool: { type: 'string', description: 'Panel ID (e.g. merge, split, compress, watermark, pagenum, ocr, repair, pjs, workflow).' },
        files: { type: 'array', items: { type: 'string' }, description: 'Primary input file path(s).' },
        fileInput: { type: 'string', description: 'Optional override for primary file input ID.' },
        secondaryFiles: {
          type: 'array',
          description: 'Additional file inputs, e.g. [{ input: "compare-input-b", files: ["b.pdf"] }].',
          items: { type: 'object', properties: { input: { type: 'string' }, files: { type: 'array', items: { type: 'string' } } }, required: ['input', 'files'] }
        },
        controls: { type: 'object', additionalProperties: true, description: 'Map of { controlIdOrSelector: value }.' },
        preActions: { type: 'array', items: { type: 'string' }, description: 'Optional button IDs to click before primary action.' },
        action: { type: 'string', description: 'Optional primary button ID override.' },
        expectDownload: { type: 'boolean' },
        outputPath: { type: 'string' },
        outputDir: { type: 'string' },
        wait: { type: 'boolean', description: 'Wait for completion and save outputs (default true).' },
        timeoutMs: { type: 'number' }
      },
      required: ['tool']
    }
  },
  {
    name: 'pdf_merge',
    description: 'Merge 2 or more PDF files in order using the real Merge tool.',
    inputSchema: {
      type: 'object',
      properties: {
        files: { type: 'array', items: { type: 'string' }, minItems: 2 },
        bookmarks: { type: 'boolean', description: 'Add a bookmark per file.' },
        keepBookmarks: { type: 'boolean', description: 'Keep each file’s own bookmarks.' },
        blankBetweenOdd: { type: 'boolean', description: 'Insert blank page after odd-length PDFs.' },
        outputPath: { type: 'string' },
        outputDir: { type: 'string' }
      },
      required: ['files']
    }
  },
  {
    name: 'pdf_split',
    description: 'Split a PDF by range, multi-range, every N pages, max file size, bookmarks, or one PDF per page.',
    inputSchema: {
      type: 'object',
      properties: {
        file: { type: 'string' },
        mode: { type: 'string', enum: ['range', 'ranges', 'every', 'size', 'marks', 'each'], description: 'Default "range".' },
        range: { type: 'string', description: 'For mode="range", e.g. "1-3, 5".' },
        ranges: { type: 'string', description: 'For mode="ranges", e.g. "1-2, 3-4".' },
        every: { type: 'number', description: 'For mode="every".' },
        maxSize: { type: 'number' },
        maxSizeUnit: { type: 'string', enum: ['1024', '1048576'] },
        outputPath: { type: 'string' },
        outputDir: { type: 'string' }
      },
      required: ['file']
    }
  },
  {
    name: 'pdf_compress',
    description: 'Compress PDF(s) using high, medium, low, or custom target size.',
    inputSchema: {
      type: 'object',
      properties: {
        files: { type: 'array', items: { type: 'string' }, minItems: 1 },
        level: { type: 'string', enum: ['high', 'medium', 'low', 'custom'], description: 'Default "medium".' },
        targetValue: { type: 'number', description: 'For level="custom".' },
        targetUnit: { type: 'string', enum: ['1024', '1048576'], description: '1024=KB, 1048576=MB.' },
        outputPath: { type: 'string' },
        outputDir: { type: 'string' }
      },
      required: ['files']
    }
  },
  {
    name: 'pdf_edit_pages',
    description: 'Edit page structure: rotate, crop, nup, resize, rmpages, or expages.',
    inputSchema: {
      type: 'object',
      properties: {
        operation: { type: 'string', enum: ['rotate', 'crop', 'nup', 'resize', 'rmpages', 'expages'] },
        file: { type: 'string' },
        controls: { type: 'object', additionalProperties: true, description: 'Operation-specific control IDs and values (use ui_inspect_tool to discover exact IDs).' },
        outputPath: { type: 'string' },
        outputDir: { type: 'string' }
      },
      required: ['operation', 'file']
    }
  },
  {
    name: 'pdf_stamp_annotate',
    description: 'Add watermarks, page numbers, headers/footers/Bates numbers, metadata, bookmarks, background/overlay, or stamps.',
    inputSchema: {
      type: 'object',
      properties: {
        operation: { type: 'string', enum: ['watermark', 'pagenum', 'hf', 'metadata', 'bookmarks', 'bgov', 'stamp'] },
        file: { type: 'string' },
        controls: { type: 'object', additionalProperties: true },
        secondaryFiles: { type: 'array', items: { type: 'object', properties: { input: { type: 'string' }, files: { type: 'array', items: { type: 'string' } } }, required: ['input', 'files'] } },
        preActions: { type: 'array', items: { type: 'string' } },
        outputPath: { type: 'string' },
        outputDir: { type: 'string' }
      },
      required: ['operation', 'file']
    }
  },
  {
    name: 'pdf_protect_unlock',
    description: 'Encrypt/protect (AES-256/AES-128), unlock with known password, clean/flatten metadata & scripts, or repair a PDF.',
    inputSchema: {
      type: 'object',
      properties: {
        operation: { type: 'string', enum: ['protect', 'unlock', 'clean', 'repair'] },
        file: { type: 'string' },
        controls: { type: 'object', additionalProperties: true },
        outputPath: { type: 'string' },
        outputDir: { type: 'string' }
      },
      required: ['operation', 'file']
    }
  },
  {
    name: 'pdf_extract',
    description: 'Extract text, images, Markdown, Word (.docx), Excel/CSV/PowerPoint, or PNG/JPG/WebP images from a PDF.',
    inputSchema: {
      type: 'object',
      properties: {
        operation: { type: 'string', enum: ['extract-text', 'extract-images', 'pdf2md', 'pdf2word', 'pdf2office', 'pdf2png'] },
        file: { type: 'string' },
        controls: { type: 'object', additionalProperties: true },
        outputPath: { type: 'string' },
        outputDir: { type: 'string' }
      },
      required: ['operation', 'file']
    }
  },
  {
    name: 'pdf_create',
    description: 'Create a PDF from images, text/Markdown (inline text or file), HTML (inline or file), Word (.docx), PowerPoint (.pptx), or Excel/CSV.',
    inputSchema: {
      type: 'object',
      properties: {
        operation: { type: 'string', enum: ['png2pdf', 'txt2pdf', 'html2pdf', 'word2pdf', 'ppt2pdf', 'xls2pdf'] },
        files: { type: 'array', items: { type: 'string' } },
        text: { type: 'string', description: 'Inline text/Markdown for txt2pdf or HTML for html2pdf.' },
        controls: { type: 'object', additionalProperties: true },
        outputPath: { type: 'string' },
        outputDir: { type: 'string' }
      },
      required: ['operation']
    }
  },
  {
    name: 'pdf_inspect_verify',
    description: 'Check/fix Accessibility, PDF/A, PDF/X-4 & PDF/UA, Compare two PDFs, Export/Import Comments, or Search Index across PDFs.',
    inputSchema: {
      type: 'object',
      properties: {
        operation: { type: 'string', enum: ['access', 'pdfa', 'pdfstd', 'compare', 'comments', 'searchidx'] },
        files: { type: 'array', items: { type: 'string' } },
        compareWith: { type: 'string', description: 'Second PDF path for operation="compare".' },
        action: { type: 'string', description: 'Optional button ID (e.g. pdfa-check, std-check, cm-list, cm-json, cm-xfdf, ax-report).' },
        controls: { type: 'object', additionalProperties: true },
        expectDownload: { type: 'boolean' },
        outputPath: { type: 'string' },
        outputDir: { type: 'string' }
      },
      required: ['operation', 'files']
    }
  }
];

// =============================================================================
// MCP RESOURCES & PROMPTS
// =============================================================================
const RESOURCES = [
  { uri: 'pdf://tools', name: 'PDF Controller Tool Catalog', description: 'All 59 tools with categories, hidden flags, file inputs, and action IDs.', mimeType: 'application/json' },
  { uri: 'pdf://status', name: 'Live App Status', description: 'Current status of the controlled PDF Controller session.', mimeType: 'application/json' },
  { uri: 'pdf://downloads', name: 'Session Downloads', description: 'Captured outputs generated during this MCP session.', mimeType: 'application/json' }
];

const RESOURCE_TEMPLATES = [
  { uriTemplate: 'pdf://tool/{id}', name: 'Tool Control Schema', description: 'Live DOM control schema for any tool panel ID.', mimeType: 'application/json' }
];

const PROMPTS = [
  {
    name: 'process_pdf_pipeline',
    description: 'Chain multiple PDF Controller tools together on an input PDF.',
    arguments: [
      { name: 'inputFile', description: 'Path to input PDF', required: true },
      { name: 'goal', description: 'Steps to perform (e.g. watermark, compress, protect)', required: true }
    ]
  },
  {
    name: 'inspect_and_fix_pdf',
    description: 'Audit a PDF for accessibility/standards issues and apply safe fixes.',
    arguments: [{ name: 'inputFile', description: 'Path to input PDF', required: true }]
  },
  {
    name: 'verify_all_app_tools',
    description: 'Run self-test and inspect key tools for console errors.',
    arguments: []
  }
];

// =============================================================================
// TOOL EXECUTION DISPATCHER
// =============================================================================
async function callTool(name, args = {}) {
  switch (name) {
    case 'app_status': {
      if (args.autoLaunch) await ensureSession();
      if (!session || session.closed) {
        return jsonText({
          running: false,
          rootDir: ROOT_DIR,
          outputDir: DEFAULT_OUTPUT_DIR,
          browserFound: findBrowserExecutable(),
          catalogCount: catalog.length,
          activeToolCount: catalog.filter(t => !t.hidden).length,
          hiddenTools: catalog.filter(t => t.hidden).map(t => t.id),
          evalEnabled: ALLOW_EVAL
        });
      }
      const st = await mcpEval(`window.__pdfcMcp.getStatus()`);
      return jsonText({ running: true, ...sessionMeta, outputDir: DEFAULT_OUTPUT_DIR, evalEnabled: ALLOW_EVAL, ...st });
    }
    case 'app_launch': {
      if (session && !session.closed) await closeSession();
      await ensureSession({ headless: args.headless, cdpUrl: args.cdpUrl, url: args.url });
      const st = await mcpEval(`window.__pdfcMcp.getStatus()`);
      return jsonText({ launched: true, ...sessionMeta, outputDir: DEFAULT_OUTPUT_DIR, ...st });
    }
    case 'app_close': {
      await closeSession();
      return jsonText({ closed: true });
    }
    case 'app_list_tools': {
      let list = catalog;
      if (args.includeHidden === false) list = list.filter(t => !t.hidden);
      if (args.category) {
        const q = String(args.category).toLowerCase();
        list = list.filter(t => t.category.toLowerCase().includes(q));
      }
      return jsonText({ count: list.length, tools: list });
    }
    case 'app_search_tools': {
      if (session && !session.closed) {
        return jsonText(await mcpEval(`window.__pdfcMcp.searchTools(${JSON.stringify(args.query)})`));
      }
      const q = String(args.query || '').toLowerCase();
      return jsonText(catalog.filter(t => (t.id + ' ' + t.label + ' ' + t.category).toLowerCase().includes(q)));
    }
    case 'app_open_tool': {
      const r = await mcpEval(`window.__pdfcMcp.openTool(${JSON.stringify(args.tool)})`);
      return jsonText(r, !r.ok);
    }
    case 'app_set_theme':
      return jsonText(await mcpEval(`window.__pdfcMcp.setTheme(${JSON.stringify(args.mode)})`));
    case 'app_set_layout':
      return jsonText(await mcpEval(`window.__pdfcMcp.setLayout(${JSON.stringify(args.mode)})`));
    case 'app_get_preferences':
      return jsonText(await mcpEval(`window.__pdfcMcp.getPreferences()`));
    case 'app_set_preferences':
      return jsonText(await mcpEval(`window.__pdfcMcp.setPreferences(${JSON.stringify(args)})`));
    case 'app_toggle_favorite':
      return jsonText(await mcpEval(`window.__pdfcMcp.toggleFavorite(${JSON.stringify(args.tool)})`));
    case 'app_get_history':
      return jsonText(await mcpEval(`window.__pdfcMcp.getHistory()`));
    case 'app_clear_history':
      return jsonText(await mcpEval(`window.__pdfcMcp.clearHistory()`));
    case 'app_run_self_test': {
      const r = await mcpEval(`window.__pdfcMcp.runSelfTest()`, 30000);
      return jsonText(r, !r.ok);
    }
    case 'app_screenshot': {
      if (args.tool) {
        const o = await mcpEval(`window.__pdfcMcp.openTool(${JSON.stringify(args.tool)})`);
        if (!o.ok) return jsonText(o, true);
        await new Promise(r => setTimeout(r, 200));
      }
      const s = await ensureSession();
      const b64 = await s.screenshot();
      if (args.savePath) {
        const dest = path.resolve(args.savePath);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, Buffer.from(b64, 'base64'));
      }
      return {
        content: [
          { type: 'image', data: b64, mimeType: 'image/png' },
          ...(args.savePath ? [{ type: 'text', text: `Saved screenshot to ${path.resolve(args.savePath)}` }] : [])
        ]
      };
    }
    case 'app_get_console_logs': {
      const logs = await mcpEval(`window.__pdfcMcp.getLogs(${JSON.stringify(args.level || '')}, ${JSON.stringify(args.sinceId !== undefined ? args.sinceId : null)})`);
      const lastLogId = await mcpEval(`window.__pdfcMcp.getLastLogId()`);
      if (args.clear) await mcpEval(`window.__pdfcMcp.clearLogs()`);
      return jsonText({ count: logs.length, lastLogId, logs });
    }
    case 'app_eval_js': {
      if (!ALLOW_EVAL) return jsonText({ error: 'app_eval_js is disabled. Set PDFC_MCP_ALLOW_EVAL=1 to enable.' }, true);
      const s = await ensureSession();
      const value = await s.eval(args.expression);
      return jsonText({ ok: true, value });
    }
    case 'ui_inspect_tool': {
      const r = await mcpEval(`window.__pdfcMcp.inspectTool(${JSON.stringify(args.tool || '')})`);
      return jsonText(r, !r.ok);
    }
    case 'ui_upload_files':
      return jsonText(await uploadToInput(args.selector, args.files, args.tool));
    case 'ui_set_controls': {
      const res = await mcpEval(`window.__pdfcMcp.setControls(${JSON.stringify(args.controls)}, ${JSON.stringify(args.tool || '')})`);
      const bad = res.some(x => !x.ok);
      return jsonText({ ok: !bad, results: res }, bad);
    }
    case 'ui_click': {
      const r = await mcpEval(`window.__pdfcMcp.click(${JSON.stringify(args.target)}, ${JSON.stringify(args.tool || '')})`);
      return jsonText(r, !r.ok);
    }
    case 'ui_press_key': {
      const s = await ensureSession();
      let mods = 0;
      for (const m of args.modifiers || []) {
        if (m === 'alt') mods |= 1;
        else if (m === 'ctrl') mods |= 2;
        else if (m === 'meta') mods |= 4;
        else if (m === 'shift') mods |= 8;
      }
      const kev = buildKeyEvent(args.key, mods);
      await s.send('Input.dispatchKeyEvent', { type: 'keyDown', ...kev });
      await s.send('Input.dispatchKeyEvent', { type: 'keyUp', ...kev });
      return jsonText({ ok: true, key: args.key, code: kev.code || '', modifiers: args.modifiers || [] });
    }
    case 'ui_canvas_action':
      return jsonText(await canvasAction({
        selector: args.selector,
        panelId: args.tool,
        action: args.action,
        points: args.points,
        text: args.text,
        key: args.key
      }));
    case 'ui_wait_for_job': {
      const beforeDl = args.afterDownloadCount !== undefined
        ? Number(args.afterDownloadCount)
        : await mcpEval(`window.__pdfcMcp.getDownloads().length`);
      const r = await waitForJob({
        panelId: args.tool || '',
        beforeDownloads: beforeDl,
        expectDownload: Boolean(args.expectDownload),
        statusPattern: args.statusPattern || '',
        timeoutMs: args.timeoutMs || 60000
      });
      return jsonText(r, !r.done);
    }
    case 'ui_cancel_job': {
      const r = await mcpEval(`window.__pdfcMcp.cancelJob()`);
      return jsonText(r, !r.ok);
    }
    case 'downloads_list':
      return jsonText(await mcpEval(`window.__pdfcMcp.getDownloads()`));
    case 'downloads_save':
      return jsonText(await saveDownloadToDisk(args.id, args.outputPath, args.outputDir));
    case 'downloads_use_in_tool': {
      const r = await mcpEval(`window.__pdfcMcp.useDownloadInTool(${JSON.stringify(Number(args.id))}, ${JSON.stringify(args.tool)}, ${JSON.stringify(args.selector || '')})`);
      if (r && r.ok) {
        await new Promise(res => setTimeout(res, 220));
        r.statusAfter = await waitForFileLoad(args.tool);
      }
      return jsonText(r, !r.ok);
    }
    case 'downloads_clear':
      return jsonText(await mcpEval(`window.__pdfcMcp.clearDownloads()`));
    case 'pdf_run_tool': {
      const r = await runPanelWorkflow(args);
      return jsonText(r, !r.ok);
    }
    case 'pdf_merge': {
      const controls = {};
      if (args.bookmarks !== undefined) controls['merge-bookmarks'] = args.bookmarks;
      if (args.keepBookmarks !== undefined) controls['merge-keepmarks'] = args.keepBookmarks;
      if (args.blankBetweenOdd !== undefined) controls['merge-blank'] = args.blankBetweenOdd;
      const r = await runPanelWorkflow({
        tool: 'merge',
        files: args.files,
        controls,
        outputPath: args.outputPath,
        outputDir: args.outputDir
      });
      return jsonText(r, !r.ok);
    }
    case 'pdf_split': {
      const mode = args.mode || 'range';
      const controls = { '[name="split-mode"]': mode };
      if (args.range !== undefined) controls['split-range'] = args.range;
      if (args.ranges !== undefined) controls['split-multi'] = args.ranges;
      if (args.every !== undefined) controls['split-every'] = args.every;
      if (args.maxSize !== undefined) controls['split-size'] = args.maxSize;
      if (args.maxSizeUnit !== undefined) controls['split-size-unit'] = args.maxSizeUnit;
      const r = await runPanelWorkflow({
        tool: 'split',
        files: [args.file],
        controls,
        outputPath: args.outputPath,
        outputDir: args.outputDir
      });
      return jsonText(r, !r.ok);
    }
    case 'pdf_compress': {
      const controls = { 'compress-level': args.level || 'medium' };
      if (args.targetValue !== undefined) controls['compress-target'] = args.targetValue;
      if (args.targetUnit !== undefined) controls['compress-target-unit'] = args.targetUnit;
      const r = await runPanelWorkflow({
        tool: 'compress',
        files: args.files,
        controls,
        outputPath: args.outputPath,
        outputDir: args.outputDir
      });
      return jsonText(r, !r.ok);
    }
    case 'pdf_edit_pages': {
      const r = await runPanelWorkflow({
        tool: args.operation,
        files: [args.file],
        controls: args.controls || {},
        outputPath: args.outputPath,
        outputDir: args.outputDir
      });
      return jsonText(r, !r.ok);
    }
    case 'pdf_stamp_annotate': {
      const r = await runPanelWorkflow({
        tool: args.operation,
        files: [args.file],
        controls: args.controls || {},
        secondaryFiles: args.secondaryFiles || [],
        preActions: args.preActions || [],
        outputPath: args.outputPath,
        outputDir: args.outputDir
      });
      return jsonText(r, !r.ok);
    }
    case 'pdf_protect_unlock': {
      const r = await runPanelWorkflow({
        tool: args.operation,
        files: [args.file],
        controls: args.controls || {},
        outputPath: args.outputPath,
        outputDir: args.outputDir
      });
      return jsonText(r, !r.ok);
    }
    case 'pdf_extract': {
      const r = await runPanelWorkflow({
        tool: args.operation,
        files: [args.file],
        controls: args.controls || {},
        outputPath: args.outputPath,
        outputDir: args.outputDir
      });
      return jsonText(r, !r.ok);
    }
    case 'pdf_create': {
      const controls = Object.assign({}, args.controls || {});
      if (args.text !== undefined) {
        if (args.operation === 'txt2pdf') controls['txt2pdf-textarea'] = args.text;
        else if (args.operation === 'html2pdf') controls['h2p-text'] = args.text;
      }
      const r = await runPanelWorkflow({
        tool: args.operation,
        files: args.files || [],
        controls,
        outputPath: args.outputPath,
        outputDir: args.outputDir
      });
      return jsonText(r, !r.ok);
    }
    case 'pdf_inspect_verify': {
      const sec = args.compareWith ? [{ input: 'compare-input-b', files: [args.compareWith] }] : [];
      if (args.operation === 'compare' && !sec.length) {
        throw new Error('operation="compare" requires "compareWith" pointing to a second PDF file.');
      }
      const expectDl = args.expectDownload !== undefined
        ? Boolean(args.expectDownload)
        : (args.action === 'pdfa-check' || args.action === 'std-check' || args.action === 'cm-list' || args.action === 'ix-search' ? false : undefined);
      const r = await runPanelWorkflow({
        tool: args.operation,
        files: args.files,
        secondaryFiles: sec,
        action: args.action || '',
        controls: args.controls || {},
        expectDownload: expectDl,
        outputPath: args.outputPath,
        outputDir: args.outputDir
      });
      return jsonText(r, !r.ok);
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// =============================================================================
// JSON-RPC 2.0 STDIO TRANSPORT
// =============================================================================
async function handleRequest(msg) {
  const { id, method, params } = msg;
  const isNotification = id === undefined || id === null;
  try {
    if (method === 'initialize') {
      const reqVer = params && params.protocolVersion;
      const version = SUPPORTED_VERSIONS.includes(reqVer) ? reqVer : SUPPORTED_VERSIONS[0];
      sendJson({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: version,
          capabilities: {
            tools: { listChanged: false },
            resources: { listChanged: false },
            prompts: { listChanged: false }
          },
          serverInfo: SERVER_INFO
        }
      });
      return;
    }
    if (method === 'notifications/initialized' || method === 'notifications/cancelled') return;
    if (method === 'ping') {
      if (!isNotification) sendJson({ jsonrpc: '2.0', id, result: {} });
      return;
    }
    if (method === 'tools/list') {
      sendJson({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      return;
    }
    if (method === 'tools/call') {
      const toolName = params && params.name;
      const toolArgs = (params && params.arguments) || {};
      try {
        const result = await callTool(toolName, toolArgs);
        sendJson({ jsonrpc: '2.0', id, result });
      } catch (err) {
        sendJson({ jsonrpc: '2.0', id, result: jsonText({ ok: false, error: err && err.message ? err.message : String(err) }, true) });
      }
      return;
    }
    if (method === 'resources/list') {
      sendJson({ jsonrpc: '2.0', id, result: { resources: RESOURCES } });
      return;
    }
    if (method === 'resources/templates/list') {
      sendJson({ jsonrpc: '2.0', id, result: { resourceTemplates: RESOURCE_TEMPLATES } });
      return;
    }
    if (method === 'resources/read') {
      const uri = params && params.uri;
      if (uri === 'pdf://tools') {
        sendJson({ jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(catalog, null, 2) }] } });
        return;
      }
      if (uri === 'pdf://status') {
        const res = await callTool('app_status', { autoLaunch: false });
        sendJson({ jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'application/json', text: res.content[0].text }] } });
        return;
      }
      if (uri === 'pdf://downloads') {
        const dls = session && !session.closed ? await mcpEval(`window.__pdfcMcp.getDownloads()`) : [];
        sendJson({ jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(dls, null, 2) }] } });
        return;
      }
      const m = /^pdf:\/\/tool\/([^/]+)$/.exec(uri || '');
      if (m) {
        const toolId = decodeURIComponent(m[1]);
        const data = (session && !session.closed)
          ? await mcpEval(`window.__pdfcMcp.inspectTool(${JSON.stringify(toolId)})`)
          : (catalog.find(t => t.id === toolId) || { error: `Tool "${toolId}" not found.` });
        sendJson({ jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) }] } });
        return;
      }
      sendJson({ jsonrpc: '2.0', id, error: { code: -32002, message: `Resource not found: ${uri}` } });
      return;
    }
    if (method === 'prompts/list') {
      sendJson({ jsonrpc: '2.0', id, result: { prompts: PROMPTS } });
      return;
    }
    if (method === 'prompts/get') {
      const pname = params && params.name;
      const pargs = (params && params.arguments) || {};
      if (pname === 'process_pdf_pipeline') {
        sendJson({
          jsonrpc: '2.0', id,
          result: {
            description: 'Chain PDF Controller operations via MCP',
            messages: [{
              role: 'user',
              content: { type: 'text', text: `Process "${pargs.inputFile}" in PDF Controller to accomplish: ${pargs.goal}. Use app_list_tools / ui_inspect_tool to verify exact control IDs, chain intermediate outputs via downloads_use_in_tool or saved paths, and verify final console error count is 0.` }
            }]
          }
        });
        return;
      }
      if (pname === 'inspect_and_fix_pdf') {
        sendJson({
          jsonrpc: '2.0', id,
          result: {
            description: 'Audit and repair PDF accessibility/standards',
            messages: [{
              role: 'user',
              content: { type: 'text', text: `Inspect "${pargs.inputFile}" with pdf_inspect_verify using access, pdfa (pdfa-check), and pdfstd (std-check). Summarize all issues and apply safe fixes.` }
            }]
          }
        });
        return;
      }
      if (pname === 'verify_all_app_tools') {
        sendJson({
          jsonrpc: '2.0', id,
          result: {
            description: 'Verify PDF Controller health',
            messages: [{
              role: 'user',
              content: { type: 'text', text: 'Run app_run_self_test, check app_get_console_logs for errors, inspect app_list_tools, and capture a screenshot with app_screenshot.' }
            }]
          }
        });
        return;
      }
      sendJson({ jsonrpc: '2.0', id, error: { code: -32602, message: `Prompt not found: ${pname}` } });
      return;
    }
    if (!isNotification) {
      sendJson({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (err) {
    if (!isNotification) {
      sendJson({ jsonrpc: '2.0', id, error: { code: -32603, message: err && err.message ? err.message : String(err) } });
    }
  }
}

let inBuf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => {
  inBuf += chunk;
  let nl;
  while ((nl = inBuf.indexOf('\n')) >= 0) {
    const line = inBuf.slice(0, nl).trim();
    inBuf = inBuf.slice(nl + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); }
    catch (e) {
      sendJson({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      continue;
    }
    handleRequest(msg);
  }
});

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  await closeSession().catch(() => {});
  process.exit(0);
}
process.stdin.on('end', shutdown);
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
log(`Started ${SERVER_INFO.name} v${SERVER_INFO.version} (${catalog.length} tools cataloged, ${TOOLS.length} MCP tools)`);
