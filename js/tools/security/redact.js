/* Tool: Redact PDF */
(function(){
if(window.__pdfcMissing) return;
// =============================================================================
// 9. REDACT
// =============================================================================
let redactFile = null, redactPdfjsDoc = null, redactPageCount = 0, redactCurrentPage = 0, redactRegions = {}, redactLoadSeq = 0;
/* Step 17: selectable boxes, live counts, quality choice */
let redactSel = -1;
function redactTotal(){ return Object.keys(redactRegions).reduce((n,k)=>n+(redactRegions[k]||[]).length,0); }
function updateRedactInfo(){
  const here=(redactRegions[redactCurrentPage]||[]).length, tot=redactTotal();
  const c=document.getElementById('redact-count');
  const marked = Object.keys(redactRegions).map(Number).filter(k=>(redactRegions[k]||[]).length).sort((a,b)=>a-b);
  if(c) c.textContent = here+' box'+(here===1?'':'es')+' on this page · '+tot+' total'+(marked.length?' · marked pages: '+compressPages(marked):'');
  const d=document.getElementById('redact-del-sel'); if(d) d.disabled = redactSel<0;
}
/* Step 24: renders are serialized — a fast Prev/Next never draws two pages on one canvas */
let redactRenderTask = null, redactRenderSeq = 0;
async function renderRedactPage(idx){
  const seq = ++redactRenderSeq;
  if(redactRenderTask){ try{ redactRenderTask.cancel(); }catch(e){} redactRenderTask = null; }
  redactCurrentPage = idx; redactSel = -1;
  document.getElementById('redact-page-label').textContent = 'Page ' + (idx+1) + ' of ' + redactPageCount;
  document.getElementById('redact-prev').disabled = idx === 0;
  document.getElementById('redact-next').disabled = idx === redactPageCount - 1;
  const page = await redactPdfjsDoc.getPage(idx+1);
  if(seq !== redactRenderSeq) return;
  const wrap = document.getElementById('redact-canvas-wrap');
  const wrapWidth = wrap.clientWidth || 640;
  const baseViewport = page.getViewport({scale:1, rotation: page.rotate});
  const fitScale = wrapWidth / baseViewport.width;
  const scale = Math.max(0.3, Math.min(2, fitScale || 1));
  const viewport = page.getViewport({scale, rotation: page.rotate});
  const canvas = document.getElementById('redact-canvas');
  const overlay = document.getElementById('redact-overlay');
  canvas.width = overlay.width = viewport.width;
  canvas.height = overlay.height = viewport.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
  const task = page.render({canvasContext: ctx, viewport});
  redactRenderTask = task;
  try{ await task.promise; }
  catch(e){ if(e && e.name === 'RenderingCancelledException') return; throw e; }
  if(redactRenderTask === task) redactRenderTask = null;
  if(seq !== redactRenderSeq) return;
  drawRedactOverlay();
}

function drawRedactOverlay(){
  const overlay = document.getElementById('redact-overlay');
  const octx = overlay.getContext('2d');
  octx.clearRect(0, 0, overlay.width, overlay.height);
  const styleColor = document.getElementById('redact-style').value;
  octx.fillStyle = styleColor === '#ffffff' ? 'rgba(255,255,255,0.92)' : 'rgba(0,0,0,0.88)';
  const list = redactRegions[redactCurrentPage] || [];
  list.forEach(r=>{
    octx.fillRect(r.x*overlay.width, r.y*overlay.height, r.w*overlay.width, r.h*overlay.height);
  });
  if(redactSel>=0 && list[redactSel]){
    const r=list[redactSel];
    octx.save(); octx.lineWidth=3; octx.strokeStyle='#2563eb'; octx.setLineDash([8,5]);
    octx.strokeRect(r.x*overlay.width, r.y*overlay.height, r.w*overlay.width, r.h*overlay.height);
    octx.restore();
  }
  updateRedactInfo();
}

function redactPos(e){
  const overlay = document.getElementById('redact-overlay');
  const rect = overlay.getBoundingClientRect();
  if(!(rect.width > 0 && rect.height > 0)) return {x:0, y:0};
  const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
  return {
    x: Math.max(0, Math.min(overlay.width, (t.clientX - rect.left) * (overlay.width / rect.width))),
    y: Math.max(0, Math.min(overlay.height, (t.clientY - rect.top) * (overlay.height / rect.height)))
  };
}
let redactDrawing = false, redactStartX = 0, redactStartY = 0;
function redactStart(e){
  if(!redactPdfjsDoc) return;
  e.preventDefault();
  redactDrawing = true;
  const p = redactPos(e);
  redactStartX = p.x; redactStartY = p.y;
}
function redactMove(e){
  if(!redactDrawing) return;
  e.preventDefault();
  const p = redactPos(e);
  const overlay = document.getElementById('redact-overlay');
  const octx = overlay.getContext('2d');
  drawRedactOverlay();
  const x = Math.min(redactStartX, p.x), y = Math.min(redactStartY, p.y);
  const w = Math.abs(p.x - redactStartX), h = Math.abs(p.y - redactStartY);
  octx.fillStyle = 'rgba(11,122,117,0.35)';
  octx.strokeStyle = '#0b7a75';
  octx.fillRect(x, y, w, h);
  octx.strokeRect(x, y, w, h);
}
function redactEnd(e){
  if(!redactDrawing) return;
  redactDrawing = false;
  const p = redactPos(e);
  const overlay = document.getElementById('redact-overlay');
  const x = Math.min(redactStartX, p.x), y = Math.min(redactStartY, p.y);
  const w = Math.abs(p.x - redactStartX), h = Math.abs(p.y - redactStartY);
  if(w > 4 && h > 4){
    if(!redactRegions[redactCurrentPage]) redactRegions[redactCurrentPage] = [];
    redactRegions[redactCurrentPage].push({
      x: x/overlay.width, y: y/overlay.height, w: w/overlay.width, h: h/overlay.height
    });
    redactSel = redactRegions[redactCurrentPage].length - 1;
  } else {
    /* a click (not a drag): select the topmost box under the pointer, or deselect */
    const list = redactRegions[redactCurrentPage] || [];
    const px = p.x/overlay.width, py = p.y/overlay.height;
    redactSel = -1;
    for(let i=list.length-1;i>=0;i--){ const r=list[i];
      if(px>=r.x && px<=r.x+r.w && py>=r.y && py<=r.y+r.h){ redactSel=i; break; } }
  }
  drawRedactOverlay();
}
const redactOverlayEl = document.getElementById('redact-overlay');
redactOverlayEl.addEventListener('mousedown', redactStart);
redactOverlayEl.addEventListener('mousemove', redactMove);
window.addEventListener('mouseup', redactEnd);
redactOverlayEl.addEventListener('touchstart', redactStart, {passive:false});
redactOverlayEl.addEventListener('touchmove', redactMove, {passive:false});
redactOverlayEl.addEventListener('touchend', redactEnd);
document.getElementById('redact-style').addEventListener('change', drawRedactOverlay);

setupDrop('redact-drop','redact-input', async files=>{
  if(!files.length) return;
  const seq = ++redactLoadSeq, f = files[0];
  redactRenderSeq++; if(redactRenderTask){ try{ redactRenderTask.cancel(); }catch(_){} redactRenderTask = null; }
  if(redactPdfjsDoc){ try{ redactPdfjsDoc.destroy(); }catch(_){} redactPdfjsDoc = null; }
  redactFile = f;
  redactRegions = {}; redactSel = -1;
  redactCurrentPage = 0; redactPageCount = 0;
  document.getElementById('redact-go').disabled = true;
  document.getElementById('redact-nav').style.display = 'none';
  document.getElementById('redact-canvas-wrap').style.display = 'none';
  document.getElementById('redact-tools').style.display = 'none';
  document.getElementById('redact-filename').textContent = f.name;
  setStatus('redact-status','Loading PDF…');
  try{
    const bytes = await f.arrayBuffer(); if(seq !== redactLoadSeq) return;
    const doc = await pdfjsLib.getDocument({data: bytes}).promise;
    if(seq !== redactLoadSeq){ try{ doc.destroy(); }catch(_){} return; }
    redactPdfjsDoc = doc;
    redactPageCount = redactPdfjsDoc.numPages;
    document.getElementById('redact-filename').textContent = f.name + ' — ' + redactPageCount + ' page(s)';
    document.getElementById('redact-nav').style.display = 'flex';
    document.getElementById('redact-canvas-wrap').style.display = 'block';
    document.getElementById('redact-tools').style.display = 'flex';
    await renderRedactPage(0);
    if(seq !== redactLoadSeq) return;
    document.getElementById('redact-go').disabled = false;
    setStatus('redact-status','Drag to draw a box. Click a box to select it, then press Delete. Switch pages as needed.');
  }catch(err){
    if(seq !== redactLoadSeq) return;
    redactFile = null; if(redactPdfjsDoc){ try{ redactPdfjsDoc.destroy(); }catch(_){} redactPdfjsDoc = null; } redactPageCount = 0;
    document.getElementById('redact-filename').textContent = '';
    setStatus('redact-status','Could not read this PDF: ' + friendlyError(err), 'err');
  }
}, false, isPdfFile, 'redact-status');

document.getElementById('redact-prev').addEventListener('click', async ()=>{
  if(redactCurrentPage <= 0 || !redactPdfjsDoc) return;
  try{ await renderRedactPage(redactCurrentPage - 1); }catch(e){ setStatus('redact-status','Could not draw page: ' + friendlyError(e),'err'); }
});
document.getElementById('redact-next').addEventListener('click', async ()=>{
  if(redactCurrentPage >= redactPageCount - 1 || !redactPdfjsDoc) return;
  try{ await renderRedactPage(redactCurrentPage + 1); }catch(e){ setStatus('redact-status','Could not draw page: ' + friendlyError(e),'err'); }
});
document.getElementById('redact-undo').addEventListener('click', ()=>{
  if(redactRegions[redactCurrentPage] && redactRegions[redactCurrentPage].length){
    redactRegions[redactCurrentPage].pop(); redactSel = -1;
    drawRedactOverlay();
  }
});
let redactClearedPage = null;
document.getElementById('redact-clear-page').addEventListener('click', ()=>{
  const list = redactRegions[redactCurrentPage] || [];
  if(!list.length){
    if(redactClearedPage && redactClearedPage.page === redactCurrentPage){
      redactRegions[redactCurrentPage] = redactClearedPage.boxes; redactClearedPage = null; drawRedactOverlay();
      setStatus('redact-status','Restored boxes on this page.');
    }
    return;
  }
  redactClearedPage = { page: redactCurrentPage, boxes: list.slice() };
  delete redactRegions[redactCurrentPage]; redactSel = -1;
  drawRedactOverlay();
  setStatus('redact-status','Cleared '+list.length+' box(es) on this page. Tap Clear again to restore.');
});
function redactDeleteSelected(){
  const list = redactRegions[redactCurrentPage];
  if(!list || redactSel<0 || !list[redactSel]) return;
  list.splice(redactSel,1); redactSel=-1;
  if(!list.length) delete redactRegions[redactCurrentPage];
  drawRedactOverlay();
}
document.getElementById('redact-del-sel').addEventListener('click', redactDeleteSelected);
document.addEventListener('keydown', e=>{
  if((e.key==='Delete'||e.key==='Backspace') && redactSel>=0){
    const panel=document.getElementById('redact');
    const t=e.target&&e.target.tagName;
    if(panel && panel.classList.contains('active') && t!=='INPUT' && t!=='TEXTAREA' && t!=='SELECT'){
      e.preventDefault(); redactDeleteSelected(); }
  }
  if(e.key==='Escape' && redactSel>=0){ redactSel=-1; drawRedactOverlay(); }
});

withBusy(document.getElementById('redact-go'), 'Burning redactions…', async ()=>{
  const pagesWithRegions = Object.keys(redactRegions).map(Number).filter(k=>redactRegions[k] && redactRegions[k].length);
  if(!pagesWithRegions.length){
    setStatus('redact-status','No redaction boxes have been drawn yet.', 'err');
    return;
  }
  const prog = document.getElementById('redact-progress');
  const styleColor = document.getElementById('redact-style').value;
  prog.style.display='block'; prog.max=redactPageCount; prog.value=0;
  setStatus('redact-status','Permanently sanitizing pages…');

  try{
    const bytes = await redactFile.arrayBuffer();
    /* Step 24: if pdf-lib cannot open the file, every page is rebuilt from pdf.js instead of failing */
    let srcDoc = null;
    try{ srcDoc = await PDFDocument.load(bytes, {ignoreEncryption:true, updateMetadata:false, throwOnInvalidObject:false}); if(srcDoc.isEncrypted) srcDoc = null; }
    catch(e){ srcDoc = null; }
    const outDoc = await PDFDocument.create();

    for(let i=0; i<redactPageCount; i++){
      checkCompressCancel();
      const regions = redactRegions[i] || [];
      if(regions.length || !srcDoc){
        const page = await redactPdfjsDoc.getPage(i+1);
        const canvas = document.createElement('canvas');
        try{
          const q = parseFloat(document.getElementById('redact-quality').value) || 2;
          const baseVp = page.getViewport({scale:1, rotation: page.rotate});
          /* avoid canvas limits on phones: cap the longest side and the total pixel count */
          const safeScale = Math.max(0.5, Math.min(q, 4096/Math.max(baseVp.width, baseVp.height), Math.sqrt(12e6/(baseVp.width*baseVp.height))));
          const viewport = page.getViewport({scale:safeScale, rotation: page.rotate});
          canvas.width = viewport.width; canvas.height = viewport.height;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
          await page.render({canvasContext: ctx, viewport}).promise;

          ctx.fillStyle = styleColor;
          regions.forEach(r=>{
            ctx.fillRect(r.x*canvas.width, r.y*canvas.height, r.w*canvas.width, r.h*canvas.height);
          });
          const blob = await new Promise(res=>canvas.toBlob(res, 'image/png'));
          const pngBytes = blob ? await blob.arrayBuffer() : await (await fetch(canvas.toDataURL('image/png'))).arrayBuffer();
          const img = await outDoc.embedPng(pngBytes);
          /* page size comes from the visual (rotated, cropped) view, so rotated pages are no longer stretched */
          const width = baseVp.width, height = baseVp.height;
          const outPage = outDoc.addPage([width, height]);
          outPage.drawImage(img, {x:0, y:0, width, height});
        } finally {
          canvas.width = canvas.height = 0; /* release memory */
          try{ page.cleanup(); }catch(_){}
        }
      } else {
        const [copied] = await outDoc.copyPages(srcDoc, [i]);
        outDoc.addPage(copied);
      }
      prog.value++;
    }
    const out = await outDoc.save();
    const base = redactFile.name.replace(/\.pdf$/i,'');
    setStatus('redact-status','Done — ' + redactTotal() + ' box(es) on ' + pagesWithRegions.length + ' page(s) permanently burned in; text under them is gone. Those pages are now images, so their text is no longer selectable. ' + (srcDoc ? 'Other pages are untouched.' : 'This PDF could only be rebuilt as images, so text on every page is no longer selectable.'), 'ok');
    download(out, base + '-redacted.pdf', 'application/pdf', 'redact-status');
  }catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('redact-status','Error: ' + friendlyError(err), 'err');
  } finally {
    prog.style.display='none';
  }
});


})();
