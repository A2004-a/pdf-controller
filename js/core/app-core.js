/* PDF Controller — Core App Runtime, Theme, Tabs, File Checks, Busy/Cancel & Shared Helpers */
(function(){
// ---------- theme toggle (light by default, your choice is remembered) ----------
const themeBtn = document.getElementById('theme-toggle');
const THEME_KEY = 'amiyo_pdf_theme';
function savedTheme(){
  try{ const v = localStorage.getItem(THEME_KEY); return (v === 'dark' || v === 'light') ? v : null; }
  catch(e){ return null; }
}
function applyTheme(mode){
  const isDark = mode === 'dark';
  if(isDark) document.documentElement.setAttribute('data-theme','dark');
  else document.documentElement.removeAttribute('data-theme');
  if(themeBtn){
    themeBtn.textContent = isDark ? 'Light mode' : 'Dark mode';   /* the label names what the button does, so no aria-pressed */
  }
  const tc = document.querySelector('meta[name="theme-color"]');       /* phone browser bar follows the theme */
  if(tc) tc.setAttribute('content', isDark ? '#12161f' : '#f4f7f6');
  const cs = document.querySelector('meta[name="color-scheme"]');      /* native scrollbars & form controls stay in sync */
  if(cs) cs.setAttribute('content', isDark ? 'dark' : 'light');
}
applyTheme(savedTheme() || 'light');
if(themeBtn){
  themeBtn.addEventListener('click', ()=>{
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try{ localStorage.setItem(THEME_KEY, next); }catch(e){}
  });
}

// ---------- tab switching & category filtering ----------
const tabButtons = Array.from(document.querySelectorAll('#tabs button'));
function activateTab(btn){
  if(!btn) return;
  /* Step 89: only change what is different (before: all 55 tabs and every panel were rewritten on each switch, waking 4 watchers 55 times) */
  tabButtons.forEach(b=>{
    const on = b === btn;
    if(b.classList.contains('active') !== on) b.classList.toggle('active', on);
    const sel = on ? 'true' : 'false';
    if(b.getAttribute('aria-selected') !== sel) b.setAttribute('aria-selected', sel);
    const ti = on ? 0 : -1; if(b.tabIndex !== ti) b.tabIndex = ti;
  });
  document.querySelectorAll('.panel.active').forEach(p=>{ if(p.id !== btn.dataset.panel) p.classList.remove('active'); });
  const panel = document.getElementById(btn.dataset.panel);
  if(panel) panel.classList.add('active');
  const nav = document.getElementById('tabs');
  if(nav && nav.scrollWidth > nav.clientWidth + 2){
    const r = btn.getBoundingClientRect(), nr = nav.getBoundingClientRect();
    nav.scrollLeft += (r.left + r.width/2) - (nr.left + nr.width/2);
  }
}
tabButtons.forEach((btn, i)=>{
  btn.addEventListener('click', ()=> activateTab(btn));
  btn.addEventListener('keydown', e=>{
    if(e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End'){
      e.preventDefault();
      const visible = tabButtons.filter(b => !b.classList.contains('hidden-by-cat'));
      const curIdx = visible.indexOf(btn);
      if(curIdx >= 0){
        const next = e.key === 'Home' ? visible[0]
                   : e.key === 'End' ? visible[visible.length - 1]
                   : visible[(curIdx + (e.key === 'ArrowRight' ? 1 : -1) + visible.length) % visible.length];
        next.focus();
        activateTab(next);
      }
    }
  });
});

const catPills = Array.from(document.querySelectorAll('.cat-pill'));
// counts always match the real number of tools
catPills.forEach(p=>{
  const n = p.dataset.cat === 'all' ? tabButtons.length : tabButtons.filter(b=>b.dataset.category === p.dataset.cat).length;
  p.textContent = p.textContent.replace(/\s*\(\d+\)\s*$/,'') + ' (' + n + ')';
});
tabButtons.forEach(b=>{ b.tabIndex = b.classList.contains('active') ? 0 : -1; });
catPills.forEach(pill => {
  pill.addEventListener('click', () => {
    catPills.forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    const cat = pill.dataset.cat;
    tabButtons.forEach(btn => {
      if(cat === 'all' || btn.dataset.category === cat){
        btn.classList.remove('hidden-by-cat');
      } else {
        btn.classList.add('hidden-by-cat');
      }
    });
    const activeBtn = tabButtons.find(b => b.classList.contains('active'));
    if(activeBtn && activeBtn.classList.contains('hidden-by-cat')){
      const firstVisible = tabButtons.find(b => !b.classList.contains('hidden-by-cat'));
      if(firstVisible) activateTab(firstVisible);
    }
  });
});

// open the right tool when the #hash changes (back/forward, shared links)
window.addEventListener('hashchange', ()=>{
  const target = tabButtons.find(b => b.dataset.panel === (location.hash || '').slice(1));
  if(!target) return;
  const all = catPills.find(p => p.dataset.cat === 'all');
  if(target.classList.contains('hidden-by-cat') && all) all.click();
  activateTab(target);
});

// ---------- library availability check ----------
/* Step 44: if only the page viewer (pdf.js) is missing, the pdf-lib tools still work offline.
   A stand-in makes anything that needs pdf.js fail with a clear message instead of locking the whole app. */
let pdfjsMissing = false;
if (typeof pdfjsLib === 'undefined' && typeof PDFLib !== 'undefined' && typeof JSZip !== 'undefined'){
  pdfjsMissing = true;
  const offlineErr = function(){ return new Error('The page viewer (pdf.js) could not be loaded, so this step needs an internet connection. Reconnect and press Try again.'); };
  window.pdfjsLib = {
    GlobalWorkerOptions: {},
    getDocument: function(src){
      /* page count comes from pdf-lib, so tools that only need the count keep working; drawing or reading pages fails with a clear message */
      const data = src && (src.data || src);
      const pr = PDFLib.PDFDocument.load(data, { updateMetadata: false }).then(function(d){
        return { numPages: d.getPageCount(), destroy: function(){}, cleanup: function(){},
                 getPage: function(){ return Promise.reject(offlineErr()); },
                 getMetadata: function(){ return Promise.reject(offlineErr()); } };
      });
      pr.catch(function(){});
      return { promise: pr, destroy: function(){} };
    }
  };
}
const missing = [];
if (typeof PDFLib === 'undefined') missing.push('pdf-lib');
if (typeof pdfjsLib === 'undefined') missing.push('pdf.js');
if (typeof JSZip === 'undefined') missing.push('JSZip');
if (missing.length || pdfjsMissing){
  const banner = document.getElementById('lib-banner');
  if(banner){
    banner.style.display = 'block';
    banner.textContent = missing.length
      ? 'Could not load: ' + missing.join(', ') + '. Check your internet connection — the tools below need these to run. '
      : 'Offline mode: the page viewer could not be loaded. Merge, Split, Rotate, Repair, Watermark, Metadata, Header/Footer, Page Numbers, Unlock, Text → PDF and Images → PDF still work. Previews, Organize, Crop, Compress, Protect, conversions and OCR need a connection. ';
    const rt = document.createElement('button'); rt.type = 'button'; rt.className = 'rc-btn'; rt.textContent = '↻ Try again';
    rt.addEventListener('click', () => location.reload()); banner.appendChild(rt);
  }
}
if (missing.length){
  window.__pdfcMissing = true;
  document.querySelectorAll('.go').forEach(b => b.disabled = true);
  return;
}

window.PDFDocument = PDFLib.PDFDocument;
window.__pdfcMissing = false;

// ---------- general helpers ----------
function setStatus(id, msg, cls){
  const el = document.getElementById(id);
  if(!el) return;
  el.textContent = msg;
  el.className = 'status' + (cls ? ' ' + cls : '');
  el.setAttribute('aria-live', cls === 'err' ? 'assertive' : 'polite');
}
/* Step 14: tidy file names, result card with sizes */
function smartFileName(name){
  let n = String(name || 'download').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').trim().replace(/^\.+/, '');
  const dot = n.lastIndexOf('.');
  let base = dot > 0 ? n.slice(0, dot) : n;
  const ext = dot > 0 ? n.slice(dot) : '';
  base = base.trim();
  if(base.length > 100) base = base.slice(0, 100).trim();
  if(!base) base = 'download';
  // generic names get a date so repeated downloads don't pile up as "merged (3).pdf"
  if(/^(merged|images|document|pdf-controller-batch|pdf-controller-batch-merged)$/i.test(base)){
    const d = new Date(), p = x => String(x).padStart(2, '0');
    base += '-' + d.getFullYear() + '-' + p(d.getMonth()+1) + '-' + p(d.getDate());
  }
  try{ if(window.__amiyoPrefName) base = window.__amiyoPrefName(base); }catch(e){}
  return base + ext;
}

window.setStatus = setStatus;
window.smartFileName = smartFileName;
window.applyTheme = applyTheme;
window.activateTab = activateTab;
window.savedTheme = savedTheme;
window.themeBtn = themeBtn;
window.tabButtons = tabButtons;
window.catPills = catPills;
})();

(function(){
  if(window.__pdfcMissing) return;
/* Step 13: cancellable jobs + live progress labels */
class CancelError extends Error{ constructor(){ super('Cancelled'); this.name = 'CancelError'; } }
function findProgress(btn){
  const byId = btn.id ? document.getElementById(btn.id.replace(/-go$/, '-progress')) : null;
  if(byId) return byId;
  const panel = btn.closest('.panel');
  return panel ? panel.querySelector('progress') : null;
}
function findStatus(btn){
  const byId = btn.id ? document.getElementById(btn.id.replace(/-go$/, '-status')) : null;
  if(byId) return byId;
  const panel = btn.closest('.panel');
  return panel ? panel.querySelector('.status') : null;
}
function withBusy(btn, label, fn){
  if(!btn) return;
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'cancel-btn';
  cancelBtn.textContent = '✕ Cancel';
  cancelBtn.hidden = true;
  cancelBtn.setAttribute('aria-label', 'Cancel this job');
  btn.insertAdjacentElement('afterend', cancelBtn);
  let token = null;
  function requestCancel(){
    if(!token || token.cancelled) return;
    token.cancelled = true;
    cancelBtn.disabled = true;
    cancelBtn.textContent = 'Cancelling…';
    const st = findStatus(btn);
    if(st){ st.textContent = 'Cancelling… finishing the current page.'; st.className = 'status'; }
  }
  cancelBtn.addEventListener('click', requestCancel);
  btn.__requestCancel = requestCancel;
  btn.addEventListener('click', async ()=>{
    if(btn.classList.contains('busy')) return;
    const original = btn.textContent;
    const prog = findProgress(btn);
    clearResult(findStatus(btn));
    token = { cancelled:false, start:Date.now(), requestCancel };
    window.__cancelActive = token;
    if(prog) prog.__token = token;
    btn.classList.add('busy');
    btn.disabled = true;
    btn.textContent = label;
    cancelBtn.disabled = false;
    cancelBtn.textContent = '✕ Cancel';
    cancelBtn.hidden = false;
    try{
      await fn();
    } catch(e){
      if(!(e && e.name === 'CancelError')) throw e;
    } finally {
      const wasCancelled = token.cancelled;
      btn.classList.remove('busy');
      btn.disabled = false;
      btn.textContent = original;
      cancelBtn.hidden = true;
      if(prog){
        prog.__token = null;
        if(wasCancelled){ prog.value = 0; prog.style.display = 'none'; }
      }
      if(wasCancelled){
        const st = findStatus(btn);
        if(st){ st.textContent = 'Cancelled — nothing was saved.'; st.className = 'status'; }
      }
      if(window.__cancelActive === token) window.__cancelActive = null;
      token = null;
    }
  });
}
// stop a running job: Esc key (when no dialog/overlay is open)
document.addEventListener('keydown', e=>{
  if(e.key !== 'Escape' || !window.__cancelActive) return;
  const openOverlay = ['cp-back','th-back','pf-back','tg-back','pk-sheet'].some(id=>{
    const el = document.getElementById(id); return el && el.classList.contains('open');
  });
  const dlPanel = document.getElementById('dl-panel');
  if(openOverlay || (dlPanel && !dlPanel.hidden)) return;
  window.__cancelActive.requestCancel();
});
// every progress bar: cancel-aware value setter + "3 / 12 · 25% · ~9s left" label
(function(){
  const desc = Object.getOwnPropertyDescriptor(HTMLProgressElement.prototype, 'value');
  if(!desc || !desc.set) return;
  document.querySelectorAll('progress').forEach(prog=>{
    Object.defineProperty(prog, 'value', {
      configurable:true,
      get(){ return desc.get.call(this); },
      set(v){
        const t = this.__token;
        if(t && t.cancelled && Number(v) > desc.get.call(this)) throw new CancelError();
        desc.set.call(this, v);
      }
    });
    prog.setAttribute('aria-label', 'Progress');
    const lab = document.createElement('div');
    lab.className = 'prog-label';
    prog.insertAdjacentElement('afterend', lab);
    let t0 = 0;
    function update(){
      const shown = prog.style.display && prog.style.display !== 'none';
      const max = prog.max || 0, val = desc.get.call(prog) || 0;
      if(!shown || !max){ lab.className = 'prog-label'; lab.textContent = ''; t0 = 0; return; }
      if(val === 0 || !t0) t0 = Date.now();
      const pct = Math.min(100, Math.round(val / max * 100));
      let text = val === 0 ? 'Starting…' : (val + ' / ' + max + ' · ' + pct + '%');
      if(val > 0 && val < max){
        const eta = (Date.now() - t0) / val * (max - val) / 1000;
        if(eta >= 3) text += ' · ~' + (eta >= 90 ? Math.round(eta/60) + ' min' : Math.round(eta) + 's') + ' left';
      }
      lab.textContent = text;
      lab.className = 'prog-label show';
    }
    new MutationObserver(update).observe(prog, { attributes:true, attributeFilter:['value','max','style'] });
  });
})();
function isPdfFile(f){
  return f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
}
function isImageFile(f){
  return /^image\/(png|jpe?g|webp|bmp|gif|svg\+xml)/i.test(f.type) ||
         /\.(png|jpe?g|webp|bmp|gif|svg)$/i.test(f.name);
}
function friendlyError(err){
  const msg = (err && err.message) ? err.message : String(err || '');
  const name = (err && err.name) ? err.name : '';
  if(name === 'CancelError') return 'Cancelled.';
  if(name === 'ProtectedPdfError') return msg;
  if(/password|encrypt/i.test(msg) || name === 'PasswordException'){
    return 'This PDF is password-protected. Remove the password first with the Unlock tool in this toolkit (you will need the password), then try again.';
  }
  if(/no PDF header found|invalid pdf structure|failed to parse|bad XRef|XRef|Missing PDF/i.test(msg) ||
     name === 'InvalidPDFException' || name === 'MissingPDFException'){
    return 'This doesn\u2019t look like a valid PDF file — it may be corrupted or not actually a PDF.';
  }
  /* Step 42: a file that starts like a PDF but is broken inside makes the PDF library throw a raw JavaScript error; say it in plain words */
  if(name === 'TypeError' && /Cannot read propert|undefined|is not iterable|is not a function|null/i.test(msg)){
    return 'This doesn\u2019t look like a valid PDF file — it may be corrupted or not actually a PDF.';
  }
  if(/corrupted zip|end of central directory|is this a zip file/i.test(msg)) return 'This file is damaged or is not a real Office file.';
  if(/failed to decode image/i.test(msg)) return 'This picture could not be read. It may be damaged or in a format that is not supported.';
  if(/out of memory|allocation failed|Invalid (typed )?array length|Array buffer allocation/i.test(msg) ||
     name === 'RangeError'){
    return 'This file is too big for your browser\u2019s memory. Try a smaller file, or split it into parts first.';
  }
  if(/Failed to fetch|NetworkError|Load failed/i.test(msg)){
    return 'A network request failed. This step needs an internet connection — check it and try again.';
  }
  return msg || 'Something went wrong. Please try again.';
}
function setupDrop(dropId, inputId, onFiles, multiple, validate, statusId){
  const drop = document.getElementById(dropId);
  const input = document.getElementById(inputId);
  if(!drop || !input) return;
  // Step 12: every drop zone gets size / empty / real-PDF checks and a clear notice
  const WARN_BYTES = 50*1024*1024, MAX_BYTES = 300*1024*1024;
  const note = document.createElement('div');
  note.className = 'drop-note';
  note.setAttribute('role','status');
  note.setAttribute('aria-live','polite');
  drop.insertAdjacentElement('afterend', note);
  function showNote(kind, headline, items){
    note.className = 'drop-note show ' + kind;
    note.textContent = headline;
    if(items && items.length){
      const ul = document.createElement('ul');
      items.slice(0,4).forEach(t=>{ const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
      if(items.length > 4){ const li = document.createElement('li'); li.textContent = '…and ' + (items.length-4) + ' more'; ul.appendChild(li); }
      note.appendChild(ul);
    }
  }
  function clearNote(){ note.className = 'drop-note'; note.textContent = ''; }
  async function sniff(f){
    // read a little from each end: real PDF header, and an /Encrypt marker
    try{
      const head = new Uint8Array(await f.slice(0,1024).arrayBuffer());
      const tail = new Uint8Array(await f.slice(Math.max(0,f.size-4096)).arrayBuffer());
      const dec = b => { let s=''; for(let i=0;i<b.length;i++) s+=String.fromCharCode(b[i]); return s; };
      const h = dec(head), t = dec(tail);
      return { pdf: h.indexOf('%PDF-') !== -1, encrypted: /\/Encrypt\b/.test(h) || /\/Encrypt\b/.test(t) };
    }catch(e){ return { pdf:true, encrypted:false }; }
  }
  async function process(rawFiles){
    let files = Array.from(rawFiles);
    if(!files.length) return;
    clearNote();
    if(!multiple) files = files.slice(0,1);
    const problems = [], warnings = [];
    const kept = [];
    for(const f of files){
      if(validate && !validate(f)){ problems.push(f.name + ' — not a supported file type'); continue; }
      if(f.size === 0){ problems.push(f.name + ' — file is empty'); continue; }
      if(f.size > MAX_BYTES){ problems.push(f.name + ' — ' + formatBytes(f.size) + ' is too large for the browser (limit ' + formatBytes(MAX_BYTES) + ')'); continue; }
      if(isPdfFile(f)){
        const s = await sniff(f);
        if(!s.pdf){ problems.push(f.name + ' — not a real PDF (it may be corrupted or renamed)'); continue; }
        if(s.encrypted) warnings.push(f.name + ' — looks password-protected; it may fail to open');
      }
      if(f.size > WARN_BYTES) warnings.push(f.name + ' — ' + formatBytes(f.size) + ' is large, so processing may be slow');
      kept.push(f);
    }
    (window.__dropSizes = window.__dropSizes || {})[dropId] = (!multiple && kept.length) ? kept[0].size : null;
    if(kept.length){ drop.classList.add('ux-has'); drop.dispatchEvent(new Event('ux-file',{bubbles:true})); onFiles(kept); }
    if(problems.length){
      showNote('err', problems.length + (problems.length === 1 ? ' file was skipped:' : ' files were skipped:'), problems);
    } else if(warnings.length){
      showNote('warn', 'Heads up:', warnings);
    }
  }
  drop.addEventListener('click', ()=>input.click());
  drop.addEventListener('keydown', e=>{
    if(e.key === 'Enter' || e.key === ' '){
      e.preventDefault();
      input.click();
    }
  });
  input.addEventListener('change', ()=>{ process(input.files); input.value=''; });
  ['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev, e=>{
    e.preventDefault(); drop.classList.add('drag');
  }));
  ['dragleave','drop'].forEach(ev=>drop.addEventListener(ev, e=>{
    e.preventDefault(); drop.classList.remove('drag');
  }));
  drop.addEventListener('drop', e=> process(e.dataTransfer.files));
}
function formatBytes(n){
  if(n < 1024) return n + ' B';
  if(n < 1024*1024) return (n/1024).toFixed(0) + ' KB';
  return (n/(1024*1024)).toFixed(1) + ' MB';
}
/* Step 15: finger-friendly drag handle (touch/pen). Mouse keeps native drag & drop. */
function attachHandleDrag(handle, item, container, itemSel, index, onMove){
  handle.addEventListener('pointerdown', e=>{
    if(e.pointerType === 'mouse') return;
    e.preventDefault();
    try{ handle.setPointerCapture(e.pointerId); }catch(_){}
    item.classList.add('dragging');
    let target = index;
    const items = () => Array.from(container.querySelectorAll(itemSel));
    const clear = () => items().forEach(x=>x.classList.remove('drop-target'));
    const move = ev=>{
      if(ev.clientY < 70) window.scrollBy(0, -14);
      else if(ev.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const over = el && el.closest ? el.closest(itemSel) : null;
      clear();
      if(over && container.contains(over)){
        target = items().indexOf(over);
        if(target !== index) over.classList.add('drop-target');
      }
    };
    const end = ev=>{
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      try{ handle.releasePointerCapture(e.pointerId); }catch(_){}
      item.classList.remove('dragging');
      clear();
      if(ev.type === 'pointerup' && target !== index && target >= 0) onMove(index, target);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  });
}
function makeDragHandle(){
  const h = document.createElement('span');
  h.className = 'drag-handle';
  h.textContent = '⠿';
  h.title = 'Hold and drag to reorder';
  h.setAttribute('aria-hidden', 'true');
  return h;
}
/* Step 15: first-page thumbnails + page counts for PDF/image lists */
const thumbCache = new WeakMap();
let thumbQueue = Promise.resolve();
function loadFileThumb(f, done){
  if(thumbCache.has(f)) return;
  thumbCache.set(f, { pending:true });
  thumbQueue = thumbQueue.then(async ()=>{
    let info = { error:true };
    try{
      if(isPdfFile(f)){
        let doc = null, page = null;
        const c = document.createElement('canvas');
        try{
          doc = await pdfjsLib.getDocument({data: await f.arrayBuffer()}).promise;
          page = await doc.getPage(1);
          const v0 = page.getViewport({scale:1});
          const v = page.getViewport({scale: Math.min(0.6, 110 / Math.max(v0.width, v0.height))});
          c.width = Math.ceil(v.width); c.height = Math.ceil(v.height);
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
          await page.render({canvasContext: ctx, viewport: v}).promise;
          info = { thumb: c.toDataURL('image/jpeg', 0.7), pages: doc.numPages };
        } finally {
          c.width = c.height = 0;
          try{ if(page) page.cleanup(); }catch(_){}
          try{ if(doc) doc.destroy(); }catch(_){}
        }
      } else if(isImageFile(f)){
        info = { thumb: URL.createObjectURL(f) };
      }
    }catch(e){ info = { error:true }; }
    thumbCache.set(f, info);
    done();
  });
}
function decorateFileList(ul){
  const files = ul.__files || [];
  const lis = Array.from(ul.children);
  let pagesTotal = 0, pending = false, unreadable = 0;
  lis.forEach((li, i)=>{
    const f = files[i];
    if(!f) return;
    let info = thumbCache.get(f);
    if(!info){ loadFileThumb(f, ()=>{ if(ul.__files === files) decorateFileList(ul); }); info = { pending:true }; }
    let th = li.querySelector('.fl-thumb');
    if(!th){
      th = document.createElement('span');
      th.className = 'fl-thumb';
      th.textContent = 'PDF';
      li.insertBefore(th, li.querySelector('.name'));
    }
    if(info.thumb && th.tagName !== 'IMG'){
      const img = document.createElement('img');
      img.className = 'fl-thumb'; img.alt = ''; img.src = info.thumb;
      th.replaceWith(img);
    }
    const nm = li.querySelector('.name');
    if(nm){
      if(nm.dataset.base === undefined) nm.dataset.base = nm.textContent;
      nm.textContent = nm.dataset.base + (info.pages ? ' · ' + info.pages + (info.pages === 1 ? ' page' : ' pages') : '');
    }
    if(info.error && nm && isPdfFile(f)) nm.textContent = nm.dataset.base + ' · ⚠ can’t be previewed (may be damaged or password-protected)';
    if(info.error && isPdfFile(f)) unreadable++;
    if(info.pending) pending = true;
    else if(info.pages) pagesTotal += info.pages;
  });
  if(ul.id === 'merge-list'){
    let sum = ul.nextElementSibling;
    if(!sum || !sum.classList.contains('fl-summary')){
      sum = document.createElement('div');
      sum.className = 'fl-summary';
      ul.insertAdjacentElement('afterend', sum);
    }
    const bytes = files.reduce((a, f)=>a + f.size, 0);
    sum.textContent = files.length
      ? files.length + (files.length === 1 ? ' file' : ' files') + ' · ' + pagesTotal + (pending ? '+' : '') + ' pages · ' + formatBytes(bytes) + (unreadable ? ' · ' + unreadable + ' may be unreadable' : '')
      : '';
  }
}
function renderFileList(ulId, files, onReorder, onRemove){
  const ul = document.getElementById(ulId);
  if(!ul) return;
  ul.__files = files.slice();
  ul.innerHTML = '';
  files.forEach((f, i)=>{
    const li = document.createElement('li');
    li.draggable = true;
    li.dataset.index = i;
    const span = document.createElement('span');
    span.className = 'name';
    span.textContent = (i+1) + '. ' + f.name + ' — ' + formatBytes(f.size);
    const btnGroup = document.createElement('span');
    btnGroup.className = 'btn-group';
    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'move-btn';
    upBtn.textContent = '↑';
    upBtn.title = 'Move up';
    upBtn.setAttribute('aria-label', 'Move up');
    upBtn.disabled = i === 0;
    upBtn.addEventListener('click', ()=> onReorder(i, i-1));
    const downBtn = document.createElement('button');
    downBtn.type = 'button';
    downBtn.className = 'move-btn';
    downBtn.textContent = '↓';
    downBtn.title = 'Move down';
    downBtn.setAttribute('aria-label', 'Move down');
    downBtn.disabled = i === files.length - 1;
    downBtn.addEventListener('click', ()=> onReorder(i, i+1));
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '✕';
    btn.title = 'Remove';
    btn.setAttribute('aria-label', 'Remove');
    btn.addEventListener('click', ()=> onRemove(i));
    btnGroup.appendChild(upBtn);
    btnGroup.appendChild(downBtn);
    btnGroup.appendChild(btn);
    const handle = makeDragHandle();
    attachHandleDrag(handle, li, ul, 'li', i, onReorder);
    li.appendChild(handle);
    li.appendChild(span);
    li.appendChild(btnGroup);
    li.addEventListener('dragstart', e=> e.dataTransfer.setData('text/plain', i));
    li.addEventListener('dragover', e=>{ e.preventDefault(); li.classList.add('drag-over'); });
    li.addEventListener('dragleave', ()=> li.classList.remove('drag-over'));
    li.addEventListener('drop', e=>{
      e.preventDefault();
      li.classList.remove('drag-over');
      const from = parseInt(e.dataTransfer.getData('text/plain'), 10);
      onReorder(from, i);
    });
    ul.appendChild(li);
  });
  decorateFileList(ul);
}
/* Step 19: forgiving page-range parser: "1-3, 5", "3-end", "8-", "-4", "last", "1 to 3", "5–7" */
function parseRangesDetailed(str, maxPage){
  /* Step 41: "8-end" on a 7-page file used to become "8-7", get swapped to 7-8 and quietly pick page 7 (and Remove Pages would delete it).
     The word end/last/max is now kept as its own token, so a start past the last page is ignored instead of being flipped. */
  const idx = [], seen = new Set(), ignored = [], clipped = [];
  const norm = String(str || '').toLowerCase()
    .replace(/\b(?:end|last|max)\b/g, 'e')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\s*(?:\bto\b|-)\s*/g, '-');
  const num = t => t === 'e' ? maxPage : parseInt(t, 10);
  norm.split(/[,;\s]+/).forEach(part=>{
    if(!part) return;
    let a, b, m;
    if(/^(\d+|e)$/.test(part)){ a = b = num(part); }
    else if((m = /^(\d*|e)-(\d*|e)$/.exec(part)) && (m[1] || m[2])){
      a = m[1] ? num(m[1]) : 1;
      b = m[2] ? num(m[2]) : maxPage;
      if(a > b){ if(m[2] === 'e'){ ignored.push(part.replace(/e$/, 'end')); return; } const t = a; a = b; b = t; }
    } else { ignored.push(part); return; }
    if(a > maxPage || b < 1){ ignored.push(part.replace(/\be\b|(?<=-)e|^e(?=-)/g, 'end')); return; }
    if(a < 1 || b > maxPage){ clipped.push(part); a = Math.max(a, 1); b = Math.min(b, maxPage); }
    for(let p = a; p <= b; p++){ if(!seen.has(p)){ seen.add(p); idx.push(p - 1); } }
  });
  return { idx, ignored, clipped };
}
function parseRanges(str, maxPage){ return parseRangesDetailed(str, maxPage).idx; }
function hexToRgb01(hex){
  const h = hex.replace('#','');
  return {
    r: parseInt(h.substring(0,2),16)/255,
    g: parseInt(h.substring(2,4),16)/255,
    b: parseInt(h.substring(4,6),16)/255
  };
}
function escapeXml(unsafe){
  return String(unsafe).replace(/[<>&'"]/g, c=>{
    switch(c){
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case "'": return '&apos;';
      case '"': return '&quot;';
    }
  });
}
async function normalizeImageFile(file){
  return new Promise((resolve, reject)=>{
    const reader = new FileReader();
    reader.onerror = ()=> reject(new Error('Failed to read image file'));
    reader.onload = ()=>{
      const img = new Image();
      img.onerror = ()=> reject(new Error('Failed to decode image data'));
      img.onload = ()=>{
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if(!ctx) return reject(new Error('Canvas context unavailable'));
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(blob=>{
          const w = canvas.width, h = canvas.height;
          canvas.width = canvas.height = 0;
          if(!blob) return reject(new Error('Canvas toBlob failed'));
          blob.arrayBuffer().then(buf=>{
            resolve({ bytes: buf, width: w, height: h });
          }).catch(reject);
        }, 'image/png');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
/* Step 29: editing tools save the file again; a protected PDF still has encrypted streams, so saving it would corrupt it.
   They stop early with a clear message instead. (Merge, Split, Rotate, Organize, Compress rebuild such files as images.) */
async function loadEditable(bytes){
  const doc = await PDFDocument.load(bytes, {ignoreEncryption:true, updateMetadata:false, throwOnInvalidObject:false});
  if(doc.isEncrypted){
    const e = new Error('This PDF is protected (password or edit restrictions), so it can\u2019t be edited here without risking a corrupted file. Remove the protection in your PDF reader first, or use Merge, Split, Rotate, Organize or Compress, which can rebuild it as images.');
    e.name = 'ProtectedPdfError';
    throw e;
  }
  return doc;
}
async function robustLoadPdf(file){
  const bytes = await file.arrayBuffer();
  let encrypted = false;
  try{
    const doc = await PDFDocument.load(bytes, {ignoreEncryption:true, updateMetadata:false, throwOnInvalidObject:false});
    /* Step 26: an encrypted file copied page-by-page keeps its still-encrypted streams (blank/garbled pages),
       so those files are rebuilt from what pdf.js can read instead */
    if(!doc.isEncrypted) return { mode:'vector', doc, pageCount: doc.getPageCount() };
    encrypted = true;
  }catch(e){ /* fall through to the compatibility reader */ }
  const fresh = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({data: fresh}).promise;
  return { mode:'raster', pdf, pageCount: pdf.numPages, encrypted };
}
async function buildPdfFromIndices(loaded, indices, onProgress, intoDoc){
  const outDoc = intoDoc || await PDFDocument.create();
  if(loaded.mode === 'vector'){
    const pages = await outDoc.copyPages(loaded.doc, indices);
    pages.forEach(p=>{ outDoc.addPage(p); if(onProgress) onProgress(); });
  } else {
    for(const idx of indices){
      if(window.__cancelActive && window.__cancelActive.cancelled) throw new CancelError();
      const page = await loaded.pdf.getPage(idx+1);
      const canvas = document.createElement('canvas');
      try{
        const baseVp = page.getViewport({scale:1});   /* Step 19: keep the ORIGINAL page size */
        /* Step 26: cap the longest side and total pixels so big pages don't fail on phones */
        const sc = Math.max(0.5, Math.min(2, 4096/Math.max(baseVp.width, baseVp.height), Math.sqrt(12e6/(baseVp.width*baseVp.height))));
        const viewport = page.getViewport({scale: sc});
        canvas.width = viewport.width; canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);   /* no black background from transparency */
        await page.render({canvasContext: ctx, viewport}).promise;
        const blob = await new Promise(res=>canvas.toBlob(res, 'image/jpeg', 0.92));
        const jpegBytes = blob ? await blob.arrayBuffer() : await (await fetch(canvas.toDataURL('image/jpeg', 0.92))).arrayBuffer();
        const img = await outDoc.embedJpg(jpegBytes);
        const pageOut = outDoc.addPage([baseVp.width, baseVp.height]);
        pageOut.drawImage(img, {x:0, y:0, width:baseVp.width, height:baseVp.height});
      } finally {
        canvas.width = canvas.height = 0;
        try{ page.cleanup(); }catch(_){}
      }
      if(onProgress) onProgress();
    }
  }
  return intoDoc ? null : await outDoc.save();
}

  window.CancelError = CancelError;
  window.withBusy = withBusy;
  window.findProgress = findProgress;
  window.findStatus = findStatus;
  window.isPdfFile = isPdfFile;
  window.isImageFile = isImageFile;
  window.friendlyError = friendlyError;
  window.setupDrop = setupDrop;
  window.formatBytes = formatBytes;
  window.attachHandleDrag = attachHandleDrag;
  window.makeDragHandle = makeDragHandle;
  window.renderFileList = renderFileList;
  window.parseRangesDetailed = parseRangesDetailed;
  window.parseRanges = parseRanges;
  window.hexToRgb01 = hexToRgb01;
  window.escapeXml = escapeXml;
  window.normalizeImageFile = normalizeImageFile;
  window.loadEditable = loadEditable;
  window.robustLoadPdf = robustLoadPdf;
  window.buildPdfFromIndices = buildPdfFromIndices;
  window.decorateFileList = decorateFileList;
})();
