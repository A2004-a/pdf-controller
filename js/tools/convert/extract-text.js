/* Tool: Extract Text */
(function(){
if(window.__pdfcMissing) return;
// =============================================================================
// 16. EXTRACT TEXT
// =============================================================================
let extractTextFile = null, extractedText = '';
setupDrop('extract-text-drop','extract-text-input', files=>{
  if(!files.length) return;
  extractTextFile = files[0];
  extractedText = '';
  document.getElementById('extract-text-filename').textContent = extractTextFile.name;
  document.getElementById('extract-text-go').disabled = false;
  document.getElementById('extract-text-copy').disabled = true;
  setStatus('extract-text-status','');
}, false, isPdfFile, 'extract-text-status');

withBusy(document.getElementById('extract-text-go'), 'Extracting…', async ()=>{
  if(!extractTextFile){ setStatus('extract-text-status','Please choose a PDF first.','err'); return; }
  const curFile = extractTextFile;
  const withBreaks = document.getElementById('extract-text-pagebreaks').checked;
  const prog = document.getElementById('extract-text-progress');
  extractedText = '';
  document.getElementById('extract-text-copy').disabled = true;
  setStatus('extract-text-status','Extracting…');
  let pdf = null;
  try{
    const bytes = await curFile.arrayBuffer();
    pdf = await pdfjsLib.getDocument({data: bytes}).promise;
    prog.style.display='block'; prog.max=pdf.numPages; prog.value=0;
    let out = '', hasText = false;
    for(let i=1; i<=pdf.numPages; i++){
      checkCompressCancel();
      const page = await pdf.getPage(i);
      try{
        const content = await page.getTextContent();
        let pt = '', lastY = null;
        for(const it of content.items){
          if(!it.str && !it.hasEOL) continue;
          const y = it.transform ? it.transform[5] : null;
          if(pt && lastY !== null && y !== null && Math.abs(y - lastY) > Math.max(2, (it.height || 10) * 0.5) && !pt.endsWith('\n')) pt += '\n';
          else if(pt && !/\s$/.test(pt) && it.str && !/^\s/.test(it.str)) pt += ' ';
          pt += it.str;
          if(it.hasEOL && !pt.endsWith('\n')) pt += '\n';
          if(it.str) lastY = y;
        }
        const cleaned = pt.replace(/[ \t]+\n/g, '\n').trim();
        if(cleaned.length) hasText = true;
        out += cleaned;
        out += (withBreaks && i < pdf.numPages) ? ('\n\n----- Page ' + (i+1) + ' -----\n\n') : '\n\n';
      } finally { try{ page.cleanup(); }catch(_){} }
      prog.value++;
    }
    const base = curFile.name.replace(/\.pdf$/i,'');
    if(!hasText){
      setStatus('extract-text-status','No extractable text found — this PDF may be scanned images without OCR.', 'err');
    } else {
      extractedText = out;
      document.getElementById('extract-text-copy').disabled = false;
      setStatus('extract-text-status','Done — text extracted.', 'ok');
      download(out, base + '.txt', 'text/plain;charset=utf-8', 'extract-text-status');
    }
  }catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('extract-text-status','Error: ' + friendlyError(err), 'err');
  } finally {
    try{ if(pdf) pdf.destroy(); }catch(_){}
    prog.style.display='none';
  }
});
document.getElementById('extract-text-copy').addEventListener('click', async ()=>{
  if(!extractedText) return;
  try{
    await navigator.clipboard.writeText(extractedText);
    setStatus('extract-text-status','Copied to clipboard.', 'ok');
  }catch(e){
    setStatus('extract-text-status','Could not access the clipboard — try the downloaded .txt file.', 'err');
  }
});


})();
