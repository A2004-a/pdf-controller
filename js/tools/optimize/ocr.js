/* Tool: OCR */
(function(){
if(window.__pdfcMissing) return;
// ===== Step 8: OCR =====
(function(){
  const $=id=>document.getElementById(id); let file=null,pdf=null,loadSeq=0;
  const SRC='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  /* Step 22: engine loads from a second CDN if the first is blocked; offline is detected up front */
  const SRC2='https://unpkg.com/tesseract.js@5.1.1/dist/tesseract.min.js';
  const loadScript=src=>new Promise((res,rej)=>{ const t=document.createElement('script'); t.src=src; t.onload=res; t.onerror=()=>{ t.remove(); rej(new Error('load failed')); }; document.head.appendChild(t); });
  async function loadEngine(){
    if(window.Tesseract) return;
    if(navigator.onLine===false) throw new Error('You appear to be offline. OCR needs an internet connection the first time, to download its engine and language data (about 10–20 MB, then cached).');
    try{ await loadScript(SRC); }catch(e){ try{ await loadScript(SRC2); }catch(e2){ throw new Error('Could not load the OCR engine from either source. Check your connection or firewall and try again.'); } }
  }
  async function makeWorker(lang, logger){
    try{ return await Tesseract.createWorker(lang,1,{logger}); }
    catch(e){ return await Tesseract.createWorker(lang,1,{logger, workerPath:'https://unpkg.com/tesseract.js@5.1.1/dist/worker.min.js', corePath:'https://unpkg.com/tesseract.js-core@5/'}); }
  }
  async function hasTextLayer(page){
    const tc=await page.getTextContent(); let n=0;
    for(const it of tc.items){ n+=(it.str||'').trim().length; if(n>=25) return true; }
    return false;
  }
  async function renderForOcr(pdf,i,q){
    let page=null, c=null;
    try{
      page=await pdf.getPage(i+1); const v1=page.getViewport({scale:1});
      const sc=Math.max(0.5,Math.min(q*96/72, 2400/Math.max(1,v1.width,v1.height), Math.sqrt(6e6/Math.max(1,v1.width*v1.height))));
      const v=page.getViewport({scale:sc}); c=document.createElement('canvas');
      c.width=Math.max(1,Math.ceil(v.width)); c.height=Math.max(1,Math.ceil(v.height));
      const ctx=c.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,c.width,c.height);
      await page.render({canvasContext:ctx,viewport:v}).promise; return c;
    }catch(e){ if(c) c.width=c.height=0; throw e; }
    finally{ if(page) try{page.cleanup();}catch(_){} }
  }
  function wordsOf(d){
    if(d.words&&d.words.length) return d.words;
    const out=[]; (d.blocks||[]).forEach(b=>(b.paragraphs||[]).forEach(p=>(p.lines||[]).forEach(l=>(l.words||[]).forEach(w=>out.push(w))))); return out;
  }
  $('ocr-lang').addEventListener('change',()=>{
    const nl=$('ocr-lang').selectedOptions[0].dataset.nl;
    if(nl && $('ocr-out').value==='pdf'){ $('ocr-out').value='txt'; setStatus('ocr-status','Switched output to text (.txt) because searchable PDF supports Latin-script languages only.'); }
    else if(nl) $('ocr-out').value='txt';
  });
  $('ocr-out').addEventListener('change',()=>{
    if($('ocr-out').value==='pdf'&&$('ocr-lang').selectedOptions[0].dataset.nl) { $('ocr-out').value='txt'; setStatus('ocr-status','Searchable PDF supports Latin-script languages only; text output selected.','err'); }
  });
  setupDrop('ocr-drop','ocr-input',async files=>{
    const seq=++loadSeq, f=files[0];
    if(pdf){ try{pdf.destroy();}catch(_){} pdf=null; }
    file=f; $('ocr-go').disabled=true; $('ocr-filename').textContent=f.name; setStatus('ocr-status','Reading PDF…');
    try{
      const doc=await pdfjsLib.getDocument({data:new Uint8Array(await f.arrayBuffer())}).promise;
      if(seq!==loadSeq){ try{doc.destroy();}catch(_){} return; }
      pdf=doc; $('ocr-filename').textContent=f.name+' — '+pdf.numPages+' page(s)'; $('ocr-go').disabled=false; setStatus('ocr-status','');
    }catch(err){ if(seq!==loadSeq) return; file=null; if(pdf){ try{pdf.destroy();}catch(_){} pdf=null; } $('ocr-filename').textContent=''; setStatus('ocr-status','Could not read PDF: '+friendlyError(err),'err'); }
  },false,isPdfFile,'ocr-status');

  withBusy($('ocr-go'),'Recognizing…',async ()=>{
    if(!pdf||!file){ setStatus('ocr-status','Please choose a PDF first.','err'); return; }
    const curFile=file, curPdf=pdf;
    const lang=$('ocr-lang').value, outFmt=$('ocr-out').value, q=parseFloat($('ocr-quality').value)||2.2, r=$('ocr-range').value.trim(), prog=$('ocr-progress'), skipText=$('ocr-skip').checked;
    const idx=r?[...new Set(parseRanges(r,curPdf.numPages))].sort((a,b)=>a-b):Array.from({length:curPdf.numPages},(_,i)=>i);
    if(!idx.length){ setStatus('ocr-status','No valid pages in that range.','err'); return; }
    prog.style.display='block'; prog.max=idx.length; prog.value=0; const workers=[];
    try{
      const wantPdf=outFmt==='pdf';
      /* 1. which pages really need OCR? (pages with a text layer are skipped: faster, and no duplicate text) */
      setStatus('ocr-status','Checking which pages already have text…');
      const todo=[], texts={}; let skipped=0, wordCount=0;
      for(const i of idx){
        checkCompressCancel();
        const page=await curPdf.getPage(i+1);
        try{
          if(skipText && await hasTextLayer(page)){
            skipped++;
            if(!wantPdf){
              const pg=await p2wExtractPage(page);
              const existing=pg.cols.map(c=>c.lines.map(l=>l.text.replace(/\t/g,' ')).join('\n')).join('\n');
              texts[i]='--- Page '+(i+1)+' (existing text) ---\n'+existing;
              wordCount+=existing.split(/\s+/).filter(Boolean).length;
            }
          } else todo.push(i);
        }finally{ try{page.cleanup();}catch(_){} }
      }
      if(!todo.length && wantPdf){
        setStatus('ocr-status','Every selected page already has selectable text, so there is nothing to recognize. Untick “Skip pages that already have text” to force OCR.','err'); return;
      }
      prog.value=skipped;
      let doc=null,font=null,pages=null; const conf={};
      if(todo.length){
        /* 2. check editability BEFORE downloading 10-20 MB of OCR engine / language data */
        if(wantPdf){ doc=await loadEditable(await curFile.arrayBuffer()); font=await doc.embedFont(PDFLib.StandardFonts.Helvetica); pages=doc.getPages(); }
        checkCompressCancel();
        /* 3. engine + workers (2–3 in parallel on capable desktops, 1–2 on phones) */
        setStatus('ocr-status','Loading OCR engine…'); await loadEngine();
        checkCompressCancel();
        const mobile=/Mobi|Android/i.test(navigator.userAgent), cores=navigator.hardwareConcurrency||2, mem=navigator.deviceMemory||4;
        const N=Math.max(1,Math.min(todo.length, mobile?2:3, Math.floor(cores/2), mem>=4?3:1));
        const logger=m=>{ if(m&&/load|initiali/i.test(m.status||'')) setStatus('ocr-status','Preparing OCR engine — '+m.status+(m.progress?' '+Math.round(m.progress*100)+'%':'')+' (first run downloads language data)'); };
        for(let w=0;w<N;w++){ checkCompressCancel(); workers.push(await makeWorker(lang,logger)); }
        /* 4. recognise in batches: render N pages, recognise them at the same time, then write results in order */
        let done=0;
        for(let k=0;k<todo.length;k+=N){
          checkCompressCancel();
          const batch=todo.slice(k,k+N);
          setStatus('ocr-status','Recognizing page'+(batch.length>1?'s ':' ')+batch.map(i=>i+1).join(', ')+' — '+done+' of '+todo.length+' done'+(N>1?' ('+N+' engines)':''));
          const cvs=[];
          try{
            for(const i of batch){ checkCompressCancel(); cvs.push(await renderForOcr(curPdf,i,q)); }
            checkCompressCancel();
            const res=await Promise.all(cvs.map((c,w)=>workers[w].recognize(c)));
            res.forEach(({data},w)=>{
              const i=batch[w], c=cvs[w];
              texts[i]='--- Page '+(i+1)+' ---\n'+(data.text||'').trim();
              conf[i]=data.confidence||0;
              if(wantPdf){
                const pg=pages[i], cb=pg.getCropBox(), rot=((pg.getRotation().angle%360)+360)%360, pw=cb.width, ph=cb.height, sw=(rot===90||rot===270), vw=sw?ph:pw, vh=sw?pw:ph;
                wordsOf(data).forEach(wd=>{
                  const t=(wd.text||'').replace(/[^\x20-\x7E\u00A0-\u00FF]/g,'').trim(); if(!t||!wd.bbox) return;
                  const bw=(wd.bbox.x1-wd.bbox.x0)/c.width*vw, bh=(wd.bbox.y1-wd.bbox.y0)/c.height*vh; if(bw<=0||bh<=0) return;
                  let size=bw/Math.max(.1,font.widthOfTextAtSize(t,1)); size=Math.max(2,Math.min(size,bh*1.4));
                  const vx=wd.bbox.x0/c.width*vw, vy=(1-wd.bbox.y1/c.height)*vh+bh*0.2; let x=vx,y=vy;
                  if(rot===90){x=pw-vy;y=vx;} else if(rot===180){x=pw-vx;y=ph-vy;} else if(rot===270){x=vy;y=ph-vx;}
                  try{ pg.drawText(t,{x:cb.x+x,y:cb.y+y,size,font,opacity:0,rotate:PDFLib.degrees(rot)}); wordCount++; }catch(e){}
                });
              } else wordCount+=(data.text||'').split(/\s+/).filter(Boolean).length;
            });
          } finally { cvs.forEach(c=>{ if(c) c.width=c.height=0; }); }
          done+=batch.length; prog.value=skipped+done;
        }
      }
      const base=curFile.name.replace(/\.pdf$/i,'');
      if(wantPdf) download(await doc.save(),base+'-searchable.pdf','application/pdf','ocr-status');
      else download(new Blob(['\ufeff'+idx.map(i=>texts[i]).join('\n\n')],{type:'text/plain;charset=utf-8'}),base+'-ocr.txt','text/plain','ocr-status');
      /* 4. honest summary: weak pages are listed so you know where to re-run at higher quality */
      const cv=Object.keys(conf).map(i=>({i:+i,c:conf[i]})), weak=cv.filter(x=>x.c<60).map(x=>x.i+1).sort((a,b)=>a-b);
      const avg=cv.length?Math.round(cv.reduce((n,x)=>n+x.c,0)/cv.length):0;
      let msg='Done — '+todo.length+' page(s) recognized'+(skipped?', '+skipped+' skipped (already had text)':'')+', about '+wordCount+' word(s)'+(cv.length?'; average confidence '+avg+'%':'')+'.';
      if(weak.length) msg+=' Low confidence on page'+(weak.length>1?'s ':' ')+weak.slice(0,12).join(', ')+(weak.length>12?'…':'')+' — try Best quality or the correct language for those.';
      setStatus('ocr-status',msg,(todo.length&&!wordCount)?'err':(weak.length?'':'ok'));
    }catch(err){
      if(err&&err.name==='CancelError') throw err;
      setStatus('ocr-status','Error: '+friendlyError(err),'err');
    }
    finally{ prog.style.display='none'; for(const w of workers) try{ await w.terminate(); }catch(e){} }
  });
})();



})();
