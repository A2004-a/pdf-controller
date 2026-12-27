/* Protect: Verification Result Card & Password Clear */
/* Protect step 1: re-open the encrypted file to prove it works, show a result card, clear the passwords */
const PdfVerify = (function(){
  const $ = id => document.getElementById(id);
  const LIMIT = 60*1024*1024, STEP_MS = 30000;
  const MASK = 4|8|16|32|256|512|1024|2048;
  const timeout = (p, ms, label) => { let t; return Promise.race([p, new Promise((_,rej)=>{ t = setTimeout(()=>{ const e = new Error(label + ' took too long'); e.name = 'TimeoutError'; rej(e); }, ms); })]).finally(()=>clearTimeout(t)); };
  const lat = u => new TextDecoder('latin1').decode(u);
  const msgOf = e => String((e && e.message) || e || 'unknown problem').slice(0, 140);

  /* open with pdf.js; sort failures into "needs/rejects a password" and "anything else" */
  async function tryOpen(bytes, pw){
    const task = pdfjsLib.getDocument({ data:new Uint8Array(bytes), password:pw, isEvalSupported:false, disableAutoFetch:true, disableStream:true });
    try{ return { ok:true, pdf: await timeout(task.promise, STEP_MS, 'Opening the file') }; }
    catch(e){ try{ task.destroy(); }catch(_){} return { ok:false, kind: (e && e.name === 'PasswordException') ? 'password' : 'other', err:e }; }
  }
  async function drawPage(pdf, n){
    const page = await timeout(pdf.getPage(n), STEP_MS, 'Reading page ' + n);
    const b = page.getViewport({scale:1}), sc = Math.min(0.25, 600 / Math.max(b.width, b.height, 1));
    const vp = page.getViewport({scale:sc}), cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.ceil(vp.width)); cv.height = Math.max(1, Math.ceil(vp.height));
    let rt = null;
    try{
      rt = page.render({ canvasContext: cv.getContext('2d'), viewport: vp });
      await timeout(rt.promise, STEP_MS, 'Drawing page ' + n);
    }catch(e){
      if(rt) try{ rt.cancel(); }catch(_){}
      throw e;
    }finally{
      try{ page.cleanup(); }catch(_){}
      cv.width = cv.height = 0;
    }
  }

  async function run(out, o){
    const checks = [], add = (s, t) => checks.push({ s, t });
    try{
      if(lat(out.subarray(0, 8)).indexOf('%PDF-') !== 0) add('fail', 'The file does not start like a PDF.');
      const tail = lat(out.subarray(Math.max(0, out.length - 65536)));
      const scan = /\/Encrypt\b/.test(tail) ? tail : lat(out.subarray(0, Math.min(out.length, 65536)));
      if(/\/Encrypt\b/.test(scan)) add('ok', /\/AESV3/.test(scan) ? 'AES-256 encryption is switched on in the file.' : /\/AESV2/.test(scan) ? 'AES-128 encryption is switched on in the file.' : 'Encryption is switched on in the file.');
      else add('fail', 'No encryption entry was found in the file.');

      if(!window.pdfjsLib){ add('warn', 'The checking library did not load, so only a quick check was done.'); }
      else if(out.length > LIMIT){ add('warn', 'This file is very large, so only a quick check was done (a full re-open could freeze a phone).'); }
      else {
        if(o.pwOn){
          const r0 = await tryOpen(out, undefined);
          if(r0.ok){ try{ r0.pdf.destroy(); }catch(_){} add('fail', 'It opened WITHOUT a password. The lock is not working.'); }
          else if(r0.kind === 'password') add('ok', 'It asks for a password before opening.');
          else add('fail', 'The protected file could not be read: ' + msgOf(r0.err));
          const rw = await tryOpen(out, o.pw + 'x');
          if(rw.ok){ try{ rw.pdf.destroy(); }catch(_){} add('fail', 'A wrong password also opened it. The lock is not working.'); }
          else if(rw.kind === 'password') add('ok', 'A wrong password is turned away.');
        }
        const m = await tryOpen(out, o.pwOn ? o.pw : undefined);
        if(!m.ok){
          add('fail', m.kind === 'password' ? 'Your password does not open the new file.' : 'The new file could not be opened: ' + msgOf(m.err));
        } else {
          const pdf = m.pdf;
          try{
            add('ok', o.pwOn ? 'Your password opens it.' : 'It opens normally (no open password was set).');
            if(pdf.numPages === o.pages) add('ok', 'All ' + o.pages + (o.pages === 1 ? ' page is' : ' pages are') + ' there.');
            else add('fail', 'Page count changed: ' + o.pages + ' before, ' + pdf.numPages + ' after.');
            try{
              await drawPage(pdf, 1);
              if(pdf.numPages > 1) await drawPage(pdf, pdf.numPages);
              add('ok', pdf.numPages > 1 ? 'The first and last page draw correctly.' : 'The page draws correctly.');
            }catch(e){ add('warn', 'Could not draw a test page (' + msgOf(e) + '). The password still works.'); }
            if(o.permOn){
              try{
                const pr = await pdf.getPermissions();
                const got = pr ? pr.reduce((a, b) => a | b, 0) & MASK : MASK;
                const exp = PdfCrypt.permBits(o.perms) & MASK;
                if(got === exp) add('ok', 'Reader limits match what you chose.');
                else add('warn', 'A reader reports different limits than you chose.');
              }catch(e){ add('warn', 'Could not read the limits back (' + msgOf(e) + ').'); }
            }
            if(o.strip){
              try{
                const meta = await pdf.getMetadata(), info = meta.info || {}, left = [];
                ['Title','Author','Subject','Keywords','Creator','Producer','CreationDate','ModDate'].forEach(k => {
                  if(o.lock && (k === 'Creator' || k === 'Producer')) return;
                  if(info[k]) left.push(k);
                });
                if(meta.metadata) left.push('XMP');
                if(left.length) add('warn', 'Some hidden data is still in the file: ' + left.join(', ') + '.');
                else add('ok', 'No author, software or date info is left in the file.');
              }catch(e){ /* metadata is a bonus check */ }
            }
          } finally { try{ pdf.destroy(); }catch(_){} }
        }
      }
    }catch(e){ add('warn', 'The check stopped early: ' + msgOf(e)); }
    const status = checks.some(c => c.s === 'fail') ? 'fail' : checks.some(c => c.s === 'warn') ? 'warn' : 'pass';
    return { status, checks };
  }

  const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; };
  let lastOut = null;
  function hide(){ lastOut = null; const b = $('protect-verify'); if(b){ b.hidden = true; b.textContent = ''; } }
  function saveAgain(name){
    if(!lastOut) return;
    const url = URL.createObjectURL(new Blob([lastOut], { type:'application/pdf' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }
  function show(v, c){
    const box = $('protect-verify'); if(!box) return;
    lastOut = c.out || null;
    box.textContent = ''; box.hidden = false; box.className = 'pt-verify ' + v.status;
    const head = el('div', 'pt-v-head'), tx = el('div');
    head.appendChild(el('div', 'pt-v-ic', v.status === 'pass' ? '✅' : v.status === 'warn' ? '⚠️' : '⛔')).setAttribute('aria-hidden', 'true');
    tx.appendChild(el('div', 'pt-v-title', v.status === 'pass' ? 'Verified: your PDF is protected' : v.status === 'warn' ? 'Protected, with a few notes' : 'The check failed, nothing was downloaded'));
    const fmt = (typeof formatBytes === 'function') ? formatBytes : (n => Math.round(n / 1024) + ' KB');
    tx.appendChild(el('div', 'pt-v-meta', c.name + ' · ' + c.pages + (c.pages === 1 ? ' page' : ' pages') + ' · ' + fmt(c.before) + ' → ' + fmt(c.after)));
    head.appendChild(tx); box.appendChild(head);
    const ul = el('ul', 'pt-v-list');
    v.checks.forEach(k => { const li = el('li', k.s); li.appendChild(el('b', null, k.s === 'ok' ? '✓' : k.s === 'warn' ? '!' : '✕')); li.appendChild(el('span', null, k.t)); ul.appendChild(li); });
    box.appendChild(ul);
    if(c.cleared){
      box.appendChild(el('div', 'pt-v-note', '🧼 The password boxes on this page are now empty. ' + (c.pwOn ? 'Make sure you saved your password: there is no way to recover it.' : '')));
    } else if(v.status === 'fail'){
      box.appendChild(el('div', 'pt-v-note warn', 'Nothing was saved. Try again, or choose a different file. If it keeps failing, please report it.'));
    }
    const row = el('div', 'pt-v-btns');
    if(c.out){
      const again = el('button', 'pt-mini', '⬇ Download again'); again.type = 'button';
      again.addEventListener('click', () => saveAgain(c.name)); row.appendChild(again);
    }
    const next = el('button', 'pt-mini', c.out ? '＋ Protect another file' : 'Close'); next.type = 'button';
    next.addEventListener('click', () => {
      if(c.out){ const clr = $('protect-file-clear'); if(clr) clr.click(); }
      hide();
    });
    row.appendChild(next); box.appendChild(row);
    if(box.scrollIntoView) box.scrollIntoView({ behavior:'smooth', block:'nearest' });
  }
  /* empty the password boxes, hide them again and refresh the strength meter / summary */
  function clearPasswords(){
    ['protect-pw', 'protect-pw2', 'protect-owner'].forEach(id => {
      const e = $(id); if(!e) return;
      e.value = ''; e.type = 'password';
      e.dispatchEvent(new Event('input', { bubbles:true }));
    });
    const eye = $('protect-pw-eye');
    if(eye){ eye.setAttribute('aria-pressed', 'false'); eye.setAttribute('aria-label', 'Show password'); }
    const cp = $('protect-pw-copy'); if(cp) cp.hidden = true;
  }
  return { run, show, hide, clearPasswords, open: tryOpen, draw: drawPage };
})();
window.protectVerify = PdfVerify;
