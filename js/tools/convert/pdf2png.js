/* Tool: PDF -> Image (PNG/JPG/WebP) */
(function(){
if(window.__pdfcMissing) return;
// =============================================================================
// 14. PDF TO IMAGE (PNG, JPG, WebP)
// =============================================================================
let pdf2pngFile = null;
setupDrop('pdf2png-drop','pdf2png-input', files=>{
  if(!files.length) return;
  pdf2pngFile = files[0];
  document.getElementById('pdf2png-filename').textContent = pdf2pngFile.name;
  document.getElementById('pdf2png-go').disabled = false;
  document.getElementById('pdf2png-thumbs').innerHTML = '';
  setStatus('pdf2png-status','');
}, false, isPdfFile, 'pdf2png-status');

withBusy(document.getElementById('pdf2png-go'), 'Rendering…', async ()=>{
  const scale = parseFloat(document.getElementById('pdf2png-scale').value);
  const format = document.getElementById('pdf2png-format').value;
  const mime = format === 'jpeg' ? 'image/jpeg' : (format === 'webp' ? 'image/webp' : 'image/png');
  const ext = format === 'jpeg' ? 'jpg' : (format === 'webp' ? 'webp' : 'png');
  const prog = document.getElementById('pdf2png-progress');
  const thumbs = document.getElementById('pdf2png-thumbs');
  thumbs.innerHTML = '';
  setStatus('pdf2png-status','Rendering…');

  if(!pdf2pngFile){ setStatus('pdf2png-status','Please choose a PDF first.','err'); return; }
  const curFile = pdf2pngFile;
  let pdf = null;
  try{
    const bytes = await curFile.arrayBuffer();
    pdf = await pdfjsLib.getDocument({data: bytes}).promise;
    if(!pdf.numPages){ setStatus('pdf2png-status','This PDF has no pages.','err'); return; }
    prog.style.display='block'; prog.max=pdf.numPages; prog.value=0;
    const base = curFile.name.replace(/\.pdf$/i,'');
    let actualMime = mime, actualExt = ext;
    const zip = pdf.numPages > 1 ? new JSZip() : null;
    let singleBlob = null;

    for(let i=1;i<=pdf.numPages;i++){
      checkCompressCancel();
      const page = await pdf.getPage(i), canvas = document.createElement('canvas');
      try{
        const v0 = page.getViewport({scale:1});
        const safeScale = Math.max(0.5, Math.min(scale, 4096/Math.max(v0.width, v0.height), Math.sqrt(12e6/(v0.width*v0.height))));
        const viewport = page.getViewport({scale:safeScale});
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
        await page.render({canvasContext: ctx, viewport}).promise;
        let blob = await new Promise(res=>canvas.toBlob(res, mime, 0.92));
        if(!blob){ const dUrl = canvas.toDataURL(mime, 0.92); blob = await (await fetch(dUrl)).blob(); }
        if(i === 1 && format === 'webp' && blob.type === 'image/png'){ actualMime = 'image/png'; actualExt = 'png'; }
        if(zip) zip.file(base + '-page' + i + '.' + actualExt, blob);
        else singleBlob = blob;
        if(i <= 24){
          const thumb = document.createElement('img');
          thumb.alt = 'Page ' + i;
          thumb.src = canvas.toDataURL('image/jpeg', 0.65);
          thumbs.appendChild(thumb);
        }
      } finally {
        canvas.width = canvas.height = 0;
        try{ page.cleanup(); }catch(_){}
      }
      prog.value++;
    }
    setStatus('pdf2png-status','Done — ' + pdf.numPages + ' page(s) converted.', 'ok');
    if(singleBlob){
      download(singleBlob, base + '.' + actualExt, actualMime, 'pdf2png-status');
    } else {
      const zblob = await zip.generateAsync({type:'blob'});
      download(zblob, base + '-images.zip', 'application/zip', 'pdf2png-status');
    }
  }catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('pdf2png-status','Error: ' + friendlyError(err), 'err');
  } finally {
    try{ if(pdf) pdf.destroy(); }catch(_){}
    prog.style.display='none';
  }
});


})();
