/* Injected ONLY into MCP-controlled browser sessions via CDP Page.addScriptToEvaluateOnNewDocument.
 * Does NOT alter index.html or normal user sessions. */
(function () {
  'use strict';
  if (window.__pdfcMcp) return;

  const MAX_BLOBS = 40;
  const MAX_BLOB_BYTES = 300 * 1024 * 1024;
  const MAX_LOGS = 200;

  const logs = [];
  const blobUrls = new Map(); // url -> { blob, size, time }
  const downloads = []; // { id, name, mime, size, time, tool, blob }
  let dlSeq = 0;
  let logSeq = 0;
  let blobBytes = 0;

  function pushLog(level, args) {
    try {
      const text = Array.from(args).map(a => {
        if (a instanceof Error) return a.stack || a.message || String(a);
        if (typeof a === 'object' && a !== null) {
          try { return JSON.stringify(a); } catch (_) { return String(a); }
        }
        return String(a);
      }).join(' ');
      logs.push({ id: ++logSeq, level, text: text.slice(0, 2000), time: Date.now() });
      if (logs.length > MAX_LOGS) logs.shift();
    } catch (_) {}
  }

  const origError = console.error.bind(console);
  const origWarn = console.warn.bind(console);
  console.error = function () { pushLog('error', arguments); return origError.apply(console, arguments); };
  console.warn = function () { pushLog('warn', arguments); return origWarn.apply(console, arguments); };
  window.addEventListener('error', e => {
    pushLog('pageerror', [e.message || String(e), e.filename ? `(${e.filename}:${e.lineno}:${e.colno})` : '']);
  });
  window.addEventListener('unhandledrejection', e => {
    pushLog('unhandledrejection', [e.reason instanceof Error ? (e.reason.stack || e.reason.message) : String(e.reason)]);
  });

  function activePanelEl() {
    return document.querySelector('.panel.active');
  }
  function activePanelId() {
    const p = activePanelEl();
    return p ? p.id : '';
  }

  function trimBlobs() {
    while (blobUrls.size > MAX_BLOBS || blobBytes > MAX_BLOB_BYTES) {
      const oldest = blobUrls.keys().next().value;
      if (!oldest) break;
      blobBytes -= blobUrls.get(oldest).size;
      blobUrls.delete(oldest);
    }
  }

  const origCreateObjUrl = URL.createObjectURL.bind(URL);
  URL.createObjectURL = function (obj) {
    const url = origCreateObjUrl(obj);
    if (obj instanceof Blob) {
      blobUrls.set(url, { blob: obj, size: obj.size || 0, time: Date.now() });
      blobBytes += obj.size || 0;
      trimBlobs();
    }
    return url;
  };

  function dataUrlToBlob(dataUrl) {
    const comma = dataUrl.indexOf(',');
    if (comma < 0) return null;
    const meta = dataUrl.slice(5, comma);
    const mime = (meta.split(';')[0]) || 'application/octet-stream';
    const isB64 = /;base64/i.test(meta);
    const body = dataUrl.slice(comma + 1);
    if (isB64) {
      const bin = atob(body);
      const u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return new Blob([u], { type: mime });
    }
    return new Blob([decodeURIComponent(body)], { type: mime });
  }

  const origAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    const isDl = this.hasAttribute('download');
    if (isDl) {
      try {
        const href = this.getAttribute('href') || this.href || '';
        const name = this.getAttribute('download') || 'download';
        let blob = null;
        if (href.startsWith('blob:') && blobUrls.has(href)) {
          blob = blobUrls.get(href).blob;
        } else if (href.startsWith('data:')) {
          blob = dataUrlToBlob(href);
        }
        if (blob) {
          downloads.push({
            id: ++dlSeq,
            name,
            mime: blob.type || 'application/octet-stream',
            size: blob.size || 0,
            time: Date.now(),
            tool: activePanelId(),
            blob
          });
          while (downloads.length > MAX_BLOBS) downloads.shift();
          // Suppress duplicate OS download dialogs when controlled via MCP
          if (window.__pdfcMcpSuppressDownload !== false) return;
        }
      } catch (err) {
        pushLog('error', ['MCP download capture failed:', err]);
      }
    }
    return origAnchorClick.apply(this, arguments);
  };

  function isVisible(el) {
    if (!el || el.hidden) return false;
    const cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
    return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  }

  function labelFor(el, panel) {
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label').trim();
    if (el.id) {
      const lb = (panel || document).querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lb) return lb.textContent.replace(/\s+/g, ' ').trim();
    }
    const wrap = el.closest('label');
    if (wrap) return wrap.textContent.replace(/\s+/g, ' ').trim();
    return el.placeholder || el.title || el.name || '';
  }

  function resolveEl(target, scope) {
    if (!target) return null;
    const s = String(target).trim();
    if (!s) return null;
    const root = scope || document;
    // Try bare ID first
    if (/^[A-Za-z_][A-Za-z0-9_-]*$/.test(s)) {
      const byId = document.getElementById(s);
      if (byId) return byId;
    }
    try { return root.querySelector(s) || document.querySelector(s); } catch (_) { return null; }
  }

  function closeOverlays() {
    ['cp-back', 'th-back', 'pf-back', 'tg-back'].forEach(id => {
      const el = document.getElementById(id);
      if (el && el.classList.contains('open')) el.classList.remove('open');
    });
    const dl = document.getElementById('dl-panel');
    if (dl && !dl.hidden) dl.hidden = true;
    const pk = document.getElementById('pk-sheet');
    if (pk && !pk.hidden) pk.hidden = true;
  }

  function getStatusText(panelId) {
    const p = panelId ? document.getElementById(panelId) : activePanelEl();
    if (!p) return { status: '', tone: '', hint: '', busy: false, progress: null };
    const explicit = Array.from(p.querySelectorAll('[id$="-status"]'));
    const generic = Array.from(p.querySelectorAll('.status')).filter(el => !/-(filename|file-name)$/.test(el.id || ''));
    const dropNotes = Array.from(p.querySelectorAll('.drop-note.show')).filter(el => el.textContent.trim());
    const all = explicit.concat(generic);
    // Prefer visible explicit status element with text, then visible drop-note error/warning, then empty status
    let best = explicit.find(el => isVisible(el) && el.textContent.trim())
      || generic.find(el => isVisible(el) && el.textContent.trim())
      || dropNotes.find(el => isVisible(el) && el.classList.contains('err'))
      || dropNotes.find(el => isVisible(el))
      || explicit.find(el => isVisible(el))
      || all.find(el => el.textContent.trim())
      || all[0];
    const status = best ? best.textContent.replace(/\s+/g, ' ').trim() : '';
    const tone = best ? (best.classList.contains('err') ? 'err' : best.classList.contains('ok') ? 'ok' : best.classList.contains('warn') ? 'warn' : '') : '';
    const hintEl = Array.from(p.querySelectorAll('.hint')).find(el => isVisible(el) && el.textContent.trim());
    const busy = !!p.querySelector('button.busy');
    const prog = Array.from(p.querySelectorAll('progress')).find(el => isVisible(el));
    return {
      status,
      tone,
      statusId: best ? best.id : '',
      hint: hintEl ? hintEl.textContent.replace(/\s+/g, ' ').trim() : '',
      busy,
      progress: prog ? { value: prog.value, max: prog.max } : null
    };
  }

  function openTool(panelId) {
    closeOverlays();
    const panel = document.getElementById(panelId);
    if (!panel) return { ok: false, error: `Tool panel "${panelId}" not found (it may be hidden by js/core/hidden-tools.js).` };
    const tab = document.querySelector(`#tabs [data-panel="${CSS.escape(panelId)}"]`);
    if (tab) {
      if (!(window.__amiyoOpenTool && window.__amiyoOpenTool(panelId))) tab.click();
    } else {
      return { ok: false, error: `Tab for "${panelId}" is not active in the DOM (likely hidden in js/core/hidden-tools.js).` };
    }
    const active = activePanelId() === panelId;
    return { ok: active, activeTool: activePanelId(), panelId };
  }

  function listTools() {
    return Array.from(document.querySelectorAll('#tabs [data-panel]')).map(b => {
      const id = b.dataset.panel;
      const p = document.getElementById(id);
      return {
        id,
        tabId: b.id,
        label: b.textContent.replace(/\s+/g, ' ').trim(),
        category: b.dataset.category || b.dataset.cat || '',
        active: b.getAttribute('aria-selected') === 'true',
        hidden: !p || p.style.display === 'none'
      };
    });
  }

  function inspectTool(panelId) {
    const p = panelId ? document.getElementById(panelId) : activePanelEl();
    if (!p) return { ok: false, error: `Panel "${panelId || '(active)'}" not found.` };
    const fileInputs = Array.from(p.querySelectorAll('input[type="file"]')).map(el => ({
      id: el.id,
      accept: el.accept || '',
      multiple: !!el.multiple,
      disabled: !!el.disabled,
      label: labelFor(el, p)
    }));
    const controls = Array.from(p.querySelectorAll('input, select, textarea'))
      .filter(el => el.type !== 'file')
      .map(el => {
        const item = {
          tag: el.tagName.toLowerCase(),
          id: el.id || '',
          name: el.name || '',
          type: el.type || el.tagName.toLowerCase(),
          label: labelFor(el, p).slice(0, 120),
          disabled: !!el.disabled,
          visible: isVisible(el)
        };
        if (el.type === 'checkbox' || el.type === 'radio') {
          item.checked = !!el.checked;
          item.value = el.value;
        } else if (el.tagName === 'SELECT') {
          item.value = el.value;
          item.options = Array.from(el.options).map(o => ({ value: o.value, text: o.textContent.trim() }));
        } else {
          item.value = el.type === 'password' ? (el.value ? '[SET]' : '') : String(el.value || '').slice(0, 300);
          if (el.min) item.min = el.min;
          if (el.max) item.max = el.max;
          if (el.step) item.step = el.step;
        }
        return item;
      });
    const buttons = Array.from(p.querySelectorAll('button')).map(b => ({
      id: b.id || '',
      text: b.textContent.replace(/\s+/g, ' ').trim().slice(0, 80),
      ariaLabel: b.getAttribute('aria-label') || '',
      disabled: !!b.disabled,
      busy: b.classList.contains('busy'),
      visible: isVisible(b)
    }));
    const canvases = Array.from(p.querySelectorAll('canvas')).map(c => {
      const r = c.getBoundingClientRect();
      return { id: c.id || '', width: c.width, height: c.height, rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, visible: isVisible(c) };
    });
    const filenames = Array.from(p.querySelectorAll('[id$="-filename"], [id$="-file-name"]')).map(el => ({ id: el.id, text: el.textContent.trim() })).filter(x => x.text);
    const reports = Array.from(p.querySelectorAll('[id$="-report"], [id$="-out"], [id$="-testout"], [id$="-summary"], [id$="-list"], [id$="-results"], [id$="-res"], [id$="-diff"]'))
      .filter(el => isVisible(el) && ((el.value !== undefined ? String(el.value) : el.textContent) || '').trim())
      .map(el => ({ id: el.id, text: ((el.value !== undefined ? String(el.value) : el.textContent) || '').replace(/\s+/g, ' ').trim().slice(0, 1500) }));

    return {
      ok: true,
      id: p.id,
      active: p.classList.contains('active'),
      title: (p.querySelector('h2, h3') || {}).textContent?.replace(/\s+/g, ' ').trim() || p.id,
      filenames,
      fileInputs,
      controls,
      buttons,
      canvases,
      reports,
      ...getStatusText(p.id)
    };
  }

  function setOneControl(target, value, scope) {
    const root = scope || activePanelEl() || document;
    // Radio group by name or selector
    if (String(target).startsWith('[name=') || String(target).startsWith('input[name=')) {
      const radios = Array.from(root.querySelectorAll(target));
      if (radios.length && radios[0].type === 'radio') {
        const match = radios.find(r => r.value === String(value) || labelFor(r, root).toLowerCase() === String(value).toLowerCase());
        if (!match) return { ok: false, target, error: `No radio option matching "${value}". Available: ${radios.map(r => r.value).join(', ')}` };
        if (!match.checked) {
          match.checked = true;
          match.dispatchEvent(new Event('input', { bubbles: true }));
          match.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return { ok: true, target, id: match.id, value: match.value, checked: true };
      }
    }
    const el = resolveEl(target, root);
    if (!el) return { ok: false, target, error: `Control "${target}" not found.` };
    const tag = el.tagName.toLowerCase();
    if (el.type === 'checkbox') {
      const want = Boolean(value);
      if (el.checked !== want) {
        el.checked = want;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return { ok: true, target, id: el.id, checked: el.checked };
    }
    if (el.type === 'radio') {
      // If target is a radio element and value is a string matching another radio in same name group, switch to that one
      if (typeof value === 'string' && el.name && value !== el.value) {
        const match = Array.from(document.querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`))
          .find(r => r.value === value || labelFor(r, root).toLowerCase() === value.toLowerCase());
        if (match) {
          match.checked = true;
          match.dispatchEvent(new Event('input', { bubbles: true }));
          match.dispatchEvent(new Event('change', { bubbles: true }));
          return { ok: true, target, id: match.id, value: match.value, checked: true };
        }
      }
      el.checked = true;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, target, id: el.id, value: el.value, checked: true };
    }
    if (tag === 'select') {
      const str = String(value);
      let opt = Array.from(el.options).find(o => o.value === str);
      if (!opt) opt = Array.from(el.options).find(o => o.textContent.trim().toLowerCase() === str.toLowerCase());
      if (!opt) return { ok: false, target, error: `Option "${str}" not found. Available: ${Array.from(el.options).map(o => o.value + '(' + o.textContent.trim() + ')').join(', ')}` };
      el.value = opt.value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, target, id: el.id, value: el.value };
    }
    const proto = tag === 'textarea' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, String(value));
    else el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true, target, id: el.id, value: el.type === 'password' ? '[SET]' : el.value };
  }

  function setControls(controls, panelId) {
    const scope = panelId ? document.getElementById(panelId) : activePanelEl();
    if (Array.isArray(controls)) {
      return controls.map(c => setOneControl(c.target || c.id || c.selector, c.value, scope));
    }
    return Object.entries(controls || {}).map(([k, v]) => setOneControl(k, v, scope));
  }

  let remembered = [];
  function rememberControls(controls, panelId) {
    const scope = document.getElementById(panelId), keys = Array.isArray(controls) ? controls.map(c => c.target || c.id || c.selector) : Object.keys(controls || {});
    remembered = keys.flatMap(k => { const e = resolveEl(k, scope); if (!e || e.type === 'file') return []; return (e.type === 'radio' && e.name ? [...document.querySelectorAll('input[type=radio]')].filter(x => x.name === e.name) : [e]).map(x => ({ x, v: x.value, c: x.checked })); });
    return remembered.length;
  }
  function restoreControls() {
    remembered.forEach(({ x, v, c }) => {
      const box = x.type === 'checkbox' || x.type === 'radio';
      if (box ? x.checked === c : x.value === v) return;
      if (box) x.checked = c; else x.value = v;
      if (x.type !== 'radio' || c) { x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); }
    });
    remembered = [];
  }

  function click(target, panelId) {
    const scope = panelId ? document.getElementById(panelId) : activePanelEl();
    let el = resolveEl(target, scope);
    if (!el && scope) {
      // Allow matching button by visible text inside panel
      const needle = String(target).trim().toLowerCase();
      el = Array.from(scope.querySelectorAll('button')).find(b => b.textContent.replace(/\s+/g, ' ').trim().toLowerCase().includes(needle));
    }
    if (!el) return { ok: false, error: `Element "${target}" not found.` };
    if (el.disabled) return { ok: false, error: `Element "${target}" (${el.id || el.textContent.trim()}) is disabled.`, status: getStatusText(panelId) };
    try { el.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'nearest' }); } catch (_) {}
    el.click();
    return { ok: true, id: el.id || '', text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) };
  }

  function cancelJob() {
    const cancelBtn = Array.from(document.querySelectorAll('button.cancel-btn')).find(isVisible);
    if (cancelBtn) { cancelBtn.click(); return { ok: true, via: 'button' }; }
    if (window.__cancelActive) { window.__cancelActive.cancelled = true; return { ok: true, via: 'flag' }; }
    return { ok: false, error: 'No active job to cancel.' };
  }

  function getStatus() {
    const tools = listTools();
    return {
      url: location.href,
      title: document.title,
      activeTool: activePanelId(),
      theme: document.documentElement.dataset.theme || (document.body.classList.contains('dark') ? 'dark' : 'light'),
      layout: typeof window.__amiyoLayout === 'function' ? window.__amiyoLayout() : 'unknown',
      toolCount: tools.length,
      libs: {
        PDFLib: !!window.PDFLib,
        pdfjsLib: !!window.pdfjsLib,
        JSZip: !!window.JSZip,
        mammoth: !!window.mammoth,
        XLSX: !!window.XLSX,
        Tesseract: !!window.Tesseract
      },
      busy: !!document.querySelector('button.busy'),
      downloadsCount: downloads.length,
      consoleErrorCount: logs.filter(l => l.level === 'error' || l.level === 'pageerror' || l.level === 'unhandledrejection').length,
      ...getStatusText(activePanelId())
    };
  }

  function getDownloads() {
    return downloads.map(d => ({ id: d.id, name: d.name, mime: d.mime, size: d.size, time: d.time, tool: d.tool }));
  }

  async function readDownloadChunk(id, offset, length) {
    const d = downloads.find(x => x.id === id);
    if (!d) return { ok: false, error: `Download id ${id} not found.` };
    const start = offset || 0;
    const end = Math.min(d.blob.size, start + (length || 4 * 1024 * 1024));
    const buf = new Uint8Array(await d.blob.slice(start, end).arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 8192) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
    return { ok: true, id: d.id, name: d.name, mime: d.mime, total: d.blob.size, offset: start, end, base64: btoa(bin) };
  }

  function clearDownloads() {
    downloads.length = 0;
    blobUrls.clear();
    blobBytes = 0;
    return { ok: true };
  }

  async function useDownloadInTool(downloadId, targetPanelId, selector) {
    const d = downloads.find(x => x.id === downloadId);
    if (!d) return { ok: false, error: `Download id ${downloadId} not found.` };
    const file = new File([d.blob], d.name, { type: d.mime || 'application/octet-stream' });
    const open = openTool(targetPanelId);
    if (!open.ok) return open;
    if (!selector && typeof window.__amiyoUseIn === 'function') {
      try {
        window.__amiyoUseIn(targetPanelId, file);
        return { ok: true, downloadId, name: d.name, targetPanelId, via: '__amiyoUseIn' };
      } catch (_) {}
    }
    const panel = document.getElementById(targetPanelId);
    const sel = selector ? (/^[A-Za-z_][A-Za-z0-9_-]*$/.test(selector) ? '#' + selector : selector) : 'input[type="file"]';
    const inp = (panel && panel.querySelector(sel)) || document.querySelector(sel);
    if (!inp) return { ok: false, error: `File input "${sel}" not found in "${targetPanelId}".` };
    const dt = new DataTransfer();
    dt.items.add(file);
    inp.files = dt.files;
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true, downloadId, name: d.name, targetPanelId, selector: sel, via: 'DataTransfer' };
  }

  function getPreferences() {
    try { return JSON.parse(localStorage.getItem('amiyo_pdf_prefs') || '{}'); } catch (_) { return {}; }
  }
  function setPreferences(prefs) {
    const cur = getPreferences();
    const next = Object.assign({ prefix: '', suffix: '', date: false, compress: '', redact: '' }, cur, prefs || {});
    try { localStorage.setItem('amiyo_pdf_prefs', JSON.stringify(next)); } catch (_) {}
    [['compress-level', next.compress], ['redact-quality', next.redact]].forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el && val && Array.from(el.options).some(o => o.value === val)) el.value = val;
    });
    return { ok: true, preferences: next };
  }
  function getHistory() {
    try { return JSON.parse(localStorage.getItem('amiyo_pdf_history') || '[]'); } catch (_) { return []; }
  }
  function clearHistory() {
    try { localStorage.removeItem('amiyo_pdf_history'); } catch (_) {}
    return { ok: true };
  }
  function toggleFavorite(panelId) {
    const KEY = 'amiyo_pdf_favs';
    let favs = [];
    try { favs = JSON.parse(localStorage.getItem(KEY) || '[]'); if (!Array.isArray(favs)) favs = []; } catch (_) {}
    const i = favs.indexOf(panelId);
    const added = i < 0;
    if (added) favs.unshift(panelId); else favs.splice(i, 1);
    try { localStorage.setItem(KEY, JSON.stringify(favs)); } catch (_) {}
    return { ok: true, panelId, favorite: added, favorites: favs };
  }
  function setTheme(mode) {
    const btn = document.getElementById('theme-toggle');
    if (!btn) return { ok: false, error: 'Theme toggle not found.' };
    const isDark = document.documentElement.dataset.theme === 'dark';
    if (mode === 'toggle' || (mode === 'dark' && !isDark) || (mode === 'light' && isDark)) btn.click();
    return { ok: true, theme: document.documentElement.dataset.theme || 'light' };
  }
  function setLayout(mode) {
    if (typeof window.__amiyoSetLayout !== 'function') return { ok: false, error: 'Layout API unavailable.' };
    window.__amiyoSetLayout(mode === 'classic' ? 'classic' : 'app');
    return { ok: true, layout: window.__amiyoLayout ? window.__amiyoLayout() : mode };
  }
  async function runSelfTest() {
    const btn = document.getElementById('pf-stbtn');
    if (!btn) return { ok: false, error: 'Self-test button not found.' };
    btn.click();
    const out = document.getElementById('pf-st');
    const deadline = Date.now() + 20000;
    while (btn.disabled && Date.now() < deadline) {
      await new Promise(r => setTimeout(r, 100));
    }
    const lines = out ? Array.from(out.children).map(el => ({ ok: !el.classList.contains('bad'), text: el.textContent.trim() })) : [];
    const failed = lines.filter(l => !l.ok);
    return { ok: failed.length === 0, total: lines.length, failed: failed.length, lines };
  }
  function searchTools(query) {
    const q = String(query || '').trim();
    const tools = listTools();
    if (!q) return tools;
    if (window.__amiyoSearch && typeof window.__amiyoSearch.find === 'function') {
      const items = tools.map(t => ({ id: t.id, name: t.label, cat: t.category, desc: '' }));
      const byId = new Map(tools.map(t => [t.id, t]));
      const res = window.__amiyoSearch.find(q, items);
      return (res.list || []).map(it => byId.get(it.id)).filter(Boolean);
    }
    const ql = q.toLowerCase();
    return tools.filter(t => {
      const hay = (t.id + ' ' + t.label + ' ' + t.category).toLowerCase();
      return ql.split(/\s+/).every(tok => hay.includes(tok));
    });
  }
  function getLogs(levelFilter, sinceId) {
    let out = logs;
    if (levelFilter) out = out.filter(l => l.level === levelFilter);
    if (sinceId !== undefined && sinceId !== null && sinceId !== '') {
      const s = Number(sinceId);
      out = out.filter(l => l.id > s);
    }
    return out.slice();
  }
  function getLastLogId() { return logSeq; }
  function clearLogs() { logs.length = 0; return { ok: true }; }

  async function getCanvasRect(selector, panelId, points) {
    const scope = panelId ? document.getElementById(panelId) : activePanelEl();
    const el = resolveEl(selector, scope);
    if (!el) return { ok: false, error: `Canvas/element "${selector}" not found.` };
    // Start by aligning the top edge (not center) so tall PDF canvases don't push y=0 above the viewport
    try { el.scrollIntoView({ behavior: 'instant', block: 'start', inline: 'nearest' }); } catch (_) {}
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    let r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return { ok: false, error: `Canvas/element "${selector}" has zero size (is a file loaded?).` };
    if (Array.isArray(points) && points.length) {
      let minX = 1, maxX = 0, minY = 1, maxY = 0;
      for (const pt of points) {
        const px = Math.max(0, Math.min(1, Number(pt.x) || 0));
        const py = Math.max(0, Math.min(1, Number(pt.y) || 0));
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;
      const tx = r.left + midX * r.width;
      const ty = r.top + midY * r.height;
      const dx = (tx < 24 || tx > window.innerWidth - 24) ? (tx - window.innerWidth / 2) : 0;
      const dy = (ty < 24 || ty > window.innerHeight - 24) ? (ty - window.innerHeight / 2) : 0;
      if (dx || dy) {
        window.scrollBy({ left: dx, top: dy, behavior: 'instant' });
        await new Promise(r2 => requestAnimationFrame(() => requestAnimationFrame(r2)));
        r = el.getBoundingClientRect();
      }
    }
    const probeX = Array.isArray(points) && points.length ? (r.left + Math.max(0, Math.min(1, points[0].x)) * r.width) : (r.left + r.width / 2);
    const probeY = Array.isArray(points) && points.length ? (r.top + Math.max(0, Math.min(1, points[0].y)) * r.height) : (r.top + r.height / 2);
    const hit = document.elementFromPoint(probeX, probeY);
    const inTarget = !!(hit && (hit === el || el.contains(hit) || hit.contains(el)));
    return {
      ok: true,
      x: r.left,
      y: r.top,
      width: r.width,
      height: r.height,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      startInViewport: probeX >= 0 && probeX <= window.innerWidth && probeY >= 0 && probeY <= window.innerHeight,
      hitMatches: inTarget,
      hitTag: hit ? (hit.tagName.toLowerCase() + (hit.id ? '#' + hit.id : '')) : ''
    };
  }

  window.__pdfcMcp = {
    rememberControls, restoreControls,
    getStatus,
    getStatusText,
    listTools,
    searchTools,
    openTool,
    inspectTool,
    setControls,
    setOneControl,
    click,
    cancelJob,
    getDownloads,
    readDownloadChunk,
    clearDownloads,
    useDownloadInTool,
    getPreferences,
    setPreferences,
    getHistory,
    clearHistory,
    toggleFavorite,
    setTheme,
    setLayout,
    runSelfTest,
    getLogs,
    getLastLogId,
    clearLogs,
    getCanvasRect,
    closeOverlays
  };
})();
