/* Tool: Annotate PDF */
(function(){
if(window.__pdfcMissing) return;
// ===== Step 4: Annotate =====
(function(){
  const $=id=>document.getElementById(id);
  let file=null,pdf=null,n=0,cur=0,tool='hl',ann=[],dims=[],tmp=null,busy=false,pendingShow=null,redoStack=[],loadSeq=0,dragId=null;
  $('an-prev').disabled=true;$('an-next').disabled=true;
  function visBox(p){
    const mb=p.getMediaBox(),cb=p.getCropBox();
    const x0=Math.max(mb.x,cb.x),y0=Math.max(mb.y,cb.y),x1=Math.min(mb.x+mb.width,cb.x+cb.width),y1=Math.min(mb.y+mb.height,cb.y+cb.height);
    return (x1-x0>1&&y1-y0>1)?{x:x0,y:y0,width:x1-x0,height:y1-y0}:mb;
  }
  const rgbOf=h=>PDFLib.rgb(parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255);
  const ov=$('an-ov'),pg=$('an-pg'),txt=$('an-txt');
  const wv=()=>Math.max(1,parseFloat($('an-w').value)||2), sv=()=>Math.max(6,parseFloat($('an-s').value)||14);

  $('an-tools').addEventListener('click',e=>{
    const b=e.target.closest('button[data-t]'); if(!b) return;
    tool=b.dataset.t; [...$('an-tools').children].forEach(x=>x.classList.toggle('on',x===b));
    if(tool==='hl'&&$('an-color').value.toLowerCase()==='#ff0000') $('an-color').value='#ffe600';
    commitText();
  });

  function draw(ctx,a,W,H,k){
    ctx.save(); ctx.strokeStyle=a.c; ctx.fillStyle=a.c; ctx.lineWidth=(a.w||2)*k; ctx.lineCap='round'; ctx.lineJoin='round';
    const X=v=>v*W,Y=v=>v*H;
    if(a.t==='hl'){ ctx.globalAlpha=.35; ctx.fillRect(X(Math.min(a.x1,a.x2)),Y(Math.min(a.y1,a.y2)),Math.abs(X(a.x2-a.x1)),Math.abs(Y(a.y2-a.y1))); }
    else if(a.t==='rect'){ ctx.strokeRect(X(Math.min(a.x1,a.x2)),Y(Math.min(a.y1,a.y2)),Math.abs(X(a.x2-a.x1)),Math.abs(Y(a.y2-a.y1))); }
    else if(a.t==='ellipse'){ ctx.beginPath(); ctx.ellipse(X((a.x1+a.x2)/2),Y((a.y1+a.y2)/2),Math.abs(X(a.x2-a.x1))/2,Math.abs(Y(a.y2-a.y1))/2,0,0,Math.PI*2); ctx.stroke(); }
    else if(a.t==='line'){ ctx.beginPath(); ctx.moveTo(X(a.x1),Y(a.y1)); ctx.lineTo(X(a.x2),Y(a.y2)); ctx.stroke(); }
    else if(a.t==='pen'){ ctx.beginPath(); a.pts.forEach((q,i)=>i?ctx.lineTo(X(q[0]),Y(q[1])):ctx.moveTo(X(q[0]),Y(q[1]))); if(a.pts.length===1) ctx.lineTo(X(a.pts[0][0])+.1,Y(a.pts[0][1])); ctx.stroke(); }
    else if(a.t==='text'){ ctx.font=(a.s*k)+'px Helvetica, Arial, sans-serif'; ctx.textBaseline='top'; ctx.fillText(a.txt,X(a.x),Y(a.y)); }
    ctx.restore();
  }
  function redraw(){
    const d=dims[cur]; if(!d) return; const c=ov.getContext('2d'); c.clearRect(0,0,ov.width,ov.height);
    const k=ov.width/d.vw; (ann[cur]||[]).forEach(a=>draw(c,a,ov.width,ov.height,k)); if(tmp) draw(c,tmp,ov.width,ov.height,k);
  }
  async function show(i){
    if(!pdf) return;
    if(busy){ pendingShow=i; return; } busy=true; commitText();
    let page=null;
    try{
      cur=Math.max(0,Math.min(n-1,i));
      page=await pdf.getPage(cur+1); const v1=page.getViewport({scale:1}), sc=Math.min(2,900/v1.width), v=page.getViewport({scale:sc});
      dims[cur]={vw:v1.width,vh:v1.height};
      pg.width=ov.width=v.width; pg.height=ov.height=v.height;
      await page.render({canvasContext:pg.getContext('2d'),viewport:v}).promise;
      $('an-pg-label').textContent='Page '+(cur+1)+' / '+n;
      $('an-prev').disabled=cur<=0; $('an-next').disabled=cur>=n-1;
      redraw();
    }catch(err){ setStatus('an-status','Could not draw page '+(cur+1)+': '+friendlyError(err),'err'); }
    finally{ if(page) try{page.cleanup();}catch(_){} busy=false; if(pendingShow!==null){ const t=pendingShow; pendingShow=null; show(t); } }
  }
  $('an-prev').onclick=()=>{ if(pdf) show(cur-1); }; $('an-next').onclick=()=>{ if(pdf) show(cur+1); };
  const undo=()=>{ const a=(ann[cur]||[]).pop(); if(a){ (redoStack[cur]=redoStack[cur]||[]).push(a); } redraw(); };
  const redo=()=>{ const a=(redoStack[cur]||[]).pop(); if(a){ (ann[cur]=ann[cur]||[]).push(a); } redraw(); };
  $('an-undo').onclick=undo; $('an-redo').onclick=redo;
  $('an-clear').onclick=()=>{ const prev=ann[cur]||[]; if(!prev.length) return; redoStack[cur]=prev.slice().reverse(); ann[cur]=[]; redraw(); setStatus('an-status','Cleared '+prev.length+' mark(s) on this page. Use Undo to restore.'); };
  document.addEventListener('keydown',e=>{
    const panel=$('annotate'), t=e.target&&e.target.tagName;
    if(!panel||!panel.classList.contains('active')||t==='INPUT'||t==='TEXTAREA'||t==='SELECT') return;
    const mod=e.ctrlKey||e.metaKey, k=e.key.toLowerCase();
    if(mod&&k==='z'&&!e.shiftKey){ e.preventDefault(); undo(); }
    else if(mod&&(k==='y'||(k==='z'&&e.shiftKey))){ e.preventDefault(); redo(); }
    else if(e.key==='PageDown'&&pdf){ e.preventDefault(); show(cur+1); }
    else if(e.key==='PageUp'&&pdf){ e.preventDefault(); show(cur-1); }
  });

  const pos=e=>{ const r=ov.getBoundingClientRect(); return [Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))]; };
  let txtPos=null;
  function commitText(){
    if(txt.style.display==='none'||!txtPos) { txt.style.display='none'; return; }
    const v=txt.value.trim(); txt.style.display='none';
    if(v){ redoStack[cur]=[]; (ann[cur]=ann[cur]||[]).push({t:'text',c:$('an-color').value,x:txtPos[0],y:txtPos[1],s:sv(),txt:v}); redraw(); }
    txt.value=''; txtPos=null;
  }
  txt.addEventListener('keydown',e=>{ if(e.key==='Enter'){e.preventDefault();commitText();} else if(e.key==='Escape'){txt.value='';commitText();} });
  txt.addEventListener('blur',commitText);

  ov.addEventListener('pointerdown',e=>{
    if(!pdf) return; e.preventDefault(); const [x,y]=pos(e);
    if(tool==='text'){
      commitText(); txtPos=[x,y]; const stage=$('an-stage'), st=stage.getBoundingClientRect();
      txt.style.left=(e.clientX-st.left+stage.scrollLeft)+'px'; txt.style.top=(e.clientY-st.top+stage.scrollTop)+'px'; txt.style.display='block'; setTimeout(()=>txt.focus(),0); return;
    }
    if(dragId!==null) return;
    dragId=e.pointerId;
    try{ ov.setPointerCapture(e.pointerId); }catch(_){}
    const c=$('an-color').value;
    tmp=tool==='pen'?{t:'pen',c,w:wv(),pts:[[x,y]]}:{t:tool,c,w:wv(),x1:x,y1:y,x2:x,y2:y};
  });
  ov.addEventListener('pointermove',e=>{
    if(!tmp||e.pointerId!==dragId) return; const [x,y]=pos(e);
    if(tmp.t==='pen') tmp.pts.push([x,y]); else { tmp.x2=x; tmp.y2=y; } redraw();
  });
  const up=e=>{ if(e&&dragId!==null&&e.pointerId!==dragId) return; dragId=null; if(!tmp) return; const a=tmp; tmp=null;
    const ok=a.t==='pen'||Math.abs(a.x2-a.x1)>.002||Math.abs(a.y2-a.y1)>.002;
    if(ok){ redoStack[cur]=[]; (ann[cur]=ann[cur]||[]).push(a); } redraw(); };
  ov.addEventListener('pointerup',up);
  ov.addEventListener('pointercancel',e=>{ if(e&&dragId!==null&&e.pointerId!==dragId) return; dragId=null; tmp=null; redraw(); });

  setupDrop('an-drop','an-input',async files=>{
    const seq=++loadSeq, f=files[0];
    if(pdf){ try{pdf.destroy();}catch(_){} pdf=null; }
    file=f; n=0; cur=0; ann=[]; dims=[]; tmp=null; dragId=null; redoStack=[]; pendingShow=null;
    $('an-go').disabled=true; $('an-prev').disabled=true; $('an-next').disabled=true; $('an-stage').style.display='none'; $('an-filename').textContent=f.name;
    setStatus('an-status','Reading PDF…');
    try{
      const bytes=await f.arrayBuffer(); if(seq!==loadSeq) return;
      await loadEditable(bytes.slice(0)); if(seq!==loadSeq) return;
      const doc=await pdfjsLib.getDocument({data:new Uint8Array(bytes.slice(0))}).promise;
      if(seq!==loadSeq){ try{doc.destroy();}catch(_){} return; }
      pdf=doc; n=pdf.numPages; $('an-filename').textContent=f.name+' — '+n+' page(s)';
      $('an-stage').style.display='block'; await show(0); if(seq!==loadSeq) return;
      $('an-go').disabled=false; setStatus('an-status','');
    }catch(err){
      if(seq!==loadSeq) return;
      file=null; if(pdf){ try{pdf.destroy();}catch(_){} pdf=null; } n=0; $('an-filename').textContent=''; $('an-stage').style.display='none';
      setStatus('an-status','Could not read PDF: '+friendlyError(err),'err');
    }
  },false,isPdfFile,'an-status');

  withBusy($('an-go'),'Saving…',async ()=>{
    commitText();
    if(!file||!ann.some(a=>a&&a.length)){ setStatus('an-status','Add at least one annotation first.','err'); return; }
    const curFile=file;
    const prog=$('an-progress'); prog.style.display='block'; setStatus('an-status','Saving…');
    try{
      const doc=await loadEditable(await curFile.arrayBuffer());
      const font=await doc.embedFont(PDFLib.StandardFonts.Helvetica), pages=doc.getPages(); let count=0;
      prog.max=pages.length; prog.value=0;
      for(let i=0;i<pages.length;i++){
        checkCompressCancel();
        const p=pages[i];
        (ann[i]||[]).forEach(a=>{
          const cb=visBox(p); let rot=((Math.round((p.getRotation().angle||0)/90)*90)%360+360)%360; if(rot===360) rot=0;
          const pw=cb.width, ph=cb.height;
          const sw=(rot===90||rot===270), vw=sw?ph:pw, vh=sw?pw:ph;
          const P=(nx,ny)=>{ const vx=nx*vw, vy=(1-ny)*vh; let x=vx,y=vy;
            if(rot===90){x=pw-vy;y=vx;} else if(rot===180){x=pw-vx;y=ph-vy;} else if(rot===270){x=vy;y=ph-vx;}
            return {x:cb.x+x,y:cb.y+y}; };
          const col=rgbOf(a.c);
          if(a.t==='hl'||a.t==='rect'){
            const A=P(a.x1,a.y1),B=P(a.x2,a.y2), o={x:Math.min(A.x,B.x),y:Math.min(A.y,B.y),width:Math.abs(A.x-B.x),height:Math.abs(A.y-B.y)};
            if(a.t==='hl') p.drawRectangle({...o,color:col,opacity:.35}); else p.drawRectangle({...o,borderColor:col,borderWidth:a.w});
          } else if(a.t==='ellipse'){
            const A=P(a.x1,a.y1),B=P(a.x2,a.y2), rx=Math.abs(A.x-B.x)/2, ry=Math.abs(A.y-B.y)/2;
            p.drawEllipse({x:(A.x+B.x)/2,y:(A.y+B.y)/2,xScale:Math.max(rx,.5),yScale:Math.max(ry,.5),borderColor:col,borderWidth:a.w});
          } else if(a.t==='line'){
            p.drawLine({start:P(a.x1,a.y1),end:P(a.x2,a.y2),thickness:a.w,color:col,lineCap:PDFLib.LineCapStyle.Round});
          } else if(a.t==='pen'){
            const pts=a.pts.length===1?[a.pts[0],[a.pts[0][0]+.0005,a.pts[0][1]]]:a.pts;
            for(let j=1;j<pts.length;j++) p.drawLine({start:P(pts[j-1][0],pts[j-1][1]),end:P(pts[j][0],pts[j][1]),thickness:a.w,color:col,lineCap:PDFLib.LineCapStyle.Round});
          } else if(a.t==='text'){
            const vx=a.x*vw, vy=(1-a.y)*vh-a.s*0.8; // baseline below top-left
            let x=vx,y=vy; if(rot===90){x=pw-vy;y=vx;} else if(rot===180){x=pw-vx;y=ph-vy;} else if(rot===270){x=vy;y=ph-vx;}
            p.drawText(a.txt,{x:cb.x+x,y:cb.y+y,size:a.s,font,color:col,rotate:PDFLib.degrees(rot)});
          }
          count++;
        });
        prog.value++;
      }
      const out=await doc.save();
      setStatus('an-status','Done — '+count+' annotation(s) saved.','ok');
      download(out,curFile.name.replace(/\.pdf$/i,'')+'-annotated.pdf','application/pdf','an-status');
    }catch(err){
      if(err&&err.name==='CancelError') throw err;
      const m=friendlyError(err);
      setStatus('an-status',/WinAnsi|encode/i.test(m)?'Text supports Latin characters only (no emoji or non-Latin scripts).':'Error: '+m,'err');
    }finally{ prog.style.display='none'; }
  });
})();



})();
