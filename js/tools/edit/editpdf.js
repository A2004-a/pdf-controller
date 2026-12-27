/* Tool: Edit PDF */
(function(){
if(window.__pdfcMissing) return;
/* ===== Step 4: Edit PDF (add text, images and boxes you can move and resize) ===== */
(function(){
  /*EPAPPLY*/
  function epVisBox(pg){
    const mb=pg.getMediaBox(), cb=pg.getCropBox();
    const x0=Math.max(mb.x,cb.x), y0=Math.max(mb.y,cb.y), x1=Math.min(mb.x+mb.width,cb.x+cb.width), y1=Math.min(mb.y+mb.height,cb.y+cb.height);
    return (x1-x0>1&&y1-y0>1)?{x:x0,y:y0,width:x1-x0,height:y1-y0}:mb;
  }
  async function epApply(L, bytes, map, canvasText, onProg){
    const doc=await L.PDFDocument.load(bytes,{updateMetadata:false});
    const font=await doc.embedFont(L.StandardFonts.Helvetica),ok=new Set(font.getCharacterSet()),cache={};
    const col=h=>{h=String(h||'#000000').replace('#','');return L.rgb(parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255);};
    let n=0;
    const keys=Object.keys(map);
    for(const k of keys){
      const items=map[k];if(!items.length)continue;
      if(typeof checkCompressCancel==='function') checkCompressCancel();
      const pg=doc.getPage(+k-1),cb=epVisBox(pg),x0=cb.x,y0=cb.y,pw=cb.width,ph=cb.height;
      let rot=((Math.round((pg.getRotation().angle||0)/90)*90)%360+360)%360; if(rot===360) rot=0;
      const sw=rot===90||rot===270,vw=sw?ph:pw,vh=sw?pw:ph;
      const toRaw=(vx,vy)=>{let x=vx,y=vy;if(rot===90){x=pw-vy;y=vx;}else if(rot===180){x=pw-vx;y=ph-vy;}else if(rot===270){x=vy;y=ph-vx;}return {x:x0+x,y:y0+y};};
      const rotOpt=rot?{rotate:L.degrees(rot)}:{};
      for(const it of items){
        const pt=toRaw(it.x,vh-it.y-it.h);n++;
        if(it.type==='box'){
          if(it.fill)pg.drawRectangle(Object.assign({x:pt.x,y:pt.y,width:it.w,height:it.h,color:col(it.color)},rotOpt));
          else pg.drawRectangle(Object.assign({x:pt.x,y:pt.y,width:it.w,height:it.h,borderColor:col(it.color),borderWidth:1.5},rotOpt));
        }else if(it.type==='img'){
          if(!cache[it.id])cache[it.id]=it.jpg?await doc.embedJpg(it.bytes):await doc.embedPng(it.bytes);
          pg.drawImage(cache[it.id],Object.assign({x:pt.x,y:pt.y,width:it.w,height:it.h},rotOpt));
        }else if(it.type==='text'){
          const txt=String(it.text||'').replace(/\r\n?/g,'\n').replace(/\t/g,'    ');if(!txt.trim())continue;
          const sz=it.size;let plain=true;for(const c of txt){if(c!=='\n'&&!ok.has(c.codePointAt(0))&&!/\s/.test(c)){plain=false;break;}}
          if(!plain&&canvasText){const png=await doc.embedPng(await canvasText(it));pg.drawImage(png,Object.assign({x:pt.x,y:pt.y,width:it.w,height:it.h},rotOpt));continue;}
          const lines=[];
          for(const para of txt.split('\n')){let cur='';for(const w of para.split(' ')){const t=cur?cur+' '+w:w;if(font.widthOfTextAtSize(t,sz)<=it.w||!cur)cur=t;else{lines.push(cur);cur=w;}}lines.push(cur);}
          lines.forEach((ln,i)=>{if(ln){const lp=toRaw(it.x,vh-(it.y+sz*1.2*i+sz*0.95));pg.drawText(ln,Object.assign({x:lp.x,y:lp.y,size:sz,font,color:col(it.color)},rotOpt));}});
        }
        if(onProg) onProg(n);
      }
    }
    return {bytes:await doc.save(),count:n};
  }
  /*ENDEPAPPLY*/
  const $=id=>document.getElementById(id);
  let bytes=null,pdf=null,name='',pageNo=1,pages=0,ppp=1,pW=0,pH=0,sel=null,uid=0,editing=false,loadSeq=0,renderSeq=0,renderTask=null,resizeTimer=0;const map={};
  const revokeMap=()=>{Object.keys(map).forEach(k=>{(map[k]||[]).forEach(it=>{if(it.url)try{URL.revokeObjectURL(it.url);}catch(_){}});delete map[k];});};
  const stage=$('ep-stage'),cv=$('ep-cv'),cur=()=>(map[pageNo]=map[pageNo]||[]);
  const total=()=>Object.values(map).reduce((a,l)=>a+l.length,0);
  function sync(){$('editpdf-go').disabled=!total();$('ep-del').disabled=!sel;$('ep-pg').textContent='Page '+pageNo+' / '+pages;$('ep-prev').disabled=!pdf||pageNo<=1;$('ep-next').disabled=!pdf||pageNo>=pages;}
  function setOn(on){['ep-add-text','ep-add-box','ep-img'].forEach(i=>$(i).disabled=!on);}
  async function render(){
    if(!pdf) return;
    const seq=++renderSeq;
    if(renderTask){try{renderTask.cancel();}catch(_){} renderTask=null;}
    let pg=null;
    try{
      pg=await pdf.getPage(pageNo);if(seq!==renderSeq)return;
      const b=pg.getViewport({scale:1});pW=b.width;pH=b.height;
      const maxW=Math.max(240,Math.min(($('ep-wrap').clientWidth||600)-14,820));ppp=maxW/pW;const dpr=Math.min(2,window.devicePixelRatio||1);
      const vp=pg.getViewport({scale:ppp*dpr});cv.width=vp.width;cv.height=vp.height;cv.style.width=maxW+'px';cv.style.height=(pH*ppp)+'px';
      stage.style.width=maxW+'px';stage.style.height=(pH*ppp)+'px';
      const c=cv.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,cv.width,cv.height);
      const t=pg.render({canvasContext:c,viewport:vp});renderTask=t;
      try{await t.promise;}catch(e){if(e&&e.name==='RenderingCancelledException')return;throw e;}
      if(seq!==renderSeq)return;renderTask=null;
      editing=false;draw();sync();
    }catch(err){if(seq===renderSeq)setStatus('editpdf-status','Could not draw page '+pageNo+': '+friendlyError(err),'err');}
    finally{if(pg)try{pg.cleanup();}catch(_){}}
  }
  function style(it,el){
    el.style.left=it.x*ppp+'px';el.style.top=it.y*ppp+'px';el.style.width=it.w*ppp+'px';el.style.height=it.h*ppp+'px';
    if(it.type==='text'){el.style.fontSize=it.size*ppp+'px';el.style.color=it.color;}
    if(it.type==='box'){el.style.background=it.fill?it.color:'transparent';el.style.border=it.fill?'0':(1.5*ppp)+'px solid '+it.color;}
  }
  function draw(){
    editing=false;
    stage.querySelectorAll('.ep-item').forEach(e=>e.remove());
    cur().forEach(it=>{
      const el=document.createElement('div');el.className='ep-item'+(it===sel?' sel':'');el.dataset.id=it.id;
      let txEl=null;
      if(it.type==='text'){txEl=document.createElement('span');txEl.style.cssText='display:block;width:100%;height:100%;outline:none;white-space:pre-wrap';txEl.textContent=it.text;el.appendChild(txEl);}
      if(it.type==='img'){const im=document.createElement('img');im.src=it.url;el.appendChild(im);}
      style(it,el);
      if(it===sel){const h=document.createElement('div');h.className='ep-h';el.appendChild(h);}
      el.addEventListener('pointerdown',e=>down(e,it,el));
      if(it.type==='text'&&txEl){
        el.addEventListener('dblclick',()=>{sel=it;editing=true;txEl.contentEditable='plaintext-only';if(txEl.contentEditable!=='plaintext-only')txEl.contentEditable='true';txEl.style.cursor='text';txEl.focus();});
        txEl.addEventListener('input',()=>{it.text=txEl.innerText;});
        txEl.addEventListener('blur',()=>{if(editing){editing=false;it.text=txEl.innerText;txEl.contentEditable='false';txEl.style.cursor='move';}});
      }
      stage.appendChild(el);
    });
  }
  function pick(it){sel=it;if(it){if(it.type==='text'){$('ep-size').value=it.size;}if(it.type!=='img'){$('ep-color').value=it.color;}if(it.type==='box')$('ep-fill').checked=it.fill;}draw();sync();}
  function down(e,it,el){
    if(editing&&sel===it)return;e.stopPropagation();
    if(sel!==it){pick(it);el=stage.querySelector('[data-id="'+it.id+'"]');}
    const rs=e.target.classList.contains('ep-h'),sx=e.clientX,sy=e.clientY,o={x:it.x,y:it.y,w:it.w,h:it.h};
    try{el.setPointerCapture&&el.setPointerCapture(e.pointerId);}catch(_){}
    const mv=ev=>{const dx=(ev.clientX-sx)/ppp,dy=(ev.clientY-sy)/ppp;
      if(rs){it.w=Math.max(10,Math.min(pW-o.x,o.w+dx));it.h=Math.max(10,Math.min(pH-o.y,o.h+dy));}
      else{it.x=Math.max(0,Math.min(pW-it.w,o.x+dx));it.y=Math.max(0,Math.min(pH-it.h,o.y+dy));}
      style(it,el);};
    const up=()=>{el.removeEventListener('pointermove',mv);el.removeEventListener('pointerup',up);el.removeEventListener('pointercancel',up);};
    el.addEventListener('pointermove',mv);el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
  }
  stage.addEventListener('pointerdown',e=>{if(e.target===stage||e.target===cv)pick(null);});
  function add(it){it.id=++uid;cur().push(it);pick(it);}
  $('ep-add-text').onclick=()=>add({type:'text',text:'Your text',x:pW*0.1,y:pH*0.1,w:Math.min(220,pW*0.6),h:40,size:+$('ep-size').value||16,color:$('ep-color').value});
  $('ep-add-box').onclick=()=>add({type:'box',x:pW*0.1,y:pH*0.2,w:pW*0.3,h:pH*0.06,color:$('ep-color').value,fill:$('ep-fill').checked});
  $('ep-img').addEventListener('change',async e=>{
    const f=e.target.files[0];e.target.value='';if(!f||!pdf)return;
    let url0=null,c=null;
    try{
      url0=URL.createObjectURL(f);const im=new Image();await new Promise((r,j)=>{im.onload=r;im.onerror=()=>j(new Error('Could not read this image.'));im.src=url0;});
      if(!(im.naturalWidth>0&&im.naturalHeight>0))throw new Error('This image has no visible size.');
      let b,jpg=false,url=url0;
      if(f.type==='image/jpeg'){b=new Uint8Array(await f.arrayBuffer());jpg=true;url0=null;}
      else{c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);const bl=await new Promise(r=>c.toBlob(r,'image/png'));if(!bl)throw new Error('Could not prepare this image.');b=new Uint8Array(await bl.arrayBuffer());url=URL.createObjectURL(bl);}
      const w=Math.min(pW*0.4,im.naturalWidth),h=w*im.naturalHeight/im.naturalWidth;
      add({type:'img',bytes:b,jpg,url,x:pW*0.1,y:pH*0.1,w,h});
    }catch(err){setStatus('editpdf-status',friendlyError(err),'err');}
    finally{if(c)c.width=c.height=0;if(url0)try{URL.revokeObjectURL(url0);}catch(_){}}
  });
  $('ep-del').onclick=()=>{if(!sel)return;if(sel.url)try{URL.revokeObjectURL(sel.url);}catch(_){}const l=cur();l.splice(l.indexOf(sel),1);sel=null;draw();sync();};
  document.addEventListener('keydown',e=>{if((e.key==='Delete'||e.key==='Backspace')&&sel&&!editing&&$('editpdf').classList.contains('active')&&!/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName)){e.preventDefault();$('ep-del').click();}});
  $('ep-size').addEventListener('input',()=>{if(sel&&sel.type==='text'){sel.size=Math.max(4,+$('ep-size').value||16);draw();}});
  $('ep-color').addEventListener('input',()=>{if(sel&&sel.type!=='img'){sel.color=$('ep-color').value;draw();}});
  $('ep-fill').addEventListener('change',()=>{if(sel&&sel.type==='box'){sel.fill=$('ep-fill').checked;draw();}});
  $('ep-prev').onclick=()=>{if(pageNo>1){pageNo--;sel=null;render();}};
  $('ep-next').onclick=()=>{if(pageNo<pages){pageNo++;sel=null;render();}};
  setupDrop('editpdf-drop','editpdf-input',async fs=>{
    if(!fs.length)return;const seq=++loadSeq,f=fs[0];
    renderSeq++;if(renderTask){try{renderTask.cancel();}catch(_){}renderTask=null;}
    if(pdf){try{pdf.destroy();}catch(_){}pdf=null;}
    revokeMap();bytes=null;pages=0;sel=null;setOn(false);sync();setStatus('editpdf-status','Reading PDF…');
    try{
      const data=new Uint8Array(await f.arrayBuffer());if(seq!==loadSeq)return;
      await loadEditable(data.slice());if(seq!==loadSeq)return;
      const doc=await pdfjsLib.getDocument({data:data.slice()}).promise;
      if(seq!==loadSeq){try{doc.destroy();}catch(_){}return;}
      bytes=data;name=f.name.replace(/\.pdf$/i,'');pdf=doc;pages=pdf.numPages;pageNo=1;sel=null;
      $('editpdf-filename').textContent=f.name+' - '+pages+' page(s)';setOn(true);setStatus('editpdf-status','');await render();
    }catch(err){if(seq!==loadSeq)return;bytes=null;pages=0;if(pdf){try{pdf.destroy();}catch(_){}pdf=null;}$('editpdf-filename').textContent='';setOn(false);sync();setStatus('editpdf-status','Could not read this PDF: '+friendlyError(err),'err');}
  },false,isPdfFile,'editpdf-status');
  const canvasText=async it=>{const sc=3,c=document.createElement('canvas');try{c.width=Math.max(1,Math.ceil(it.w*sc));c.height=Math.max(1,Math.ceil(it.h*sc));const x=c.getContext('2d');x.fillStyle=it.color;x.font=(it.size*sc)+'px sans-serif';x.textBaseline='alphabetic';
    let i=0;for(const para of String(it.text).replace(/\r\n?/g,'\n').split('\n')){let line='';for(const w of para.split(' ')){const t=line?line+' '+w:w;if(x.measureText(t).width<=c.width||!line)line=t;else{x.fillText(line,0,(it.size*1.2*i+it.size*0.95)*sc);i++;line=w;}}x.fillText(line,0,(it.size*1.2*i+it.size*0.95)*sc);i++;}
    const bl=await new Promise(r=>c.toBlob(r,'image/png'));if(!bl)throw new Error('Could not draw text.');return new Uint8Array(await bl.arrayBuffer());}finally{c.width=c.height=0;}};
  withBusy($('editpdf-go'),'Applying…',async()=>{
    const tot=total();
    if(!bytes||!tot){setStatus('editpdf-status','Add something to a page first.','err');return;}
    const curBytes=bytes,curName=name;
    const prog=$('editpdf-progress');prog.style.display='block';prog.max=tot;prog.value=0;setStatus('editpdf-status','Applying…');
    try{
      const r=await epApply(PDFLib,curBytes,map,canvasText,v=>{prog.value=v;});
      setStatus('editpdf-status','Done. '+r.count+' item(s) added.','ok');
      download(r.bytes,curName+'-edited.pdf','application/pdf','editpdf-status');
    }catch(err){
      if(err&&err.name==='CancelError')throw err;
      const m=/encrypt/i.test(String(err&&(err.name||err.message)))?'This PDF is password protected. Unlock it first.':friendlyError(err);
      setStatus('editpdf-status','Could not edit this PDF: '+m,'err');
    }finally{prog.style.display='none';}
  });
  window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(pdf&&$('editpdf').classList.contains('active'))render();},140);});
})();


})();
