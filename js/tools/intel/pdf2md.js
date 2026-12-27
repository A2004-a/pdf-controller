/* Tool: PDF -> Markdown */
(function(){
if(window.__pdfcMissing) return;
/* ===== PDF to Markdown ===== */
(function(){
  const $=id=>document.getElementById(id); let file=null, md='';
  setupDrop('md-drop','md-input',files=>{ file=files[0]; md=''; $('md-filename').textContent=file.name+' — '+formatBytes(file.size); $('md-go').disabled=false; $('md-copy').disabled=true; $('md-preview').value=''; $('md-preview').hidden=true; setStatus('md-status',''); },false,isPdfFile,'md-status');
  $('md-copy').addEventListener('click',async ()=>{ try{ await navigator.clipboard.writeText(md); setStatus('md-status','Copied to clipboard.'); }catch(e){ $('md-preview').select(); setStatus('md-status','Select the text above and copy it.'); } });
  withBusy($('md-go'),'Converting…',async ()=>{
    if(!file){ setStatus('md-status','Please choose a PDF first.','err'); return; }
    const curFile=file;
    let pdf=null;
    try{
      try{ pdf=await pdfjsLib.getDocument({data:new Uint8Array(await curFile.arrayBuffer())}).promise; }
      catch(e){ setStatus('md-status', (e&&e.name==='PasswordException') ? 'This PDF needs a password. Use the Unlock tool first, then convert it.' : 'Could not open this PDF: '+friendlyError(e),'err'); return; }
      const pages=[]; let chars=0;
      try{
        for(let i=1;i<=pdf.numPages;i++){
          checkCompressCancel();
          setStatus('md-status','Reading page '+i+' of '+pdf.numPages+'…');
          const pg=await pdf.getPage(i);
          try{
            const vp=pg.getViewport({scale:1}), tc=await pg.getTextContent();
            const items=tc.items.filter(it=>typeof it.str==='string'&&it.transform).map(it=>({str:it.str,x:it.transform[4],y:it.transform[5],size:Math.hypot(it.transform[0],it.transform[1])||it.height||10,w:it.width}));
            items.forEach(it=>chars+=it.str.trim().length);
            pages.push({items,height:vp.height});
          } finally { try{ pg.cleanup(); }catch(_){} }
        }
      }catch(e){ if(e&&e.name==='CancelError') throw e; setStatus('md-status','Could not read the pages of this PDF: '+friendlyError(e),'err'); return; }
      if(chars<5){ setStatus('md-status','No selectable text found: this looks like a scanned PDF. Run the OCR tool first, then convert the result.','err'); return; }
      md=PdfToMd.convert(pages,{pageBreaks:$('md-breaks').checked});
      $('md-preview').value=md.length>60000?md.slice(0,60000)+'\n…(preview shortened; the download has everything)':md; $('md-preview').hidden=false; $('md-copy').disabled=false;
      setStatus('md-status','Done — '+pdf.numPages+' page(s) converted. Headings, lists and paragraphs are detected; tables and images are not carried over.','ok');
      download(md,curFile.name.replace(/\.pdf$/i,'')+'.md','text/markdown','md-status');
    } finally {
      try{ if(pdf) pdf.destroy(); }catch(_){}
    }
  });
})();


})();
