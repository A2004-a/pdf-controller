/* Tool: Extract Images */
(function(){
if(window.__pdfcMissing) return;
// =============================================================================
// 17. EXTRACT IMAGES (Dual-pool object scanner + 1200ms timeout race)
// =============================================================================
let extractImagesFile = null;
setupDrop('extract-images-drop','extract-images-input', files=>{
  if(!files.length) return;
  extractImagesFile = files[0];
  document.getElementById('extract-images-filename').textContent = extractImagesFile.name;
  document.getElementById('extract-images-go').disabled = false;
  document.getElementById('extract-images-thumbs').innerHTML = '';
  setStatus('extract-images-status','');
}, false, isPdfFile, 'extract-images-status');

function pdfImageToCanvas(img){
  if(!img) return null;
  /* newer pdf.js versions return { bitmap } instead of raw pixel data */
  if(img.bitmap && (!img.data || !img.data.length)){
    try{
      const bm = img.bitmap, bc = document.createElement('canvas');
      bc.width = bm.displayWidth || bm.width || img.width; bc.height = bm.displayHeight || bm.height || img.height;
      bc.getContext('2d').drawImage(bm, 0, 0);
      return bc;
    }catch(e){ return null; }
  }
  if(img instanceof ImageBitmap || (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement)){
    const canvas = document.createElement('canvas');
    canvas.width = img.width; canvas.height = img.height;
    canvas.getContext('2d').drawImage(img, 0, 0);
    return canvas;
  }
  if(!img.width || !img.height || !img.data) return null;
  const canvas = document.createElement('canvas');
  canvas.width = img.width; canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  const imageData = ctx.createImageData(img.width, img.height);
  const data = imageData.data;
  const src = img.data;
  const Kind = pdfjsLib.ImageKind || {};
  if(img.kind === Kind.RGBA_32BPP && src.length === data.length){
    data.set(src);
  } else if(img.kind === Kind.RGB_24BPP || src.length === img.width*img.height*3){
    for(let i=0, j=0; j<data.length; i+=3, j+=4){
      data[j]=src[i]; data[j+1]=src[i+1]; data[j+2]=src[i+2]; data[j+3]=255;
    }
  } else if(img.kind === Kind.GRAYSCALE_1BPP){
    const rowBytes = Math.ceil(img.width/8);
    let k = 0;
    for(let y=0; y<img.height; y++){
      let byteIndex = y*rowBytes, bitBuffer = 0, bitsLeft = 0;
      for(let x=0; x<img.width; x++){
        if(bitsLeft === 0){ bitBuffer = src[byteIndex++]; bitsLeft = 8; }
        const bit = (bitBuffer >> 7) & 1; bitBuffer = (bitBuffer << 1) & 0xFF; bitsLeft--;
        const val = bit ? 255 : 0;
        data[k]=val; data[k+1]=val; data[k+2]=val; data[k+3]=255; k+=4;
      }
    }
  } else {
    return null;
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

withBusy(document.getElementById('extract-images-go'), 'Extracting…', async ()=>{
  const prog = document.getElementById('extract-images-progress');
  const thumbs = document.getElementById('extract-images-thumbs');
  thumbs.innerHTML = '';
  setStatus('extract-images-status','Scanning image streams…');

  try{
    const bytes = await extractImagesFile.arrayBuffer();
    const curFile = extractImagesFile;
    if(!curFile){ setStatus('extract-images-status','Please choose a PDF first.','err'); return; }
    let pdf = null;
    try{
      pdf = await pdfjsLib.getDocument({data: bytes}).promise;
      prog.style.display='block'; prog.max=pdf.numPages; prog.value=0;
      const zip = new JSZip();
      const base = curFile.name.replace(/\.pdf$/i,'');
      const seenObjs = new Set();
      let count = 0;

      for(let i=1; i<=pdf.numPages; i++){
        checkCompressCancel();
        const page = await pdf.getPage(i);
        try{
          const ops = await page.getOperatorList();
          for(let j=0; j<ops.fnArray.length; j++){
            checkCompressCancel();
            const fn = ops.fnArray[j];
            if(fn === pdfjsLib.OPS.paintImageXObject || fn === pdfjsLib.OPS.paintImageXObjectRepeat){
              const args = ops.argsArray[j];
              const name = args && args[0];
              if(!name || seenObjs.has(name)) continue;
              let imgObj = null, tid = 0;

              const fetchPromise = new Promise(resolve => {
                let handled = false;
                const tryGet = (pool) => {
                  if(!pool || typeof pool.get !== 'function') return false;
                  try {
                    if(typeof pool.has === 'function' && !pool.has(name)) return false;
                    pool.get(name, res => { if(!handled){ handled = true; resolve(res); } });
                    return true;
                  } catch(e){}
                  return false;
                };
                if(!tryGet(page.objs) && !tryGet(page.commonObjs)) resolve(null);
              });
              const timeoutPromise = new Promise(resolve => { tid = setTimeout(()=>resolve(null), 1200); });

              try{
                imgObj = await Promise.race([fetchPromise, timeoutPromise]);
              }catch(e){ continue; }
              finally{ clearTimeout(tid); }

              const canvas = pdfImageToCanvas(imgObj);
              if(!canvas || canvas.width < 10 || canvas.height < 10) continue;
              seenObjs.add(name);
              count++;
              try{
                const blob = await new Promise(res=>canvas.toBlob(res, 'image/png'));
                const outBlob = blob || await (await fetch(canvas.toDataURL('image/png'))).blob();
                zip.file(base + '-p' + i + '-img' + count + '.png', outBlob);
                if(count <= 24){
                  const thumb = document.createElement('img');
                  thumb.alt = 'Page ' + i + ' image ' + count;
                  thumb.src = canvas.toDataURL('image/png');
                  thumbs.appendChild(thumb);
                }
              } finally { canvas.width = canvas.height = 0; }
            }
          }
        } finally { try{ page.cleanup(); }catch(_){} }
        prog.value++;
      }

      if(!count){
        setStatus('extract-images-status','No extractable raster images found (vector shapes/text aren’t images).', 'err');
      } else {
        const zblob = await zip.generateAsync({type:'blob'});
        setStatus('extract-images-status','Done — ' + count + ' unique image(s) extracted and zipped.', 'ok');
        download(zblob, base + '-images.zip', 'application/zip', 'extract-images-status');
      }
    } finally { try{ if(pdf) pdf.destroy(); }catch(_){} }
  }catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('extract-images-status','Error: ' + friendlyError(err), 'err');
  } finally {
    prog.style.display='none';
  }
});


})();
