/* Tool: Rotate Pages */
(function(){
if(window.__pdfcMissing) return;
// =============================================================================
// 5. STANDALONE ROTATE
// =============================================================================
let rotateFile = null, rotatePageCount = 0, rotateEncrypted = false;
/* Step 27: which pages will be rotated (and why not), shared by the hint and the real run */
function rotPlan(count){
  const scope = document.getElementById('rotate-scope').value;
  const all = Array.from({length:count}, (_,i)=>i);
  if(scope === 'all') return { idx: all };
  if(scope === 'odd') return { idx: all.filter(i=>i%2===0) };
  if(scope === 'even') return { idx: all.filter(i=>i%2===1) };
  const str = document.getElementById('rotate-range').value.trim();
  if(!str) return { idx: [], err: 'Type the pages to rotate, like 1, 3-5.' };
  const det = parseRangesDetailed(str, count);
  if(!det.idx.length) return { idx: [], err: 'No valid pages — this PDF has ' + count + ' pages.' };
  return { idx: det.idx.slice().sort((x,y)=>x-y), note: det.ignored.length ? ' · ignored: ' + det.ignored.join(', ') : '' };
}
function rotUpdateHint(){
  const hint = document.getElementById('rotate-hint'), go = document.getElementById('rotate-go');
  document.getElementById('rotate-range').style.display = document.getElementById('rotate-scope').value === 'range' ? 'inline-block' : 'none';
  if(!rotateFile || !rotatePageCount){ hint.textContent = ''; hint.className = 'hint'; return; }
  const plan = rotPlan(rotatePageCount);
  const angle = parseInt(document.getElementById('rotate-angle').value, 10) || 90;
  go.disabled = !plan.idx.length;
  if(plan.err || !plan.idx.length){ hint.textContent = plan.err || 'No pages to rotate.'; hint.className = 'hint err'; return; }
  const dir = angle === 90 ? '90° clockwise' : angle === 270 ? '90° counter-clockwise' : '180°';
  hint.textContent = 'Will rotate ' + plan.idx.length + ' of ' + rotatePageCount + ' pages (' + compressPages(plan.idx) + ') by ' + dir + (plan.note || '');
  hint.className = 'hint' + (plan.note ? '' : ' ok');
}
['rotate-angle','rotate-scope','rotate-range'].forEach(id=>{
  const el = document.getElementById(id);
  el.addEventListener('change', rotUpdateHint); el.addEventListener('input', rotUpdateHint);
});
let rotateLoadToken = 0;
setupDrop('rotate-drop', 'rotate-input', async files => {
  if(!files.length) return;
  const my = ++rotateLoadToken;
  rotateFile = files[0]; rotatePageCount = 0; rotateEncrypted = false;
  document.getElementById('rotate-filename').textContent = rotateFile.name;
  document.getElementById('rotate-go').disabled = true;
  setStatus('rotate-status', 'Reading PDF…');
  let loaded = null;
  try {
    loaded = await robustLoadPdf(rotateFile);
    if(my !== rotateLoadToken) return;
    rotatePageCount = loaded.pageCount;
    rotateEncrypted = loaded.mode === 'raster';
    document.getElementById('rotate-filename').textContent = rotateFile.name + ' — ' + rotatePageCount + ' page(s)';
    setStatus('rotate-status', rotateEncrypted
      ? (loaded.encrypted ? 'This PDF is protected, so rotating will rebuild its pages as images (text won\u2019t be selectable).' : 'This PDF needs compatibility mode, so rotating will rebuild its pages as images.')
      : '');
    rotUpdateHint();
  } catch(err){
    if(my !== rotateLoadToken) return;
    rotateFile = null; rotatePageCount = 0;
    rotUpdateHint();
    setStatus('rotate-status', 'Could not read PDF: ' + friendlyError(err), 'err');
  } finally {
    if(loaded && loaded.mode === 'raster' && loaded.pdf){ try{ loaded.pdf.destroy(); }catch(_){} }
  }
}, false, isPdfFile, 'rotate-status');

withBusy(document.getElementById('rotate-go'), 'Rotating…', async ()=>{
  if(!rotateFile){ setStatus('rotate-status', 'Please choose a PDF first.', 'err'); return; }
  const curFile = rotateFile;
  const angle = parseInt(document.getElementById('rotate-angle').value, 10) || 90;
  const prog = document.getElementById('rotate-progress');
  prog.style.display = 'block';
  setStatus('rotate-status', 'Applying rotation…');
  let loaded = null;
  try {
    /* always reload from the file so a second click never rotates twice */
    loaded = await robustLoadPdf(curFile);
    const plan = rotPlan(loaded.pageCount);
    if(!plan.idx.length){ setStatus('rotate-status', plan.err || 'No pages to rotate.', 'err'); return; }
    const targets = new Set(plan.idx);
    const norm = a => ((a % 360) + 360) % 360;
    prog.max = loaded.pageCount; prog.value = 0;
    let doc;
    if(loaded.mode === 'vector'){
      doc = loaded.doc;
      doc.getPages().forEach((page, i)=>{
        if(targets.has(i)) page.setRotation(PDFLib.degrees((norm(page.getRotation().angle) + angle) % 360));
        prog.value++;
      });
    } else {
      doc = await PDFDocument.create();
      for(let i=0; i<loaded.pageCount; i++){
        const before = doc.getPageCount();
        await buildPdfFromIndices(loaded, [i], null, doc);
        if(targets.has(i)){ const pg = doc.getPage(before); pg.setRotation(PDFLib.degrees((norm(pg.getRotation().angle) + angle) % 360)); }
        prog.value++;
      }
    }
    const out = await doc.save({ updateFieldAppearances:false });   /* Step 41: never rewrite form-field looks just to turn a page */
    const base = curFile.name.replace(/\.pdf$/i,'');
    setStatus('rotate-status', 'Done — ' + plan.idx.length + ' page(s) rotated by ' + angle + '°.' + (loaded.mode === 'raster' ? ' Pages were rebuilt as images.' : ''), 'ok');
    download(out, base + '-rotated.pdf', 'application/pdf', 'rotate-status');
  } catch(err) {
    if(err && err.name === 'CancelError') throw err;
    setStatus('rotate-status', 'Error: ' + friendlyError(err), 'err');
  } finally {
    if(loaded && loaded.mode === 'raster' && loaded.pdf){ try{ loaded.pdf.destroy(); }catch(_){} }
    prog.style.display = 'none';
  }
});


})();
