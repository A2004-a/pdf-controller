/* Tool: Header / Footer / Bates */
(function(){
if(window.__pdfcMissing) return;
// ===== Step 3: Header / Footer / Bates =====
(function(){
  const $=id=>document.getElementById(id); let file=null, hfCount=0, loadSeq=0;
  /* Step 29: dates always use Latin letters/digits (some locales produce characters the built-in font can't draw) */
  const hfDate=()=>new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
  const hfFill=(t,i,n,bates,fname)=>t.replace(/\{(?:page|pageno|pg|p|n)\}/gi,()=>String(i+1)).replace(/\{(?:total|pages|count)\}/gi,()=>String(n)).replace(/\{date\}/gi,()=>hfDate()).replace(/\{file\}/gi,()=>fname).replace(/\{bates\}/gi,()=>bates);
  function visBox(pg){
    const mb=pg.getMediaBox(), cb=pg.getCropBox();
    const x0=Math.max(mb.x,cb.x), y0=Math.max(mb.y,cb.y), x1=Math.min(mb.x+mb.width,cb.x+cb.width), y1=Math.min(mb.y+mb.height,cb.y+cb.height);
    return (x1-x0>1&&y1-y0>1)?{x:x0,y:y0,width:x1-x0,height:y1-y0}:mb;
  }
  function hfHint(){
    const h=$('hf-hint'); if(!h) return;
    $('hf-range').style.display=$('hf-scope').value==='range'?'':'none';
    if(!file||!hfCount){ h.textContent=''; return; }
    const bp=$('hf-bp').value, bsRaw=parseInt($('hf-bs').value,10), bs=Math.max(0,isNaN(bsRaw)?1:bsRaw), bd=Math.min(20,Math.max(1,parseInt($('hf-bd').value,10)||6));
    const i=$('hf-scope').value==='skip1'?1:0, fname=file.name.replace(/\.pdf$/i,'');
    const g=k=>hfFill($(k).value,Math.min(i,hfCount-1),hfCount,bp+String(bs).padStart(bd,'0'),fname).trim();
    const hd=['hf-hl','hf-hc','hf-hr'].map(g).filter(Boolean).join('  |  '), ft=['hf-fl','hf-fc','hf-fr'].map(g).filter(Boolean).join('  |  ');
    h.className='hint';
    const preview=(hd?'Header: '+hd:'')+(hd&&ft?'   ·   ':'')+(ft?'Footer: '+ft:'');
    h.textContent=preview?'First stamped page → '+preview:'';
    /* unknown {tokens} (typos) would be printed literally: say so */
    const unk=[]; ['hf-hl','hf-hc','hf-hr','hf-fl','hf-fc','hf-fr'].forEach(k=>{ (($(k).value||'').match(/\{[^{}\s]*\}/g)||[]).forEach(m=>{ if(!/^\{(?:page|pageno|pg|p|n|total|pages|count|date|file|bates)\}$/i.test(m)&&!unk.includes(m)) unk.push(m); }); });
    if(unk.length){ h.textContent+='   ⚠ Unknown '+(unk.length>1?'tokens ':'token ')+unk.join(' ')+' — it will be printed as typed. Use {page} {total} {date} {file} {bates}.'; h.className='hint warn'; }
  }
  ['hf-hl','hf-hc','hf-hr','hf-fl','hf-fc','hf-fr','hf-bp','hf-bs','hf-bd','hf-scope','hf-range'].forEach(id=>{ $(id).addEventListener('input',hfHint); $(id).addEventListener('change',hfHint); });
  setupDrop('hf-drop','hf-input',async files=>{
    const seq=++loadSeq, f=files[0];
    file=f; hfCount=0; $('hf-go').disabled=true; $('hf-filename').textContent=f.name; setStatus('hf-status','Reading PDF…');
    try{
      const doc=await loadEditable(await f.arrayBuffer());
      if(seq!==loadSeq) return;
      hfCount=doc.getPageCount();
      $('hf-filename').textContent=f.name+' — '+hfCount+' page(s)';
      $('hf-go').disabled=false; setStatus('hf-status',''); hfHint();
    }catch(err){
      if(seq!==loadSeq) return;
      file=null; hfCount=0; $('hf-filename').textContent=''; hfHint();
      setStatus('hf-status','Could not read PDF: '+friendlyError(err),'err');
    }
  },false,isPdfFile,'hf-status');
  withBusy($('hf-go'),'Stamping…',async ()=>{
    if(!file){ setStatus('hf-status','Please choose a PDF first.','err'); return; }
    const curFile=file;
    const z={hl:$('hf-hl').value,hc:$('hf-hc').value,hr:$('hf-hr').value,fl:$('hf-fl').value,fc:$('hf-fc').value,fr:$('hf-fr').value};
    if(!Object.values(z).some(v=>v.trim())){ setStatus('hf-status','Enter text in at least one zone.','err'); return; }
    const rawMg=parseFloat($('hf-margin').value);
    const size=Math.min(72,Math.max(4,parseFloat($('hf-size').value)||10)), mg=Math.min(200,Math.max(0,isNaN(rawMg)?28:rawMg));
    const hex=$('hf-color').value, col=PDFLib.rgb(parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255);
    const bp=$('hf-bp').value, bsRaw=parseInt($('hf-bs').value,10), bs=Math.max(0,isNaN(bsRaw)?1:bsRaw), bd=Math.min(20,Math.max(1,parseInt($('hf-bd').value,10)||6));
    const prog=$('hf-progress'); prog.style.display='block'; setStatus('hf-status','Stamping…');
    try{
      const doc=await loadEditable(await curFile.arrayBuffer());
      const font=await doc.embedFont(PDFLib.StandardFonts.Helvetica), pages=doc.getPages(), n=pages.length, scope=$('hf-scope').value;
      const sel=new Set();
      if(scope==='range') parseRanges($('hf-range').value.trim(),n).forEach(i=>sel.add(i));
      else pages.forEach((_,i)=>{ if(scope==='all'||(scope==='skip1'&&i>0)||(scope==='odd'&&i%2===0)||(scope==='even'&&i%2===1)) sel.add(i); });
      if(!sel.size){ setStatus('hf-status','No pages selected.','err'); return; }
      /* name the exact characters the built-in font can't draw, instead of a vague error later */
      const canDraw=ch=>{ try{ font.encodeText(ch); return true; }catch(e){ return false; } };
      for(const k of Object.keys(z)){
        const bad=[...new Set(Array.from(z[k].replace(/\{(?:page|pageno|pg|p|n|total|pages|count|date|file|bates)\}/gi,'')).filter(ch=>!canDraw(ch)))];
        if(bad.length){ setStatus('hf-status','The built-in font can\u2019t draw: '+bad.slice(0,8).join(' ')+' — use Latin letters, numbers and common punctuation.','err'); return; }
      }
      if(Object.values(z).some(v=>/\{bates\}/i.test(v))){
        const badBp=[...new Set(Array.from(bp).filter(ch=>!canDraw(ch)))];
        if(badBp.length){ setStatus('hf-status','The built-in font can\u2019t draw these Bates prefix characters: '+badBp.slice(0,8).join(' '),'err'); return; }
      }
      const rawBase=curFile.name.replace(/\.pdf$/i,'');
      const fname=Array.from(rawBase).map(ch=>canDraw(ch)?ch:'?').join('');
      prog.max=n; prog.value=0; let done=0, shrunk=0;
      for(let i=0;i<n;i++){
        checkCompressCancel();
        const pg=pages[i];
        if(sel.has(i)){
          const bates=bp+String(bs+done).padStart(bd,'0');
          const fill=t=>hfFill(t,i,n,bates,fname);
          const cb=visBox(pg); let rot=((Math.round((pg.getRotation().angle||0)/90)*90)%360+360)%360; if(rot===360) rot=0;
          const pw=cb.width, ph=cb.height;
          const vw=(rot===90||rot===270)?ph:pw, vh=(rot===90||rot===270)?pw:ph;
          const place=(vx,vy,text,sz)=>{
            let x,y; // visual coords -> physical
            if(rot===90){x=pw-vy;y=vx;} else if(rot===180){x=pw-vx;y=ph-vy;} else if(rot===270){x=vy;y=ph-vx;} else {x=vx;y=vy;}
            pg.drawText(text,{x:cb.x+x,y:cb.y+y,size:sz,font,color:col,rotate:PDFLib.degrees(rot)});
          };
          /* Step 29: left / center / right texts that would collide are shrunk together until they fit */
          [[1,['hl','hc','hr']],[0,['fl','fc','fr']]].forEach(([top,keys])=>{
            const T=keys.map(k=>fill(z[k])), W=T.map(t=>t.trim()?font.widthOfTextAtSize(t,size):0), gap=12, avail=vw-2*mg;
            let kf=1;
            if(W[1]){ const half=vw/2-mg-gap;
              if(W[0]) kf=Math.min(kf,half/(W[0]+W[1]/2)); if(W[2]) kf=Math.min(kf,half/(W[2]+W[1]/2)); kf=Math.min(kf,avail/W[1]); }
            else if(W[0]&&W[2]) kf=Math.min(kf,(avail-gap)/(W[0]+W[2]));
            if(W[0]) kf=Math.min(kf,avail/W[0]); if(W[2]) kf=Math.min(kf,avail/W[2]);
            kf=Math.max(0.1,kf); const sz=Math.max(4,size*kf); if(sz<size-0.01) shrunk++;
            T.forEach((t,j)=>{ if(!t.trim()) return;
              const tw=font.widthOfTextAtSize(t,sz), al='lcr'[j];
              const vx=al==='l'?mg:al==='r'?vw-mg-tw:(vw-tw)/2;
              place(vx,top?vh-mg-sz*0.8:mg,t,sz); });
          });
          done++;
        }
        prog.value++;
      }
      const out=await doc.save();
      setStatus('hf-status','Done — '+done+' page(s) stamped.'+(shrunk?' Long text was shrunk to avoid overlapping on '+shrunk+' header/footer line(s).':''),'ok');
      download(out,rawBase+'-stamped.pdf','application/pdf','hf-status');
    }catch(err){
      if(err&&err.name==='CancelError') throw err;
      const m=friendlyError(err);
      setStatus('hf-status',/WinAnsi|encode/i.test(m)?'Only Latin characters are supported in stamps (no emoji or non-Latin scripts).':'Error: '+m,'err');
    }finally{ prog.style.display='none'; }
  });
})();



})();
