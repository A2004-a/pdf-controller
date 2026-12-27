/* Tool: PDF/X-4 & PDF/UA */
(function(){
if(window.__pdfcMissing) return;
/* ===== PDF/X-4 and PDF/UA tool ===== */
(function(root){
  var N=function(L,s){return L.PDFName.of(s);};
  function dOf(L,doc,v){try{return v&&doc.context.lookup(v,L.PDFDict);}catch(e){return null;}}
  function fontsNotEmbedded(L,doc){
    var set={},ctx=doc.context,n=function(s){return N(L,s);};
    ctx.enumerateIndirectObjects().forEach(function(p){var o=p[1];
      if(!(o instanceof L.PDFDict)||String(o.get(n('Type')))!=='/Font')return;
      var st=String(o.get(n('Subtype')));if(st==='/Type3')return;var fd;
      if(st==='/Type0'){var da=o.lookupMaybe(n('DescendantFonts'),L.PDFArray);var d0=da&&da.size()?da.lookupMaybe(0,L.PDFDict):null;fd=d0&&d0.lookupMaybe(n('FontDescriptor'),L.PDFDict);}
      else fd=o.lookupMaybe(n('FontDescriptor'),L.PDFDict);
      if(!(fd&&(fd.has(n('FontFile'))||fd.has(n('FontFile2'))||fd.has(n('FontFile3'))))){var b=o.get(n('BaseFont'));set[b?String(b).replace(/^\/([A-Z]{6}\+)?/,''):'unnamed']=1;}
    });return Object.keys(set);
  }
  function xmpText(L,doc){try{var m=doc.catalog.lookup(N(L,'Metadata'));if(!m)return '';var b=m instanceof L.PDFRawStream?L.decodePDFRawStream(m).decode():(m.getContents?m.getContents():null);return b?new TextDecoder().decode(b):'';}catch(e){return '';}}
  function figuresNoAlt(L,doc){
    var n=function(s){return N(L,s);},root=doc.catalog.lookupMaybe(n('StructTreeRoot'),L.PDFDict),res={figs:0,bad:0};if(!root)return res;
    var seen=new Set(),stack=[root.get(n('K'))],steps=0;
    while(stack.length&&steps++<20000){var v=stack.pop(),o;try{o=doc.context.lookup(v);}catch(e){continue;}
      if(!o||seen.has(o))continue;seen.add(o);
      if(o instanceof L.PDFArray){for(var i=0;i<o.size();i++)stack.push(o.get(i));}
      else if(o instanceof L.PDFDict){if(String(o.get(n('S')))==='/Figure'){res.figs++;var a=o.get(n('Alt'));if(!a||!String(a.decodeText?a.decodeText():'').trim())res.bad++;}
        if(o.has(n('K')))stack.push(o.get(n('K')));}}
    return res;
  }
  function check(L,doc,mode){
    var n=function(s){return N(L,s);},cat=doc.catalog,R=[],ctx=doc.context;
    var add=function(id,st,t,d,fix){R.push({id:id,st:st,t:t,d:d||'',fix:!!fix});};
    var x=xmpText(L,doc);
    add('enc',ctx.trailerInfo.Encrypt?'fail':'ok','Not password protected');
    if(mode==='x'){
      var ne=fontsNotEmbedded(L,doc);
      add('fonts',ne.length?'fail':'ok','All fonts are embedded',ne.length?ne.slice(0,5).join(', ')+' not embedded. Use PDF → PDF/A (Strict) or re-export with fonts embedded; this tool cannot embed them.':'');
      var noTrim=doc.getPages().filter(function(p){return !p.node.has(n('TrimBox'))&&!p.node.has(n('ArtBox'));}).length;
      add('trim',noTrim?'fail':'ok','TrimBox or ArtBox on every page',noTrim?noTrim+' page(s) have none. The fix sets TrimBox to the visible page area.':'',noTrim>0);
      var oi=cat.lookupMaybe(n('OutputIntents'),L.PDFArray),o0=oi&&oi.size()?oi.lookupMaybe(0,L.PDFDict):null,okOi=o0&&String(o0.get(n('S')))==='/GTS_PDFX';
      add('oi',okOi?'ok':'fail','Output intent for PDF/X',okOi?'':'Missing. The fix adds one with an embedded sRGB profile. For offset printing ask your printer for their CMYK profile.',!okOi);
      var inf=ctx.lookupMaybe(ctx.trailerInfo.Info,L.PDFDict),gv=inf&&inf.get(n('GTS_PDFXVersion')),ok=gv&&/PDF\/X-4/.test(String(gv))&&/GTS_PDFXVersion/.test(x)&&String(inf.get(n('Trapped')))==='/False';
      add('id',ok?'ok':'fail','Declares PDF/X-4 (Info, XMP and Trapped)',ok?'':'Not declared yet.',!ok);
      var act=0;ctx.enumerateIndirectObjects().forEach(function(p){var o=p[1];if(!(o instanceof L.PDFDict))return;var a=o.lookupMaybe(n('A'),L.PDFDict);if(a&&/JavaScript|Launch|Movie|Sound/.test(String(a.get(n('S')))))act++;});
      var nm=cat.lookupMaybe(n('Names'),L.PDFDict);if(nm&&nm.has(n('JavaScript')))act++;
      add('act',act?'warn':'ok','No scripts or launch actions',act?act+' found. PDF/X forbids them; clean them first with Clean & Flatten.':'');
      add('note','warn','Colour and overprint','This tool does not convert colours. Check CMYK/spot colours and bleed with your printer or a full preflight tool.');
    }else{
      var t=(doc.getTitle()||'').trim();add('title',t?'ok':'fail','Document title',t?'':'No title is set.',!t);
      var lg=cat.lookup(n('Lang')),lang='';try{lang=lg&&lg.decodeText?lg.decodeText():'';}catch(e){}
      add('lang',lang.trim()?'ok':'fail','Document language',lang.trim()?lang:'Not set.',!lang.trim());
      var vp=dOf(L,doc,cat.get(n('ViewerPreferences'))),dd=vp&&vp.get(n('DisplayDocTitle'));
      add('disp',dd&&dd.asBoolean&&dd.asBoolean()?'ok':'fail','Title shown in title bar','',!(dd&&dd.asBoolean&&dd.asBoolean()));
      var mi=dOf(L,doc,cat.get(n('MarkInfo'))),mk=mi&&mi.get(n('Marked')),tagged=!!(mk&&mk.asBoolean&&mk.asBoolean()&&cat.has(n('StructTreeRoot')));
      add('tags',tagged?'ok':'fail','Tagged PDF structure',tagged?'':'Not tagged. This is the core PDF/UA rule and cannot be added honestly here (fake tags mislead screen readers). Re-export from the source app with "Tagged PDF" on.');
      if(tagged){var f=figuresNoAlt(L,doc);add('alt',f.bad?'fail':'ok','Figures have alternate text',f.figs?(f.bad+' of '+f.figs+' figure(s) lack it. Add it in a tagging editor.'):'No figures found.');}
      var tabs=doc.getPages().every(function(p){var v=p.node.get(n('Tabs'));return v&&String(v)==='/S';});add('tabs',tabs?'ok':'fail','Tab order follows structure','',!tabs);
      var bad=0,tot=0;try{var af=cat.lookupMaybe(n('AcroForm'),L.PDFDict),fl=af&&af.lookupMaybe(n('Fields'),L.PDFArray);
        var walkF=function(arr,d){if(!arr||d>12)return;for(var i=0;i<arr.size();i++){var fd=arr.lookupMaybe(i,L.PDFDict);if(!fd)continue;var kids=fd.lookupMaybe(n('Kids'),L.PDFArray);if(fd.has(n('FT'))){tot++;if(!fd.has(n('TU')))bad++;}else if(kids)walkF(kids,d+1);}};
        walkF(fl,0);}catch(e){}
      if(tot)add('forms',bad?'fail':'ok','Form fields have descriptions',bad?bad+' of '+tot+' lack one.':'',bad>0);
      add('id',/pdfuaid:part/.test(x)?'ok':(tagged?'fail':'warn'),'Declares PDF/UA-1 in XMP',/pdfuaid:part/.test(x)?'':(tagged?'Not declared yet.':'Only added when the file is really tagged.'),tagged&&!/pdfuaid:part/.test(x));
    }
    return R;
  }
  function addXmp(L,doc,title,props,ns){
    var x=xmpText(L,doc),esc=function(t){return String(t).replace(/[<>&"]/g,function(c){return{'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c];});};
    var desc='<rdf:Description rdf:about="" '+ns+'>'+props+'</rdf:Description>';
    var out;
    if(x&&/<\/rdf:RDF>/.test(x)){x=x.replace(/<pdfuaid:part>.*?<\/pdfuaid:part>/g,'').replace(/<pdfxid:GTS_PDFXVersion>.*?<\/pdfxid:GTS_PDFXVersion>/g,'');out=x.replace('</rdf:RDF>',desc+'</rdf:RDF>');}
    else out='<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title><rdf:Alt><rdf:li xml:lang="x-default">'+esc(title)+'</rdf:li></rdf:Alt></dc:title></rdf:Description>'+desc+'</rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
    var ctx=doc.context;
    doc.catalog.set(N(L,'Metadata'),ctx.register(ctx.stream(new TextEncoder().encode(out),{Type:N(L,'Metadata'),Subtype:N(L,'XML')})));
  }
  function fix(L,doc,mode,opt){
    var n=function(s){return N(L,s);},cat=doc.catalog,ctx=doc.context,done=[];opt=opt||{};
    var title=(doc.getTitle()||'').trim()||opt.title||'Document';
    if(mode==='x'){
      doc.getPages().forEach(function(p){if(!p.node.has(n('TrimBox'))&&!p.node.has(n('ArtBox'))){var c=p.getCropBox();p.node.set(n('TrimBox'),ctx.obj([c.x,c.y,c.x+c.width,c.y+c.height]));}});done.push('TrimBox');
      var existingOi=cat.lookupMaybe(n('OutputIntents'),L.PDFArray),hasPdfxOi=false;
      if(existingOi) for(var oii=0;oii<existingOi.size();oii++){var oed=existingOi.lookupMaybe(oii,L.PDFDict);if(oed&&String(oed.get(n('S')))==='/GTS_PDFX'&&oed.has(n('DestOutputProfile'))){hasPdfxOi=true;break;}}
      if(!hasPdfxOi){
        var iccFn=opt.icc||root.__srgbIcc;
        if(typeof iccFn!=='function') throw new Error('sRGB ICC profile generator is unavailable.');
        var icc=ctx.register(ctx.stream(iccFn(),{N:3}));
        var oi=ctx.register(ctx.obj({Type:'OutputIntent',S:'GTS_PDFX',OutputConditionIdentifier:L.PDFString.of('sRGB'),RegistryName:L.PDFString.of('http://www.color.org'),Info:L.PDFString.of('sRGB IEC61966-2.1 (approximate)'),DestOutputProfile:icc}));
        cat.set(n('OutputIntents'),ctx.obj([oi]));done.push('output intent');
      }
      var inf=ctx.lookupMaybe(ctx.trailerInfo.Info,L.PDFDict);if(!inf){var r=ctx.register(ctx.obj({}));ctx.trailerInfo.Info=r;inf=ctx.lookup(r,L.PDFDict);}
      inf.set(n('GTS_PDFXVersion'),L.PDFString.of('PDF/X-4'));inf.set(n('Trapped'),n('False'));
      if(!doc.getTitle())doc.setTitle(title);
      addXmp(L,doc,title,'<pdfxid:GTS_PDFXVersion>PDF/X-4</pdfxid:GTS_PDFXVersion>','xmlns:pdfxid="http://www.npes.org/pdfx/ns/id/"');done.push('PDF/X-4 identification');
    }else{
      if(!(doc.getTitle()||'').trim()){doc.setTitle(title);done.push('title');}
      if(!cat.has(n('Lang'))||!String(cat.get(n('Lang')).decodeText?cat.get(n('Lang')).decodeText():'').trim()){cat.set(n('Lang'),L.PDFString.of(opt.lang||'en-US'));done.push('language');}
      var vp=dOf(L,doc,cat.get(n('ViewerPreferences')));if(!vp){vp=ctx.obj({});cat.set(n('ViewerPreferences'),vp);}vp.set(n('DisplayDocTitle'),L.PDFBool.True);done.push('title bar');
      doc.getPages().forEach(function(p){p.node.set(n('Tabs'),n('S'));});done.push('tab order');
      try{var af=cat.lookupMaybe(n('AcroForm'),L.PDFDict),fl=af&&af.lookupMaybe(n('Fields'),L.PDFArray);
        var fixF=function(arr,d){if(!arr||d>12)return;for(var i=0;i<arr.size();i++){var fd=arr.lookupMaybe(i,L.PDFDict);if(!fd)continue;if(fd.has(n('FT'))&&!fd.has(n('TU'))){var nm=fd.lookup(n('T'));fd.set(n('TU'),L.PDFString.of(nm&&nm.decodeText?nm.decodeText():'Field'));}else{var kids=fd.lookupMaybe(n('Kids'),L.PDFArray);if(kids)fixF(kids,d+1);}}};
        fixF(fl,0);}catch(e){}
      var mi=dOf(L,doc,cat.get(n('MarkInfo'))),mk=mi&&mi.get(n('Marked')),tagged=!!(mk&&mk.asBoolean&&mk.asBoolean()&&cat.has(n('StructTreeRoot')));
      if(tagged){addXmp(L,doc,title,'<pdfuaid:part>1</pdfuaid:part>','xmlns:pdfuaid="http://www.aiim.org/pdfua/ns/id/"');done.push('PDF/UA-1 identification');}
    }
    return done;
  }
  root.PDFStd={check:check,fix:fix};if(typeof module!=='undefined')module.exports=root.PDFStd;
})(typeof window!=='undefined'?window:globalThis);

(function(){
  const $=id=>document.getElementById(id);let file=null;
  const mode=()=>document.querySelector('input[name="std-mode"]:checked').value;
  function show(R,m){const box=$('std-report');box.style.display='block';box.textContent='';
    const nf=R.filter(r=>r.st==='fail').length,ok=R.filter(r=>r.st==='ok').length;
    const h=document.createElement('div');h.style.cssText='font-weight:700;margin-bottom:8px';
    h.textContent=(m==='x'?'PDF/X-4':'PDF/UA-1')+' check: '+ok+' of '+R.length+' checks passed'+(nf?', '+nf+' problem'+(nf>1?'s':''):'');box.appendChild(h);
    R.forEach(r=>{const d=document.createElement('div');d.style.cssText='padding:6px 0;border-top:1px solid rgba(128,128,128,.25)';
      const t=document.createElement('div');t.textContent=(r.st==='ok'?'✅ ':r.st==='fail'?'❌ ':'⚠️ ')+r.t+(r.fix?' (fixable here)':'');d.appendChild(t);
      if(r.d){const q=document.createElement('div');q.style.cssText='font-size:.88em;opacity:.75;margin-left:1.7em';q.textContent=r.d;d.appendChild(q);}box.appendChild(d);});
    const n=document.createElement('div');n.style.cssText='font-size:.85em;opacity:.75;margin-top:8px';
    n.textContent='This is the app\'s own check of the main rules, not an official validator (use veraPDF for PDF/UA or a preflight tool for PDF/X).';box.appendChild(n);}
  async function open(bytes){return PDFLib.PDFDocument.load(bytes,{updateMetadata:false});}
  function enc(e){return /encrypt/i.test(String(e&&(e.name||e.message)));}
  document.querySelectorAll('input[name="std-mode"]').forEach(r=>r.addEventListener('change',()=>{$('std-report').style.display='none';setStatus('std-status','');}));
  setupDrop('std-drop','std-input',fs=>{if(!fs.length)return;file=fs[0];$('std-filename').textContent=file.name+' - '+formatBytes(file.size);$('std-go').disabled=false;$('std-report').style.display='none';setStatus('std-status','');},false,isPdfFile,'std-status');
  $('std-check').addEventListener('click',async()=>{
    if(!file){setStatus('std-status','Please choose a PDF first.','err');return;}
    try{const d=await open(await file.arrayBuffer());show(PDFStd.check(PDFLib,d,mode()),mode());setStatus('std-status','Report ready below.','ok');}
    catch(e){setStatus('std-status',enc(e)?'This PDF is password protected. Unlock it first.':'Could not check this PDF: '+friendlyError(e),'err');}
  });
  withBusy($('std-go'),'Fixing…',async()=>{
    if(!file){setStatus('std-status','Please choose a PDF first.','err');return;}
    const m=mode();
    try{const base=file.name.replace(/\.pdf$/i,''),d=await open(await file.arrayBuffer());
      const done=PDFStd.fix(PDFLib,d,m,{title:base,lang:$('std-lang').value});
      const out=await d.save({useObjectStreams:false});show(PDFStd.check(PDFLib,await open(out),m),m);
      setStatus('std-status','Done. Changed: '+done.join(', ')+'. Remaining problems are listed below.','ok');
      download(out,base+(m==='x'?'-pdfx4.pdf':'-ua.pdf'),'application/pdf','std-status');
    }catch(e){setStatus('std-status',enc(e)?'This PDF is password protected. Unlock it first.':'Could not process this PDF: '+friendlyError(e),'err');}
  });
})();


})();
