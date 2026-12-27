/* Tool: Metadata */
(function(){
if(window.__pdfcMissing) return;
// =============================================================================
// 12. METADATA
// =============================================================================
let metadataFile = null, metadataDoc = null, metadataLoadSeq = 0;
const metaFields = ['meta-title','meta-author','meta-subject','meta-keywords'];
function setMetaInputs(enabled, clear){
  metaFields.forEach(id=>{ const el = document.getElementById(id); if(!el) return; if(clear) el.value = ''; el.disabled = !enabled; });
}
setupDrop('metadata-drop','metadata-input', async files=>{
  if(!files.length) return;
  const seq = ++metadataLoadSeq, f = files[0];
  metadataFile = f;
  metadataDoc = null;
  document.getElementById('metadata-go').disabled = true;
  document.getElementById('metadata-filename').textContent = f.name;
  setMetaInputs(false, true);
  setStatus('metadata-status','Reading metadata…');
  try{
    const bytes = await f.arrayBuffer();
    const doc = await loadEditable(bytes);
    if(seq !== metadataLoadSeq) return;
    metadataDoc = doc;
    document.getElementById('meta-title').value = metadataDoc.getTitle() || '';
    document.getElementById('meta-author').value = metadataDoc.getAuthor() || '';
    document.getElementById('meta-subject').value = metadataDoc.getSubject() || '';
    document.getElementById('meta-keywords').value = metadataDoc.getKeywords() || '';
    setMetaInputs(true, false);
    document.getElementById('metadata-go').disabled = false;
    setStatus('metadata-status','');
  }catch(err){
    if(seq !== metadataLoadSeq) return;
    metadataFile = null; metadataDoc = null;
    document.getElementById('metadata-filename').textContent = '';
    setMetaInputs(false, true);
    setStatus('metadata-status','Could not read this PDF: ' + friendlyError(err), 'err');
  }
}, false, isPdfFile, 'metadata-status');

withBusy(document.getElementById('metadata-go'), 'Saving…', async ()=>{
  if(!metadataDoc || !metadataFile){ setStatus('metadata-status','Please choose a PDF first.', 'err'); return; }
  const curFile = metadataFile, curDoc = metadataDoc;
  setStatus('metadata-status','Saving…');
  try{
    curDoc.setTitle(document.getElementById('meta-title').value);
    curDoc.setAuthor(document.getElementById('meta-author').value);
    curDoc.setSubject(document.getElementById('meta-subject').value);
    curDoc.setKeywords(document.getElementById('meta-keywords').value.split(',').map(s=>s.trim()).filter(Boolean));
    curDoc.setModificationDate(new Date());
    const out = await curDoc.save();
    const base = curFile.name.replace(/\.pdf$/i,'');
    setStatus('metadata-status','Done — metadata updated.', 'ok');
    download(out, base + '-metadata.pdf', 'application/pdf', 'metadata-status');
  }catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('metadata-status','Error: ' + friendlyError(err), 'err');
  }
});


})();
