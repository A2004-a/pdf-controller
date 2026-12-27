/* Tool: Send for Comments (JSON/XFDF) */
(function(){
if(window.__pdfcMissing) return;
/* ===== Send for comments: export and import ===== */
(function(root){
  var N=function(L,s){return L.PDFName.of(s);};
  var TYPES=['Text','Highlight','Underline','StrikeOut','Squiggly','Square','Circle','Line','Ink','FreeText'];
  function txt(o){try{return o&&o.decodeText?o.decodeText():(o&&o.asString?o.asString():'');}catch(e){return '';}}
  function nums(L,doc,a){var r=[];try{a=doc.context.lookup(a);for(var i=0;i<a.size();i++)r.push(a.lookup(i).asNumber());}catch(e){}return r;}
  function readComments(L,doc){
    var n=function(s){return N(L,s);},out=[],byRef=new Map(),k=0;
    doc.getPages().forEach(function(p,pi){var an=p.node.Annots();if(!an)return;
      for(var i=0;i<an.size();i++){var ref=an.get(i),a;try{a=doc.context.lookup(ref,L.PDFDict);}catch(e){continue;}
        var st=String(a.get(n('Subtype'))||'').replace('/','');if(TYPES.indexOf(st)<0)continue;
        var nm=txt(a.get(n('NM')))||('c'+(++k)+'-'+pi);byRef.set(ref,nm);
        var o={nm:nm,page:pi+1,type:st,rect:nums(L,doc,a.get(n('Rect'))),contents:txt(a.get(n('Contents'))),author:txt(a.get(n('T'))),subject:txt(a.get(n('Subj'))),date:txt(a.get(n('M'))),color:nums(L,doc,a.get(n('C')))};
        if(a.has(n('QuadPoints')))o.quad=nums(L,doc,a.get(n('QuadPoints')));
        if(a.has(n('L')))o.line=nums(L,doc,a.get(n('L')));
        if(a.has(n('InkList'))){try{var il=doc.context.lookup(a.get(n('InkList')));o.ink=[];for(var j=0;j<il.size();j++)o.ink.push(nums(L,doc,il.get(j)));}catch(e){}}
        if(a.has(n('DA')))o.da=txt(a.get(n('DA')));
        if(a.has(n('CA')))try{o.opacity=a.lookup(n('CA')).asNumber();}catch(e){}
        if(a.has(n('IRT')))o._irt=a.get(n('IRT'));
        out.push(o);}});
    out.forEach(function(o){if(o._irt){o.replyTo=byRef.get(o._irt)||null;delete o._irt;}});return out;}
  function toJson(list){return JSON.stringify({format:'pdf-toolkit-comments',version:1,comments:list},null,1);}
  function parseJson(t){var j=JSON.parse(t);if(!j||j.format!=='pdf-toolkit-comments'||!Array.isArray(j.comments))throw new Error('This is not a comments file from this app.');return j.comments;}
  function ex(s){return String(s==null?'':s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF]/g,'').replace(/[<>&"]/g,function(c){return{'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c];});}
  function hex(c){return c&&c.length===3?'#'+c.map(function(v){return ('0'+Math.round(v*255).toString(16)).slice(-2);}).join(''):'';}
  function toXfdf(list,name){var s='<?xml version="1.0" encoding="UTF-8"?>\n<xfdf xmlns="http://ns.adobe.com/xfdf/" xml:space="preserve"><f href="'+ex(name||'')+'"/><annots>\n';
    list.forEach(function(o){var t=o.type.toLowerCase();s+='<'+t+' page="'+(o.page-1)+'" rect="'+o.rect.join(',')+'" name="'+ex(o.nm)+'" title="'+ex(o.author)+'" subject="'+ex(o.subject)+'" date="'+ex(o.date)+'"'+(hex(o.color)?' color="'+hex(o.color)+'"':'')+(o.quad?' coords="'+o.quad.join(',')+'"':'')+(o.replyTo?' inreplyto="'+ex(o.replyTo)+'" replyType="R"':'')+'><contents>'+ex(o.contents)+'</contents></'+t+'>\n';});
    return s+'</annots></xfdf>';}
  function parseXfdf(text,DP){var d=new DP().parseFromString(text,'application/xml');if(d.getElementsByTagName('parsererror').length)throw new Error('This XFDF file could not be read.');
    var an=d.getElementsByTagName('annots')[0];if(!an)throw new Error('No comments found in this file.');var out=[];
    Array.prototype.forEach.call(an.children,function(e){var t=e.tagName.replace(/^.*:/,''),ty=TYPES.filter(function(x){return x.toLowerCase()===t.toLowerCase();})[0];if(!ty)return;
      var nums=function(v){return v?v.split(',').map(Number).filter(function(x){return !isNaN(x);}):null;},c=e.getAttribute('color'),ce=e.getElementsByTagName('contents')[0];
      var o={nm:e.getAttribute('name')||'',page:(+e.getAttribute('page')||0)+1,type:ty,rect:nums(e.getAttribute('rect'))||[0,0,0,0],contents:ce?ce.textContent:'',author:e.getAttribute('title')||'',subject:e.getAttribute('subject')||'',date:e.getAttribute('date')||'',color:c&&/^#[0-9a-f]{6}$/i.test(c)?[1,3,5].map(function(i){return parseInt(c.substr(i,2),16)/255;}):[]};
      if(e.getAttribute('coords'))o.quad=nums(e.getAttribute('coords'));if(e.getAttribute('inreplyto'))o.replyTo=e.getAttribute('inreplyto');out.push(o);});return out;}
  function applyComments(L,doc,list,opt){
    var n=function(s){return N(L,s);},ctx=doc.context,pages=doc.getPages(),res={added:0,dup:0,bad:0},have=new Map(),refOf=new Map(),pendingIrt=[];
    var fin=function(a){return Array.isArray(a)&&a.every(function(v){return typeof v==='number'&&isFinite(v);});};
    readComments(L,doc).forEach(function(o){have.set(o.nm+'|'+o.page,1);have.set([o.page,o.type,o.rect.map(Math.round).join(),o.contents,o.author].join('|'),1);});
    list.forEach(function(o){
      if(!o||TYPES.indexOf(o.type)<0||!pages[o.page-1]||!fin(o.rect)||o.rect.length!==4){res.bad++;return;}
      var k1=o.nm+'|'+o.page,k2=[o.page,o.type,o.rect.map(Math.round).join(),o.contents||'',o.author||''].join('|');
      if(opt.skipDup!==false&&((o.nm&&have.has(k1))||have.has(k2))){res.dup++;return;}
      var d={Type:'Annot',Subtype:o.type,Rect:o.rect,F:4,NM:L.PDFHexString.fromText(o.nm||('imp-'+Date.now()+'-'+res.added)),Contents:L.PDFHexString.fromText(o.contents||''),T:L.PDFHexString.fromText(o.author||'')};
      if(o.subject)d.Subj=L.PDFHexString.fromText(o.subject);if(o.date)d.M=L.PDFHexString.fromText(String(o.date));
      if(fin(o.color)&&o.color.length===3)d.C=o.color;if(fin(o.quad)&&o.quad.length%8===0&&o.quad.length)d.QuadPoints=o.quad;if(fin(o.line)&&o.line.length===4)d.L=o.line;
      if(Array.isArray(o.ink)&&o.ink.every(fin))d.InkList=o.ink;if(typeof o.opacity==='number'&&isFinite(o.opacity))d.CA=Math.max(0,Math.min(1,o.opacity));if(o.type==='FreeText')d.DA=L.PDFHexString.fromText(String(o.da||'/Helv 12 Tf 0 g'));if(o.type==='Text')d.Name='Note';
      if((o.type==='Highlight'||o.type==='Underline'||o.type==='StrikeOut'||o.type==='Squiggly')&&!d.QuadPoints){var r=o.rect;d.QuadPoints=[r[0],r[3],r[2],r[3],r[0],r[1],r[2],r[1]];}
      var dict=ctx.obj(d),ref=ctx.register(dict);if(o.nm)refOf.set(o.nm,ref);if(o.replyTo)pendingIrt.push({dict:dict,to:o.replyTo});pages[o.page-1].node.addAnnot(ref);have.set(k1,1);have.set(k2,1);res.added++;});
    pendingIrt.forEach(function(p){var tr=refOf.get(p.to);if(tr){p.dict.set(n('IRT'),tr);p.dict.set(n('RT'),n('R'));}});
    return res;}
  root.PDFComm={readComments:readComments,toJson:toJson,parseJson:parseJson,toXfdf:toXfdf,parseXfdf:parseXfdf,applyComments:applyComments};if(typeof module!=='undefined')module.exports=root.PDFComm;
})(typeof window!=='undefined'?window:globalThis);

(function(){
  const $=id=>document.getElementById(id);let file=null;
  const enc=e=>/encrypt/i.test(String(e&&(e.name||e.message)));
  const load=async()=>PDFLib.PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false});
  const need=()=>{if(!file){setStatus('cm-status','Please choose a PDF first.','err');return false;}return true;};
  const fail=(e,w)=>setStatus('cm-status',enc(e)?'This PDF is password protected. Unlock it first.':w+friendlyError(e),'err');
  setupDrop('cm-drop','cm-input',fs=>{if(!fs.length)return;file=fs[0];$('cm-filename').textContent=file.name+' - '+formatBytes(file.size);['cm-list','cm-json','cm-xfdf','cm-import'].forEach(i=>$(i).disabled=false);$('cm-report').style.display='none';setStatus('cm-status','');},false,isPdfFile,'cm-status');
  const base=()=>file.name.replace(/\.pdf$/i,'');
  $('cm-list').addEventListener('click',async()=>{if(!need())return;
    try{const l=PDFComm.readComments(PDFLib,await load()),box=$('cm-report');box.style.display='block';box.textContent='';
      const h=document.createElement('div');h.style.cssText='font-weight:700;margin-bottom:8px';h.textContent=l.length?l.length+' comment(s)':'No comments found in this PDF.';box.appendChild(h);
      l.slice(0,200).forEach(o=>{const d=document.createElement('div');d.style.cssText='padding:6px 0;border-top:1px solid rgba(128,128,128,.25)';d.textContent='p.'+o.page+' · '+o.type+(o.author?' · '+o.author:'')+(o.replyTo?' (reply)':'')+(o.contents?': '+o.contents.slice(0,140):'');box.appendChild(d);});
      if(l.length>200){const d=document.createElement('div');d.textContent='…and '+(l.length-200)+' more';box.appendChild(d);}
      setStatus('cm-status','Done.','ok');}catch(e){fail(e,'Could not read comments: ');}});
  async function exp(kind){if(!need())return;
    try{const l=PDFComm.readComments(PDFLib,await load());if(!l.length){setStatus('cm-status','This PDF has no comments to export.','err');return;}
      const x=kind==='json';download(new Blob([x?PDFComm.toJson(l):PDFComm.toXfdf(l,file.name)],{type:x?'application/json':'application/vnd.adobe.xfdf'}),base()+'-comments.'+(x?'json':'xfdf'),x?'application/json':'application/xml','cm-status');
      setStatus('cm-status','Exported '+l.length+' comment(s).','ok');}catch(e){fail(e,'Could not export: ');}}
  $('cm-json').addEventListener('click',()=>exp('json'));$('cm-xfdf').addEventListener('click',()=>exp('xfdf'));
  $('cm-import').addEventListener('click',()=>{if(need())$('cm-file').click();});
  $('cm-file').addEventListener('change',async()=>{const cf=$('cm-file').files[0];$('cm-file').value='';if(!cf||!need())return;
    try{const t=await cf.text(),isX=/\.xfdf$|\.xml$/i.test(cf.name)||/^\s*<\?xml|^\s*<xfdf/i.test(t),list=isX?PDFComm.parseXfdf(t,DOMParser):PDFComm.parseJson(t),doc=await load();
      const r=PDFComm.applyComments(PDFLib,doc,list,{skipDup:$('cm-dup').checked});
      if(!r.added){setStatus('cm-status','Nothing was added: '+r.dup+' already in this PDF, '+r.bad+' could not be used (wrong page or type).','err');return;}
      setStatus('cm-status','Imported '+r.added+' comment(s)'+(r.dup?', skipped '+r.dup+' duplicate(s)':'')+(r.bad?', '+r.bad+' could not be used':'')+'.','ok');
      download(await doc.save({useObjectStreams:false}),base()+'-with-comments.pdf','application/pdf','cm-status');
    }catch(e){fail(e,'Could not import: ');}});
})();


})();
