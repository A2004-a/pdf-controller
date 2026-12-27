/* Tool: Images -> PDF */
(function(){
if(window.__pdfcMissing) return;
// =============================================================================
// 13. PNG/IMAGE TO PDF (Universal formats: PNG, JPG, WebP, BMP, GIF, SVG)
// =============================================================================
let imgFiles = [];
setupDrop('png2pdf-drop','png2pdf-input', files=>{
  imgFiles = imgFiles.concat(files);
  refreshImgList();
}, true, isImageFile, 'png2pdf-status');

function refreshImgList(){
  renderFileList('png2pdf-list', imgFiles,
    (from,to)=>{ if(!Number.isInteger(from)||from<0||from>=imgFiles.length||from===to) return; const [item]=imgFiles.splice(from,1); imgFiles.splice(to,0,item); refreshImgList(); },
    (i)=>{ imgFiles.splice(i,1); refreshImgList(); });
  document.getElementById('png2pdf-go').disabled = imgFiles.length < 1;
  setStatus('png2pdf-status','');
}
document.getElementById('png2pdf-clear').addEventListener('click', ()=>{
  imgFiles = [];
  document.getElementById('png2pdf-input').value = '';
  refreshImgList();
});

withBusy(document.getElementById('png2pdf-go'), 'Converting…', async ()=>{
  const list = imgFiles.slice();
  if(!list.length){ setStatus('png2pdf-status','Please add at least one image first.','err'); return; }
  const prog = document.getElementById('png2pdf-progress');
  const layout = document.getElementById('png2pdf-layout').value;
  prog.style.display='block'; prog.max=list.length; prog.value=0;
  setStatus('png2pdf-status','Processing images…');

  try{
    const SIZES = {a4:[595.28,841.89], letter:[612,792], legal:[612,1008], a3:[841.89,1190.55], a5:[419.53,595.28]};
    const orient = document.getElementById('png2pdf-orient').value;
    const margin = parseFloat(document.getElementById('png2pdf-margin').value) || 0;
    const enlarge = document.getElementById('png2pdf-enlarge').checked;
    const separate = document.getElementById('png2pdf-separate').checked && list.length > 1;
    const zip = separate ? new JSZip() : null, used = new Set();
    let outDoc = await PDFDocument.create();
    for(const f of list){
      const norm = await normalizeImageFile(f);
      if(separate) outDoc = await PDFDocument.create();
      const img = await outDoc.embedPng(norm.bytes);
      if(layout === 'fit'){
        const m = margin;
        const page = outDoc.addPage([img.width + 2*m, img.height + 2*m]);
        page.drawImage(img, {x:m, y:m, width:img.width, height:img.height});
      } else {
        let [pw, ph] = SIZES[layout] || SIZES.a4;
        const land = orient === 'landscape' || (orient === 'auto' && img.width > img.height);
        if(land && pw < ph){ const t = pw; pw = ph; ph = t; }
        else if(!land && pw > ph){ const t = pw; pw = ph; ph = t; }
        const page = outDoc.addPage([pw, ph]);
        const availW = pw - 2*margin, availH = ph - 2*margin;
        const scale = Math.min(availW / img.width, availH / img.height, enlarge ? Infinity : 1);
        const w = img.width * scale, h = img.height * scale;
        page.drawImage(img, {x:(pw - w)/2, y:(ph - h)/2, width:w, height:h});
      }
      if(separate){
        let nm = f.name.replace(/\.[^.]+$/,'') || 'image', k = nm, c = 2;
        while(used.has(k.toLowerCase())) k = nm + '-' + (c++);
        used.add(k.toLowerCase());
        zip.file(k + '.pdf', await outDoc.save());
      }
      prog.value++;
    }
    if(separate){
      const blob = await zip.generateAsync({type:'blob', compression:'STORE'});
      setStatus('png2pdf-status','Done — ' + list.length + ' PDFs zipped.', 'ok');
      download(blob, 'images-pdfs.zip', 'application/zip', 'png2pdf-status');
      return;
    }
    const out = await outDoc.save();
    setStatus('png2pdf-status','Done — ' + list.length + ' image' + (list.length>1?'s':'') + ' converted to one PDF.', 'ok');
    download(out, 'images.pdf', 'application/pdf', 'png2pdf-status');
  }catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('png2pdf-status','Error: ' + friendlyError(err), 'err');
  } finally {
    prog.style.display='none';
  }
});


})();
