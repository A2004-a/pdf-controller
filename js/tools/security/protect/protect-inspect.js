/* Protect: File Card, Early Check & Live Summary */
/* Protect step 6: file card (name, size, pages), early already-protected check, live "what will be applied" summary */
(function(){
  const $ = id => document.getElementById(id);
  const card = $('protect-file-card'), go = $('protect-go'), root = $('protect');
  if(!card || !go || !root) return;
  const st = window.protectState = { has:false, checking:false, encrypted:false, pages:0, token:0 };
  const BIG = 80*1024*1024;   /* above this, skip the full parse so the phone stays responsive */
  const bytesLabel = n => (typeof formatBytes === 'function') ? formatBytes(n) : (Math.round(n/1024) + ' KB');

  function paintFile(file, kind){
    card.hidden = !file;
    $('protect-filename').style.display = file ? 'none' : '';
    if(!file) return;
    $('protect-file-ic').textContent = kind === 'bad' ? '🔒' : '📄';
    $('protect-file-name').textContent = file.name;
    const pg = st.pages ? ' · ' + st.pages + (st.pages === 1 ? ' page' : ' pages') : '';
    $('protect-file-meta').textContent = bytesLabel(file.size) + pg;
    const b = $('protect-file-badge');
    b.className = 'pt-badge ' + kind;
    b.textContent = kind === 'wait' ? 'Checking…' : kind === 'bad' ? '🔒 Already protected' : '✓ Not protected yet, ready';
    const al = $('protect-file-alert');
    if(kind === 'bad'){
      al.hidden = false; ['protect-goto-unlock','protect-goto-change'].forEach(i => { const g = $(i); if(g) g.hidden = false; });
      al.textContent = 'This PDF already has a password or edit limits. Adding new protection on top of it could damage the file, so Apply is switched off. Use Unlock or Change password above to handle this file.';
    } else { al.hidden = true; al.textContent = ''; ['protect-goto-unlock','protect-goto-change'].forEach(i => { const g = $(i); if(g) g.hidden = true; }); }
  }

  async function inspect(file){
    const my = ++st.token;
    st.has = true; st.checking = true; st.encrypted = false; st.pages = 0;
    paintFile(file, 'wait'); sync();
    let enc = false, pages = 0;
    try{
      if(file.size > BIG){
        /* very large file: cheap text check for the /Encrypt marker only */
        const dec = b => { let t=''; for(let i=0;i<b.length;i++) t += String.fromCharCode(b[i]); return t; };
        const head = dec(new Uint8Array(await file.slice(0,1024).arrayBuffer()));
        const tail = dec(new Uint8Array(await file.slice(Math.max(0,file.size-4096)).arrayBuffer()));
        enc = /\/Encrypt\b/.test(head) || /\/Encrypt\b/.test(tail);
      } else {
        const buf = await file.arrayBuffer();
        let parsed = false;
        try{
          const d = await PDFLib.PDFDocument.load(buf, {ignoreEncryption:true, updateMetadata:false, throwOnInvalidObject:false});
          parsed = true; enc = !!d.isEncrypted;
          if(!enc){ try{ pages = d.getPageCount(); }catch(e){} }
        }catch(e){ parsed = false; }
        if(!parsed && !enc && window.pdfjsLib){
          try{
            const pdf = await pdfjsLib.getDocument({data:new Uint8Array(buf.slice(0))}).promise;
            pages = pdf.numPages; try{ pdf.destroy(); }catch(e){}
          }catch(e){ if(e && e.name === 'PasswordException') enc = true; }
        }
      }
    }catch(e){ /* unreadable: Apply will explain the problem */ }
    if(my !== st.token) return;     /* a newer file was chosen meanwhile */
    st.checking = false; st.encrypted = enc; st.pages = pages;
    paintFile(file, enc ? 'bad' : 'ok'); sync();
  }
  window.protectInspect = inspect;

  $('protect-file-clear').addEventListener('click', ()=>{
    st.token++; st.has = false; st.checking = false; st.encrypted = false; st.pages = 0;
    if(window.protectVerify && window.protectVerify.clearPasswords) window.protectVerify.clearPasswords();
    if(window.protectResetFile) window.protectResetFile();
    paintFile(null); sync();
    const d = $('protect-drop'); if(d && d.focus) d.focus();
  });

  /* ---------- live summary ---------- */
  const val = id => { const e = $(id); return e ? e.value : ''; };
  const chk = id => { const e = $(id); return !!(e && e.checked); };
  function collect(){
    const pwOn = chk('protect-pw-on'), permOn = chk('protect-perm-on');
    const perms = {}; ['print','printHi','copy','edit','assemble','annotate','forms','access'].forEach(k => perms[k] = chk('protect-perm-'+k));
    if(!perms.print) perms.printHi = true;      /* no printing at all: the quality switch does not matter */
    return { pwOn, permOn, perms, p1: val('protect-pw'), p2: val('protect-pw2'), owner: val('protect-owner'),
             mode: val('protect-enc-mode') === 'aes128' ? 'aes128' : 'aes256', banner: val('protect-banner'), strip: chk('protect-strip-meta'), lock: chk('protect-lock-meta') };
  }
  function chip(icon, text, on, jump, warn){
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pt-chip' + (on ? ' on' : '') + (warn ? ' warn' : '');
    b.dataset.jump = jump; b.textContent = icon + ' ' + text;
    b.setAttribute('aria-label', text + '. Tap to change.');
    return b;
  }
  const BANNER_TXT = { confidential:'Top banner', internal:'Bottom banner', both:'Top & bottom banners', custom:'Custom banner' };
  let lastDesired = true;
  function sync(){
    const c = collect();
    const box = $('protect-chips'); box.textContent = '';
    const noPw = c.pwOn && !c.p1;
    box.appendChild(chip('🔑', c.pwOn ? (noPw ? 'Open password: type one' : 'Open password (' + (c.mode === 'aes128' ? 'AES-128' : 'AES-256') + ')') : 'No open password', c.pwOn, 'protect-sec-pw', noPw));
    const lim = ['print','printHi','copy','edit','assemble','annotate','forms','access'].filter(k => !c.perms[k]);
    const limName = { print:'printing', printHi:'high-quality printing', copy:'copying', edit:'editing', assemble:'page changes', annotate:'comments', forms:'form filling', access:'screen readers' };
    box.appendChild(chip('🚫', c.permOn ? (lim.length ? 'Blocks ' + lim.map(k=>limName[k]).join(', ') : 'Limits: nothing blocked yet') : 'No limits', c.permOn && lim.length > 0, 'protect-sec-pw', c.permOn && !lim.length));
    const bOn = c.banner !== 'none';
    box.appendChild(chip('🏷️', bOn ? (BANNER_TXT[c.banner] || 'Banner') : 'No banner', bOn, 'protect-sec-banner'));
    box.appendChild(chip('🧹', c.strip ? 'Hidden data removed' : 'Hidden data kept', c.strip, 'protect-sec-clean'));
    if(c.lock) box.appendChild(chip('🏁', 'PDF Controller producer label', true, 'protect-sec-clean'));

    const nothing = !c.pwOn && !c.permOn && !bOn && !c.strip && !c.lock;
    const enc = c.pwOn || c.permOn;
    let problem = '';
    if(enc && window.protectPwProblem){
      /* show password mistakes live, but only once something has been typed so a fresh page is not red */
      const touched = c.p1 || c.p2 || c.owner || c.permOn || c.mode === 'aes128';
      if(touched) problem = window.protectPwProblem({needOpen:c.pwOn, needPerm:c.permOn, p1:c.p1, p2:c.p2, owner:c.owner, perms:c.perms, mode:c.mode}) || '';
    }
    const note = $('protect-sum-note');
    note.className = 'pt-sum-note';
    if(!st.has) note.textContent = 'Choose a PDF above to begin.';
    else if(st.checking) note.textContent = 'Checking the file…';
    else if(st.encrypted) note.textContent = 'Apply is off because this file is already protected.';
    else if(nothing) note.textContent = 'Nothing selected yet. Turn on a password, a banner or clean-up.';
    else if(problem){ note.textContent = problem; note.className = 'pt-sum-note err'; }
    else note.textContent = enc ? 'Order: banner and clean-up first, then the encryption is sealed last so nothing can be changed afterwards.' : 'No password: the file will be saved without encryption.';
    $('protect-sum-tools').hidden = !bOn;

    const want = st.has && !st.checking && !st.encrypted && !nothing;
    lastDesired = want;
    if(!go.classList.contains('busy')){
      if(go.disabled === want) go.disabled = !want;
      const label = enc ? '🔒 Encrypt & Download' : 'Apply & Download';
      if(go.textContent !== label) go.textContent = label;
    }
  }
  /* withBusy() re-enables the button when a job ends: put it back to what the state says */
  new MutationObserver(()=>{
    if(go.classList.contains('busy')) return;
    const want = lastDesired;
    if(go.disabled === want) go.disabled = !want;
  }).observe(go, {attributes:true, attributeFilter:['disabled','class']});

  root.addEventListener('input', sync);
  root.addEventListener('change', sync);
  root.addEventListener('click', e => {
    const j = e.target.closest && e.target.closest('[data-jump]');
    if(j){
      const t = $(j.dataset.jump);
      if(t && t.scrollIntoView) t.scrollIntoView({behavior:'smooth', block:'center'});
    }
    setTimeout(sync, 0);     /* generate / show-password buttons change fields without a bubbling input event */
  });
  $('protect-sum-nobanner').addEventListener('click', ()=>{
    const sel = $('protect-banner');
    sel.value = 'none';
    sel.dispatchEvent(new Event('change', {bubbles:true}));
    sync();
  });
  sync();
})();
