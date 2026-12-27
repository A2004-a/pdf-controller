/* Protect: Change Password Mode */
window.addEventListener('DOMContentLoaded', function(){
if(typeof setupDrop !== 'function') return; /* libraries failed to load: the banner already explains it */
/* Protect step 5: change the password on an already-protected PDF (unlock with the old password, lock again with the new one) */
(function(){
  const $ = id => document.getElementById(id), root = $('protect');
  if(!root || !$('pc-drop') || typeof PdfUnlock === 'undefined') return;
  let file = null, bytes = null, info = null, perms0 = null, limited = false, lastOut = null, loadSeq = 0;
  const msgOf = e => String((e && e.message) || e || 'unknown problem').slice(0, 140);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; };
  const PW = ['pc-old','pc-new','pc-new2','pc-owner'];

  function permsFromP(P, R){
    const on = b => (P & b) !== 0, low = R < 3;
    return { print:on(4), printHi: low ? on(4) : on(2048), edit:on(8), copy:on(16), annotate:on(32), forms: low ? on(32) : on(256), access: low ? true : on(512), assemble: low ? on(8) : on(1024) };
  }
  const NAMES = { print:'printing', printHi:'high-quality printing', edit:'editing', copy:'copying', annotate:'comments', forms:'form filling', access:'screen readers', assemble:'page changes' };

  function paintMeter(){
    const r = window.protectPwStrength ? window.protectPwStrength($('pc-new').value) : { level:0, label:'', tip:'' };
    $('pc-meter').dataset.level = String(r.level);
    $('pc-strength').textContent = r.level ? r.label + (r.tip ? ' · ' + r.tip : '') : '';
  }
  $('pc-new').addEventListener('input', () => { paintMeter(); $('pc-copy').hidden = !$('pc-new').value; });
  function setTypes(t){ PW.forEach(id => { const e = $(id); if(e) e.type = t; }); }
  $('pc-eye').addEventListener('click', () => {
    const show = $('pc-new').type === 'password';
    setTypes(show ? 'text' : 'password');
    $('pc-eye').setAttribute('aria-pressed', show ? 'true' : 'false');
    $('pc-eye').setAttribute('aria-label', show ? 'Hide passwords' : 'Show passwords');
  });
  $('pc-gen').addEventListener('click', () => {
    if(!window.protectPwGenerate) return;
    const g = window.protectPwGenerate();
    $('pc-new').value = g; $('pc-new2').value = g;
    if($('pc-new').type === 'password') $('pc-eye').click();
    paintMeter(); $('pc-copy').hidden = false;
  });
  let cpTimer = 0; const cpLabel = $('pc-copy').textContent;
  $('pc-copy').addEventListener('click', async () => {
    const inp = $('pc-new'), v = inp.value; if(!v) return;
    let ok = false;
    try{ await navigator.clipboard.writeText(v); ok = true; }catch(e){
      const wasPw = inp.type === 'password';
      try{ if(wasPw) inp.type = 'text'; inp.select(); ok = document.execCommand('copy'); }catch(e2){}
      finally{ if(wasPw) inp.type = 'password'; }
    }
    clearTimeout(cpTimer); $('pc-copy').textContent = ok ? '✓ Copied' : 'Copy failed, select it by hand';
    cpTimer = setTimeout(() => { $('pc-copy').textContent = cpLabel; }, 1800);
  });
  $('pc-keep').addEventListener('change', () => { $('pc-owner-row').hidden = !$('pc-keep').checked; });

  function clearPw(){
    PW.forEach(id => { const e = $(id); if(e){ e.value = ''; e.type = 'password'; } });
    $('pc-eye').setAttribute('aria-pressed', 'false'); $('pc-eye').setAttribute('aria-label', 'Show passwords');
    $('pc-copy').hidden = true; paintMeter();
  }
  function hideCard(){ lastOut = null; const c = $('pc-verify'); if(c){ c.hidden = true; c.textContent = ''; } }
  function reset(){
    file = null; bytes = null; info = null; hideCard(); clearPw();
    $('pc-filename').textContent = ''; $('pc-form').hidden = true; $('pc-go').disabled = true; setStatus('pc-status', '');
    const d = $('pc-drop'); if(d && d.focus) d.focus();
  }
  function showCard(v, ctx){
    const box = $('pc-verify'); lastOut = ctx.out || null;
    box.textContent = ''; box.hidden = false; box.className = 'pt-verify ' + v.status;
    const head = el('div', 'pt-v-head'), tx = el('div');
    head.appendChild(el('div', 'pt-v-ic', v.status === 'pass' ? '✓' : v.status === 'warn' ? '!' : '✕')).setAttribute('aria-hidden', 'true');
    tx.appendChild(el('div', 'pt-v-title', v.status === 'pass' ? 'Verified: the new password works' : v.status === 'warn' ? 'New password set, with a few notes' : 'The check failed, nothing was downloaded'));
    tx.appendChild(el('div', 'pt-v-meta', ctx.name + ' · ' + ctx.pages + (ctx.pages === 1 ? ' page' : ' pages') + ' · ' + formatBytes(ctx.before) + ' → ' + formatBytes(ctx.after)));
    head.appendChild(tx); box.appendChild(head);
    const ul = el('ul', 'pt-v-list');
    v.checks.forEach(k => { const li = el('li', k.s); li.appendChild(el('b', null, k.s === 'ok' ? '✓' : k.s === 'warn' ? '!' : '✕')); li.appendChild(el('span', null, k.t)); ul.appendChild(li); });
    box.appendChild(ul);
    if(ctx.cleared) box.appendChild(el('div', 'pt-v-note', 'All password boxes are now empty. Your original file was not changed. Make sure you saved the new password: there is no way to recover it.'));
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
    const next = el('button', 'pt-mini', ctx.out ? '＋ Change another file' : 'Close'); next.type = 'button';
    next.addEventListener('click', reset); row.appendChild(next); box.appendChild(row);
    if(box.scrollIntoView) box.scrollIntoView({ behavior:'smooth', block:'nearest' });
  }

  async function load(f){
    const seq = ++loadSeq;
    file = f; bytes = null; info = null; hideCard(); clearPw();
    $('pc-go').disabled = true; $('pc-form').hidden = true;
    $('pc-filename').textContent = f.name + ' — ' + formatBytes(f.size);
    setStatus('pc-status', 'Checking the PDF…');
    try{
      const data = new Uint8Array(await f.arrayBuffer()); if(seq !== loadSeq) return;
      const inf = await PdfUnlock.inspect(PDFLib, PdfCrypt, data); if(seq !== loadSeq) return;
      bytes = data; info = inf;
      if(!info.encrypted){ setStatus('pc-status', 'This PDF is not protected yet. Use the Lock tab to add a password.'); return; }
      if(info.unsupported){ setStatus('pc-status', info.unsupported, 'err'); return; }
      perms0 = permsFromP(info.info.P, info.info.R);
      const lim = Object.keys(NAMES).filter(k => !perms0[k]);
      limited = lim.length > 0;
      $('pc-old-row').hidden = !info.needsPassword;
      $('pc-keep-row').hidden = !limited; $('pc-owner-row').hidden = !limited;
      $('pc-keep').checked = limited;
      $('pc-keep-label').textContent = limited ? 'Keep the current limits (no ' + lim.map(k => NAMES[k]).join(', no ') + ')' : '';
      $('pc-form').hidden = false; $('pc-go').disabled = false;
      setStatus('pc-status', info.needsPassword ? 'Type the current password, then choose a new one.' : 'This PDF opens without a password (it only has limits). Choose a new password to lock it.');
      if(info.needsPassword) setTimeout(() => { try{ $('pc-old').focus(); }catch(e){} }, 50);
    }catch(err){ if(seq !== loadSeq) return; file = null; bytes = null; info = null; $('pc-filename').textContent = ''; setStatus('pc-status', 'Could not read this PDF: ' + (/failed to parse|pdf header|xref|invalid pdf/i.test(String(err && err.message)) ? friendlyError(err) : msgOf(err)), 'err'); }
  }
  setupDrop('pc-drop', 'pc-input', files => { if(files && files[0]) load(files[0]); }, false, isPdfFile, 'pc-status');
  window.protectChangeLoad = f => { if(window.protectSetMode) window.protectSetMode('change'); return load(f); };
  const gc = $('protect-goto-change');
  if(gc) gc.addEventListener('click', () => { if(window.protectFile) window.protectChangeLoad(window.protectFile); else if(window.protectSetMode) window.protectSetMode('change'); });

  withBusy($('pc-go'), 'Changing…', async () => {
    if(!bytes || !info){ setStatus('pc-status', 'Please choose a protected PDF first.', 'err'); return; }
    const oldPw = $('pc-old').value, p1 = $('pc-new').value, p2 = $('pc-new2').value, owner = $('pc-owner').value;
    const mode = $('pc-mode').value === 'aes128' ? 'aes128' : 'aes256';
    const keep = limited && $('pc-keep').checked, perms = keep ? perms0 : {};
    if(info.needsPassword && !oldPw){ setStatus('pc-status', 'Type the current password first.', 'err'); return; }
    const bad = window.protectPwProblem ? window.protectPwProblem({ needOpen:true, needPerm:keep, p1, p2, owner, perms, mode }) : '';
    if(bad){ setStatus('pc-status', bad, 'err'); return; }
    const prog = $('pc-progress'); prog.style.display = 'block'; hideCard();
    try{
      setStatus('pc-status', 'Opening with the current password…');
      const r = await PdfUnlock.unlock(PDFLib, PdfCrypt, bytes, oldPw);
      if(r.notEncrypted){ setStatus('pc-status', 'This PDF is not protected yet. Use the Lock tab.'); return; }
      setStatus('pc-status', 'Locking with the new password (' + (mode === 'aes128' ? 'AES-128' : 'AES-256') + ')…');
      const out = await PdfCrypt.encrypt(PDFLib, r.bytes, { userPw:p1, ownerPw:owner, perms, mode });
      setStatus('pc-status', 'Checking the new file…');
      const PV = window.protectVerify;
      let v = PV ? await PV.run(out, { pwOn:true, pw:p1, permOn:keep, perms, pages:r.pages, strip:false, lock:false, mode }) : { status:'warn', checks:[{ s:'warn', t:'The checker did not load.' }] };
      if(PV && window.pdfjsLib && oldPw && oldPw !== p1 && out.length <= 60 * 1024 * 1024){
        try{
          const ro = await PV.open(out, oldPw);
          if(ro.ok){ try{ ro.pdf.destroy(); }catch(_){} v.checks.push({ s:'fail', t:'The OLD password still opens the file.' }); }
          else if(ro.kind === 'password') v.checks.push({ s:'ok', t:'The old password no longer works.' });
        }catch(e){}
        v.status = v.checks.some(c => c.s === 'fail') ? 'fail' : v.checks.some(c => c.s === 'warn') ? 'warn' : 'pass';
      }
      const base = file.name.replace(/\.pdf$/i, ''), name = base + '-new-password.pdf';
      const ctx = { name, before: bytes.length, after: out.length, pages: r.pages };
      if(v.status === 'fail'){
        showCard(v, Object.assign(ctx, { out:null, cleared:false }));
        setStatus('pc-status', 'The check failed, so nothing was downloaded. Your original file was not changed.', 'err');
        return;
      }
      if(window.__cancelActive && window.__cancelActive.cancelled) throw new CancelError();
      setStatus('pc-status', 'Done — new password set (' + (mode === 'aes128' ? 'AES-128' : 'AES-256') + ')' + (keep ? ', limits kept' : '') + '. Keep it safe: it cannot be recovered.' + (keep && !owner ? ' No owner password was set, so the limits cannot be changed later.' : ''), 'ok');
      download(out, name, 'application/pdf', 'pc-status');
      clearPw();
      showCard(v, Object.assign(ctx, { out, cleared:true }));
    }catch(err){
      if(err && err.name === 'CancelError') throw err;
      setStatus('pc-status', (err && err.name === 'WrongPassword') ? err.message + ' Check it and try again.' : 'Error: ' + msgOf(err), 'err');
    } finally { prog.style.display = 'none'; }
  });
})();

});
