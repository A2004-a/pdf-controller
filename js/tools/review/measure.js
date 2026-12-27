/* Tool: Measure Objects */
(function(){
if(window.__pdfcMissing) return;
/* ===== Step 17: Measure Objects (Acrobat "Measure objects"): distance, perimeter, area, calibrate, save into the PDF ===== */
(function(){
  const $=id=>document.getElementById(id);
  if(!$('measure')||!window.PDFLib) return;
  const PT={in:72,cm:72/2.54,mm:72/25.4,pt:1};
  const NAMES={dist:'Distance',peri:'Perimeter',area:'Area'};
  let zoom=1,file=null,n=0,pdoc=null,cur=1,rtoken=0,rtask=null,loadSeq=0,pv={vw:595,vh:842},mode='dist',draft=[],items=[],cursor=null;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const realPerPt=()=>{ const k=+$('ms-n').value; return (k>0?k:1)/PT[$('ms-pu').value]; };
  const unit=()=>$('ms-ru').value;
  const fmt=v=>{ const a=Math.abs(v); const d=a>=100?2:a>=1?3:a>=0.01?4:6; return String(+v.toFixed(d)); };
  const segLen=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const pathLen=(p,closed)=>{ let s=0; for(let i=1;i<p.length;i++) s+=segLen(p[i-1],p[i]); if(closed&&p.length>2) s+=segLen(p[p.length-1],p[0]); return s; };
  const areaPt=p=>{ let s=0; for(let i=0;i<p.length;i++){ const a=p[i],b=p[(i+1)%p.length]; s+=a.x*b.y-b.x*a.y; } return Math.abs(s)/2; };
  function valueOf(it){
    const k=realPerPt();
    if(it.type==='dist') return {v:pathLen(it.pts)*k,u:unit(),txt:fmt(pathLen(it.pts)*k)+' '+unit()};
    if(it.type==='peri') return {v:pathLen(it.pts)*k,u:unit(),txt:fmt(pathLen(it.pts)*k)+' '+unit()};
    const a=areaPt(it.pts)*k*k; return {v:a,u:unit()+'\u00b2',txt:fmt(a)+' '+unit()+'\u00b2'};
  }
  function labelPos(it){
    const p=it.pts;
    if(it.type==='area'){ let x=0,y=0; p.forEach(q=>{x+=q.x;y+=q.y;}); return {x:x/p.length,y:y/p.length}; }
    let tot=pathLen(p), half=tot/2, acc=0;
    for(let i=1;i<p.length;i++){ const L=segLen(p[i-1],p[i]); if(acc+L>=half){ const t=L?(half-acc)/L:0; return {x:p[i-1].x+(p[i].x-p[i-1].x)*t,y:p[i-1].y+(p[i].y-p[i-1].y)*t}; } acc+=L; }
    return p[0];
  }
  const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  function redraw(){
    const svg=$('ms-svg'); svg.setAttribute('viewBox','0 0 '+pv.vw+' '+pv.vh);
    const fs=Math.max(8,pv.vw/55), r=Math.max(2,pv.vw/180); let h='';
    const shape=(pts,closed,col,dash)=>{
      if(!pts.length) return '';
      const d=pts.map(q=>q.x+','+q.y).join(' ');
      let s=pts.length>1?'<'+(closed&&pts.length>2?'polygon':'polyline')+' points="'+d+'" fill="'+(closed&&pts.length>2?col:'none')+'" fill-opacity="0.12" stroke="'+col+'" stroke-width="1.6" vector-effect="non-scaling-stroke" '+(dash?'stroke-dasharray="5 4" ':'')+'stroke-linejoin="round"/>':'';
      pts.forEach(q=>{ s+='<circle cx="'+q.x+'" cy="'+q.y+'" r="'+r+'" fill="#fff" stroke="'+col+'" stroke-width="1.4" vector-effect="non-scaling-stroke"/>'; });
      return s;
    };
    items.forEach(it=>{ if(it.page!==cur) return;
      h+=shape(it.pts,it.type==='area','#d32f2f',false);
      const lp=labelPos(it), t=valueOf(it).txt;
      h+='<text x="'+lp.x+'" y="'+(lp.y-r*1.6)+'" font-size="'+fs+'" font-family="Arial,Helvetica,sans-serif" font-weight="700" text-anchor="middle" fill="#b71c1c" stroke="#fff" stroke-width="'+(fs/4)+'" paint-order="stroke">'+esc(t)+'</text>';
    });
    if(draft.length){ const col=mode==='cal'?'#1565c0':'#e65100'; const pts=cursor&&draft.length?draft.concat([cursor]):draft;
      h+=shape(pts.slice(0,draft.length),false,col,true);
      if(cursor) h+='<line x1="'+draft[draft.length-1].x+'" y1="'+draft[draft.length-1].y+'" x2="'+cursor.x+'" y2="'+cursor.y+'" stroke="'+col+'" stroke-width="1.2" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>'; }
    svg.innerHTML=h;
  }
  function renderList(){
    const L=$('ms-list'), c={}; 
    L.innerHTML=items.length?items.map((it,i)=>{ c[it.type]=(c[it.type]||0)+1; return '<div class="ms-item"><span>'+NAMES[it.type]+' '+c[it.type]+' <small>(page '+it.page+')</small></span><span><b>'+esc(valueOf(it).txt)+'</b> <button type="button" data-del="'+i+'" aria-label="Delete this measurement">\u2715</button></span></div>'; }).join(''):'';
    $('ms-csv').disabled=$('ms-clear').disabled=!items.length; $('measure-go').disabled=!file||!items.length;
  }
  function hint(){
    const h=$('ms-hint'); if(!file){ h.textContent='Choose a PDF to begin.'; return; }
    const need={dist:'Click the start point, then the end point.',peri:'Click each corner along the path. Double-click or press Enter on the last point.',area:'Click each corner of the shape. Double-click or press Enter to close it.',cal:'Click both ends of something you know the length of (a scale bar or a dimension).'}[mode];
    h.textContent=need+(draft.length?' ('+draft.length+' point'+(draft.length>1?'s':'')+')':'')+' Hold Shift for straight lines.';
    const minp=mode==='area'?3:2; $('ms-finish').disabled=!(draft.length>=minp&&(mode==='peri'||mode==='area')); $('ms-undo').disabled=$('ms-cancel').disabled=!draft.length;
  }
  function refresh(){ redraw(); renderList(); hint(); }
  function setMode(m){ mode=m; draft=[]; cursor=null; $('ms-calrow').hidden=true; document.querySelectorAll('#measure .ms-mode').forEach(b=>{ const on=b.dataset.m===m; b.classList.toggle('on',on); b.setAttribute('aria-checked',on); }); refresh(); }
  document.querySelectorAll('#measure .ms-mode').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.m)));
  function toPt(e){ const r=$('ms-page').getBoundingClientRect(); if(!(r.width>0&&r.height>0)) return {x:0,y:0}; let p={x:clamp((e.clientX-r.left)/r.width,0,1)*pv.vw,y:clamp((e.clientY-r.top)/r.height,0,1)*pv.vh};
    if(e.shiftKey&&draft.length){ const l=draft[draft.length-1]; if(Math.abs(p.x-l.x)>=Math.abs(p.y-l.y)) p.y=l.y; else p.x=l.x; } return p; }
  function finish(){
    const minp=mode==='area'?3:2;
    if(draft.length<minp){ return; }
    if(mode==='cal'){ $('ms-calrow').hidden=false; $('ms-calv').focus(); redraw(); hint(); return; }
    items.push({type:mode,page:cur,pts:draft.slice()}); draft=[]; cursor=null; refresh();
    setStatus('measure-status','','');
  }
  const pg=$('ms-page');
  pg.addEventListener('click',e=>{
    if(!file||!pdoc) return; if(mode==='cal'&&!$('ms-calrow').hidden) return;
    const p=toPt(e); if(draft.length&&segLen(draft[draft.length-1],p)<2) return;
    draft.push(p);
    if(mode==='dist'&&draft.length===2){ finish(); return; }
    if(mode==='cal'&&draft.length===2){ finish(); return; }
    refresh();
  });
  pg.addEventListener('dblclick',()=>{ if(mode==='peri'||mode==='area') finish(); });
  pg.addEventListener('pointermove',e=>{ if(draft.length&&!(mode==='cal'&&!$('ms-calrow').hidden)){ cursor=toPt(e); redraw(); } });
  pg.addEventListener('pointerleave',()=>{ cursor=null; redraw(); });
  $('ms-finish').onclick=finish; $('ms-undo').onclick=()=>{ draft.pop(); refresh(); }; $('ms-cancel').onclick=()=>{ draft=[]; cursor=null; $('ms-calrow').hidden=true; refresh(); };
  document.addEventListener('keydown',e=>{
    if(!$('measure').classList.contains('active')) return; const t=(e.target||{}).tagName; if(/^(INPUT|TEXTAREA|SELECT)$/.test(t)) return;
    if(e.key==='Enter'&&(mode==='peri'||mode==='area')){ finish(); e.preventDefault(); }
    else if(e.key==='Escape'){ $('ms-cancel').click(); }
    else if(e.key==='Backspace'&&draft.length){ draft.pop(); refresh(); e.preventDefault(); }
  });
  $('ms-calgo').onclick=()=>{
    const L=+$('ms-calv').value; if(!isFinite(L)||!(L>0)||draft.length<2){ setStatus('measure-status','Type the real length of the line you drew.','err'); return; }
    const pts=segLen(draft[0],draft[1]); if(pts<1){ setStatus('measure-status','That calibration line is too short. Draw a longer one.','err'); return; }
    $('ms-ru').value=$('ms-calu').value; $('ms-pu').value='in'; $('ms-n').value=String(+(L/(pts/72)).toPrecision(8));
    draft=[]; cursor=null; $('ms-calrow').hidden=true; $('ms-calv').value='';
    setStatus('measure-status','Scale set: 1 in on the page = '+$('ms-n').value+' '+$('ms-ru').value+'.','ok'); setMode('dist');
  };
  ['ms-pu','ms-n','ms-ru'].forEach(id=>{ $(id).addEventListener('input',refresh); $(id).addEventListener('change',refresh); });
  $('ms-list').addEventListener('click',e=>{ const b=e.target.closest('[data-del]'); if(!b) return; items.splice(+b.dataset.del,1); refresh(); });
  $('ms-clear').onclick=()=>{ items=[]; draft=[]; refresh(); };
  const ZS=[1,1.5,2,3,4];
  function applyZoom(){ const c=$('ms-base'), base=Math.min(pv.vw,520); c.style.maxWidth=zoom>1?'none':'100%'; c.style.width=(base*zoom)+'px'; $('ms-zv').textContent=Math.round(zoom*100)+'%'; }
  $('ms-zi').onclick=()=>{ const k=ZS.findIndex(z=>z>zoom); if(k>=0){ zoom=ZS[k]; applyZoom(); } };
  $('ms-zo').onclick=()=>{ const k=ZS.slice().reverse().find(z=>z<zoom); if(k){ zoom=k; applyZoom(); } };
  $('ms-zv').onclick=()=>{ zoom=1; applyZoom(); };
  async function showPage(p){
    if(!pdoc) return; cur=clamp(p,1,n); $('ms-pg').value=cur; const my=++rtoken; draft=[]; cursor=null; $('ms-calrow').hidden=true;
    if(rtask){ try{rtask.cancel();}catch(_){} rtask=null; }
    let page=null;
    try{
      page=await pdoc.getPage(cur); if(my!==rtoken) return;
      const v1=page.getViewport({scale:1}); pv={vw:v1.width,vh:v1.height};
      const sc=Math.min(2,900/Math.max(1,v1.width)), v=page.getViewport({scale:sc}), c=$('ms-base');
      c.width=Math.max(1,Math.floor(v.width)); c.height=Math.max(1,Math.floor(v.height)); const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height);
      const t=page.render({canvasContext:x,viewport:v}); rtask=t;
      try{ await t.promise; }catch(e){ if(e&&e.name==='RenderingCancelledException') return; throw e; }
      if(my!==rtoken) return; rtask=null;
      applyZoom(); refresh();
    }catch(e){ if(my===rtoken) setStatus('measure-status','Could not draw page '+cur+': '+friendlyError(e),'err'); }
    finally{ if(page) try{page.cleanup();}catch(_){} }
  }
  $('ms-pp').onclick=()=>{ if(pdoc) showPage(cur-1); }; $('ms-pn').onclick=()=>{ if(pdoc) showPage(cur+1); }; $('ms-pg').addEventListener('change',()=>{ if(pdoc) showPage(+$('ms-pg').value||1); });
  $('ms-csv').onclick=()=>{
    const c={}, rows=[['Measurement','Type','Page','Value','Unit','Points (x y in PDF points from top-left)']];
    items.forEach(it=>{ c[it.type]=(c[it.type]||0)+1; const v=valueOf(it); rows.push([NAMES[it.type]+' '+c[it.type],NAMES[it.type],it.page,+v.v.toFixed(6),v.u,it.pts.map(q=>q.x.toFixed(2)+' '+q.y.toFixed(2)).join('; ')]); });
    const csv=rows.map(r=>r.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(',')).join('\r\n');
    download(new Blob(['\ufeff'+csv],{type:'text/csv'}),(file?file.name.replace(/\.pdf$/i,''):'measurements')+'-measurements.csv','text/csv','measure-status');
  };
  setupDrop('measure-drop','measure-input',async files=>{
    if(!files.length) return;
    const seq=++loadSeq, f=files[0];
    rtoken++; if(rtask){ try{rtask.cancel();}catch(_){} rtask=null; }
    if(pdoc){ try{pdoc.destroy();}catch(_){} pdoc=null; }
    file=f; n=0; items=[]; draft=[]; $('ms-stage').hidden=true; $('ms-empty').hidden=false; $('measure-filename').textContent=f.name; setStatus('measure-status','Reading PDF…'); refresh();
    try{
      const doc=await pdfjsLib.getDocument({data:new Uint8Array(await f.arrayBuffer())}).promise;
      if(seq!==loadSeq){ try{doc.destroy();}catch(_){} return; }
      pdoc=doc; n=pdoc.numPages;
      $('measure-filename').textContent=f.name+' \u2014 '+n+' page(s)'; $('ms-pg').max=n; $('ms-pt').textContent='/ '+n;
      $('ms-stage').hidden=false; $('ms-empty').hidden=true; setStatus('measure-status',''); await showPage(1);
    }catch(err){
      if(seq!==loadSeq) return;
      file=null; if(pdoc){ try{pdoc.destroy();}catch(_){} pdoc=null; } n=0; $('measure-filename').textContent='';
      const pw=err&&(err.name==='PasswordException'||/password/i.test(err.message||''));
      setStatus('measure-status',pw?'This PDF is password-protected. Remove the password with the Unlock tool first.':'Could not read this PDF: '+friendlyError(err),'err'); refresh();
    }
  },false,isPdfFile,'measure-status');
  withBusy($('measure-go'),'Saving…',async()=>{
    if(!file||!items.length){ setStatus('measure-status','Make at least one measurement first.','err'); return; }
    const curFile=file;
    const prog=$('measure-progress'); prog.style.display='block'; prog.max=items.length; prog.value=0;
    try{
      let doc; try{ doc=await PDFLib.PDFDocument.load(await curFile.arrayBuffer(),{updateMetadata:false}); }
      catch(e){ if(/encrypt/i.test(e&&e.message||'')){ setStatus('measure-status','This PDF is password-protected. Remove the password with the Unlock tool first.','err'); return; } throw e; }
      const font=await doc.embedFont(PDFLib.StandardFonts.HelveticaBold), red=PDFLib.rgb(0.83,0.18,0.18), dark=PDFLib.rgb(0.72,0.11,0.11), white=PDFLib.rgb(1,1,1);
      for(const it of items){
        checkCompressCancel();
        const pgx=doc.getPage(it.page-1), cb=pgx.getCropBox(), rot=((pgx.getRotation().angle%360)+360)%360, cw=cb.width, ch=cb.height, odd=rot%180!==0, vh=odd?cw:ch;
        const map=q=>{ const u=q.x, v=vh-q.y; let x,y; if(rot===0){x=u;y=v;}else if(rot===90){x=cw-v;y=u;}else if(rot===180){x=cw-u;y=ch-v;}else{x=v;y=ch-u;} return {x:x+cb.x,y:y+cb.y}; };
        const P=it.pts.map(map), closed=it.type==='area', segs=P.length-1+(closed?1:0);
        for(let i=0;i<segs;i++){ const a=P[i],b=P[(i+1)%P.length]; pgx.drawLine({start:a,end:b,thickness:1.5,color:red}); }
        P.forEach(q=>pgx.drawCircle({x:q.x,y:q.y,size:2.2,color:white,borderColor:red,borderWidth:1}));
        const lp=map(labelPos(it)), t=valueOf(it).txt, size=10, w=font.widthOfTextAtSize(t,size), phi=rot*Math.PI/180, c=Math.cos(phi), s=Math.sin(phi);
        const R=(dx,dy)=>({x:lp.x+dx*c-dy*s,y:lp.y+dx*s+dy*c}), rc=R(-(w/2+2),4), tx=R(-w/2,6);
        pgx.drawRectangle({x:rc.x,y:rc.y,width:w+4,height:size+3,color:white,opacity:0.85,rotate:PDFLib.degrees(rot)});
        pgx.drawText(t,{x:tx.x,y:tx.y,size,font,color:dark,rotate:PDFLib.degrees(rot)});
        prog.value++;
      }
      const out=await doc.save();
      setStatus('measure-status','Done. Saved '+items.length+' measurement(s) into the PDF.','ok');
      download(out,curFile.name.replace(/\.pdf$/i,'')+'-measured.pdf','application/pdf','measure-status');
    }catch(err){ if(err&&err.name==='CancelError') throw err; setStatus('measure-status','Error: '+friendlyError(err),'err'); }
    finally{ prog.style.display='none'; }
  });
  refresh();
})();


})();
