/* Tool: Merge PDFs */
(function(){
if(window.__pdfcMissing) return;
let mergeFiles = [];
const mergeRanges = new Map();   /* File -> page range text */
/* Step 38: Merge keeps what the old version threw away.
   - each file's own bookmarks now come along, nested under that file's bookmark (they used to vanish)
   - form fields stay fillable (the page copy used to leave them orphaned) and clashing field names are renamed, not mixed up
   - every file shows its page count, a wrong page range turns red straight away, and a total is shown before merging
   - Cancel works between files, the status names the file being merged, and form looks are never rewritten on save */
let mergeInfoToken = 0;
async function countPdfPages(file){
  if(file.size > 300*1024*1024) return { pages: 0, big: true };
  try{
    const buf = new Uint8Array(await file.arrayBuffer());
    try{
      if(typeof pdfjsLib !== 'undefined' && pdfjsLib.getDocument){
        const pdf = await pdfjsLib.getDocument({data: buf.slice(0)}).promise;
        const n = pdf.numPages; try{ await pdf.destroy(); }catch(e){}
        if(n > 0) return { pages: n };
      }
    }catch(e){}
    const d = await PDFDocument.load(buf, {ignoreEncryption:true, updateMetadata:false, throwOnInvalidObject:false});
    return { pages: d.getPageCount() };
  }catch(e){ return { pages: 0, bad: true }; }
}
function mergeSelection(f){
  const info = mergeInfo.get(f);
  if(!info || !info.pages) return null;
  const txt = (mergeRanges.get(f) || '').trim();
  if(!txt) return { count: info.pages, state: 'all' };
  const r = parseRangesDetailed(txt, info.pages);
  if(!r.idx.length) return { count: 0, state: 'bad', ignored: r.ignored };
  return { count: r.idx.length, state: (r.ignored.length || r.clipped.length) ? 'warn' : 'ok', ignored: r.ignored, clipped: r.clipped };
}
function updateMergeBadges(){
  const lis = document.querySelectorAll('#merge-list li');
  let total = 0, known = 0, bad = 0;
  mergeFiles.forEach((f, i)=>{
    const li = lis[i]; if(!li) return;
    const info = mergeInfo.get(f), badge = li.querySelector('.mpages'), inp = li.querySelector('input[type=text]');
    if(badge) badge.textContent = !info ? '…' : (info.pages ? info.pages + (info.pages === 1 ? ' page' : ' pages') : (info.big ? 'large file' : 'unreadable?'));
    const sel = mergeSelection(f);
    if(sel){ total += sel.count; known++; if(sel.state === 'bad') bad++; }
    if(inp){
      const st = sel ? sel.state : 'all';
      inp.style.borderColor = st === 'bad' ? '#d93025' : (st === 'warn' ? '#e8a200' : '');
      inp.setAttribute('aria-invalid', st === 'bad' ? 'true' : 'false');
      inp.title = st === 'bad' ? 'No valid pages in “' + inp.value + '” — this file has ' + info.pages + ' pages' :
        (st === 'warn' ? 'Some parts are outside the file or not understood and will be skipped' : (info && info.pages ? 'This file has ' + info.pages + ' pages' : ''));
    }
  });
  const sum = document.getElementById('merge-summary');
  if(!sum) return;
  if(!mergeFiles.length){ sum.textContent = ''; return; }
  if(mergeFiles.length === 1){ sum.textContent = 'Add at least one more PDF to merge (this one has ' + (known ? total : '…') + ' page' + (total === 1 && known ? '' : 's') + (bad ? ' — range has no valid pages' : '') + ').'; return; }
  sum.textContent = (known === mergeFiles.length ? '' : 'Counting pages… ') + mergeFiles.length + ' file' + (mergeFiles.length > 1 ? 's' : '') + ' · ' +
    total + (known === mergeFiles.length ? '' : '+') + ' page' + (total === 1 ? '' : 's') + ' will be merged' +
    (bad ? ' · ' + bad + ' file' + (bad > 1 ? 's have' : ' has') + ' a page range with no valid pages (red box)' : '');
}
async function loadMergeInfo(){
  const token = ++mergeInfoToken;
  for(const f of mergeFiles.slice()){
    if(token !== mergeInfoToken) return;
    if(mergeInfo.has(f)) continue;
    mergeInfo.set(f, await countPdfPages(f));
    if(token === mergeInfoToken) updateMergeBadges();
  }
}
setupDrop('merge-drop','merge-input', files=>{
  mergeFiles = mergeFiles.concat(files);
  refreshMerge();
}, true, isPdfFile, 'merge-status');
function refreshMerge(){
  renderFileList('merge-list', mergeFiles,
    (from,to)=>{ if(!Number.isInteger(from)||from<0||from>=mergeFiles.length||from===to) return; const [item]=mergeFiles.splice(from,1); mergeFiles.splice(to,0,item); refreshMerge(); },
    (i)=>{ const [rem]=mergeFiles.splice(i,1); mergeRanges.delete(rem); refreshMerge(); });
  document.querySelectorAll('#merge-list li').forEach((li,i)=>{
    const file = mergeFiles[i]; if(!file) return;
    const badge = document.createElement('small');
    badge.className = 'mpages'; badge.style.cssText = 'flex:none;margin-left:6px;opacity:.75;white-space:nowrap';
    const inp = document.createElement('input');
    inp.type = 'text'; inp.placeholder = 'All pages'; inp.value = mergeRanges.get(file) || '';
    inp.setAttribute('aria-label','Pages to include from ' + file.name);
    inp.style.cssText = 'width:96px;margin:0 6px;flex:none';
    inp.addEventListener('input', ()=>{ mergeRanges.set(file, inp.value); updateMergeBadges(); });
    inp.addEventListener('mousedown', e=> e.stopPropagation());
    inp.addEventListener('pointerdown', e=> e.stopPropagation());
    inp.addEventListener('dragstart', e=> e.stopPropagation());
    li.insertBefore(badge, li.querySelector('.btn-group'));
    li.insertBefore(inp, li.querySelector('.btn-group'));
  });
  document.getElementById('merge-go').disabled = mergeFiles.length < 2;
  setStatus('merge-status','');
  const seenKey = new Set(), dups = [];
  mergeFiles.forEach(f=>{ const k = f.name + '|' + f.size; if(seenKey.has(k) && !dups.includes(f.name)) dups.push(f.name); seenKey.add(k); });
  if(dups.length) setStatus('merge-status','Note: ' + dups.join(', ') + (dups.length>1?' appear':' appears') + ' more than once in the list.');
  updateMergeBadges();
  loadMergeInfo();
}
const mergeSort = fn => { mergeFiles.sort(fn); refreshMerge(); };
document.getElementById('merge-sort-az').addEventListener('click', ()=>mergeSort((a,b)=>a.name.localeCompare(b.name, undefined, {numeric:true, sensitivity:'base'})));
document.getElementById('merge-sort-za').addEventListener('click', ()=>mergeSort((a,b)=>b.name.localeCompare(a.name, undefined, {numeric:true, sensitivity:'base'})));
document.getElementById('merge-reverse').addEventListener('click', ()=>{ mergeFiles.reverse(); refreshMerge(); });
document.getElementById('merge-clear').addEventListener('click', ()=>{
  mergeRanges.clear();
  mergeFiles = [];
  document.getElementById('merge-input').value = '';
  refreshMerge();
});
withBusy(document.getElementById('merge-go'), 'Merging…', async ()=>{
  const runFiles = mergeFiles.slice();
  const mutBtns = ['merge-sort-az','merge-sort-za','merge-reverse','merge-clear'].map(id=>document.getElementById(id));
  mutBtns.forEach(b=>{ if(b) b.disabled = true; });
  const prog = document.getElementById('merge-progress');
  prog.style.display='block'; prog.max=runFiles.length; prog.value=0;
  setStatus('merge-status','Merging…');
  try{
    const outDoc = await PDFDocument.create();
    const failed = [], badRanges = [], rebuilt = [], marks = [], renamed = [], usedNames = new Set(); let totalPages = 0, formFields = 0, keptMarks = 0, metaSrc = null;
    const wantMarks = document.getElementById('merge-bookmarks').checked, wantBlank = document.getElementById('merge-blank').checked;
    const wantOwn = document.getElementById('merge-keepmarks').checked;
    let fileNo = 0;
    for(const f of runFiles){
      fileNo++;
      checkCompressCancel();   /* Cancel works between files */
      setStatus('merge-status','Merging file ' + fileNo + ' of ' + runFiles.length + ': ' + f.name + '…');
      let loaded = null;
      try{
        /* Step 19: damaged files fall back to image pages instead of failing the whole merge */
        loaded = await robustLoadPdf(f);
        /* Step 88: remember Title / Author / Subject / Keywords of the first file that has any, so the merged file does not lose them */
        if(!metaSrc && loaded.mode === 'vector'){ try{ const d0 = loaded.doc, m0 = { t: d0.getTitle(), a: d0.getAuthor(), s: d0.getSubject(), k: d0.getKeywords() }; if(m0.t || m0.a || m0.s || m0.k) metaSrc = m0; }catch(e){} }
        const rtxt = (mergeRanges.get(f) || '').trim();
        const all = rtxt ? parseRanges(rtxt, loaded.pageCount) : Array.from({length: loaded.pageCount}, (_,i)=>i);
        if(!all.length){ badRanges.push(f.name + ' (“' + rtxt + '”, ' + loaded.pageCount + ' pages)'); continue; }
        const startAt = outDoc.getPageCount();
        let own = [];
        if(loaded.mode === 'vector'){
          if(wantOwn){ try{ own = placeOutline(readSourceOutline(loaded.doc, all), startAt, startAt); }catch(e){ own = []; } }
          (await outDoc.copyPages(loaded.doc, all)).forEach(p=>outDoc.addPage(p));
          try{ formFields += carryOverForms(outDoc, startAt, usedNames, renamed); }catch(e){}
        } else {
          await buildPdfFromIndices(loaded, all, checkCompressCancel, outDoc);
          rebuilt.push(f.name + (loaded.encrypted ? ' (protected)' : ''));
        }
        totalPages += all.length;
        const count = (list)=> list.reduce((n, it)=> n + 1 + count(it.children || []), 0);
        if(wantMarks) marks.push({title: f.name.replace(/\.pdf$/i,''), page: startAt, children: own});
        else own.forEach(it=> marks.push(it));
        keptMarks += count(own);
        if(wantBlank && all.length % 2 === 1){ const ref = outDoc.getPage(outDoc.getPageCount()-1).getSize(); outDoc.addPage([ref.width, ref.height]); }
      }catch(e){
        if(e && e.name === 'CancelError') throw e;
        failed.push(f.name + ' — ' + friendlyError(e));
      } finally {
        if(loaded && loaded.mode === 'raster' && loaded.pdf){ try{ loaded.pdf.destroy(); }catch(_){} }
      }
      prog.value++;
    }
    if(failed.length || badRanges.length){
      const msgs = [];
      if(badRanges.length) msgs.push('Fix page range for: ' + badRanges.join(' · '));
      if(failed.length) msgs.push('Could not read: ' + failed.join(' · ').replace(/[.\s]+$/, ''));
      setStatus('merge-status','Nothing was merged. ' + msgs.join('. ') + '.', 'err');
      return;
    }
    checkCompressCancel();
    if(marks.length) addOutline(outDoc, marks);
    try{ outDoc.setCreator('PDF Controller'); outDoc.setProducer('PDF Controller'); outDoc.setCreationDate(new Date()); outDoc.setModificationDate(new Date()); }catch(e){}
    /* Step 88: merged file keeps the first file's document info; the viewer title bar shows a real title instead of the file name */
    try{
      const baseName = runFiles[0].name.replace(/\.pdf$/i,'');
      outDoc.setTitle((metaSrc && metaSrc.t) || baseName);
      if(metaSrc && metaSrc.a) outDoc.setAuthor(metaSrc.a);
      if(metaSrc && metaSrc.s) outDoc.setSubject(metaSrc.s);
      if(metaSrc && metaSrc.k) outDoc.setKeywords(metaSrc.k.split(/[,;]\s*/).filter(Boolean));
    }catch(e){}
    setStatus('merge-status','Saving the merged file…');
    /* never rewrite form looks on save: the originals are kept exactly */
    const out = await outDoc.save({ updateFieldAppearances:false });
    setStatus('merge-status','Done — ' + runFiles.length + ' files, ' + totalPages + ' pages merged, ' + formatBytes(out.length) +
      (keptMarks ? ' · ' + keptMarks + ' original bookmark' + (keptMarks > 1 ? 's' : '') + ' kept' : '') +
      (formFields ? ' · ' + formFields + ' form field' + (formFields > 1 ? 's' : '') + ' still fillable' + (renamed.length ? ' (same names renamed: ' + renamed.slice(0, 4).join(', ') + (renamed.length > 4 ? ', …' : '') + ')' : '') : '') +
      (rebuilt.length ? ' · rebuilt as images (text not selectable): ' + rebuilt.join(', ') : '') + '.', 'ok');
    download(out, runFiles[0].name.replace(/\.pdf$/i,'') + '-merged.pdf', 'application/pdf', 'merge-status');
  }catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('merge-status','Error: ' + friendlyError(err), 'err');
  } finally {
    mutBtns.forEach(b=>{ if(b) b.disabled = false; });
    prog.style.display='none';
  }
});

})();
