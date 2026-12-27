/* Studio engine: turns the editor's state (pages, objects, form values) into a real PDF with pdf-lib.
   Runs in a Worker, in the page (fallback) and in Node (tests). */
(function(root,factory){
  if(typeof module==='object'&&module.exports) module.exports=factory;
  else root.StudioEngine=factory;
})(typeof self!=='undefined'?self:this,function(PDFLib,fontkit,Content,FONTS){
  'use strict';
  const {PDFDocument,PDFName,PDFArray,PDFDict,PDFNumber,PDFStream,PDFRawStream,PDFString,PDFHexString,PDFRef,PDFBool}=PDFLib;
  const C=Content(PDFLib),N=s=>PDFName.of(s),fmt=C.fmt;
  const ANN={highlight:'Highlight',underline:'Underline',strike:'StrikeOut',squiggly:'Squiggly',ink:'Ink',rect:'Square',ellipse:'Circle',line:'Line',arrow:'Line',text:'FreeText',note:'Text',image:'Stamp',stamp:'Stamp'};
  const hex2=h=>{h=String(h||'#000000').replace('#','');if(h.length===3)h=h.replace(/./g,'$&$&');return [0,2,4].map(i=>(parseInt(h.substr(i,2),16)||0)/255);};
  const rgb=h=>hex2(h).map(fmt).join(' ');
  const b64=s=>{if(typeof Buffer!=='undefined')return new Uint8Array(Buffer.from(s,'base64'));const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;};
  const norm=r=>[Math.min(r[0],r[2]),Math.min(r[1],r[3]),Math.max(r[0],r[2]),Math.max(r[1],r[3])];
  const mod4=a=>((Math.round((a||0)/90)*90)%360+360)%360;
  const LEAD=1.25;

  /* ---------- text layout, shared by the on-screen preview and the saved file ---------- */
  function layoutText(text,width,measure){
    const out=[];
    String(text||'').replace(/\r\n?/g,'\n').replace(/\t/g,'    ').split('\n').forEach(par=>{
      let cur='';
      for(const w of par.split(/(?<= )/)){
        const t=cur+w;
        if(cur&&measure(t.replace(/ +$/,''))>width+.01){out.push(cur.replace(/ +$/,''));cur=w;}else cur=t;
        while(cur.length>1&&measure(cur.replace(/ +$/,''))>width+.01){let k=cur.length-1;while(k>1&&measure(cur.slice(0,k))>width)k--;out.push(cur.slice(0,k));cur=cur.slice(k);}
      }
      out.push(cur);
    });
    return out;
  }
  /* local frame (x right, y down, as seen by the reader) to PDF space for a box r turned by rot */
  function frame(r,rot){
    const [x0,y0,x1,y1]=r;
    if(rot===90)return {m:[0,1,1,0,x0,y0],w:y1-y0,h:x1-x0};
    if(rot===180)return {m:[-1,0,0,1,x1,y0],w:x1-x0,h:y1-y0};
    if(rot===270)return {m:[0,-1,-1,0,x1,y1],w:y1-y0,h:x1-x0};
    return {m:[1,0,0,-1,x0,y1],w:x1-x0,h:y1-y0};
  }
  const famKey=o=>({sans:'sans',serif:'serif',mono:'mono'}[o.font||o.family]||'sans')+((o.bold?'b':'')+(o.italic?'i':'')||'r');

  function session(doc){
    const ctx=doc.context,fonts={},images={};
    async function font(o){const k=famKey(o);if(!fonts[k]){doc.registerFontkit(fontkit);const f=await doc.embedFont(b64(FONTS[k].b),{subset:true});f.__set=new Set(f.getCharacterSet());fonts[k]=f;}return fonts[k];}
    const can=(f,t)=>{for(const c of t)if(c!=='\n'&&!f.__set.has(c.codePointAt(0)))return false;return true;};
    async function image(id,all){if(!images[id]){const im=all&&all[id];if(!im)throw new Error('Image data missing');const u=im.bytes;images[id]=(u[0]===0xff&&u[1]===0xd8)?await doc.embedJpg(u):await doc.embedPng(u);await images[id].embed();}return images[id];}
    return {ctx,font,can,image};
  }

  /* Appearance (content operators in PDF space) for one object. Returns {ops,box,fonts,xo,gs}. */
  async function appearance(S,o,inp,needs){
    const out={ops:'',box:null,fonts:{},xo:{},gs:null},op=o.opacity==null?1:o.opacity,w=o.width==null?2:o.width;
    const pad=(b,p)=>[b[0]-p,b[1]-p,b[2]+p,b[3]+p];
    const union=l=>l.reduce((a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]);
    const draw=(id,r,rot)=>{const k=[0,90,180,270].includes(rot)?rot:0,b=norm(r),W=b[2]-b[0],H=b[3]-b[1];
      const m=k===90?[0,H,-W,0,b[2],b[1]]:k===180?[-W,0,0,-H,b[2],b[3]]:k===270?[0,-H,W,0,b[0],b[3]]:[W,0,0,H,b[0],b[1]];return 'q '+m.map(fmt).join(' ')+' cm /'+id+' Do Q\n';};
    if(op<1||o.type==='highlight')out.gs={ca:op,CA:op,BM:o.type==='highlight'?'Multiply':'Normal'};
    switch(o.type){
      case 'highlight':out.ops=rgb(o.color)+' rg\n'+o.quads.map(q=>[q[0],q[1],q[2]-q[0],q[3]-q[1]].map(fmt).join(' ')+' re f').join('\n');out.box=union(o.quads);break;
      case 'underline':case 'strike':case 'squiggly':{
        const v=o.rot===90||o.rot===270;out.ops=rgb(o.color)+' RG\n';
        o.quads.forEach(q=>{const h=v?q[2]-q[0]:q[3]-q[1],lw=Math.max(.6,h*.06),t=o.type==='strike'?.45:.06;out.ops+=fmt(lw)+' w ';
          const at=o.rot===90?q[2]-h*t:o.rot===270?q[0]+h*t:o.rot===180?q[3]-h*t:q[1]+h*t;
          if(o.type==='squiggly'&&!v){let x=q[0],u=0;out.ops+=fmt(x)+' '+fmt(at)+' m ';while(x<q[2]){x=Math.min(q[2],x+2);u^=1;out.ops+=fmt(x)+' '+fmt(at+(u?1.6:0))+' l ';}out.ops+='S\n';}
          else out.ops+=(v?[at,q[1],'m',at,q[3],'l S']:[q[0],at,'m',q[2],at,'l S']).map(z=>typeof z==='number'?fmt(z):z).join(' ')+'\n';});
        out.box=pad(union(o.quads),1);break;}
      case 'ink':{
        out.ops=rgb(o.color)+' RG '+fmt(w)+' w 1 J 1 j\n';const xs=[],ys=[];
        o.paths.forEach(p=>{for(let i=0;i<p.length;i+=2){xs.push(p[i]);ys.push(p[i+1]);}
          out.ops+=fmt(p[0])+' '+fmt(p[1])+' m ';
          if(p.length<=4)out.ops+=fmt(p[2]==null?p[0]+.01:p[2])+' '+fmt(p[3]==null?p[1]:p[3])+' l ';
          else{for(let i=2;i<p.length-2;i+=2){const px=i===2?p[0]:(p[i-2]+p[i])/2,py=i===2?p[1]:(p[i-1]+p[i+1])/2,mx=(p[i]+p[i+2])/2,my=(p[i+1]+p[i+3])/2;
            out.ops+=[px+(p[i]-px)*2/3,py+(p[i+1]-py)*2/3,mx+(p[i]-mx)*2/3,my+(p[i+1]-my)*2/3,mx,my].map(fmt).join(' ')+' c ';}
            out.ops+=fmt(p[p.length-2])+' '+fmt(p[p.length-1])+' l ';}
          out.ops+='S\n';});
        out.box=pad([Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],w);break;}
      case 'rect':case 'ellipse':{
        const r=norm(o.r),s=o.stroke&&w>0,f=o.fill,i=s?w/2:0,x=r[0]+i,y=r[1]+i,W=Math.max(.1,r[2]-r[0]-2*i),H=Math.max(.1,r[3]-r[1]-2*i);
        out.ops=(f?rgb(f)+' rg ':'')+(s?rgb(o.stroke)+' RG '+fmt(w)+' w ':'');
        if(o.type==='rect')out.ops+=[x,y,W,H].map(fmt).join(' ')+' re ';
        else{const k=.5523,a=W/2,b=H/2,cx=x+a,cy=y+b;out.ops+=[cx+a,cy].map(fmt).join(' ')+' m '+[[cx+a,cy+k*b,cx+k*a,cy+b,cx,cy+b],[cx-k*a,cy+b,cx-a,cy+k*b,cx-a,cy],[cx-a,cy-k*b,cx-k*a,cy-b,cx,cy-b],[cx+k*a,cy-b,cx+a,cy-k*b,cx+a,cy]].map(c=>c.map(fmt).join(' ')+' c').join(' ')+' h ';}
        out.ops+=(f&&s?'B':f?'f':'S')+'\n';out.box=r;break;}
      case 'line':case 'arrow':{
        const [x1,y1,x2,y2]=o.p,an=Math.atan2(y2-y1,x2-x1),L=Math.max(8,w*4.5),ar=o.type==='arrow',ex=ar?x2-Math.cos(an)*L*.7:x2,ey=ar?y2-Math.sin(an)*L*.7:y2;
        out.ops=rgb(o.color)+' RG '+rgb(o.color)+' rg '+fmt(w)+' w 1 J 1 j '+[x1,y1].map(fmt).join(' ')+' m '+[ex,ey].map(fmt).join(' ')+' l S\n';
        if(ar)out.ops+=[x2,y2].map(fmt).join(' ')+' m '+[x2-L*Math.cos(an-.42),y2-L*Math.sin(an-.42)].map(fmt).join(' ')+' l '+[x2-L*Math.cos(an+.42),y2-L*Math.sin(an+.42)].map(fmt).join(' ')+' l h f\n';
        out.box=pad([Math.min(x1,x2),Math.min(y1,y2),Math.max(x1,x2),Math.max(y1,y2)],w+(ar?L*.5:0));break;}
      case 'text':{
        const r=norm(o.r),fr=frame(r,o.rot||0),f=await S.font(o),sz=o.size||14;out.box=r;
        if(o.bg)out.ops+=rgb(o.bg)+' rg '+[r[0],r[1],r[2]-r[0],r[3]-r[1]].map(fmt).join(' ')+' re f\n';
        if(!S.can(f,o.text.replace(/[\r\t]/g,' '))){
          const im=inp.textImages&&inp.textImages[o.id];if(!im){needs.textImages.push(o.id);break;}
          out.xo.Im0=(await S.image('t:'+o.id,{['t:'+o.id]:{bytes:im}})).ref;out.ops+=draw('Im0',r,o.rot||0);break;}
        const ls=layoutText(o.text,fr.w,t=>f.widthOfTextAtSize(t,sz)),rad=(o.rot||0)*Math.PI/180,cs=Math.round(Math.cos(rad)),sn=Math.round(Math.sin(rad));
        out.fonts.F0=f.ref;out.ops+='BT /F0 '+fmt(sz)+' Tf '+rgb(o.color)+' rg\n';
        ls.forEach((l,i)=>{if(!l)return;const lw=f.widthOfTextAtSize(l,sz),lx=o.align==='center'?(fr.w-lw)/2:o.align==='right'?fr.w-lw:0,ly=i*sz*LEAD+sz*.96;
          const [x,y]=C.apply(fr.m,lx,ly);out.ops+=[cs,sn,-sn,cs,x,y].map(fmt).join(' ')+' Tm '+f.encodeText(l).toString()+' Tj\n';});
        out.ops+='ET\n';break;}
      case 'image':case 'stamp':{const im=await S.image(o.img,inp.images);out.xo.Im0=im.ref;out.box=norm(o.r);out.ops=draw('Im0',o.r,o.rot||0);break;}
      case 'note':{const [x,y]=o.p;out.box=[x,y-20,x+20,y];out.ops=rgb(o.color||'#ffd60a')+' rg .25 G .8 w '+[x+1,y-16,18,15].map(fmt).join(' ')+' re B '+[x+5,y-16].map(fmt).join(' ')+' m '+[x+5,y-19.5].map(fmt).join(' ')+' l '+[x+9,y-16].map(fmt).join(' ')+' l B .25 G 1 w '+[0,1,2].map(i=>[x+4,y-5-i*3.5].map(fmt).join(' ')+' m '+[x+16,y-5-i*3.5].map(fmt).join(' ')+' l S').join(' ')+'\n';break;}
    }
    return out;
  }
  function resDict(ctx,ap){
    const r=ctx.obj({}),sub=(k,o)=>{const e=Object.entries(o);if(e.length){const d=ctx.obj({});e.forEach(([n,v])=>d.set(N(n),v));r.set(N(k),d);}};
    sub('Font',ap.fonts);sub('XObject',ap.xo);if(ap.gs)r.set(N('ExtGState'),ctx.obj({G0:{Type:'ExtGState',ca:ap.gs.ca,CA:ap.gs.CA,BM:ap.gs.BM}}));return r;
  }
  const formOf=(ctx,ap)=>ctx.register(ctx.flateStream((ap.gs?'/G0 gs\n':'')+ap.ops,{Type:'XObject',Subtype:'Form',FormType:1,BBox:ap.box.map(v=>+fmt(v)),Resources:resDict(ctx,ap),...(ap.gs?{Group:{S:'Transparency',Type:'Group'}}:{})}));

  /* Appends drawing operators to a page, isolated from whatever state the page left behind. */
  function appendOps(page,ops,resAdd,unbalanced){
    const ctx=page.node.context;let R=page.node.Resources();R=R instanceof PDFDict?R.clone(ctx):ctx.obj({});
    Object.entries(resAdd||{}).forEach(([k,add])=>{let d=R.lookup(N(k));d=d instanceof PDFDict?d.clone(ctx):ctx.obj({});Object.entries(add).forEach(([n,v])=>d.set(N(n),v));R.set(N(k),d);});
    page.node.set(N('Resources'),R);
    const c=ctx.lookup(page.node.get(N('Contents'))),raw=page.node.get(N('Contents')),a=ctx.obj([]);
    a.push(ctx.register(ctx.flateStream('q\n')));
    if(c instanceof PDFArray)c.asArray().forEach(x=>a.push(x));else if(raw)a.push(raw);
    a.push(ctx.register(ctx.flateStream('\n'+'Q '.repeat(1+(unbalanced||0))+'\n'+ops)));
    page.node.set(N('Contents'),a);
  }

  function annotate(ctx,page,o,ap,inp){
    const priv={...o};delete priv.ref;if(o.type==='image'||o.type==='stamp'){delete priv.img;}
    const d=ctx.obj({Type:'Annot',Subtype:ANN[o.type],Rect:ap.box.map(v=>+fmt(v)),F:4,C:hex2(o.color||o.stroke||o.fill||'#000000'),CA:o.opacity==null?1:o.opacity,AP:{N:formOf(ctx,ap)},P:page.ref});
    d.set(N('NM'),PDFString.of('pcs-'+o.id));d.set(N('M'),PDFString.fromDate(new Date(o.time||Date.now())));
    if(o.author)d.set(N('T'),PDFHexString.fromText(o.author));
    const body=o.type==='text'?o.text:(o.comment||(o.type==='note'?o.text:''));if(body)d.set(N('Contents'),PDFHexString.fromText(body));
    const arr=l=>ctx.obj(l.map(v=>+fmt(v)));
    if(o.quads)d.set(N('QuadPoints'),arr(o.quads.flatMap(q=>[q[0],q[3],q[2],q[3],q[0],q[1],q[2],q[1]])));
    if(o.type==='ink')d.set(N('InkList'),ctx.obj(o.paths.map(p=>p.map(v=>+fmt(v)))));
    if(o.p&&o.type!=='note'){d.set(N('L'),arr(o.p));if(o.type==='arrow')d.set(N('LE'),ctx.obj(['None','ClosedArrow']));}
    if(o.type==='rect'||o.type==='ellipse'){if(o.fill)d.set(N('IC'),ctx.obj(hex2(o.fill)));}
    if(['ink','rect','ellipse','line','arrow'].includes(o.type))d.set(N('BS'),ctx.obj({W:o.width==null?2:o.width}));
    if(o.type==='text'){d.set(N('DA'),PDFString.of(rgb(o.color)+' rg /Helv '+fmt(o.size||14)+' Tf'));d.set(N('BS'),ctx.obj({W:0}));if(!o.bg)d.delete(N('C'));}
    if(o.type==='note')d.set(N('Name'),N('Comment'));
    d.set(N('PCStudio'),PDFHexString.fromText(JSON.stringify(priv)));
    if(o.img&&inp.images&&inp.images[o.img])d.set(N('PCStudioImg'),ctx.register(ctx.stream(inp.images[o.img].bytes)));
    return ctx.register(d);
  }

  /* ---------- reading annotations back as editable objects ---------- */
  function readAnnots(doc,pageIndex){
    const page=doc.getPage(pageIndex),ctx=doc.context,an=page.node.Annots(),objs=[],images={};if(!an)return {objs,images};
    for(let i=0;i<an.size();i++){
      const ref=an.get(i),d=ctx.lookup(ref);if(!(d instanceof PDFDict)||!(ref instanceof PDFRef))continue;
      const id=ref.objectNumber+'R'+(ref.generationNumber||''),get=k=>d.lookup(N(k)),txt=v=>v&&v.decodeText?v.decodeText():'',nums=v=>v instanceof PDFArray?v.asArray().map(x=>{x=ctx.lookup(x);return x instanceof PDFNumber?x.asNumber():0;}):null;
      const pv=get('PCStudio');
      if(pv){try{const o=JSON.parse(txt(pv));o.ref=id;const im=get('PCStudioImg');if(im instanceof PDFStream){o.img='i'+id;images[o.img]={bytes:C.streamBytes(im).slice()};}else if(o.type==='image'||o.type==='stamp')continue;objs.push(o);continue;}catch(e){}}
      const st=get('Subtype'),s=st instanceof PDFName?st.decodeText():'',c=nums(get('C')),col=c&&c.length===3?'#'+c.map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join(''):c&&c.length===1?'#'+Math.round(c[0]*255).toString(16).padStart(2,'0').repeat(3):null;
      const ca=get('CA'),bs=get('BS'),bw=bs instanceof PDFDict&&bs.lookup(N('W')),base={id:'a'+id,ref:id,color:col||'#ffd60a',opacity:ca instanceof PDFNumber?ca.asNumber():1,comment:txt(get('Contents')),author:txt(get('T'))},width=bw instanceof PDFNumber?bw.asNumber():1;
      const q=nums(get('QuadPoints')),mk={Highlight:'highlight',Underline:'underline',StrikeOut:'strike',Squiggly:'squiggly'}[s];
      if(mk&&q&&q.length>=8){const quads=[];for(let k=0;k+7<q.length;k+=8){const x=[q[k],q[k+2],q[k+4],q[k+6]],y=[q[k+1],q[k+3],q[k+5],q[k+7]];quads.push([Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)]);}objs.push({...base,type:mk,quads,rot:mod4(page.getRotation().angle)});}
      else if(s==='Ink'){const il=get('InkList');if(il instanceof PDFArray)objs.push({...base,type:'ink',width,paths:il.asArray().map(x=>nums(ctx.lookup(x))).filter(p=>p&&p.length>=2)});}
      else if(s==='Text'){const r=nums(get('Rect'));if(r)objs.push({...base,type:'note',p:[r[0],r[3]],text:base.comment});}
    }
    return {objs,images};
  }

  /* ---------- page tree, clean-up ---------- */
  function dropWidgets(doc,page){
    const ctx=doc.context,an=page.node.Annots();if(!an)return;const af=doc.catalog.lookup(N('AcroForm')),fields=af instanceof PDFDict?af.lookup(N('Fields')):null;
    const cut=(arr,ref)=>{if(!(arr instanceof PDFArray))return;for(let i=arr.size()-1;i>=0;i--)if(arr.get(i)===ref)arr.remove(i);};
    an.asArray().forEach(ref=>{const d=ctx.lookup(ref);if(!(d instanceof PDFDict)||d.lookup(N('Subtype'))!==N('Widget'))return;let p=d.lookup(N('Parent')),pr=d.get(N('Parent')),r=ref;
      if(!p)cut(fields,r);while(p instanceof PDFDict){const k=p.lookup(N('Kids'));cut(k,r);if(k instanceof PDFArray&&k.size())break;r=pr;pr=p.get(N('Parent'));p=p.lookup(N('Parent'));if(!p)cut(fields,r);}});
  }
  function collect(doc){
    const ctx=doc.context,seen=new Set(),stack=[ctx.trailerInfo.Root,ctx.trailerInfo.Info,ctx.trailerInfo.ID,ctx.trailerInfo.Encrypt].filter(Boolean);
    while(stack.length){let o=stack.pop();
      if(o instanceof PDFRef){if(seen.has(o))continue;seen.add(o);o=ctx.lookup(o);}
      if(o instanceof PDFStream)o=o.dict;
      if(o instanceof PDFArray){for(const v of o.asArray())if(v instanceof PDFRef||v instanceof PDFDict||v instanceof PDFArray||v instanceof PDFStream)stack.push(v);}
      else if(o instanceof PDFDict){for(const v of o.values())if(v instanceof PDFRef||v instanceof PDFDict||v instanceof PDFArray||v instanceof PDFStream)stack.push(v);}}
    let n=0;ctx.enumerateIndirectObjects().forEach(([ref])=>{if(!seen.has(ref)){ctx.delete(ref);n++;}});return n;
  }

  const srcCache=new Map();
  const open=b=>PDFDocument.load(b,{updateMetadata:false,throwOnInvalidObject:false,ignoreEncryption:false});
  async function source(inp,id){let d=srcCache.get(id);if(!d){d=open(inp.sources[id]);srcCache.set(id,d);}return d;}
  function forget(id){if(id)srcCache.delete(id);else srcCache.clear();}

  /* Text replacement and redaction inside the page's own content. */
  const inset=q=>{const h=Math.min(q[2]-q[0],q[3]-q[1])*.12;return [q[0]+Math.min(h,.8),q[1]+h,q[2]-Math.min(h,.8),q[3]-h];};
  async function editContent(S,page,objs,inp,needs,report){
    /* Edited text goes into the page first, so a redaction over it removes it like any other text. */
    if(objs.some(o=>o.type==='textedit')&&objs.some(o=>o.type==='redact')){
      const part={...report,old:[]};
      await editPass(S,page,objs.filter(o=>o.type!=='redact'),inp,needs,part,true);await page.doc.flush();
      report.old.push(...part.old);report.substituted=report.substituted||part.substituted;
      return editPass(S,page,objs.filter(o=>o.type!=='textedit'),inp,needs,report);
    }
    return editPass(S,page,objs,inp,needs,report);
  }
  async function editPass(S,page,objs,inp,needs,report,keepOld){
    const edits=objs.filter(o=>o.type==='textedit'),red=objs.filter(o=>o.type==='redact');
    if(!edits.length&&!red.length)return;
    const zones=red.flatMap(o=>o.quads||[norm(o.r)]).map(q=>({q,in:inset(q)}));
    const ids=new Map();edits.forEach(e=>{for(const i of (e.ids||[]))ids.set(i,e);});
    const firsts=new Map(),removed=[];let raster=false;
    const r=C.run(page,g=>{
      const e=ids.get(g.i);if(e){if(!firsts.has(e.id)||g.i===e.fontAt)firsts.set(e.id,g);return true;}
      if(zones.length){const b=C.glyphBox(g),big=[b[0]-.01,b[1]-.01,b[2]+.01,b[3]+.01];if(zones.some(z=>C.hit(big,z.in))){if(g.u)removed.push(g.u);return true;}}
      return false;
    },{stripActual:red.length>0,on:(kind,box,x)=>{if(!zones.length)return;if(kind==='path'&&!(x.curve||x.pts>8))return;if(zones.some(z=>C.hit(box,z.q)))raster=true;}});
    if(red.length&&r.uncertain)raster=true;
    if(red.length||keepOld)report.old.push(...r.old);
    if(red.length)report.glyphs+=removed.length;
    let ops='';const addF={},addX={};
    for(const e of edits){
      const g=firsts.get(e.id);if(!g||!String(e.text).trim())continue;
      const sz=e.size||e.size0,k=sz/(e.size0||sz),keep=e.keepFont!==false,ls=String(e.text).split('\n');
      const u=[g.trm[0],g.trm[1]],v=[g.trm[2],g.trm[3]],vl=Math.hypot(v[0],v[1])||1;
      let f2=null;
      for(let i=0;i<ls.length;i++){
        if(!ls[i])continue;const dy=-i*sz*1.2,x=e.x+v[0]/vl*dy+(e.dx||0),y=e.y+v[1]/vl*dy+(e.dy||0);
        const enc=keep?C.encodeWith(g.font,ls[i]):null;
        if(enc){let nm='PCF'+[...(S.fmap||(S.fmap=new Map())).keys()].indexOf(g.font);if(nm==='PCF-1'){S.fmap.set(g.font,1);nm='PCF'+(S.fmap.size-1);}
          addF[nm]=g.font.ref||S.ctx.register(g.font.dict);
          ops+='BT /'+nm+' 1 Tf '+(g.fs?fmt(g.tc/g.fs):0)+' Tc 0 Tw 100 Tz 0 Ts 0 Tr '+rgb(e.color)+' rg '+[u[0]*k,u[1]*k,v[0]*k,v[1]*k,x,y].map(fmt).join(' ')+' Tm <'+enc.hex+'> Tj ET\n';continue;}
        f2=f2||await S.font(e);const ul=Math.hypot(u[0],u[1])||1,c=[u[0]/ul,u[1]/ul];
        if(S.can(f2,ls[i])){const nm='PCL'+famKey(e);addF[nm]=f2.ref;ops+='BT /'+nm+' '+fmt(sz)+' Tf 0 Tc 0 Tw 100 Tz 0 Ts 0 Tr '+rgb(e.color)+' rg '+[c[0],c[1],-c[1],c[0],x,y].map(fmt).join(' ')+' Tm '+f2.encodeText(ls[i]).toString()+' Tj ET\n';report.substituted=true;}
        else{const key=e.id+':'+i,im=inp.textImages&&inp.textImages[key];if(!im){needs.textImages.push(key);continue;}
          const pi=await S.image('t:'+key,{['t:'+key]:{bytes:im}}),h=sz*1.4,w=h*pi.width/pi.height,nm='PCI'+key.replace(/\W/g,'_');addX[nm]=pi.ref;
          const ox=x+c[1]*sz*.4,oy=y-c[0]*sz*.4;ops+='q '+[c[0]*w,c[1]*w,-c[1]*h,c[0]*h,ox,oy].map(fmt).join(' ')+' cm /'+nm+' Do Q\n';}
      }
    }
    red.forEach(o=>(o.quads||[norm(o.r)]).forEach(q=>{ops+=rgb(o.color||'#000000')+' rg '+[q[0],q[1],q[2]-q[0],q[3]-q[1]].map(fmt).join(' ')+' re f\n';}));
    appendOps(page,ops,{Font:addF,XObject:addX},r.unbalanced);
    if(red.length){
      const an=page.node.Annots(),ctx=S.ctx;
      if(an)for(let i=an.size()-1;i>=0;i--){const d=ctx.lookup(an.get(i));if(!(d instanceof PDFDict))continue;const rc=d.lookup(N('Rect'));if(!(rc instanceof PDFArray)||rc.size()<4)continue;
        const b=norm([0,1,2,3].map(k=>{const v=rc.lookup(k);return v instanceof PDFNumber?v.asNumber():0;}));
        if(zones.some(z=>C.hit(b,z.in))){let p=d;while(p instanceof PDFDict){['V','DV','RV','AP','Contents'].forEach(k=>p.delete(N(k)));p=p.lookup(N('Parent'));}an.remove(i);report.annots++;}}
      ['Thumb','PieceInfo'].forEach(k=>page.node.delete(N(k)));report.redacted+=red.length;
    }
    return raster;
  }
  function putRaster(page,S,img){
    const mb=page.getMediaBox(),cb=page.getCropBox(),ctx=S.ctx,x0=Math.max(mb.x,cb.x),y0=Math.max(mb.y,cb.y),x1=Math.min(mb.x+mb.width,cb.x+cb.width),y1=Math.min(mb.y+mb.height,cb.y+cb.height);
    page.node.set(N('Resources'),ctx.obj({XObject:{Im0:img.ref}}));
    page.node.set(N('Contents'),ctx.register(ctx.flateStream('q '+[x1-x0,0,0,y1-y0,x0,y0].map(fmt).join(' ')+' cm /Im0 Do Q')));
  }

  /* input: {sources, main, pages:[{id,src,index,rot,w,h}], objects:{pageId:[..]}, images, form, meta, removed:[ref], flatten, only, bare, rasters, textImages}
     returns {bytes, needs:{rasters,textImages}, report}. When needs is not empty, call again with the missing pieces. */
  async function build(inp){
    const report={old:[],redacted:0,glyphs:0,annots:0,rasterized:[],substituted:false,warnings:[]},needs={rasters:[],textImages:[]};
    let doc,pages=[];
    const removed=new Set(inp.removed||[]);const refId=r=>r.objectNumber+'R'+(r.generationNumber||'');
    if(inp.only){
      doc=await PDFDocument.create({updateMetadata:false});
      for(const p of inp.pages.filter(p=>p.id===inp.only)){
        if(p.src==null){pages.push(doc.addPage([p.w,p.h]));continue;}
        const s=await source(inp,p.src),sp=s.getPage(p.index),an=sp.node.Annots();const [c]=await doc.copyPages(s,[p.index]);
        if(an){const ca=c.node.Annots();for(let i=an.size()-1;i>=0;i--){const r=an.get(i);const d=s.context.lookup(r);const st=d instanceof PDFDict&&d.lookup(N('Subtype'));if((r instanceof PDFRef&&p.src===inp.main&&removed.has(refId(r)))||(inp.bare&&st===N('Widget')))ca.remove(i);}}
        doc.addPage(c);if(p.rot)c.setRotation(PDFLib.degrees(mod4(c.getRotation().angle+p.rot)));pages.push(c);
      }
    }else{
      doc=inp.main?await open(inp.sources[inp.main]):await PDFDocument.create();
      const orig=inp.main?doc.getPages().slice():[],used=new Set(),copies={};
      const strip=l=>l.forEach(p=>{const an=p.node.Annots();if(an)for(let i=an.size()-1;i>=0;i--){const r=an.get(i);if(r instanceof PDFRef&&removed.has(refId(r)))an.remove(i);}});
      if(removed.size)strip(orig);
      for(const p of inp.pages)if(p.src!=null&&(p.src!==inp.main||used.has(p.index)))(copies[p.src]=copies[p.src]||[]).push(p);else if(p.src===inp.main)used.add(p.index);
      const made=new Map();
      for(const src of Object.keys(copies)){const s=src===inp.main?await open(inp.sources[src]):await source(inp,src);if(src===inp.main&&removed.size)strip(s.getPages());const cp=await doc.copyPages(s,copies[src].map(p=>p.index));copies[src].forEach((p,i)=>made.set(p.id,cp[i]));}
      const same=inp.main&&inp.pages.length===orig.length&&inp.pages.every((p,i)=>p.src===inp.main&&p.index===i);
      const first=new Set();
      const list=inp.pages.map(p=>{if(made.has(p.id))return made.get(p.id);if(p.src===inp.main&&p.src!=null&&!first.has(p.index)){first.add(p.index);return orig[p.index];}return null;});
      if(!same){
        orig.forEach((p,i)=>{if(!used.has(i))dropWidgets(doc,p);});
        for(let i=orig.length-1;i>=0;i--)doc.removePage(i);
        inp.pages.forEach((p,i)=>{if(list[i])doc.addPage(list[i]);else list[i]=doc.addPage([p.w,p.h]);});
        orig.forEach((p,i)=>{if(!used.has(i))doc.context.delete(p.ref);});
      }
      inp.pages.forEach((p,i)=>{if(p.rot)list[i].setRotation(PDFLib.degrees(mod4(list[i].getRotation().angle+p.rot)));});
      pages=list;
    }
    const S=session(doc),todo=inp.only?inp.pages.filter(p=>p.id===inp.only):inp.pages;
    for(let i=0;i<todo.length;i++){
      const objs=(inp.objects||{})[todo[i].id]||[],page=pages[i];if(!objs.length)continue;
      const redacting=objs.some(o=>o.type==='redact')&&!inp.keepMarks;
      const raster=await editContent(S,page,inp.keepMarks?objs.filter(o=>o.type!=='redact'):objs,inp,needs,report);
      if(raster&&!inp.only){const im=inp.rasters&&inp.rasters[todo[i].id];if(im){putRaster(page,S,await S.image('r:'+todo[i].id,{['r:'+todo[i].id]:{bytes:im}}));report.rasterized.push(i+1);}else needs.rasters.push(todo[i].id);}
      if(inp.contentOnly)continue;
      const reds=redacting?objs.map((o,at)=>o.type==='redact'?{at,z:(o.quads||[norm(o.r)]).map(inset)}:null).filter(Boolean):[];
      for(let [at,o] of objs.entries()){
        if(!ANN[o.type])continue;let ap=await appearance(S,o,inp,needs);if(!ap.box)continue;
        /* What was there before the redaction goes with it. A label placed on top afterwards stays. */
        const under=z=>(o.quads||[ap.box]).some(b=>C.hit(b,z));
        if(reds.some(r=>r.at>at&&r.z.some(under))){
          if(['text','note','image','stamp','ink'].includes(o.type)){report.warnings.push('The '+(o.type==='note'?'comment':o.type==='ink'?'drawing':o.type)+' under a redaction on page '+(i+1)+' was removed too.');continue;}
          if(o.quads&&(o.quote||o.comment)){o={...o,quote:undefined,comment:undefined};ap=await appearance(S,o,inp,needs);}
        }
        if(inp.flatten){const nm='PCO'+String(o.id).replace(/\W/g,'_'),f=formOf(S.ctx,ap);appendOps(page,'q /'+nm+' Do Q\n',{XObject:{[nm]:f}},0);}
        else page.node.addAnnot(annotate(S.ctx,page,o,ap,inp));
      }
    }
    if(needs.rasters.length||needs.textImages.length)return {bytes:null,needs,report};
    if(inp.form&&Object.keys(inp.form).length&&!inp.only){
      const form=doc.getForm();let uni=null;
      for(const [k,v] of Object.entries(inp.form)){try{
        const f=form.getField(k),t=f.constructor.name,has=n=>typeof f[n]==='function';
        if(has('setText')){f.setText(v==null?'':String(v));}
        else if(has('check')){v&&v!=='Off'?f.check():f.uncheck();}
        else if(has('select')){const l=(Array.isArray(v)?v:[v]).filter(x=>x!=null&&x!=='');if(l.length)f.select(has('isMultiselect')&&f.isMultiselect&&f.isMultiselect()?l:l[0]);else if(has('clear'))f.clear();}
      }catch(e){report.warnings.push('Field "'+k+'": '+e.message);}}
      try{form.updateFieldAppearances();}catch(e){uni=await S.font({font:'sans'});try{form.updateFieldAppearances(uni);}catch(x){const a=doc.catalog.lookup(N('AcroForm'));if(a)a.set(N('NeedAppearances'),PDFBool.True);report.warnings.push('Some field text uses characters outside the bundled fonts, so its look depends on the PDF reader.');}}
    }
    if(inp.flatten&&!inp.only){try{const a=doc.catalog.lookup(N('AcroForm'));if(a)doc.getForm().flatten();}catch(e){report.warnings.push('Form fields could not be flattened: '+e.message);}}
    if(inp.meta&&!inp.only){const m=inp.meta,s=(k,f)=>{if(m[k]!=null)doc[f](k==='keywords'?String(m[k]).split(/\s*,\s*/).filter(Boolean):String(m[k]));};s('title','setTitle');s('author','setAuthor');s('subject','setSubject');s('keywords','setKeywords');}
    if(report.old.length&&!inp.only){
      const old=new Set(report.old);
      doc.getPages().forEach(p=>{const R=p.node.Resources(),xo=R&&R.lookup(N('XObject'));if(!(xo instanceof PDFDict))return;const hits=xo.entries().filter(([,v])=>old.has(v));if(!hits.length)return;
        const used=new Set(C.parseOps(C.pageContentBytes(p.node)).filter(o=>o.op==='Do'&&o.a[0]).map(o=>o.a[0].v));hits.forEach(([k])=>{if(!used.has(k.decodeText()))xo.delete(k);});});
    }
    delete report.old;
    if(report.redacted&&!inp.only){
      doc.context.enumerateIndirectObjects().forEach(([,o])=>{if(o instanceof PDFDict&&(o.lookup(N('Type'))===N('StructElem')||(o.has(N('S'))&&o.has(N('P'))&&o.has(N('K')))))['ActualText','Alt','E','T'].forEach(k=>o.delete(N(k)));});
      if(doc.catalog.has(N('Outlines')))report.warnings.push('Redaction covers page content. Check bookmarks and document properties yourself for sensitive words.');
      const names=doc.catalog.lookup(N('Names'));if(names instanceof PDFDict&&names.has(N('EmbeddedFiles')))report.warnings.push('This PDF has attached files. Redaction does not look inside them.');
    }
    await doc.flush();
    if(!inp.only)report.cleaned=collect(doc);
    const bytes=await doc.save({useObjectStreams:!inp.only,addDefaultPage:false,updateFieldAppearances:false});
    return {bytes,needs,report};
  }

  async function analyze(inp,src,index,all){
    const d=await source(inp,src);return C.lines(d.getPage(index),all).map(l=>{const o={...l,fontAt:l._g.i,reusable:!!C.encodeWith(l._f,l.text.replace(/\ufb01/g,'fi').replace(/\ufb02/g,'fl'))||!!C.encodeWith(l._f,l.text)};delete o._f;delete o._g;return o;});
  }
  async function info(inp,src){
    const d=await source(inp,src),ctx=d.context,af=d.catalog.lookup(N('AcroForm'));let signed=false;
    if(af instanceof PDFDict){const sf=af.lookup(N('SigFlags'));signed=sf instanceof PDFNumber&&!!(sf.asNumber()&1);}
    if(!signed)signed=ctx.enumerateIndirectObjects().some(([,o])=>o instanceof PDFDict&&o.has(N('ByteRange')));
    const annots={},images={};d.getPages().forEach((p,i)=>{try{const r=readAnnots(d,i);if(r.objs.length)annots[i]=r.objs;Object.assign(images,r.images);}catch(e){}});
    return {pages:d.getPageCount(),signed,annots,images};
  }
  return {build,analyze,info,forget,layoutText,frame,norm,famKey,LEAD};
});
