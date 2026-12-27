/* Tool: Split PDF */
(function(){
if(window.__pdfcMissing) return;
let splitFile = null, splitPageCount = 0, splitLoaded = null, splitOutline = [];
/* Step 39: Split keeps what it used to drop and gets two new abilities.
   - "Split by max file size" used to save every page alone to measure it, so a font or picture shared by all pages was counted
     again for each page: parts came out far too small (often one page each) and it was slow. Parts are now really built and
     checked against the limit, growing or shrinking until they fit.
   - new: split at top-level bookmarks (one file per chapter, named after the bookmark)
   - every part keeps its own bookmarks and still-fillable form fields, plus title/author; Cancel works while splitting */
async function splitBuild(indices, onProg){
  const outDoc = await PDFDocument.create();
  await buildPdfFromIndices(splitLoaded, indices, onProg, outDoc);
  if(splitLoaded.mode === 'vector'){
    try{
      const pos = new Map(); indices.forEach((s, k)=> pos.set(s, k));
      const own = placeOutline(filterOutline(splitOutline, pos), 0, 0);
      if(own.length) addOutline(outDoc, own);
    }catch(e){}
    try{ carryOverForms(outDoc, 0, new Set(), []); }catch(e){}
    try{
      const src = splitLoaded.doc;
      const t = src.getTitle(), au = src.getAuthor(), su = src.getSubject();
      if(t) outDoc.setTitle(t); if(au) outDoc.setAuthor(au); if(su) outDoc.setSubject(su);
      outDoc.setCreator('PDF Controller'); outDoc.setProducer('PDF Controller');
    }catch(e){}
  }
  return await outDoc.save({ updateFieldAppearances:false });
}
/* one file per top-level bookmark; pages before the first bookmark become the first file */
function splitChapterGroups(){
  const starts = [];
  splitOutline.forEach(it=>{ if(it.page >= 0 && !starts.some(x=>x.page === it.page)) starts.push({ page: it.page, title: it.title }); });
  starts.sort((a, b)=> a.page - b.page);
  if(!starts.length) return [];
  if(starts[0].page > 0) starts.unshift({ page: 0, title: 'Start' });
  return starts.map((st, k)=>{
    const end = k + 1 < starts.length ? starts[k+1].page : splitPageCount;
    const g = []; for(let p = st.page; p < end; p++) g.push(p);
    g.title = st.title; return g;
  });
}
/* groups of pages whose REAL saved size stays under the limit */
async function planSizeGroups(lim, prog){
  const n = splitPageCount, groups = [];
  let costs = null;
  if(splitLoaded.mode === 'vector'){ try{ costs = await estimateVectorCosts(splitLoaded.doc, n, 4000); }catch(e){} }
  const avg = splitFile.size / Math.max(1, n);
  const est = i => costs ? costs[i] : avg;
  const range = (s, e)=>{ const r = []; for(let i=s;i<e;i++) r.push(i); return r; };
  let s = 0;
  while(s < n){
    checkCompressCancel();
    let e = s, acc = 0;
    while(e < n && (e === s || acc + est(e) <= lim)){ acc += est(e); e++; }
    const bytesOf = new Map();
    const measure = async end=>{ const b = await splitBuild(range(s, end)); bytesOf.clear(); bytesOf.set(end, b); return b.length; };
    let lo = null, hi = null;
    if(await measure(e) <= lim) lo = e; else hi = e;
    for(let guard=0; guard<12; guard++){
      checkCompressCancel();
      if(hi === null){
        if(lo >= n) break;
        const ne = Math.min(n, lo + Math.max(1, Math.round((lo - s) * 0.3)));
        if(await measure(ne) <= lim) lo = ne; else hi = ne;
      } else if(lo === null){
        if(hi - s <= 1){ lo = s + 1; break; }          /* one page bigger than the limit gets its own file */
        const ne = s + Math.max(1, Math.floor((hi - s) * 0.7));
        if(await measure(ne) <= lim) lo = ne; else hi = ne;
      } else {
        if(hi - lo <= 1) break;
        const mid = Math.floor((lo + hi) / 2);
        if(await measure(mid) <= lim) lo = mid; else hi = mid;
      }
    }
    if(lo === null) lo = s + 1;
    const g = range(s, lo); g.bytes = bytesOf.get(lo) || null;
    groups.push(g); s = lo; prog.value = s;
  }
  return groups;
}
let splitLoadToken = 0;
function releaseSplitLoaded(){
  if(splitLoaded && splitLoaded.mode === 'raster' && splitLoaded.pdf){ try{ splitLoaded.pdf.destroy(); }catch(_){} }
  splitLoaded = null;
}
setupDrop('split-drop','split-input', async files=>{
  if(!files.length) return;
  const my = ++splitLoadToken;
  splitFile = files[0];
  releaseSplitLoaded();
  splitPageCount = 0; splitOutline = [];
  updateSplitHint();
  document.getElementById('split-go').disabled = true;
  document.getElementById('split-filename').textContent = splitFile.name;
  setStatus('split-status','Reading PDF…');
  try{
    const loaded = await robustLoadPdf(splitFile);
    if(my !== splitLoadToken){
      if(loaded.mode === 'raster' && loaded.pdf){ try{ loaded.pdf.destroy(); }catch(_){} }
      return;
    }
    splitLoaded = loaded;
    splitPageCount = splitLoaded.pageCount;
    splitOutline = [];
    if(!splitPageCount){
      document.getElementById('split-filename').textContent = splitFile.name + ' — 0 pages';
      setStatus('split-status','This PDF has no pages.','err');
      updateSplitHint();
      return;
    }
    if(splitLoaded.mode === 'vector'){ try{ splitOutline = readSourceOutline(splitLoaded.doc, Array.from({length: splitPageCount}, (_,i)=>i)); }catch(e){ splitOutline = []; } }
    document.getElementById('split-filename').textContent = splitFile.name + ' — ' + splitPageCount + ' page(s)';
    document.getElementById('split-go').disabled = false;
    setStatus('split-status', splitLoaded.mode === 'raster'
      ? (splitLoaded.encrypted ? 'This PDF is protected, so pages will be rebuilt as images (text won\u2019t be selectable).' : 'Loaded via compatibility mode.')
      : '');
    updateSplitHint();
  }catch(err){
    if(my !== splitLoadToken) return;
    setStatus('split-status','Could not read this PDF: ' + friendlyError(err), 'err');
  }
}, false, isPdfFile, 'split-status');
/* compressPages is now provided by js/core/pdf-structure.js */
function updateSplitHint(){
  const hint = document.getElementById('split-hint');
  if(!hint) return;
  const set = (t, c) => { hint.textContent = t; hint.className = 'hint' + (c ? ' ' + c : ''); };
  if(!splitLoaded){ set(''); return; }
  const mode = document.querySelector('input[name="split-mode"]:checked').value;
  if(mode === 'marks'){
    if(splitLoaded.mode !== 'vector') set('Bookmarks cannot be read from this file (it is protected or was rebuilt), so it cannot be split this way.', 'err');
    else { const cg = splitChapterGroups(); if(!cg.length) set('This PDF has no usable bookmarks. Pick another way to split.', 'err'); else set('Will create ' + cg.length + ' PDF' + (cg.length > 1 ? 's' : '') + ', one per top-level bookmark (' + cg.slice(0, 3).map(g=>g.title).join(' · ') + (cg.length > 3 ? ' · …' : '') + ').', 'ok'); }
    return;
  }
  if(mode === 'each'){ set('Will create ' + splitPageCount + ' separate PDFs, zipped together.' + (splitPageCount > 200 ? ' This many pages can take a while.' : ''), 'ok'); return; }
  if(mode === 'ranges'){
    const ps = document.getElementById('split-multi').value.split(/[,;]+/).map(x=>x.trim()).filter(Boolean);
    const ok = ps.filter(p=>parseRanges(p, splitPageCount).length).length;
    if(!ps.length) set('Type ranges separated by commas, like 1-3, 4-6, 7-end. Each range becomes its own PDF.');
    else if(!ok) set('No valid pages — this PDF has ' + splitPageCount + ' pages.', 'err');
    else set('Will create ' + ok + ' PDF' + (ok>1?'s':'') + (ok<ps.length ? ' · ' + (ps.length-ok) + ' range(s) ignored' : '') + '.', ok<ps.length ? '' : 'ok');
    return;
  }
  if(mode === 'every'){
    const n = Math.max(1, parseInt(document.getElementById('split-every').value,10)||1);
    const f = Math.ceil(splitPageCount / n);
    set('Will create ' + f + ' PDF' + (f>1?'s':'') + ' of up to ' + n + ' page' + (n>1?'s':'') + ' each.', 'ok'); return;
  }
  if(mode === 'size'){ set('Pages are grouped and each part is really built and checked, so every file stays under the limit (a single page bigger than the limit gets its own file).'); return; }
  const str = document.getElementById('split-range').value.trim();
  if(!str){ set('Leave empty to use all ' + splitPageCount + ' pages, or type a range like 1-3, 5.'); return; }
  const det = parseRangesDetailed(str, splitPageCount), idx = det.idx;
  if(!idx.length){ set('No valid pages — this PDF has ' + splitPageCount + ' pages.', 'err'); return; }
  const notes = (det.clipped.length ? ' · trimmed to fit: ' + det.clipped.join(', ') : '') +
                (det.ignored.length ? ' · ignored: ' + det.ignored.join(', ') : '');
  const ordered = idx.every((v,k)=>k===0||idx[k-1]<v);
  set('Will extract ' + idx.length + ' of ' + splitPageCount + ' pages: ' + compressPages(idx) + (ordered ? '' : ' · in the order you typed') + notes,
      (det.ignored.length || det.clipped.length) ? '' : 'ok');
}
document.getElementById('split-range').addEventListener('input', updateSplitHint);
document.querySelectorAll('input[name="split-mode"]').forEach(r=>r.addEventListener('change', updateSplitHint));
[['split-range','range'],['split-multi','ranges'],['split-every','every'],['split-size','size'],['split-size-unit','size']].forEach(([id,m])=>{
  const el = document.getElementById(id);
  const pick = ()=>{ const r = document.querySelector('input[name="split-mode"][value="'+m+'"]'); if(r && !r.checked){ r.checked = true; } updateSplitHint(); };
  el.addEventListener('input', pick); el.addEventListener('change', pick);
});
withBusy(document.getElementById('split-go'), 'Splitting…', async ()=>{
  if(!splitLoaded){ setStatus('split-status','Please choose a PDF first.', 'err'); return; }
  const mode = document.querySelector('input[name="split-mode"]:checked').value;
  const prog = document.getElementById('split-progress');
  setStatus('split-status','Splitting…');
  try{
    const base = splitFile.name.replace(/\.pdf$/i,''); const skipped = []; let skipNote = '';
    if(mode === 'range'){
      const rangeStr = document.getElementById('split-range').value.trim();
      const allIndices = Array.from({length: splitPageCount}, (_,i)=>i);
      const indices = rangeStr ? parseRanges(rangeStr, splitPageCount) : allIndices;
      if(!indices.length){ setStatus('split-status','No valid pages in that range.', 'err'); return; }
      prog.style.display='block'; prog.max=indices.length; prog.value=0;
      const out = await splitBuild(indices, ()=>prog.value++);
      setStatus('split-status','Done — ' + indices.length + ' page(s) extracted.', 'ok');
      const tag = rangeStr ? compressPages(indices.slice().sort((x,y)=>x-y)).replace(/–/g,'-').replace(/, /g,'_').slice(0,80) : 'all';
      download(out, base + '-pages-' + tag + '.pdf', 'application/pdf', 'split-status');
    } else if(mode === 'ranges' || mode === 'every' || mode === 'size' || mode === 'marks'){
      const tagOf = ix => compressPages(ix.slice().sort((a,b)=>a-b)).replace(/–/g,'-').replace(/, /g,'_').slice(0,80);
      let groups = [];
      if(mode === 'ranges'){
        String(document.getElementById('split-multi').value).toLowerCase().replace(/[\u2013\u2014\u2212]/g,'-').replace(/\s*(?:\bto\b|-)\s*/g,'-').split(/[,;]+/).map(x=>x.trim()).filter(Boolean).forEach(p=>{
          const ix = parseRanges(p, splitPageCount); if(ix.length) groups.push(ix); else skipped.push(p);
        });
        if(skipped.length) skipNote = ' · skipped (no valid pages): ' + skipped.join(', ');
        if(!groups.length){ setStatus('split-status','Type at least one valid range, e.g. 1-3, 4-6, 7-end.', 'err'); return; }
      } else if(mode === 'every'){
        const n = Math.max(1, parseInt(document.getElementById('split-every').value,10)||1);
        for(let st=0; st<splitPageCount; st+=n){ const ix=[]; for(let k=st;k<Math.min(st+n,splitPageCount);k++) ix.push(k); groups.push(ix); }
      } else if(mode === 'marks'){
        if(splitLoaded.mode !== 'vector'){ setStatus('split-status','Bookmarks cannot be read from this file, so it cannot be split this way.', 'err'); return; }
        groups = splitChapterGroups();
        if(!groups.length){ setStatus('split-status','This PDF has no usable bookmarks.', 'err'); return; }
      } else {
        const lim = (parseFloat(document.getElementById('split-size').value)||0) * parseInt(document.getElementById('split-size-unit').value,10);
        if(lim < 1024){ setStatus('split-status','Enter a size of at least 1 KB.', 'err'); return; }
        prog.style.display='block'; prog.max=splitPageCount; prog.value=0;
        setStatus('split-status','Building parts and checking their real size…');
        groups = await planSizeGroups(lim, prog);
      }
      prog.style.display='block'; prog.max=groups.length; prog.value=0;
      if(groups.length === 1){
        const out = groups[0].bytes || await splitBuild(groups[0]);
        setStatus('split-status','Done — 1 file (all pages fit in one part).' + skipNote, 'ok');
        download(out, base + '-pages-' + tagOf(groups[0]) + '.pdf', 'application/pdf', 'split-status'); return;
      }
      const zip = new JSZip(), w = String(groups.length).length;
      for(let g=0; g<groups.length; g++){
        checkCompressCancel();
        setStatus('split-status','Building file ' + (g+1) + ' of ' + groups.length + '…');
        const out = groups[g].bytes || await splitBuild(groups[g]);
        const nm = mode === 'marks' ? '-' + String(g+1).padStart(w,'0') + '-' + String(groups[g].title || 'part').replace(/[\\\/:*?"<>|\u0000-\u001f]+/g,'-').replace(/\s+/g,' ').trim().slice(0,50) + '-pages-' + tagOf(groups[g]) : '-part' + String(g+1).padStart(w,'0') + '-pages-' + tagOf(groups[g]);
        zip.file(base + nm + '.pdf', out);
        prog.value++;
      }
      const blob = await zip.generateAsync({type:'blob', compression:'STORE'});
      setStatus('split-status','Done — ' + groups.length + ' files zipped.' + skipNote, 'ok');
      download(blob, base + '-split.zip', 'application/zip', 'split-status');
    } else {
      prog.style.display='block'; prog.max=splitPageCount; prog.value=0;
      const zip = new JSZip();
      for(let i=0;i<splitPageCount;i++){
        checkCompressCancel();
        const out = await splitBuild([i]);
        zip.file(base + '-page' + String(i+1).padStart(String(splitPageCount).length,'0') + '.pdf', out);
        prog.value++;
      }
      /* PDFs are already compressed, so storing them is much faster and the zip is the same size */
      const blob = await zip.generateAsync({type:'blob', compression:'STORE'}, m=>{
        setStatus('split-status','Zipping… ' + Math.round(m.percent) + '%');
      });
      setStatus('split-status','Done — ' + splitPageCount + ' files zipped.', 'ok');
      download(blob, base + '-pages.zip', 'application/zip', 'split-status');
    }
  }catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('split-status','Error: ' + friendlyError(err), 'err');
  } finally {
    prog.style.display='none';
  }
});

})();
