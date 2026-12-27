/* Studio model: open documents, immutable state with undo/redo, geometry, and object drawing. */
(function(){
  const S=window.Studio,L=S.lay;let uid=0;
  S.docs=[];S.active=null;
  S.id=p=>(p||'o')+Date.now().toString(36)+(++uid).toString(36);
  S.on=function(ev,fn){(S._ev=S._ev||{})[ev]=(S._ev[ev]||[]).concat(fn);};
  S.emit=function(ev,a){((S._ev||{})[ev]||[]).forEach(f=>{try{f(a);}catch(e){console.error(e);}});};
  const esc=S.esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const f2=n=>Math.round(n*100)/100;

  /* ---------- open ---------- */
  async function decrypt(bytes,ask){
    let r=null;try{r=await PdfUnlock.inspect(PDFLib,PdfCrypt,bytes);}catch(e){return {bytes};}
    if(!r||!r.encrypted)return {bytes};
    if(r.unsupported)throw new Error(r.unsupported);
    let pw='';
    if(r.needsPassword){pw=await ask(false);}
    for(;;){
      if(pw==null){const e=new Error('Opening was cancelled.');e.name='CancelError';throw e;}
      try{const u=await PdfUnlock.unlock(PDFLib,PdfCrypt,bytes,pw);return {bytes:u.bytes||bytes,encrypted:true};}
      catch(e){if(e.name!=='WrongPassword')throw e;pw=await ask(true);}
    }
  }
  async function loadPdfjs(bytes){return pdfjsLib.getDocument({data:bytes.slice(),verbosity:0}).promise;}
  S.open=async function(bytes,name,opt){
    opt=opt||{};bytes=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
    const head=String.fromCharCode.apply(null,bytes.subarray(0,1024));
    if(head.indexOf('%PDF-')<0)throw new Error('“'+name+'” is not a PDF file.');
    const dec=await decrypt(bytes,opt.ask||S.askPassword);bytes=dec.bytes;
    const src=S.id('s'),pdf=await loadPdfjs(bytes);
    await S.call('addSource',src,bytes);
    let info={signed:false,annots:{},images:{}},readonly=null;
    try{info=await S.call('info',src);}catch(e){readonly='This file has damaged parts, so it opens for reading only. Run Repair to fix it.';}
    const doc={id:S.id('d'),name:name||'Untitled.pdf',path:opt.path||null,main:src,size:bytes.length,pdfs:new Map([[src,pdf]]),dims:new Map(),images:{},undo:[],redo:[],encrypted:!!dec.encrypted,signed:info.signed,readonly,view:{zoom:null,fit:'width',top:0},over:new Map(),lines:new Map()};
    for(const [id,im] of Object.entries(info.images)){doc.images[id]=await S.imageInfo(im.bytes);}
    const pages=[],objects={},removed=[];
    for(let i=0;i<pdf.numPages;i++)pages.push({id:S.id('p'),src,index:i,rot:0});
    Object.entries(info.annots).forEach(([i,l])=>{l.forEach(o=>{pdf.annotationStorage.setValue(o.ref,{noView:true,noPrint:true});removed.push(o.ref);});objects[pages[i].id]=l.map(o=>Object.assign({},o,{id:S.id()}));});
    doc.state=doc.saved={pages,objects,form:{},meta:null,removed};
    await dims(doc,src,0);
    S.docs.push(doc);S.activate(doc);
    for(let i=1;i<pdf.numPages;i+=40){const n=[];for(let k=i;k<Math.min(pdf.numPages,i+40);k++)n.push(dims(doc,src,k));await Promise.all(n);if(!S.docs.includes(doc))return doc;}
    if(pdf.numPages>1&&S.active===doc)S.emit('layout');
    return doc;
  };
  async function dims(doc,src,i){
    const pg=await doc.pdfs.get(src).getPage(i+1),v=pg.view;
    const d={x:v[0],y:v[1],w:v[2]-v[0],h:v[3]-v[1],rot:pg.rotate,page:pg};doc.dims.set(src+':'+i,d);return d;
  }
  S.addSource=async function(doc,bytes,name){
    const dec=await decrypt(bytes,S.askPassword),src=S.id('s'),pdf=await loadPdfjs(dec.bytes);await S.call('addSource',src,dec.bytes);doc.pdfs.set(src,pdf);
    for(let i=0;i<pdf.numPages;i++)await dims(doc,src,i);
    return Array.from({length:pdf.numPages},(_,i)=>({id:S.id('p'),src,index:i,rot:0}));
  };
  S.dim=function(p,doc){
    doc=doc||S.active;if(p.src==null)return {x:0,y:0,w:p.w,h:p.h,rot:0};
    return doc.dims.get(p.src+':'+p.index)||Object.assign({},doc.dims.values().next().value,{guess:true});
  };
  /* page geometry at scale 1: size as seen, and the matrix from PDF space to the view (y down) */
  S.geo=function(p,doc){
    const d=S.dim(p,doc),rot=((d.rot+p.rot)%360+360)%360,x=d.x,y=d.y,w=d.w,h=d.h;
    const m=rot===90?[0,1,1,0,-y,-x]:rot===180?[-1,0,0,1,x+w,-y]:rot===270?[0,-1,-1,0,y+h,x+w]:[1,0,0,-1,-x,y+h];
    return {rot,w:rot%180?h:w,h:rot%180?w:h,m,d};
  };
  S.toView=(g,x,y)=>[g.m[0]*x+g.m[2]*y+g.m[4],g.m[1]*x+g.m[3]*y+g.m[5]];
  S.toPdf=(g,x,y)=>{const m=g.m,D=m[0]*m[3]-m[1]*m[2],a=x-m[4],b=y-m[5];return [(m[3]*a-m[2]*b)/D,(m[0]*b-m[1]*a)/D];};
  S.rectToPdf=(g,r)=>{const a=S.toPdf(g,r[0],r[1]),b=S.toPdf(g,r[2],r[3]);return L.norm([a[0],a[1],b[0],b[1]]);};
  S.rectToView=(g,r)=>{const a=S.toView(g,r[0],r[1]),b=S.toView(g,r[2],r[3]);return L.norm([a[0],a[1],b[0],b[1]]);};

  /* ---------- state ---------- */
  S.activate=function(doc){S.active=doc;S.sel=[];S.emit('active',doc);S.emit('change',{all:true});};
  S.dirty=doc=>doc.state!==doc.saved;
  S.commit=function(label,next,opt){
    const d=S.active;if(!d)return;if(d.readonly){S.toast(d.readonly);return;}
    const prev=d.state,state=Object.assign({},prev,next),now=performance.now();
    if(opt&&opt.merge&&d.mergeKey===opt.merge&&(opt.late||now-d.mergeAt<900)&&d.undo.length)d.mergeAt=now;
    else{d.undo.push({label,state:prev});if(d.undo.length>300)d.undo.shift();d.mergeKey=opt&&opt.merge||null;d.mergeAt=now;}
    d.redo=[];d.state=state;S.emit('change',{prev,label});
  };
  const step=(from,to)=>{const d=S.active;if(!d||!d[from].length)return null;const e=d[from].pop();d[to].push({label:e.label,state:d.state});const prev=d.state;d.state=e.state;d.mergeKey=null;S.sel=S.sel.filter(id=>S.find(id));S.emit('change',{prev,label:e.label});return e.label;};
  S.undo=()=>step('undo','redo');S.redo=()=>step('redo','undo');
  S.objs=pid=>S.active&&S.active.state.objects[pid]||[];
  S.find=id=>{const o=S.active&&S.active.state.objects;for(const k in o){const x=o[k].find(z=>z.id===id);if(x)return {pid:k,o:x};}return null;};
  S.setObjs=(pid,list,label,opt)=>S.commit(label,{objects:Object.assign({},S.active.state.objects,{[pid]:list})},opt);
  S.add=(pid,o,label)=>{o=Object.assign({id:S.id(),time:Date.now()},o);S.setObjs(pid,S.objs(pid).concat(o),label||'Add '+o.type);return o;};
  S.patch=(ids,fn,label,opt)=>{const ob=Object.assign({},S.active.state.objects);[].concat(ids).forEach(id=>{const f=S.find(id);if(f)ob[f.pid]=ob[f.pid].map(o=>o.id===id?Object.assign({},o,typeof fn==='function'?fn(o):fn):o);});S.commit(label||'Edit',{objects:ob},opt);};
  S.removeObjs=(ids,label)=>{const st=new Set([].concat(ids)),ob={};Object.entries(S.active.state.objects).forEach(([k,l])=>{ob[k]=l.some(o=>st.has(o.id))?l.filter(o=>!st.has(o.id)):l;});S.sel=S.sel.filter(i=>!st.has(i));S.commit(label||'Delete',{objects:ob});};

  /* ---------- geometry ---------- */
  S.boxOf=function(o){
    const u=l=>l.reduce((a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]);
    if(o.quads)return u(o.quads);if(o.r)return L.norm(o.r);
    if(o.type==='note')return [o.p[0],o.p[1]-20,o.p[0]+20,o.p[1]];
    if(o.p)return L.norm(o.p);
    if(o.paths){const x=[],y=[];o.paths.forEach(p=>p.forEach((v,i)=>(i&1?y:x).push(v)));return [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)];}
    return [0,0,0,0];
  };
  S.moved=function(o,dx,dy){
    const q=r=>[r[0]+dx,r[1]+dy,r[2]+dx,r[3]+dy];
    if(o.type==='textedit')return {dx:(o.dx||0)+dx,dy:(o.dy||0)+dy,r:q(o.r)};
    if(o.quads)return {quads:o.quads.map(q)};if(o.r)return {r:q(L.norm(o.r))};
    if(o.type==='note')return {p:[o.p[0]+dx,o.p[1]+dy]};if(o.p)return {p:q(o.p)};
    if(o.paths)return {paths:o.paths.map(p=>p.map((v,i)=>v+(i&1?dy:dx)))};return {};
  };
  S.scaled=function(o,a,b){
    const sx=(b[2]-b[0])/((a[2]-a[0])||1),sy=(b[3]-b[1])/((a[3]-a[1])||1),X=x=>b[0]+(x-a[0])*sx,Y=y=>b[1]+(y-a[1])*sy;
    if(o.quads)return {quads:o.quads.map(q=>[X(q[0]),Y(q[1]),X(q[2]),Y(q[3])])};if(o.r)return {r:b.slice()};
    if(o.paths)return {paths:o.paths.map(p=>p.map((v,i)=>i&1?Y(v):X(v)))};if(o.p&&o.type!=='note')return {p:[X(o.p[0]),Y(o.p[1]),X(o.p[2]),Y(o.p[3])]};return {};
  };
  const cv=document.createElement('canvas').getContext('2d');
  S.fontCss=o=>'"PCS '+({serif:'Serif',mono:'Mono'}[o.font]||'Sans')+'"';
  S.measure=(o,t)=>{cv.font=(o.italic?'italic ':'')+(o.bold?'700 ':'400 ')+'100px '+S.fontCss(o)+', sans-serif';cv.fontKerning='none';return cv.measureText(t).width*(o.size||14)/100;};
  S.layout=o=>{const f=L.frame(L.norm(o.r),o.rot||0);return L.layoutText(o.text,f.w,t=>S.measure(o,t));};
  /* grows a text box downwards (as seen) so that all its lines fit */
  S.fitText=function(o){
    const n=S.layout(o).length,h=Math.max(n*o.size*L.LEAD+o.size*.15,o.size*1.4),r=L.norm(o.r),k=o.rot||0;
    return k===90?[r[0],r[1],r[0]+h,r[3]]:k===180?[r[0],r[1],r[2],r[1]+h]:k===270?[r[2]-h,r[1],r[2],r[3]]:[r[0],r[3]-h,r[2],r[3]];
  };
  const DATA=window.__LF_DATA;
  S.fontsReady=Promise.all(Object.entries(DATA).map(([k,v])=>{const m=/^(sans|serif|mono)(.*)$/.exec(k),b=atob(v.b),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);
    const f=new FontFace('PCS '+m[1][0].toUpperCase()+m[1].slice(1),u,{weight:/b/.test(m[2])?'700':'400',style:/i$/.test(m[2])?'italic':'normal'});document.fonts.add(f);return f.load();})).catch(()=>{});

  /* ---------- drawing (SVG in PDF space) ---------- */
  S.inkPath=p=>{if(p.length<=4)return 'M'+f2(p[0])+' '+f2(p[1])+'L'+f2(p[2]==null?p[0]+.01:p[2])+' '+f2(p[3]==null?p[1]:p[3]);
    let d='M'+f2(p[0])+' '+f2(p[1]);for(let i=2;i<p.length-2;i+=2)d+='Q'+f2(p[i])+' '+f2(p[i+1])+' '+f2((p[i]+p[i+2])/2)+' '+f2((p[i+1]+p[i+3])/2);return d+'L'+f2(p[p.length-2])+' '+f2(p[p.length-1]);};
  S.svg=function(o,doc){
    const op=o.opacity==null?1:o.opacity,w=o.width==null?2:o.width,c=esc(o.color||'#000');
    const rc=(r,a)=>'<rect x="'+f2(r[0])+'" y="'+f2(r[1])+'" width="'+f2(r[2]-r[0])+'" height="'+f2(r[3]-r[1])+'" '+a+'/>';
    let s='';
    switch(o.type){
      case 'highlight':s=o.quads.map(q=>rc(q,'fill="'+c+'"')).join('');return '<g data-id="'+o.id+'" class="ob mult" opacity="'+op+'">'+s+'</g>';
      case 'underline':case 'strike':case 'squiggly':
        s=o.quads.map(q=>{const v=o.rot===90||o.rot===270,h=v?q[2]-q[0]:q[3]-q[1],lw=Math.max(.6,h*.06),t=o.type==='strike'?.45:.06,at=o.rot===90?q[2]-h*t:o.rot===270?q[0]+h*t:o.rot===180?q[3]-h*t:q[1]+h*t;let d;
          if(o.type==='squiggly'&&!v){d='M'+f2(q[0])+' '+f2(at);let x=q[0],k=0;while(x<q[2]){x=Math.min(q[2],x+2);k^=1;d+='L'+f2(x)+' '+f2(at+(k?1.6:0));}}
          else d=v?'M'+f2(at)+' '+f2(q[1])+'V'+f2(q[3]):'M'+f2(q[0])+' '+f2(at)+'H'+f2(q[2]);
          return rc(q,'fill="transparent"')+'<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+f2(lw)+'"/>';}).join('');break;
      case 'ink':s=o.paths.map(p=>{const d=S.inkPath(p);return '<path d="'+d+'" class="fat"/><path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';}).join('');break;
      case 'rect':case 'ellipse':{const r=L.norm(o.r),k=o.stroke&&w>0,i=k?w/2:0,a='fill="'+(o.fill?esc(o.fill):'none')+'" '+(k?'stroke="'+esc(o.stroke)+'" stroke-width="'+w+'"':'')+(o.fill?'':' pointer-events="stroke"');
        const q=[r[0]+i,r[1]+i,Math.max(r[0]+i+.1,r[2]-i),Math.max(r[1]+i+.1,r[3]-i)];
        const el=(x,e)=>o.type==='rect'?rc(x,e):'<ellipse cx="'+f2((x[0]+x[2])/2)+'" cy="'+f2((x[1]+x[3])/2)+'" rx="'+f2((x[2]-x[0])/2)+'" ry="'+f2((x[3]-x[1])/2)+'" '+e+'/>';
        s=el(q,'class="fat"')+el(q,a);break;}
      case 'line':case 'arrow':{const [a,b,x,y]=o.p,an=Math.atan2(y-b,x-a),H=Math.max(8,w*4.5),ar=o.type==='arrow',ex=ar?x-Math.cos(an)*H*.7:x,ey=ar?y-Math.sin(an)*H*.7:y,d='M'+f2(a)+' '+f2(b)+'L'+f2(ex)+' '+f2(ey);
        s='<path d="'+d+'" class="fat"/><path d="'+d+'" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round"/>'+(ar?'<path fill="'+c+'" d="M'+[x,y].map(f2).join(' ')+'L'+[x-H*Math.cos(an-.42),y-H*Math.sin(an-.42)].map(f2).join(' ')+'L'+[x-H*Math.cos(an+.42),y-H*Math.sin(an+.42)].map(f2).join(' ')+'Z"/>':'');break;}
      case 'text':{const r=L.norm(o.r),f=L.frame(r,o.rot||0),ls=S.layout(o);
        s=rc(r,'fill="'+(o.bg?esc(o.bg):'transparent')+'"')+'<g transform="matrix('+f.m.join(' ')+')" style="font:'+(o.italic?'italic ':'')+(o.bold?700:400)+' '+o.size+'px '+S.fontCss(o).replace(/"/g,"'")+',sans-serif;font-kerning:none" fill="'+c+'">'+ls.map((l,i)=>{const lw=o.align&&o.align!=='left'?S.measure(o,l):0,x=o.align==='center'?(f.w-lw)/2:o.align==='right'?f.w-lw:0;return '<text xml:space="preserve" x="'+f2(x)+'" y="'+f2(i*o.size*L.LEAD+o.size*.96)+'">'+esc(l)+'</text>';}).join('')+'</g>';break;}
      case 'image':case 'stamp':{const im=(doc||S.active).images[o.img],f=L.frame(L.norm(o.r),o.rot||0);s=im?'<image transform="matrix('+f.m.join(' ')+')" width="'+f2(f.w)+'" height="'+f2(f.h)+'" preserveAspectRatio="none" href="'+im.url+'"/>':'';break;}
      case 'note':{const [x,y]=o.p;s='<path d="M'+f2(x+1)+' '+f2(y-1)+'h18v-15h-10l-4 -3.5v3.5h-4z" fill="'+esc(o.color||'#ffd60a')+'" stroke="#0005" stroke-width=".7"/><path d="M'+f2(x+4)+' '+f2(y-5)+'h12m-12 -3.5h12m-12 -3.5h8" stroke="#0008" stroke-width="1"/>';break;}
      case 'redact':s=(o.quads||[L.norm(o.r)]).map(q=>rc(q,'fill="'+esc(o.color||'#000000')+'" fill-opacity=".82" stroke="#e5484d" stroke-width="1.2"')).join('');break;
      case 'textedit':s=rc(L.norm(o.r),'fill="transparent"');break;
    }
    return '<g data-id="'+o.id+'" class="ob" opacity="'+op+'">'+s+'</g>';
  };

  /* ---------- images ---------- */
  S.imageInfo=async function(bytes){
    const jpg=bytes[0]===0xff&&bytes[1]===0xd8,url=URL.createObjectURL(new Blob([bytes],{type:jpg?'image/jpeg':'image/png'})),im=new Image();im.src=url;await im.decode().catch(()=>{});return {url,w:im.naturalWidth||100,h:im.naturalHeight||100,bytes};
  };
  S.addImage=async function(blob){
    let b=new Uint8Array(await blob.arrayBuffer());const png=b[0]===0x89&&b[1]===0x50,jpg=b[0]===0xff&&b[1]===0xd8;
    if(!png&&!jpg){const bm=await createImageBitmap(blob),c=document.createElement('canvas');c.width=bm.width;c.height=bm.height;c.getContext('2d').drawImage(bm,0,0);const o=await new Promise(r=>c.toBlob(r,'image/png'));if(!o)throw new Error('This image could not be read.');b=new Uint8Array(await o.arrayBuffer());}
    const id=S.id('i');S.active.images[id]=await S.imageInfo(b);await S.call('addImage',id,b);return id;
  };
  /* text the bundled fonts cannot draw (for example Bengali or Chinese) becomes a sharp image using the system fonts */
  async function textImage(o,line){
    const k=4,one=line!=null,c=document.createElement('canvas'),x=c.getContext('2d'),font=(o.italic?'italic ':'')+(o.bold?'700 ':'400 ')+(o.size*k)+'px '+S.fontCss(o)+', system-ui, sans-serif';
    const f=one?null:L.frame(L.norm(o.r),o.rot||0);x.font=font;
    c.width=Math.max(1,Math.ceil(one?x.measureText(line).width+2:f.w*k));c.height=Math.max(1,Math.ceil(one?o.size*1.4*k:f.h*k));x.font=font;x.fillStyle=o.color||'#000';
    if(one)x.fillText(line,0,o.size*k);else L.layoutText(o.text,f.w,t=>x.measureText(t).width/k).forEach((l,i)=>{const lw=x.measureText(l).width;x.fillText(l,o.align==='center'?(c.width-lw)/2:o.align==='right'?c.width-lw:0,(i*o.size*L.LEAD+o.size*.96)*k);});
    const b=await new Promise(r=>c.toBlob(r,'image/png'));return new Uint8Array(await b.arrayBuffer());
  }

  /* ---------- build: one code path for preview, save, export ---------- */
  S.input=(doc,extra)=>Object.assign({main:doc.main,pages:doc.state.pages.map(p=>{const d=p.src==null?p:S.dim(p,doc);return {id:p.id,src:p.src,index:p.index,rot:p.rot,w:d.w,h:d.h};}),objects:doc.state.objects,form:doc.state.form,meta:doc.state.meta,removed:doc.state.removed},extra);
  S.build=async function(doc,extra){
    await S.fontsReady;const inp=S.input(doc,extra);
    for(let i=0;i<4;i++){
      const r=await S.call('build',inp);if(r.bytes)return r;
      inp.textImages=inp.textImages||{};
      for(const key of r.needs.textImages){const [id,line]=key.split(':');let o=null;Object.values(inp.objects).forEach(l=>{o=o||l.find(x=>x.id===id);});inp.textImages[key]=await textImage(o,line==null?null:o.text.split('\n')[+line]);}
      inp.rasters=inp.rasters||{};
      for(const pid of r.needs.rasters){
        const pg=doc.state.pages.find(p=>p.id===pid),one=await S.call('build',Object.assign({},inp,{only:pid,contentOnly:true,pages:[Object.assign({},inp.pages.find(p=>p.id===pid),{rot:0})]}));
        const pdf=await loadPdfjs(one.bytes),p=await pdf.getPage(1),v=p.getViewport({scale:1,rotation:0}),sc=Math.min(220/72,Math.sqrt(20e6/(v.width*v.height))),vp=p.getViewport({scale:sc,rotation:0}),c=document.createElement('canvas');c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);
        await p.render({canvasContext:c.getContext('2d'),viewport:vp,background:'#fff'}).promise;const b=await new Promise(q=>c.toBlob(q,'image/jpeg',.92));inp.rasters[pid]=new Uint8Array(await b.arrayBuffer());c.width=c.height=0;pdf.destroy();
      }
    }
    throw new Error('The document could not be built.');
  };
  /* pages whose existing text was edited are re-rendered from the engine's real output, so the screen shows what will be saved */
  S.pageSource=function(p){
    const doc=S.active,ed=S.objs(p.id).filter(o=>o.type==='textedit');
    if(!ed.length||p.src==null)return null;
    const key=JSON.stringify(ed),c=doc.over.get(p.id);if(c&&c.key===key)return c;
    const e={key,old:c&&(c.pdf?c:c.old)||null,pdf:null};doc.over.set(p.id,e);
    e.ready=S.build(doc,{only:p.id,contentOnly:true,bare:true,keepMarks:true,objects:{[p.id]:ed},pages:[{id:p.id,src:p.src,index:p.index,rot:0}],form:{},meta:null}).then(async r=>{
      e.bytes=r.bytes.slice();e.pdf=await loadPdfjs(r.bytes);e.page=await e.pdf.getPage(1);e.old=null;return e;}).catch(x=>{e.err=x;console.error(x);S.toast('This text could not be changed: '+x.message);return e;});
    return e;
  };
  S.lines=async function(p,all){
    const doc=S.active;if(p.src==null)return [];const k=p.src+':'+p.index+(all?':a':'');
    if(!doc.lines.has(k))doc.lines.set(k,S.call('analyze',p.src,p.index,!!all).catch(()=>[]));return doc.lines.get(k);
  };
  /* Where the letters of edited lines really are, read back from the page as drawn. */
  async function drawnLines(p){
    const o=S.pageSource(p);if(!o)return [];await o.ready;if(!o.bytes||o.err)return [];
    return o.drawn||(o.drawn=(async()=>{const id=S.id('o');await S.call('addSource',id,o.bytes.slice());try{return await S.call('analyze',id,0,true);}finally{S.call('dropSource',id);}})().catch(()=>[]));
  }
  function placed(e,t,i,drawn){
    const x=e.x+(e.dx||0),y=e.y+(e.dy||0)-i*e.size*1.2,c=Math.cos(e.angle||0),s=Math.sin(e.angle||0);
    for(const l of drawn){
      if(Math.abs((l.angle||0)-(e.angle||0))>.02)continue;const u=(x-l.x)*c+(y-l.y)*s,v=-(x-l.x)*s+(y-l.y)*c;if(Math.abs(v)>1)continue;
      for(let k=l.text.indexOf(t);k>=0;k=l.text.indexOf(t,k+1)){if(!l.cx[k]||!l.cx[k+t.length-1]||Math.abs(l.cx[k][0]-u)>e.size*.3)continue;const o=l.cx[k][0];return {x:l.x+o*c,y:l.y+o*s,cx:l.cx.slice(k,k+t.length).map(q=>[q[0]-o,q[1]-o]),w:l.cx[k+t.length-1][1]-o};}
    }
    const m=[...t].length?Array.from({length:t.length+1},(_,k)=>S.measure(e,t.slice(0,k))):[0,1];
    return {x,y,cx:Array.from({length:Math.max(1,t.length)},(_,k)=>[m[k],m[k+1]]),w:m[m.length-1]};
  }
  /* visible text lines of a page including edits already made */
  S.linesNow=async function(p,all){
    const ls=await S.lines(p,all),ed=S.objs(p.id).filter(o=>o.type==='textedit');if(!ed.length)return ls;
    const gone=new Set(),drawn=await drawnLines(p);ed.forEach(e=>e.ids.forEach(i=>gone.add(i)));
    return ls.filter(l=>!l.ids.some(i=>gone.has(i))).concat(ed.filter(e=>e.text.trim()).flatMap(e=>e.text.split('\n').map((t,i)=>({text:t,edit:e.id,part:i,r:e.r,angle:e.angle||0,size:e.size,color:e.color,...placed(e,t,i,drawn)}))));
  };
  S.quadOf=function(l,a,b){
    const x0=l.cx[a]?l.cx[a][0]:0,x1=l.cx[b-1]?l.cx[b-1][1]:l.w,c=Math.cos(l.angle),s=Math.sin(l.angle),up=l.size*.92,dn=l.size*.24;
    const P=[[x0,-dn],[x1,-dn],[x0,up],[x1,up]].map(([u,v])=>[l.x+u*c-v*s,l.y+u*s+v*c]);return [Math.min(...P.map(p=>p[0])),Math.min(...P.map(p=>p[1])),Math.max(...P.map(p=>p[0])),Math.max(...P.map(p=>p[1]))];
  };
  S.search=async function(q,opt,onPage){
    opt=opt||{};const doc=S.active,out=[];if(!q)return out;let rx;
    try{rx=new RegExp(opt.regex?q:q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+'),opt.matchCase?'g':'gi');}catch(e){throw new Error('That pattern is not valid: '+e.message);}
    const pages=doc.state.pages;
    for(let i=0;i<pages.length;i++){
      if(opt.pages&&!opt.pages.includes(i+1))continue;const ls=await S.linesNow(pages[i],true);if(opt.stop&&opt.stop())return out;
      const hit=[];for(const l of ls){rx.lastIndex=0;let m;while((m=rx.exec(l.text))){if(!m[0]){rx.lastIndex++;continue;}hit.push({pid:pages[i].id,page:i+1,line:l,at:m.index,len:m[0].length,text:m[0],m,quad:S.quadOf(l,m.index,m.index+m[0].length),ctx:[l.text.slice(Math.max(0,m.index-24),m.index),m[0],l.text.slice(m.index+m[0].length,m.index+m[0].length+30)]});}}
      out.push(...hit);if(onPage&&hit.length)onPage(hit,i);
    }
    return out;
  };
  /* turns an analysed line into an editable replacement */
  S.lineEdit=(l,text,more)=>Object.assign({type:'textedit',ids:l.ids,fontAt:l.fontAt,text,orig:l.text,x:l.x,y:l.y,angle:l.angle,size0:l.size,size:l.size,color:l.color,font:l.family,bold:l.bold,italic:l.italic,r:l.r.slice()},more);
  S.replace=async function(q,to,opt){
    const hits=await S.search(q,opt),by=new Map();if(!hits.length)return 0;let n=0;
    hits.forEach(h=>{if(h.line.hidden)return;const k=h.line;if(!by.has(k))by.set(k,[]);by.get(k).push(h);});
    const ob=Object.assign({},S.active.state.objects);
    const follow=[];
    by.forEach((hs,l)=>{let t=l.text;hs.sort((a,b)=>b.at-a.at);
      /* a redaction already marked on this line stays with the words it covers */
      (ob[hs[0].pid]||[]).forEach(o=>{if(o.type!=='redact'||!o.quads)return;o.quads.forEach((q,qi)=>{let a=-1,b=-1;for(let k=0;k<l.text.length;k++){const c=S.quadOf(l,k,k+1);if(Math.min(c[2],q[2])-Math.max(c[0],q[0])>.4&&Math.min(c[3],q[3])-Math.max(c[1],q[1])>l.size*.25){if(a<0)a=k;b=k+1;}}
        if(a<0)return;const map=(i,end)=>{let d=0;for(const h of hs){const e=h.at+h.len;if(e<=i)d+=to.length-h.len;else if(h.at<i)return map(end?e:h.at,end);}return i+d;};follow.push({pid:hs[0].pid,id:o.id,qi,l,a:map(a,false),b:map(b,true)});});});
      hs.forEach(h=>{t=t.slice(0,h.at)+to+t.slice(h.at+h.len);n++;});const pid=hs[0].pid;
      if(l.edit)ob[pid]=ob[pid].map(o=>o.id===l.edit?Object.assign({},o,{text:o.text.split('\n').map(x=>x===l.text?t:x).join('\n')}):o);
      else{const id=S.id();l.made=id;ob[pid]=(ob[pid]||[]).concat(Object.assign({id},S.lineEdit(l,t)));}});
    if(!n)return n;const key='rp'+S.id();S.commit('Replace text',{objects:ob},{merge:key});
    if(follow.length){
      const nw=Object.assign({},S.active.state.objects);
      for(const f of follow){const p=S.active.state.pages.find(x=>x.id===f.pid),l=(await S.linesNow(p,true)).find(x=>x.edit===(f.l.edit||f.l.made)&&x.part===(f.l.part||0));
        nw[f.pid]=nw[f.pid].map(o=>o.id!==f.id?o:Object.assign({},o,{quads:o.quads.map((q,i)=>i!==f.qi?q:l&&f.b>f.a?S.quadOf(l,f.a,f.b):q)}));}
      S.commit('Replace text',{objects:nw},{merge:key,late:true});
    }
    return n;
  };
})();
