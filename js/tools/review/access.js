/* Tool: Prepare for Accessibility */
(function(){
if(window.__pdfcMissing) return;
/* ===== Step 18: Prepare for Accessibility (Acrobat "Prepare for accessibility"): check + safe fixes ===== */
(function(){
  const $=id=>document.getElementById(id);
  if(!$('access')||!window.PDFLib) return;
  const L=PDFLib, N=s=>L.PDFName.of(s);
  let file=null, bytes=null, meta=null, last=null;
  const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  const rangeText=a=>{ const o=[]; let i=0; while(i<a.length){ let j=i; while(j+1<a.length&&a[j+1]===a[j]+1) j++; o.push(j>i?a[i]+'-'+a[j]:''+a[i]); i=j+1; } const t=o.join(', '); return t.length>60?t.slice(0,57)+'…':t; };
  const dictOf=(doc,v)=>{ try{ return v&&doc.context.lookup(v,L.PDFDict); }catch(e){ return null; } };
  /* Reads page text with pdf.js: which pages have text, and a heading guess per page */
  async function scanText(data){
    const pdf=await pdfjsLib.getDocument({data:new Uint8Array(data.slice(0))}).promise, n=pdf.numPages, has=[], heads=[];
    for(let i=1;i<=Math.min(n,400);i++){
      const pg=await pdf.getPage(i), vp=pg.getViewport({scale:1}), tc=await pg.getTextContent();
      const it=tc.items.filter(t=>t.str&&t.str.trim()); has.push(it.length>0&&it.map(t=>t.str).join('').replace(/\s/g,'').length>=3);
      let head='';
      if(it.length){
        const top=it.filter(t=>t.transform[5]>vp.height*0.5), pool=top.length?top:it, mh=Math.max(...pool.map(t=>Math.abs(t.transform[3])||t.height||0));
        const big=pool.filter(t=>(Math.abs(t.transform[3])||t.height||0)>=mh*0.95), y0=Math.round(big[0].transform[5]);
        head=big.filter(t=>Math.abs(Math.round(t.transform[5])-y0)<=2).map(t=>t.str.trim()).join(' ').replace(/\s+/g,' ').trim();
      }
      heads.push(head.slice(0,70));
    }
    return {n,has,heads};
  }
  const looksLikeFile=t=>/\.(pdf|docx?|pptx?|xlsx?|txt)$/i.test(t)||/^(untitled|microsoft word|document\d*|scan|img[_\- ]?\d+)/i.test(t.trim());
  async function runChecks(data,tx){
    const doc=await L.PDFDocument.load(data,{updateMetadata:false}), cat=doc.catalog, pages=doc.getPages(), n=pages.length, R=[];
    const add=(id,label,status,msg,fix)=>R.push({id,label,status,msg,fix:!!fix});
    const title=(doc.getTitle()||'').trim();
    add('title','Document title',!title?'fail':looksLikeFile(title)?'warn':'pass',!title?'No title is set, so screen readers read the file name.':looksLikeFile(title)?'The title looks like a file name: "'+title+'".':'"'+title+'"','title');
    const vp=dictOf(doc,cat.get(N('ViewerPreferences'))), dd=vp&&vp.get(N('DisplayDocTitle')), dispOk=!!(dd&&dd.asBoolean&&dd.asBoolean());
    add('disp','Title shown in the title bar',dispOk?'pass':'fail',dispOk?'The title is shown instead of the file name.':'The file name is shown instead of the title.','disp');
    const lg=cat.get(N('Lang')); let lang=''; try{ lang=lg&&lg.decodeText?lg.decodeText():''; }catch(e){}
    add('lang','Language',lang.trim()?'pass':'fail',lang.trim()?'Language: '+lang:'No language is set, so a screen reader may use the wrong voice.','lang');
    const mi=dictOf(doc,cat.get(N('MarkInfo'))), mk=mi&&mi.get(N('Marked')), tagged=!!(mk&&mk.asBoolean&&mk.asBoolean()&&cat.has(N('StructTreeRoot')));
    add('tags','Tagged PDF (reading structure)',tagged?'pass':'fail',tagged?'This PDF has a tag structure.':'Not tagged. Headings, lists, tables and reading order need a tagging tool (for example Acrobat or the original app\u2019s "Tagged PDF" export). This tool does not fake tags, because empty tags make screen readers read nothing.',false);
    if(tx){ const bad=[]; tx.has.forEach((h,i)=>{ if(!h) bad.push(i+1); });
      add('text','Real text on every page',!bad.length?'pass':'fail',!bad.length?'Every page has selectable text.':(bad.length===tx.has.length?'No page has real text; this looks like a scan.':'Pages without real text: '+rangeText(bad)+'.')+' Use the OCR tool first.',false); }
    const tabsOk=pages.every(p=>{ const t=p.node.get(N('Tabs')); return t&&t.toString()==='/S'; });
    add('tabs','Tab order',tabsOk?'pass':'fail',tabsOk?'Tab order follows the page structure on every page.':'Tab order is not set on every page.','tabs');
    const hasBm=cat.has(N('Outlines'));
    add('bm','Bookmarks',n<5||hasBm?'pass':'fail',n<5?'Short document ('+n+' pages), bookmarks are not needed.':hasBm?'Bookmarks are present.':'This '+n+'-page document has no bookmarks.',n>=5&&!hasBm);
    let fields=[]; try{ fields=doc.getForm().getFields(); }catch(e){}
    if(!fields.length) add('forms','Form field descriptions','pass','No form fields.',false);
    else{ const miss=fields.filter(f=>!f.acroField.dict.has(N('TU'))).length;
      add('forms','Form field descriptions',miss?'fail':'pass',miss?miss+' of '+fields.length+' form fields have no description for screen readers.':'All '+fields.length+' form fields are described.',!!miss); }
    return {R,n,title,lang};
  }
  function showResults(r,tag){
    const pass=r.R.filter(x=>x.status==='pass').length, total=r.R.length, S=$('ax-summary');
    S.hidden=false; S.className='ax-summary'+(pass===total?' good':''); S.textContent=(tag||'')+pass+' of '+total+' checks pass.';
    $('ax-list').innerHTML=r.R.map(x=>'<div class="ax-item '+x.status+'" role="listitem"><span class="ax-ic" aria-hidden="true">'+(x.status==='pass'?'\u2713':x.status==='fail'?'\u2715':'!')+'</span><div><b>'+esc(x.label)+'<span class="ax-tag">'+(x.status==='pass'?'Pass':x.status==='fail'?'Fail':'Warning')+(x.status!=='pass'?(x.fix?' \u00b7 can fix here':' \u00b7 needs another tool'):'')+'</span></b><small>'+esc(x.msg)+'</small></div></div>').join('');
    const fx=id=>{ const q=r.R.find(z=>z.id===id); return q&&q.status!=='pass'&&q.fix; };
    [['ax-f-title','title'],['ax-f-lang','lang'],['ax-f-disp','disp'],['ax-f-tabs','tabs'],['ax-f-bm','bm'],['ax-f-forms','forms']].forEach(([c,id])=>{ const e=$(c); e.checked=!!fx(id); e.closest('.row').hidden=!fx(id); });
    $('ax-fix').hidden=!r.R.some(x=>x.status!=='pass'&&x.fix);
    $('ax-report').disabled=false;
  }
  function suggestLang(txt){ return /[\u0600-\u06FF]/.test(txt)?'ar':/[\u0900-\u097F]/.test(txt)?'hi':/[\u0980-\u09FF]/.test(txt)?'bn':/[\u3040-\u30FF]/.test(txt)?'ja':/[\uAC00-\uD7AF]/.test(txt)?'ko':/[\u4E00-\u9FFF]/.test(txt)?'zh-CN':/[\u0400-\u04FF]/.test(txt)?'ru':'en-US'; }
  setupDrop('access-drop','access-input',async files=>{
    if(!files.length) return;
    file=files[0]; bytes=null; $('access-go').disabled=true; $('ax-report').disabled=true; $('ax-summary').hidden=true; $('ax-list').innerHTML=''; $('ax-fix').hidden=true;
    $('access-filename').textContent=file.name; setStatus('access-status','Checking…');
    try{
      bytes=await file.arrayBuffer(); let tx=null; try{ tx=await scanText(bytes); }catch(e){ tx=null; }
      meta=tx; last=await runChecks(bytes,tx);
      const sug=(tx&&tx.heads[0]&&tx.heads[0].length>=3)?tx.heads[0]:file.name.replace(/\.pdf$/i,'').replace(/[_\-]+/g,' ').trim();
      $('ax-title').value=last.title&&!looksLikeFile(last.title)?last.title:sug;
      const sample=(tx?tx.heads.join(' '):'')+' '+sug; $('ax-lang').value=suggestLang(sample);
      $('access-filename').textContent=file.name+' \u2014 '+last.n+' page(s)'; setStatus('access-status','');
      showResults(last); $('access-go').disabled=!last.R.some(x=>x.status!=='pass'&&x.fix);
    }catch(err){
      file=null; bytes=null; const pw=err&&(/encrypt|password/i.test(err.message||'')||err.name==='PasswordException');
      setStatus('access-status',pw?'This PDF is password-protected. Remove the password with the Unlock tool first.':'Could not read this PDF: '+friendlyError(err),'err');
    }
  },false,isPdfFile,'access-status');
  function addOutlines(doc,titles){
    const ctx=doc.context, pages=doc.getPages(), root=ctx.nextRef(), refs=titles.map(()=>ctx.nextRef());
    titles.forEach((t,i)=>{
      const d=ctx.obj({Title:L.PDFHexString.fromText(t),Parent:root,Dest:[pages[i].ref,N('Fit')]});
      if(i>0) d.set(N('Prev'),refs[i-1]); if(i<refs.length-1) d.set(N('Next'),refs[i+1]); ctx.assign(refs[i],d);
    });
    ctx.assign(root,ctx.obj({Type:'Outlines',First:refs[0],Last:refs[refs.length-1],Count:refs.length}));
    doc.catalog.set(N('Outlines'),root); doc.catalog.set(N('PageMode'),N('UseOutlines'));
  }
  withBusy($('access-go'),'Fixing…',async()=>{
    if(!file||!bytes){ setStatus('access-status','Please choose a PDF first.','err'); return; }
    const want=id=>!$(id).closest('.row').hidden&&$(id).checked;
    if(want('ax-f-title')&&!$('ax-title').value.trim()){ setStatus('access-status','Type a document title, or untick that fix.','err'); return; }
    const prog=$('access-progress'); prog.style.display='block'; prog.removeAttribute('value');
    try{
      const doc=await L.PDFDocument.load(bytes,{updateMetadata:false}), done=[];
      if(want('ax-f-title')){ doc.setTitle($('ax-title').value.trim(),{showInWindowTitleBar:true}); done.push('title'); }
      if(want('ax-f-disp')||want('ax-f-title')){ let vp=dictOf(doc,doc.catalog.get(N('ViewerPreferences'))); if(!vp){ vp=doc.context.obj({}); doc.catalog.set(N('ViewerPreferences'),vp); } vp.set(N('DisplayDocTitle'),L.PDFBool.True); if(want('ax-f-disp')) done.push('title bar'); }
      if(want('ax-f-lang')){ doc.catalog.set(N('Lang'),L.PDFString.of($('ax-lang').value)); done.push('language'); }
      if(want('ax-f-tabs')){ doc.getPages().forEach(p=>p.node.set(N('Tabs'),N('S'))); done.push('tab order'); }
      if(want('ax-f-bm')&&!doc.catalog.has(N('Outlines'))){ const n=doc.getPageCount(); addOutlines(doc,Array.from({length:n},(_,i)=>{ const h=meta&&meta.heads[i]; return h?('Page '+(i+1)+': '+h):'Page '+(i+1); })); done.push('bookmarks'); }
      if(want('ax-f-forms')){ let c=0; try{ doc.getForm().getFields().forEach(f=>{ if(!f.acroField.dict.has(N('TU'))){ f.acroField.dict.set(N('TU'),L.PDFHexString.fromText(f.getName().replace(/[._\-\[\]]+/g,' ').trim()||'Field')); c++; } }); }catch(e){} if(c) done.push('form fields'); }
      const out=await doc.save(), after=await runChecks(out,meta);
      last=after;
      showResults(after,'After fixing: ');
      setStatus('access-status','Done. Fixed: '+(done.join(', ')||'nothing')+'.','ok');
      download(out,file.name.replace(/\.pdf$/i,'')+'-accessible.pdf','application/pdf','access-status');
    }catch(err){ if(err && err.name === 'CancelError') throw err; setStatus('access-status','Error: '+friendlyError(err),'err'); }
    finally{ prog.style.display='none'; }
  });
  $('ax-report').onclick=()=>{
    if(!last) return; const rows=[['Check','Result','Details','Can fix here']].concat(last.R.map(x=>[x.label,x.status,x.msg,x.fix?'yes':'no']));
    const safeCell=c=>{ const s=String(c); return '"'+( /^[=+\-@\t\r]/.test(s) ? "'" + s : s ).replace(/"/g,'""')+'"'; };
    const csv=rows.map(r=>r.map(safeCell).join(',')).join('\r\n');
    download(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}),file.name.replace(/\.pdf$/i,'')+'-accessibility-report.csv','text/csv;charset=utf-8','access-status');
  };
})();

})();
