/* Tools: Batch Workflow & My Tools */
(function(){
if(window.__pdfcMissing) return;
// ===== Step 9: Batch Workflow =====
(function(){
  const $=id=>document.getElementById(id); const N=PDFLib.PDFName, L=PDFLib;
  let files=[], steps=[];
  const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
  const hex=h=>L.rgb(parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255);
  function geo(pg){ const cb=pg.getCropBox(), rot=((pg.getRotation().angle%360)+360)%360, pw=cb.width, ph=cb.height, sw=rot===90||rot===270, vw=sw?ph:pw, vh=sw?pw:ph;
    const P=(vx,vy)=>{ let x=vx,y=vy; if(rot===90){x=pw-vy;y=vx;} else if(rot===180){x=pw-vx;y=ph-vy;} else if(rot===270){x=vy;y=ph-vx;} return {x:cb.x+x,y:cb.y+y}; };
    return {cb,rot,pw,ph,vw,vh,P}; }
  const font=async(doc,c)=>c.font||(c.font=await doc.embedFont(L.StandardFonts.Helvetica));
  /* text that the standard PDF font can't write (Hindi, Arabic, Chinese …) is drawn as a picture so a batch never fails because of it */
  const tx=async(doc,c,text,size,color)=>{ const ft=await font(doc,c);
    try{ const w=ft.widthOfTextAtSize(text,size); return {w,async draw(pg,o){ pg.drawText(text,{x:o.x,y:o.y,size,font:ft,color:hex(color),opacity:o.opacity,rotate:L.degrees(o.rotate||0)}); }}; }catch(e){}
    const k=4,cv=document.createElement('canvas'),cx=cv.getContext('2d'),fam='"Noto Sans","Noto Sans Devanagari","Noto Sans Bengali","Noto Sans Arabic","Noto Sans CJK SC","Segoe UI",Arial,sans-serif';
    cx.font=(size*k)+'px '+fam; const w=Math.max(1,cx.measureText(text).width/k); cv.width=Math.ceil(w*k)+8; cv.height=Math.ceil(size*1.7*k);
    cx.font=(size*k)+'px '+fam; cx.fillStyle=color||'#000000'; cx.textBaseline='alphabetic'; cx.fillText(text,4,size*1.3*k);
    c.imgs=c.imgs||{}; const key=text+'|'+size+'|'+color;
    let im=c.imgs[key]; const cwPt=cv.width/k, chPt=cv.height/k;
    if(!im){ im=await doc.embedPng(cv.toDataURL('image/png')); c.imgs[key]=im; }
    cv.width=cv.height=0;
    return {w,async draw(pg,o){ const th=(o.rotate||0)*Math.PI/180,d=size*0.4,dx=d*Math.sin(th)-Math.cos(th),dy=-d*Math.cos(th)-Math.sin(th);
      pg.drawImage(im,{x:o.x+dx,y:o.y+dy,width:cwPt,height:chPt,rotate:L.degrees(o.rotate||0),opacity:o.opacity==null?1:o.opacity}); }}; };
  const scopeOK=(sc,i)=>sc==='all'||(sc==='odd'&&i%2===0)||(sc==='even'&&i%2===1)||(sc==='skip1'&&i>0);
  const SCOPES=[['all','All pages'],['skip1','All except first'],['odd','Odd pages'],['even','Even pages']];

  const OPS={
    pages:{label:'Keep / remove pages',f:[{k:'mode',t:'sel',o:[['remove','Remove'],['keep','Keep only']],d:'remove'},{k:'range',t:'txt',d:'1',l:'Pages (e.g. 1, 3-5)'}],
      reload:true, async run(doc,p){ const n=doc.getPageCount(), set=new Set(parseRanges(p.range||'',n)); if(!set.size) throw new Error('No valid pages in "'+p.range+'"');
        const del=[]; for(let i=0;i<n;i++){ if(p.mode==='remove'?set.has(i):!set.has(i)) del.push(i); }
        if(del.length>=n) throw new Error('This would remove every page'); del.sort((a,b)=>b-a).forEach(i=>doc.removePage(i)); }},
    reverse:{label:'Reverse page order',f:[],reload:true,async run(doc){ const n=doc.getPageCount(); for(let i=0;i<n-1;i++){ const pg=doc.getPage(n-1); doc.removePage(n-1); doc.insertPage(i,pg); } }},
    rotate:{label:'Rotate',f:[{k:'angle',t:'sel',o:[['90','90° clockwise'],['180','180°'],['270','90° counter-clockwise']],d:'90'},{k:'scope',t:'sel',o:SCOPES,d:'all'}],
      async run(doc,p){ doc.getPages().forEach((pg,i)=>{ if(scopeOK(p.scope,i)) pg.setRotation(L.degrees((pg.getRotation().angle+parseInt(p.angle,10))%360)); }); }},
    crop:{label:'Crop margins',f:['t','r','b','l'].map(k=>({k,t:'num',d:5,l:{t:'Top %',r:'Right %',b:'Bottom %',l:'Left %'}[k]})),
      async run(doc,p){ const T=+p.t||0,R=+p.r||0,B=+p.b||0,Lf=+p.l||0; if(T+B>=95||Lf+R>=95) throw new Error('Crop margins too large');
        doc.getPages().forEach(pg=>{ const g=geo(pg),cb=g.cb; const mt=T/100*g.vh,mr=R/100*g.vw,mb=B/100*g.vh,ml=Lf/100*g.vw;
          const m={0:{top:mt,right:mr,bottom:mb,left:ml},90:{left:mt,top:mr,right:mb,bottom:ml},180:{bottom:mt,left:mr,top:mb,right:ml},270:{right:mt,bottom:mr,left:mb,top:ml}}[g.rot];
          pg.setCropBox(cb.x+m.left,cb.y+m.bottom,cb.width-m.left-m.right,cb.height-m.top-m.bottom); }); }},
    stamp:{label:'Header / footer / page numbers',f:[{k:'pos',t:'sel',o:[['fc','Footer center'],['fl','Footer left'],['fr','Footer right'],['hc','Header center'],['hl','Header left'],['hr','Header right']],d:'fc'},
      {k:'text',t:'txt',d:'Page {page} of {total}',l:'Text ({page} {total} {date} {file})'},{k:'size',t:'num',d:10,l:'Size'},{k:'color',t:'col',d:'#404040',l:'Color'},{k:'scope',t:'sel',o:SCOPES,d:'all'}],
      async run(doc,p,c){ const n=doc.getPageCount(), size=+p.size||10, mg=28, date=new Date().toLocaleDateString();
        for(const [i,pg] of doc.getPages().entries()){ if(!scopeOK(p.scope,i)) continue; const g=geo(pg);
          const t=(p.text||'').replace(/\{page\}/g,i+1).replace(/\{total\}/g,n).replace(/\{date\}/g,date).replace(/\{file\}/g,c.name); if(!t.trim()) continue;
          const T=await tx(doc,c,t,size,p.color), tw=T.w, al=p.pos[1], top=p.pos[0]==='h';
          const vx=al==='l'?mg:al==='r'?g.vw-mg-tw:(g.vw-tw)/2, q=g.P(vx,top?g.vh-mg-size*.8:mg);
          await T.draw(pg,{x:q.x,y:q.y,rotate:g.rot}); } }},
    watermark:{label:'Text watermark',f:[{k:'text',t:'txt',d:'CONFIDENTIAL',l:'Text'},{k:'size',t:'num',d:60,l:'Size'},{k:'opacity',t:'num',d:20,l:'Opacity %'},{k:'color',t:'col',d:'#888888',l:'Color'}],
      async run(doc,p,c){ const size=+p.size||60, th=Math.PI/4;
        const opRaw=parseFloat(p.opacity), op=Math.min(1,Math.max(0,(isNaN(opRaw)?20:opRaw)/100));
        for(const pg of doc.getPages()){ const g=geo(pg), T=await tx(doc,c,p.text||'',size,p.color), tw=T.w;
          const sx=g.vw/2-(tw/2)*Math.cos(th)+size*.3*Math.sin(th), sy=g.vh/2-(tw/2)*Math.sin(th)-size*.3*Math.cos(th), q=g.P(sx,sy);
          await T.draw(pg,{x:q.x,y:q.y,opacity:op,rotate:45+g.rot}); } }},
    meta:{label:'Set metadata (title / author …)',f:[{k:'title',t:'txt',d:'',l:'Title'},{k:'author',t:'txt',d:'',l:'Author'},{k:'subject',t:'txt',d:'',l:'Subject'},{k:'keywords',t:'txt',d:'',l:'Keywords (comma separated)'}],
      async run(doc,p){ if(p.title) doc.setTitle(p.title); if(p.author) doc.setAuthor(p.author); if(p.subject) doc.setSubject(p.subject);
        if(p.keywords) doc.setKeywords(p.keywords.split(',').map(x=>x.trim()).filter(Boolean)); }},
    clean:{label:'Clean (metadata / forms / annotations)',f:[{k:'meta',t:'chk',d:true,l:'Remove metadata'},{k:'flat',t:'chk',d:true,l:'Flatten forms'},{k:'annots',t:'chk',d:false,l:'Remove annotations'}],
      async run(doc,p){ if(p.flat) try{ doc.getForm().flatten(); }catch(e){}
        if(p.annots) doc.getPages().forEach(pg=>pg.node.delete(N.of('Annots')));
        if(p.meta){ try{ doc.catalog.delete(N.of('Metadata')); }catch(e){} doc.getPages().forEach(pg=>['Metadata','PieceInfo'].forEach(k=>{ try{ pg.node.delete(N.of(k)); }catch(_){} })); try{ const r=doc.context.trailerInfo.Info, i=r&&doc.context.lookup(r); if(i&&i.keys) i.keys().slice().forEach(k=>i.delete(k)); delete doc.context.trailerInfo.Info; }catch(e){} } }}
  };
  $('wf-op').innerHTML=Object.entries(OPS).map(([k,o])=>'<option value="'+k+'">'+o.label+'</option>').join('');

  function syncGo(){
    const ok=files.length&&steps.length, go=$('wf-go'), h=$('wf-hint'), cl=$('wf-clear');
    if(!go.classList.contains('busy')) go.disabled=!ok;
    if(cl) cl.disabled=!files.length;
    if(h){ h.className='wf-hint'+(ok?' ready':'');
      h.textContent=ok?('Ready: '+files.length+' PDF'+(files.length>1?'s':'')+' × '+steps.length+' step'+(steps.length>1?'s':'')+'.')
        :(!files.length&&!steps.length?'To run: add at least one PDF and one step.':!files.length?'To run: add at least one PDF.':'To run: add at least one step.'); }
  }
  function addStep(op,p){ const d={}; OPS[op].f.forEach(f=>d[f.k]=f.d); steps.push({op,p:Object.assign(d,p||{})}); renderSteps(); }
  function renderSteps(){
    const box=$('wf-steps'); box.textContent='';
    if(!steps.length){ const e=document.createElement('div'); e.className='wf-empty'; e.textContent='No steps yet — pick a step type and click “Add step”.'; box.appendChild(e); }
    steps.forEach((st,i)=>{ const o=OPS[st.op], card=document.createElement('div'); card.className='wf-step';
      const head=document.createElement('div'); head.className='wf-head'; const b=document.createElement('b'); b.textContent=(i+1)+'. '+o.label; head.appendChild(b);
      [['↑','Move step up',()=>{if($('wf-go').classList.contains('busy'))return;if(i>0){[steps[i-1],steps[i]]=[steps[i],steps[i-1]];renderSteps();}}],['↓','Move step down',()=>{if($('wf-go').classList.contains('busy'))return;if(i<steps.length-1){[steps[i+1],steps[i]]=[steps[i],steps[i+1]];renderSteps();}}],['⧉','Duplicate step',()=>{if($('wf-go').classList.contains('busy'))return;steps.splice(i+1,0,JSON.parse(JSON.stringify(steps[i])));renderSteps();}],['✕','Remove step',()=>{if($('wf-go').classList.contains('busy'))return;steps.splice(i,1);renderSteps();}]].forEach(([t,lbl,fn])=>{ const x=document.createElement('button'); x.type='button'; x.textContent=t; x.title=lbl; x.setAttribute('aria-label',lbl); x.onclick=fn; head.appendChild(x); });
      card.appendChild(head); const fl=document.createElement('div'); fl.className='wf-fields';
      o.f.forEach(f=>{ const w=document.createElement('label'); w.className='wf-f'; const sp=document.createElement('span'); sp.textContent=f.l||f.k==='angle'&&'Angle'||f.k==='scope'&&'Apply to'||f.k==='mode'&&'Action'||f.k==='pos'&&'Position'||f.k; let el;
        if(f.t==='sel'){ el=document.createElement('select'); f.o.forEach(([v,l])=>el.appendChild(new Option(l,v,false,v===st.p[f.k]))); el.onchange=()=>st.p[f.k]=el.value; }
        else if(f.t==='chk'){ el=Object.assign(document.createElement('input'),{type:'checkbox',checked:!!st.p[f.k]}); el.onchange=()=>st.p[f.k]=el.checked; }
        else { el=Object.assign(document.createElement('input'),{type:f.t==='num'?'number':f.t==='col'?'color':'text',value:st.p[f.k]}); el.oninput=()=>st.p[f.k]=f.t==='num'?parseFloat(el.value):el.value; }
        w.append(sp,el); fl.appendChild(w); });
      card.appendChild(fl); box.appendChild(card); });
    syncGo(); try{ saveCur(); }catch(e){}
  }
  $('wf-add').onclick=()=>{ if($('wf-go').classList.contains('busy')) return; addStep($('wf-op').value); };

  function renderFiles(){
    renderFileList('wf-list',files,(a,b)=>{ if($('wf-go').classList.contains('busy')) return; const [x]=files.splice(a,1);files.splice(b,0,x);renderFiles();},i=>{ if($('wf-go').classList.contains('busy')) return; files.splice(i,1);renderFiles();});
    syncGo();
  }
  setupDrop('wf-drop','wf-input',f=>{ if($('wf-go').classList.contains('busy')) return; files=files.concat(f); renderFiles(); },true,isPdfFile,'wf-status');
  $('wf-clear').onclick=()=>{ if($('wf-go').classList.contains('busy')) return; files=[]; $('wf-input').value=''; renderFiles(); };

  // presets
  const presets=()=>{ try{ const o=JSON.parse(store.get('amiyo_pdf_wf')||'{}'); const m=Object.create(null); if(o&&typeof o==='object'&&!Array.isArray(o)) Object.keys(o).forEach(k=>{ if(k!=='__proto__'&&k!=='constructor'&&k!=='prototype') m[k]=o[k]; }); return m; }catch(e){ return Object.create(null); } };
  function refreshPresets(){ const pl=presets(), sel=$('wf-plist'); sel.textContent=''; const names=Object.keys(pl); if(!names.length) sel.appendChild(new Option('(no presets)','')); names.forEach(n=>sel.appendChild(new Option(n,n))); }
  $('wf-psave').onclick=()=>{ const n=$('wf-pname').value.trim(); if(!n||!steps.length){ setStatus('wf-status','Enter a preset name and add at least one step.','err'); return; }
    const pl=presets(); if(Object.prototype.hasOwnProperty.call(pl,n)&&!confirm('A preset named “'+n+'” already exists. Replace it?')) return; pl[n]={steps:JSON.parse(JSON.stringify(steps)),out:$('wf-out').value,pattern:$('wf-fname').value}; store.set('amiyo_pdf_wf',JSON.stringify(pl)); refreshPresets(); $('wf-plist').value=n; setStatus('wf-status','Preset “'+n+'” saved in this browser.','ok'); };
  $('wf-pload').onclick=()=>{ if($('wf-go').classList.contains('busy')) return; const pl=presets(), k=$('wf-plist').value; const raw=Object.prototype.hasOwnProperty.call(pl,k)?pl[k]:null; if(!raw) return; const pr=Array.isArray(raw)?raw:(raw.steps||[]); steps=[]; pr.forEach(s=>s&&Object.prototype.hasOwnProperty.call(OPS,s.op)&&addStep(s.op,s.p)); if(!Array.isArray(raw)){ if(raw.out==='merge'||raw.out==='zip') $('wf-out').value=raw.out; if(typeof raw.pattern==='string') $('wf-fname').value=raw.pattern; } try{ saveCur(); }catch(e){} setStatus('wf-status','Preset loaded (steps and output settings).','ok'); };
  $('wf-pdel').onclick=()=>{ const pl=presets(), n=$('wf-plist').value; if(!Object.prototype.hasOwnProperty.call(pl,n)) return; if(!confirm('Delete the preset “'+n+'”?')) return; delete pl[n]; store.set('amiyo_pdf_wf',JSON.stringify(pl)); refreshPresets(); setStatus('wf-status','Preset deleted.'); };
  const CUR='amiyo_pdf_wf_cur', saveCur=()=>store.set(CUR,JSON.stringify({steps,out:$('wf-out').value,pattern:$('wf-fname').value}));
  try{ const cur=JSON.parse(store.get(CUR)||'null'); if(cur&&Array.isArray(cur.steps)){ cur.steps.forEach(s=>{ if(s&&OPS[s.op]){ const d={}; OPS[s.op].f.forEach(f=>d[f.k]=f.d); steps.push({op:s.op,p:Object.assign(d,s.p||{})}); } }); if(cur.out==='merge'||cur.out==='zip') $('wf-out').value=cur.out; if(typeof cur.pattern==='string'&&cur.pattern) $('wf-fname').value=cur.pattern; } }catch(e){}
  $('wf-out').addEventListener('change',saveCur); $('wf-fname').addEventListener('input',saveCur); $('wf-steps').addEventListener('input',saveCur); $('wf-steps').addEventListener('change',saveCur);
  refreshPresets(); renderSteps();

  withBusy($('wf-go'),'Running…',async ()=>{
    if(!files.length||!steps.length){ setStatus('wf-status','Add files and at least one step.','err'); return; }
    const prog=$('wf-progress'); prog.style.display='block'; prog.max=files.length; prog.value=0;
    const results=[], fails=[], used=new Set();
    const runFiles=files.slice(), runSteps=JSON.parse(JSON.stringify(steps));
    try{
      for(let fi=0;fi<runFiles.length;fi++){
        checkCompressCancel();
        const f=runFiles[fi], base=f.name.replace(/\.pdf$/i,''); setStatus('wf-status','Processing '+(fi+1)+'/'+runFiles.length+': '+f.name);
        try{
          let doc=await loadEditable(await f.arrayBuffer()); const ctx={name:base};
          for(const st of runSteps){ await OPS[st.op].run(doc,st.p,ctx);
            /* pdf-lib keeps a stale page list after removePage, so reload the document before the next step sees it */
            if(OPS[st.op].reload){ doc=await loadEditable(await doc.save()); ctx.font=null; ctx.imgs=null; } }
          const pat=($('wf-fname').value||'{name}-batch').replace(/\{name\}/g,base).replace(/\{n\}/g,fi+1).replace(/[\\\/:*?"<>|]+/g,'-').replace(/\.pdf$/i,'').trim()||(base+'-batch');
          let nm=pat+'.pdf', k=2; while(used.has(nm)) nm=pat+'-'+(k++)+'.pdf'; used.add(nm);
          results.push({name:nm,bytes:await doc.save()});
        }catch(err){ const m=friendlyError(err); fails.push(f.name+': '+(/WinAnsi|encode/i.test(m)?'unsupported (non-Latin) characters in text':m)); }
        prog.value=fi+1;
      }
      if(!results.length){ setStatus('wf-status','Nothing was produced. '+fails.join(' | '),'err'); return; }
      if($('wf-out').value==='merge'&&results.length>1){
        const out=await PDFDocument.create({updateMetadata:false});
        try{ const f0=await PDFDocument.load(results[0].bytes), T=f0.getTitle(), A=f0.getAuthor(), S=f0.getSubject(); if(T) out.setTitle(T); if(A) out.setAuthor(A); if(S) out.setSubject(S); }catch(e){}
        for(const r of results){ const src=await PDFDocument.load(r.bytes); (await out.copyPages(src,src.getPageIndices())).forEach(pg=>out.addPage(pg)); }
        download(await out.save(),'pdf-controller-batch-merged.pdf','application/pdf','wf-status');
      } else if(results.length===1) download(results[0].bytes,results[0].name,'application/pdf','wf-status');
      else { const z=new JSZip(); results.forEach(r=>z.file(r.name,r.bytes)); download(await z.generateAsync({type:'uint8array'}),'pdf-controller-batch.zip','application/zip','wf-status'); }
      setStatus('wf-status','Done — '+results.length+' file(s) processed'+(fails.length?'; '+fails.length+' failed: '+fails.join(' | ').replace(/[.\s]+$/,''):'')+'.',fails.length?'err':'ok');
    }catch(err){ if(err && err.name === 'CancelError') throw err; setStatus('wf-status','Error: '+friendlyError(err),'err'); }
    finally{ prog.style.display='none'; }
  });

  /* ===== Custom tools: save a chain as a one-click tool ===== */
  const CT_KEY='amiyo_pdf_ctools'; let ctFiles=[];
  const ctAll=()=>{ try{ const o=JSON.parse(store.get(CT_KEY)||'{}'); const m=Object.create(null); if(o&&typeof o==='object'&&!Array.isArray(o)) Object.keys(o).forEach(k=>{ if(k!=='__proto__'&&k!=='constructor'&&k!=='prototype') m[k]=o[k]; }); return m; }catch(e){ return Object.create(null); } };
  const ctClean=t=>{ if(!t||!Array.isArray(t.steps)) return null; const st=t.steps.filter(x=>x&&Object.prototype.hasOwnProperty.call(OPS,x.op)).map(x=>{
    const def={}, src=(x.p&&typeof x.p==='object'&&!Array.isArray(x.p))?x.p:{};
    OPS[x.op].f.forEach(f=>{ const v=Object.prototype.hasOwnProperty.call(src,f.k)?src[f.k]:undefined;
      if(f.t==='chk') def[f.k]=typeof v==='boolean'?v:f.d;
      else if(f.t==='num') def[f.k]=(typeof v==='number'&&isFinite(v))?v:f.d;
      else if(f.t==='sel') def[f.k]=f.o.some(o=>o[0]===v)?v:f.d;
      else if(f.t==='col') def[f.k]=/^#[0-9a-f]{6}$/i.test(String(v||''))?v:f.d;
      else def[f.k]=typeof v==='string'?v.slice(0,500):f.d;
    });
    return {op:x.op,p:def};
  }); if(!st.length) return null;
    return {steps:st,out:t.out==='merge'?'merge':'zip',pattern:String(t.pattern||'{name}-batch').slice(0,80)}; };
  function ctInfo(){ const t=ctAll()[$('mt-tools').value], h=$('mt-info'); if(!t){ h.textContent='No custom tools yet. Build a chain in Batch Workflow and press “Save as custom tool”.'; return; }
    h.textContent='Steps: '+t.steps.map(x=>OPS[x.op]?OPS[x.op].label:x.op).join(' → ')+' · Output: '+(t.out==='merge'?'one merged PDF':'separate files'); }
  function ctSync(){ const has=!!ctAll()[$('mt-tools').value]; $('mt-del').disabled=!has; $('mt-exp').disabled=!Object.keys(ctAll()).length; const g=$('mt-go'); if(!g.classList.contains('busy')) g.disabled=!(has&&ctFiles.length); ctInfo(); }
  function ctRefresh(sel){ const all=ctAll(), el=$('mt-tools'); el.textContent=''; const names=Object.keys(all); if(!names.length) el.appendChild(new Option('(no custom tools yet)','')); names.forEach(n=>el.appendChild(new Option(n,n))); if(sel&&all[sel]) el.value=sel; ctSync(); }
  function ctFilesRender(){ renderFileList('mt-files',ctFiles,(a,b)=>{const [x]=ctFiles.splice(a,1);ctFiles.splice(b,0,x);ctFilesRender();},i=>{ctFiles.splice(i,1);ctFilesRender();}); ctSync(); }
  setupDrop('mt-drop','mt-input',f=>{ ctFiles=ctFiles.concat(f); ctFilesRender(); },true,isPdfFile,'mt-status');
  $('mt-tools').onchange=ctSync;
  $('wf-ctsave').onclick=()=>{ const n=$('wf-pname').value.trim();
    if(!n||!steps.length){ setStatus('wf-status','Enter a name in the preset box and add at least one step to save a custom tool.','err'); return; }
    const all=ctAll(); if(all[n]&&!confirm('A custom tool named “'+n+'” already exists. Replace it?')) return;
    all[n]={steps:JSON.parse(JSON.stringify(steps)),out:$('wf-out').value,pattern:$('wf-fname').value};
    store.set(CT_KEY,JSON.stringify(all)); ctRefresh(n); setStatus('wf-status','Saved as custom tool “'+n+'”. Open the My Tools tab to run it.','ok'); };
  $('mt-del').onclick=()=>{ const n=$('mt-tools').value, all=ctAll(); if(!all[n]||!confirm('Delete the custom tool “'+n+'”?')) return; delete all[n]; store.set(CT_KEY,JSON.stringify(all)); ctRefresh(); setStatus('mt-status','Tool deleted.','ok'); };
  $('mt-exp').onclick=()=>{ download(new TextEncoder().encode(JSON.stringify({amiyoCustomTools:1,tools:ctAll()},null,2)),'my-pdf-tools.json','application/json','mt-status'); };
  $('mt-imp').onclick=()=>$('mt-impfile').click();
  $('mt-impfile').onchange=async e=>{ const f=e.target.files[0]; e.target.value=''; if(!f) return;
    try{ const j=JSON.parse(await f.text()), src=j&&j.tools; if(!src||typeof src!=='object') throw new Error('not a tools file'); const all=ctAll(); let n=0;
      Object.keys(src).slice(0,50).forEach(k=>{ const c=ctClean(src[k]); if(c&&k.trim()){ all[k.trim().slice(0,60)]=c; n++; } });
      if(!n) throw new Error('no valid tools inside'); store.set(CT_KEY,JSON.stringify(all)); ctRefresh(); setStatus('mt-status','Imported '+n+' tool(s).','ok');
    }catch(err){ setStatus('mt-status','Could not import: '+err.message,'err'); } };
  withBusy($('mt-go'),'Running…',async ()=>{
    const name=$('mt-tools').value, t=ctClean(ctAll()[name]);
    if(!t||!ctFiles.length){ setStatus('mt-status','Choose a tool and add at least one PDF.','err'); return; }
    const prog=$('mt-progress'); prog.style.display='block'; prog.max=ctFiles.length; prog.value=0;
    const results=[], fails=[], used=new Set();
    const runFiles=ctFiles.slice();
    try{
      for(let fi=0;fi<runFiles.length;fi++){
        checkCompressCancel();
        const f=runFiles[fi], base=f.name.replace(/\.pdf$/i,''); setStatus('mt-status',name+': '+(fi+1)+'/'+runFiles.length+' '+f.name);
        try{ let doc=await loadEditable(await f.arrayBuffer()); const ctx={name:base};
          for(const st of t.steps){ await OPS[st.op].run(doc,st.p,ctx); if(OPS[st.op].reload){ doc=await loadEditable(await doc.save()); ctx.font=null; ctx.imgs=null; } }
          const pat=t.pattern.replace(/\{name\}/g,base).replace(/\{n\}/g,fi+1).replace(/[\\\/:*?"<>|]+/g,'-').replace(/\.pdf$/i,'').trim()||(base+'-batch');
          let nm=pat+'.pdf', k=2; while(used.has(nm)) nm=pat+'-'+(k++)+'.pdf'; used.add(nm); results.push({name:nm,bytes:await doc.save()});
        }catch(err){ fails.push(f.name+': '+friendlyError(err)); }
        prog.value=fi+1;
      }
      if(!results.length){ setStatus('mt-status','Nothing was produced. '+fails.join(' | '),'err'); return; }
      if(t.out==='merge'&&results.length>1){ const out=await PDFDocument.create({updateMetadata:false});
        try{ const f0=await PDFDocument.load(results[0].bytes), T=f0.getTitle(), A=f0.getAuthor(), S=f0.getSubject(); if(T) out.setTitle(T); if(A) out.setAuthor(A); if(S) out.setSubject(S); }catch(e){}
        for(const r of results){ const src=await PDFDocument.load(r.bytes); (await out.copyPages(src,src.getPageIndices())).forEach(pg=>out.addPage(pg)); }
        download(await out.save(),'pdf-controller-tool-merged.pdf','application/pdf','mt-status');
      } else if(results.length===1) download(results[0].bytes,results[0].name,'application/pdf','mt-status');
      else { const z=new JSZip(); results.forEach(r=>z.file(r.name,r.bytes)); download(await z.generateAsync({type:'uint8array'}),'pdf-controller-tool.zip','application/zip','mt-status'); }
      setStatus('mt-status','Done: “'+name+'” ran on '+results.length+' file(s)'+(fails.length?'; '+fails.length+' failed: '+fails.join(' | ').replace(/[.\s]+$/,''):'')+'.',fails.length?'err':'ok');
    }catch(err){ if(err && err.name === 'CancelError') throw err; setStatus('mt-status','Error: '+friendlyError(err),'err'); }
    finally{ prog.style.display='none'; }
  });
  ctRefresh(); ctFilesRender();
})();


})();
