/* Tool: PDF -> PDF/A-2b */
(function(){
if(window.__pdfcMissing) return;
/* ===== Step 3: PDF -> PDF/A-2b (best effort, in the browser) ===== */
(function(){
  const L=()=>PDFLib;
  /* small matrix/gamma sRGB colour profile, built here so no download is needed */
  window.__srgbIcc=srgbIcc;function srgbIcc(){
    const tags=[];const u32=v=>[(v>>>24)&255,(v>>>16)&255,(v>>>8)&255,v&255];
    const s15=v=>u32(Math.round(v*65536)>>>0);const asc=t=>Array.from(t).map(c=>c.charCodeAt(0));
    const xyz=(a,b,c)=>[...asc('XYZ '),0,0,0,0,...s15(a),...s15(b),...s15(c)];
    const curv=[...asc('curv'),0,0,0,0,...u32(1),0x02,0x33,0,0];
    const d='sRGB (approximate)';
    const desc=[...asc('desc'),0,0,0,0,...u32(d.length+1),...asc(d),0,...u32(0),...u32(0),0,0,0,...new Array(67).fill(0)];
    const cp='Public domain';const cprt=[...asc('text'),0,0,0,0,...asc(cp),0];
    const add=(sig,data)=>tags.push([sig,data]);
    add('cprt',cprt);add('desc',desc);add('wtpt',xyz(0.9642,1,0.8249));
    add('rXYZ',xyz(0.4360,0.2225,0.0139));add('gXYZ',xyz(0.3851,0.7169,0.0971));add('bXYZ',xyz(0.1431,0.0606,0.7141));
    add('rTRC',curv);add('gTRC',curv);add('bTRC',curv);
    let off=128+4+tags.length*12;const table=[],body=[];
    tags.forEach(([sig,data])=>{while(data.length%4)data.push(0);table.push(...asc(sig),...u32(off),...u32(data.length));body.push(...data);off+=data.length;});
    const hdr=new Array(128).fill(0);const put=(i,a)=>a.forEach((b,k)=>hdr[i+k]=b);
    put(0,u32(off));put(8,[2,0x10,0,0]);put(12,asc('mntr'));put(16,asc('RGB '));put(20,asc('XYZ '));
    put(24,[0x07,0xE0,0,1,0,1,0,0,0,0,0,0]);put(36,asc('acsp'));put(68,s15(0.9642));put(72,s15(1));put(76,s15(0.8249));
    return new Uint8Array([...hdr,...u32(tags.length),...table,...body]);
  }
  const esc=t=>String(t).replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
  /* Step 7: PDF/A needs every font inside the file. Standard fonts (Helvetica, Arial, Times, Courier...) are replaced by embedded
     Liberation fonts (same letter widths, SIL Open Font License), so the page looks the same. */
  const LF = window.__LF_DATA || {};
  const b64u8=t=>{const b=atob(t),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;};
  function embedFonts(doc){
    const {PDFName,PDFDict}=L(),ctx=doc.context,N=PDFName.of,cache={};let n=0;
    const ff=k=>{if(!cache[k]){const u=b64u8(LF[k].b);cache[k]=ctx.register(ctx.stream(u,{Length1:u.length}));}return cache[k];};
    for(const [,o] of ctx.enumerateIndirectObjects()){
      if(!(o instanceof PDFDict)||String(o.get(N('Type')))!=='/Font')continue;
      if(!/^\/(Type1|TrueType|MMType1)$/.test(String(o.get(N('Subtype')))))continue;
      const fd=ctx.lookupMaybe(o.get(N('FontDescriptor')),PDFDict);
      if(fd&&(fd.has(N('FontFile'))||fd.has(N('FontFile2'))||fd.has(N('FontFile3'))))continue;
      const bo=o.get(N('BaseFont')),bf=bo?String(bo).replace(/^\//,'').replace(/^[A-Z]{6}\+/,''):'';
      if(/symbol|zapf|dingbat|wingding|webding/i.test(bf))continue;
      const fo=fd&&fd.get(N('Flags')),fl=fo&&fo.asNumber?fo.asNumber():0;
      if((fl&4)&&!(fl&32))continue;
      const eo=o.get(N('Encoding')),en=eo?ctx.lookup(eo):null;
      if(en instanceof PDFDict){const be=String(en.get(N('BaseEncoding'))||'');if(/Mac/.test(be))continue;if(!be||be==='/StandardEncoding')en.set(N('BaseEncoding'),N('WinAnsiEncoding'));}
      else if(en){if(/Mac/.test(String(en)))continue;if(String(en)!=='/WinAnsiEncoding')o.set(N('Encoding'),N('WinAnsiEncoding'));}
      else o.set(N('Encoding'),N('WinAnsiEncoding'));
      const low=bf.toLowerCase();
      const fam=/courier|mono|consolas|lucida console/.test(low)?'mono':(/times|serif|georgia|garamond|palatino|bookman|cambria|minion/.test(low)&&!/sans/.test(low))?'serif':'sans';
      const bold=/bold|black|heavy|demi/.test(low)||(fl&262144)>0,ital=/italic|oblique|-it$|,it$/.test(low)||(fl&64)>0;
      const k=fam+(bold&&ital?'bi':bold?'b':ital?'i':'r'),f=LF[k];
      if(!f) continue;
      o.set(N('Subtype'),N('TrueType'));o.set(N('BaseFont'),N(f.n));
      if(!o.has(N('Widths'))||!o.has(N('FirstChar'))){o.set(N('FirstChar'),ctx.obj(32));o.set(N('LastChar'),ctx.obj(255));o.set(N('Widths'),ctx.obj(f.w));}
      o.set(N('FontDescriptor'),ctx.register(ctx.obj({Type:'FontDescriptor',FontName:f.n,Flags:32|(fam==='mono'?1:0)|(fam==='serif'?2:0)|(ital?64:0)|(bold?262144:0),FontBBox:f.bb,ItalicAngle:f.ia,Ascent:f.a,Descent:f.d,CapHeight:f.c,StemV:bold?140:80,FontFile2:ff(k)})));
      n++;
    }
    return n;
  }
  function notEmbedded(doc){
    const {PDFName,PDFDict,PDFArray}=L(),names=new Set(),ctx=doc.context;
    const emb=fd=>fd instanceof PDFDict&&(fd.has(PDFName.of('FontFile'))||fd.has(PDFName.of('FontFile2'))||fd.has(PDFName.of('FontFile3')));
    for(const [,o] of ctx.enumerateIndirectObjects()){
      if(!(o instanceof PDFDict)||!o.has(PDFName.of('Subtype'))||String(o.get(PDFName.of('Type')))!=='/Font')continue;
      const st=String(o.get(PDFName.of('Subtype')));if(st==='/Type3')continue;
      let fd;
      if(st==='/Type0'){const da=o.lookupMaybe(PDFName.of('DescendantFonts'),PDFArray),d0=da&&da.size()?da.lookupMaybe(0,PDFDict):null;fd=d0&&d0.lookupMaybe(PDFName.of('FontDescriptor'),PDFDict);}
      else fd=o.lookupMaybe(PDFName.of('FontDescriptor'),PDFDict);
      if(!emb(fd)){const bf=o.get(PDFName.of('BaseFont'));names.add(bf?String(bf).replace(/^\/([A-Z]{6}\+)?/,''):'unnamed');}
    }
    return [...names];
  }
  async function makePdfA(doc,title){
    const {PDFName,PDFDict,PDFArray,PDFHexString,PDFString}=L(),ctx=doc.context,cat=doc.catalog;
    let removed=0;
    ['OpenAction','AA','Names/JavaScript','Names/EmbeddedFiles','Perms','Requirements'].forEach(k=>{
      if(k.includes('/')){const [a,b]=k.split('/');const d=cat.lookupMaybe(PDFName.of(a),PDFDict);if(d&&d.has(PDFName.of(b))){d.delete(PDFName.of(b));removed++;}}
      else if(cat.has(PDFName.of(k))){cat.delete(PDFName.of(k));removed++;}
    });
    for(const [,o] of ctx.enumerateIndirectObjects()){
      if(!(o instanceof PDFDict))continue;
      if(o.has(PDFName.of('AA'))){o.delete(PDFName.of('AA'));removed++;}
      const a=o.lookupMaybe(PDFName.of('A'),PDFDict);
      if(a){const sv=String(a.get(PDFName.of('S')));if(/JavaScript|Launch|Movie|Sound|ImportData|ResetForm|SubmitForm/.test(sv)){o.delete(PDFName.of('A'));removed++;}}
    }
    /* the document's own details win over the file name; PDF/A wants the same values in both places */
    const own=f=>{try{return (doc[f]()||'').trim();}catch(e){return '';}},author=own('getAuthor'),subject=own('getSubject');title=own('getTitle')||title;
    const now=new Date(),iso=now.toISOString().replace(/\.\d+Z$/,'Z');
    doc.setTitle(title);doc.setProducer('PDF Toolkit (PDF/A-2b)');doc.setCreator('PDF Toolkit');doc.setCreationDate(now);doc.setModificationDate(now);
    const xmp='<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'+
      '<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/" xmlns:xmp="http://ns.adobe.com/xap/1.0/">'+
      '<pdfaid:part>2</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance><dc:title><rdf:Alt><rdf:li xml:lang="x-default">'+esc(title)+'</rdf:li></rdf:Alt></dc:title>'+
      (author?'<dc:creator><rdf:Seq><rdf:li>'+esc(author)+'</rdf:li></rdf:Seq></dc:creator>':'')+(subject?'<dc:description><rdf:Alt><rdf:li xml:lang="x-default">'+esc(subject)+'</rdf:li></rdf:Alt></dc:description>':'')+
      '<pdf:Producer>PDF Toolkit (PDF/A-2b)</pdf:Producer><xmp:CreatorTool>PDF Toolkit</xmp:CreatorTool><xmp:CreateDate>'+iso+'</xmp:CreateDate><xmp:ModifyDate>'+iso+'</xmp:ModifyDate><xmp:MetadataDate>'+iso+'</xmp:MetadataDate>'+
      '</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
    const mdRef=ctx.register(ctx.stream(new TextEncoder().encode(xmp),{Type:PDFName.of('Metadata'),Subtype:PDFName.of('XML')}));
    cat.set(PDFName.of('Metadata'),mdRef);
    const icc=ctx.register(ctx.stream(srgbIcc(),{N:3}));
    const oi=ctx.register(ctx.obj({Type:'OutputIntent',S:'GTS_PDFA1',OutputConditionIdentifier:PDFString.of('sRGB'),Info:PDFString.of('sRGB'),DestOutputProfile:icc}));
    cat.set(PDFName.of('OutputIntents'),ctx.obj([oi]));
    const id=Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b=>b.toString(16).padStart(2,'0')).join('');
    ctx.trailerInfo.ID=ctx.obj([PDFHexString.of(id),PDFHexString.of(id)]);
    return removed;
  }
  /* Step 8: built-in PDF/A-2b self-check, shown after every conversion and on demand */
  function validatePdfA(doc){
    const {PDFName,PDFDict,PDFArray}=L(),ctx=doc.context,N=PDFName.of,cat=doc.catalog,R=[];
    const add=(st,t,d)=>R.push({st,t,d:d||''});
    const dOf=o=>!o?null:(o instanceof PDFDict?o:(o.dict instanceof PDFDict?o.dict:null));
    const objs=[];for(const [,o] of ctx.enumerateIndirectObjects())objs.push(o);
    add(ctx.trailerInfo.Encrypt?'fail':'ok','No password / encryption',ctx.trailerInfo.Encrypt?'PDF/A files must not be encrypted. Unlock the PDF first.':'');
    let x='',mo=null;try{mo=cat.lookup(N('Metadata'));if(mo&&mo.getContents)x=new TextDecoder().decode(mo.getContents());}catch(e){}
    const md=dOf(mo),pm=/pdfaid:part\s*[>=]\s*"?(\d)/.exec(x),cm=/pdfaid:conformance\s*[>=]\s*"?([A-Za-z])/.exec(x);
    add(pm&&cm?'ok':'fail','PDF/A identification in the XMP metadata',pm&&cm?'Declares PDF/A-'+pm[1]+cm[1].toLowerCase()+'.':'The file does not say that it is PDF/A.');
    add(md&&!md.has(N('Filter'))&&x?'ok':'fail','Metadata stream is readable (not compressed)',md&&x?'':'No XMP metadata stream was found.');
    add(x&&/dc:title/.test(x)&&doc.getTitle()?'ok':'warn','Title is in both the document info and the XMP metadata','');
    const oi=cat.lookupMaybe(N('OutputIntents'),PDFArray),o0=oi&&oi.size()?oi.lookupMaybe(0,PDFDict):null;
    add(o0&&o0.has(N('DestOutputProfile'))?'ok':'fail','Output intent with an embedded colour profile',o0?'':'No output intent: device colours are not defined.');
    let fonts=0;const noEmb=new Set();
    for(const o of objs){
      if(!(o instanceof PDFDict)||String(o.get(N('Type')))!=='/Font')continue;
      const st=String(o.get(N('Subtype')));if(st==='/Type3')continue;
      let fd;if(st==='/Type0'){const da=o.lookupMaybe(N('DescendantFonts'),PDFArray),d0=da&&da.size()?da.lookupMaybe(0,PDFDict):null;fd=d0&&d0.lookupMaybe(N('FontDescriptor'),PDFDict);}
      else fd=o.lookupMaybe(N('FontDescriptor'),PDFDict);
      fonts++;
      if(!(fd&&(fd.has(N('FontFile'))||fd.has(N('FontFile2'))||fd.has(N('FontFile3'))))){const b=o.get(N('BaseFont'));noEmb.add(b?String(b).replace(/^\/([A-Z]{6}\+)?/,''):'unnamed');}
    }
    add(noEmb.size?'fail':'ok','All fonts are embedded',noEmb.size?noEmb.size+' not embedded: '+[...noEmb].slice(0,5).join(', ')+(noEmb.size>5?'…':''):(fonts?fonts+' font(s) checked.':'No fonts used.'));
    let act=0,lzw=0;
    const bad=/JavaScript|Launch|Movie|Sound|ImportData|ResetForm|SubmitForm/;
    for(const o of objs){const d=dOf(o);if(!d)continue;
      const f=d.get(N('Filter'));if(f&&/LZWDecode|Crypt/.test(String(f)))lzw++;
      const a=d.lookupMaybe(N('A'),PDFDict);if(a&&bad.test(String(a.get(N('S')))))act++;
      if(d.has(N('AA')))act++;}
    const nm=cat.lookupMaybe(N('Names'),PDFDict);
    if(nm&&nm.has(N('JavaScript')))act++;if(cat.has(N('OpenAction'))||cat.has(N('AA')))act++;
    add(act?'fail':'ok','No scripts or launch actions',act?act+' found.':'');
    add(nm&&nm.has(N('EmbeddedFiles'))?'fail':'ok','No embedded file attachments','');
    add(lzw?'fail':'ok','No LZW or Crypt stream filters',lzw?lzw+' stream(s) use them.':'');
    add(ctx.trailerInfo.ID?'ok':'fail','Document ID is present','');
    let np=0,nh=0;
    doc.getPages().forEach(p=>{const an=p.node.Annots();if(!an)return;for(let i=0;i<an.size();i++){const a=an.lookupMaybe(i,PDFDict);if(!a||String(a.get(N('Subtype')))==='/Popup')continue;const fo=a.get(N('F')),f=fo&&fo.asNumber?fo.asNumber():0;if(!(f&4))np++;if(f&(1|2|32))nh++;}});
    add(np||nh?'fail':'ok','Annotations are printable and visible',np||nh?(np+' without the print flag, '+nh+' hidden.'):'');
    const af=cat.lookupMaybe(N('AcroForm'),PDFDict);
    add(af&&String(af.get(N('NeedAppearances')))==='true'?'fail':'ok','Form fields have fixed appearances','');
    return R;
  }
  function showPdfAReport(R){
    const box=document.getElementById('pdfa-report');box.textContent='';box.style.display='block';
    const nf=R.filter(r=>r.st==='fail').length,nw=R.filter(r=>r.st==='warn').length,ok=R.filter(r=>r.st==='ok').length;
    const h=document.createElement('div');h.style.cssText='font-weight:700;margin-bottom:8px';
    h.textContent=nf?'PDF/A check: '+nf+' problem'+(nf>1?'s':'')+' found, '+ok+' of '+R.length+' checks passed':'PDF/A check: '+ok+' of '+R.length+' checks passed'+(nw?' ('+nw+' note)':'');
    box.appendChild(h);
    R.forEach(r=>{const d=document.createElement('div');d.style.cssText='padding:6px 0;border-top:1px solid rgba(128,128,128,.25)';
      const t=document.createElement('div');t.textContent=(r.st==='ok'?'✓ ':r.st==='fail'?'✕ ':'! ')+r.t;box.appendChild(d);d.appendChild(t);
      if(r.d){const q=document.createElement('div');q.style.cssText='font-size:.88em;opacity:.75;margin-left:1.7em';q.textContent=r.d;d.appendChild(q);}});
    const n=document.createElement('div');n.style.cssText='font-size:.85em;opacity:.75;margin-top:8px';
    n.textContent='This is the app\'s own check of the main PDF/A rules. It is not the official veraPDF validator, so for legal archiving also run veraPDF.';box.appendChild(n);
  }
  async function runPdfAReport(bytes){
    try{const d=await L().PDFDocument.load(bytes,{updateMetadata:false});showPdfAReport(validatePdfA(d));return true;}
    catch(e){const box=document.getElementById('pdfa-report');box.style.display='block';box.textContent=/encrypt/i.test(String(e&&(e.name||e.message)))?'This PDF is password protected, so it cannot be PDF/A. Unlock it first.':'Could not check this PDF: '+(e&&e.message||e);return false;}
  }
  let file=null;const $=x=>document.getElementById('pdfa-'+x);
  setupDrop('pdfa-drop','pdfa-input',fs=>{if(!fs.length)return;file=fs[0];$('filename').textContent=file.name+' - '+formatBytes(file.size);$('go').disabled=false;document.getElementById('pdfa-report').style.display='none';setStatus('pdfa-status','');},false,isPdfFile,'pdfa-status');
  $('check').addEventListener('click',async()=>{
    if(!file){setStatus('pdfa-status','Please choose a PDF first.','err');return;}
    const btn=$('check');btn.disabled=true;
    setStatus('pdfa-status','Checking…');document.getElementById('pdfa-report').style.display='none';
    try{
      const ok=await runPdfAReport(new Uint8Array(await file.arrayBuffer()));
      setStatus('pdfa-status',ok?'Report ready below.':'Could not check this PDF — see details below.',ok?'ok':'err');
    }catch(e){setStatus('pdfa-status','Could not check this PDF: '+friendlyError(e),'err');}
    finally{btn.disabled=false;}
  });
  withBusy($('go'),'Converting…',async()=>{
    if(!file){setStatus('pdfa-status','Please choose a PDF first.','err');return;}
    const curFile=file;
    const mode=document.querySelector('input[name="pdfa-mode"]:checked').value,prog=$('progress');
    prog.style.display='block';setStatus('pdfa-status','Converting…');
    try{
      const base=curFile.name.replace(/\.pdf$/i,'');let doc,note='';
      if(mode==='strict'){
        const pdf=await pdfjsLib.getDocument({data:await curFile.arrayBuffer()}).promise;
        try{
          doc=await L().PDFDocument.create();prog.max=pdf.numPages;prog.value=0;
          await buildPdfFromIndices({mode:'raster',pdf,pageCount:pdf.numPages},Array.from({length:pdf.numPages},(_,i)=>i),()=>prog.value++,doc);
        } finally { try{ pdf.destroy(); }catch(_){} }
        note='Every page is now an image, so no fonts are used.';
      }else{
        try{doc=await L().PDFDocument.load(await curFile.arrayBuffer(),{updateMetadata:false});}
        catch(e){if(/encrypt/i.test(String(e&&(e.name||e.message)))){setStatus('pdfa-status','This PDF is password protected. Unlock it first, or choose Strict mode.','err');return;}throw e;}
        const nEmb=embedFonts(doc),bad=notEmbedded(doc);
        note=(nEmb?nEmb+' standard font(s) were embedded (Liberation fonts, free licence). ':'')+(bad.length?bad.length+' font(s) are not embedded ('+bad.slice(0,4).join(', ')+(bad.length>4?'…':'')+'), so strict PDF/A checkers will reject this copy. Use Strict mode if that matters.':'All fonts are embedded.');
      }
      const removed=await makePdfA(doc,base);
      const out=await doc.save({useObjectStreams:false});
      await runPdfAReport(out);
      setStatus('pdfa-status','Done. '+note+(removed?' Removed '+removed+' script/attachment item(s).':''),(mode==='keep'&&/not embedded/.test(note))?'':'ok');
      download(out,base+'-pdfa.pdf','application/pdf','pdfa-status');
    }catch(err){if(err&&err.name==='CancelError')throw err;setStatus('pdfa-status','Could not convert this PDF: '+friendlyError(err),'err');}
    finally{prog.style.display='none';}
  });
})();

})();
