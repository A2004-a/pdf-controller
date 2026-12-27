/* Tool: Crop PDF */
(function(){
if(window.__pdfcMissing) return;
// ===== Step 2: Crop tool =====
(function(){
  let file=null, preview=null, cropPdf=null, cropCount=0, perPage={}, loadSeq=0;
  const $=id=>document.getElementById(id);
  const styleEach=()=>$('crop-style').value==='each'&&$('crop-scope').value!=='current';
  const M={t:$('crop-t'),r:$('crop-r'),b:$('crop-b'),l:$('crop-l')};
  /* Step 2: a side can now be cropped up to 90% (it used to stop at 45%), as long as at least 10% of the page stays */
  const boxEl=$('crop-box');
  const MINREM=10, MAXSIDE=100-MINREM;
  const rawVal=k=>Math.max(0,Math.min(MAXSIDE,parseFloat(M[k].value)||0));
  let lastKey=null, pageDims=null;
  /* Step 4: the four margins as they will really be used. If two opposite sides would leave less than 10% of the page,
     the side you edited last gives way (instead of the box silently turning inside out). */
  function sane(){
    const m={t:rawVal('t'),r:rawVal('r'),b:rawVal('b'),l:rawVal('l')};
    [['t','b'],['l','r']].forEach(p=>{
      const over=m[p[0]]+m[p[1]]-MAXSIDE;
      if(over>0){ const k=(lastKey===p[0]||lastKey===p[1])?lastKey:p[1]; m[k]=Math.max(0,m[k]-over); }
    });
    return m;
  }
  const val=k=>sane()[k];
  const fmt=v=>String(+(Math.round(v*100)/100));
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  const mm=pt=>Math.round(pt*25.4/72), inch=pt=>(Math.round(pt/72*10)/10).toFixed(1);
  /* Step 5: live result preview. Copies exactly the area inside the crop box into a second canvas (one frame at a time while you drag). */
  /* Step 10: screen readers hear the new size once the box stops moving (not on every frame of a drag) */
  let annTimer=null;
  function announce(t){ clearTimeout(annTimer); annTimer=setTimeout(()=>{ $('crop-announce').textContent=t; },700); }
  let resRaf=0;
  function drawResult(){ if(!resRaf) resRaf=requestAnimationFrame(()=>{ resRaf=0; paintResult(); }); }
  function paintResult(){
    const src=$('crop-canvas'), out=$('crop-result-canvas'), card=$('crop-result');
    if(!preview||!src.width||!src.height){ card.hidden=true; return; }
    const m=sane(), sx=src.width*m.l/100, sy=src.height*m.t/100, sw=src.width*(100-m.l-m.r)/100, sh=src.height*(100-m.t-m.b)/100;
    card.hidden=false;
    const availW=Math.max(100,(card.clientWidth||300)-26), maxH=Math.max(180,(window.innerHeight||800)*0.45), dpr=Math.min(3,window.devicePixelRatio||1);
    const k=Math.min(availW/sw,maxH/sh,2), cw=Math.max(1,Math.round(sw*k)), ch=Math.max(1,Math.round(sh*k));
    out.style.width=cw+'px'; out.style.height=ch+'px'; out.width=Math.max(1,Math.round(cw*dpr)); out.height=Math.max(1,Math.round(ch*dpr));
    const x=out.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,out.width,out.height); x.imageSmoothingQuality='high';
    x.drawImage(src,sx,sy,sw,sh,0,0,out.width,out.height);
    sharpResult();
    out.setAttribute('aria-label','Result preview: '+fmt(100-m.l-m.r)+'% by '+fmt(100-m.t-m.b)+'% of the page');
  }
  function box(){
    const m=sane(), t=m.t,r=m.r,b=m.b,l=m.l;
    ['crop-box','crop-dim'].forEach(id=>{ const e=$(id); e.style.top=t+'%'; e.style.right=r+'%'; e.style.bottom=b+'%'; e.style.left=l+'%'; });
    const sz=$('crop-size');
    if(pageDims){
      const w=pageDims.w*(100-l-r)/100, h=pageDims.h*(100-t-b)/100;
      sz.textContent=(t||r||b||l)?'Result: '+mm(w)+' × '+mm(h)+' mm ('+inch(w)+' × '+inch(h)+' in) — keeps '+fmt(100-l-r)+'% of the width and '+fmt(100-t-b)+'% of the height':'No crop yet: the whole page stays ('+mm(w)+' × '+mm(h)+' mm). Drag the handles or type margins to crop.';
      sz.hidden=false;
    } else sz.hidden=true;
    boxEl.setAttribute('aria-label','Crop area. Cut from top '+fmt(t)+'%, right '+fmt(r)+'%, bottom '+fmt(b)+'%, left '+fmt(l)+'%. Arrow keys move it, plus and minus resize it.');
    if(styleEach()) syncNav();
    drawResult(); announce(sz.hidden?'':sz.textContent);
  }
  Object.keys(M).forEach(k=>{
    M[k].addEventListener('input',()=>{ animTok++; lastKey=k; box(); });
    /* when you leave the field (or press Enter) the box shows the value that will really be used */
    M[k].addEventListener('change',()=>{ lastKey=k; const m=sane(); ['t','r','b','l'].forEach(x=>{ M[x].value=fmt(m[x]); }); box(); });
  });

  /* the preview is sized in exact pixels so the crop box (which uses %) always lines up with the page picture */
  /* Step 7: sharp preview. The page is drawn at the pixel size it really has on screen (screen pixels x device pixel ratio),
     so it stays crisp on phones and retina screens, and it is drawn again when the window is resized or the phone is turned. */
  function cssFit(pw,ph){
    const wrap=$('crop-wrap');
    const avail=Math.max(120,(wrap.clientWidth||wrap.parentElement.clientWidth||330)-30);
    const maxH=Math.max(220,(window.innerHeight||800)*0.6);
    const k=Math.min(96/72,avail/pw,maxH/ph);
    return {w:Math.round(pw*k),h:Math.round(ph*k)};
  }
  function pxScale(pw,ph,f){
    const dpr=Math.min(3,window.devicePixelRatio||1);
    return Math.max(0.2,Math.min(f.w*dpr/pw,3200/Math.max(pw,ph),Math.sqrt(8e6/(pw*ph))));
  }
  function fitPreview(){
    const c=$('crop-canvas'); if(!pageDims||!c.width||!c.height) return;
    const f=cssFit(pageDims.w,pageDims.h), inner=$('crop-inner');
    c.style.width=f.w+'px'; c.style.height=f.h+'px'; inner.style.width=f.w+'px'; inner.style.height=f.h+'px';
  }
  function refreshSharp(){
    if(!pageDims||navBusy||!cropPdf) return;
    const f=cssFit(pageDims.w,pageDims.h), want=pageDims.w*pxScale(pageDims.w,pageDims.h,f);
    if(Math.abs($('crop-canvas').width/want-1)>0.12) showPage(curPage);
  }
  let fitTimer=null;
  function refit(){
    clearTimeout(fitTimer);
    fitTimer=setTimeout(()=>{ if(!preview||$('crop').offsetParent===null) return; fitPreview(); box(); refreshSharp(); },120);
  }
  window.addEventListener('resize',refit);
  window.addEventListener('orientationchange',refit);
  if(window.ResizeObserver){ try{ new ResizeObserver(refit).observe($('crop')); }catch(e){} }
  /* the "result" picture is drawn again straight from the PDF once the box stops moving, so it is sharp even for a small area */
  let sharpTimer=null, sharpTok=0;
  function sharpResult(){
    clearTimeout(sharpTimer);
    sharpTimer=setTimeout(async ()=>{
      if(!preview||!cropPdf||drag||!pageDims) return;
      const tok=++sharpTok, out=$('crop-result-canvas'), m=sane(), key=[m.t,m.r,m.b,m.l,curPage,out.width].join();
      let page=null, tmp=null;
      try{
        page=await cropPdf.getPage(curPage+1);
        const v1=page.getViewport({scale:1});
        const fw=v1.width*(100-m.l-m.r)/100, sc=out.width/fw;
        if(!(sc>0)||sc<=$('crop-canvas').width/pageDims.w*1.05) return;       /* the preview is already as sharp as this */
        const v=page.getViewport({scale:sc,offsetX:-v1.width*m.l/100*sc,offsetY:-v1.height*m.t/100*sc});
        tmp=document.createElement('canvas'); tmp.width=out.width; tmp.height=out.height;
        const tx=tmp.getContext('2d'); tx.fillStyle='#fff'; tx.fillRect(0,0,tmp.width,tmp.height);
        await page.render({canvasContext:tx,viewport:v}).promise;
        if(tok!==sharpTok||key!==[m.t,m.r,m.b,m.l,curPage,out.width].join()||drag) return;
        const sane2=sane(); if(sane2.t!==m.t||sane2.r!==m.r||sane2.b!==m.b||sane2.l!==m.l) return;
        out.getContext('2d').drawImage(tmp,0,0);
      }catch(e){ /* keep the quick copy */ }
      finally{ if(tmp) tmp.width=tmp.height=0; if(page) try{page.cleanup();}catch(_){} }
    },220);
  }

  /* Step 2: drag handles (8) + move grip, with touch / pen / mouse through pointer events */
  const HANDLES=['nw','n','ne','e','se','s','sw','w'];
  HANDLES.forEach(h=>{ const s=document.createElement('span'); s.className='crop-h crop-h-'+h; s.dataset.h=h; s.setAttribute('aria-hidden','true'); boxEl.appendChild(s); });
  const grip=document.createElement('span'); grip.className='crop-grip'; grip.dataset.h='move'; grip.setAttribute('aria-hidden','true'); grip.title='Drag to move the crop area'; boxEl.appendChild(grip);
  let drag=null, dragRaf=0;
  function applyMargins(m){ lastKey=null; setM('t',m.t); setM('r',m.r); setM('b',m.b); setM('l',m.l); box(); }
  function setM(k,v){ M[k].value=fmt(clamp(v,0,MAXSIDE)); }
  function dragMargins(e){
    const dx=(e.clientX-drag.x)/drag.w*100, dy=(e.clientY-drag.y)/drag.h*100, m=drag.mode;
    let t=drag.t, r=drag.r, b=drag.b, l=drag.l;
    if(m==='move'){
      const ddx=clamp(dx,-l,r), ddy=clamp(dy,-t,b);
      l+=ddx; r-=ddx; t+=ddy; b-=ddy;
    } else {
      if(m.indexOf('w')>=0) l=clamp(drag.l+dx,0,100-MINREM-r);
      if(m.indexOf('e')>=0) r=clamp(drag.r-dx,0,100-MINREM-l);
      if(m.indexOf('n')>=0) t=clamp(drag.t+dy,0,100-MINREM-b);
      if(m.indexOf('s')>=0) b=clamp(drag.b-dy,0,100-MINREM-t);
    }
    return {t,r,b,l};
  }
  boxEl.addEventListener('pointerdown',e=>{
    if(!preview||drag) return;
    animTok++;
    const h=e.target&&e.target.dataset?e.target.dataset.h:null;
    let mode=h||null;
    if(!mode && e.target===boxEl && e.pointerType!=='touch') mode='move';     /* a finger on the box still scrolls the page */
    if(!mode) return;
    const rc=$('crop-canvas').getBoundingClientRect(); if(!rc.width||!rc.height) return;
    e.preventDefault();
    try{ e.target.setPointerCapture(e.pointerId); }catch(_){}
    drag={mode,id:e.pointerId,x:e.clientX,y:e.clientY,w:rc.width,h:rc.height,t:val('t'),r:val('r'),b:val('b'),l:val('l'),next:null,el:e.target};
    boxEl.classList.add('dragging');
  });
  boxEl.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id) return;
    e.preventDefault();
    drag.next=dragMargins(e);
    if(!dragRaf) dragRaf=requestAnimationFrame(()=>{ dragRaf=0; if(drag&&drag.next) applyMargins(drag.next); });
  });
  function endDrag(e){
    if(!drag||(e&&e.pointerId!==drag.id)) return;
    if(e&&e.type==='pointerup') drag.next=dragMargins(e);
    if(drag.next&&(!e||e.type==='pointerup')) applyMargins(drag.next);
    else if(e&&e.type==='pointercancel') applyMargins({t:drag.t,r:drag.r,b:drag.b,l:drag.l});   /* cancelled: put it back */
    try{ drag.el.releasePointerCapture(drag.id); }catch(_){}
    drag=null; boxEl.classList.remove('dragging');
  }
  boxEl.addEventListener('pointerup',endDrag);
  boxEl.addEventListener('pointercancel',endDrag);

  /* Step 3: keyboard control (arrows move, + / - resize, Shift = bigger step) */
  boxEl.addEventListener('keydown',e=>{
    if(e.target!==boxEl||!preview||e.ctrlKey||e.metaKey||e.altKey) return;
    animTok++;
    const k=e.key, s=e.shiftKey?5:1;
    let t=val('t'), r=val('r'), b=val('b'), l=val('l');
    if(k==='ArrowLeft'||k==='ArrowRight'){ const d=clamp(k==='ArrowRight'?s:-s,-l,r); l+=d; r-=d; }
    else if(k==='ArrowUp'||k==='ArrowDown'){ const d=clamp(k==='ArrowDown'?s:-s,-t,b); t+=d; b-=d; }
    else if(k==='+'||k==='='){ l=Math.max(0,l-s); r=Math.max(0,r-s); t=Math.max(0,t-s); b=Math.max(0,b-s); }
    else if(k==='-'||k==='_'){
      const room=Math.min(s,(100-MINREM-(l+r))/2,(100-MINREM-(t+b))/2); if(room>0){ l+=room; r+=room; t+=room; b+=room; }
    } else return;
    e.preventDefault(); applyMargins({t,r,b,l});
  });
  /* Step 6: page navigation. The pages you can step through are exactly the ones "Apply to" will crop. */
  let curPage=0, pageTok=0, navBusy=false;
  function scopePool(){
    if(!cropPdf) return [];
    const scope=$('crop-scope').value, pool=[];
    if(scope==='range'){ try{ return [...new Set(parseRanges($('crop-range').value.trim(),cropCount))].sort((a,b)=>a-b); }catch(e){ return []; } }
    for(let i=0;i<cropCount;i++){ if(scope==='all'||scope==='current'||(scope==='odd'&&i%2===0)||(scope==='even'&&i%2===1)) pool.push(i); }
    return pool;
  }
  /* each-page style: remember the margins of the page we are leaving */
  function stash(){
    if(!styleEach()||!preview||!cropPdf) return;
    const m=sane(); perPage[curPage]=(m.t||m.r||m.b||m.l)?{t:m.t,r:m.r,b:m.b,l:m.l}:undefined;
  }
  function uiMode(){
    const cur=$('crop-scope').value==='current', each=styleEach();
    $('crop-style').disabled=cur; $('crop-each-actions').hidden=!each;
    $('crop-style-hint').textContent=cur?'Only the page shown is cropped, so there is just one crop box.':each?'Every page keeps its own crop. Drag the box, press Next, and the next page gets its own. Pages you leave alone stay uncropped.':'One crop box is used for all the pages in “Apply to”.';
  }
  function syncNav(){
    const nav=$('crop-nav');
    if(!cropPdf||cropCount<2){ nav.hidden=true; return; }
    nav.hidden=false;
    const pool=scopePool(), pos=pool.indexOf(curPage);
    let prev,next; pool.forEach(p=>{ if(p<curPage) prev=p; if(p>curPage&&next===undefined) next=p; });
    $('crop-prev').disabled=navBusy||prev===undefined; $('crop-next').disabled=navBusy||next===undefined;
    $('crop-prev').dataset.to=prev===undefined?'':prev; $('crop-next').dataset.to=next===undefined?'':next;
    let sub='';
    if(!pool.length) sub='No pages match “Apply to”, so nothing would be cropped.';
    else if(pos<0) sub='This page is not in “Apply to”, so it stays uncropped.';
    else if($('crop-scope').value==='current') sub='Only the page you are looking at will be cropped';
    else if(pool.length<cropCount) sub='Page '+(pos+1)+' of the '+pool.length+' you chose';
    if(styleEach()&&pool.length){ const set=new Set(Object.keys(perPage).filter(k=>perPage[k]).map(Number)), lv=sane(); if(lv.t||lv.r||lv.b||lv.l) set.add(curPage); else set.delete(curPage);
      const c=pool.filter(p=>set.has(p)).length; sub=(sub?sub+' · ':'')+(c?c+' page'+(c>1?'s have':' has')+' its own crop':'no page has a crop yet'); }
    $('crop-pageinfo').innerHTML='Page '+(curPage+1)+' of '+cropCount+(sub?'<small></small>':'');
    if(sub) $('crop-pageinfo').querySelector('small').textContent=sub;
  }
  async function showPage(i,first){
    stash(); const tok=++pageTok; navBusy=true; syncNav();
    let page=null, tmp=null;
    try{
      page=await cropPdf.getPage(i+1); const vp=page.getViewport({scale:1}), sc=pxScale(vp.width,vp.height,cssFit(vp.width,vp.height)), v=page.getViewport({scale:sc});
      tmp=document.createElement('canvas'); tmp.width=Math.ceil(v.width); tmp.height=Math.ceil(v.height);
      const tx=tmp.getContext('2d'); tx.fillStyle='#fff'; tx.fillRect(0,0,tmp.width,tmp.height);
      await page.render({canvasContext:tx,viewport:v}).promise;
      if(tok!==pageTok) return;
      const c=$('crop-canvas'); c.width=tmp.width; c.height=tmp.height; c.getContext('2d').drawImage(tmp,0,0);
      pageDims={w:vp.width,h:vp.height}; curPage=i; preview=c; fitPreview();
      if(styleEach()) applyMargins(perPage[i]||{t:0,r:0,b:0,l:0}); else box();
    }catch(err){ if(first) throw err; if(tok===pageTok) setStatus('crop-status','Could not draw page '+(i+1)+': '+friendlyError(err),'err'); }
    finally{ if(tmp) tmp.width=tmp.height=0; if(page) try{page.cleanup();}catch(_){} if(tok===pageTok){ navBusy=false; syncNav(); } }
  }
  function scopeChanged(){
    if(!cropPdf||!preview) return;
    const pool=scopePool();
    if(pool.length&&pool.indexOf(curPage)<0){ const n=pool.find(p=>p>curPage); showPage(n===undefined?pool[pool.length-1]:n); }
    else syncNav();
  }
  ['crop-prev','crop-next'].forEach(id=>$(id).addEventListener('click',e=>{ const to=e.currentTarget.dataset.to; if(to!==''&&!navBusy) showPage(+to); }));
  let rangeTimer=null;
  $('crop-range').addEventListener('input',()=>{ clearTimeout(rangeTimer); rangeTimer=setTimeout(scopeChanged,350); });
  $('crop-scope').addEventListener('change',e=>{ $('crop-range').style.display=e.target.value==='range'?'':'none'; uiMode(); scopeChanged(); });
  $('crop-style').addEventListener('change',()=>{ if(styleEach()) stash(); uiMode(); syncNav(); });
  $('crop-copyall').addEventListener('click',()=>{
    if(!preview||!cropPdf) return; const m=sane(), pool=scopePool();
    if(!(m.t||m.r||m.b||m.l)){ setStatus('crop-status','Set a crop on this page first, then copy it.','err'); return; }
    pool.forEach(i=>{ perPage[i]={t:m.t,r:m.r,b:m.b,l:m.l}; }); syncNav();
    setStatus('crop-status','This crop was copied to '+pool.length+' page'+(pool.length>1?'s':'')+'. Step through them and change any page you like.','ok');
  });
  $('crop-reset-page').addEventListener('click',()=>{ if(!preview) return; delete perPage[curPage]; applyMargins({t:0,r:0,b:0,l:0}); setStatus('crop-status','Page '+(curPage+1)+' is back to uncropped.','ok'); });
  /* measure the content area of one page (same method as Auto-trim) */
  async function measurePage(i){
    let pg=null, c=null;
    try{
      pg=await cropPdf.getPage(i+1); const v0=pg.getViewport({scale:1}), v=pg.getViewport({scale:Math.min(1.5,360/Math.max(1,v0.width,v0.height))});
      c=document.createElement('canvas'); c.width=Math.max(1,Math.ceil(v.width)); c.height=Math.max(1,Math.ceil(v.height));
      const x=c.getContext('2d',{willReadFrequently:true}); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height);
      await pg.render({canvasContext:x,viewport:v}).promise;
      const w=c.width,h=c.height,d=x.getImageData(0,0,w,h).data, rc=new Uint32Array(h), cc=new Uint32Array(w);
      for(let y=0;y<h;y++)for(let xx=0;xx<w;xx++){ const q=(y*w+xx)*4; if(d[q+3]>10&&(d[q]<245||d[q+1]<245||d[q+2]<245)){ rc[y]++; cc[xx]++; } }
      for(const need of [2,1]){
        let t=-1,b=-1,l=-1,r=-1;
        for(let y=0;y<h;y++) if(rc[y]>=need){ t=y; break; }
        for(let y=h-1;y>=0;y--) if(rc[y]>=need){ b=y; break; }
        for(let xx=0;xx<w;xx++) if(cc[xx]>=need){ l=xx; break; }
        for(let xx=w-1;xx>=0;xx--) if(cc[xx]>=need){ r=xx; break; }
        if(t>=0&&b>=0&&l>=0&&r>=0){ const pad=0.012, pc=q=>Math.max(0,Math.min(MAXSIDE,Math.floor(Math.max(0,q)*1000)/10));
          const to={t:pc(t/h-pad),b:pc(1-(b+1)/h-pad),l:pc(l/w-pad),r:pc(1-(r+1)/w-pad)};
          [['t','b'],['l','r']].forEach(p=>{ const sm=to[p[0]]+to[p[1]]; if(sm>MAXSIDE){ const f=MAXSIDE/sm; to[p[0]]=Math.floor(to[p[0]]*f*10)/10; to[p[1]]=Math.floor(to[p[1]]*f*10)/10; } });
          return to; }
      }
      return null;
    }finally{ if(c) c.width=c.height=0; if(pg) try{pg.cleanup();}catch(_){} }
  }
  withBusy($('crop-auto-each'),'Measuring…',async ()=>{
    if(!preview||!cropPdf) return; stash(); const pool=scopePool(), seq=loadSeq;
    if(!pool.length){ setStatus('crop-status','No pages selected.','err'); return; }
    let ok=0, blank=0;
    try{
      for(let j=0;j<pool.length;j++){
        checkCompressCancel(); if(seq!==loadSeq) return;
        setStatus('crop-status','Measuring page '+(j+1)+' of '+pool.length+'…');
        const to=await measurePage(pool[j]);
        if(seq!==loadSeq) return;
        if(!to){ blank++; continue; }
        perPage[pool[j]]=(to.t||to.r||to.b||to.l)?to:undefined; ok++;
      }
    }catch(err){ if(err&&err.name==='CancelError') throw err; setStatus('crop-status','Could not measure: '+friendlyError(err),'err'); return; }
    applyMargins(perPage[curPage]||{t:0,r:0,b:0,l:0}); syncNav();
    setStatus('crop-status','Each page was trimmed to its own content ('+ok+' page'+(ok===1?'':'s')+(blank?', '+blank+' blank page'+(blank>1?'s':'')+' left alone':'')+'). Check them with Prev / Next, then press Crop & Download.','ok');
  });

  setupDrop('crop-drop','crop-input',async files=>{
    const seq=++loadSeq, f=files[0];
    file=f; perPage={}; $('crop-go').disabled=true; $('crop-auto').disabled=true; setStatus('crop-status','Reading PDF…');
    $('crop-wrap').style.display='none'; $('crop-tip').hidden=true; pageDims=null; preview=null; pageTok++; sharpTok++; navBusy=false; $('crop-nav').hidden=true; $('crop-result').hidden=true; $('crop-size').hidden=true; $('crop-empty').hidden=false; $('crop-empty').textContent='Loading preview…'; $('crop-hint').hidden=false;
    if(cropPdf){ try{ cropPdf.destroy(); }catch(e){} cropPdf=null; }
    try{
      const bytes=await f.arrayBuffer(); if(seq!==loadSeq) return;
      const doc=await loadEditable(bytes); if(seq!==loadSeq) return;
      $('crop-filename').textContent=f.name+' — '+doc.getPageCount()+' page(s)';
      const pdf=await pdfjsLib.getDocument({data:new Uint8Array(bytes.slice(0))}).promise;
      if(seq!==loadSeq){ try{ pdf.destroy(); }catch(e){} return; }
      cropPdf=pdf; cropCount=pdf.numPages; curPage=0;
      const pool0=scopePool(); await showPage(pool0.length?pool0[0]:0,true);
      if(seq!==loadSeq) return;
      if(!preview) throw new Error('The first page could not be drawn.');
      $('crop-empty').hidden=true; $('crop-wrap').style.display='block'; $('crop-tip').hidden=false; fitPreview(); box();
      $('crop-go').disabled=false; $('crop-auto').disabled=false; $('crop-hint').hidden=true; setStatus('crop-status','');
    }catch(err){
      if(seq!==loadSeq) return;
      file=null; cropCount=0; if(cropPdf){ try{ cropPdf.destroy(); }catch(e){} cropPdf=null; } $('crop-filename').textContent='';
      $('crop-wrap').style.display='none'; $('crop-tip').hidden=true; pageDims=null; preview=null; pageTok++; $('crop-nav').hidden=true; $('crop-result').hidden=true; $('crop-size').hidden=true; $('crop-empty').hidden=false; $('crop-empty').textContent='No preview — this file could not be opened.';
      setStatus('crop-status','Could not read PDF: '+friendlyError(err),'err');
    }
  },false,isPdfFile,'crop-status');

  /*CROPMATH-START*/
  /* Step 9: the crop maths in one place, used by the real Crop & Download and by the accuracy check.
     base = the page area people actually see (crop box limited to the media box); m = margins in percent of the VISIBLE (turned) page. */
  function boxIntersect(a,mb){
    const x1=Math.max(a.x,mb.x), y1=Math.max(a.y,mb.y), x2=Math.min(a.x+a.width,mb.x+mb.width), y2=Math.min(a.y+a.height,mb.y+mb.height);
    return (x2-x1>1&&y2-y1>1)?{x:x1,y:y1,width:x2-x1,height:y2-y1}:{x:a.x,y:a.y,width:a.width,height:a.height};
  }
  function normRot(a){ return (((Math.round((a||0)/90)*90)%360)+360)%360; }
  function cropRect(base,angle,m){
    const rot=normRot(angle), turned=rot===90||rot===270;
    const vw=turned?base.height:base.width, vh=turned?base.width:base.height;
    const mt=m.t/100*vh, mr=m.r/100*vw, mb=m.b/100*vh, ml=m.l/100*vw;
    const e={0:{top:mt,right:mr,bottom:mb,left:ml},90:{left:mt,top:mr,right:mb,bottom:ml},180:{bottom:mt,left:mr,top:mb,right:ml},270:{right:mt,bottom:mr,left:mb,top:ml}}[rot];
    return {x:base.x+e.left,y:base.y+e.bottom,width:base.width-e.left-e.right,height:base.height-e.top-e.bottom};
  }
  /* the other way round (used only to check): where does a point of the unturned page land on the turned page we see? */
  function toVisual(px,py,base,angle){
    const rot=normRot(angle), u=px-base.x, v=py-base.y;
    return rot===0?[u,v]:rot===90?[v,base.width-u]:rot===180?[base.width-u,base.height-v]:[base.height-v,u];
  }
  function visualMargins(box,base,angle){
    const turned=normRot(angle)%180===90, W=turned?base.height:base.width, H=turned?base.width:base.height;
    const a=toVisual(box.x,box.y,base,angle), b=toVisual(box.x+box.width,box.y+box.height,base,angle);
    const x0=Math.min(a[0],b[0]), x1=Math.max(a[0],b[0]), y0=Math.min(a[1],b[1]), y1=Math.max(a[1],b[1]);
    return {l:x0/W*100,r:(W-x1)/W*100,b:y0/H*100,t:(H-y1)/H*100,w:x1-x0,h:y1-y0,W,H};
  }
  /*CROPMATH-END*/
  function applyCropToPage(pg,m){
    const base=boxIntersect(pg.getCropBox(),pg.getMediaBox()), r=cropRect(base,pg.getRotation().angle,m);
    pg.setCropBox(r.x,r.y,r.width,r.height);
    return {base,rect:r};
  }
  /* Step 10: regression checks on the rest of the Crop tool. They borrow the inputs for a moment and put everything back. */
  function runRegression(row){
    const keep={v:Object.keys(M).map(k=>M[k].value),lk:lastKey,pdf:cropPdf,n:cropCount,sc:$('crop-scope').value,rg:$('crop-range').value};
    const set=(t,r,b,l,k)=>{ M.t.value=t; M.r.value=r; M.b.value=b; M.l.value=l; lastKey=k||null; };
    const ck=(name,ok)=>row(!!ok,'Regression: '+name), eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    try{
      set(60,0,60,0,'t'); let m=sane();
      ck('two opposite margins always leave at least 10% of the page (top '+fmt(m.t)+', bottom '+fmt(m.b)+')',Math.abs(m.t-30)<1e-9&&m.b===60);
      set(120,-5,0,0); m=sane(); ck('typed numbers stay inside 0 to 90',m.t===90&&m.r===0);
      set(10,5,20,12.5); box();
      ck('the box on the page follows the number boxes',boxEl.style.top==='10%'&&boxEl.style.right==='5%'&&boxEl.style.bottom==='20%'&&boxEl.style.left==='12.5%');
      cropPdf={}; cropCount=7;
      const pool=(s,r)=>{ $('crop-scope').value=s; $('crop-range').value=r||''; return scopePool(); };
      ck('"Apply to" pages: all, odd, even and a custom range are stepped through correctly',
        eq(pool('all'),[0,1,2,3,4,5,6])&&eq(pool('odd'),[0,2,4,6])&&eq(pool('even'),[1,3,5])&&eq(pool('range','2-3, 6'),[1,2,5])&&eq(pool('current'),[0,1,2,3,4,5,6]));
      const f=cssFit(612,792), sc=pxScale(612,792,f);
      ck('the preview keeps the shape of the page',Math.abs(f.w/f.h-612/792)<0.01);
      ck('the preview stays inside its pixel limits',sc>=0.2&&612*sc<=3200.5&&612*sc*792*sc<=8.01e6);
      ck('turns of 90°, -90° and 450° are understood',normRot(-90)===270&&normRot(450)===90&&normRot(360)===0);
    }catch(err){ row(false,'Regression: could not run ('+friendlyError(err)+')'); }
    finally{
      Object.keys(M).forEach((k,i)=>{ M[k].value=keep.v[i]; }); lastKey=keep.lk; cropPdf=keep.pdf; cropCount=keep.n;
      $('crop-scope').value=keep.sc; $('crop-range').value=keep.rg; box();
    }
  }
  /* Accuracy check: the numbers below (page sizes) are written out by hand, not taken from the code being tested. */
  async function runCropCheck(){
    const out=$('crop-test-out'), btn=$('crop-test-run'), M0={t:10,r:5,b:20,l:12.5};
    out.innerHTML=''; btn.disabled=true; let bad=0, total=0;
    const row=(ok,txt)=>{ total++; if(!ok) bad++; const li=document.createElement('li'); li.textContent=(ok?'✓ ':'✗ ')+txt; if(!ok) li.className='bad'; out.appendChild(li); };
    const near=(a,b,t)=>Math.abs(a-b)<=t;
    const specs=[
      {n:'Letter, upright',mb:[0,0,612,792],vis:[612,792]},
      {n:'A4 turned 90°',mb:[0,0,595,842],rot:90,vis:[842,595]},
      {n:'Letter turned 180°',mb:[0,0,612,792],rot:180,vis:[612,792]},
      {n:'Letter turned 270°',mb:[0,0,612,792],rot:270,vis:[792,612]},
      {n:'Page that does not start at 0,0',mb:[50,40,612,792],vis:[612,792]},
      {n:'Own crop box, offset',mb:[0,0,612,792],cb:[100,120,300,400],vis:[300,400]},
      {n:'Own crop box and turned 90°',mb:[0,0,612,792],cb:[60,100,340,400],rot:90,vis:[400,340]},
      {n:'Crop box bigger than the page',mb:[0,0,612,792],cb:[-20,-20,700,900],vis:[612,792]},
      {n:'Offset page turned 270°',mb:[30,-50,500,700],rot:270,vis:[700,500]}
    ];
    try{
      for(const s of specs){
        try{
          const d0=await PDFLib.PDFDocument.create(), p0=d0.addPage([s.mb[2],s.mb[3]]);
          p0.setMediaBox(s.mb[0],s.mb[1],s.mb[2],s.mb[3]); if(s.cb) p0.setCropBox(s.cb[0],s.cb[1],s.cb[2],s.cb[3]); if(s.rot) p0.setRotation(PDFLib.degrees(s.rot));
          const orig=await d0.save(), d1=await PDFLib.PDFDocument.load(orig), pg=d1.getPages()[0], res=applyCropToPage(pg,M0);
          const bytes=await d1.save(), d2=await PDFLib.PDFDocument.load(bytes), nb=d2.getPages()[0].getCropBox();
          const vm=visualMargins(nb,res.base,s.rot||0);
          const okM=near(vm.t,M0.t,0.01)&&near(vm.r,M0.r,0.01)&&near(vm.b,M0.b,0.01)&&near(vm.l,M0.l,0.01);
          const okS=near(vm.W,s.vis[0],0.01)&&near(vm.H,s.vis[1],0.01);
          row(okM&&okS,s.n+(okM&&okS?': margins land where they should':': margins are off (top '+vm.t.toFixed(2)+'%, right '+vm.r.toFixed(2)+'%, bottom '+vm.b.toFixed(2)+'%, left '+vm.l.toFixed(2)+'%; page '+vm.W.toFixed(1)+'×'+vm.H.toFixed(1)+')'));
          if(window.pdfjsLib){
            const sz=async by=>{ const doc=await pdfjsLib.getDocument({data:new Uint8Array(by)}).promise, v=(await doc.getPage(1)).getViewport({scale:1}); try{ doc.destroy(); }catch(e){} return v; };
            const v0=await sz(orig), v1=await sz(bytes), ew=s.vis[0]*(100-M0.l-M0.r)/100, eh=s.vis[1]*(100-M0.t-M0.b)/100;
            row(near(v0.width,s.vis[0],0.6)&&near(v0.height,s.vis[1],0.6)&&near(v1.width,ew,0.6)&&near(v1.height,eh,0.6),
              s.n+': the PDF reader shows '+v1.width.toFixed(1)+'×'+v1.height.toFixed(1)+' pt (expected '+ew.toFixed(1)+'×'+eh.toFixed(1)+')');
          }
        }catch(err){ row(false,s.n+': could not run ('+friendlyError(err)+')'); }
      }
      runRegression(row);
    }finally{ btn.disabled=false; }
    const sum=document.createElement('li'); sum.className=bad?'bad':''; sum.textContent=bad?bad+' of '+total+' checks failed.':'All '+total+' checks passed.'; out.appendChild(sum);
    return {bad,total};
  }
  $('crop-test-run').addEventListener('click',runCropCheck);
  window.__cropSelfTest=runCropCheck;

  /* Step 8: the box glides to the detected area (instantly if the device asks for reduced motion). Touching the box or a number cancels it. */
  let animTok=0, autoTarget=null;
  function animateTo(to,cb){
    const tok=++animTok, from=sane(), t0=performance.now();
    autoTarget=to;
    const D=(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)?0:450;
    lastKey=null;
    const step=now=>{
      if(tok!==animTok){ autoTarget=null; cb(true); return; }
      const p=D?1:Math.min(1,(now-t0)/D), e=1-Math.pow(1-p,3);
      ['t','r','b','l'].forEach(k=>setM(k,from[k]+(to[k]-from[k])*e));
      box();
      if(p<1) requestAnimationFrame(step); else { autoTarget=null; cb(false); }
    };
    requestAnimationFrame(step);
  }
  /* Step 29: auto-trim looks at several pages of the chosen scope (not only page 1) and keeps the widest content area */
  withBusy($('crop-auto'),'Measuring…',async ()=>{
    if(!preview||!cropPdf) return;
    const pool=scopePool(), seq=loadSeq;
    if(!pool.length){ setStatus('crop-status','No pages selected.','err'); return; }
    const k=Math.min(6,pool.length), picks=(styleEach()||$('crop-scope').value==='current')?[curPage]:[...new Set(Array.from({length:k},(_,j)=>pool[Math.round(j*(pool.length-1)/Math.max(1,k-1))]))];
    if(pool.indexOf(curPage)>=0&&picks.indexOf(curPage)<0) picks.push(curPage);   /* Step 8: the page you are looking at is always measured */
    setStatus('crop-status','Measuring '+picks.length+' page'+(picks.length>1?'s':'')+'…');
    let ft=1,fb=0,fl=1,fr=0,found=0;
    try{
      for(const i of picks){
        checkCompressCancel(); if(seq!==loadSeq) return;
        let pg=null, c=null;
        try{
          pg=await cropPdf.getPage(i+1); const v0=pg.getViewport({scale:1}), v=pg.getViewport({scale:Math.min(1.5,360/Math.max(1,v0.width,v0.height))});
          c=document.createElement('canvas'); c.width=Math.max(1,Math.ceil(v.width)); c.height=Math.max(1,Math.ceil(v.height));
          const x=c.getContext('2d',{willReadFrequently:true}); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height);
          await pg.render({canvasContext:x,viewport:v}).promise;
          /* Step 8: a stray speck (a single dark pixel) no longer counts as content; thin lines are still found by a second, stricter pass */
          const w=c.width,h=c.height,d=x.getImageData(0,0,w,h).data, rc=new Uint32Array(h), cc=new Uint32Array(w);
          for(let y=0;y<h;y++)for(let xx=0;xx<w;xx++){const q=(y*w+xx)*4;
            if(d[q+3]>10&&(d[q]<245||d[q+1]<245||d[q+2]<245)){ rc[y]++; cc[xx]++; }}
          let t=-1,b=-1,l=-1,r=-1;
          for(const need of [2,1]){
            t=-1;b=-1;l=-1;r=-1;
            for(let y=0;y<h;y++) if(rc[y]>=need){ t=y; break; }
            for(let y=h-1;y>=0;y--) if(rc[y]>=need){ b=y; break; }
            for(let xx=0;xx<w;xx++) if(cc[xx]>=need){ l=xx; break; }
            for(let xx=w-1;xx>=0;xx--) if(cc[xx]>=need){ r=xx; break; }
            if(t>=0&&l>=0) break;
          }
          if(b<0||r<0||t<0||l<0) continue;
          found++; ft=Math.min(ft,t/h); fb=Math.max(fb,(b+1)/h); fl=Math.min(fl,l/w); fr=Math.max(fr,(r+1)/w);
        }finally{ if(c) c.width=c.height=0; if(pg) try{pg.cleanup();}catch(_){} }
      }
    }catch(err){ if(err&&err.name==='CancelError') throw err; setStatus('crop-status','Could not measure: '+friendlyError(err),'err'); return; }
    if(!found){ setStatus('crop-status','The sampled pages look blank — nothing to trim.','err'); return; }
    /* Step 8: the old 45% ceiling is gone (a side may now be trimmed up to 90%, like the box itself) */
    const pad=0.012, pc=v=>Math.max(0,Math.min(MAXSIDE,Math.floor(Math.max(0,v)*1000)/10));
    const to={t:pc(ft-pad),b:pc(1-fb-pad),l:pc(fl-pad),r:pc(1-fr-pad)};
    [['t','b'],['l','r']].forEach(p=>{ const s=to[p[0]]+to[p[1]]; if(s>MAXSIDE){ const f=MAXSIDE/s; to[p[0]]=Math.floor(to[p[0]]*f*10)/10; to[p[1]]=Math.floor(to[p[1]]*f*10)/10; } });
    const cur=sane(), same=['t','r','b','l'].every(k=>Math.abs(cur[k]-to[k])<0.2), sum=to.t+to.r+to.b+to.l;
    if(same){ setStatus('crop-status',sum<0.5?'The content already reaches the page edges — nothing to trim.':'The box already fits the content.','ok'); return; }
    await new Promise(resolve=>animateTo(to,cancelled=>{
      if(cancelled){ setStatus('crop-status',''); resolve(); return; }
      ['t','r','b','l'].forEach(k=>setM(k,to[k])); box();
      setStatus('crop-status','Auto-trimmed from '+found+' sampled page'+(found>1?'s':'')+' — adjust if needed.','ok');
      resolve();
    }));
  });

  withBusy($('crop-go'),'Cropping…',async ()=>{
    if(!file){ setStatus('crop-status','Please choose a PDF first.','err'); return; }
    if(autoTarget){ const t=autoTarget; animTok++; autoTarget=null; ['t','r','b','l'].forEach(k=>setM(k,t[k])); box(); }
    const T=val('t'),R=val('r'),B=val('b'),L=val('l');
    if(T+B>MAXSIDE+0.01||L+R>MAXSIDE+0.01){ setStatus('crop-status','Margins are too large — at least 10% of the page must stay.','err'); return; }
    const EACH=styleEach(); if(EACH) stash();
    if(!EACH&&!(T||R||B||L)){ setStatus('crop-status','Set at least one margin first.','err'); return; }
    const curFile=file;
    const prog=$('crop-progress'); prog.style.display='block'; setStatus('crop-status','Cropping…');
    try{
      const doc=await loadEditable(await curFile.arrayBuffer());
      const pages=doc.getPages(), n=pages.length, scope=$('crop-scope').value;
      const idx=new Set();
      let cropIgnored=[];
      if(scope==='range'){ const det=parseRangesDetailed($('crop-range').value.trim(),n); det.idx.forEach(i=>idx.add(i)); cropIgnored=det.ignored; }
      else pages.forEach((_,i)=>{ if(scope==='all'||(scope==='current'&&i===curPage)||(scope==='odd'&&i%2===0)||(scope==='even'&&i%2===1)) idx.add(i); });
      if(!idx.size){ setStatus('crop-status','No valid pages selected.','err'); return; }
      prog.max=n; prog.value=0; let done=0;
      pages.forEach((pg,i)=>{
        const mi=EACH?perPage[i]:{t:T,r:R,b:B,l:L};
        if(idx.has(i)&&mi&&(mi.t||mi.r||mi.b||mi.l)){
          applyCropToPage(pg,mi); done++;      /* Step 9: shared, tested maths (see the Accuracy check below) */
        }
        prog.value++;
      });
      if(!done){ setStatus('crop-status','No page has a crop yet. Crop at least one page, then try again.','err'); return; }
      const out=await doc.save();
      setStatus('crop-status','Done — '+done+' page(s) cropped'+(EACH?', each with its own crop':'')+(cropIgnored.length?' (ignored: '+cropIgnored.join(', ')+')':'')+'. Note: cropping only hides the outside area — it is still inside the file. Use Redact to remove content for good.','ok');
      download(out,curFile.name.replace(/\.pdf$/i,'')+'-cropped.pdf','application/pdf','crop-status');
    }catch(err){ if(err&&err.name==='CancelError') throw err; setStatus('crop-status','Error: '+friendlyError(err),'err'); }
    finally{ prog.style.display='none'; }
  });
})();



})();
