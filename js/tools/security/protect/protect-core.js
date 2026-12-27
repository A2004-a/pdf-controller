/* Protect: Core UI & Encryption Wiring */
(function(){
if(window.__pdfcMissing) return;
// =============================================================================
// 10. PROTECT & SECURE PDF
// =============================================================================
let protectFile = null;
Object.defineProperty(window, 'protectFile', { get: () => protectFile, configurable: true });
setupDrop('protect-drop', 'protect-input', files => {
  if(!files.length) return;
  protectFile = files[0];
  if(window.protectVerify) window.protectVerify.hide();
  document.getElementById('protect-filename').textContent = protectFile.name;
  setStatus('protect-status', '');
  /* Step 6: inspect the file right away (pages, already protected?) and let the summary decide when Apply is available */
  if(window.protectInspect) window.protectInspect(protectFile);
  else document.getElementById('protect-go').disabled = false;
}, false, isPdfFile, 'protect-status');
window.protectResetFile = function(){
  protectFile = null;
  if(window.protectVerify) window.protectVerify.hide();
  document.getElementById('protect-filename').textContent = '';
  setStatus('protect-status', '');
};

document.getElementById('protect-banner').addEventListener('change', e=>{
  const customRow = document.getElementById('protect-custom-row');
  customRow.style.display = e.target.value === 'custom' ? 'flex' : 'none';
});

withBusy(document.getElementById('protect-go'), 'Applying…', async ()=>{
  if(!protectFile){ setStatus('protect-status', 'Please choose a PDF first.', 'err'); return; }
  if(window.protectState && window.protectState.encrypted){ setStatus('protect-status', 'This PDF is already protected. Remove its old password or limits in your PDF reader first, then choose it again.', 'err'); return; }
  const bannerChoice = document.getElementById('protect-banner').value;
  const customTop = document.getElementById('protect-custom-text').value.trim(), customBottom = document.getElementById('protect-custom-bottom').value.trim();
  const customText = customTop || (customBottom ? '' : 'PRIVILEGED & CONFIDENTIAL');
  const bannerColor = document.getElementById('protect-banner-color').value, bannerPages = document.getElementById('protect-banner-pages').value;
  const stripMeta = document.getElementById('protect-strip-meta').checked;
  const lockMeta = document.getElementById('protect-lock-meta').checked;
  const pwOn = document.getElementById('protect-pw-on').checked;
  const permOn = document.getElementById('protect-perm-on').checked;
  const pwVal = document.getElementById('protect-pw').value, pwVal2 = document.getElementById('protect-pw2').value;
  const ownerVal = document.getElementById('protect-owner').value;
  const permChk = k => document.getElementById('protect-perm-'+k).checked;
  const perms = permOn ? { print:permChk('print'), printHi:permChk('print') && permChk('printHi'), copy:permChk('copy'), edit:permChk('edit'), assemble:permChk('assemble'), annotate:permChk('annotate'), forms:permChk('forms'), access:permChk('access') } : {};
  const encOn = pwOn || permOn;
  const encMode = (document.getElementById('protect-enc-mode') || {}).value === 'aes128' ? 'aes128' : 'aes256';
  const encName = encMode === 'aes128' ? 'AES-128' : 'AES-256';
  if(encOn){
    const bad = window.protectPwProblem ? window.protectPwProblem({needOpen:pwOn, needPerm:permOn, p1:pwVal, p2:pwVal2, owner:ownerVal, perms, mode:encMode}) : '';
    if(bad){ setStatus('protect-status', bad, 'err'); return; }
  }
  const prog = document.getElementById('protect-progress');
  prog.style.display = 'block';
  setStatus('protect-status', 'Applying banner & cleaning metadata…');

  try {
    const bytes = await protectFile.arrayBuffer();
    const doc = await loadEditable(bytes);
    const pages = doc.getPages();
    prog.max = pages.length;
    prog.value = 0;

    /* Step 18: real metadata cleaning (Info dictionary, XMP stream, page-level hidden data) */
    const removed = [];
    if(stripMeta){
      try{
        const N = PDFLib.PDFName;
        const infoRef = doc.context.trailerInfo && doc.context.trailerInfo.Info;
        const info = infoRef ? doc.context.lookup(infoRef) : null;
        if(info && info.keys){
          info.keys().forEach(k=>{
            const nm = k.decodeText ? k.decodeText() : String(k).replace(/^\//,'');
            try{ info.delete(k); removed.push(nm); }catch(e){}
          });
        }
        if(doc.catalog.has(N.of('Metadata'))){ doc.catalog.delete(N.of('Metadata')); removed.push('XMP'); }
        let hidden = 0;
        pages.forEach(pg=>{ ['Metadata','PieceInfo'].forEach(k=>{ if(pg.node.has(N.of(k))){ pg.node.delete(N.of(k)); hidden++; } }); });
        if(hidden) removed.push('hidden page data ×'+hidden);
      }catch(e){
        /* fall back to blanking the standard fields */
        doc.setTitle(''); doc.setAuthor(''); doc.setSubject(''); doc.setKeywords([]); doc.setCreator(''); doc.setProducer('');
        removed.push('standard fields');
      }
    }
    if(lockMeta){
      doc.setProducer('PDF Controller');
      doc.setCreator('PDF Controller');
    }

    if(bannerChoice !== 'none'){
      const font = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
      const topBannerText = bannerChoice === 'custom' ? customText : (bannerChoice === 'internal' ? '' : 'CONFIDENTIAL — RESTRICTED DISTRIBUTION');
      const bottomBannerText = bannerChoice === 'custom' ? customBottom : (bannerChoice === 'confidential' ? '' : 'INTERNAL USE ONLY — NOT FOR REDISTRIBUTION');
      /* the standard font only covers Western characters: check before drawing */
      for(const t of [topBannerText, bottomBannerText]){
        if(!t) continue;
        try{ font.encodeText(t); }catch(e){
          setStatus('protect-status','The banner text has characters the built-in font can\u2019t draw (e.g. Hindi, Bengali, emoji). Use English letters, numbers and common punctuation.','err');
          return;
        }
      }
      /* draw a strip in VISUAL coordinates and map it to the page's raw space (handles /Rotate) */
      const stamp = (page, text, atTop, size, bg, fg, h)=>{
        const mb = page.getMediaBox(), rawCb = page.getCropBox();
        const x0 = Math.max(mb.x, rawCb.x), y0 = Math.max(mb.y, rawCb.y), x1 = Math.min(mb.x+mb.width, rawCb.x+rawCb.width), y1 = Math.min(mb.y+mb.height, rawCb.y+rawCb.height);
        const cb = (x1-x0>1 && y1-y0>1) ? {x:x0, y:y0, width:x1-x0, height:y1-y0} : mb;
        const W = cb.width, H = cb.height;
        let ang = ((Math.round((page.getRotation().angle || 0)/90)*90)%360+360)%360; if(ang===360) ang=0;
        const vw = (ang===90||ang===270) ? H : W, vh = (ang===90||ang===270) ? W : H;
        const map = (vx,vy)=> ang===90 ? {x:cb.x+W-vy,y:cb.y+vx} : ang===180 ? {x:cb.x+W-vx,y:cb.y+H-vy} : ang===270 ? {x:cb.x+vy,y:cb.y+H-vx} : {x:cb.x+vx,y:cb.y+vy};
        const by = atTop ? vh-h : 0;
        let fs = size; const tw0 = font.widthOfTextAtSize(text, fs);
        if(tw0 > vw-16) fs = Math.max(4, fs*(vw-16)/tw0);   /* shrink long text to fit */
        const tw = font.widthOfTextAtSize(text, fs);
        const r0 = map(0, by), t0 = map((vw-tw)/2, by + (h-fs*0.72)/2);
        const rot = PDFLib.degrees(ang);
        page.drawRectangle({ x:r0.x, y:r0.y, width:vw, height:h, color:bg, rotate:rot });
        page.drawText(text, { x:t0.x, y:t0.y, size:fs, font, color:fg, rotate:rot });
      };
      const PAL = { red:[[.78,.16,.16],[1,1,1]], dark:[[.12,.15,.22],[.92,.92,.92]], amber:[[.96,.62,.04],[.1,.1,.1]], blue:[[.12,.30,.62],[1,1,1]], green:[[.11,.50,.30],[1,1,1]] };
      const rgbOf = c => PDFLib.rgb(c[0],c[1],c[2]);
      const palTop = PAL[bannerColor === 'auto' ? 'red' : bannerColor], palBot = PAL[bannerColor === 'auto' ? 'dark' : bannerColor];
      let pgIdx = 0;
      for(const page of pages){
        const doIt = bannerPages !== 'first' || pgIdx === 0; pgIdx++;
        if(doIt && topBannerText) stamp(page, topBannerText, true, 9, rgbOf(palTop[0]), rgbOf(palTop[1]), 24);
        if(doIt && bottomBannerText) stamp(page, bottomBannerText, false, 8, rgbOf(palBot[0]), rgbOf(palBot[1]), 20);
        prog.value++;
      }
    }

    let out, verdict = null;
    const base = protectFile.name.replace(/\.pdf$/i,'');
    const PV = window.protectVerify;
    if(PV) PV.hide();
    if(encOn){
      setStatus('protect-status', 'Encrypting with ' + encName + '…');
      const plain = await doc.save({useObjectStreams:false});
      out = await PdfCrypt.encrypt(PDFLib, plain, {userPw: pwOn ? pwVal : '', ownerPw: ownerVal, perms, mode:encMode});
      /* Step 1 (new): re-open the finished file before it is saved, to prove the lock really works */
      if(PV){
        setStatus('protect-status', 'Checking the protected file…');
        verdict = await PV.run(out, { pwOn, pw:pwVal, permOn, perms, pages:pages.length, strip:stripMeta, lock:lockMeta, mode:encMode });
        if(verdict.status === 'fail'){
          PV.show(verdict, { name: base + '-protected.pdf', before: bytes.byteLength, after: out.length, pages: pages.length, out: null, cleared: false });
          setStatus('protect-status', 'The check failed, so nothing was downloaded. Your password boxes were left as they are so you can try again.', 'err');
          return;
        }
      }
    } else { out = await doc.save(); }
    if(window.__cancelActive && window.__cancelActive.cancelled) throw new CancelError();
    setStatus('protect-status', 'Done' + (bannerChoice!=='none'?' — banner added':'') + (stripMeta ? (removed.length ? ' — removed: '+removed.join(', ') : ' — no hidden metadata found') : '') + (encOn ? (pwOn ? ' — password added (' + encName + '). Keep it safe: it cannot be recovered.' : ' — reader limits added (anyone can open it).') + (permOn && !ownerVal ? ' No owner password was set, so the limits cannot be changed later.' : '') : '. (No password was set.)') + (verdict ? ' Checked and passwords cleared from this page.' : ''), 'ok');
    download(out, base + '-protected.pdf', 'application/pdf', 'protect-status');
    if(encOn){
      if(PV) PV.clearPasswords();
      else ['protect-pw','protect-pw2','protect-owner'].forEach(id=>{ const el=document.getElementById(id); if(el){ el.value=''; el.type='password'; } });
      if(verdict && PV) PV.show(verdict, { name: base + '-protected.pdf', before: bytes.byteLength, after: out.length, pages: pages.length, out, cleared: true, pwOn, permOn });
    }
  } catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('protect-status', 'Error: ' + friendlyError(err), 'err');
  } finally {
    prog.style.display = 'none';
  }
});


})();
