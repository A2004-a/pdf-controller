/* Tool: Clean, Flatten & Grayscale */
(function(){
if(window.__pdfcMissing) return;
// ===== Step 5: Clean, Flatten, Grayscale =====
(function(){
  const $=id=>document.getElementById(id); let file=null;
  $('cl-gray').addEventListener('change',e=>{ $('cl-dpi-row').style.display=e.target.checked?'':'none'; });
  setupDrop('cl-drop','cl-input',async files=>{
    file=files[0]; $('cl-go').disabled=true; setStatus('cl-status','Reading PDF…');
    try{
      const doc=await loadEditable(await file.arrayBuffer());
      let f=0,a=0; try{ f=doc.getForm().getFields().length; }catch(e){}
      doc.getPages().forEach(p=>{ const an=p.node.Annots(); if(an) a+=an.size(); });
      $('cl-filename').textContent=file.name+' — '+doc.getPageCount()+' page(s), '+formatBytes(file.size)+', '+f+' form field(s), '+a+' annotation(s)';
      $('cl-go').disabled=false; setStatus('cl-status','');
    }catch(err){ setStatus('cl-status','Could not read PDF: '+friendlyError(err),'err'); }
  },false,isPdfFile,'cl-status');

  withBusy($('cl-go'),'Cleaning…',async ()=>{
    if(!file){ setStatus('cl-status','Please choose a PDF first.','err'); return; }
    const o={flat:$('cl-flat').checked,meta:$('cl-meta').checked,annots:$('cl-annots').checked,js:$('cl-js').checked,gray:$('cl-gray').checked};
    if(!Object.values(o).some(Boolean)){ setStatus('cl-status','Tick at least one option.','err'); return; }
    const prog=$('cl-progress'); prog.style.display='block'; setStatus('cl-status','Working…');
    const N=PDFLib.PDFName, opts={ignoreEncryption:true,updateMetadata:false,throwOnInvalidObject:false};
    try{
      const bytes=await file.arrayBuffer(); let doc;
      if(o.flat){ // flatten first so grayscale sees the final look
        const d0=await loadEditable(bytes);
        try{ d0.getForm().flatten(); }catch(e){}
        doc=d0;
      }else doc=await loadEditable(bytes);

      if(o.gray){
        const src=o.flat?await doc.save():bytes.slice(0);
        let pdf=null;
        try{
          pdf=await pdfjsLib.getDocument({data:new Uint8Array(src)}).promise;
          const out=await PDFDocument.create({updateMetadata:false}), reqScale=(parseInt($('cl-dpi').value,10)||150)/72;
          prog.max=pdf.numPages; prog.value=0;
          for(let i=1;i<=pdf.numPages;i++){
            checkCompressCancel();
            const page=await pdf.getPage(i), c=document.createElement('canvas');
            try{
              const v1=page.getViewport({scale:1});
              const scale=Math.max(0.5,Math.min(reqScale,4096/Math.max(v1.width,v1.height),Math.sqrt(12e6/(v1.width*v1.height))));
              const v=page.getViewport({scale});
              c.width=Math.ceil(v.width); c.height=Math.ceil(v.height);
              const ctx=c.getContext('2d',{willReadFrequently:true}); ctx.fillStyle='#fff'; ctx.fillRect(0,0,c.width,c.height);
              await page.render({canvasContext:ctx,viewport:v}).promise;
              const im=ctx.getImageData(0,0,c.width,c.height), d=im.data;
              for(let j=0;j<d.length;j+=4){ const g=(d[j]*0.299+d[j+1]*0.587+d[j+2]*0.114)|0; d[j]=d[j+1]=d[j+2]=g; }
              ctx.putImageData(im,0,0);
              const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',0.82));
              const jpgBytes=blob?await blob.arrayBuffer():await (await fetch(c.toDataURL('image/jpeg',0.82))).arrayBuffer();
              const img=await out.embedJpg(jpgBytes);
              const np=out.addPage([v1.width,v1.height]); np.drawImage(img,{x:0,y:0,width:v1.width,height:v1.height});
            } finally { c.width=c.height=0; try{ page.cleanup(); }catch(_){} }
            prog.value=i;
          }
          doc=out;
        } finally { if(pdf) try{ pdf.destroy(); }catch(_){} }
      }
      if(o.annots) doc.getPages().forEach(p=>p.node.delete(N.of('Annots')));
      if(o.js){
        ['Names','OpenAction','AA','AF'].forEach(k=>doc.catalog.delete(N.of(k)));
        doc.getPages().forEach(p=>{
          p.node.delete(N.of('AA'));
          try{
            const an=p.node.Annots();
            if(an) for(let k=0;k<an.size();k++){ const ad=an.lookup(k); if(ad instanceof PDFLib.PDFDict){ ad.delete(N.of('A')); ad.delete(N.of('AA')); } }
          }catch(_){}
        });
      }
      if(o.meta){
        try{ doc.catalog.delete(N.of('Metadata')); }catch(e){}
        doc.getPages().forEach(p=>{ try{ p.node.delete(N.of('Metadata')); p.node.delete(N.of('PieceInfo')); }catch(_){} });
        try{
          const ref=doc.context.trailerInfo.Info, info=ref&&doc.context.lookup(ref);
          if(info&&info.keys) info.keys().slice().forEach(k=>info.delete(k));
          delete doc.context.trailerInfo.Info;
        }catch(e){}
      }
      const outBytes=await doc.save({updateFieldAppearances:false});
      const parts=[o.flat&&'flattened',o.gray&&'grayscale',o.meta&&'metadata removed',o.annots&&'annotations removed',o.js&&'scripts removed'].filter(Boolean).join(', ');
      setStatus('cl-status','Done ('+parts+') — '+formatBytes(file.size)+' → '+formatBytes(outBytes.length||outBytes.byteLength)+'.','ok');
      download(outBytes,file.name.replace(/\.pdf$/i,'')+'-clean.pdf','application/pdf','cl-status');
    }catch(err){ if(err && err.name === 'CancelError') throw err; setStatus('cl-status','Error: '+friendlyError(err),'err'); }
    finally{ prog.style.display='none'; }
  });
})();



})();
