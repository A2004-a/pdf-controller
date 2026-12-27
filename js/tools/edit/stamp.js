/* Tool: Add Stamp */
(function(){
if(window.__pdfcMissing) return;
/* ===== Step 16: Add Stamp (Acrobat "Add a stamp"): ready-made, custom text or picture stamps with a click-to-place preview ===== */
(function(){
  const $=id=>document.getElementById(id);
  if(!$('stamp')||!window.PDFLib) return;
  let file=null, n=0, pdoc=null, cur=1, rtoken=0, rtask=null, loadSeq=0, imgSeq=0, userImg=null, pv={vw:595,vh:842}, place={fx:0.8,fy:0.15}, pending=0;
  function visBox(p){
    const mb=p.getMediaBox(), cb=p.getCropBox();
    const x0=Math.max(mb.x,cb.x), y0=Math.max(mb.y,cb.y), x1=Math.min(mb.x+mb.width,cb.x+cb.width), y1=Math.min(mb.y+mb.height,cb.y+cb.height);
    return (x1-x0>1&&y1-y0>1)?{x:x0,y:y0,width:x1-x0,height:y1-y0}:mb;
  }
  const pad2=v=>String(v).padStart(2,'0');
  const stamp=()=>{ const d=new Date(); return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate())+' '+pad2(d.getHours())+':'+pad2(d.getMinutes()); };
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function caption(){
    const nm=$('stp-name').value.trim(), dt=$('stp-dt').checked, parts=[];
    if(nm) parts.push('By '+nm); if(dt) parts.push(stamp());
    return parts.join('  ');
  }
  /* Draws the stamp on a canvas. Returns null when there is nothing to draw yet (picture chosen but not loaded). */
  function buildStamp(){
    const kind=$('stp-kind').value, color=$('stp-color').value, box=$('stp-box').checked, cap=caption();
    const FONT='Arial, Helvetica, sans-serif', M=new (window.OffscreenCanvas||function(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;})(10,10).getContext('2d');
    let main=null, mw=0, mh=0, text='';
    if(kind==='__image'){ if(!userImg) return null; mw=userImg.w; mh=userImg.h; }
    else{
      text=((kind==='__custom'?$('stp-custom').value.trim():kind)||' ').toUpperCase();
      M.font='bold 120px '+FONT; mw=Math.ceil(M.measureText(text).width); mh=120;
    }
    const pad=kind==='__image'?0:(box?54:20), capH=cap?56:0, gap=cap?14:0;
    let capW=0; if(cap){ M.font='bold 40px '+FONT; capW=Math.ceil(M.measureText(cap).width); }
    const W=Math.max(mw+pad*2, capW+(kind==='__image'?0:pad*2)), H=(kind==='__image'?0:pad*2)+mh+gap+capH;
    const c=document.createElement('canvas'); c.width=W; c.height=H; const g=c.getContext('2d');
    g.textAlign='center'; g.textBaseline='alphabetic';
    if(kind==='__image'){
      g.drawImage(userImg.canvas,(W-mw)/2,0,mw,mh);
    }else{
      g.fillStyle=color; g.strokeStyle=color; g.font='bold 120px '+FONT;
      g.fillText(text,W/2,pad+mh*0.82);
      if(box){
        const rr=(x,y,w,h,r)=>{g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();};
        g.lineWidth=12; rr(8,8,W-16,H-16,28); g.stroke();
        g.lineWidth=4; rr(26,26,W-52,H-52,16); g.stroke();
      }
    }
    if(cap){ g.fillStyle=kind==='__image'?'#222':color; g.font='bold 40px '+FONT; g.fillText(cap,W/2,(kind==='__image'?0:pad)+mh+gap+40); }
    return {canvas:c,w:W,h:H,aspect:H/W};
  }
  /* centre of the stamp in visible-page points, measured from the top-left, for the chosen position */
  function centerFor(pos,vw,vh,sw,sh,theta){
    const a=Math.abs(theta*Math.PI/180), bw=sw*Math.cos(a)+sh*Math.sin(a), bh=sw*Math.sin(a)+sh*Math.cos(a), m=0.03*Math.min(vw,vh);
    let cx,cy;
    if(pos==='free'){ cx=place.fx*vw; cy=place.fy*vh; cx=bw>=vw?vw/2:clamp(cx,bw/2,vw-bw/2); cy=bh>=vh?vh/2:clamp(cy,bh/2,vh-bh/2); return [cx,cy]; }
    const h=pos[1], v=pos[0];
    cx=h==='l'?m+bw/2:h==='r'?vw-m-bw/2:vw/2; cy=v==='t'?m+bh/2:v==='b'?vh-m-bh/2:vh/2;
    return [cx,cy];
  }
  const theta=()=>-(+$('stp-rot').value);   /* slider is clockwise; PDF/pdf-lib angle is counter-clockwise */
  const sizePct=()=>+$('stp-size').value;
  function pickedPages(){
    const m=$('stp-pages').value;
    if(m==='all') return Array.from({length:n},(_,i)=>i);
    if(m==='odd') return Array.from({length:n},(_,i)=>i).filter(i=>i%2===0);
    if(m==='even') return Array.from({length:n},(_,i)=>i).filter(i=>i%2===1);
    if(m==='notfirst') return Array.from({length:Math.max(0,n-1)},(_,i)=>i+1);
    if(m==='this') return [cur-1];
    if(m==='first') return [0];
    if(m==='last') return [n-1];
    return parseRanges($('stp-range').value.trim(),n);
  }
  function updateHint(){
    const h=$('stamp-hint'); if(!file){h.textContent='';return;}
    const k=$('stp-kind').value;
    if(k==='__image'&&!userImg){ h.textContent='Choose a picture for the stamp.'; h.className='hint'; return; }
    if(k==='__custom'&&!$('stp-custom').value.trim()){ h.textContent='Type the text for your stamp.'; h.className='hint'; return; }
    if($('stp-pages').value==='range'&&!$('stp-range').value.trim()){ h.textContent='Type which pages to stamp, like 1-3, 5, 8-end. This PDF has '+n+' pages.'; h.className='hint'; return; }
    const idx=pickedPages();
    if(!idx.length){ h.textContent='No valid pages. This PDF has '+n+' pages.'; h.className='hint err'; return; }
    h.textContent='Will stamp '+idx.length+' page'+(idx.length>1?'s':'')+'. Tip: tap or click the preview to place the stamp anywhere.'; h.className='hint ok';
  }
  function updateGo(){ const k=$('stp-kind').value; $('stamp-go').disabled=!file||(k==='__image'&&!userImg)||(k==='__custom'&&!$('stp-custom').value.trim()); }
  function paintStamp(){
    const img=$('stp-img'), s=buildStamp();
    if(!s){ img.removeAttribute('src'); img.style.display='none'; return; }
    img.style.display=''; img.src=s.canvas.toDataURL('image/png');
    const sw=sizePct()/100*pv.vw, sh=sw*s.aspect, [cx,cy]=centerFor($('stp-pos').value,pv.vw,pv.vh,sw,sh,theta());
    img.style.width=(sw/pv.vw*100)+'%'; img.style.left=((cx-sw/2)/pv.vw*100)+'%'; img.style.top=((cy-sh/2)/pv.vh*100)+'%';
    img.style.transform='rotate('+(-theta())+'deg)'; img.style.opacity=$('stp-op').value/100;
  }
  async function showPage(p){
    if(!pdoc) return; cur=clamp(p,1,n); $('stp-pg').value=cur; const my=++rtoken;
    if(rtask){ try{rtask.cancel();}catch(_){} rtask=null; }
    let page=null;
    try{
      page=await pdoc.getPage(cur); if(my!==rtoken) return;
      const v1=page.getViewport({scale:1}); pv={vw:v1.width,vh:v1.height};
      const sc=Math.min(2,640/v1.width), v=page.getViewport({scale:sc}), c=$('stp-base');
      c.width=Math.floor(v.width); c.height=Math.floor(v.height); const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height);
      const t=page.render({canvasContext:x,viewport:v}); rtask=t;
      try{ await t.promise; }catch(e){ if(e&&e.name==='RenderingCancelledException') return; throw e; }
      if(my!==rtoken) return;
      rtask=null; c.style.width=Math.min(v.width/sc*1.0,460)+'px'; paintStamp();
    }catch(e){ if(my===rtoken) setStatus('stamp-status','Could not draw page '+cur+': '+friendlyError(e),'err'); }
    finally{ if(page) try{page.cleanup();}catch(_){} }
  }
  function syncUi(){
    const k=$('stp-kind').value;
    $('stp-customrow').hidden=k!=='__custom'; $('stp-imgrow').hidden=k!=='__image'; $('stp-range').hidden=$('stp-pages').value!=='range';
    $('stp-sizev').textContent=$('stp-size').value+'%'; $('stp-rotv').textContent=$('stp-rot').value+'\u00b0'; $('stp-opv').textContent=$('stp-op').value+'%';
    $('stp-color').disabled=k==='__image'; $('stp-box').disabled=k==='__image';
    updateGo(); updateHint(); paintStamp();
  }
  ['stp-kind','stp-custom','stp-color','stp-box','stp-dt','stp-name','stp-size','stp-rot','stp-op','stp-pos','stp-pages','stp-range'].forEach(id=>{
    $(id).addEventListener('input',syncUi); $(id).addEventListener('change',syncUi);
  });
  $('stp-pp').onclick=()=>showPage(cur-1); $('stp-pn').onclick=()=>showPage(cur+1);
  $('stp-pg').addEventListener('change',()=>showPage(+$('stp-pg').value||1));
  /* click / drag to place */
  (function(){
    const pg=$('stp-page'); let dragId=null;
    const move=e=>{ const r=pg.getBoundingClientRect(); if(!(r.width>0&&r.height>0)) return; place.fx=clamp((e.clientX-r.left)/r.width,0,1); place.fy=clamp((e.clientY-r.top)/r.height,0,1); $('stp-pos').value='free'; paintStamp(); };
    pg.addEventListener('pointerdown',e=>{ if(dragId!==null) return; dragId=e.pointerId; try{pg.setPointerCapture(e.pointerId);}catch(_){} move(e); });
    pg.addEventListener('pointermove',e=>{ if(e.pointerId===dragId&&e.pointerType!=='touch') move(e); });
    const end=e=>{ if(e.pointerId===dragId) dragId=null; };
    pg.addEventListener('pointerup',end); pg.addEventListener('pointercancel',end);
  })();
  $('stp-imgfile').addEventListener('change',async()=>{
    const f=$('stp-imgfile').files[0], my=++imgSeq; userImg=null; if(!f){ syncUi(); return; }
    let bmp=null;
    try{
      bmp=await createImageBitmap(f); if(my!==imgSeq) return;
      const k=Math.min(1,1400/Math.max(bmp.width,bmp.height)), w=Math.max(1,Math.round(bmp.width*k)), h=Math.max(1,Math.round(bmp.height*k));
      const c=document.createElement('canvas'); c.width=w; c.height=h; c.getContext('2d').drawImage(bmp,0,0,w,h); userImg={canvas:c,w,h};
    }catch(e){ if(my===imgSeq) setStatus('stamp-status','Could not read that picture. Use a PNG, JPG or WebP.','err'); }
    finally{ if(bmp&&bmp.close) try{bmp.close();}catch(_){} }
    if(my===imgSeq) syncUi();
  });
  setupDrop('stamp-drop','stamp-input',async files=>{
    if(!files.length) return;
    const seq=++loadSeq, f=files[0];
    if(rtask){ try{rtask.cancel();}catch(_){} rtask=null; }
    if(pdoc){ try{pdoc.destroy();}catch(_){} pdoc=null; }
    file=f; n=0; $('stamp-go').disabled=true; $('stp-stage').hidden=true; $('stp-empty').hidden=false; $('stamp-filename').textContent=f.name; setStatus('stamp-status','Reading PDF…');
    try{
      const doc=await pdfjsLib.getDocument({data:new Uint8Array(await f.arrayBuffer())}).promise;
      if(seq!==loadSeq){ try{doc.destroy();}catch(_){} return; }
      pdoc=doc; n=pdoc.numPages;
      $('stamp-filename').textContent=f.name+' \u2014 '+n+' page(s)'; $('stp-pg').max=n; $('stp-pt').textContent='/ '+n;
      $('stp-stage').hidden=false; $('stp-empty').hidden=true; setStatus('stamp-status','');
      await showPage(1); syncUi();
    }catch(err){
      if(seq!==loadSeq) return;
      file=null; pdoc=null; n=0; $('stamp-filename').textContent='';
      const pw=err&&(err.name==='PasswordException'||/password/i.test(err.message||''));
      setStatus('stamp-status',pw?'This PDF is password-protected. Remove the password with the Unlock tool first.':'Could not read this PDF: '+friendlyError(err),'err'); updateGo(); updateHint();
    }
  },false,isPdfFile,'stamp-status');
  withBusy($('stamp-go'),'Stamping…',async()=>{
    if(!file){ setStatus('stamp-status','Please choose a PDF first.','err'); return; }
    if($('stp-kind').value==='__custom'&&!$('stp-custom').value.trim()){ setStatus('stamp-status','Type the stamp text first.','err'); return; }
    const s=buildStamp(); if(!s){ setStatus('stamp-status','Choose a picture for the stamp first.','err'); return; }
    if($('stp-pages').value==='range'&&!$('stp-range').value.trim()){ setStatus('stamp-status','Type which pages to stamp.','err'); return; }
    const idx=pickedPages(); if(!idx.length){ setStatus('stamp-status','No valid pages in that range.','err'); return; }
    const curFile=file;
    const prog=$('stamp-progress'); prog.style.display='block'; prog.max=idx.length; prog.value=0;
    try{
      let doc; try{ doc=await PDFLib.PDFDocument.load(await curFile.arrayBuffer(),{updateMetadata:false}); }
      catch(e){ if(/encrypt/i.test(e&&e.message||'')){ setStatus('stamp-status','This PDF is password-protected. Remove the password with the Unlock tool first.','err'); return; } throw e; }
      const blob=await new Promise(r=>s.canvas.toBlob(r,'image/png'));
      if(!blob) throw new Error('Could not prepare the stamp image.');
      const png=await doc.embedPng(new Uint8Array(await blob.arrayBuffer()));
      const th=theta(), op=$('stp-op').value/100, pos=$('stp-pos').value, size=sizePct();
      for(let k=0;k<idx.length;k++){
        checkCompressCancel();
        const i=idx[k], pg=doc.getPage(i), cb=visBox(pg);
        let r=((Math.round((pg.getRotation().angle||0)/90)*90)%360+360)%360; if(r===360) r=0;
        const cw=cb.width, ch=cb.height, odd=(r%180)!==0;
        const vw=odd?ch:cw, vh=odd?cw:ch, sw=size/100*vw, sh=sw*s.aspect;
        const [cu,cvTop]=centerFor(pos,vw,vh,sw,sh,th), cv=vh-cvTop; let x,y;
        if(r===0){x=cu;y=cv;} else if(r===90){x=cw-cv;y=cu;} else if(r===180){x=cw-cu;y=ch-cv;} else {x=cv;y=ch-cu;}
        x+=cb.x; y+=cb.y; const phi=th+r, rad=phi*Math.PI/180;
        pg.drawImage(png,{x:x-(sw/2*Math.cos(rad)-sh/2*Math.sin(rad)),y:y-(sw/2*Math.sin(rad)+sh/2*Math.cos(rad)),width:sw,height:sh,rotate:PDFLib.degrees(phi),opacity:op});
        prog.value++;
        if((k+1)%10===0) await new Promise(r2=>setTimeout(r2,0));
      }
      const out=await doc.save();
      setStatus('stamp-status','Done. Stamped '+idx.length+' page(s).','ok');
      download(out,curFile.name.replace(/\.pdf$/i,'')+'-stamped.pdf','application/pdf','stamp-status');
    }catch(err){ if(err&&err.name==='CancelError') throw err; setStatus('stamp-status','Error: '+friendlyError(err),'err'); }
    finally{ s.canvas.width=s.canvas.height=0; prog.style.display='none'; }
  });
  syncUi();
})();


})();
