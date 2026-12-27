/* Protect: Batch Protection Mode */
window.addEventListener('DOMContentLoaded', function(){
if(typeof setupDrop !== 'function') return; /* libraries failed to load: the banner already explains it */
/* Protect step 6: batch mode. Lock many PDFs, check each one, return a ZIP (and an optional password list) */
(function(){
  const $ = id => document.getElementById(id), root = $('protect');
  if(!root || !$('pb-drop')) return;
  const MAX_TOTAL = 500 * 1024 * 1024;
  const PRESETS = {
    none:      null,
    viewprint: { print:true, printHi:true, copy:false, edit:false, assemble:false, annotate:false, forms:false, access:true },
    comment:   { print:true, printHi:true, copy:false, edit:false, assemble:false, annotate:true,  forms:true,  access:true },
    readonly:  { print:false, printHi:false, copy:false, edit:false, assemble:false, annotate:false, forms:false, access:true }
  };
  const msgOf = e => String((e && e.message) || e || 'unknown problem').slice(0, 140);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; };
  let items = [], seq = 0, results = null, lastBlob = null, lastName = '', revealed = false;

  const pwMode = () => (root.querySelector('input[name="pb-pwmode"]:checked') || {}).value === 'each' ? 'each' : 'same';
  const PW = ['pb-pw', 'pb-pw2', 'pb-owner'];

  /* ---- list ---- */
  function render(){
    const ul = $('pb-list'); ul.textContent = '';
    items.forEach(it => {
      const li = el('li'); li.dataset.id = it.id;
      li.appendChild(el('span', 'bl-ic', it.state === 'wait' ? '📄' : it.state === 'run' ? '⏳' : it.state === 'pass' ? '✅' : it.state === 'warn' ? '⚠️' : it.state === 'skip' ? '⏭️' : '⛔')).setAttribute('aria-hidden', 'true');
      const main = el('div', 'bl-main');
      main.appendChild(el('div', 'bl-name', it.f.name));
      main.appendChild(el('div', 'bl-meta' + (it.state === 'fail' ? ' fail' : ''), formatBytes(it.f.size) + (it.msg ? ' · ' + it.msg : '')));
      li.appendChild(main);
      if(!results){
        const x = el('button', 'bl-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Remove ' + it.f.name);
        x.addEventListener('click', () => { items = items.filter(o => o.id !== it.id); render(); });
        li.appendChild(x);
      }
      ul.appendChild(li);
    });
    const total = items.reduce((n, it) => n + it.f.size, 0);
    $('pb-count').textContent = items.length ? items.length + (items.length === 1 ? ' file' : ' files') + ' · ' + formatBytes(total) : '';
    $('pb-form').hidden = !items.length;
    $('pb-go').disabled = !items.length || !!results;
  }
  setupDrop('pb-drop', 'pb-input', files => {
    if($('pb-go').classList.contains('busy')) return;
    if(results) resetAll(true);
    (files || []).forEach(f => {
      if(items.some(o => o.f.name === f.name && o.f.size === f.size)) return;
      items.push({ f, id: ++seq, state: 'wait', msg: '' });
    });
    render();
  }, true, isPdfFile, 'pb-status');

  /* ---- password area ---- */
  function applyPwMode(){ $('pb-same').hidden = pwMode() === 'each'; }
  root.querySelectorAll('input[name="pb-pwmode"]').forEach(r => r.addEventListener('change', applyPwMode));
  $('pb-perm').addEventListener('change', () => { $('pb-owner-row').hidden = $('pb-perm').value === 'none'; });
  $('pb-pw').addEventListener('input', () => {
    const r = window.protectPwStrength ? window.protectPwStrength($('pb-pw').value) : { level:0 };
    $('pb-strength').textContent = r.level ? r.label + (r.tip ? ' · ' + r.tip : '') : '';
  });
  $('pb-eye').addEventListener('click', () => {
    const show = $('pb-pw').type === 'password';
    PW.forEach(id => { $(id).type = show ? 'text' : 'password'; });
    $('pb-eye').setAttribute('aria-pressed', show ? 'true' : 'false');
    $('pb-eye').setAttribute('aria-label', show ? 'Hide passwords' : 'Show passwords');
  });
  $('pb-gen').addEventListener('click', () => {
    if(!window.protectPwGenerate) return;
    const g = window.protectPwGenerate(); $('pb-pw').value = g; $('pb-pw2').value = g;
    if($('pb-pw').type === 'password') $('pb-eye').click();
    $('pb-pw').dispatchEvent(new Event('input'));
  });
  function clearPw(){
    PW.forEach(id => { const e = $(id); if(e){ e.value = ''; e.type = 'password'; } });
    $('pb-eye').setAttribute('aria-pressed', 'false'); $('pb-eye').setAttribute('aria-label', 'Show passwords');
    $('pb-strength').textContent = '';
  }

  /* ---- one file ---- */
  async function protectOne(f, pw, o){
    const buf = await f.arrayBuffer();
    let doc;
    try{ doc = await loadEditable(buf); }
    catch(e){ if(e && e.name === 'ProtectedPdfError') return { st:'skip', msg:'already protected, left out' }; throw e; }
    if(o.strip){
      try{
        const N = PDFLib.PDFName, infoRef = doc.context.trailerInfo && doc.context.trailerInfo.Info, info = infoRef ? doc.context.lookup(infoRef) : null;
        if(info && info.keys) info.keys().forEach(k => { try{ info.delete(k); }catch(e){} });
        if(doc.catalog.has(N.of('Metadata'))) doc.catalog.delete(N.of('Metadata'));
        doc.getPages().forEach(pg => ['Metadata','PieceInfo'].forEach(k => { if(pg.node.has(N.of(k))) pg.node.delete(N.of(k)); }));
      }catch(e){ try{ doc.setTitle(''); doc.setAuthor(''); doc.setSubject(''); doc.setKeywords([]); doc.setCreator(''); doc.setProducer(''); }catch(e2){} }
    }
    const pages = doc.getPageCount();
    const plain = await doc.save({ useObjectStreams:false });
    const out = await PdfCrypt.encrypt(PDFLib, plain, { userPw:pw, ownerPw:o.owner, perms:o.perms || {}, mode:o.mode });
    const PV = window.protectVerify;
    const v = PV ? await PV.run(out, { pwOn:true, pw, permOn:!!o.perms, perms:o.perms || {}, pages, strip:o.strip, lock:false, mode:o.mode })
                 : { status:'warn', checks:[{ s:'warn', t:'The checker did not load.' }] };
    const bad = v.checks.filter(c => c.s === 'fail').map(c => c.t), warn = v.checks.filter(c => c.s === 'warn').map(c => c.t);
    return { st: v.status, out, msg: v.status === 'fail' ? 'check failed: ' + bad[0] : v.status === 'warn' ? 'protected, note: ' + warn[0] : 'protected & verified', pages };
  }

  /* ---- result card ---- */
  function passText(){
    const lines = ['Passwords for the protected PDFs', 'Keep this list separate from the ZIP.', ''];
    results.filter(r => r.pw).forEach(r => lines.push(r.name + ': ' + r.pw));
    return lines.join('\r\n') + '\r\n';
  }
  function saveBlob(blob, name){
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }
  function showCard(okCount, total){
    const box = $('pb-verify'); box.textContent = ''; box.hidden = false;
    const status = okCount === 0 ? 'fail' : (items.some(it => it.state === 'fail' || it.state === 'skip' || it.state === 'warn') ? 'warn' : 'pass');
    box.className = 'pt-verify ' + status;
    const head = el('div', 'pt-v-head'), tx = el('div');
    head.appendChild(el('div', 'pt-v-ic', status === 'pass' ? '✅' : status === 'warn' ? '⚠️' : '⛔')).setAttribute('aria-hidden', 'true');
    tx.appendChild(el('div', 'pt-v-title', okCount + ' of ' + total + (total === 1 ? ' file' : ' files') + ' protected and verified'));
    tx.appendChild(el('div', 'pt-v-meta', okCount ? (lastName + ' · ' + formatBytes(lastBlob.size)) : 'Nothing was downloaded.'));
    head.appendChild(tx); box.appendChild(head);
    const ul = el('ul', 'pt-v-list');
    items.forEach(it => {
      const k = it.state === 'pass' ? 'ok' : it.state === 'fail' ? 'fail' : 'warn';
      const li = el('li', k); li.appendChild(el('b', null, k === 'ok' ? '✓' : k === 'fail' ? '✕' : '!'));
      li.appendChild(el('span', null, it.f.name + ': ' + it.msg)); ul.appendChild(li);
    });
    box.appendChild(ul);
    const per = results && results.some(r => r.pw);
    if(per){
      const wrap = el('div', 'pt-v-note warn');
      wrap.appendChild(el('div', null, '🔑 Each file has its own password. Download the list and keep it apart from the ZIP: there is no way to recover a lost password.'));
      const ol = el('ul', 'pt-bl');
      results.filter(r => r.pw).forEach(r => {
        const li = el('li'); const m = el('div', 'bl-main');
        m.appendChild(el('div', 'bl-name', r.name));
        const c = el('code', null, revealed ? r.pw : '••••••••••••••••'); m.appendChild(c);
        li.appendChild(m);
        const cp = el('button', 'bl-x', '📋'); cp.type = 'button'; cp.setAttribute('aria-label', 'Copy password for ' + r.name);
        cp.addEventListener('click', async () => { try{ await navigator.clipboard.writeText(r.pw); cp.textContent = '✓'; setTimeout(() => { cp.textContent = '📋'; }, 1500); }catch(e){ revealed = true; showCard(okCount, total); } });
        li.appendChild(cp); ol.appendChild(li);
      });
      wrap.appendChild(ol); box.appendChild(wrap);
    } else {
      box.appendChild(el('div', 'pt-v-note', '🧼 The password boxes are now empty. Make sure you saved the password: there is no way to recover it.'));
    }
    const row = el('div', 'pt-v-btns');
    const again = el('button', 'pt-mini', okCount === 1 ? '⬇ Download again' : '⬇ Download ZIP again'); again.type = 'button';
    again.addEventListener('click', () => { if(lastBlob) saveBlob(lastBlob, lastName); });
    if(okCount) row.appendChild(again);
    if(per){
      const hasAny = results.some(r => r.pw);
      const lst = el('button', 'pt-mini', '📝 Download password list'); lst.type = 'button'; lst.disabled = !hasAny;
      lst.addEventListener('click', () => saveBlob(new Blob([passText()], { type:'text/plain' }), 'passwords.txt'));
      const tg = el('button', 'pt-mini', revealed ? '🙈 Hide passwords' : '👁 Show passwords'); tg.type = 'button'; tg.disabled = !hasAny;
      tg.addEventListener('click', () => { revealed = !revealed; showCard(okCount, total); });
      const cl = el('button', 'pt-mini', '🧼 Clear passwords from this page'); cl.type = 'button'; cl.disabled = !hasAny;
      cl.addEventListener('click', () => { results.forEach(r => { r.pw = ''; }); revealed = false; showCard(okCount, total); });
      row.appendChild(lst); row.appendChild(tg); row.appendChild(cl);
    }
    const next = el('button', 'pt-mini', '＋ Protect more files'); next.type = 'button';
    next.addEventListener('click', () => resetAll(false)); row.appendChild(next); box.appendChild(row);
    if(box.scrollIntoView) box.scrollIntoView({ behavior:'smooth', block:'nearest' });
  }
  function resetAll(keepItems){
    results = null; lastBlob = null; revealed = false;
    const b = $('pb-verify'); b.hidden = true; b.textContent = '';
    if(!keepItems){ items = []; clearPw(); setStatus('pb-status', ''); }
    else items.forEach(it => { it.state = 'wait'; it.msg = ''; });
    render();
  }

  /* ---- run ---- */
  withBusy($('pb-go'), 'Protecting…', async () => {
    if(!items.length){ setStatus('pb-status', 'Please choose some PDFs first.', 'err'); return; }
    const total = items.reduce((n, it) => n + it.f.size, 0);
    if(total > MAX_TOTAL){ setStatus('pb-status', 'That is ' + formatBytes(total) + ' in total, which is too much for one go in the browser (limit ' + formatBytes(MAX_TOTAL) + '). Remove some files or run it in two rounds.', 'err'); return; }
    const each = pwMode() === 'each', mode = $('pb-mode').value === 'aes128' ? 'aes128' : 'aes256';
    const perms = PRESETS[$('pb-perm').value] || null, owner = $('pb-owner').value, strip = $('pb-strip').checked;
    const p1 = $('pb-pw').value, p2 = $('pb-pw2').value;
    const bad = window.protectPwProblem ? window.protectPwProblem({ needOpen:true, needPerm:!!perms, p1: each ? 'Aa1-Aa1-Aa1-Aa1' : p1, p2: each ? 'Aa1-Aa1-Aa1-Aa1' : p2, owner, perms: perms || {}, mode }) : '';
    if(bad){ setStatus('pb-status', bad, 'err'); return; }
    const prog = $('pb-progress'); prog.style.display = 'block'; prog.max = items.length; prog.value = 0;
    results = []; revealed = false; lastBlob = null;
    items.forEach(it => { it.state = 'wait'; it.msg = ''; });
    const zip = (typeof JSZip !== 'undefined') ? new JSZip() : null, used = Object.create(null), good = [];
    try{
      for(let i = 0; i < items.length; i++){
        if(window.__cancelActive && window.__cancelActive.cancelled) throw new CancelError();
        const it = items[i]; it.state = 'run'; it.msg = 'working…'; render();
        setStatus('pb-status', 'Protecting file ' + (i + 1) + ' of ' + items.length + ': ' + it.f.name);
        const pw = each ? window.protectPwGenerate() : p1;
        let r;
        try{ r = await protectOne(it.f, pw, { owner, perms, mode, strip }); }
        catch(e){ r = { st:'fail', msg:'could not be protected: ' + msgOf(e) }; }
        it.state = r.st; it.msg = r.msg;
        if(r.out && r.st !== 'fail'){
          const base = it.f.name.replace(/\.pdf$/i, '') + '-protected', key = base.toLowerCase();
          used[key] = (used[key] || 0) + 1;
          const name = (used[key] > 1 ? base + '-' + used[key] : base) + '.pdf';
          good.push({ name, out:r.out });
          if(zip) zip.file(name, r.out);
          results.push({ name, pw: each ? pw : '' });
        }
        prog.value = i + 1; render();
      }
      if(!good.length){
        setStatus('pb-status', 'No file could be protected, so nothing was downloaded.', 'err');
        showCard(0, items.length); return;
      }
      if(window.__cancelActive && window.__cancelActive.cancelled) throw new CancelError();
      if(good.length === 1){ lastBlob = new Blob([good[0].out], { type:'application/pdf' }); lastName = good[0].name; }
      else {
        if(!zip) throw new Error('The ZIP library did not load. Check your connection and reload the page.');
        setStatus('pb-status', 'Packing the ZIP…');
        lastBlob = await zip.generateAsync({ type:'blob', compression:'STORE' }); lastName = 'protected-pdfs.zip';
      }
      setStatus('pb-status', 'Done — ' + good.length + ' of ' + items.length + ' protected and verified' + (each ? '. Download the password list and keep it apart from the ZIP.' : '. Passwords cleared from this page.'), good.length === items.length ? 'ok' : '');
      download(lastBlob, lastName, good.length === 1 ? 'application/pdf' : 'application/zip', 'pb-status');
      if(!each) clearPw();
      showCard(good.length, items.length);
    } catch(e) {
      results = null;
      throw e;
    } finally { prog.style.display = 'none'; render(); }
  });
  applyPwMode(); render();
})();

});
