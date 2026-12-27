/* Download Center (Step 42): IndexedDB persistence, Save As, Share, Open, ZIP all, Result Cards */
/* ===== Step 42: download center =====
   Every result is kept in a "Files" list for this visit so you can save it again, save it to a folder you pick,
   share it, open it, or get everything as one ZIP. Nothing leaves your device. */
const DLC = (function(){
  const MAX_ITEMS = 15, MAX_BYTES = 300*1024*1024;
  const items = [];
  let seq = 0;
  const lsGet = k => { try{ return localStorage.getItem(k); }catch(e){ return null; } };
  const lsSet = (k,v) => { try{ localStorage.setItem(k,v); }catch(e){} };
  const canPicker = typeof window.showSaveFilePicker === 'function';
  const keepOn = () => lsGet('amiyo_pdf_keep') === '1';
  let dbp = null;
  function idb(){
    if(!dbp) dbp = new Promise((res, rej) => { try{
      const q = indexedDB.open('amiyo_pdf_files', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('files', {keyPath:'key'});
      q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
    }catch(e){ rej(e); } });
    return dbp;
  }
  function dbDo(mode, fn){
    return idb().then(d => new Promise((res, rej) => {
      const t = d.transaction('files', mode); const out = fn(t.objectStore('files'));
      t.oncomplete = () => res(out ? out.result : undefined); t.onerror = () => rej(t.error);
    })).catch(() => undefined);
  }
  const persist = it => { if(keepOn()) dbDo('readwrite', st => { st.put({key:it.key, name:it.name, blob:it.blob, time:it.time, bundle:it.bundle}); }); };
  const unpersist = it => { dbDo('readwrite', st => { st.delete(it.key); }); };
  const mk = (tag, cls, text) => { const el = document.createElement(tag); if(cls) el.className = cls; if(text != null) el.textContent = text; return el; };

  /* toast */
  let toastEl, toastTimer;
  function toast(msg, actionLabel, action){
    if(!toastEl){
      toastEl = mk('div'); toastEl.id = 'dl-toast'; toastEl.hidden = true;
      toastEl.setAttribute('role','status'); toastEl.setAttribute('aria-live','polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = '';
    toastEl.appendChild(mk('span', '', msg));
    if(actionLabel && action){
      const b = mk('button', '', actionLabel); b.type = 'button';
      b.addEventListener('click', () => { toastEl.hidden = true; action(); });
      toastEl.appendChild(b);
    }
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, actionLabel ? 12000 : 3500);
  }
  window.amiyoToast = toast;

  function fileOf(it){ return new File([it.blob], it.name, {type: it.blob.type || 'application/octet-stream'}); }
  const canShare = it => { try{ return !!(navigator.canShare && navigator.share && navigator.canShare({files:[fileOf(it)]})); }catch(e){ return false; } };

  function saveNormal(it, quiet){
    const a = document.createElement('a');
    a.href = it.url; a.download = it.name;
    document.body.appendChild(a); a.click(); a.remove();
    if(!quiet) toast('Saving ' + it.name + ' to your Downloads folder.');
  }
  async function saveAs(it){
    if(!canPicker){ saveNormal(it); return; }
    const ext = (it.name.match(/\.[A-Za-z0-9]+$/) || [''])[0];
    try{
      const opts = { suggestedName: it.name };
      if(ext) opts.types = [{ description: ext.slice(1).toUpperCase() + ' file', accept: { [it.blob.type || 'application/octet-stream']: [ext] } }];
      const h = await window.showSaveFilePicker(opts);
      const w = await h.createWritable(); await w.write(it.blob); await w.close();
      toast('Saved ' + (h.name || it.name));
    }catch(e){
      if(e && e.name === 'AbortError') return;
      toast('Could not save there, so it went to your Downloads folder instead.'); saveNormal(it, true);
    }
  }
  async function share(it){
    try{ await navigator.share({ files:[fileOf(it)], title: it.name }); }
    catch(e){ if(!e || e.name !== 'AbortError') toast('Sharing is not available here. Use Save instead.'); }
  }
  function openIt(it){
    const w = window.open(it.url, '_blank', 'noopener');
    if(!w) toast('Your browser blocked the new tab. Use Save instead.');
  }
  const viewable = it => {
    const t = it.blob.type || '';
    if(/svg/i.test(t) || /\.svg$/i.test(it.name)) return false;
    return /^(application\/pdf|image\/|text\/plain)/.test(t) || /\.(pdf|png|jpe?g|webp|gif|txt)$/i.test(it.name);
  };

  function buttons(it, withRemove){
    const wrap = mk('div', withRemove ? 'dl-row' : 'rc-actions');
    const add = (label, fn, cls) => { const b = mk('button', 'rc-btn' + (cls ? ' ' + cls : ''), label); b.type = 'button'; b.addEventListener('click', fn); wrap.appendChild(b); return b; };
    add('Save', () => saveNormal(it), withRemove ? '' : 'primary');
    if(canPicker) add('Save as…', () => saveAs(it));
    if(canShare(it)) add('↗ Share', () => share(it));
    if(viewable(it)) add('Open', () => openIt(it));
    if(/\.pdf$/i.test(it.name) && window.__amiyoTools){
      const sel = mk('select', 'rc-btn'); sel.setAttribute('aria-label', 'Use this file in another tool');
      sel.appendChild(new Option('Use in another tool…', ''));
      window.__amiyoTools().forEach(t => sel.appendChild(new Option(t.label, t.panel)));
      sel.addEventListener('change', () => { const v = sel.value; sel.value = ''; if(v){ if(panel && !panel.hidden) toggle(false); window.__amiyoUseIn(v, fileOf(it)); } });
      wrap.appendChild(sel);
    }
    if(withRemove) add('✕ Remove', () => remove(it.id));
    return wrap;
  }

  /* panel */
  let fab, panel, list, zipBtn, countEl, built = false;
  function build(){
    if(built) return; built = true;
    fab = mk('button'); fab.id = 'dl-fab'; fab.type = 'button'; fab.hidden = true;
    fab.setAttribute('aria-haspopup','dialog'); fab.setAttribute('aria-expanded','false'); fab.setAttribute('aria-controls','dl-panel');
    panel = mk('section'); panel.id = 'dl-panel'; panel.hidden = true; panel.setAttribute('role','dialog'); panel.setAttribute('aria-label','Your files from this visit');
    const h = mk('h2', '', 'Your files'); countEl = h;
    list = mk('ul'); list.id = 'dl-list';
    const foot = mk('div'); foot.id = 'dl-foot';
    const lab = mk('label'); const cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'dl-auto';
    cb.checked = lsGet('amiyo_pdf_autodl') !== '0';
    cb.addEventListener('change', () => lsSet('amiyo_pdf_autodl', cb.checked ? '1' : '0'));
    lab.appendChild(cb); lab.appendChild(mk('span', '', 'Save each file automatically when it is ready'));
    const lab2 = mk('label'); const kb = document.createElement('input'); kb.type = 'checkbox'; kb.id = 'dl-keep'; kb.checked = keepOn();
    kb.addEventListener('change', () => {
      lsSet('amiyo_pdf_keep', kb.checked ? '1' : '0');
      if(kb.checked){ items.forEach(persist); toast('Files will be kept on this device until you clear the list.'); }
      else { dbDo('readwrite', st => { st.clear(); }); toast('Kept files removed from this device.'); }
    });
    lab2.appendChild(kb); lab2.appendChild(mk('span', '', 'Keep files on this device after I close the page'));
    zipBtn = mk('button', 'rc-btn primary', 'Download all as ZIP'); zipBtn.type = 'button'; zipBtn.addEventListener('click', zipAll);
    const clr = mk('button', 'rc-btn', 'Clear list'); clr.type = 'button'; clr.addEventListener('click', clearAll);
    const cls = mk('button', 'rc-btn', 'Close'); cls.type = 'button'; cls.addEventListener('click', () => toggle(false));
    foot.appendChild(lab); foot.appendChild(lab2); foot.appendChild(zipBtn); foot.appendChild(clr); foot.appendChild(cls);
    panel.appendChild(h); panel.appendChild(list); panel.appendChild(foot);
    document.body.appendChild(fab); document.body.appendChild(panel);
    fab.addEventListener('click', () => toggle(panel.hidden));
    document.addEventListener('keydown', e => { if(e.key === 'Escape' && !panel.hidden){ toggle(false); fab.focus(); } });
  }
  function toggle(open){
    build(); panel.hidden = !open; fab.setAttribute('aria-expanded', open ? 'true' : 'false');
    if(open){ render(); const first = panel.querySelector('button'); if(first) first.focus(); }
  }
  function render(){
    build();
    try{ if(window.__amiyoFilesChanged) window.__amiyoFilesChanged(); }catch(e){}
    fab.hidden = items.length === 0;
    fab.textContent = 'Files (' + items.length + ')';
    if(!items.length && !panel.hidden) panel.hidden = true;
    if(panel.hidden) return;
    countEl.textContent = 'Your files (' + items.length + ')';
    list.textContent = '';
    items.slice().reverse().forEach(it => {
      const li = mk('li');
      li.appendChild(mk('span', 'dl-name', it.name));
      li.appendChild(mk('span', 'dl-meta', formatBytes(it.blob.size) + ' · ' + it.time));
      li.appendChild(buttons(it, true));
      list.appendChild(li);
    });
    zipBtn.hidden = items.length < 2;
  }
  function revokeItem(it){ try{ URL.revokeObjectURL(it.url); }catch(e){} }
  function remove(id){
    const i = items.findIndex(x => x.id === id); if(i < 0) return;
    const it = items.splice(i,1)[0]; revokeItem(it); unpersist(it);
    document.querySelectorAll('.result-card').forEach(c => { if(c.__itemId === id) c.remove(); });
    render();
  }
  function clearAll(){
    items.splice(0).forEach(revokeItem); dbDo('readwrite', st => { st.clear(); });
    document.querySelectorAll('.result-card').forEach(c => c.remove());
    render(); toast('List cleared. Saved files stay in your Downloads folder.');
  }
  async function zipAll(){
    if(typeof JSZip === 'undefined'){ toast('ZIP support did not load. Reload the page and try again.'); return; }
    zipBtn.disabled = true; const old = zipBtn.textContent; zipBtn.textContent = 'Zipping…';
    try{
      const z = new JSZip(), used = {};
      const src = items.filter(x => !x.bundle);
      if(!src.length){ toast('Nothing to zip yet.'); zipBtn.disabled = false; zipBtn.textContent = old; return; }
      src.forEach(it => {
        let n = it.name;
        if(used[n]){ const d = n.lastIndexOf('.'); const b = d > 0 ? n.slice(0,d) : n, x = d > 0 ? n.slice(d) : ''; n = b + ' (' + (++used[it.name]) + ')' + x; } else used[n] = 1;
        z.file(n, it.blob);
      });
      const blob = await z.generateAsync({type:'blob', compression:'STORE'});
      const d = new Date(), p = x => String(x).padStart(2,'0');
      add(blob, 'pdf-controller-files-' + d.getFullYear() + '-' + p(d.getMonth()+1) + '-' + p(d.getDate()) + '.zip', null, true, true);
    }catch(e){ toast('Could not build the ZIP: ' + (e && e.message ? e.message : 'unknown error')); }
    zipBtn.disabled = false; zipBtn.textContent = old;
  }

  function trim(keepId){
    let total = items.reduce((s,x) => s + x.blob.size, 0);
    while(items.length > 1 && (items.length > MAX_ITEMS || total > MAX_BYTES)){
      const i = items.findIndex(x => x.id !== keepId); if(i < 0) break;
      const it = items.splice(i,1)[0]; total -= it.blob.size; revokeItem(it); unpersist(it);
      document.querySelectorAll('.result-card').forEach(c => { if(c.__itemId === it.id) c.remove(); });
    }
  }
  function add(blob, name, statusId, autoSave, bundle){
    build();
    if(items.some(x => x.name === name)){          /* same name again: number it so the files can be told apart */
      const dot = name.lastIndexOf('.'), base = dot > 0 ? name.slice(0,dot) : name, ext = dot > 0 ? name.slice(dot) : '';
      let n = 2; while(items.some(x => x.name === base + ' (' + n + ')' + ext)) n++;
      name = base + ' (' + n + ')' + ext;
    }
    const d = new Date(), p = x => String(x).padStart(2,'0');
    const it = { id: ++seq, name, blob, url: URL.createObjectURL(blob), time: p(d.getHours()) + ':' + p(d.getMinutes()), bundle: !!bundle, key: Date.now() + '-' + Math.random().toString(36).slice(2,7) };
    items.push(it); persist(it); trim(it.id); render();
    const auto = autoSave || lsGet('amiyo_pdf_autodl') !== '0';
    if(auto) saveNormal(it, true);
    if(!statusId) toast(auto ? 'Saved ' + name : name + ' is ready in Files.', 'Files', () => toggle(true));
    return it;
  }
  /* bring back files kept from an earlier visit */
  if(keepOn() && window.indexedDB){
    dbDo('readonly', st => st.getAll()).then(rows => {
      (rows || []).sort((a,b) => a.key < b.key ? -1 : 1).forEach(row => {
        items.push({ id: ++seq, key: row.key, name: row.name, blob: row.blob, url: URL.createObjectURL(row.blob), time: row.time || '', bundle: !!row.bundle });
      });
      if(items.length) render();
    });
  }
  const api = { add, buttons, toast, toggle, remove, list: () => items.slice().reverse(), zip: () => { build(); return zipAll(); } }; window.__amiyoDLC = api; return api;
})();

function clearResult(statusEl){
  if(!statusEl || !statusEl.id) return;
  document.querySelectorAll('.result-card').forEach(c=>{
    if(c.dataset.for === statusEl.id) c.remove();     /* the file itself stays in the Files list */
  });
}
function showResultCard(statusId, item, blob, filename){
  const st = document.getElementById(statusId);
  if(!st) return;
  clearResult(st);
  const card = document.createElement('div');
  card.className = 'result-card';
  card.dataset.for = statusId;
  card.__itemId = item.id;
  card.setAttribute('role', 'group');
  card.setAttribute('aria-label', 'Result file');
  const name = document.createElement('span');
  name.className = 'rc-name';
  name.textContent = '✓ ' + filename;
  const size = document.createElement('span');
  size.className = 'rc-size';
  size.textContent = formatBytes(blob.size);
  card.appendChild(name); card.appendChild(size);
  // before → after size, for single-PDF tools whose output is also a PDF
  const dropSizes = window.__dropSizes || {};
  const inSize = dropSizes[statusId.replace(/-status$/, '') + '-drop'];
  if(typeof inSize === 'number' && inSize > 0 && /\.pdf$/i.test(filename)){
    const pct = (blob.size - inSize) / inSize * 100;
    const d = document.createElement('span');
    d.className = 'rc-delta' + (pct > 1 ? ' up' : '');
    d.textContent = 'Size: ' + formatBytes(inSize) + ' → ' + formatBytes(blob.size) +
      (Math.abs(pct) < 1 ? ' (about the same)' : pct < 0 ? ' (' + Math.round(-pct) + '% smaller)' : ' (' + Math.round(pct) + '% larger)');
    card.appendChild(d);
  }
  if(/\.pdf$/i.test(filename) && window.__studioOpen){ const ed = document.createElement('button'); ed.type = 'button'; ed.className = 'rc-btn'; ed.textContent = 'Open in Editor'; ed.addEventListener('click', () => window.__studioOpen(blob, item.name)); card.appendChild(ed); }
  card.appendChild(DLC.buttons(item, false));
  const note = document.createElement('span');
  note.className = 'rc-note';
  note.textContent = 'Processed on this device — nothing was uploaded.';
  card.appendChild(note);
  st.insertAdjacentElement('afterend', card);
}
function download(bytes, filename, type, statusId){
  if(window.__cancelActive && window.__cancelActive.cancelled) return; /* Step 13: nothing is saved after Cancel */
  filename = smartFileName(filename);
  const blob = (bytes instanceof Blob) ? bytes : new Blob([bytes], {type});
  const item = DLC.add(blob, filename, statusId);
  try{ window.__amiyoLog && window.__amiyoLog(item.name, blob.size); }catch(e){}
  if(statusId) showResultCard(statusId, item, blob, item.name);
}
window.download = download;
