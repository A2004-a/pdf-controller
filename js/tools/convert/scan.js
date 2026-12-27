/* Tool: Scan to PDF */
(function(){
if(window.__pdfcMissing) return;
/* ===== Scan to PDF ===== */
(function(){
  const $=id=>document.getElementById(id); let pages=[]; let uid=0;
  const loadImg=f=>new Promise((res,rej)=>{ const u=URL.createObjectURL(f); const im=new Image(); im.onload=()=>res({im,u}); im.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('bad image'));}; im.src=u; });
  function draw(item,maxSide){
    const im=item.im, rot=item.rot%360, sw=im.naturalWidth||im.width, sh=im.naturalHeight||im.height;
    const sc=Math.min(1,maxSide/Math.max(sw,sh)), w=Math.round(sw*sc), h=Math.round(sh*sc);
    const c=document.createElement('canvas'), swap=(rot===90||rot===270); c.width=swap?h:w; c.height=swap?w:h;
    const g=c.getContext('2d',{willReadFrequently:true}); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height);
    g.translate(c.width/2,c.height/2); g.rotate(rot*Math.PI/180); g.drawImage(im,-w/2,-h/2,w,h);
    return c;
  }
  function enhance(c,mode){
    if(mode==='original') return c;
    const w=c.width,h=c.height,g=c.getContext('2d',{willReadFrequently:true});
    const img=g.getImageData(0,0,w,h), d=img.data;
    /* paper background estimate (blurred copy) removes shadows and uneven light */
    const sm=document.createElement('canvas'); sm.width=Math.max(1,Math.round(w/14)); sm.height=Math.max(1,Math.round(h/14));
    const sg=sm.getContext('2d',{willReadFrequently:true}); sg.imageSmoothingQuality='high'; sg.drawImage(c,0,0,sm.width,sm.height);
    const bg=document.createElement('canvas'); bg.width=w; bg.height=h; const bgc=bg.getContext('2d',{willReadFrequently:true}); bgc.imageSmoothingQuality='high'; bgc.drawImage(sm,0,0,w,h);
    const b=bgc.getImageData(0,0,w,h).data;
    /* bright blur makes thin dark text vanish into the background estimate: use a max-ish bias */
    const hist=new Uint32Array(256);
    for(let i=0;i<d.length;i+=4){
      const gray=(d[i]*0.299+d[i+1]*0.587+d[i+2]*0.114);
      const bl=Math.max(40,(b[i]*0.299+b[i+1]*0.587+b[i+2]*0.114));
      let v=Math.min(255,gray/bl*255*0.97);
      if(mode==='color'){
        const k=Math.min(2.2,255/bl*0.97);
        d[i]=Math.min(255,d[i]*k); d[i+1]=Math.min(255,d[i+1]*k); d[i+2]=Math.min(255,d[i+2]*k);
        hist[Math.round((d[i]*0.299+d[i+1]*0.587+d[i+2]*0.114))]++;
      } else { d[i]=d[i+1]=d[i+2]=v; hist[Math.round(v)]++; }
    }
    /* contrast stretch from the 1st to the 99.5th percentile */
    const total=w*h; let acc=0,lo=0,hi=255;
    for(let v=0;v<256;v++){ acc+=hist[v]; if(acc>=total*0.01){lo=v;break;} }
    acc=0; for(let v=255;v>=0;v--){ acc+=hist[v]; if(acc>=total*0.005){hi=v;break;} }
    if(hi-lo<30){ lo=0; hi=255; }
    const span=hi-lo;
    for(let i=0;i<d.length;i+=4){
      for(let k=0;k<3;k++){ let v=(d[i+k]-lo)*255/span; v=v<0?0:v>255?255:v; d[i+k]=v; }
      if(mode==='bw'){ const gv=d[i]*0.299+d[i+1]*0.587+d[i+2]*0.114; const o=gv<150?0:255; d[i]=d[i+1]=d[i+2]=o; }
    }
    g.putImageData(img,0,0); return c;
  }
  function cropBox(c){
    const W=c.width,H=c.height,s=Math.min(1,160/Math.max(W,H)),w=Math.max(1,Math.round(W*s)),h=Math.max(1,Math.round(H*s));
    const t=document.createElement('canvas'); t.width=w; t.height=h; const g=t.getContext('2d',{willReadFrequently:true}); g.drawImage(c,0,0,w,h);
    const d=g.getImageData(0,0,w,h).data, gr=new Uint8Array(w*h), hist=new Uint32Array(256), tot=w*h;
    for(let i=0;i<tot;i++){ const v=(d[i*4]*0.299+d[i*4+1]*0.587+d[i*4+2]*0.114)|0; gr[i]=v; hist[v]++; }
    let sum=0; for(let i=0;i<256;i++) sum+=i*hist[i];
    let sb=0,wb=0,best=-1,th=128;
    for(let i=0;i<256;i++){ wb+=hist[i]; if(!wb) continue; const wf=tot-wb; if(!wf) break; sb+=i*hist[i]; const mb=sb/wb,mf=(sum-sb)/wf,v=wb*wf*(mb-mf)*(mb-mf); if(v>best){best=v;th=i;} }
    const rows=new Float32Array(h), cols=new Float32Array(w);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(gr[y*w+x]>th){ rows[y]++; cols[x]++; }
    let y0=0,y1=h-1,x0=0,x1=w-1;
    while(y0<h&&rows[y0]<w*0.4) y0++; while(y1>y0&&rows[y1]<w*0.4) y1--;
    while(x0<w&&cols[x0]<h*0.4) x0++; while(x1>x0&&cols[x1]<h*0.4) x1--;
    const bw=x1-x0+1, bh=y1-y0+1;
    if(bw<w*0.3||bh<h*0.3||(bw>w*0.96&&bh>h*0.96)) return null;   /* nothing clear to trim: keep the whole photo */
    const m=Math.max(w,h)*0.012, X=Math.max(0,Math.floor((x0-m)/s)), Y=Math.max(0,Math.floor((y0-m)/s));
    const X2=Math.min(W,Math.ceil((x1+1+m)/s)), Y2=Math.min(H,Math.ceil((y1+1+m)/s));
    return {X,Y,X2,Y2};
  }
  function autoCrop(c){
    const b=cropBox(c); if(!b) return c;
    const o=document.createElement('canvas'); o.width=b.X2-b.X; o.height=b.Y2-b.Y; o.getContext('2d').drawImage(c,b.X,b.Y,o.width,o.height,0,0,o.width,o.height); return o;
  }
  function warp(c,q){
    const W=c.width,H=c.height,P=q.map(a=>[a[0]*W,a[1]*H]),L=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    let ow=Math.round((L(P[0],P[1])+L(P[3],P[2]))/2), oh=Math.round((L(P[0],P[3])+L(P[1],P[2]))/2);
    const k=Math.min(1,2200/Math.max(ow,oh,1)); ow=Math.max(2,Math.round(ow*k)); oh=Math.max(2,Math.round(oh*k));
    const sd=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data, o=document.createElement('canvas'); o.width=ow; o.height=oh;
    const og=o.getContext('2d'), od=og.createImageData(ow,oh), out=od.data;
    for(let y=0;y<oh;y++){
      const v=y/(oh-1), ax=P[0][0]+(P[3][0]-P[0][0])*v, ay=P[0][1]+(P[3][1]-P[0][1])*v, bx=P[1][0]+(P[2][0]-P[1][0])*v, by=P[1][1]+(P[2][1]-P[1][1])*v;
      for(let x=0;x<ow;x++){
        const u=x/(ow-1), sx=Math.min(W-1.001,Math.max(0,ax+(bx-ax)*u)), sy=Math.min(H-1.001,Math.max(0,ay+(by-ay)*u)), x0=sx|0, y0=sy|0, fx=sx-x0, fy=sy-y0, i=(y0*W+x0)*4, j=(y*ow+x)*4;
        for(let ch=0;ch<3;ch++) out[j+ch]=(sd[i+ch]*(1-fx)+sd[i+4+ch]*fx)*(1-fy)+(sd[i+W*4+ch]*(1-fx)+sd[i+W*4+4+ch]*fx)*fy;
        out[j+3]=255;
      }
    }
    og.putImageData(od,0,0); return o;
  }
  function openCrop(p){
    const src=draw(p,1000), W=src.width, H=src.height, ov=document.createElement('div'), cv=document.createElement('canvas'), bar=document.createElement('div'), hint=document.createElement('div');
    ov.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.9);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:12px';
    hint.style.cssText='color:#fff;font:14px system-ui,sans-serif;text-align:center'; hint.textContent='Drag the four dots onto the corners of the page';
    const sc=Math.min((innerWidth-24)/W,(innerHeight-170)/H,1); cv.width=Math.max(50,Math.round(W*sc)); cv.height=Math.max(50,Math.round(H*sc)); cv.style.cssText='touch-action:none;max-width:100%';
    bar.style.cssText='display:flex;gap:8px;flex-wrap:wrap;justify-content:center';
    const auto=()=>{ const b=cropBox(src); return b?[[b.X/W,b.Y/H],[b.X2/W,b.Y/H],[b.X2/W,b.Y2/H],[b.X/W,b.Y2/H]]:[[.04,.04],[.96,.04],[.96,.96],[.04,.96]]; };
    let q=p.quad?p.quad.map(a=>a.slice()):auto(), act=-1; const g=cv.getContext('2d');
    const paint=()=>{ g.drawImage(src,0,0,cv.width,cv.height); g.beginPath(); q.forEach((a,i)=>g[i?'lineTo':'moveTo'](a[0]*cv.width,a[1]*cv.height)); g.closePath(); g.lineWidth=3; g.strokeStyle='#19c37d'; g.fillStyle='rgba(25,195,125,.14)'; g.fill(); g.stroke(); q.forEach(a=>{ g.beginPath(); g.arc(a[0]*cv.width,a[1]*cv.height,16,0,7); g.fillStyle='#fff'; g.fill(); g.stroke(); }); };
    const pt=e=>{ const r=cv.getBoundingClientRect(); return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]; };
    cv.onpointerdown=e=>{ const m=pt(e); let d=1e9; q.forEach((a,i)=>{ const dd=Math.hypot((a[0]-m[0])*cv.width,(a[1]-m[1])*cv.height); if(dd<d){d=dd;act=i;} }); if(d>70) act=-1; else cv.setPointerCapture(e.pointerId); };
    cv.onpointermove=e=>{ if(act<0) return; const m=pt(e); q[act]=[Math.min(1,Math.max(0,m[0])),Math.min(1,Math.max(0,m[1]))]; paint(); };
    cv.onpointerup=cv.onpointercancel=()=>{ act=-1; };
    const close=()=>ov.remove();
    const btn=(t,fn,main)=>{ const x=document.createElement('button'); x.type='button'; x.textContent=t; x.style.cssText='padding:12px 16px;border-radius:10px;border:1px solid #fff;font:600 15px system-ui,sans-serif;'+(main?'background:#0b6b63;color:#fff;border-color:#0b6b63':'background:#fff;color:#111'); x.onclick=fn; bar.appendChild(x); };
    btn('Apply',()=>{ let a=0; for(let i=0;i<4;i++){ const m=q[i],n=q[(i+1)%4]; a+=m[0]*n[1]-n[0]*m[1]; } if(a/2<0.02){ hint.textContent='Corners must go in order: top-left, top-right, bottom-right, bottom-left.'; return; } p.quad=q; p.th=null; close(); renderList(); },true);
    btn('Auto-detect',()=>{ q=auto(); paint(); }); btn('Whole photo',()=>{ q=[[0,0],[1,0],[1,1],[0,1]]; paint(); }); btn('Cancel',close);
    ov.append(hint,cv,bar); document.body.appendChild(ov); paint();
  }
  function renderList(){
    const list=$('sc-list'); list.innerHTML='';
    pages.forEach((p,i)=>{
      const row=document.createElement('div'); row.className='sc-item';
      const th=document.createElement('canvas'); th.className='sc-th'; th.style.cursor='pointer'; th.onclick=()=>openCrop(p);
      const ck=$('sc-crop').checked; if(!p.th||p.thRot!==p.rot||p.thCrop!==ck){ let t=draw(p,200); t=p.quad?warp(t,p.quad):(ck?autoCrop(t):t); p.th=t; p.thRot=p.rot; p.thCrop=ck; } const t=p.th; th.width=t.width; th.height=t.height; th.getContext('2d').drawImage(t,0,0);
      const lab=document.createElement('div'); lab.className='sc-lab'; lab.textContent='Page '+(i+1);
      const bt=document.createElement('div'); bt.className='sc-btns';
      [['↑','Move up',()=>{ if(i>0){ [pages[i-1],pages[i]]=[pages[i],pages[i-1]]; renderList(); } }],
       ['↓','Move down',()=>{ if(i<pages.length-1){ [pages[i+1],pages[i]]=[pages[i],pages[i+1]]; renderList(); } }],
       ['⟳','Rotate',()=>{ p.rot=(p.rot+90)%360; p.quad=null; renderList(); }],
       ['✂','Crop and straighten',()=>openCrop(p)],
       ['✕','Remove',()=>{ URL.revokeObjectURL(p.u); pages.splice(i,1); renderList(); }]].forEach(([s,a,fn])=>{
        const b=document.createElement('button'); b.type='button'; b.textContent=s; b.setAttribute('aria-label',a+' page '+(i+1)); b.onclick=fn; bt.appendChild(b); });
      row.appendChild(th); row.appendChild(lab); row.appendChild(bt); list.appendChild(row);
    });
    $('sc-go').disabled=!pages.length; $('sc-clear').disabled=!pages.length; $('sc-cam-btn').textContent=pages.length?'📷 Next page':'📷 Take photo';
    $('sc-count').textContent=pages.length? pages.length+' page(s) ready' : 'No pages yet. Take a photo or add images from your gallery.';
  }
  async function add(files){
    files=Array.from(files||[]).filter(f=>/^image\//.test(f.type)||/\.(jpe?g|png|webp|heic|bmp|gif)$/i.test(f.name));
    if(!files.length){ setStatus('sc-status','Please choose image files (JPG, PNG, WebP).','err'); return; }
    setStatus('sc-status','Adding '+files.length+' photo(s)…'); let bad=0;
    for(const f of files){ try{ const {im,u}=await loadImg(f); const k=Math.min(1,2600/Math.max(im.naturalWidth,im.naturalHeight)), cv=document.createElement('canvas'); cv.width=Math.max(1,Math.round(im.naturalWidth*k)); cv.height=Math.max(1,Math.round(im.naturalHeight*k)); cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height); URL.revokeObjectURL(u); pages.push({id:++uid,im:cv,u:'',rot:0,name:f.name}); }catch(e){ bad++; } }
    renderList(); setStatus('sc-status', bad? bad+' file(s) could not be opened (HEIC photos are not supported by every browser).' : '', bad?'err':'');
  }
  $('sc-cam-btn').addEventListener('click',()=>$('sc-cam-input').click());
  $('sc-gal-btn').addEventListener('click',()=>$('sc-gal-input').click());
  $('sc-cam-input').addEventListener('change',e=>{ add(e.target.files).then(()=>{ if(pages.length&&!$('sc-status').classList.contains('err')) setStatus('sc-status','Page '+pages.length+' added. Tap “Next page” to scan another, or Create PDF.','ok'); }); e.target.value=''; });
  $('sc-crop').addEventListener('change',()=>{ pages.forEach(p=>p.th=null); renderList(); });
  $('sc-gal-input').addEventListener('change',e=>{ add(e.target.files); e.target.value=''; });
  $('sc-clear').addEventListener('click',()=>{ pages.forEach(p=>URL.revokeObjectURL(p.u)); pages=[]; renderList(); setStatus('sc-status',''); });
  withBusy($('sc-go'),'Building PDF…',async ()=>{
    if(!pages.length){ setStatus('sc-status','Add at least one photo first.','err'); return; }
    const list=pages.map(p=>({im:p.im,rot:p.rot,quad:p.quad?p.quad.map(q=>({x:q.x,y:q.y})):null}));
    const mode=$('sc-filter').value, size=$('sc-size').value, q=+$('sc-quality').value, doCrop=$('sc-crop').checked;
    try{
      const doc=await PDFLib.PDFDocument.create();
      for(let i=0;i<list.length;i++){
        checkCompressCancel();
        setStatus('sc-status','Processing page '+(i+1)+' of '+list.length+'…');
        await new Promise(r=>setTimeout(r,20));
        const cRaw=draw(list[i],2200), c0=list[i].quad?warp(cRaw,list[i].quad):(doCrop?autoCrop(cRaw):cRaw), c=enhance(c0,mode);
        try{
          const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',q));
          const jpgBytes=blob?await blob.arrayBuffer():await (await fetch(c.toDataURL('image/jpeg',q))).arrayBuffer();
          const emb=await doc.embedJpg(jpgBytes);
          let pw,ph,x=0,y=0,w=emb.width,h=emb.height;
          if(size==='fit'){ const s=595/Math.max(w,h); pw=w*s; ph=h*s; w=pw; h=ph; }
          else { [pw,ph]=size==='letter'?[612,792]:[595.28,841.89]; if(w>h){ [pw,ph]=[ph,pw]; } const m=18, s=Math.min((pw-2*m)/w,(ph-2*m)/h); w*=s; h*=s; x=(pw-w)/2; y=(ph-h)/2; }
          const pg=doc.addPage([pw,ph]); pg.drawImage(emb,{x,y,width:w,height:h});
        } finally {
          c.width=c.height=0;
          if(c0!==c) c0.width=c0.height=0;
          if(cRaw!==c0 && cRaw!==c) cRaw.width=cRaw.height=0;
        }
      }
      const d=new Date(), p2=n=>String(n).padStart(2,'0');
      const name='scan-'+d.getFullYear()+p2(d.getMonth()+1)+p2(d.getDate())+'-'+p2(d.getHours())+p2(d.getMinutes())+'.pdf';
      const out=await doc.save();
      setStatus('sc-status','Done — '+list.length+' page(s) saved.','ok');
      download(out,name,'application/pdf','sc-status');
    }catch(err){
      if(err && err.name==='CancelError') throw err;
      setStatus('sc-status','Error: '+friendlyError(err),'err');
    }
  });
  renderList();
})();


})();
