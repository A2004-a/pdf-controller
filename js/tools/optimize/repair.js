/* Tool: Repair PDF */
(function(){
if(window.__pdfcMissing) return;
/* ===== Repair PDF ===== */
(function(){
  const $=id=>document.getElementById(id); let file=null;
  setupDrop('rp-drop','rp-input',files=>{ file=files[0]; $('rp-filename').textContent=file.name+' — '+formatBytes(file.size); $('rp-go').disabled=false; setStatus('rp-status',''); },false,isPdfFile,'rp-status');
  async function rasterPage(pdf,num,doc){
    const pg=await pdf.getPage(num), c=document.createElement('canvas');
    try{
      const v1=pg.getViewport({scale:1}), sc=Math.min(2.2,2600/Math.max(v1.width,v1.height)), v=pg.getViewport({scale:sc});
      c.width=Math.ceil(v.width); c.height=Math.ceil(v.height);
      const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height);
      await pg.render({canvasContext:g,viewport:v}).promise;
      const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',0.86));
      const jpgBytes=blob?await blob.arrayBuffer():await (await fetch(c.toDataURL('image/jpeg',0.86))).arrayBuffer();
      const emb=await doc.embedJpg(jpgBytes);
      const np=doc.addPage([v1.width,v1.height]); np.drawImage(emb,{x:0,y:0,width:v1.width,height:v1.height});
    } finally { c.width=c.height=0; try{ pg.cleanup(); }catch(_){} }
  }
  withBusy($('rp-go'),'Repairing…',async ()=>{
    if(!file){ setStatus('rp-status','Please choose a PDF first.','err'); return; }
    const curFile=file;
    let pdfjs=null;
    try{
      const bytes=new Uint8Array(await curFile.arrayBuffer()), force=$('rp-force').checked;
      const PD=PDFLib.PDFDocument; let src=null, loadErr=null;
      try{ src=await PD.load(bytes,{ignoreEncryption:true,throwOnInvalidObject:false,updateMetadata:false}); }catch(e){ loadErr=e; }
      if((src && src.isEncrypted) || (loadErr && /encrypt|password/i.test(String(loadErr.message||loadErr.name)))){ setStatus('rp-status','This PDF is protected. Use the Unlock tool first, then repair it.','err'); return; }
      const needPdfjs=async()=>{ if(pdfjs===null){ try{ pdfjs=await pdfjsLib.getDocument({data:new Uint8Array(bytes.slice(0))}).promise; }catch(e){ pdfjs=false; } } return pdfjs; };
      if(src && src.getPageCount()===0) src=null;          /* pages list missing: let the PDF reader try its own recovery */
      const out=await PD.create(); let kept=0, rebuilt=0, lost=0, total=0; const place=new Map();
      if(src && !force){
        total=src.getPageCount();
        for(let i=0;i<total;i++){
          checkCompressCancel();
          setStatus('rp-status','Checking page '+(i+1)+' of '+total+'…');
          try{ const [cp]=await out.copyPages(src,[i]); out.addPage(cp); place.set(i,out.getPageCount()-1); kept++; }
          catch(e){
            const pj=await needPdfjs();
            if(pj && i<pj.numPages){ try{ await rasterPage(pj,i+1,out); place.set(i,out.getPageCount()-1); rebuilt++; continue; }catch(e2){} }
            lost++;
          }
        }
      } else {
        const pj=await needPdfjs();
        if(!pj){ setStatus('rp-status','This file is too damaged to repair: no readable pages could be found in it. If you can, get a fresh copy of the file.','err'); return; }
        total=pj.numPages;
        for(let i=1;i<=total;i++){
          checkCompressCancel();
          setStatus('rp-status','Rebuilding page '+i+' of '+total+' as an image…');
          try{ await rasterPage(pj,i,out); place.set(i-1,out.getPageCount()-1); rebuilt++; }catch(e){ lost++; }
        }
      }
      if(!out.getPageCount()){ setStatus('rp-status','No readable pages were found, so there is nothing to save.','err'); return; }
      try{ carryOverForms(out,0,new Set(),[]); }catch(_){}
      if(src) keepOutline(src,out,place);
      try{ if(src){ const t=src.getTitle(); if(t) out.setTitle(t); const a=src.getAuthor(); if(a) out.setAuthor(a); } }catch(e){}
      const res=await out.save({updateFieldAppearances:false});
      const bits=[]; if(kept) bits.push(kept+' page(s) recovered intact'); if(rebuilt) bits.push(rebuilt+' rebuilt as image(s) (text there is not selectable)'); if(lost) bits.push(lost+' page(s) could not be recovered');
      setStatus('rp-status','Done — '+bits.join(', ')+'.', lost?'err':'ok');
      download(res,curFile.name.replace(/\.pdf$/i,'')+'-repaired.pdf','application/pdf','rp-status');
    } catch(err){
      if(err && err.name==='CancelError') throw err;
      setStatus('rp-status','Error: '+friendlyError(err),'err');
    } finally {
      if(pdfjs && pdfjs!==false){ try{ pdfjs.destroy(); }catch(_){} }
    }
  });
})();


})();
