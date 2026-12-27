/* Tool: Fill Form */
(function(){
if(window.__pdfcMissing) return;
// ===== Step 6: Fill Form =====
(function(){
  const $=id=>document.getElementById(id); let file=null,doc=null,vals={},items=[],loadSeq=0;
  const L=PDFLib;
  function kind(f){
    if(f instanceof L.PDFTextField) return 'text';
    if(f instanceof L.PDFCheckBox) return 'check';
    if(f instanceof L.PDFRadioGroup) return 'radio';
    if(f instanceof L.PDFDropdown) return 'drop';
    if(f instanceof L.PDFOptionList) return 'list';
    return null;
  }
  function build(){
    const box=$('ff-list'); box.textContent=''; items=[]; vals={};
    const fields=doc.getForm().getFields();
    fields.forEach(f=>{
      const k=kind(f); if(!k) return; const name=f.getName(); let init, el, wrap=document.createElement('div'); wrap.className='ff-item';
      const lab=document.createElement('label'); lab.textContent=name; wrap.appendChild(lab);
      try{
        if(k==='text'){ init=f.getText()||''; el=f.isMultiline()?document.createElement('textarea'):Object.assign(document.createElement('input'),{type:'text'}); el.value=init; el.oninput=()=>vals[name]=el.value; wrap.appendChild(el); }
        else if(k==='check'){ init=f.isChecked(); el=Object.assign(document.createElement('input'),{type:'checkbox',checked:init}); el.onchange=()=>vals[name]=el.checked; lab.prepend(el,' '); }
        else if(k==='radio'){ init=f.getSelected()||''; const g=document.createElement('div'); g.className='ff-radio';
          f.getOptions().forEach(op=>{ const l=document.createElement('label'); const r=Object.assign(document.createElement('input'),{type:'radio',name:'ffr_'+items.length,checked:op===init}); r.onchange=()=>vals[name]=op; l.append(r,' '+op); g.appendChild(l); });
          el=g; wrap.appendChild(g); }
        else if(k==='drop'||k==='list'){ const sel=f.getSelected(); init=k==='list'?sel:(sel[0]||''); el=document.createElement('select'); if(k==='list'){el.multiple=true;} else { el.appendChild(new Option('— none —','')); }
          f.getOptions().forEach(op=>{ const o=new Option(op,op); o.selected=k==='list'?sel.includes(op):op===init; el.appendChild(o); });
          el.onchange=()=>vals[name]=k==='list'?[...el.selectedOptions].map(o=>o.value):el.value; wrap.appendChild(el); }
      }catch(e){ return; }
      vals[name]=init; items.push({name,k,wrap,init}); box.appendChild(wrap);
    });
    return items.length;
  }
  $('ff-search').addEventListener('input',e=>{ const q=e.target.value.toLowerCase(); items.forEach(i=>i.wrap.style.display=i.name.toLowerCase().includes(q)?'':'none'); });
  $('ff-clear').addEventListener('click',()=>{ if(!doc) return; build(); setStatus('ff-status','Form reset to the original values.'); });

  setupDrop('ff-drop','ff-input',async files=>{
    const seq=++loadSeq, f=files[0];
    file=f; doc=null; vals={}; items=[];
    $('ff-go').disabled=true; $('ff-tools').style.display='none'; $('ff-list').textContent=''; $('ff-filename').textContent=f.name; setStatus('ff-status','Reading PDF…');
    try{
      const loaded=await loadEditable(await f.arrayBuffer());
      if(seq!==loadSeq) return;
      doc=loaded;
      const c=build();
      $('ff-filename').textContent=f.name+' — '+doc.getPageCount()+' page(s), '+c+' fillable field(s)';
      if(!c){ setStatus('ff-status','No fillable fields found. Use the Annotate tool to type text onto this PDF instead.','err'); return; }
      $('ff-tools').style.display='flex'; $('ff-go').disabled=false; setStatus('ff-status','');
    }catch(err){
      if(seq!==loadSeq) return;
      file=null; doc=null; $('ff-filename').textContent='';
      setStatus('ff-status','Could not read PDF: '+friendlyError(err),'err');
    }
  },false,isPdfFile,'ff-status');

  withBusy($('ff-go'),'Saving…',async ()=>{
    if(!file||!doc){ setStatus('ff-status','Please choose a PDF first.','err'); return; }
    const curFile=file;
    const prog=$('ff-progress'); prog.style.display='block'; prog.removeAttribute('value'); setStatus('ff-status','Filling…');
    const skipped=[]; let n=0, appWarn=false;
    try{
      const saveDoc=await loadEditable(await curFile.arrayBuffer());
      const form=saveDoc.getForm();
      items.forEach(i=>{
        const v=vals[i.name]; if(v===i.init) return;
        try{
          const f=form.getField(i.name);
          if(i.k==='text') f.setText(v||undefined);
          else if(i.k==='check') v?f.check():f.uncheck();
          else if(i.k==='radio'){ if(v) f.select(v); }
          else if(i.k==='drop'){ if(v) f.select(v); else f.clear(); }
          else if(i.k==='list'){ f.clear(); if(v&&v.length) f.select(v); }
          n++;
        }catch(e){ skipped.push(i.name); }
      });
      if($('ff-flat').checked) form.flatten();
      else if(typeof form.updateFieldAppearances==='function'){
        try{ form.updateFieldAppearances(); }catch(_){ appWarn=true; }
      }
      const out=await saveDoc.save();
      const notes=[];
      if(skipped.length) notes.push('skipped (unsupported characters?): '+skipped.slice(0,5).join(', '));
      if(appWarn) notes.push('some field appearances could not be updated automatically');
      setStatus('ff-status','Done — '+n+' field(s) changed'+(notes.length?'; '+notes.join('; '):'')+'.',skipped.length?'err':'ok');
      download(out,curFile.name.replace(/\.pdf$/i,'')+'-filled.pdf','application/pdf','ff-status');
    }catch(err){ if(err&&err.name==='CancelError') throw err; setStatus('ff-status','Error: '+friendlyError(err),'err'); }
    finally{ prog.style.display='none'; }
  });
})();



})();
