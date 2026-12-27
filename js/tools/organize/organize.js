/* Tool: Organize Pages */
(function(){
if(window.__pdfcMissing) return;
// =============================================================================
// 4. ORGANIZE
// =============================================================================
let organizeFile = null, organizeSrcDoc = null, organizePages = [];
let orgHist = [], orgLastSig = null, orgLastState = null, orgInitial = null, orgUndoing = false;
const orgCopy = a => a.map(p => Object.assign({}, p));
const orgSig = a => a.map(p => [p.origIndex, p.rotation, p.removed ? 1 : 0, p.blank ? 1 : 0, p.extra ? 1 : 0, p.label || ''].join(',')).join('|');
let orgLoadToken = 0;
function releaseOrgDocs(){
  if(organizeSrcDoc && organizeSrcDoc.mode === 'raster' && organizeSrcDoc.pdf){ try{ organizeSrcDoc.pdf.destroy(); }catch(_){} }
  const seen = new Set();
  organizePages.forEach(p=>{ if(p.src && p.src.mode === 'raster' && p.src.pdf && !seen.has(p.src.pdf)){ seen.add(p.src.pdf); try{ p.src.pdf.destroy(); }catch(_){} } });
}
setupDrop('organize-drop','organize-input', async files=>{
  if(!files.length) return;
  const my = ++orgLoadToken;
  releaseOrgDocs();
  organizeFile = files[0];
  organizeSrcDoc = null;
  organizePages = []; orgHist = []; orgLastSig = null; orgLastState = null; orgInitial = null;
  document.getElementById('organize-go').disabled = true;
  document.getElementById('organize-add-blank').disabled = document.getElementById('organize-add-pdf').disabled = true;   /* Step 45: a file that fails to load must not leave these working */
  document.getElementById('organize-grid').innerHTML = '';
  orgThumbCache.forEach(u=>{ try{ URL.revokeObjectURL(u); }catch(e){} }); orgThumbCache.clear();
  document.getElementById('organize-filename').textContent = organizeFile.name;
  setStatus('organize-status','Loading pages…');
  const prog = document.getElementById('organize-progress');
  let pdfjsDoc = null;
  try{
    /* Step 27: protected PDFs are rebuilt from pdf.js (copying them as-is gives blank/garbled pages) */
    const srcLoaded = await robustLoadPdf(organizeFile);
    if(my !== orgLoadToken){ if(srcLoaded.mode === 'raster' && srcLoaded.pdf){ try{ srcLoaded.pdf.destroy(); }catch(_){} } return; }
    organizeSrcDoc = srcLoaded;
    const bytes2 = await organizeFile.arrayBuffer();
    pdfjsDoc = await pdfjsLib.getDocument({data: bytes2}).promise;
    if(my !== orgLoadToken) return;
    prog.style.display='block'; prog.max=pdfjsDoc.numPages; prog.value=0;
    for(let i=0;i<pdfjsDoc.numPages;i++){
      if(my !== orgLoadToken) return;
      const page = await pdfjsDoc.getPage(i+1);
      const canvas = document.createElement('canvas');
      try{
        const viewport = page.getViewport({scale:0.35});
        canvas.width = viewport.width; canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
        await page.render({canvasContext: ctx, viewport}).promise;
        organizePages.push({ origIndex:i, rotation:0, removed:false, thumb: canvas.toDataURL('image/jpeg', 0.7) });
      } finally {
        try{ page.cleanup(); }catch(e){}
        canvas.width = canvas.height = 0;
      }
      prog.value++;
    }
    document.getElementById('organize-filename').textContent = organizeFile.name + ' — ' + organizePages.length + ' page(s)';
    renderOrganizeGrid();
    setStatus('organize-status', organizeSrcDoc.mode === 'raster'
      ? (organizeSrcDoc.encrypted ? 'This PDF is protected, so pages will be rebuilt as images (text won\u2019t be selectable).' : 'Loaded via compatibility mode — pages will be rebuilt as images.')
      : '');
  }catch(err){
    if(my !== orgLoadToken) return;
    setStatus('organize-status','Could not read this PDF: ' + friendlyError(err), 'err');
  } finally {
    try{ if(pdfjsDoc) pdfjsDoc.destroy(); }catch(e){}
    prog.style.display='none';
  }
}, false, isPdfFile, 'organize-status');

function makeBlankOrgPage(){
  const c = document.createElement('canvas'); c.width = 99; c.height = 140;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0,0,99,140); x.strokeStyle = '#cbd5e1'; x.setLineDash([4,3]); x.strokeRect(1,1,97,138);
  return { blank:true, extra:true, origIndex:-1, rotation:0, removed:false, thumb:c.toDataURL('image/png') };
}
document.getElementById('organize-add-blank').addEventListener('click', ()=>{ organizePages.push(makeBlankOrgPage()); renderOrganizeGrid(); });
document.getElementById('organize-undo').addEventListener('click', ()=>{ if(!orgHist.length) return; organizePages = orgHist.pop(); orgUndoing = true; renderOrganizeGrid(); });
document.getElementById('organize-reverse').addEventListener('click', ()=>{ organizePages.reverse(); renderOrganizeGrid(); });
document.getElementById('organize-rotall').addEventListener('click', ()=>{ organizePages.forEach(p=>{ if(!p.removed) p.rotation = (p.rotation + 90) % 360; }); renderOrganizeGrid(); });
document.getElementById('organize-reset').addEventListener('click', ()=>{ if(!orgInitial) return; organizePages = orgCopy(orgInitial); renderOrganizeGrid(); });
document.getElementById('organize-add-pdf').addEventListener('click', ()=>document.getElementById('organize-add-input').click());
document.getElementById('organize-add-input').addEventListener('change', async e=>{
  const files = Array.from(e.target.files || []).filter(isPdfFile); e.target.value = '';
  if(!files.length || !organizePages.length) return;
  const prog = document.getElementById('organize-progress');
  try{
    const added = [];
    for(const f of files){
      setStatus('organize-status','Adding pages from ' + f.name + '…');
      const src = await robustLoadPdf(f);
      let pj = null;
      try{
        pj = await pdfjsLib.getDocument({data: await f.arrayBuffer()}).promise;
        prog.style.display = 'block'; prog.max = pj.numPages; prog.value = 0;
        const short = f.name.length > 18 ? f.name.slice(0,15) + '…' : f.name;
        for(let i=0;i<pj.numPages;i++){
          const page = await pj.getPage(i+1), cv = document.createElement('canvas');
          try{
            const vp = page.getViewport({scale:0.35});
            cv.width = vp.width; cv.height = vp.height;
            const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0,0,cv.width,cv.height);
            await page.render({canvasContext: cx, viewport: vp}).promise;
            added.push({ origIndex:i, rotation:0, removed:false, extra:true, src, label: short + ' · p.' + (i+1), thumb: cv.toDataURL('image/jpeg', 0.7) });
          } finally { try{ page.cleanup(); }catch(_){} cv.width = cv.height = 0; }
          prog.value++;
        }
      } finally { try{ if(pj) pj.destroy(); }catch(_){} }
    }
    organizePages.push(...added);
    renderOrganizeGrid();
    setStatus('organize-status','Pages added at the end — drag them where you want them.', 'ok');
  }catch(err){
    setStatus('organize-status','Could not add that PDF: ' + friendlyError(err), 'err');
  } finally { prog.style.display = 'none'; }
});
/* Step 89: a page picture kept as a long text (data: address) had to be decoded again for every card on every redraw; as a blob address it is decoded once */
const orgThumbCache = new Map();
function orgThumbUrl(d){
  if(!d || d.slice(0,5) !== 'data:') return d;
  let u = orgThumbCache.get(d); if(u) return u;
  try{
    const i = d.indexOf(','), mime = d.slice(5, d.indexOf(';')), bin = atob(d.slice(i+1)), a = new Uint8Array(bin.length);
    for(let k=0;k<bin.length;k++) a[k] = bin.charCodeAt(k);
    u = URL.createObjectURL(new Blob([a], {type: mime}));
  }catch(e){ u = d; }
  orgThumbCache.set(d, u); return u;
}
function renderOrganizeGrid(){
  const grid = document.getElementById('organize-grid');
  { const sg = orgSig(organizePages);
    if(orgLastSig === null){ orgInitial = orgCopy(organizePages); }
    else if(sg !== orgLastSig && !orgUndoing && orgLastState){ orgHist.push(orgLastState); if(orgHist.length > 40) orgHist.shift(); }
    orgLastSig = sg; orgLastState = orgCopy(organizePages); orgUndoing = false;
    const ub = document.getElementById('organize-undo'), bk = document.getElementById('organize-bulk');
    if(ub) ub.disabled = !orgHist.length; if(bk) bk.hidden = !organizePages.length; }
  /* Step 89: with many pages every click used to rebuild all cards AND give each one its own 10 listeners (about 250 ms on a phone for 150 pages).
     Now: one set of listeners on the grid, cards are built off-screen and added in one go, and the positions are counted once. */
  if(!grid.__orgDeleg){
    grid.__orgDeleg = true;
    const mv = (from, to)=>{ const [item] = organizePages.splice(from, 1); organizePages.splice(to, 0, item); renderOrganizeGrid(); };
    grid.addEventListener('click', e=>{
      const b = e.target.closest && e.target.closest('button[data-act]'); if(!b || b.disabled) return;
      const card = b.closest('.organize-card'); if(!card) return;
      const i = parseInt(card.dataset.i, 10), p = organizePages[i]; if(!p) return;
      e.stopPropagation();
      switch(b.dataset.act){
        case 'left': if(i > 0) mv(i, i-1); break;
        case 'right': if(i < organizePages.length - 1) mv(i, i+1); break;
        case 'rot': p.rotation = (p.rotation + 90) % 360; renderOrganizeGrid(); break;
        case 'del': p.removed = !p.removed; renderOrganizeGrid(); break;
        case 'dup': organizePages.splice(i+1, 0, Object.assign({}, p, {extra:true, removed:false, label: p.blank ? undefined : (p.label || ('Page ' + (p.origIndex+1))) + ' (copy)'})); renderOrganizeGrid(); break;
        case 'blank': organizePages.splice(i+1, 0, makeBlankOrgPage()); renderOrganizeGrid(); break;
      }
    });
    const cardOf = e => e.target.closest && e.target.closest('.organize-card');
    grid.addEventListener('dragstart', e=>{ const c = cardOf(e); if(c) e.dataTransfer.setData('text/plain', c.dataset.i); });
    grid.addEventListener('dragover', e=>{ const c = cardOf(e); if(c){ e.preventDefault(); c.classList.add('drag-over'); } });
    grid.addEventListener('dragleave', e=>{ const c = cardOf(e); if(c) c.classList.remove('drag-over'); });
    grid.addEventListener('drop', e=>{
      const c = cardOf(e); if(!c) return;
      e.preventDefault(); c.classList.remove('drag-over');
      const from = parseInt(e.dataTransfer.getData('text/plain'), 10), to = parseInt(c.dataset.i, 10);
      if(isNaN(from) || isNaN(to) || from === to) return;
      mv(from, to);
    });
  }
  grid.textContent = '';
  const frag = document.createDocumentFragment();
  let keptBefore = 0;
  const mkBtn = (act, txt, title, cls)=>{
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.act = act; b.textContent = txt; b.title = title; b.setAttribute('aria-label', title);
    if(cls) b.className = cls;
    return b;
  };
  organizePages.forEach((p, i)=>{
    const card = document.createElement('div');
    card.className = 'organize-card' + (p.removed ? ' removed' : '');
    card.draggable = true;
    card.dataset.i = i;
    const wrap = document.createElement('div');
    wrap.className = 'thumb-wrap';
    const img = document.createElement('img');
    img.decoding = 'async';
    img.src = orgThumbUrl(p.thumb);
    img.style.transform = 'rotate(' + p.rotation + 'deg)';
    wrap.appendChild(img);
    const num = document.createElement('div');
    num.className = 'num';
    num.textContent = p.blank ? 'Blank page' : (p.label || ('Page ' + (p.origIndex + 1)));
    if(!p.removed && !p.extra){
      const pos = keptBefore + 1;
      if(pos !== p.origIndex + 1) num.textContent += ' → #' + pos;
    }
    if(!p.removed) keptBefore++;
    const btns = document.createElement('div');
    btns.className = 'btns';
    btns.style.flexWrap = 'wrap';
    const leftBtn = mkBtn('left', '←', 'Move earlier', 'move-btn'); leftBtn.disabled = i === 0;
    const rightBtn = mkBtn('right', '→', 'Move later', 'move-btn'); rightBtn.disabled = i === organizePages.length - 1;
    const rotBtn = mkBtn('rot', '⟳', 'Rotate 90°'); rotBtn.setAttribute('aria-label', 'Rotate 90 degrees');
    const delBtn = mkBtn('del', p.removed ? '↺' : '✕', p.removed ? 'Restore page' : 'Remove page', 'danger');
    const dupBtn = mkBtn('dup', '⧉', 'Duplicate page');
    const blankBtn = mkBtn('blank', '＋', 'Insert a blank page after this one');
    btns.appendChild(leftBtn); btns.appendChild(rotBtn); btns.appendChild(rightBtn); btns.appendChild(delBtn); btns.appendChild(dupBtn); btns.appendChild(blankBtn);
    card.appendChild(wrap); card.appendChild(num); card.appendChild(btns);
    const oh = makeDragHandle();
    attachHandleDrag(oh, card, grid, '.organize-card', i, (from, to)=>{
      const [item] = organizePages.splice(from, 1);
      organizePages.splice(to, 0, item);
      renderOrganizeGrid();
    });
    card.appendChild(oh);
    frag.appendChild(card);
  });
  grid.appendChild(frag);
  const remaining = organizePages.filter(p=>!p.removed).length;
  document.getElementById('organize-go').disabled = remaining < 1;
  document.getElementById('organize-add-blank').disabled = document.getElementById('organize-add-pdf').disabled = !organizePages.length || !organizeSrcDoc;   /* Step 45: not usable while no file is loaded */
  /* Step 27: one-line summary of what will change, and keep rotated thumbnails inside their frame */
  const hint = document.getElementById('organize-hint');
  if(hint){
    const removed = organizePages.length - remaining;
    const rotated = organizePages.filter(p=>!p.removed && p.rotation).length;
    const rem = organizePages.filter(p=>!p.removed && !p.extra), origOrder = rem.map(p=>p.origIndex).sort((x,y)=>x-y);
    const moved = rem.filter((p,k)=>origOrder[k] !== p.origIndex).length;
    if(!organizePages.length){ hint.textContent = ''; hint.className = 'hint'; }
    else if(!remaining){ hint.textContent = 'Every page is removed — restore at least one.'; hint.className = 'hint err'; }
    else {
      const bits = [];
      if(removed) bits.push(removed + ' removed');
      if(rotated) bits.push(rotated + ' rotated');
      if(moved) bits.push(moved + ' moved');
      const added = organizePages.filter(p=>!p.removed && p.extra).length;
      if(added) bits.push(added + ' added');
      hint.textContent = bits.length ? 'The new PDF will have ' + remaining + (remaining === 1 ? ' page · ' : ' pages · ') + bits.join(' · ') : 'No changes yet — drag, rotate or remove pages.';
      hint.className = 'hint' + (bits.length ? ' ok' : '');
    }
  }
  requestAnimationFrame(()=>{
    grid.querySelectorAll('.organize-card').forEach((card, i)=>{
      const p = organizePages[i], img = card.querySelector('img'), wrap = card.querySelector('.thumb-wrap');
      if(!p || !img || !wrap) return;
      if(p.rotation % 180 === 0){ img.style.transform = 'rotate(' + p.rotation + 'deg)'; return; }
      const W = wrap.clientWidth, H = wrap.clientHeight, dw = img.offsetWidth, dh = img.offsetHeight;
      const k = (dw && dh) ? Math.min(W/dh, H/dw) : 1;
      img.style.transform = 'rotate(' + p.rotation + 'deg) scale(' + k.toFixed(3) + ')';
    });
  });
}

withBusy(document.getElementById('organize-go'), 'Applying…', async ()=>{
  const remaining = organizePages.filter(p=>!p.removed);
  if(!remaining.length){ setStatus('organize-status','At least one page must remain.', 'err'); return; }
  const prog = document.getElementById('organize-progress');
  prog.style.display='block'; prog.max=remaining.length; prog.value=0;
  setStatus('organize-status','Applying…');
  try{
    const outDoc = await PDFDocument.create();
    for(const p of remaining){
      let page;
      const srcDoc = p.src || organizeSrcDoc;
      if(p.blank){
        const ref = outDoc.getPageCount() ? outDoc.getPage(outDoc.getPageCount()-1).getSize() : {width:595.28, height:841.89};
        page = outDoc.addPage([ref.width, ref.height]);
      } else if(srcDoc.mode === 'vector'){
        [page] = await outDoc.copyPages(srcDoc.doc, [p.origIndex]);
        outDoc.addPage(page);
      } else {
        const before = outDoc.getPageCount();
        await buildPdfFromIndices(srcDoc, [p.origIndex], null, outDoc);
        page = outDoc.getPage(before);
      }
      if(p.rotation){
        const current = ((page.getRotation().angle % 360) + 360) % 360;
        page.setRotation(PDFLib.degrees((current + p.rotation) % 360));
      }
      prog.value++;
    }
    /* Step 41: Organize now keeps what Remove / Extract / Merge keep: the bookmarks of the pages that stay (placed at their new position),
       fillable form fields (copies get new names), and the title / author. It used to drop all of them. */
    let keptMarks = 0, formFields = 0;
    if(organizeSrcDoc.mode === 'vector'){
      try{
        const first = new Map();
        remaining.forEach((p, k)=>{ if(!p.blank && !p.extra && !p.src && !first.has(p.origIndex)) first.set(p.origIndex, k); });
        if(first.size){
          const tree = readSourceOutline(organizeSrcDoc.doc, Array.from({length: organizeSrcDoc.pageCount}, (_,i)=>i));
          const own = placeOutline(filterOutline(tree, first), 0, 0);
          const count = list => list.reduce((n, it)=> n + 1 + count(it.children || []), 0);
          if(own.length){ addOutline(outDoc, own); keptMarks = count(own); }
        }
      }catch(e){}
      try{
        const src = organizeSrcDoc.doc, t = src.getTitle(), au = src.getAuthor(), su = src.getSubject();
        if(t) outDoc.setTitle(t); if(au) outDoc.setAuthor(au); if(su) outDoc.setSubject(su);
      }catch(e){}
    }
    try{ formFields = carryOverForms(outDoc, 0, new Set(), []); }catch(e){}
    try{ outDoc.setCreator('PDF Controller'); outDoc.setProducer('PDF Controller'); }catch(e){}
    checkCompressCancel();
    const out = await outDoc.save({ updateFieldAppearances:false });
    const base = organizeFile.name.replace(/\.pdf$/i,'');
    setStatus('organize-status','Done — ' + remaining.length + ' page(s) saved' + (keptMarks ? ' · ' + keptMarks + ' bookmark' + (keptMarks > 1 ? 's' : '') + ' kept' : '') + (formFields ? ' · ' + formFields + ' form field' + (formFields > 1 ? 's' : '') + ' still fillable' : '') + '.', 'ok');
    download(out, base + '-organized.pdf', 'application/pdf', 'organize-status');
  }catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('organize-status','Error: ' + friendlyError(err), 'err');
  } finally {
    prog.style.display='none';
  }
});


})();
