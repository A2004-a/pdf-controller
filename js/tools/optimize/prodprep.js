/* Tool: Print Production (Preflight & CMYK) */
(function(){
if(window.__pdfcMissing) return;
/* ===== Print production: preflight and CMYK ===== */
(function(root){
  var N=function(L,s){return L.PDFName.of(s);};
  function rgbaToCmyk(d,n){var o=new Uint8Array(n*4),i,j=0,r,g,b,mx,a;
    for(i=0;i<n;i++){a=d[i*4+3]/255;r=d[i*4]*a+255*(1-a);g=d[i*4+1]*a+255*(1-a);b=d[i*4+2]*a+255*(1-a);
      mx=Math.max(r,g,b);if(mx<=0){o[j++]=0;o[j++]=0;o[j++]=0;o[j++]=255;continue;}
      o[j++]=Math.round((mx-r)*255/mx);o[j++]=Math.round((mx-g)*255/mx);o[j++]=Math.round((mx-b)*255/mx);o[j++]=Math.round(255-mx);}
    return o;}
  function addCmykPage(L,doc,w,h,bytes,pw,ph){
    var ctx=doc.context,ref=ctx.register(ctx.flateStream(bytes,{Type:'XObject',Subtype:'Image',Width:w,Height:h,ColorSpace:'DeviceCMYK',BitsPerComponent:8}));
    var pg=doc.addPage([pw,ph]),nm=pg.node.newXObject('Im',ref);
    pg.pushOperators(L.pushGraphicsState(),L.concatTransformationMatrix(pw,0,0,ph,0,0),L.drawObject(nm),L.popGraphicsState());return pg;}
  function csName(L,doc,cs){var n=function(s){return N(L,s);},v=cs;try{v=doc.context.lookup(cs);}catch(e){}
    if(v instanceof L.PDFName)return String(v).replace('/','');
    if(v instanceof L.PDFArray&&v.size()){var f=String(v.get(0)).replace('/','');
      if(f==='ICCBased'){try{var s=doc.context.lookup(v.get(1));var nn=s.dict.get(n('N')).asNumber();return nn===1?'DeviceGray':nn===4?'DeviceCMYK':'DeviceRGB';}catch(e){return 'ICCBased';}}
      if(f==='Indexed')return 'Indexed';if(f==='CalRGB')return 'DeviceRGB';if(f==='CalGray')return 'DeviceGray';return f;}
    return 'unknown';}
  function preflight(L,doc){
    var n=function(s){return N(L,s);},ctx=doc.context,cat=doc.catalog,R=[],add=function(st,t,d){R.push({st:st,t:t,d:d||''});};
    var pages=doc.getPages(),sizes={};pages.forEach(function(p){var s=p.getSize();sizes[Math.round(s.width)+' × '+Math.round(s.height)+' pt']=1;});
    var ks=Object.keys(sizes);add(ks.length>1?'warn':'ok','Page size',ks.length>1?'Mixed sizes: '+ks.slice(0,4).join(', '):pages.length+' page(s), '+ks[0]);
    add(ctx.trailerInfo.Encrypt?'fail':'ok','Not password protected');
    var fr=root.PDFStd?root.PDFStd.check(L,doc,'x').find(function(r){return r.id==='fonts';}):null;if(fr)add(fr.st,'All fonts embedded',fr.d);
    var tb=pages.filter(function(p){return p.node.has(n('TrimBox'));}).length,bb=pages.filter(function(p){return p.node.has(n('BleedBox'));}).length;
    add(tb===pages.length?'ok':'warn','TrimBox',tb===pages.length?'':'Missing on '+(pages.length-tb)+' page(s). Use the PDF/X tool to add it.');
    add(bb?'ok':'warn','Bleed','BleedBox is '+(bb?'set on '+bb+' page(s).':'not set. If the design runs to the page edge, the printer needs about 3 mm of bleed.'));
    var cnt={DeviceRGB:0,DeviceGray:0,DeviceCMYK:0,Indexed:0,other:0},img=0,tr=0,lowres=0;
    ctx.enumerateIndirectObjects().forEach(function(p){var o=p[1],d=o&&o.dict;if(!d)return;
      if(String(d.get(n('Subtype')))==='/Image'){img++;var c=csName(L,doc,d.get(n('ColorSpace'))||n('DeviceGray'));if(d.has(n('ImageMask')))c='DeviceGray';cnt[cnt[c]!==undefined?c:'other']++;}
      if(d instanceof L.PDFDict&&String(d.get(n('Type')))==='/ExtGState'){var a=d.get(n('ca')),b=d.get(n('CA'));if((a&&a.asNumber&&a.asNumber()<1)||(b&&b.asNumber&&b.asNumber()<1)||(d.has(n('SMask'))&&String(d.get(n('SMask')))!=='/None'))tr++;}});
    add('ok','Images',img?img+' image(s): '+cnt.DeviceRGB+' RGB, '+cnt.DeviceGray+' grey, '+cnt.DeviceCMYK+' CMYK, '+cnt.Indexed+' indexed, '+cnt.other+' other.':'No images.');
    var vs={ops:0,inline:0,shadings:0,failed:0};try{vs=vectorStats(L,doc);}catch(e){}
    var rgbAll=cnt.DeviceRGB+vs.ops;
    add(rgbAll?'warn':'ok','RGB content',rgbAll?(vs.ops?vs.ops+' RGB colour setting(s) in text and shapes. ':'')+(cnt.DeviceRGB?cnt.DeviceRGB+' RGB image(s). ':'')+'Offset printers usually want CMYK. Use Convert to CMYK below; "Keep text and vectors" converts the colour settings and keeps text selectable'+(cnt.DeviceRGB?', but RGB images stay RGB (use "Flatten pages to images" for those).':'.'):'No RGB colours found in text, shapes or images.');
    if(vs.shadings||vs.inline||vs.failed)add('warn','Not converted automatically',(vs.shadings?vs.shadings+' gradient(s) (shading). ':'')+(vs.inline?vs.inline+' inline image(s). ':'')+(vs.failed?vs.failed+' content stream(s) could not be read. ':'')+'Their colours are not counted above.');
    add(tr?'warn':'ok','Transparency',tr?'Transparency is used. Fine for PDF/X-4, but not for PDF/X-1a or older RIPs.':'None found.');
    var oi=cat.lookupMaybe(n('OutputIntents'),L.PDFArray);add(oi&&oi.size()?'ok':'warn','Output intent',oi&&oi.size()?'':'None. The PDF/X tool can add one.');
    add('warn','Not checked','Image resolution (dpi), overprint, spot colours and ink coverage need a full preflight tool.');
    return R;}

  /* Step 43: convert colours without turning the page into a picture. Text, vectors, bookmarks and links stay as they are. */
  function cmykOf(r,g,b){r=Math.min(1,Math.max(0,r));g=Math.min(1,Math.max(0,g));b=Math.min(1,Math.max(0,b));var mx=Math.max(r,g,b);if(mx<=0)return[0,0,0,1];return[(mx-r)/mx,(mx-g)/mx,(mx-b)/mx,1-mx];}
  function f3(x){x=Math.round(x*1000)/1000;return String(x===0?0:x);}
  var NUM=/^[+-]?(\d+\.?\d*|\.\d+)$/;
  function convertStreamText(src,isRgb,stats){
    var out=[],pend=[],i=0,n=src.length,fillRgb=false,strokeRgb=false,stack=[];
    function flush(){if(pend.length){for(var k=0;k<pend.length;k++)out.push(pend[k].s);pend=[];}}
    function operandIdx(){var r=[];for(var k=0;k<pend.length;k++)if(!pend[k].w)r.push(k);return r;}
    function last3(){var ix=operandIdx();if(ix.length<3)return null;ix=ix.slice(ix.length-3);for(var k=0;k<3;k++)if(!NUM.test(pend[ix[k]].s))return null;return ix;}
    function isWs(c){return c===' '||c==='\n'||c==='\r'||c==='\t'||c==='\f'||c==='\0';}
    function isDl(c){return '()<>[]{}/%'.indexOf(c)>=0;}
    function swap(ix,fn){var v=[parseFloat(pend[ix[0]].s),parseFloat(pend[ix[1]].s),parseFloat(pend[ix[2]].s)],c=fn(v);
      for(var k=0;k<ix[0];k++)out.push(pend[k].s);out.push(c.map(f3).join(' '));pend=[];}
    while(i<n){
      var c=src.charAt(i),j;
      if(isWs(c)){j=i;while(j<n&&isWs(src.charAt(j)))j++;pend.push({s:src.substring(i,j),w:1});i=j;continue;}
      if(c==='%'){j=i;while(j<n&&src.charAt(j)!=='\n'&&src.charAt(j)!=='\r')j++;pend.push({s:src.substring(i,j),w:1});i=j;continue;}
      if(c==='('){var d=1;j=i+1;while(j<n&&d>0){var q=src.charAt(j);if(q==='\\')j++;else if(q==='(')d++;else if(q===')')d--;j++;}pend.push({s:src.substring(i,j)});i=j;continue;}
      if(c==='<'){if(src.charAt(i+1)==='<'){pend.push({s:'<<'});i+=2;continue;}j=src.indexOf('>',i);if(j<0)j=n-1;pend.push({s:src.substring(i,j+1)});i=j+1;continue;}
      if(c==='>'){if(src.charAt(i+1)==='>'){pend.push({s:'>>'});i+=2;}else{pend.push({s:'>'});i++;}continue;}
      if(c==='['||c===']'||c==='{'||c==='}'){pend.push({s:c});i++;continue;}
      if(c==='/'){j=i+1;while(j<n&&!isWs(src.charAt(j))&&!isDl(src.charAt(j)))j++;pend.push({s:src.substring(i,j)});i=j;continue;}
      if(c===')'){pend.push({s:c});i++;continue;}
      j=i;while(j<n&&!isWs(src.charAt(j))&&!isDl(src.charAt(j)))j++;
      var tok=src.substring(i,j);i=j;
      if(NUM.test(tok)||tok==='true'||tok==='false'||tok==='null'){pend.push({s:tok});continue;}
      var ix;
      if(tok==='rg'||tok==='RG'){
        if((ix=last3())){swap(ix,function(v){return cmykOf(v[0],v[1],v[2]);});out.push(' '+(tok==='rg'?'k':'K'));stats.ops++;if(tok==='rg')fillRgb=false;else strokeRgb=false;continue;}
        flush();out.push(tok);continue;}
      if(tok==='cs'||tok==='CS'){
        var oi=operandIdx(),nm=oi.length?pend[oi[oi.length-1]].s:'',rgb=nm.charAt(0)==='/'&&isRgb(nm);
        if(rgb){pend[oi[oi.length-1]].s='/DeviceCMYK';stats.spaces++;}
        if(tok==='cs')fillRgb=rgb;else strokeRgb=rgb;flush();out.push(tok);continue;}
      if(tok==='sc'||tok==='scn'||tok==='SC'||tok==='SCN'){
        var up=(tok==='SC'||tok==='SCN'),on=up?strokeRgb:fillRgb;
        if(on&&(ix=last3())&&operandIdx().length===3){swap(ix,function(v){return cmykOf(v[0],v[1],v[2]);});out.push(' '+tok);stats.ops++;continue;}
        flush();out.push(tok);continue;}
      if(tok==='g'||tok==='G'||tok==='k'||tok==='K'){if(tok==='g'||tok==='k')fillRgb=false;else strokeRgb=false;flush();out.push(tok);continue;}
      if(tok==='q'){stack.push([fillRgb,strokeRgb]);flush();out.push(tok);continue;}
      if(tok==='Q'){var t=stack.pop();if(t){fillRgb=t[0];strokeRgb=t[1];}flush();out.push(tok);continue;}
      if(tok==='sh'){stats.shadings++;flush();out.push(tok);continue;}
      if(tok==='BI'){
        stats.inline++;flush();var idp=src.indexOf('ID',i),ep=-1;
        if(idp>=0){var re=/[\s]EI(?=[\s]|$)/g;re.lastIndex=idp+2;var m=re.exec(src);if(m)ep=m.index+3;}
        if(ep<0)ep=n;out.push('BI'+src.substring(i,ep));i=ep;continue;}
      flush();out.push(tok);
    }
    flush();return out.join('');}
  function bytesToStr(u){var s='',k,CH=8192;for(k=0;k<u.length;k+=CH)s+=String.fromCharCode.apply(null,u.subarray(k,k+CH));return s;}
  function strToBytes(s){var u=new Uint8Array(s.length);for(var k=0;k<s.length;k++)u[k]=s.charCodeAt(k)&255;return u;}
  function streamText(L,st){var u=null;try{if(st.getUnencodedContents)u=st.getUnencodedContents();else u=L.decodePDFRawStream(st).decode();}catch(e){return null;}return bytesToStr(u);}
  function rgbResolver(L,doc,res){
    var n=function(s){return N(L,s);};
    return function(name){if(name==='/DeviceRGB'||name==='/RGB')return true;if(!res)return false;
      try{var csd=doc.context.lookupMaybe(res.get(n('ColorSpace')),L.PDFDict);if(!csd)return false;var v=doc.context.lookup(csd.get(n(name.slice(1))));
        if(v instanceof L.PDFName)return String(v)==='/DeviceRGB';
        if(v instanceof L.PDFArray){var f=String(v.lookup(0));if(f==='/CalRGB')return true;if(f==='/ICCBased'){var s=doc.context.lookup(v.get(1));return s.dict.get(n('N')).asNumber()===3;}}}catch(e){}return false;};}
  /* A job walks the pages one at a time (so the screen can keep updating). dry=true only counts, changes nothing. */
  function convertJob(L,doc,dry){
    var n=function(s){return N(L,s);},ctx=doc.context,pages=doc.getPages(),
        stats={ops:0,spaces:0,inline:0,shadings:0,rgbImages:0,pages:0,streams:0,failed:0},seen={},cache={},old={};
    function doForms(res,depth){
      if(!res||depth>6)return;var xo;try{xo=ctx.lookupMaybe(res.get(n('XObject')),L.PDFDict);}catch(e){}if(!xo)return;
      xo.entries().forEach(function(en){var ref=en[1],o;try{o=ctx.lookup(ref);}catch(e){return;}if(!o||!o.dict)return;
        var sub=String(o.dict.get(n('Subtype')));
        if(sub==='/Image'){if(ref.tag&&!seen[ref.tag]){seen[ref.tag]=1;try{var cs=csName(L,doc,o.dict.get(n('ColorSpace'))||n('DeviceGray'));if(cs==='DeviceRGB'&&!o.dict.has(n('ImageMask')))stats.rgbImages++;}catch(e){}}return;}
        if(sub!=='/Form'||!ref.tag||seen[ref.tag])return;seen[ref.tag]=1;
        var fres=null;try{fres=ctx.lookupMaybe(o.dict.get(n('Resources')),L.PDFDict);}catch(e){}fres=fres||res;
        var t=streamText(L,o);if(t===null){stats.failed++;return;}stats.streams++;
        var before=stats.ops+stats.spaces,nt=convertStreamText(t,rgbResolver(L,doc,fres),stats);
        if(!dry&&stats.ops+stats.spaces>before){var ent={};o.dict.entries().forEach(function(e2){var k=e2[0].decodeText();if(k!=='Length'&&k!=='Filter'&&k!=='DecodeParms')ent[k]=e2[1];});
          ctx.assign(ref,ctx.flateStream(strToBytes(nt),ent));}
        doForms(fres,depth+1);});}
    return {count:pages.length,stats:stats,
      page:function(i){
        var p=pages[i],res=null,c;try{res=p.node.Resources();}catch(e){}
        try{c=p.node.Contents();}catch(e){c=null;}
        if(c){var refs=[],list=[];
          if(c instanceof L.PDFArray){for(var k=0;k<c.size();k++){var r=c.get(k);refs.push(r);list.push(ctx.lookup(r));}}
          else{var r0=p.node.get(n('Contents'));refs.push(r0);list.push(c);}
          var key=refs.map(function(r){return r.tag||String(r);}).join(',');
          if(!cache[key]){var parts=[],ok=true;
            list.forEach(function(s){var t=streamText(L,s);if(t===null)ok=false;else parts.push(t);});
            if(!ok){stats.failed++;cache[key]=true;}
            else{stats.streams++;var before=stats.ops+stats.spaces,nt=convertStreamText(parts.join('\n'),rgbResolver(L,doc,res),stats);
              if(!dry&&stats.ops+stats.spaces>before){cache[key]={ref:ctx.register(ctx.flateStream(strToBytes(nt)))};refs.forEach(function(r){old[r.tag||String(r)]=r;});}
              else cache[key]=true;}}
          if(cache[key]&&cache[key]!==true&&!dry)p.node.set(n('Contents'),cache[key].ref);}
        doForms(res,0);stats.pages++;},
      finish:function(){return stats;}};}
  function vectorStats(L,doc){var j=convertJob(L,doc,true);for(var i=0;i<j.count;i++)j.page(i);return j.finish();}
  root.PDFProd={rgbaToCmyk:rgbaToCmyk,addCmykPage:addCmykPage,preflight:preflight,convertJob:convertJob,convertStreamText:convertStreamText,vectorStats:vectorStats};if(typeof module!=='undefined')module.exports=root.PDFProd;
})(typeof window!=='undefined'?window:globalThis);

(function(){
  const $=id=>document.getElementById(id);let file=null;
  function show(R){const box=$('pp-report');box.style.display='block';box.textContent='';
    const nf=R.filter(r=>r.st==='fail').length,nw=R.filter(r=>r.st==='warn').length;
    const h=document.createElement('div');h.style.cssText='font-weight:700;margin-bottom:8px';h.textContent='Preflight: '+nf+' problem(s), '+nw+' warning(s)';box.appendChild(h);
    R.forEach(r=>{const d=document.createElement('div');d.style.cssText='padding:6px 0;border-top:1px solid rgba(128,128,128,.25)';
      const t=document.createElement('div');t.textContent=(r.st==='ok'?'✅ ':r.st==='fail'?'❌ ':'⚠️ ')+r.t;d.appendChild(t);
      if(r.d){const q=document.createElement('div');q.style.cssText='font-size:.88em;opacity:.75;margin-left:1.7em';q.textContent=r.d;d.appendChild(q);}box.appendChild(d);});
    const b=document.createElement('button');b.type='button';b.className='clear-btn';b.style.marginTop='10px';b.textContent='Download report (.txt)';
    b.onclick=()=>{const t='Preflight report'+(file?' for '+file.name:'')+'\n\n'+R.map(r=>(r.st==='ok'?'[OK]   ':r.st==='fail'?'[FAIL] ':'[WARN] ')+r.t+(r.d?' - '+r.d:'')).join('\n');download(new TextEncoder().encode(t),(file?file.name.replace(/\.pdf$/i,''):'document')+'-preflight.txt','text/plain','pp-status');};
    box.appendChild(b);}
  const enc=e=>/encrypt|password/i.test(String((e&&e.name)||'')+' '+String((e&&e.message)||''));
  setupDrop('pp-drop','pp-input',fs=>{if(!fs.length)return;file=fs[0];$('pp-filename').textContent=file.name+' - '+formatBytes(file.size);$('pp-go').disabled=false;$('pp-report').style.display='none';setStatus('pp-status','');},false,isPdfFile,'pp-status');
  const ppMode=()=>{const v=$('pp-mode').value==='vector';$('pp-qrow').style.display=v?'none':'';$('pp-hint').textContent=v?'Colours of text and shapes are changed to CMYK. Text stays selectable, and bookmarks, links and fields stay. Pictures keep their own colours (RGB photos are not changed). It uses a simple formula, not a colour profile, so colours can shift slightly. Check a proof with your printer.':'Every page becomes a CMYK picture, so text is no longer selectable and bookmarks and links are lost. All colours, including photos, are converted with a simple formula, not a colour profile. Check a proof with your printer.';};
  $('pp-mode').addEventListener('change',ppMode);ppMode();
  $('pp-check').addEventListener('click',async()=>{
    if(!file){setStatus('pp-status','Please choose a PDF first.','err');return;}
    try{const d=await PDFLib.PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false});show(PDFProd.preflight(PDFLib,d));setStatus('pp-status','Report ready below.','ok');}
    catch(e){setStatus('pp-status',enc(e)?'This PDF is password protected. Unlock it first.':'Could not check this PDF: '+friendlyError(e),'err');}
  });
  withBusy($('pp-go'),'Converting…',async()=>{
    if(!file){setStatus('pp-status','Please choose a PDF first.','err');return;}
    const prog=$('pp-progress');prog.style.display='block';
    if($('pp-mode').value==='vector'){
      try{const doc=await PDFLib.PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false});
        const job=PDFProd.convertJob(PDFLib,doc,false);prog.max=job.count;prog.value=0;
        for(let i=0;i<job.count;i++){job.page(i);prog.value=i+1;if(i%5===4)await new Promise(r=>setTimeout(r,0));}
        const st=job.finish(),base=file.name.replace(/\.pdf$/i,'');
        if(!st.ops&&!st.spaces){setStatus('pp-status','No RGB colours were found in text or shapes'+(st.rgbImages?', but '+st.rgbImages+' RGB image(s) are there. Use "Flatten pages to images" to convert them.':'. Nothing needed changing.'),'ok');return;}
        setStatus('pp-status','Done. '+st.ops+' colour setting(s) changed to CMYK on '+job.count+' page(s). Text stays selectable.'+(st.rgbImages?' '+st.rgbImages+' RGB image(s) were left as they are.':'')+(st.shadings?' '+st.shadings+' gradient(s) not converted.':'')+(st.failed?' '+st.failed+' content stream(s) could not be read and were left unchanged.':''),'ok');
        download(await doc.save({useObjectStreams:false,updateFieldAppearances:false}),base+'-cmyk.pdf','application/pdf','pp-status');
      }catch(e){setStatus('pp-status',enc(e)?'This PDF is password protected. Unlock it first.':'Could not convert this PDF: '+friendlyError(e),'err');}
      finally{prog.style.display='none';}
      return;
    }
    let pdf=null;
    try{
      pdf=await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
      const out=await PDFLib.PDFDocument.create({updateMetadata:false}),dpi=parseInt($('pp-dpi').value,10)||150;prog.max=pdf.numPages;prog.value=0;
      for(let i=1;i<=pdf.numPages;i++){
        checkCompressCancel();
        const page=await pdf.getPage(i),c=document.createElement('canvas');
        try{
          const v1=page.getViewport({scale:1});
          const sc=Math.max(0.5,Math.min(dpi/72,4096/Math.max(v1.width,v1.height),Math.sqrt(16e6/(v1.width*v1.height)))),v=page.getViewport({scale:sc});
          c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);
          const ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
          await page.render({canvasContext:ctx,viewport:v}).promise;
          const im=ctx.getImageData(0,0,c.width,c.height);
          PDFProd.addCmykPage(PDFLib,out,c.width,c.height,PDFProd.rgbaToCmyk(im.data,c.width*c.height),v1.width,v1.height);
        } finally { c.width=c.height=0; try{ page.cleanup(); }catch(_){} }
        prog.value=i;
      }
      const base=file.name.replace(/\.pdf$/i,'');
      setStatus('pp-status','Done. '+pdf.numPages+' page(s) converted to CMYK at about '+dpi+' dpi. Text is now part of the image.','ok');
      download(await out.save(),base+'-cmyk.pdf','application/pdf','pp-status');
    }catch(e){if(e&&e.name==='CancelError')throw e;setStatus('pp-status',enc(e)?'This PDF is password protected. Unlock it first.':'Could not convert this PDF: '+friendlyError(e),'err');}
    finally{try{if(pdf)pdf.destroy();}catch(_){}prog.style.display='none';}
  });
})();


})();
