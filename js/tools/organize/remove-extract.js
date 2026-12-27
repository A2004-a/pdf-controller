/* Tools: Remove Pages & Extract Pages */
(function(){
if(window.__pdfcMissing) return;
/* ===== Step 1: Remove Pages + Extract Pages (own tools) ===== */
(function(){
  function make(id, mode){
    let file=null, loaded=null, n=0, loadToken=0;
    function releaseLoaded(){ if(loaded && loaded.mode==='raster' && loaded.pdf){ try{ loaded.pdf.destroy(); }catch(_){} } loaded=null; }
    const $=x=>document.getElementById(id+'-'+x);
    function hint(){
      const h=$('hint'); if(!h) return;
      const set=(t,c)=>{h.textContent=t;h.className='hint'+(c?' '+c:'');};
      if(!loaded){set('');return;}
      const str=$('range').value.trim();
      if(!str){set('Type the pages, like 1-3, 5, 8-end. This PDF has '+n+' pages.');return;}
      const det=parseRangesDetailed(str,n), idx=det.idx;
      if(!idx.length){set('No valid pages. This PDF has '+n+' pages.','err');return;}
      if(mode==='remove' && idx.length>=n){set('That would remove every page. Keep at least one.','err');return;}
      /* Step 44: Extract Pages keeps the order you type, so the hint now shows that order instead of a sorted list */
      const keepOrder=mode!=='remove' && !idx.every((v,k)=>k===0||idx[k-1]<v);
      const txt=compressPages(keepOrder?idx:idx.slice().sort((a,b)=>a-b))+(keepOrder?' (in the order you typed)':'');
      const notes=(det.clipped.length?' · trimmed to fit: '+det.clipped.join(', '):'')+(det.ignored.length?' · ignored: '+det.ignored.join(', '):'');
      set((mode==='remove' ? 'Will remove '+idx.length+' page(s): '+txt+'. '+(n-idx.length)+' will remain.' : 'Will extract '+idx.length+' page(s): '+txt+'.')+notes, (det.ignored.length||det.clipped.length)?'':'ok');
    }
    setupDrop(id+'-drop',id+'-input',async files=>{
      if(!files.length) return;
      const my=++loadToken;
      file=files[0]; releaseLoaded(); releaseThumbs(); n=0;
      $('range').value=''; $('grid').innerHTML='';
      ['all','none','odd','even','invert'].forEach(k=>{ const b=$(k); if(b) b.disabled=true; });
      $('go').disabled=true; $('filename').textContent=file.name; setStatus(id+'-status','Reading PDF…');
      try{
        const res=await robustLoadPdf(file);
        if(my!==loadToken){ if(res.mode==='raster'&&res.pdf){ try{ res.pdf.destroy(); }catch(_){} } return; }
        loaded=res; n=loaded.pageCount;
        $('filename').textContent=file.name+' — '+n+' page(s)'; $('go').disabled=n<1;
        setStatus(id+'-status', loaded.mode==='raster' ? (loaded.encrypted ? 'This PDF is protected, so pages will be rebuilt as images (text won\u2019t be selectable).' : 'Loaded via compatibility mode (pages will be rebuilt as images).') : '');
        hint(); if(n>0) buildGrid();
      }catch(err){
        if(my!==loadToken) return;
        file=null; $('filename').textContent=''; hint();
        setStatus(id+'-status','Could not read this PDF: '+friendlyError(err),'err');
      }
    },false,isPdfFile,id+'-status');
    let gtoken=0, lastClicked=null, thumbObserver=null, pdfDoc=null;
    /* Step 40 (Remove/Extract pages): the picker is better than before.
       - Extract keeps the order you typed when you tap pages (it used to re-sort them)
       - Shift + tap picks a range; Odd / Even / Invert buttons
       - thumbnails load only as you scroll to them, for any page count (they used to stop at 150 pages and the reader was never released)
       - the hint names the parts of the range that were trimmed or ignored
       - the new file keeps bookmarks and fillable form fields of the pages that stay; Cancel works */
    function paint(){const set=new Set(parseRanges($('range').value,n||1));$('grid').querySelectorAll('.rp-cell').forEach(c=>{const on=set.has(+c.dataset.i);c.classList.toggle('on',on);c.setAttribute('aria-pressed',on?'true':'false');});}
    function current(){return $('range').value.trim()?parseRanges($('range').value,n):[];}
    function toggle(i,shift){
      let list=current();
      if(shift && lastClicked!==null && lastClicked!==i){
        const a=Math.min(lastClicked,i), b=Math.max(lastClicked,i), have=new Set(list);
        for(let p=a;p<=b;p++) if(!have.has(p)){ list.push(p); have.add(p); }
      } else {
        const at=list.indexOf(i); if(at>=0) list.splice(at,1); else list.push(i);
      }
      lastClicked=i;
      setRange(list);
    }
    function setRange(a){
      a=mode==='remove'?a.slice().sort((x,y)=>x-y):a.slice();   /* Extract keeps the order the pages were picked in */
      $('range').value=a.length?compressPages(a).replace(/\u2013/g,'-'):'';paint();hint();
    }
    function releaseThumbs(){
      if(thumbObserver){ try{thumbObserver.disconnect();}catch(e){} thumbObserver=null; }
      if(pdfDoc){ try{pdfDoc.destroy();}catch(e){} pdfDoc=null; }
    }
    async function buildGrid(){
      const my=++gtoken,g=$('grid'); releaseThumbs(); lastClicked=null; g.innerHTML='';
      ['all','none','odd','even','invert'].forEach(k=>{ const b=$(k); if(b) b.disabled=false; });
      for(let i=0;i<n;i++){const b=document.createElement('button');b.type='button';b.className='rp-cell';b.dataset.i=i;b.setAttribute('aria-label','Page '+(i+1));b.innerHTML='<span>'+(i+1)+'</span>';b.onclick=e=>toggle(i,e&&e.shiftKey);g.appendChild(b);}
      paint();
      if(!window.pdfjsLib)return;
      try{
        const doc=await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
        if(my!==gtoken){ try{doc.destroy();}catch(e){} return; }
        pdfDoc=doc;
        const queue=[]; let busy=false;
        const pump=async()=>{
          if(busy) return; busy=true;
          while(queue.length && my===gtoken){
            const i=queue.shift(), cell=g.children[i];
            if(!cell || cell.querySelector('canvas')) continue;
            try{
              const p=await doc.getPage(i+1);
              try{
                const v0=p.getViewport({scale:1,rotation:0}),sc=76/v0.width,v=p.getViewport({scale:sc,rotation:0});
                const c=document.createElement('canvas');c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
                await p.render({canvasContext:x,viewport:v}).promise;
                if(my!==gtoken){ c.width=c.height=0; break; }
                cell.insertBefore(c,cell.firstChild);
              } finally { try{p.cleanup();}catch(e){} }
            }catch(e){/* thumbnails are optional; the numbered buttons still work */}
          }
          busy=false;
        };
        if('IntersectionObserver' in window){
          thumbObserver=new IntersectionObserver(es=>{ es.forEach(en=>{ if(en.isIntersecting){ thumbObserver.unobserve(en.target); queue.push(+en.target.dataset.i); } }); pump(); },{root:g,rootMargin:'300px'});
          Array.from(g.children).forEach(c=>thumbObserver.observe(c));
        } else { for(let i=0;i<Math.min(n,150);i++) queue.push(i); pump(); }
      }catch(e){/* thumbnails are optional */}
    }
    $('all').onclick=()=>setRange(Array.from({length:n},(_,i)=>i));
    $('none').onclick=()=>setRange([]);
    $('odd').onclick=()=>setRange(Array.from({length:n},(_,i)=>i).filter(i=>i%2===0));
    $('even').onclick=()=>setRange(Array.from({length:n},(_,i)=>i).filter(i=>i%2===1));
    $('invert').onclick=()=>{ const have=new Set(current()); setRange(Array.from({length:n},(_,i)=>i).filter(i=>!have.has(i))); };
    $('range').addEventListener('input',paint);
    $('range').addEventListener('input',hint);
    withBusy($('go'), mode==='remove'?'Removing…':'Extracting…', async ()=>{
      if(!loaded){ setStatus(id+'-status','Please choose a PDF first.','err'); return; }
      const str=$('range').value.trim();
      if(!str){ setStatus(id+'-status','Type which pages first.','err'); return; }
      let idx=parseRanges(str,n);
      if(!idx.length){ setStatus(id+'-status','No valid pages in that range.','err'); return; }
      const base=file.name.replace(/\.pdf$/i,'');
      if(mode==='remove'){
        const drop=new Set(idx); idx=Array.from({length:n},(_,i)=>i).filter(i=>!drop.has(i));
        if(!idx.length){ setStatus(id+'-status','That would remove every page.','err'); return; }
      }
      const prog=$('progress'); prog.style.display='block'; prog.max=idx.length; prog.value=0;
      try{
        const out=await buildKeepingExtras(loaded,idx,()=>{ checkCompressCancel(); prog.value++; });
        setStatus(id+'-status','Done. '+idx.length+' page(s) in the new PDF ('+formatBytes(out.length)+').','ok');
        download(out, base+(mode==='remove'?'-removed.pdf':'-extracted.pdf'),'application/pdf',id+'-status');
      }catch(err){ if(err && err.name==='CancelError') throw err; setStatus(id+'-status','Error: '+friendlyError(err),'err'); }
      finally{ prog.style.display='none'; }
    });
  }
  make('rmpages','remove'); make('expages','extract');
})();


})();
