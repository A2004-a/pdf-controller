/* Tool: HTML -> PDF */
(function(){
if(window.__pdfcMissing) return;
/* ===== HTML to PDF ===== */
(function(){
  const $=id=>document.getElementById(id); let loadedName='';
  const isHtml=f=>/\.(html?|xhtml|txt)$/i.test(f.name)||/html/.test(f.type);
  setupDrop('h2p-drop','h2p-input',async files=>{
    const f=files[0]; try{ $('h2p-text').value=await f.text(); loadedName=f.name; $('h2p-filename').textContent=f.name+' loaded — '+formatBytes(f.size); setStatus('h2p-status',''); $('h2p-go').disabled=!$('h2p-text').value.trim(); }
    catch(e){ setStatus('h2p-status','Could not read that file.','err'); }
  },false,isHtml,'h2p-status');
  $('h2p-text').addEventListener('input',()=>{ if(!$('h2p-text').value.trim()) loadedName=''; $('h2p-go').disabled=!$('h2p-text').value.trim(); });
  withBusy($('h2p-go'),'Converting…',async ()=>{
    const html=$('h2p-text').value; if(!html.trim()){ setStatus('h2p-status','Paste some HTML or choose an .html file first.','err'); return; }
    const base=(loadedName||'document').replace(/\.(html?|xhtml|txt)$/i,'');
    setStatus('h2p-status','Converting…');
    try{
      const r=await HtmlPdf.build(PDFLib,/<\s*(html|body)\b/i.test(html)?html:'<html><body>'+html+'</body></html>',{pageSize:$('h2p-size').value,margin:+$('h2p-margin').value,fontSize:+$('h2p-font').value});
      const notes=[]; if(r.stats.unsupported) notes.push('some text uses letters the built-in PDF fonts do not have, so it was drawn with your device fonts and cannot be searched'); if(r.stats.imagesSkipped) notes.push(r.stats.imagesSkipped+' image(s) could not be loaded');
      setStatus('h2p-status','Done — '+r.pages+' page(s)'+(notes.length?'. Note: '+notes.join('; ')+'.':'.'),'ok');
      download(r.bytes,base+'.pdf','application/pdf','h2p-status');
    }catch(err){ if(err && err.name === 'CancelError') throw err; setStatus('h2p-status','Error: '+friendlyError(err),'err'); }
  });
})();


})();
