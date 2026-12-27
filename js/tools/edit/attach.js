/* Tool: Attachments & Media */
(function(){
if(window.__pdfcMissing) return;
/* ===== Attachments and media ===== */
(function(root){
  var N=function(L,s){return L.PDFName.of(s);};
  var MIME={mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4',ogg:'audio/ogg',aac:'audio/aac',flac:'audio/flac',mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',webm:'video/webm',mkv:'video/x-matroska',avi:'video/x-msvideo',pdf:'application/pdf',txt:'text/plain',csv:'text/csv',json:'application/json',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',zip:'application/zip',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
  function mimeOf(name,given){if(given)return given;var m=/\.([a-z0-9]+)$/i.exec(name);return m&&MIME[m[1].toLowerCase()]||'application/octet-stream';}
  function txt(o){try{return o&&o.decodeText?o.decodeText():'';}catch(e){return '';}}
  function pdfLit(s){return String(s||'').replace(/[^\x20-\x7E]/g,'_').replace(/[\\()]/g,'\\$&');}
  function createFileSpec(L,doc,o){var ctx=doc.context,mime=mimeOf(o.name,o.mime),ascii=pdfLit(o.name.replace(/[\\\/]/g,'_'));
    var ef=ctx.register(ctx.flateStream(o.bytes,{Type:'EmbeddedFile',Subtype:mime,Params:{Size:o.bytes.length,ModDate:L.PDFString.fromDate(new Date())}}));
    var d={Type:'Filespec',F:L.PDFString.of(ascii),UF:L.PDFHexString.fromText(o.name),EF:{F:ef},AFRelationship:'Unspecified'};if(o.desc)d.Desc=L.PDFHexString.fromText(o.desc);
    return ctx.register(ctx.obj(d));}
  function treeEntries(L,doc,node,out,depth){var n=function(s){return N(L,s);};if(!node||depth>20)return out;
    var nm=node.lookupMaybe(n('Names'),L.PDFArray);if(nm)for(var i=0;i+1<nm.size();i+=2)out.push({key:nm.get(i),ref:nm.get(i+1)});
    var kids=node.lookupMaybe(n('Kids'),L.PDFArray);if(kids)for(var j=0;j<kids.size();j++)treeEntries(L,doc,kids.lookupMaybe(j,L.PDFDict),out,depth+1);return out;}
  function docEntries(L,doc){var n=function(s){return N(L,s);},nm=doc.catalog.lookupMaybe(n('Names'),L.PDFDict),ef=nm&&nm.lookupMaybe(n('EmbeddedFiles'),L.PDFDict);return treeEntries(L,doc,ef,[],0);}
  function describe(L,doc,specRef,extra){var n=function(s){return N(L,s);},ctx=doc.context,fs;try{fs=ctx.lookup(specRef,L.PDFDict);}catch(e){return null;}if(!fs)return null;
    var ef=fs.lookupMaybe(n('EF'),L.PDFDict),st=ef&&ef.get(n('UF')||n('F'))||ef&&ef.get(n('F'));var stream;try{stream=st&&ctx.lookup(st);}catch(e){}if(!stream||!stream.dict)return null;
    var name=txt(fs.get(n('UF')))||txt(fs.get(n('F')))||'attachment',sub=String(stream.dict.get(n('Subtype'))||'').replace('/','').replace(/#2F/gi,'/'),sz=0;
    try{var pr=stream.dict.lookupMaybe(n('Params'),L.PDFDict);sz=pr&&pr.lookup(n('Size')).asNumber()||0;}catch(e){}
    var o={name:name,mime:sub||mimeOf(name),size:sz,desc:txt(fs.get(n('Desc'))),spec:specRef,stream:stream};for(var k in extra)o[k]=extra[k];return o;}
  function list(L,doc){var n=function(s){return N(L,s);},out=[];
    docEntries(L,doc).forEach(function(e){var o=describe(L,doc,e.ref,{where:'document',key:e.key});if(o)out.push(o);});
    doc.getPages().forEach(function(p,pi){var an=p.node.Annots();if(!an)return;for(var i=0;i<an.size();i++){var ref=an.get(i),a;try{a=doc.context.lookup(ref,L.PDFDict);}catch(e){continue;}if(!a)continue;
      var st=String(a.get(n('Subtype')));
      if(st==='/Screen'){var ac=a.lookupMaybe(n('A'),L.PDFDict),rr=ac&&ac.get(n('R')),rd=rr&&doc.context.lookupMaybe(rr,L.PDFDict),cr=rd&&rd.get(n('C')),cd=cr&&doc.context.lookupMaybe(cr,L.PDFDict);
        if(cd&&cd.get(n('D'))){var o2=describe(L,doc,cd.get(n('D')),{where:'page '+(pi+1)+' (playable)',page:pi,annot:ref,rend:rr,clip:cr});if(o2)out.push(o2);}continue;}
      if(st!=='/FileAttachment')continue;var o=describe(L,doc,a.get(n('FS')),{where:'page '+(pi+1),page:pi,annot:ref});if(o)out.push(o);}});
    return out;}
  function bytesOf(L,o){return o.stream instanceof L.PDFRawStream?L.decodePDFRawStream(o.stream).decode():o.stream.getContents();}
  function addToDoc(L,doc,spec,name){var n=function(s){return N(L,s);},ctx=doc.context,cat=doc.catalog,names=cat.lookupMaybe(n('Names'),L.PDFDict);
    if(!names){names=ctx.obj({});cat.set(n('Names'),ctx.register(names));}
    var es=docEntries(L,doc);es.push({key:L.PDFHexString.fromText(name),ref:spec});
    es.sort(function(a,b){var x=txt(a.key),y=txt(b.key);return x<y?-1:x>y?1:0;});
    var arr=[];es.forEach(function(e){arr.push(e.key);arr.push(e.ref);});names.set(n('EmbeddedFiles'),ctx.obj({Names:arr}));}
  function addToPage(L,doc,pageIdx,spec,desc,slot){var pg=doc.getPage(pageIdx),cb=pg.getCropBox(),x=cb.x+14+(slot||0)*24,y=cb.y+cb.height-34;
    var d={Type:'Annot',Subtype:'FileAttachment',Rect:[x,y,x+18,y+18],FS:spec,Name:'PushPin',F:4,C:[0.2,0.4,0.8],Contents:L.PDFHexString.fromText(desc||'Attachment')};
    var ref=doc.context.register(doc.context.obj(d));pg.node.addAnnot(ref);}
  function drop(L,doc,o){var n=function(s){return N(L,s);},ctx=doc.context;try{var fs=ctx.lookup(o.spec,L.PDFDict),ef=fs.lookupMaybe(n('EF'),L.PDFDict),sr=ef&&ef.get(n('F'));if(sr instanceof L.PDFRef)ctx.delete(sr);}catch(e){}
    [o.spec,o.rend,o.clip,o.annot].forEach(function(r){if(r instanceof L.PDFRef)try{ctx.delete(r);}catch(e){}});}
  function remove(L,doc,o){var n=function(s){return N(L,s);},ctx=doc.context;
    if(o.where==='document'){var es=docEntries(L,doc).filter(function(e){return e.ref!==o.spec;}),names=doc.catalog.lookupMaybe(n('Names'),L.PDFDict);
      if(es.length){var arr=[];es.forEach(function(e){arr.push(e.key);arr.push(e.ref);});names.set(n('EmbeddedFiles'),ctx.obj({Names:arr}));}else names.delete(n('EmbeddedFiles'));}
    else{var an=doc.getPage(o.page).node.Annots();for(var i=0;i<an.size();i++)if(an.get(i)===o.annot){an.remove(i);break;}}
    drop(L,doc,o);}
  function addPlayable(L,doc,pageIdx,spec,o){var ctx=doc.context,pg=doc.getPage(pageIdx),cb=pg.getCropBox(),au=!!o.audio,
      w=Math.max(40,au?Math.min(220,cb.width-28):Math.min(320,cb.width-28)),h=au?36:Math.max(24,Math.round(w*9/16)),off=o.offset||0,x=cb.x+Math.min(14,Math.max(0,(cb.width-w)/2)),y=cb.y+cb.height-14-h-off;if(y<cb.y+4)y=cb.y+4;
    var nm=L.PDFString.of(pdfLit(o.name)),
      clip=ctx.register(ctx.obj({Type:'MediaClip',S:'MCD',N:nm,D:spec,CT:L.PDFString.of(o.mime),P:{TF:L.PDFString.of('TEMPACCESS')}})),
      rend=ctx.register(ctx.obj({Type:'Rendition',S:'MR',N:nm,C:clip,P:{BE:{C:true}}})),ref=ctx.nextRef();
    var tr=Math.min(h*0.5,22),tx=au?12:w/2-tr*0.4,ty=au?(h-tr)/2:(h-tr)/2,
      cs='0.07 0.07 0.1 rg 0 0 '+w+' '+h+' re f 0.4 0.4 0.5 RG 1 w 0.5 0.5 '+(w-1)+' '+(h-1)+' re S 1 1 1 rg '+tx+' '+ty+' m '+tx+' '+(ty+tr)+' l '+(tx+tr*0.85)+' '+(ty+tr/2)+' l f',
      apr=ctx.register(ctx.stream(cs,{Type:'XObject',Subtype:'Form',BBox:[0,0,w,h],Resources:{}}));
    ctx.assign(ref,ctx.obj({Type:'Annot',Subtype:'Screen',Rect:[x,y,x+w,y+h],F:4,P:pg.ref,T:L.PDFHexString.fromText(o.desc||o.name),
      AP:{N:apr},MK:{BC:[0.4,0.4,0.5]},A:{Type:'Action',S:'Rendition',R:rend,AN:ref,OP:0}}));pg.node.addAnnot(ref);return {w:w,h:h,y:y};}
  root.PDFAtt={addPlayable:addPlayable,mimeOf:mimeOf,createFileSpec:createFileSpec,list:list,bytesOf:bytesOf,addToDoc:addToDoc,addToPage:addToPage,remove:remove};if(typeof module!=='undefined')module.exports=root.PDFAtt;
})(typeof window!=='undefined'?window:globalThis);

(function(){
  const $=id=>document.getElementById(id);let file=null,doc=null,dirty=false,slot={},pslot={},loadSeq=0;
  const enc=e=>/encrypt/i.test(String(e&&(e.name||e.message)));
  const icon=m=>/^audio/.test(m)?'Audio':/^video/.test(m)?'Video':/^image/.test(m)?'Image':'File';
  const sz=n=>n?formatBytes(n):'';
  function refresh(){const l=$('at-list');l.textContent='';const items=PDFAtt.list(PDFLib,doc);
    $('at-count').textContent=items.length?items.length+' attachment(s) in this PDF.':'This PDF has no attachments.';
    items.forEach(o=>{const r=document.createElement('div');r.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:5px 0;border-top:1px solid rgba(128,128,128,.25)';
      const t=document.createElement('span');t.style.cssText='flex:1;min-width:180px;word-break:break-word';t.textContent=icon(o.mime)+' '+o.name+' · '+sz(o.size)+' · '+o.where+(o.desc?' · '+o.desc:'');r.appendChild(t);
      const e=document.createElement('button');e.type='button';e.className='clear-btn';e.textContent='Extract';e.addEventListener('click',()=>{try{download(new Blob([PDFAtt.bytesOf(PDFLib,o)],{type:o.mime}),o.name,o.mime,'at-status');setStatus('at-status','Extracted '+o.name+'.','ok');}catch(x){setStatus('at-status','Could not extract: '+friendlyError(x),'err');}});
      const d=document.createElement('button');d.type='button';d.className='clear-btn';d.textContent='Remove';d.addEventListener('click',()=>{PDFAtt.remove(PDFLib,doc,o);dirty=true;refresh();setStatus('at-status','Removed '+o.name+'. Click Save PDF to keep the change.','ok');});
      r.appendChild(e);r.appendChild(d);l.appendChild(r);});
    $('at-save').disabled=!dirty;}
  setupDrop('at-drop','at-input',async fs=>{if(!fs.length)return;const seq=++loadSeq,f=fs[0];
    file=f;doc=null;dirty=false;slot={};pslot={};
    $('at-filename').textContent=f.name;$('at-list').textContent='';$('at-count').textContent='';$('at-save').disabled=true;$('at-add').disabled=true;$('at-play').disabled=true;setStatus('at-status','Reading PDF…');
    try{const loaded=await loadEditable(await f.arrayBuffer());if(seq!==loadSeq)return;doc=loaded;
      $('at-filename').textContent=f.name+' - '+formatBytes(f.size)+' · '+doc.getPageCount()+' page(s)';$('at-page').max=doc.getPageCount();$('at-add').disabled=false;$('at-play').disabled=false;refresh();setStatus('at-status','');}
    catch(e){if(seq!==loadSeq)return;file=null;doc=null;dirty=false;slot={};pslot={};$('at-filename').textContent='';$('at-list').textContent='';$('at-count').textContent='';$('at-save').disabled=true;$('at-add').disabled=true;$('at-play').disabled=true;setStatus('at-status',enc(e)?'This PDF is password protected. Unlock it first.':'Could not open this PDF: '+friendlyError(e),'err');}
  },false,isPdfFile,'at-status');
  $('at-add').addEventListener('click',()=>$('at-files').click());
  $('at-files').addEventListener('change',async()=>{const fs=Array.from($('at-files').files);$('at-files').value='';if(!fs.length||!doc)return;
    const onPage=document.querySelector('input[name="at-where"]:checked').value==='page',pn=Math.min(doc.getPageCount(),Math.max(1,parseInt($('at-page').value,10)||1)),desc=$('at-desc').value.trim();
    let n=0;const big=fs.reduce((a,f)=>a+f.size,0);
    if(big>150*1024*1024){setStatus('at-status','Those files total '+formatBytes(big)+'. Over 150 MB can fail on phones. Add fewer at once.','err');return;}
    try{for(const f of fs){const spec=PDFAtt.createFileSpec(PDFLib,doc,{name:f.name,bytes:new Uint8Array(await f.arrayBuffer()),mime:f.type||'',desc});
        if(onPage){PDFAtt.addToPage(PDFLib,doc,pn-1,spec,desc||f.name,slot[pn]=(slot[pn]||0));slot[pn]++;}else PDFAtt.addToDoc(PDFLib,doc,spec,f.name);n++;}
      dirty=true;refresh();setStatus('at-status','Added '+n+' file(s). Click Save PDF to download.','ok');}
    catch(e){setStatus('at-status','Could not add the file: '+friendlyError(e),'err');}});
  $('at-play').addEventListener('click',()=>$('at-pfiles').click());
  $('at-pfiles').addEventListener('change',async()=>{const fs=Array.from($('at-pfiles').files);$('at-pfiles').value='';if(!fs.length||!doc)return;
    const pn=Math.min(doc.getPageCount(),Math.max(1,parseInt($('at-page').value,10)||1)),desc=$('at-desc').value.trim();
    if(fs.reduce((a,f)=>a+f.size,0)>150*1024*1024){setStatus('at-status','Those files are over 150 MB. Add fewer at once.','err');return;}
    let n=0,bad=[];try{for(const f of fs){const au=/^audio\//.test(f.type)||/\.(mp3|m4a|wav|ogg|aac|flac)$/i.test(f.name),vi=/^video\//.test(f.type)||/\.(mp4|m4v|mov|webm)$/i.test(f.name);
        if(!au&&!vi){bad.push(f.name);continue;}
        const mime=PDFAtt.mimeOf(f.name,f.type||''),spec=PDFAtt.createFileSpec(PDFLib,doc,{name:f.name,bytes:new Uint8Array(await f.arrayBuffer()),mime,desc});
        const r=PDFAtt.addPlayable(PDFLib,doc,pn-1,spec,{name:f.name,mime,audio:au,desc,offset:pslot[pn]||0});pslot[pn]=(pslot[pn]||0)+r.h+8;n++;}
      if(n)dirty=true;refresh();setStatus('at-status',n?'Added '+n+' playable file(s) on page '+pn+'. Click Save PDF to download.'+(bad.length?' Skipped (not audio/video): '+bad.join(', '):''):'Choose an audio or video file.',n?'ok':'err');}
    catch(e){setStatus('at-status','Could not add the media: '+friendlyError(e),'err');}});
  withBusy($('at-save'),'Saving…',async()=>{if(!doc||!file)return;
    const curFile=file;
    try{const out=await doc.save({useObjectStreams:false});download(out,curFile.name.replace(/\.pdf$/i,'')+'-attachments.pdf','application/pdf','at-status');dirty=false;$('at-save').disabled=true;setStatus('at-status','Saved. '+formatBytes(out.length),'ok');}
    catch(e){if(e&&e.name==='CancelError')throw e;setStatus('at-status','Could not save: '+friendlyError(e),'err');}});
})();


})();
