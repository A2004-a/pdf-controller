/* Tool: Sign PDF */
(function(){
if(window.__pdfcMissing) return;
// =============================================================================
// 8. SIGN
// =============================================================================
/* Step 23: visual placement (drag / resize on a live preview), page rotation handled, real handwriting fonts, smooth pad */
let signFile = null, signDoc = null, signPdf = null, signPageCount = 0, signShowToken = 0, signLoadToken = 0, signRenderTask = null, signUploadSeq = 0;
const signPlace = {fx:0.55, fy:0.82, fw:0.30};
let signSigCanvas = null, signAspect = 0.35, signUploadCanvas = null, signUploadRaw = null;
const $sg = id => document.getElementById(id);
const signPageIdx = () => Math.max(0, (parseInt($sg('sign-page').value, 10) || 1) - 1);
function signDimsPt(i){
  const pg = signDoc.getPages()[i], cb = pg.getCropBox(), rot = ((pg.getRotation().angle % 360) + 360) % 360, sw = rot === 90 || rot === 270;
  return { vw: sw ? cb.height : cb.width, vh: sw ? cb.width : cb.height };
}
function signLayout(){
  const box = $sg('sign-box'), stage = $sg('sign-stage');
  if(!signSigCanvas || !signDoc || stage.style.display === 'none'){ box.style.display = 'none'; return; }
  const d = signDimsPt(signPageIdx());
  signPlace.fw = Math.min(1, Math.max(0.04, signPlace.fw));
  const hf = signPlace.fw * d.vw * signAspect / d.vh;
  signPlace.fx = Math.min(Math.max(0, signPlace.fx), 1 - signPlace.fw);
  signPlace.fy = Math.min(Math.max(0, signPlace.fy), Math.max(0, 1 - hf));
  box.style.display = 'block';
  box.style.left = signPlace.fx*100 + '%'; box.style.top = signPlace.fy*100 + '%';
  box.style.width = signPlace.fw*100 + '%'; box.style.height = hf*100 + '%';
}
function signApplyPreset(){
  if(!signDoc) return;
  const d = signDimsPt(signPageIdx()), sz = $sg('sign-size').value;
  if(sz !== 'custom') signPlace.fw = Math.min({small:110, medium:175, large:250}[sz] / d.vw, 0.9);
  const w = signPlace.fw * d.vw, h = w * signAspect, m = 32, pos = $sg('sign-position').value;
  const x = pos.endsWith('center') ? (d.vw - w)/2 : pos.endsWith('right') ? d.vw - m - w : m;
  const y = pos === 'center' ? (d.vh - h)/2 : pos.startsWith('top') ? m : d.vh - m - h;
  signPlace.fx = x / d.vw; signPlace.fy = y / d.vh; signLayout();
}
async function signShowPage(){
  const my = ++signShowToken, stage = $sg('sign-stage');
  if(signRenderTask){ try{ signRenderTask.cancel(); }catch(_){} signRenderTask = null; }
  if(!signPdf){ stage.style.display = 'none'; signLayout(); return; }
  let page = null;
  try{
    page = await signPdf.getPage(signPageIdx() + 1); if(my !== signShowToken) return;
    const v1 = page.getViewport({scale:1}), v = page.getViewport({scale: Math.min(2, 640 / Math.max(1, v1.width))});
    const c = $sg('sign-prev'); c.width = Math.max(1, Math.ceil(v.width)); c.height = Math.max(1, Math.ceil(v.height));
    const t = page.render({canvasContext: c.getContext('2d'), viewport: v}); signRenderTask = t;
    try{ await t.promise; }catch(e){ if(e && e.name === 'RenderingCancelledException') return; throw e; }
    if(my !== signShowToken) return;
    signRenderTask = null; stage.style.display = 'block'; signLayout();
  }catch(e){ if(my === signShowToken) setStatus('sign-status','Could not draw page preview: ' + friendlyError(e), 'err'); }
  finally{ if(page) try{ page.cleanup(); }catch(_){} }
}
setupDrop('sign-drop','sign-input', async files=>{
  if(!files.length) return;
  const seq = ++signLoadToken, f = files[0];
  signShowToken++; if(signRenderTask){ try{ signRenderTask.cancel(); }catch(_){} signRenderTask = null; }
  if(signPdf){ try{ signPdf.destroy(); }catch(_){} signPdf = null; }
  signFile = f; signDoc = null; signPageCount = 0;
  $sg('sign-go').disabled = true; $sg('sign-stage').style.display = 'none';
  $sg('sign-filename').textContent = f.name;
  $sg('sign-page').innerHTML = '';
  setStatus('sign-status','Reading PDF…');
  try{
    const bytes = await f.arrayBuffer(); if(seq !== signLoadToken) return;
    const doc = await loadEditable(bytes); if(seq !== signLoadToken) return;
    signDoc = doc;
    signPageCount = signDoc.getPageCount();
    const sel = $sg('sign-page');
    for(let i=1;i<=signPageCount;i++){ const o = document.createElement('option'); o.value = i; o.textContent = 'Page ' + i; sel.appendChild(o); }
    try{ const p = await pdfjsLib.getDocument({data:new Uint8Array(bytes.slice(0))}).promise; if(seq !== signLoadToken){ try{ p.destroy(); }catch(_){} return; } signPdf = p; }catch(e){ signPdf = null; }
    $sg('sign-filename').textContent = f.name + ' — ' + signPageCount + ' page(s)';
    $sg('sign-go').disabled = false;
    setStatus('sign-status', signPdf ? '' : 'Page preview is unavailable for this file; the signature will be placed using the Position setting.');
    signApplyPreset(); await signShowPage();
    signRefresh();
  }catch(err){
    if(seq !== signLoadToken) return;
    signFile = null; signDoc = null; if(signPdf){ try{ signPdf.destroy(); }catch(_){} signPdf = null; } signPageCount = 0;
    $sg('sign-filename').textContent = '';
    setStatus('sign-status','Could not read this PDF: ' + friendlyError(err), 'err');
  }
}, false, isPdfFile, 'sign-status');
$sg('sign-page').addEventListener('change', async ()=>{ await signShowPage(); signLayout(); });
$sg('sign-position').addEventListener('change', signApplyPreset);
$sg('sign-size').addEventListener('change', ()=>{ if($sg('sign-size').value !== 'custom'){ const d = signDoc && signDimsPt(signPageIdx()); if(d){ signPlace.fw = Math.min({small:110, medium:175, large:250}[$sg('sign-size').value] / d.vw, 0.9); signLayout(); } } });

/* drag to move, corner dot to resize, arrow keys to nudge */
(function(){
  const box = $sg('sign-box'), handle = $sg('sign-handle'), cv = $sg('sign-prev');
  let drag = null;
  box.addEventListener('pointerdown', e=>{
    if(e.target === handle) return; e.preventDefault(); box.setPointerCapture(e.pointerId); box.focus({preventScroll:true});
    drag = {k:'move', x:e.clientX, y:e.clientY, fx:signPlace.fx, fy:signPlace.fy};
  });
  handle.addEventListener('pointerdown', e=>{
    e.preventDefault(); e.stopPropagation(); handle.setPointerCapture(e.pointerId);
    drag = {k:'size', x:e.clientX, fw:signPlace.fw};
  });
  const move = e=>{
    if(!drag) return; const r = cv.getBoundingClientRect(); if(!r.width) return;
    if(drag.k === 'move'){ signPlace.fx = drag.fx + (e.clientX - drag.x)/r.width; signPlace.fy = drag.fy + (e.clientY - drag.y)/r.height; }
    else { signPlace.fw = Math.min(drag.fw + (e.clientX - drag.x)/r.width, 1 - signPlace.fx); $sg('sign-size').value = 'custom'; }
    signLayout();
  };
  const end = ()=>{ drag = null; };
  [box, handle].forEach(el=>{ el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); });
  box.addEventListener('keydown', e=>{
    const st = e.shiftKey ? 0.02 : 0.005, k = e.key;
    if(k === 'ArrowLeft') signPlace.fx -= st; else if(k === 'ArrowRight') signPlace.fx += st;
    else if(k === 'ArrowUp') signPlace.fy -= st; else if(k === 'ArrowDown') signPlace.fy += st;
    else if(k === '+' || k === '='){ signPlace.fw += st; $sg('sign-size').value = 'custom'; }
    else if(k === '-'){ signPlace.fw -= st; $sg('sign-size').value = 'custom'; }
    else return;
    e.preventDefault(); signLayout();
  });
  window.addEventListener('resize', signLayout);
})();

document.querySelectorAll('input[name="sign-mode"]').forEach(radio => {
  radio.addEventListener('change', e=>{
    const mode = e.target.value;
    $sg('sign-draw-section').style.display = mode === 'draw' ? 'block' : 'none';
    $sg('sign-type-section').style.display = mode === 'type' ? 'block' : 'none';
    $sg('sign-upload-section').style.display = mode === 'upload' ? 'block' : 'none';
    if(mode === 'draw') sigRedraw();
    signRefresh();
  });
});

/* ---- draw pad: strokes are stored as fractions, so the pad can be resized without distortion ---- */
const sigCanvas = $sg('sign-pad'), sigCtx = sigCanvas.getContext('2d');
let sigStrokes = [], sigCur = null;
function sigFit(){
  const r = sigCanvas.getBoundingClientRect(); if(r.width < 20 || r.height < 20) return 1;
  const dpr = Math.min(3, window.devicePixelRatio || 1), w = Math.round(r.width*dpr), h = Math.round(r.height*dpr);
  if(sigCanvas.width !== w || sigCanvas.height !== h){ sigCanvas.width = w; sigCanvas.height = h; }
  return dpr;
}
function sigDrawStroke(st, dpr){
  const W = sigCanvas.width, H = sigCanvas.height, P = st.pts.map(q=>({x:q.x*W, y:q.y*H}));
  const avg = st.pts.reduce((n,q)=>n+q.p, 0) / st.pts.length, lw = 2.8*dpr*(0.7 + 0.6*avg);
  sigCtx.strokeStyle = st.c; sigCtx.fillStyle = st.c; sigCtx.lineWidth = lw; sigCtx.lineCap = 'round'; sigCtx.lineJoin = 'round';
  if(P.length === 1){ sigCtx.beginPath(); sigCtx.arc(P[0].x, P[0].y, lw*0.6, 0, Math.PI*2); sigCtx.fill(); return; }
  sigCtx.beginPath(); sigCtx.moveTo(P[0].x, P[0].y);
  for(let i=1;i<P.length-1;i++) sigCtx.quadraticCurveTo(P[i].x, P[i].y, (P[i].x+P[i+1].x)/2, (P[i].y+P[i+1].y)/2);
  sigCtx.lineTo(P[P.length-1].x, P[P.length-1].y); sigCtx.stroke();
}
function sigRedraw(){
  const dpr = sigFit(); sigCtx.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
  sigStrokes.forEach(st=>sigDrawStroke(st, dpr)); if(sigCur) sigDrawStroke(sigCur, dpr);
}
function sigPt(e){ const r = sigCanvas.getBoundingClientRect(); return {x:Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)), y:Math.min(1,Math.max(0,(e.clientY-r.top)/r.height)), p:e.pressure || 0.5}; }
sigCanvas.addEventListener('pointerdown', e=>{ e.preventDefault(); try{ sigCanvas.setPointerCapture(e.pointerId); }catch(_){} sigCur = {c:$sg('sign-pad-color').value, pts:[sigPt(e)]}; sigRedraw(); });
sigCanvas.addEventListener('pointermove', e=>{ if(!sigCur) return; e.preventDefault(); sigCur.pts.push(sigPt(e)); sigRedraw(); });
const sigUp = ()=>{ if(!sigCur) return; sigStrokes.push(sigCur); sigCur = null; sigRedraw(); signRefresh(); };
sigCanvas.addEventListener('pointerup', sigUp);
sigCanvas.addEventListener('pointercancel', ()=>{ sigCur = null; sigRedraw(); });
$sg('sign-undo-pad').addEventListener('click', ()=>{ sigStrokes.pop(); sigRedraw(); signRefresh(); });
$sg('sign-clear-pad').addEventListener('click', ()=>{ sigStrokes = []; sigRedraw(); signRefresh(); });
if(window.ResizeObserver) new ResizeObserver(()=>sigRedraw()).observe(sigCanvas); else window.addEventListener('resize', sigRedraw);

/* ---- typed + uploaded signatures ---- */
const signTypeInput = $sg('sign-type-input'), signTypeFont = $sg('sign-type-font'), signTypeColor = $sg('sign-type-color'), signTypedText = $sg('sign-typed-text');
function updateTypedPreview(){
  signTypedText.textContent = signTypeInput.value.trim() || 'Your Signature';
  signTypedText.style.fontFamily = signTypeFont.value; signTypedText.style.color = signTypeColor.value;
  signRefresh();
}
signTypeInput.addEventListener('input', updateTypedPreview);
signTypeFont.addEventListener('change', updateTypedPreview);
signTypeColor.addEventListener('input', updateTypedPreview);

function signProcessUpload(){
  if(!signUploadRaw || !(signUploadRaw.complete && signUploadRaw.naturalWidth)){ signUploadCanvas = null; return; }
  const k = Math.min(1, 1000 / signUploadRaw.naturalWidth);       /* big photos are scaled down: smaller file, same look */
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(signUploadRaw.naturalWidth*k)); c.height = Math.max(1, Math.round(signUploadRaw.naturalHeight*k));
  const x = c.getContext('2d'); x.drawImage(signUploadRaw, 0, 0, c.width, c.height);
  if($sg('sign-upload-nobg').checked){
    const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
    for(let i=0;i<d.length;i+=4){ const b = (d[i]+d[i+1]+d[i+2])/3; if(b > 215) d[i+3] = 0; else if(b > 180) d[i+3] = Math.round(((215-b)/35)*d[i+3]); }
    x.putImageData(im, 0, 0);
  }
  signUploadCanvas = c;
}
$sg('sign-upload-file').addEventListener('change', e=>{
  const f = e.target.files[0], my = ++signUploadSeq;
  signUploadRaw = null; signUploadCanvas = null;
  if(!f){ $sg('sign-upload-preview').style.display = 'none'; signRefresh(); return; }
  if(!/^image\/(png|jpeg|webp|gif)$/i.test(f.type || '') && !/\.(png|jpe?g|webp|gif)$/i.test(f.name || '')){
    e.target.value = ''; $sg('sign-upload-preview').style.display = 'none';
    setStatus('sign-status','Please choose a PNG, JPG, WebP or GIF image for your signature.','err'); signRefresh(); return;
  }
  const reader = new FileReader();
  reader.onerror = ()=>{ if(my !== signUploadSeq) return; $sg('sign-upload-preview').style.display = 'none'; setStatus('sign-status','Could not read that signature image.','err'); signRefresh(); };
  reader.onload = ()=>{
    if(my !== signUploadSeq) return;
    const im = new Image();
    im.onerror = ()=>{ if(my !== signUploadSeq) return; signUploadRaw = null; signUploadCanvas = null; $sg('sign-upload-preview').style.display = 'none'; setStatus('sign-status','Could not decode that signature image.','err'); signRefresh(); };
    im.onload = ()=>{ if(my !== signUploadSeq) return; signUploadRaw = im; $sg('sign-upload-img').src = reader.result; $sg('sign-upload-preview').style.display = 'block'; signProcessUpload(); signRefresh(); };
    im.src = reader.result;
  };
  reader.readAsDataURL(f);
});
$sg('sign-upload-nobg').addEventListener('change', ()=>{ signProcessUpload(); signRefresh(); });

function trimSignature(canvas){
  const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height, data = ctx.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for(let y=0; y<h; y++) for(let x=0; x<w; x++){
    if(data[(y*w+x)*4+3] > 10){ if(x<minX) minX=x; if(x>maxX) maxX=x; if(y<minY) minY=y; if(y>maxY) maxY=y; }
  }
  if(maxX < 0) return null;
  const pad = 6; minX = Math.max(0, minX-pad); minY = Math.max(0, minY-pad); maxX = Math.min(w-1, maxX+pad); maxY = Math.min(h-1, maxY+pad);
  const outW = maxX-minX+1, outH = maxY-minY+1, out = document.createElement('canvas'); out.width = outW; out.height = outH;
  out.getContext('2d').drawImage(canvas, minX, minY, outW, outH, 0, 0, outW, outH);
  return out;
}
function signDateText(){
  const d = new Date(), p = n => String(n).padStart(2,'0'), f = $sg('sign-date-fmt').value;
  if(f === 'iso') return d.getFullYear() + '-' + p(d.getMonth()+1) + '-' + p(d.getDate());
  if(f === 'us') return p(d.getMonth()+1) + '/' + p(d.getDate()) + '/' + d.getFullYear();
  if(f === 'eu') return p(d.getDate()) + '/' + p(d.getMonth()+1) + '/' + d.getFullYear();
  return d.getDate() + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()] + ' ' + d.getFullYear();
}
/* extra text lines (date / name) drawn under the signature so they move, resize and stamp together with it */
function signAddCaptions(c){
  const lines = [];
  if($sg('sign-add-text').checked && $sg('sign-extra-text').value.trim()) lines.push($sg('sign-extra-text').value.trim());
  if($sg('sign-add-date').checked) lines.push(signDateText());
  if(!lines.length) return c;
  const fs = Math.max(26, Math.round(c.width * 0.07)), gap = Math.round(fs * 0.5), lh = Math.round(fs * 1.3);
  const m = document.createElement('canvas').getContext('2d'); m.font = fs + 'px Helvetica, Arial, sans-serif';
  const w = Math.max(c.width, Math.ceil(Math.max(...lines.map(t=>m.measureText(t).width))) + 12);
  const o = document.createElement('canvas'); o.width = w; o.height = c.height + gap + lines.length * lh;
  const x = o.getContext('2d');
  x.drawImage(c, Math.round((w - c.width) / 2), 0);
  x.font = fs + 'px Helvetica, Arial, sans-serif'; x.fillStyle = '#222'; x.textAlign = 'center'; x.textBaseline = 'top';
  lines.forEach((t,i)=> x.fillText(t, w/2, c.height + gap + i * lh));
  return o;
}
(function(){ const sel = $sg('sign-date-fmt'), keep = sel.value; Array.from(sel.options).forEach(o=>{ sel.value = o.value; o.textContent = signDateText(); }); sel.value = keep; })();
['sign-add-date','sign-date-fmt','sign-add-text'].forEach(id=>$sg(id).addEventListener('change', ()=>signRefresh()));
$sg('sign-extra-text').addEventListener('input', ()=>signRefresh());
/* builds the current signature as a trimmed transparent canvas, and shows it in the placement box */
async function signBuild(){
  const mode = document.querySelector('input[name="sign-mode"]:checked').value; let c = null, hint = '';
  if(mode === 'draw'){ sigRedraw(); c = sigStrokes.length ? trimSignature(sigCanvas) : null; hint = 'Draw your signature in the box above.'; }
  else if(mode === 'type'){
    const text = signTypeInput.value.trim(); hint = 'Type your name above.';
    if(text){
      const font = signTypeFont.value;
      try{ await document.fonts.load('72px ' + font, text); }catch(e){}     /* make sure the handwriting font is really loaded before drawing */
      const o = document.createElement('canvas'); o.width = 1200; o.height = 360; const x = o.getContext('2d');
      let size = 96; x.font = size + 'px ' + font; const w = x.measureText(text).width; if(w > 1100){ size = Math.floor(size*1100/w); x.font = size + 'px ' + font; }
      x.fillStyle = signTypeColor.value; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(text, 600, 180);
      c = trimSignature(o);
    }
  } else { c = signUploadCanvas ? (trimSignature(signUploadCanvas) || signUploadCanvas) : null; hint = 'Choose a signature image above.'; }
  if(c) c = signAddCaptions(c);
  signSigCanvas = c;
  if(c){ signAspect = c.height / c.width; $sg('sign-box-img').src = c.toDataURL('image/png'); signLayout(); }
  else $sg('sign-box').style.display = 'none';
  $sg('sign-hint').textContent = c ? 'Drag the signature to the right spot. Drag the corner dot (or press + / −) to resize; arrow keys nudge it.' : hint + ' It will appear on the page preview so you can place it.';
  return c;
}
let signTimer = null;
function signRefresh(){ clearTimeout(signTimer); signTimer = setTimeout(()=>{ signBuild(); }, 120); }
sigRedraw();

withBusy($sg('sign-go'), 'Signing…', async ()=>{
  if(!signFile){ setStatus('sign-status','Please choose a PDF first.', 'err'); return; }
  const curFile = signFile;
  setStatus('sign-status','Preparing signature…');
  try{
    const sig = await signBuild();
    if(!sig){
      const mode = document.querySelector('input[name="sign-mode"]:checked').value;
      setStatus('sign-status', mode === 'draw' ? 'Please draw a signature first.' : mode === 'type' ? 'Please type your name first.' : 'Please choose a signature image first.', 'err'); return;
    }
    const blob = await new Promise(r=>sig.toBlob(r,'image/png'));
    const png = blob ? await blob.arrayBuffer() : await (await fetch(sig.toDataURL('image/png'))).arrayBuffer();
    const doc = await loadEditable(await curFile.arrayBuffer());
    const img = await doc.embedPng(png), pages = doc.getPages(), scope = $sg('sign-scope').value;
    const idxs = scope === 'all' ? pages.map((_,i)=>i) : scope === 'last' ? [pages.length-1] : [Math.min(signPageIdx(), pages.length-1)];
    if(!$sg('sign-stage').style.display || $sg('sign-stage').style.display === 'none') signApplyPreset();   /* no preview: use Position/Size */
    idxs.forEach(i=>{
      const pg = pages[i], cb = pg.getCropBox(), rot = ((pg.getRotation().angle % 360) + 360) % 360, pw = cb.width, ph = cb.height, sw = rot === 90 || rot === 270, vw = sw ? ph : pw, vh = sw ? pw : ph;
      const w = signPlace.fw * vw, h = w * signAspect, vx = signPlace.fx * vw, vy = vh - signPlace.fy * vh - h;
      let x = vx, y = vy;
      if(rot === 90){ x = pw - vy; y = vx; } else if(rot === 180){ x = pw - vx; y = ph - vy; } else if(rot === 270){ x = vy; y = ph - vx; }
      pg.drawImage(img, {x: cb.x + x, y: cb.y + y, width: w, height: h, rotate: PDFLib.degrees(rot)});
    });
    const out = await doc.save();
    setStatus('sign-status','Done — signature placed on ' + (idxs.length === 1 ? 'page ' + (idxs[0]+1) : idxs.length + ' pages') + '.', 'ok');
    download(out, curFile.name.replace(/\.pdf$/i,'') + '-signed.pdf', 'application/pdf', 'sign-status');
  }catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('sign-status','Error: ' + friendlyError(err), 'err');
  }
});


})();
