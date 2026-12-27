/* Protect: Unlock Mode (remove a known password) */
window.addEventListener('DOMContentLoaded', function(){
if(typeof setupDrop !== 'function') return; /* libraries failed to load: the banner already explains it */
/* Protect step 4: Unlock mode (remove a password you know), built on the Unlock engine */
(function(){
  const $ = id => document.getElementById(id), root = $('protect');
  if(!root || !$('pu-drop') || typeof PdfUnlock === 'undefined') return;
  let file = null, bytes = null, info = null, lastOut = null, lastName = '', loadSeq = 0;
  const MASK = 4|8|16|32|256|512|1024|2048;
  const msgOf = e => String((e && e.message) || e || 'unknown problem').slice(0, 140);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; };

  /* ---- mode bar ---- */
  const panes = { lock: $('protect-lock-mode'), unlock: $('protect-unlock-mode'), change: $('protect-change-mode'), batch: $('protect-batch-mode') };
  function setMode(m){
    Object.keys(panes).forEach(k => { if(panes[k]) panes[k].hidden = (k !== m); });
    root.querySelectorAll('[data-pmode]').forEach(b => { const on = b.dataset.pmode === m; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
  }
  root.querySelectorAll('[data-pmode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.pmode)));
  window.protectSetMode = setMode;

  /* ---- result card ---- */
  function hideCard(){ lastOut = null; const c = $('pu-verify'); if(c){ c.hidden = true; c.textContent = ''; } }
  function showCard(v, ctx){
    const box = $('pu-verify'); lastOut = ctx.out || null;
    box.textContent = ''; box.hidden = false; box.className = 'pt-verify ' + v.status;
    const head = el('div', 'pt-v-head'), tx = el('div');
    head.appendChild(el('div', 'pt-v-ic', v.status === 'pass' ? '✓' : v.status === 'warn' ? '!' : '✕')).setAttribute('aria-hidden', 'true');
    tx.appendChild(el('div', 'pt-v-title', v.status === 'pass' ? 'Verified: the new copy is unlocked' : v.status === 'warn' ? 'Unlocked, with a few notes' : 'The check failed, nothing was downloaded'));
    tx.appendChild(el('div', 'pt-v-meta', ctx.name + ' · ' + ctx.pages + (ctx.pages === 1 ? ' page' : ' pages') + ' · ' + formatBytes(ctx.before) + ' → ' + formatBytes(ctx.after)));
    head.appendChild(tx); box.appendChild(head);
    const ul = el('ul', 'pt-v-list');
    v.checks.forEach(k => { const li = el('li', k.s); li.appendChild(el('b', null, k.s === 'ok' ? '✓' : k.s === 'warn' ? '!' : '✕')); li.appendChild(el('span', null, k.t)); ul.appendChild(li); });
    box.appendChild(ul);
    if(ctx.cleared) box.appendChild(el('div', 'pt-v-note', 'The password box is now empty. Your original protected file was not changed.'));
    const row = el('div', 'pt-v-btns');
    if(ctx.out){
      const again = el('button', 'pt-mini', 'Download again'); again.type = 'button';
      again.addEventListener('click', () => {
        if(!lastOut) return;
        const url = URL.createObjectURL(new Blob([lastOut], { type:'application/pdf' }));
        const a = document.createElement('a'); a.href = url; a.download = ctx.name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 15000);
      });
      row.appendChild(again);
    }
    const next = el('button', 'pt-mini', ctx.out ? '＋ Unlock another file' : 'Close'); next.type = 'button';
    next.addEventListener('click', () => { reset(); });
    row.appendChild(next); box.appendChild(row);
    if(box.scrollIntoView) box.scrollIntoView({ behavior:'smooth', block:'nearest' });
  }

  function reset(){
    file = null; bytes = null; info = null; hideCard();
    $('pu-filename').textContent = ''; $('pu-pw').value = ''; $('pu-pw').type = 'password';
    $('pu-pw-row').hidden = true; $('pu-go').disabled = true; setStatus('pu-status', '');
    const d = $('pu-drop'); if(d && d.focus) d.focus();
  }

  /* ---- load a file ---- */
  async function load(f){
    const seq = ++loadSeq;
    file = f; bytes = null; info = null; hideCard();
    $('pu-go').disabled = true; $('pu-pw-row').hidden = true; $('pu-pw').value = '';
    $('pu-filename').textContent = f.name + ' — ' + formatBytes(f.size);
    setStatus('pu-status', 'Checking the PDF…');
    try{
      const data = new Uint8Array(await f.arrayBuffer()); if(seq !== loadSeq) return;
      const inf = await PdfUnlock.inspect(PDFLib, PdfCrypt, data); if(seq !== loadSeq) return;
      bytes = data; info = inf;
      if(!info.encrypted){ setStatus('pu-status', 'This PDF is not protected, so there is nothing to unlock.'); return; }
      if(info.unsupported){ setStatus('pu-status', info.unsupported, 'err'); return; }
      if(info.needsPassword){ $('pu-pw-row').hidden = false; setStatus('pu-status', 'This PDF needs a password to open. Type it above, then tap the button.'); setTimeout(() => { try{ $('pu-pw').focus(); }catch(e){} }, 50); }
      else setStatus('pu-status', 'This PDF opens without a password but has limits (printing, copying or editing). Tap the button to remove them.');
      $('pu-go').disabled = false;
    }catch(err){ if(seq !== loadSeq) return; file = null; bytes = null; info = null; $('pu-filename').textContent = ''; setStatus('pu-status', 'Could not read this PDF: ' + (/failed to parse|pdf header|xref|invalid pdf/i.test(String(err && err.message)) ? friendlyError(err) : msgOf(err)), 'err'); }
  }
  setupDrop('pu-drop', 'pu-input', files => { if(files && files[0]) load(files[0]); }, false, isPdfFile, 'pu-status');
  window.protectUnlockLoad = f => { setMode('unlock'); return load(f); };
  const gu = $('protect-goto-unlock');
  if(gu) gu.addEventListener('click', () => { if(window.protectFile) window.protectUnlockLoad(window.protectFile); else setMode('unlock'); });

  $('pu-eye').addEventListener('click', () => {
    const show = $('pu-pw').type === 'password';
    $('pu-pw').type = show ? 'text' : 'password';
    $('pu-eye').setAttribute('aria-pressed', show ? 'true' : 'false');
    $('pu-eye').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });
  $('pu-pw').addEventListener('keydown', e => { if(e.key === 'Enter' && !$('pu-go').disabled){ e.preventDefault(); $('pu-go').click(); } });

  /* ---- check the unlocked copy, then save it ---- */
  async function verify(out, pages){
    const checks = [], add = (s, t) => checks.push({ s, t });
    try{
      const tail = new TextDecoder('latin1').decode(out.subarray(Math.max(0, out.length - 16384)));
      if(/\/Encrypt\b/.test(tail)) add('fail', 'The new file still has an encryption entry.');
      else add('ok', 'The new file has no password and no limits.');
      const PV = window.protectVerify;
      if(!window.pdfjsLib || !PV) add('warn', 'The checking library did not load, so only a quick check was done.');
      else if(out.length > 60 * 1024 * 1024) add('warn', 'This file is very large, so only a quick check was done.');
      else {
        const m = await PV.open(out, undefined);
        if(!m.ok) add('fail', m.kind === 'password' ? 'The new file still asks for a password.' : 'The new file could not be opened: ' + msgOf(m.err));
        else {
          const pdf = m.pdf;
          try{
            add('ok', 'It opens with no password.');
            if(pdf.numPages === pages) add('ok', 'All ' + pages + (pages === 1 ? ' page is' : ' pages are') + ' there.');
            else add('fail', 'Page count changed: ' + pages + ' before, ' + pdf.numPages + ' after.');
            try{ await PV.draw(pdf, 1); if(pdf.numPages > 1) await PV.draw(pdf, pdf.numPages); add('ok', pdf.numPages > 1 ? 'The first and last page draw correctly.' : 'The page draws correctly.'); }
            catch(e){ add('warn', 'Could not draw a test page (' + msgOf(e) + ').'); }
            try{
              const pr = await pdf.getPermissions();
              const got = pr ? pr.reduce((a, b) => a | b, 0) & MASK : MASK;
              if(got === MASK) add('ok', 'Printing, copying and editing limits are gone.'); else add('warn', 'A reader still reports some limits.');
            }catch(e){}
          } finally { try{ pdf.destroy(); }catch(_){} }
        }
      }
    }catch(e){ add('warn', 'The check stopped early: ' + msgOf(e)); }
    return { status: checks.some(c => c.s === 'fail') ? 'fail' : checks.some(c => c.s === 'warn') ? 'warn' : 'pass', checks };
  }

  withBusy($('pu-go'), 'Unlocking…', async () => {
    if(!bytes){ setStatus('pu-status', 'Please choose a PDF first.', 'err'); return; }
    const pw = $('pu-pw').value;
    if(info && info.needsPassword && !pw){ setStatus('pu-status', 'Type the password first.', 'err'); return; }
    const prog = $('pu-progress'); prog.style.display = 'block'; hideCard();
    try{
      setStatus('pu-status', 'Unlocking…');
      const r = await PdfUnlock.unlock(PDFLib, PdfCrypt, bytes, pw);
      if(r.notEncrypted){ setStatus('pu-status', 'This PDF is not protected, so there is nothing to unlock.'); return; }
      const base = file.name.replace(/\.pdf$/i, ''), name = base + '-unlocked.pdf';
      setStatus('pu-status', 'Checking the unlocked copy…');
      const v = await verify(r.bytes, r.pages);
      const ctx = { name, before: bytes.length, after: r.bytes.length, pages: r.pages };
      if(v.status === 'fail'){
        showCard(v, Object.assign(ctx, { out: null, cleared: false }));
        setStatus('pu-status', 'The check failed, so nothing was downloaded. Your original file was not changed.', 'err');
        return;
      }
      if(window.__cancelActive && window.__cancelActive.cancelled) throw new CancelError();
      setStatus('pu-status', 'Done — ' + r.pages + ' page(s) unlocked' + (r.who === 'owner' ? ' using the owner password' : '') + '. The saved copy has no password and no limits.', 'ok');
      download(r.bytes, name, 'application/pdf', 'pu-status');
      $('pu-pw').value = ''; $('pu-pw').type = 'password'; $('pu-eye').setAttribute('aria-pressed', 'false'); $('pu-eye').setAttribute('aria-label', 'Show password');
      showCard(v, Object.assign(ctx, { out: r.bytes, cleared: true }));
    }catch(err){
      if(err && err.name === 'CancelError') throw err;
      setStatus('pu-status', (err && err.name === 'WrongPassword') ? err.message + ' Check it and try again.' : 'Error: ' + msgOf(err), 'err');
    } finally { prog.style.display = 'none'; }
  });
})();

});
