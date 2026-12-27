/* Tool: Watermark */
(function(){
if(window.__pdfcMissing) return;
/* Step 34: logo checks. The picked image is validated once, drawn on a transparent canvas (so PNG/SVG transparency survives),
   limited to a sensible size, and the result is reused for both the live preview and the real stamping. */
const WM_LOGO_MAX_BYTES = 15*1024*1024, WM_LOGO_MAX_SIDE = 2048;
async function wmPrepareLogo(file){
  const name = file.name || 'image';
  const isSvg = /svg/i.test(file.type) || /\.svg$/i.test(name);
  const okType = /^image\/(png|jpeg|webp|svg\+xml)$/i.test(file.type) || /\.(png|jpe?g|webp|svg)$/i.test(name);
  if(!okType) throw new Error('Please choose a PNG, JPG, WebP or SVG image.');
  if(file.size > WM_LOGO_MAX_BYTES) throw new Error('This image is ' + (file.size/1048576).toFixed(1) + ' MB. Please use one under 15 MB.');
  if(file.size === 0) throw new Error('This image file is empty.');
  const url = URL.createObjectURL(file);
  try{
    const img = new Image();
    img.src = url;
    try{ await img.decode(); }
    catch(e){ throw new Error('This image could not be read. It may be damaged or in an unsupported format.'); }
    let nw = img.naturalWidth, nh = img.naturalHeight;
    if(isSvg && (!nw || !nh)){
      /* SVG without its own size: use its viewBox shape */
      let ratio = 1;
      try{
        const t = await file.text();
        const m = t.match(/viewBox\s*=\s*["']\s*[-\d.eE]+[\s,]+[-\d.eE]+[\s,]+([\d.eE]+)[\s,]+([\d.eE]+)/);
        if(m && +m[1]>0 && +m[2]>0) ratio = +m[2] / +m[1];
      }catch(e){}
      nw = 1024; nh = Math.max(1, Math.round(1024*ratio));
    }
    if(!nw || !nh) throw new Error('This image has no visible size.');
    /* vectors are drawn crisp at a good size; big photos are shrunk (a logo never needs more than ~2000 px) */
    const k = isSvg ? WM_LOGO_MAX_SIDE/2/Math.max(nw,nh) : Math.min(1, WM_LOGO_MAX_SIDE/Math.max(nw,nh));
    const w = Math.max(1, Math.round(nw*k)), h = Math.max(1, Math.round(nh*k));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    /* look at a small copy: is anything visible, and is there transparency? */
    const sm = document.createElement('canvas'); const sk = Math.min(1, 96/Math.max(w,h));
    sm.width = Math.max(1,Math.round(w*sk)); sm.height = Math.max(1,Math.round(h*sk));
    const sctx = sm.getContext('2d'); sctx.drawImage(canvas,0,0,sm.width,sm.height);
    const px = sctx.getImageData(0,0,sm.width,sm.height).data;
    sm.width = sm.height = 0;
    let visible = false, hasAlpha = false;
    for(let i=3;i<px.length;i+=4){ if(px[i]>8) visible = true; if(px[i]<250) hasAlpha = true; if(visible && hasAlpha) break; }
    if(!visible) throw new Error('This image is completely transparent, so nothing would be stamped.');
    const blob = await new Promise(res=>canvas.toBlob(res,'image/png'));
    if(!blob) throw new Error('This image could not be prepared. Try saving it as a PNG first.');
    return { bytes: await blob.arrayBuffer(), width: w, height: h, srcW: nw, srcH: nh, resized: !isSvg && k<1, hasAlpha, isSvg, canvas, name, size: file.size };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* Step 36: text handling.
   - Long text / big sizes shrink just enough to stay fully on the page (per page, after rotation).
   - Text the built-in PDF font cannot write (₹, Hindi, Arabic, Chinese, emoji …) is drawn by the browser, which knows every
     script, and stamped as a sharp transparent image instead of failing. */
function wmFitScale(w,h,angleDeg,vw,vh){
  const r=angleDeg*Math.PI/180, c=Math.abs(Math.cos(r)), s=Math.abs(Math.sin(r));
  const bw=w*c+h*s, bh=w*s+h*c, margin=0.94;
  const f=Math.min(1, (vw*margin)/bw, (vh*margin)/bh);
  return (isFinite(f) && f>0) ? f : 1;
}
function wmCanEncode(font,text){ try{ font.widthOfTextAtSize(text,12); return true; }catch(e){ return false; } }
function wmRenderTextRaster(text,sizePt,hex,o){
  const fkey=(o&&o.fam)||'helv', bold=!o||o.bold!==false, italic=!!(o&&o.italic);
  const stack=fkey==='times'?'"Times New Roman",Times,Georgia,"Noto Serif",serif':fkey==='cour'?'"Courier New",Courier,"Noto Sans Mono",monospace':'"Noto Sans","Segoe UI","Nirmala UI","Noto Sans Devanagari","Noto Sans Arabic","Noto Sans CJK SC","Apple Color Emoji","Segoe UI Emoji",system-ui,-apple-system,Roboto,Arial,sans-serif';
  const weight=(italic?'italic ':'')+(bold?'bold ':'');
  let K=4, px=sizePt*K;
  const mc=document.createElement('canvas'), mctx=mc.getContext('2d');
  mctx.font=weight+px+'px '+stack;
  let tw=mctx.measureText(text).width, pad=px*0.15;
  const q=Math.min(1, 8000/(tw+pad*2));                       /* keep the picture within browser canvas limits */
  if(q<1){ K*=q; px=sizePt*K; mctx.font=weight+px+'px '+stack; tw=mctx.measureText(text).width; pad=px*0.15; }
  mc.width=mc.height=0;
  const W=Math.max(1,Math.ceil(tw+pad*2)), H=Math.max(1,Math.ceil(px*1.4));
  const canvas=document.createElement('canvas'); canvas.width=W; canvas.height=H;
  const ctx=canvas.getContext('2d');
  ctx.font=weight+px+'px '+stack; ctx.fillStyle=hex; ctx.textBaseline='middle';
  ctx.fillText(text,pad,H/2);
  return { canvas, wPt:W/K, hPt:H/K };
}

/* Step 33: where the visible page really is. Pages can have a rotation, a crop box and a media box that does not start at 0,0.
   The stamp is centred on the visible area and turned by the page rotation, so it looks the same as the live preview. */
function wmPageGeo(page){
  const mb = page.getMediaBox();
  let cb = mb;
  try{ cb = page.getCropBox() || mb; }catch(e){}
  let x0=Math.max(mb.x,cb.x), y0=Math.max(mb.y,cb.y);
  let x1=Math.min(mb.x+mb.width,cb.x+cb.width), y1=Math.min(mb.y+mb.height,cb.y+cb.height);
  let x=x0, y=y0, w=x1-x0, h=y1-y0;
  if(!(w>1 && h>1)){ x=mb.x; y=mb.y; w=mb.width; h=mb.height; }
  let rot = 0;
  try{ rot = page.getRotation().angle || 0; }catch(e){}
  rot = ((Math.round(rot)%360)+360)%360;
  if(rot%90!==0) rot = 0;
  const swap = rot===90 || rot===270;
  return { cx:x+w/2, cy:y+h/2, vw: swap?h:w, vh: swap?w:h, rot, ox:x, oy:y, uw:w, uh:h };
}
/* bottom-left corner that puts the centre of a w x h box at (cx,cy) once the box is turned by angleDeg about that corner */
function wmCorner(w,h,angleDeg,cx,cy){
  const r=angleDeg*Math.PI/180, c=Math.cos(r), s=Math.sin(r);
  return { x: cx-((w/2)*c-(h/2)*s), y: cy-((w/2)*s+(h/2)*c) };
}

/* Step 59: "behind the page content". pdf-lib adds what it draws as a new content stream at the END of the page's list,
   so the watermark lands on top. Moving that stream to the FRONT puts it underneath the page's own text and pictures. */
function wmSendBehind(page){
  const ref = page.contentStreamRef;
  if(!ref) return;
  const arr = page.node.Contents();
  if(arr && typeof arr.indexOf==='function' && typeof arr.remove==='function' && typeof arr.insert==='function'){
    const i = arr.indexOf(ref);
    if(i>0){ arr.remove(i); arr.insert(0, ref); }
  }
}
/* Step 57: text style. fam = 'helv' | 'times' | 'cour'; bold defaults to on (the old look), italic to off */
function wmFontName(o){
  const f=(o&&o.fam)||'helv', b=!o||o.bold!==false, i=!!(o&&o.italic);
  const base={helv:'Helvetica',times:'Times',cour:'Courier'}[f]||'Helvetica';
  if(base==='Times') return 'Times'+'Roman'+(b&&i?'BoldItalic':b?'Bold':i?'Italic':'');
  return base+(b&&i?'BoldOblique':b?'Bold':i?'Oblique':'');
}
function wmCssFont(o,px){
  const f=(o&&o.fam)||'helv', b=!o||o.bold!==false, i=!!(o&&o.italic);
  const family={helv:'Helvetica, Arial, sans-serif',times:'"Times New Roman", Times, serif',cour:'"Courier New", Courier, monospace'}[f]||'Helvetica, Arial, sans-serif';
  return (i?'italic ':'')+(b?'bold ':'')+px+'px '+family;
}
/* Step 56: where the stamp goes. Positions are worked out on the page as you see it (u to the right, v upwards, in points).
   wmUserPoint turns such a point into the PDF's own coordinates for turned / cropped pages. One copy, used by the
   live preview, by Apply & Download and by the self-check. */
function wmUserPoint(geo,u,v){
  const x=geo.ox, y=geo.oy, w=geo.uw, h=geo.uh;
  if(geo.rot===90)  return { x:x+w-v, y:y+u };
  if(geo.rot===180) return { x:x+w-u, y:y+h-v };
  if(geo.rot===270) return { x:x+v,   y:y+h-u };
  return { x:x+u, y:y+v };
}
/* w x h = the stamp's size (already shrunk to fit), angleDeg = its angle on screen, vw x vh = the visible page.
   o: { pos:'c'|'tl'|'tc'|'tr'|'ml'|'mr'|'bl'|'bc'|'br', margin (pt), tile:true|false, spacing (0..3 of the stamp's smaller side) }
   returns the centres of every copy to draw: [{u,v}] */
function wmPlacements(w,h,angleDeg,vw,vh,o){
  o = o || {};
  const r=angleDeg*Math.PI/180, c=Math.cos(r), s=Math.sin(r);
  const bw=w*Math.abs(c)+h*Math.abs(s), bh=w*Math.abs(s)+h*Math.abs(c);
  if(o.tile){
    const sp = (typeof o.spacing==='number' && isFinite(o.spacing) && o.spacing>=0) ? Math.min(o.spacing,3) : 1;
    const gap = sp*Math.max(1,Math.min(w,h));
    let sa=w+gap, sb=h+gap;
    const est=(vw+bw)*(vh+bh)/(sa*sb);
    if(est>500){ const k=Math.sqrt(est/500); sa*=k; sb*=k; }   /* never more than about 500 copies */
    const diag=Math.hypot(vw,vh), N=Math.ceil(diag/sa)+1, M=Math.ceil(diag/sb)+1, out=[];
    for(let j=-M;j<=M;j++){
      const off=(Math.abs(j)%2)?sa/2:0;                              /* every other row is shifted half a step */
      for(let i=-N;i<=N;i++){
        const a=i*sa+off, b=j*sb;
        const u=vw/2+a*c-b*s, v=vh/2+a*s+b*c;
        if(Math.abs(u-vw/2)<=(vw+bw)/2 && Math.abs(v-vh/2)<=(vh+bh)/2) out.push({u,v});
      }
    }
    return out.length ? out : [{u:vw/2,v:vh/2}];
  }
  if(o.pos==='custom' && isFinite(o.cx) && isFinite(o.cy))
    return [{ u:Math.min(1,Math.max(0,o.cx))*vw, v:Math.min(1,Math.max(0,o.cy))*vh }];
  const pos=o.pos||'c', m=(typeof o.margin==='number' && isFinite(o.margin)) ? Math.max(0,o.margin) : 24;
  const row = pos==='c' ? 'm' : pos.charAt(0), col = pos==='c' ? 'c' : pos.charAt(1);
  let u=vw/2, v=vh/2;
  if(bw+2*m<=vw){ if(col==='l') u=m+bw/2; else if(col==='r') u=vw-m-bw/2; }
  if(bh+2*m<=vh){ if(row==='t') v=vh-m-bh/2; else if(row==='b') v=m+bh/2; }
  return [{u,v}];
}

/* Step 40: one copy of the watermark drawing and one copy of the stamping, used by the live preview, by
   Apply & Download, and by the self-check below, so what you see is what is saved. */
function wmCanvasPng(canvas){
  return new Promise((res,rej)=>{
    if(canvas.toBlob) canvas.toBlob(b=>b ? b.arrayBuffer().then(res,rej) : rej(new Error('This picture could not be prepared.')),'image/png');
    else res(canvas.toBuffer('image/png'));
  });
}
/* paints the watermark on a transparent canvas W x H that stands for a page pageW x pageH points; returns a short note */
function wmPaintOverlay(ctx,W,H,pageW,pageH,o){
  ctx.clearRect(0,0,W,H);
  const k=W/pageW; let note='';
  const rot=-o.angle*Math.PI/180;                           /* PDF angles run counter-clockwise */
  if(o.mode==='text'){
    const mt = o.metrics ? o.metrics(o.text,o.size,wmFontName(o)) : (()=>{ const ok=wmCanEncode(o.font,o.text); return {ok, w:ok?o.font.widthOfTextAtSize(o.text,o.size):0, h:ok?o.font.heightAtSize(o.size):0}; })();
    const alpha = isNaN(o.opacity) ? 0.25 : o.opacity;
    if(mt.ok){
      const w=mt.w, h=mt.h, f=wmFitScale(w,h,o.angle,pageW,pageH);
      if(f<0.999) note='text shrunk to fit this page';
      const pts=wmPlacements(w*f,h*f,o.angle,pageW,pageH,o);
      ctx.save();
      ctx.fillStyle=o.hex;
      ctx.font=wmCssFont(o,o.size*f*k);
      const m=ctx.measureText(o.text).width || 1;
      for(const p of pts){
        ctx.save();
        ctx.translate(p.u*k,H-p.v*k); ctx.rotate(rot); ctx.globalAlpha=alpha;
        ctx.scale((w*f*k)/m,1);                             /* match the PDF font's exact text width */
        ctx.fillText(o.text,-m/2,(h*f*k)/2);
        ctx.restore();
      }
      ctx.restore();
    } else {
      const ras = (o.raster||wmRenderTextRaster)(o.text,o.size,o.hex,o);
      const f=wmFitScale(ras.wPt,ras.hPt,o.angle,pageW,pageH);
      note = f<0.999 ? 'text shrunk to fit this page · added as an image' : 'added as an image (not selectable)';
      for(const p of wmPlacements(ras.wPt*f,ras.hPt*f,o.angle,pageW,pageH,o)){
        ctx.save();
        ctx.translate(p.u*k,H-p.v*k); ctx.rotate(rot); ctx.globalAlpha=alpha;
        ctx.drawImage(ras.canvas,-ras.wPt*f*k/2,-ras.hPt*f*k/2,ras.wPt*f*k,ras.hPt*f*k);
        ctx.restore();
      }
    }
  } else if(o.logo){
    const ang=o.imgAngle||0;
    let tw=pageW*(o.scalePct/100)*k, th=o.logo.height*(tw/o.logo.width);
    const f=(ang%180===0)?1:wmFitScale(tw/k,th/k,ang,pageW,pageH);   /* a turned logo is shrunk to fit the page */
    if(f<0.999) note='logo shrunk to fit this page';
    tw*=f; th*=f;
    for(const p of wmPlacements(tw/k,th/k,ang,pageW,pageH,o)){
      ctx.save(); ctx.globalAlpha=o.imgOpacity;
      ctx.translate(p.u*k,H-p.v*k); ctx.rotate(-ang*Math.PI/180);
      ctx.drawImage(o.logo,-tw/2,-th/2,tw,th);
      ctx.restore();
    }
  }
  return note;
}
/* stamps every page of a pdf-lib document. o = {mode:'text'|'image', text,size,opacity,angle,hex | logoBytes,scalePct,imgOpacity}
   hooks (optional): phase(message), page(done,total) */
async function wmStampDoc(doc,o,hooks){
  hooks = hooks || {};
  const pages = doc.getPages(), n = pages.length;
  let shrunkPages = 0, rasterMode = false, done = 0;
  const tick = async ()=>{ done++; if(hooks.page) await hooks.page(done,n); };
  const skip = i => !!(o.pageIdx && !o.pageIdx.has(i));
  if(o.mode==='text'){
    const {r,g,b} = hexToRgb01(o.hex);
    if(hooks.phase) hooks.phase('Preparing the text…');
    const font = await doc.embedFont(PDFLib.StandardFonts[wmFontName(o)]);
    rasterMode = !wmCanEncode(font,o.text);
    if(!rasterMode){
      const tw = font.widthOfTextAtSize(o.text,o.size), th = font.heightAtSize(o.size);
      for(let pi=0; pi<pages.length; pi++){
        const page = pages[pi];
        if(skip(pi)){ await tick(); continue; }
        const geo = wmPageGeo(page);
        const f = wmFitScale(tw,th,o.angle,geo.vw,geo.vh);
        if(f<0.999) shrunkPages++;
        const a = o.angle + geo.rot;                        /* turn with the page so the angle looks right on screen */
        for(const p of wmPlacements(tw*f,th*f,o.angle,geo.vw,geo.vh,o)){
          const c = wmUserPoint(geo,p.u,p.v), pos = wmCorner(tw*f,th*f,a,c.x,c.y);
          page.drawText(o.text,{ x:pos.x, y:pos.y, size:o.size*f, font, color:PDFLib.rgb(r,g,b), opacity:o.opacity, rotate:PDFLib.degrees(a) });
        }
        if(o.behind) wmSendBehind(page);
        await tick();
      }
    } else {
      if(hooks.phase) hooks.phase('Preparing the text as an image…');
      const ras = wmRenderTextRaster(o.text,o.size,o.hex,o);
      let bytes;
      try{ bytes = await wmCanvasPng(ras.canvas); }catch(e){ throw new Error('This text could not be prepared. Try shorter text.'); }
      finally{ ras.canvas.width=ras.canvas.height=0; }
      const img = await doc.embedPng(bytes);
      for(let pi=0; pi<pages.length; pi++){
        const page = pages[pi];
        if(skip(pi)){ await tick(); continue; }
        const geo = wmPageGeo(page);
        const f = wmFitScale(ras.wPt,ras.hPt,o.angle,geo.vw,geo.vh);
        if(f<0.999) shrunkPages++;
        const a = o.angle + geo.rot;
        for(const p of wmPlacements(ras.wPt*f,ras.hPt*f,o.angle,geo.vw,geo.vh,o)){
          const c = wmUserPoint(geo,p.u,p.v), pos = wmCorner(ras.wPt*f,ras.hPt*f,a,c.x,c.y);
          page.drawImage(img,{ x:pos.x, y:pos.y, width:ras.wPt*f, height:ras.hPt*f, rotate:PDFLib.degrees(a), opacity:o.opacity });
        }
        if(o.behind) wmSendBehind(page);
        await tick();
      }
    }
  } else {
    if(hooks.phase) hooks.phase('Preparing the logo…');
    const img = await doc.embedPng(o.logoBytes);
    for(let pi=0; pi<pages.length; pi++){
      const page = pages[pi];
      if(skip(pi)){ await tick(); continue; }
      const geo = wmPageGeo(page);
      const ang = o.imgAngle || 0;
      let tw = geo.vw*(o.scalePct/100), th = img.height*(tw/img.width);
      const f = (ang%180===0) ? 1 : wmFitScale(tw,th,ang,geo.vw,geo.vh);
      if(f<0.999) shrunkPages++;
      tw*=f; th*=f;
      const a = ang + geo.rot;
      for(const p of wmPlacements(tw,th,ang,geo.vw,geo.vh,o)){
        const c = wmUserPoint(geo,p.u,p.v), pos = wmCorner(tw,th,a,c.x,c.y);
        page.drawImage(img,{ x:pos.x, y:pos.y, width:tw, height:th, rotate:PDFLib.degrees(a), opacity:o.imgOpacity });
      }
      if(o.behind) wmSendBehind(page);
      await tick();
    }
  }
  return { shrunkPages, rasterMode };
}

/* Step 40: self-check. Builds small test pages (turned, cropped, odd sizes), stamps them with the real wmStampDoc,
   draws the same watermark the way the live preview does (wmPaintOverlay), and compares where the ink lands.
   env (optional, for automated runs): { docOptions: extra pdf.js getDocument options } */
async function wmRunSelfTest(onRow, env){
  const SCALE = 0.6, docOpts = (env && env.docOptions) || {};
  const trash = [];                                   /* test canvases are emptied after every case so long runs stay light on phones */
  const mk = ()=>{ const c = document.createElement('canvas'); trash.push(c); return c; };
  const tmp = await PDFLib.PDFDocument.create();
  const font = await tmp.embedFont(PDFLib.StandardFonts.HelveticaBold);

  const lc = mk(); lc.width = 240; lc.height = 120;
  { const c = lc.getContext('2d'); c.fillStyle = '#1d4ed8'; c.fillRect(0,0,240,120); c.fillStyle = '#f59e0b'; c.beginPath(); c.arc(70,60,40,0,Math.PI*2); c.fill(); }
  const logoBytes = await wmCanvasPng(lc);

  const specs = [
    {name:'Letter, upright', w:612, h:792},
    {name:'A4 turned 90°', w:595, h:842, rot:90},
    {name:'Turned 180°', w:612, h:792, rot:180},
    {name:'Turned 270°', w:420, h:595, rot:270},
    {name:'Very tall page', w:300, h:1000},
    {name:'Cropped, offset origin', w:612, h:792, mb:[50,40,612,792], cb:[100,120,500,580]},
    {name:'Cropped and turned 90°', w:612, h:792, mb:[0,0,612,792], cb:[60,100,400,500], rot:90}
  ];
  const cases = [
    {label:'text 45°', o:{mode:'text', text:'CONFIDENTIAL', size:40, opacity:0.6, angle:45, hex:'#cc0000'}, tol:0.035},
    {label:'long text, auto-fit', o:{mode:'text', text:'THIS IS A VERY LONG WATERMARK LINE', size:120, opacity:0.6, angle:30, hex:'#0044cc'}, tol:0.035},
    {label:'non-Latin text (image)', o:{mode:'text', text:'₹ नमस्ते 你好', size:60, opacity:0.6, angle:20, hex:'#007a33'}, tol:0.035, raster:true},
    {label:'logo', o:{mode:'image', logoBytes, scalePct:40, imgOpacity:0.7}, tol:0.02, logo:true},
    {label:'text top-left', o:{mode:'text', text:'DRAFT', size:40, opacity:0.6, angle:0, hex:'#cc0000', pos:'tl'}, tol:0.035},
    {label:'text bottom-right 45°', o:{mode:'text', text:'DRAFT', size:36, opacity:0.6, angle:45, hex:'#0044cc', pos:'br'}, tol:0.035},
    {label:'text middle-left', o:{mode:'text', text:'COPY', size:36, opacity:0.6, angle:90, hex:'#007a33', pos:'ml'}, tol:0.035},
    {label:'logo bottom-left', o:{mode:'image', logoBytes, scalePct:25, imgOpacity:0.7, pos:'bl'}, tol:0.02, logo:true},
    {label:'text tiled', o:{mode:'text', text:'DRAFT', size:24, opacity:0.6, angle:30, hex:'#0044cc', tile:true, spacing:1}, tol:0.035},
    {label:'Times italic', o:{mode:'text', text:'Draft copy', size:44, opacity:0.6, angle:20, hex:'#7a0033', fam:'times', italic:true}, tol:0.035},
    {label:'Courier regular', o:{mode:'text', text:'CONFIDENTIAL', size:30, opacity:0.6, angle:0, hex:'#333333', fam:'cour', bold:false, pos:'bc'}, tol:0.035},
    {label:'Times bold italic tiled', o:{mode:'text', text:'Sample', size:26, opacity:0.6, angle:45, hex:'#0044cc', fam:'times', italic:true, tile:true, spacing:1}, tol:0.035},
    {label:'logo turned 30°', o:{mode:'image', logoBytes, scalePct:35, imgOpacity:0.7, imgAngle:30}, tol:0.02, logo:true},
    {label:'logo turned -20° bottom-right', o:{mode:'image', logoBytes, scalePct:25, imgOpacity:0.7, imgAngle:-20, pos:'br'}, tol:0.02, logo:true},
    {label:'logo turned 45° tiled', o:{mode:'image', logoBytes, scalePct:20, imgOpacity:0.7, imgAngle:45, tile:true, spacing:0.5}, tol:0.02, logo:true},
    {label:'text behind content', o:{mode:'text', text:'DRAFT', size:40, opacity:0.6, angle:45, hex:'#cc0000', behind:true}, tol:0.035},
    {label:'logo behind, tiled', o:{mode:'image', logoBytes, scalePct:20, imgOpacity:0.7, tile:true, spacing:0.5, behind:true}, tol:0.02, logo:true},
    {label:'text dragged to a custom spot', o:{mode:'text', text:'DRAFT', size:36, opacity:0.6, angle:30, hex:'#cc0000', pos:'custom', cx:0.25, cy:0.8}, tol:0.035},
    {label:'logo dragged to a custom spot', o:{mode:'image', logoBytes, scalePct:25, imgOpacity:0.7, pos:'custom', cx:0.7, cy:0.3}, tol:0.02, logo:true},
    {label:'logo tiled', o:{mode:'image', logoBytes, scalePct:20, imgOpacity:0.7, tile:true, spacing:0.5}, tol:0.02, logo:true}
  ];

  async function render(bytes){
    const pdfDoc = await pdfjsLib.getDocument(Object.assign({data:new Uint8Array(bytes)}, docOpts)).promise;
    const pg = await pdfDoc.getPage(1);
    const v1 = pg.getViewport({scale:1}), vp = pg.getViewport({scale:SCALE});
    const cv = mk(); cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0,0,cv.width,cv.height);
    await pg.render({canvasContext:ctx, viewport:vp}).promise;
    try{ pg.cleanup(); await pdfDoc.destroy(); }catch(e){}
    return { cv, ctx, pageW:v1.width, pageH:v1.height };
  }
  function ink(cv){
    const W = cv.width, H = cv.height, d = cv.getContext('2d').getImageData(0,0,W,H).data;
    const mask = new Uint8Array(W*H); let minx=W, miny=H, maxx=-1, maxy=-1, n=0, sx=0, sy=0;
    for(let y=0;y<H;y++) for(let x=0;x<W;x++){
      const i=(y*W+x)*4;
      if(Math.min(d[i],d[i+1],d[i+2]) < 235){ mask[y*W+x]=1; n++; sx+=x; sy+=y; if(x<minx)minx=x; if(x>maxx)maxx=x; if(y<miny)miny=y; if(y>maxy)maxy=y; }
    }
    return { W, H, mask, n, minx, miny, maxx, maxy, cx:n?sx/n:0, cy:n?sy/n:0 };
  }
  trash.length = 0;                                   /* keep the logo canvas; only what is made from here on is emptied */
  let passed = 0, failed = 0;
  for(const spec of specs){
    for(const cs of cases){
      const title = spec.name + ' · ' + cs.label;
      try{
        const d = await PDFLib.PDFDocument.create();
        const p = d.addPage([spec.w, spec.h]);
        if(spec.mb) p.setMediaBox(spec.mb[0], spec.mb[1], spec.mb[2], spec.mb[3]);
        if(spec.cb) p.setCropBox(spec.cb[0], spec.cb[1], spec.cb[2], spec.cb[3]);
        if(spec.rot) p.setRotation(PDFLib.degrees(spec.rot));
        const before = await render(await d.save());
        await wmStampDoc(d, cs.o);
        const after = await render(await d.save());

        /* the preview's drawing, on the same white page */
        const ov = mk(); ov.width = before.cv.width; ov.height = before.cv.height;
        const cf = cs.o.mode==='text' ? await tmp.embedFont(PDFLib.StandardFonts[wmFontName(cs.o)]) : font;
        const popts = Object.assign({}, cs.o, { font: cf, logo: cs.logo ? lc : null });
        wmPaintOverlay(ov.getContext('2d'), ov.width, ov.height, before.pageW, before.pageH, popts);
        const pv = mk(); pv.width = ov.width; pv.height = ov.height;
        const pc = pv.getContext('2d'); pc.fillStyle = '#fff'; pc.fillRect(0,0,pv.width,pv.height); pc.drawImage(ov,0,0);

        const A = ink(pv), B = ink(after.cv), W = A.W, H = A.H;
        const problems = [];
        if(Math.abs(before.cv.width-after.cv.width)>1 || Math.abs(before.cv.height-after.cv.height)>1) problems.push('page size changed');
        if(!A.n) problems.push('preview drew nothing');
        if(!B.n) problems.push('saved PDF shows no watermark');
        let detail = '';
        if(A.n && B.n){
          const dx = Math.max(Math.abs(A.minx-B.minx), Math.abs(A.maxx-B.maxx)), dy = Math.max(Math.abs(A.miny-B.miny), Math.abs(A.maxy-B.maxy));
          const dc = Math.hypot(A.cx-B.cx, A.cy-B.cy), ratio = B.n/A.n;
          let inter = 0, uni = 0;
          for(let i=0;i<A.mask.length;i++){ const a=A.mask[i], b=B.mask[i]; if(a&&b) inter++; if(a||b) uni++; }
          const iou = uni ? inter/uni : 0;
          const tolX = cs.tol*W + 2, tolY = cs.tol*H + 2;
          if(dx>tolX || dy>tolY) problems.push('position differs by up to '+Math.round(Math.max(dx/W,dy/H)*1000)/10+'% of the page');
          if(dc>0.02*Math.min(W,H)+1) problems.push('centre differs by '+Math.round(dc/Math.min(W,H)*1000)/10+'%');
          if(cs.logo ? (iou<0.9) : (ratio<0.5 || ratio>2)) problems.push(cs.logo ? 'logo overlap only '+Math.round(iou*100)+'%' : 'amount of ink differs ('+ratio.toFixed(2)+'×)');
          detail = 'off ' + (Math.round(Math.max(dx/W,dy/H)*1000)/10) + '% · centre ' + (Math.round(dc/Math.min(W,H)*1000)/10) + '%' + (cs.logo ? ' · overlap ' + Math.round(iou*100) + '%' : '');
        }
        if(problems.length){ failed++; onRow({ok:false, title, detail: problems.join('; ')}); }
        else { passed++; onRow({ok:true, title, detail}); }
      }catch(e){
        failed++; onRow({ok:false, title, detail:'could not run: ' + ((e && e.message) || e)});
      }
      trash.splice(0).forEach(c=>{ c.width = 0; c.height = 0; });
      if(env && env.yield) await env.yield();
    }
  }
  return { passed, failed, total: passed+failed };
}

// =============================================================================
// 7. WATERMARK
// =============================================================================
let watermarkFile = null, wmCheckSeq = 0, wmBlocked = false;
let wmCustom = null;                       /* Step 60: spot chosen by dragging in the preview, as fractions of the page: {x, y} (y upwards) */

/* Step 56: position grid + tile controls, read the same way by the preview and by Apply & Download */
function wmLayoutOpts(){
  const g = id => document.getElementById(id);
  const r = document.querySelector('input[name="watermark-pos"]:checked');
  const sp = parseFloat(g('watermark-tile-gap').value);
  return { pos: r ? r.value : (wmCustom ? 'custom' : 'c'), cx: wmCustom ? wmCustom.x : undefined, cy: wmCustom ? wmCustom.y : undefined, tile: !!g('watermark-tile').checked, spacing: isNaN(sp) ? 1 : sp/100,
    behind: !!g('watermark-behind').checked, fam: g('watermark-font').value, bold: !!g('watermark-bold').checked, italic: !!g('watermark-italic').checked };
}

/* Step 38: look at the PDF the moment it is chosen. pdf.js tells us whether a password is needed to open it;
   pdf-lib tells us whether it is encrypted / edit-restricted (stamping such a file would damage it). */
function wmShowCheck(kind, text, sub){
  const box = document.getElementById('wm-check');
  box.hidden = false; box.className = 'wm-check' + (kind ? ' ' + kind : '');
  box.setAttribute('role', kind === 'err' ? 'alert' : 'status');   /* problems are read out straight away */
  box.textContent = text;
  if(sub){ const sm = document.createElement('small'); sm.textContent = sub; box.appendChild(sm); }
}
async function wmInspectPdf(file){
  const bytes = await file.arrayBuffer();
  let pages = 0, encrypted = false, parsed = false;
  try{
    const d = await PDFDocument.load(bytes, {ignoreEncryption:true, updateMetadata:false, throwOnInvalidObject:false});
    parsed = true; encrypted = d.isEncrypted; pages = d.getPageCount();
  }catch(e){}
  let needPw = false, jsOk = false;
  try{
    const doc = await pdfjsLib.getDocument({data:new Uint8Array(bytes.slice(0))}).promise;
    jsOk = true; if(!pages) pages = doc.numPages;
    try{ doc.destroy(); }catch(e){}
  }catch(e){ if(e && (e.name === 'PasswordException' || e.code === 1 || e.code === 2)) needPw = true; }
  if(needPw) return {kind:'password'};
  if(!parsed && !jsOk) return {kind:'invalid'};
  if(!parsed) return {kind:'unsupported', pages};
  if(encrypted) return {kind:'restricted', pages};
  if(pages < 1) return {kind:'invalid'};
  return {kind:'ok', pages, size:file.size};
}
async function wmInspectUpload(file){
  const my = ++wmCheckSeq;
  const go = document.getElementById('watermark-go'), hint = document.getElementById('watermark-hint');
  wmBlocked = false;
  go.disabled = true;
  wmShowCheck('', 'Checking the file…');
  let r;
  try{ r = await wmInspectPdf(file); }catch(e){ r = {kind:'invalid'}; }
  if(my !== wmCheckSeq) return;                              /* a newer file was chosen meanwhile */
  const fix = 'Fix this, then choose the file again.';
  if(r.kind === 'ok'){
    wmShowCheck(r.pages > 300 ? 'warn' : 'ok',
      '✓ Ready — ' + r.pages + ' page' + (r.pages === 1 ? '' : 's') + ' · ' + formatBytes(r.size),
      r.pages > 300 ? 'This is a long document, so stamping may take a while. You can cancel at any time.' : '');
    go.disabled = false; hint.hidden = true;
    return;
  }
  wmBlocked = true;
  const msg = {
    password: ['This PDF needs a password to open.', 'Use the Unlock tool in this toolkit, or remove the password in your PDF reader. ' + fix],
    restricted: ['This PDF is protected (it is encrypted or has editing restrictions).', 'A watermark can’t be added without risking a damaged file. Remove the protection in your PDF reader first. ' + fix],
    unsupported: ['The preview can open this PDF, but the watermark tool can’t edit its structure.', 'Try re-saving it with “Print to PDF” in your PDF reader. ' + fix],
    invalid: ['This doesn’t look like a valid PDF.', 'The file may be damaged or not really a PDF. ' + fix]
  }[r.kind] || ['This file can’t be used.', fix];
  wmShowCheck('err', msg[0], msg[1]);
  hint.hidden = false; hint.textContent = 'Fix the problem above to enable.';
}
/* Step 38: plain-language errors for stamping */
function wmErrorText(err){
  const n = err && err.name, m = (err && err.message) || '';
  if(n === 'ProtectedPdfError') return 'This PDF is protected, so a watermark can’t be added safely. Remove the protection in your PDF reader, then choose it again.';
  if(/logo|image/i.test(m) && !/memory/i.test(m) && n !== 'CancelError') return m;
  const f = friendlyError(err);
  return (m && f === m) ? 'Something went wrong while stamping (' + m + '). Try again, or re-save the PDF from your PDF reader first.' : f;
}
const wmYield = () => new Promise(r => setTimeout(r, 0));
async function wmTick(i, n, what){
  if(i % 4 === 0 || i === n){
    setStatus('watermark-status', what + ' page ' + i + ' of ' + n + '…');
    await wmYield();                                         /* lets the screen update and Cancel respond */
  }
}
setupDrop('watermark-drop','watermark-input', files=>{
  if(!files.length) return;
  watermarkFile = files[0];
  document.getElementById('watermark-filename').textContent = watermarkFile.name;
  document.getElementById('watermark-go').disabled = true;
  document.getElementById('watermark-hint').hidden = true;
  setStatus('watermark-status','');
  wmInspectUpload(watermarkFile);
  if(window.wmPreviewLoad) window.wmPreviewLoad(watermarkFile);
}, false, isPdfFile, 'watermark-status');

/* Step 30: live % read-outs next to the sliders, and number boxes stay inside their allowed range */
(function(){
  function bindVal(rangeId, outId){
    const r=document.getElementById(rangeId), o=document.getElementById(outId);
    const upd=()=>{ const p=Math.round(parseFloat(r.value)*100); o.textContent = p+'%'; r.setAttribute('aria-valuetext', p+' percent'); };
    r.addEventListener('input', upd); upd();
  }
  bindVal('watermark-opacity','watermark-opacity-val');
  bindVal('watermark-img-opacity','watermark-img-opacity-val');
  ['watermark-size','watermark-angle','watermark-img-scale','watermark-img-angle'].forEach(id=>{
    const el=document.getElementById(id);
    el.addEventListener('change', ()=>{
      const min=parseFloat(el.min), max=parseFloat(el.max);
      let v=parseFloat(el.value);
      if(isNaN(v)) v = (id==='watermark-angle' || id==='watermark-img-angle') ? 0 : parseFloat(el.defaultValue);
      el.value = Math.min(max, Math.max(min, v));
    });
  });
})();

document.querySelectorAll('input[name="watermark-type"]').forEach(radio => {
  radio.addEventListener('change', e=>{
    if(e.target.value === 'text'){
      document.getElementById('watermark-text-block').style.display = 'flex';
      document.getElementById('watermark-image-block').style.display = 'none';
    } else {
      document.getElementById('watermark-text-block').style.display = 'none';
      document.getElementById('watermark-image-block').style.display = 'flex';
    }
  });
});


/* Step 31: real-time preview. Page 1 of the chosen PDF is drawn with pdf.js and the watermark is painted over it
   with the same size, angle, colour, opacity and centring that the real stamping below uses. */
(function(){
  const $=id=>document.getElementById(id);
  const box=$('wm-prev'), stage=$('wm-prev-stage'), empty=$('wm-prev-empty'), pageEl=$('wm-prev-page');
  const base=$('wm-prev-base'), ov=$('wm-prev-ov'), cap=$('wm-prev-cap');
  let pdf=null, pdfPage=null, pageW=0, pageH=0, total=0, tok=0, font=null, fonts=null, raf=0, renderTask=null, cssW=0;
  let logo=null;

  /* Step 37: speed. Pages are fetched once, drawn page bitmaps are kept (newest few, within a memory budget),
     the next page is prepared while you look at this one, and text measuring / text pictures are reused. */
  const pageCache=new Map();
  const bmpCache=new Map(); let bmpPixels=0;
  const BMP_MAX_ENTRIES=8, BMP_MAX_PIXELS=20e6, BMP_MAX_ONE=12e6;
  function getPg(n){
    let p=pageCache.get(n);
    if(!p){ p=pdf.getPage(n); pageCache.set(n,p); p.catch(()=>pageCache.delete(n)); }
    return p;
  }
  function bmpGet(key){
    const c=bmpCache.get(key);
    if(c){ bmpCache.delete(key); bmpCache.set(key,c); }
    return c||null;
  }
  function bmpPut(key,src){
    const px=src.width*src.height;
    if(px>BMP_MAX_ONE) return;
    if(bmpCache.has(key)){ const o=bmpCache.get(key); bmpPixels-=o.width*o.height; o.width=o.height=0; bmpCache.delete(key); }
    const c=document.createElement('canvas'); c.width=src.width; c.height=src.height;
    c.getContext('2d').drawImage(src,0,0);
    bmpCache.set(key,c); bmpPixels+=px;
    while(bmpCache.size>BMP_MAX_ENTRIES || bmpPixels>BMP_MAX_PIXELS){
      const k=bmpCache.keys().next().value, o=bmpCache.get(k);
      bmpPixels-=o.width*o.height; o.width=o.height=0; bmpCache.delete(k);
    }
  }
  function bmpClear(){ bmpCache.forEach(o=>{ o.width=o.height=0; }); bmpCache.clear(); bmpPixels=0; }
  const metricCache=new Map();
  function metrics(text,size,fk){
    const fnt=(fonts&&fonts[fk])||font;
    const key=(fk||'')+'|'+size+'|'+text;
    let m=metricCache.get(key);
    if(!m){
      const ok=wmCanEncode(fnt,text);
      m={ ok, w: ok?fnt.widthOfTextAtSize(text,size):0, h: ok?fnt.heightAtSize(size):0 };
      if(metricCache.size>200) metricCache.clear();
      metricCache.set(key,m);
    }
    return m;
  }
  const rasCache=new Map();
  function rasCached(text,size,hex,o){
    const key=((o&&o.fam)||'helv')+'|'+(o&&o.bold===false?0:1)+'|'+(o&&o.italic?1:0)+'|'+size+'|'+hex+'|'+text;
    let r=rasCache.get(key);
    if(!r){
      r=wmRenderTextRaster(text,size,hex,o);
      if(rasCache.size>=6){ const oldKey=rasCache.keys().next().value, old=rasCache.get(oldKey); if(old&&old.canvas) old.canvas.width=old.canvas.height=0; rasCache.delete(oldKey); }
      rasCache.set(key,r);
    }
    return r;
  }
  function rasClear(){ rasCache.forEach(r=>{ if(r&&r.canvas) r.canvas.width=r.canvas.height=0; }); rasCache.clear(); }
  let idleTimer=0;
  function prefetchNext(my){
    clearTimeout(idleTimer);
    idleTimer=setTimeout(async ()=>{
      let cv=null;
      try{
        if(my!==tok || !pdf || pageNo>=total) return;
        const n=pageNo+1, pg=await getPg(n);
        if(my!==tok || n!==pageNo+1) return;
        const vp1=pg.getViewport({scale:1}); if(!(vp1.width>0&&vp1.height>0)) return;
        const w=base.width, h=Math.max(1,Math.round(w*(vp1.height/vp1.width)));
        if(w*h>4e6) return;                                  /* only quick, small pages are prepared ahead */
        const key=n+'|'+w+'x'+h;
        if(bmpCache.has(key)) return;
        cv=document.createElement('canvas'); cv.width=w; cv.height=h;
        const t=pg.render({canvasContext:cv.getContext('2d'), background:'rgba(0,0,0,0)', viewport: pg.getViewport({scale:w/vp1.width})});
        await t.promise;
        if(my===tok && n===pageNo+1) bmpPut(key,cv);
      }catch(e){}
      finally{ if(cv) cv.width=cv.height=0; }
    }, 350);
  }

  async function ensureFont(){
    if(font) return font;
    const d=await PDFLib.PDFDocument.create();
    fonts={};
    for(const name of ['Helvetica','HelveticaBold','HelveticaOblique','HelveticaBoldOblique','TimesRoman','TimesRomanBold','TimesRomanItalic','TimesRomanBoldItalic','Courier','CourierBold','CourierOblique','CourierBoldOblique'])
      fonts[name]=await d.embedFont(PDFLib.StandardFonts[name]);
    font=fonts.HelveticaBold;
    return font;
  }
  function mode(){ return document.querySelector('input[name="watermark-type"]:checked').value; }

  const scrollEl=$('wm-prev-scroll'), pgNum=$('wm-prev-pgnum'), pgTot=$('wm-prev-pgtot');
  const bPrev=$('wm-prev-pgprev'), bNext=$('wm-prev-pgnext'), zOut=$('wm-prev-zout'), zIn=$('wm-prev-zin'), zVal=$('wm-prev-zval');
  const ZOOMS=[1,1.5,2,3];
  let pageNo=1, zoomIdx=0, navTok=0, baseCap='';

  function syncUi(){
    pgNum.value=pageNo; pgNum.max=total; pgNum.disabled=total<2;
    pgTot.textContent='/ '+total;
    bPrev.disabled=pageNo<=1; bNext.disabled=pageNo>=total;
    zOut.disabled=zoomIdx<=0; zIn.disabled=zoomIdx>=ZOOMS.length-1;
    zVal.textContent = zoomIdx===0 ? 'Fit' : Math.round(ZOOMS[zoomIdx]*100)+'%';
    zVal.setAttribute('aria-label', zoomIdx===0 ? 'Zoom: fit to width' : 'Zoom '+Math.round(ZOOMS[zoomIdx]*100)+'%. Press to reset to fit');
    baseCap = 'Page '+pageNo+' of '+total+' · live preview · the watermark goes on '+(total>1?'every page':'the page');
    cap.textContent = baseCap;
  }

  async function load(file){
    const my=++tok; navTok++;
    if(renderTask){ try{renderTask.cancel();}catch(e){} renderTask=null; }
    if(pdf){ try{pdf.destroy();}catch(e){} pdf=null; pdfPage=null; }
    pageCache.clear(); bmpClear(); metricCache.clear(); rasClear(); clearTimeout(idleTimer);
    stage.hidden=true; empty.hidden=false;
    empty.textContent = file.size>20*1048576 ? 'Loading preview… this is a large file, so it can take a moment.' : 'Loading preview…';
    try{
      await ensureFont();
      const data=new Uint8Array(await file.arrayBuffer());
      const doc=await pdfjsLib.getDocument({data}).promise;
      if(my!==tok){ try{doc.destroy();}catch(e){} return; }
      pdf=doc; total=doc.numPages; pageNo=1; zoomIdx=0;
      pdfPage=await getPg(1);
      if(my!==tok) return;
      const vp=pdfPage.getViewport({scale:1});
      pageW=vp.width; pageH=vp.height;
      scrollEl.scrollTop=0; scrollEl.scrollLeft=0;
      syncUi();
      empty.hidden=true; stage.hidden=false;
      await renderBase(my);
    }catch(e){
      if(my!==tok) return;
      pdf=null; pdfPage=null;
      empty.hidden=false;
      const en=e&&e.name;
      empty.textContent = en==='PasswordException' ? 'No preview: this PDF needs a password to open.'
        : (en==='InvalidPDFException'||en==='MissingPDFException') ? 'No preview: this does not look like a valid PDF.'
        : 'Preview unavailable for this file. You can still apply the watermark.';
    }
  }

  async function go(n){
    if(!pdf) return;
    n=Math.max(1,Math.min(total,Math.round(n)||1));
    if(n===pageNo){ syncUi(); return; }
    const my=tok, nav=++navTok;
    try{
      const pgObj=await getPg(n);
      if(my!==tok||nav!==navTok) return;
      pageNo=n; pdfPage=pgObj;
      const vp=pdfPage.getViewport({scale:1});
      pageW=vp.width; pageH=vp.height;
      scrollEl.scrollTop=0; scrollEl.scrollLeft=0;
      syncUi();
      await renderBase(my);
    }catch(e){ syncUi(); }
  }

  function setZoom(idx){
    idx=Math.max(0,Math.min(ZOOMS.length-1,idx));
    if(idx===zoomIdx) return;
    const sw=scrollEl.scrollWidth||1, sh=scrollEl.scrollHeight||1;
    const fx=(scrollEl.scrollLeft+scrollEl.clientWidth/2)/sw, fy=(scrollEl.scrollTop+scrollEl.clientHeight/2)/sh;
    zoomIdx=idx; syncUi();
    const pr=renderBase();                                    /* sizes are set synchronously, so the scroll position can be kept now */
    scrollEl.scrollLeft=fx*scrollEl.scrollWidth-scrollEl.clientWidth/2;
    scrollEl.scrollTop=fy*scrollEl.scrollHeight-scrollEl.clientHeight/2;
    return pr;
  }

  async function renderBase(my){
    if(!pdfPage || !(pageW>0 && pageH>0)) return;
    my = my || tok;
    const avail = box.clientWidth - 24;
    if(avail < 40) return;                                   /* tab hidden: ResizeObserver re-runs this when shown */
    const maxH = Math.max(200, window.innerHeight*0.38);
    const fitW = Math.floor(Math.min(avail, 460, maxH*pageW/pageH));
    cssW = Math.max(1, Math.floor(fitW*ZOOMS[zoomIdx]));
    const cssH = Math.round(cssW*pageH/pageW);
    const dpr = Math.min(window.devicePixelRatio||1, 2, 2600/cssW);
    scrollEl.style.maxHeight = Math.round(maxH)+'px';
    pageEl.style.width = cssW+'px'; pageEl.style.height = cssH+'px';
    base.width = ov.width = Math.max(1,Math.round(cssW*dpr));
    base.height = ov.height = Math.max(1,Math.round(cssH*dpr));
    if(renderTask){ try{renderTask.cancel();}catch(e){} renderTask=null; }
    const pgRef = pdfPage;
    const key = pageNo+'|'+base.width+'x'+base.height;
    const hit = bmpGet(key);
    if(hit){                                                 /* seen before at this size: no re-render */
      base.getContext('2d').drawImage(hit,0,0);
      draw(); prefetchNext(my);
      return;
    }
    const vp = pgRef.getViewport({scale: base.width/pageW});
    renderTask = pgRef.render({canvasContext: base.getContext('2d'), background:'rgba(0,0,0,0)', viewport: vp});
    const mine = renderTask;
    try{ await mine.promise; }catch(e){ return; }            /* cancelled by a newer render */
    if(my!==tok || pgRef!==pdfPage) return;
    bmpPut(key, base);
    draw(); prefetchNext(my);
  }

  function readOpts(){
    const num=(id,def,min,max)=>{ const v=parseFloat($(id).value); return Math.max(min,Math.min(max,isNaN(v)?def:v)); };
    return { mode:mode(), text:$('watermark-text').value.trim() || 'CONFIDENTIAL', size:num('watermark-size',40,6,400),
      opacity:num('watermark-opacity',0.25,0,1), angle:num('watermark-angle',0,-360,360), hex:$('watermark-color').value,
      logo, scalePct:num('watermark-img-scale',35,1,200), imgOpacity:num('watermark-img-opacity',0.3,0,1), imgAngle:num('watermark-img-angle',0,-360,360),
      font, metrics, raster:rasCached, ...wmLayoutOpts() };
  }
  function pageSetNow(){
    const t = $('watermark-pages').value.trim(), h = $('watermark-pages-hint');
    if(!t){ h.textContent = ''; h.className = 'hint'; return null; }
    const ix = parseRanges(t, total);
    if(!ix.length){ h.textContent = 'No valid pages — this PDF has ' + total + ' pages.'; h.className = 'hint err'; return new Set(); }
    h.className = 'hint';
    h.textContent = 'Watermark on ' + ix.length + ' of ' + total + ' pages: ' + compressPages(ix.slice().sort((a,b)=>a-b));
    return new Set(ix);
  }
  function draw(){
    if(!pdfPage || !font || !ov.width) return;
    const ps = pageSetNow();
    if(ps && !ps.has(pageNo-1)){
      ov.getContext('2d').clearRect(0,0,ov.width,ov.height);
      cap.textContent = baseCap + ' · no watermark on this page';
      return;
    }
    const note = wmPaintOverlay(ov.getContext('2d'), ov.width, ov.height, pageW, pageH, readOpts());
    if(mode()!=='text' && logo && logoPrep) showLogoInfo();
    cap.textContent = baseCap + (note ? ' · ' + note : '') + (wmCustom && !$('watermark-tile').checked ? ' · custom position (pick a square in Position to reset)' : '');
    const what = mode()==='text' ? 'text watermark “'+($('watermark-text').value.trim()||'CONFIDENTIAL')+'”' : (logo ? 'logo watermark' : 'watermark');
    ov.setAttribute('aria-label','Page '+pageNo+' of '+total+' with the '+what+' applied');
  }
  function schedule(){ if(!raf) raf=requestAnimationFrame(()=>{ raf=0; draw(); }); }

  const logoInfo=$('wm-logo-info'), logoThumb=$('wm-logo-thumb'), logoText=$('wm-logo-text');
  let logoPrep=null, logoErr=null, logoPromise=null, logoSeq=0;
  function fmtKB(n){ return n>=1048576 ? (n/1048576).toFixed(1)+' MB' : Math.max(1,Math.round(n/1024))+' KB'; }
  function esc(t){ return String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
  function showLogoInfo(){
    if(logoErr){
      logoInfo.hidden=false; logoInfo.className='wm-logo-info err';
      logoThumb.classList.add('none'); logoText.textContent=logoErr; return;
    }
    if(!logoPrep){ logoInfo.hidden=true; return; }
    logoInfo.hidden=false; logoInfo.className='wm-logo-info'; logoThumb.classList.remove('none');
    const c=logoThumb.getContext('2d'); c.clearRect(0,0,56,56);
    const r=Math.min(52/logoPrep.width,52/logoPrep.height), tw=logoPrep.width*r, th=logoPrep.height*r;
    c.drawImage(logoPrep.canvas,(56-tw)/2,(56-th)/2,tw,th);
    let extra=[];
    if(logoPrep.hasAlpha) extra.push('transparency kept');
    if(logoPrep.resized) extra.push('reduced to '+logoPrep.width+' × '+logoPrep.height+' px');
    let html='<span class="wm-ln-name">'+esc(logoPrep.name)+'</span>'+
      (logoPrep.isSvg?'Vector image':logoPrep.srcW+' × '+logoPrep.srcH+' px')+' · '+fmtKB(logoPrep.size)+(extra.length?' · '+extra.join(' · '):'');
    /* sharpness: how many pixels the logo has per inch of paper at the chosen scale */
    if(pageW && !logoPrep.isSvg){
      const scale=(parseFloat($('watermark-img-scale').value)||35)/100;
      const inches=(pageW*scale)/72, dpi=logoPrep.width/inches;
      if(dpi<100) html+='<span class="wm-ln-warn">At this size the logo may look soft (about '+Math.round(dpi)+' dpi). Use a larger image or a smaller scale.</span>';
    }
    logoText.innerHTML=html;
  }
  function loadLogo(){
    const f=$('watermark-img-input').files && $('watermark-img-input').files[0];
    const my=++logoSeq;
    logo=null; logoPrep=null; logoErr=null; logoPromise=null;
    if(!f){ showLogoInfo(); schedule(); return; }
    logoInfo.hidden=false; logoInfo.className='wm-logo-info'; logoThumb.classList.add('none'); logoText.textContent='Checking image…';
    logoPromise = wmPrepareLogo(f).then(prep=>{
      if(my!==logoSeq) return prep;
      logoPrep=prep; logo=prep.canvas; showLogoInfo(); schedule(); return prep;
    }).catch(err=>{
      if(my===logoSeq){
        logoErr=err.message||'This image could not be used.';
        $('watermark-img-input').value='';                 /* a rejected file is not kept selected */
        showLogoInfo(); schedule();
      }
      throw err;
    });
    logoPromise.catch(()=>{});                              /* error is shown above; apply() reads it again if needed */
  }
  /* used by Apply & Download: the already-checked logo, or a clear error */
  window.wmGetLogo = async function(){
    if(logoPromise) return await logoPromise;
    throw new Error('Please choose a logo/watermark image file.');
  };

  /* typing waits a moment until you pause; sliders and colours repaint straight away (one paint per screen frame) */
  let dbt=0;
  function scheduleSoon(ms){ clearTimeout(dbt); dbt=setTimeout(schedule, ms); }
  ['watermark-text','watermark-size','watermark-angle','watermark-img-scale','watermark-img-angle']
    .forEach(id=>{ const el=$(id); el.addEventListener('input',()=>scheduleSoon(id==='watermark-text'?110:70)); el.addEventListener('change',()=>{ clearTimeout(dbt); schedule(); }); });
  ['watermark-pages','watermark-opacity','watermark-color','watermark-img-opacity']
    .forEach(id=>{ const el=$(id); el.addEventListener('input',schedule); el.addEventListener('change',schedule); });
  document.querySelectorAll('input[name="watermark-type"]').forEach(r=>r.addEventListener('change',schedule));
  /* Step 56: position grid, tile switch and spacing */
  document.querySelectorAll('input[name="watermark-pos"]').forEach(r=>r.addEventListener('change',schedule));
  ['watermark-font','watermark-bold','watermark-italic'].forEach(id=>$(id).addEventListener('change',schedule));
  /* Step 60: Move mode - touch or drag on the page to put the watermark's centre there */
  const moveBtn=$('wm-prev-move'); let moving=false, dragId=null;
  function setMoving(on){
    moving = on && !$('watermark-tile').checked;
    moveBtn.setAttribute('aria-pressed', moving ? 'true' : 'false');
    pageEl.classList.toggle('moving', moving);
  }
  function placeAt(e){
    const r=pageEl.getBoundingClientRect(); if(!(r.width>0 && r.height>0)) return;
    wmCustom={ x:Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)), y:Math.min(1,Math.max(0,1-(e.clientY-r.top)/r.height)) };
    document.querySelectorAll('input[name="watermark-pos"]').forEach(x=>{ x.checked=false; });
    schedule();
  }
  moveBtn.addEventListener('click',()=>setMoving(!moving));
  pageEl.addEventListener('pointerdown',e=>{ if(!moving) return; e.preventDefault(); dragId=e.pointerId; try{ pageEl.setPointerCapture(e.pointerId); }catch(x){} placeAt(e); });
  pageEl.addEventListener('pointermove',e=>{ if(moving && dragId===e.pointerId) placeAt(e); });
  const endDrag=e=>{ if(dragId===e.pointerId) dragId=null; };
  pageEl.addEventListener('pointerup',endDrag); pageEl.addEventListener('pointercancel',endDrag);
  moveBtn.addEventListener('keydown',e=>{                   /* arrow keys nudge the spot by 1% (5% with Shift) */
    const k=e.key, st=e.shiftKey?0.05:0.01;
    if(!/^Arrow(Left|Right|Up|Down)$/.test(k)) return;
    e.preventDefault();
    const c=wmCustom||{x:0.5,y:0.5};
    wmCustom={ x:Math.min(1,Math.max(0,c.x+(k==='ArrowRight'?st:k==='ArrowLeft'?-st:0))), y:Math.min(1,Math.max(0,c.y+(k==='ArrowUp'?st:k==='ArrowDown'?-st:0))) };
    document.querySelectorAll('input[name="watermark-pos"]').forEach(x=>{ x.checked=false; });
    schedule();
  });
  /* choosing a square in the grid goes back to a grid position */
  document.querySelectorAll('input[name="watermark-pos"]').forEach(r=>r.addEventListener('change',()=>{ wmCustom=null; }));
  $('watermark-tile').addEventListener('change',()=>{ moveBtn.disabled=$('watermark-tile').checked; if(moveBtn.disabled) setMoving(false); });
  $('watermark-behind').addEventListener('change',()=>{ pageEl.classList.toggle('behind',$('watermark-behind').checked); schedule(); });
  function syncLayoutUi(){
    const t=$('watermark-tile').checked, gap=$('watermark-tile-gap');
    $('wm-tile-opts').hidden=!t;
    $('wm-pos').classList.toggle('off',t);
    document.querySelectorAll('input[name="watermark-pos"]').forEach(r=>{ r.disabled=t; });
    $('watermark-tile-val').textContent=Math.round(parseFloat(gap.value)||0)+'%';
    gap.setAttribute('aria-valuetext',Math.round(parseFloat(gap.value)||0)+' percent');
  }
  $('watermark-tile').addEventListener('change',()=>{ syncLayoutUi(); schedule(); });
  $('watermark-tile-gap').addEventListener('input',()=>{ syncLayoutUi(); schedule(); });
  syncLayoutUi();
  $('watermark-img-input').addEventListener('change',loadLogo);

  let rt=0, lastBoxW=0;
  if(window.ResizeObserver){
    new ResizeObserver(()=>{
      const w=box.clientWidth;
      if(w===lastBoxW) return; lastBoxW=w;
      clearTimeout(rt); rt=setTimeout(()=>renderBase(),120);
    }).observe(box);
  }
  bPrev.addEventListener('click',()=>go(pageNo-1));
  bNext.addEventListener('click',()=>go(pageNo+1));
  pgNum.addEventListener('change',()=>go(parseInt(pgNum.value,10)));
  pgNum.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); go(parseInt(pgNum.value,10)); } });
  zIn.addEventListener('click',()=>setZoom(zoomIdx+1));
  zOut.addEventListener('click',()=>setZoom(zoomIdx-1));
  zVal.addEventListener('click',()=>setZoom(0));
  /* keyboard: works while focus is anywhere in the preview (not while typing in the page box) */
  box.addEventListener('keydown',e=>{
    const t=e.target;
    if((t && (t.tagName==='INPUT'||t.tagName==='TEXTAREA')) || e.ctrlKey||e.metaKey||e.altKey || !pdf) return;
    const k=e.key;
    if(k==='+'||k==='='){ e.preventDefault(); setZoom(zoomIdx+1); }
    else if(k==='-'||k==='_'){ e.preventDefault(); setZoom(zoomIdx-1); }
    else if(k==='0'){ e.preventDefault(); setZoom(0); }
    else if(k===']'||(k==='PageDown'&&zoomIdx===0)){ e.preventDefault(); go(pageNo+1); }
    else if(k==='['||(k==='PageUp'&&zoomIdx===0)){ e.preventDefault(); go(pageNo-1); }
  });
  window.wmPreviewLoad = load;
})();

withBusy(document.getElementById('watermark-go'), 'Stamping…', async ()=>{
  if(!watermarkFile){ setStatus('watermark-status','Please choose a PDF first.','err'); return; }
  if(wmBlocked){ setStatus('watermark-status','This PDF can’t be watermarked — see the notice above the preview.','err'); return; }
  const wmType = document.querySelector('input[name="watermark-type"]:checked').value;
  const prog = document.getElementById('watermark-progress');
  setStatus('watermark-status','Reading the file…');

  try{
    await wmYield();
    const bytes = await watermarkFile.arrayBuffer();
    setStatus('watermark-status','Checking the PDF…');
    await wmYield();
    const doc = await loadEditable(bytes);
    const pages = doc.getPages();
    prog.style.display='block'; prog.max=pages.length; prog.value=0;
    let wmNote = '';
    const num=(id,def,min,max)=>{ const v=parseFloat(document.getElementById(id).value); return Math.max(min,Math.min(max,isNaN(v)?def:v)); };
    const o = { mode: wmType,
      text: document.getElementById('watermark-text').value.trim() || 'CONFIDENTIAL',
      size: num('watermark-size', 40, 6, 400),
      opacity: num('watermark-opacity', 0.25, 0, 1),
      angle: num('watermark-angle', 0, -360, 360),
      hex: document.getElementById('watermark-color').value, ...wmLayoutOpts() };
    const pgTxt = document.getElementById('watermark-pages').value.trim();
    let stampedCount = pages.length;
    if(pgTxt){
      const ix = parseRanges(pgTxt, pages.length);
      if(!ix.length){ setStatus('watermark-status','No valid pages in “' + pgTxt + '” — this PDF has ' + pages.length + ' pages.', 'err'); return; }
      o.pageIdx = new Set(ix); stampedCount = ix.length;
    }
    if(wmType !== 'text'){
      const imgInput = document.getElementById('watermark-img-input');
      if(!imgInput.files || !imgInput.files[0]){
        setStatus('watermark-status', 'Please choose a logo/watermark image file.', 'err');
        return;
      }
      setStatus('watermark-status','Preparing the logo…');
      const prep = await window.wmGetLogo();
      o.logoBytes = prep.bytes;
      o.scalePct = num('watermark-img-scale', 35, 1, 200);
      o.imgOpacity = num('watermark-img-opacity', 0.3, 0, 1);
      o.imgAngle = num('watermark-img-angle', 0, -360, 360);
    }
    const res = await wmStampDoc(doc, o, {
      phase: m => setStatus('watermark-status', m),
      page: async (i,n) => { prog.value++; await wmTick(prog.value, n, 'Stamping'); }
    });
    if(wmType === 'text'){
      wmNote = (res.shrunkPages ? 'Text was shrunk to fit on '+res.shrunkPages+' page'+(res.shrunkPages>1?'s':'')+'. ' : '') +
               (res.rasterMode ? 'This text uses characters the PDF font lacks, so it was added as an image (not selectable). ' : '');
    }
    else if(res.shrunkPages){ wmNote = 'The turned logo was shrunk to fit on '+res.shrunkPages+' page'+(res.shrunkPages>1?'s':'')+'. '; }

    setStatus('watermark-status','Saving the PDF…');
    await wmYield();
    const out = await doc.save();
    const base = watermarkFile.name.replace(/\.pdf$/i,'');
    setStatus('watermark-status','Done — watermark applied to ' + stampedCount + ' of ' + pages.length + ' page(s). ' + wmNote.trim(), 'ok');
    download(out, base + '-watermarked.pdf', 'application/pdf', 'watermark-status');
  }catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('watermark-status', wmErrorText(err), 'err');
  } finally {
    prog.style.display='none';
  }
});

/* Step 40: wiring for the self-check button */
(function(){
  const go = document.getElementById('wm-selftest-go'), sum = document.getElementById('wm-selftest-sum'), out = document.getElementById('wm-selftest-out');
  go.addEventListener('click', async ()=>{
    go.disabled = true; out.textContent = ''; sum.className = 'wm-selftest-sum'; sum.textContent = 'Running the check… (140 test pages)';
    try{
      const res = await wmRunSelfTest(row=>{
        const li = document.createElement('li');
        li.className = row.ok ? '' : 'bad';
        li.textContent = (row.ok ? '✓ ' : '✕ ') + row.title + (row.detail ? ' — ' + row.detail : '');
        out.appendChild(li);
        if(!row.ok) li.scrollIntoView({block:'nearest'});
      }, { yield: wmYield });
      sum.className = 'wm-selftest-sum ' + (res.failed ? 'err' : 'ok');
      sum.textContent = res.failed ? res.failed + ' of ' + res.total + ' checks failed — the preview and the saved PDF differ in the lines marked ✕.'
                                   : '✓ All ' + res.total + ' checks passed — the preview matches the saved PDF.';
    }catch(e){
      sum.className = 'wm-selftest-sum err'; sum.textContent = 'The check could not run: ' + ((e && e.message) || e);
    }finally{ go.disabled = false; }
  });
})();


})();
