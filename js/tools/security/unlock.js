/* Tool: Unlock PDF */
(function(){
if(window.__pdfcMissing) return;
/* ===== Unlock PDF: screen ===== */
(function(){
  const $=id=>document.getElementById(id); let file=null, bytes=null, info=null, loadSeq=0;
  $('ul-show').addEventListener('change',e=>{ $('ul-pw').type=e.target.checked?'text':'password'; });
  $('ul-pw').addEventListener('keydown',e=>{ if(e.key==='Enter' && !$('ul-go').disabled){ e.preventDefault(); $('ul-go').click(); } });
  setupDrop('ul-drop','ul-input',async files=>{
    const seq=++loadSeq, f=files[0];
    file=f; bytes=null; info=null; $('ul-go').disabled=true; $('ul-pw-row').hidden=true; $('ul-pw').value='';
    $('ul-filename').textContent=f.name+' — '+formatBytes(f.size);
    setStatus('ul-status','Checking the PDF…');
    try{
      const data=new Uint8Array(await f.arrayBuffer()); if(seq!==loadSeq) return;
      const inf=await PdfUnlock.inspect(PDFLib,PdfCrypt,data); if(seq!==loadSeq) return;
      bytes=data; info=inf;
      { const nt=$('ul-drop').nextElementSibling; if(nt && nt.classList.contains('drop-note') && /password-protected/.test(nt.textContent)){ nt.className='drop-note'; nt.textContent=''; } }
      if(!info.encrypted){ setStatus('ul-status','This PDF is not protected, so there is nothing to unlock.'); return; }
      if(info.unsupported){ setStatus('ul-status',info.unsupported,'err'); return; }
      if(info.needsPassword){ $('ul-pw-row').hidden=false; setStatus('ul-status','This PDF needs a password to open. Type it above, then tap Unlock.'); setTimeout(()=>{ try{ $('ul-pw').focus(); }catch(e){} },50); }
      else setStatus('ul-status','This PDF opens without a password but is protected (it may block printing, copying or editing). Tap Unlock to remove that.');
      $('ul-go').disabled=false;
    }catch(err){ if(seq!==loadSeq) return; file=null; bytes=null; info=null; $('ul-filename').textContent=''; setStatus('ul-status','Could not read this PDF: '+(/failed to parse|pdf header|xref|invalid pdf/i.test(String(err&&err.message))?friendlyError(err):err&&err.message?err.message:'unknown problem'),'err'); }
  },false,isPdfFile,'ul-status');
  withBusy($('ul-go'),'Unlocking…',async ()=>{
    if(!bytes||!file){ setStatus('ul-status','Please choose a PDF first.','err'); return; }
    const pw=$('ul-pw').value, curFile=file;
    if(info && info.needsPassword && !pw){ setStatus('ul-status','Type the password first.','err'); return; }
    setStatus('ul-status','Unlocking…');
    try{
      const r=await PdfUnlock.unlock(PDFLib,PdfCrypt,bytes,pw);
      if(r.notEncrypted){ setStatus('ul-status','This PDF is not protected, so there is nothing to unlock.'); return; }
      const base=curFile.name.replace(/\.pdf$/i,'');
      let chk='';
      try{ const t=await PDFLib.PDFDocument.load(r.bytes); chk = t.getPageCount()===r.pages ? ' Checked: the new file opens with no password.' : ' Note: page count differs when re-opened, please check the file.'; }
      catch(e2){ throw new Error('The unlocked copy did not pass the re-open check, so nothing was downloaded.'); }
      checkCompressCancel();
      setStatus('ul-status','Done — '+r.pages+' page(s) unlocked'+(r.who==='owner'?' using the owner password':'')+'. The saved copy has no password and no limits.'+chk,'ok');
      download(r.bytes, base+'-unlocked.pdf','application/pdf','ul-status');
      $('ul-pw').value=''; $('ul-show').checked=false; $('ul-pw').type='password';
    }catch(err){
      if(err&&err.name==='CancelError') throw err;
      setStatus('ul-status', (err&&err.name==='WrongPassword') ? err.message+' Check it and try again.' : 'Error: '+(err&&err.message?err.message:'could not unlock this PDF'),'err');
      if(err&&err.name==='WrongPassword'){ try{ $('ul-pw').focus(); $('ul-pw').select(); }catch(e3){} }
    }
  });
})();


})();
