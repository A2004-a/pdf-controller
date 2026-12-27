/* Tool: Create Fillable Form */
(function(){
if(window.__pdfcMissing) return;
/* ===== Step 5: Create PDF Form (fillable fields, with auto-detect) ===== */
(function(){
  /*FMCORE*/
  function visBox(pg){
    const mb=pg.getMediaBox(),cb=pg.getCropBox();
    const x0=Math.max(mb.x,cb.x),y0=Math.max(mb.y,cb.y),x1=Math.min(mb.x+mb.width,cb.x+cb.width),y1=Math.min(mb.y+mb.height,cb.y+cb.height);
    return (x1-x0>1&&y1-y0>1)?{x:x0,y:y0,width:x1-x0,height:y1-y0}:mb;
  }
  function fmDetect(items,x0,y0,H){
    const out=[],clean=t=>String(t||'').replace(/[:_\s]+$/,'').replace(/^[\s_]+/,'').trim();
    items.forEach(it=>{
      const str=it.str||'';if(!str||!it.width||!it.transform)return;
      const e=it.transform[4],f=it.transform[5],fs=Math.hypot(it.transform[2],it.transform[3])||it.height||10,cw=it.width/str.length;
      const label=(sx)=>{let best=null;items.forEach(o=>{if(o===it||!o.str||!o.str.trim())return;const of=o.transform[5];if(Math.abs(of-f)>3)return;const end=o.transform[4]+o.width;if(end<=sx+1&&(!best||end>best.end))best={end,s:o.str};});
        let l=clean(str.slice(0,Math.max(0,Math.round((sx-e)/cw))));if(l&&!/^_+$/.test(l))return l;return best?clean(best.s):'';};
      let m;const ru=/_{3,}/g;
      while((m=ru.exec(str))){const x=e+cw*m.index,w=Math.max(30,cw*m[0].length),h=Math.max(14,fs+4);
        out.push({type:'text',label:label(x),x:x-x0,y:H-(f-y0)-h+2,w,h});}
      const rc=/[\u2610\u25a1\u274f\u2751]|\[\s\]/g;
      while((m=rc.exec(str))){const x=e+cw*m.index,sz=Math.max(10,Math.min(fs,16));
        out.push({type:'check',label:'',x:x-x0,y:H-(f-y0)-sz+1,w:sz,h:sz});}
    });
    return out;
  }
  async function fmApply(L,bytes,map){
    const doc=await L.PDFDocument.load(bytes,{updateMetadata:false}),form=doc.getForm(),used=new Set(form.getFields().map(f=>f.getName()));
    const bg=L.rgb(0.92,0.95,1),bd=L.rgb(0.55,0.6,0.7);let n=0;
    for(const k of Object.keys(map)){
      checkCompressCancel();
      const pg=doc.getPage(+k-1),cb=visBox(pg);
      for(const it of map[k]){
        let nm=(it.name||'').trim().replace(/[.\s]+/g,'_')||('Field_'+(n+1)),base=nm,i=1;while(used.has(nm))nm=base+'_'+(++i);used.add(nm);
        const r={x:cb.x+it.x,y:cb.y+cb.height-it.y-it.h,width:it.w,height:it.h,backgroundColor:bg,borderColor:bd,borderWidth:1};
        const opts=String(it.opts||'').split(',').map(x=>x.trim()).filter(Boolean);
        let fld;
        if(it.type==='check'){fld=form.createCheckBox(nm);fld.addToPage(pg,r);}
        else if(it.type==='drop'){fld=form.createDropdown(nm);fld.addOptions(opts.length?opts:['Option 1','Option 2']);fld.addToPage(pg,r);}
        else if(it.type==='list'){fld=form.createOptionList(nm);fld.addOptions(opts.length?opts:['Option 1','Option 2']);fld.addToPage(pg,r);}
        else{fld=form.createTextField(nm);if(it.multi)fld.enableMultiline();fld.addToPage(pg,Object.assign({},r,{textColor:L.rgb(0,0,0)}));}
        if(it.req)fld.enableRequired();n++;
      }
    }
    return {bytes:await doc.save(),count:n};
  }
  /*ENDFMCORE*/
  const $=id=>document.getElementById(id);
  let bytes=null,pdf=null,name='',pageNo=1,pages=0,ppp=1,pW=0,pH=0,sel=null,uid=0,cb0={x:0,y:0},loadSeq=0,renderSeq=0,renderTask=null,resizeTimer=0;const map={};
  const stage=$('fm-stage'),cv=$('fm-cv'),cur=()=>(map[pageNo]=map[pageNo]||[]),total=()=>Object.values(map).reduce((a,l)=>a+l.length,0);
  const TL={text:'Text',check:'✓',drop:'▾ Dropdown',list:'☰ List'};
  function ctl(){const t=!!sel;['fm-name','fm-type','fm-opts','fm-multi','fm-req'].forEach(i=>$(i).disabled=!t);$('fm-del').disabled=!t;
    if(sel){$('fm-name').value=sel.name||'';$('fm-type').value=sel.type;$('fm-opts').value=sel.opts||'';$('fm-multi').checked=!!sel.multi;$('fm-req').checked=!!sel.req;}
    $('forms-go').disabled=!total();$('fm-pg').textContent='Page '+pageNo+' / '+pages;$('fm-prev').disabled=!pdf||pageNo<=1;$('fm-next').disabled=!pdf||pageNo>=pages;}
  async function render(){
    if(!pdf)return;
    const seq=++renderSeq;
    if(renderTask){try{renderTask.cancel();}catch(_){}renderTask=null;}
    let pg=null;
    try{
      pg=await pdf.getPage(pageNo);if(seq!==renderSeq)return;
      const b=pg.getViewport({scale:1,rotation:0});pW=b.width;pH=b.height;cb0={x:pg.view[0],y:pg.view[1]};
      const maxW=Math.max(240,Math.min(($('fm-wrap').clientWidth||600)-14,820));ppp=maxW/pW;const dpr=Math.min(2,window.devicePixelRatio||1);
      const vp=pg.getViewport({scale:ppp*dpr,rotation:0});cv.width=vp.width;cv.height=vp.height;cv.style.width=maxW+'px';cv.style.height=pH*ppp+'px';stage.style.width=maxW+'px';stage.style.height=pH*ppp+'px';
      const c=cv.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,cv.width,cv.height);
      const t=pg.render({canvasContext:c,viewport:vp});renderTask=t;
      try{await t.promise;}catch(e){if(e&&e.name==='RenderingCancelledException')return;throw e;}
      if(seq!==renderSeq)return;renderTask=null;draw();ctl();
    }catch(err){if(seq===renderSeq)setStatus('forms-status','Could not draw page '+pageNo+': '+friendlyError(err),'err');}
    finally{if(pg)try{pg.cleanup();}catch(_){}}
  }
  function pos(it,el){el.style.left=it.x*ppp+'px';el.style.top=it.y*ppp+'px';el.style.width=it.w*ppp+'px';el.style.height=it.h*ppp+'px';}
  function draw(){
    stage.querySelectorAll('.ep-item').forEach(e=>e.remove());
    cur().forEach(it=>{
      const el=document.createElement('div');el.className='ep-item'+(it===sel?' sel':'');el.dataset.id=it.id;
      el.style.background='rgba(37,99,235,.14)';el.style.border='1px solid #2563eb';el.style.fontSize=Math.max(9,Math.min(12,it.h*ppp*0.6))+'px';el.style.color='#1e3a8a';el.style.display='flex';el.style.alignItems='center';el.style.justifyContent='center';
      el.textContent=it.type==='text'?(it.name||'Text'):TL[it.type];pos(it,el);
      if(it===sel){const h=document.createElement('div');h.className='ep-h';el.appendChild(h);}
      el.addEventListener('pointerdown',e=>down(e,it,el));stage.appendChild(el);
    });
  }
  function pick(it){sel=it;draw();ctl();}
  function down(e,it,el){
    e.stopPropagation();if(sel!==it){pick(it);el=stage.querySelector('[data-id="'+it.id+'"]');}
    const rs=e.target.classList.contains('ep-h'),sx=e.clientX,sy=e.clientY,o={x:it.x,y:it.y,w:it.w,h:it.h};
    try{el.setPointerCapture&&el.setPointerCapture(e.pointerId);}catch(_){}
    const mv=ev=>{const dx=(ev.clientX-sx)/ppp,dy=(ev.clientY-sy)/ppp;
      if(rs){it.w=Math.max(8,Math.min(pW-o.x,o.w+dx));it.h=Math.max(8,Math.min(pH-o.y,o.h+dy));}else{it.x=Math.max(0,Math.min(pW-it.w,o.x+dx));it.y=Math.max(0,Math.min(pH-it.h,o.y+dy));}pos(it,el);};
    const up=()=>{el.removeEventListener('pointermove',mv);el.removeEventListener('pointerup',up);el.removeEventListener('pointercancel',up);};
    el.addEventListener('pointermove',mv);el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
  }
  stage.addEventListener('pointerdown',e=>{if(e.target===stage||e.target===cv)pick(null);});
  const setOn=on=>{document.querySelectorAll('#fm-tools [data-ft]').forEach(b=>b.disabled=!on);$('fm-auto').disabled=!on;};
  document.querySelectorAll('#fm-tools [data-ft]').forEach(b=>b.onclick=()=>{
    const t=b.dataset.ft,sq=t==='check';const it={id:++uid,type:t,name:'',x:pW*0.1,y:pH*0.1,w:sq?16:Math.min(180,pW*0.5),h:sq?16:(t==='list'?60:22)};
    cur().push(it);pick(it);});
  $('fm-name').addEventListener('input',()=>{if(sel){sel.name=$('fm-name').value;const e=stage.querySelector('[data-id="'+sel.id+'"]');if(e&&sel.type==='text'&&e.firstChild)e.firstChild.nodeValue=sel.name||'Text';}});
  $('fm-type').addEventListener('change',()=>{if(sel){sel.type=$('fm-type').value;draw();}});
  $('fm-opts').addEventListener('input',()=>{if(sel)sel.opts=$('fm-opts').value;});
  $('fm-multi').addEventListener('change',()=>{if(sel)sel.multi=$('fm-multi').checked;});
  $('fm-req').addEventListener('change',()=>{if(sel)sel.req=$('fm-req').checked;});
  $('fm-del').onclick=()=>{if(!sel)return;const l=cur();l.splice(l.indexOf(sel),1);sel=null;draw();ctl();};
  $('fm-prev').onclick=()=>{if(pageNo>1){pageNo--;sel=null;render();}};
  $('fm-next').onclick=()=>{if(pageNo<pages){pageNo++;sel=null;render();}};
  const ov=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
  withBusy($('fm-auto'),'Looking…',async()=>{
    if(!pdf)return;let added=0;const prog=$('forms-progress');prog.style.display='block';prog.max=pages;prog.value=0;setStatus('forms-status','Looking for blanks…');
    try{
      for(let p=1;p<=pages;p++){checkCompressCancel();const pg=await pdf.getPage(p);try{const vw=pg.getViewport({scale:1,rotation:0}),tc=await pg.getTextContent();
        const found=fmDetect(tc.items,pg.view[0],pg.view[1],vw.height),list=(map[p]=map[p]||[]);
        found.forEach(f=>{if(list.some(o=>ov(o,f)))return;list.push({id:++uid,type:f.type,name:f.label,x:f.x,y:f.y,w:f.w,h:f.h});added++;});}finally{try{pg.cleanup();}catch(_){}}prog.value=p;}
      setStatus('forms-status',added?'Found '+added+' field(s). Check them, rename or move any that are off, then create the form.':'No blanks were found in the page text. Add fields by hand with the buttons above.',added?'ok':'');
      draw();ctl();
    }catch(err){if(err&&err.name==='CancelError')throw err;setStatus('forms-status','Could not scan this PDF: '+friendlyError(err),'err');}
    finally{prog.style.display='none';}
  });
  setupDrop('forms-drop','forms-input',async fs=>{
    if(!fs.length)return;const seq=++loadSeq,f=fs[0];
    renderSeq++;if(renderTask){try{renderTask.cancel();}catch(_){}renderTask=null;}
    if(pdf){try{pdf.destroy();}catch(_){}pdf=null;}
    bytes=null;pages=0;sel=null;Object.keys(map).forEach(k=>delete map[k]);setOn(false);ctl();setStatus('forms-status','Reading PDF…');
    try{
      const data=new Uint8Array(await f.arrayBuffer());if(seq!==loadSeq)return;
      await loadEditable(data.slice());if(seq!==loadSeq)return;
      const doc=await pdfjsLib.getDocument({data:data.slice()}).promise;
      if(seq!==loadSeq){try{doc.destroy();}catch(_){}return;}
      bytes=data;name=f.name.replace(/\.pdf$/i,'');pdf=doc;pages=pdf.numPages;pageNo=1;sel=null;
      $('forms-filename').textContent=f.name+' - '+pages+' page(s)';setOn(true);setStatus('forms-status','');await render();
    }catch(err){if(seq!==loadSeq)return;bytes=null;pages=0;if(pdf){try{pdf.destroy();}catch(_){}pdf=null;}$('forms-filename').textContent='';setOn(false);ctl();setStatus('forms-status','Could not read this PDF: '+friendlyError(err),'err');}
  },false,isPdfFile,'forms-status');
  withBusy($('forms-go'),'Creating…',async()=>{
    if(!bytes||!total()){setStatus('forms-status','Add at least one field first.','err');return;}
    const curBytes=bytes,curName=name;
    const prog=$('forms-progress');prog.style.display='block';prog.removeAttribute('value');setStatus('forms-status','Creating form…');
    try{const r=await fmApply(PDFLib,curBytes,map);setStatus('forms-status','Done. '+r.count+' fillable field(s) added.','ok');download(r.bytes,curName+'-form.pdf','application/pdf','forms-status');}
    catch(err){if(err&&err.name==='CancelError')throw err;const m=/encrypt/i.test(String(err&&(err.name||err.message)))?'This PDF is password protected. Unlock it first.':friendlyError(err);setStatus('forms-status','Could not create the form: '+m,'err');}
    finally{prog.style.display='none';}
  });
  window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(pdf&&$('forms').classList.contains('active'))render();},140);});
})();


})();
