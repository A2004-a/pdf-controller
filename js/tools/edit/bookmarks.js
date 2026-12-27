/* Tool: Bookmarks Editor */
(function(){
if(window.__pdfcMissing) return;
/* Step 15: Bookmarks editor */
(function(){
  var $=function(id){return document.getElementById(id);};
  var L=PDFLib,file=null,count=0,items=[],oldRefs=[],loadSeq=0;
  function txt(o){try{return o&&o.decodeText?o.decodeText():o&&o.asString?o.asString():'';}catch(e){return '';}}
  function readOutline(doc){
    var out=[],refs=[],seen=new Set(),pages=doc.getPages(),idx={};
    pages.forEach(function(p,i){idx[p.ref.toString()]=i;});
    var root=doc.catalog.lookup(L.PDFName.of('Outlines'));
    if(!(root instanceof L.PDFDict))return {items:out,refs:refs};
    var rr=doc.catalog.get(L.PDFName.of('Outlines'));if(rr instanceof L.PDFRef)refs.push(rr);
    function findInNameTree(node,target,depth){
      if(!node||depth>20)return null;
      var nm=node.lookupMaybe(L.PDFName.of('Names'),L.PDFArray);
      if(nm)for(var i=0;i+1<nm.size();i+=2){var k=txt(nm.lookup(i));if(k===target)return nm.lookup(i+1);}
      var kids=node.lookupMaybe(L.PDFName.of('Kids'),L.PDFArray);
      if(kids)for(var j=0;j<kids.size();j++){var r=findInNameTree(kids.lookupMaybe(j,L.PDFDict),target,depth+1);if(r)return r;}
      return null;
    }
    function destPage(node){
      var d=node.lookup(L.PDFName.of('Dest'));
      if(!d){var a=node.lookup(L.PDFName.of('A'));if(a instanceof L.PDFDict)d=a.lookup(L.PDFName.of('D'));}
      if(d instanceof L.PDFName||d instanceof L.PDFString||d instanceof L.PDFHexString){
        var nm=d instanceof L.PDFName?d.decodeText():txt(d),found=null;
        var dd=doc.catalog.lookup(L.PDFName.of('Dests'));
        if(dd instanceof L.PDFDict)found=dd.lookup(L.PDFName.of(nm));
        if(!found){var names=doc.catalog.lookupMaybe(L.PDFName.of('Names'),L.PDFDict),nd=names&&names.lookupMaybe(L.PDFName.of('Dests'),L.PDFDict);if(nd)found=findInNameTree(nd,nm,0);}
        d=found instanceof L.PDFDict?found.lookup(L.PDFName.of('D')):found;
      }
      if(d instanceof L.PDFArray&&d.size()){var f=d.get(0);if(f instanceof L.PDFRef&&idx[f.toString()]!=null)return idx[f.toString()];}
      return 0;
    }
    function walk(ref,level){
      var guard=0;
      while(ref&&guard++<20000){
        var key=ref.toString();if(seen.has(key))break;seen.add(key);refs.push(ref);
        var node=doc.context.lookup(ref);if(!(node instanceof L.PDFDict))break;
        out.push({title:txt(node.lookup(L.PDFName.of('Title'))),page:destPage(node)+1,level:level});
        var first=node.get(L.PDFName.of('First'));
        if(first instanceof L.PDFRef&&level<8)walk(first,level+1);
        ref=node.get(L.PDFName.of('Next'));if(!(ref instanceof L.PDFRef))break;
      }
    }
    var f=root.get(L.PDFName.of('First'));if(f instanceof L.PDFRef)walk(f,0);
    return {items:out,refs:refs};
  }
  function writeOutline(doc,list,old){
    old.forEach(function(r){try{doc.context.delete(r);}catch(e){}});
    doc.catalog.delete(L.PDFName.of('Outlines'));
    if(!list.length)return;
    var ctx=doc.context,pages=doc.getPages(),prev=-1;
    var nodes=list.map(function(it){
      var lv=Math.max(0,Math.min(it.level,prev+1));prev=lv;
      return {it:it,level:lv,ref:ctx.nextRef(),kids:[]};
    });
    var rootRef=ctx.nextRef(),top=[],stack=[];
    nodes.forEach(function(n){
      while(stack.length>n.level)stack.pop();
      (stack.length?stack[stack.length-1].kids:top).push(n);
      n.parent=stack.length?stack[stack.length-1]:null;
      stack.push(n);
    });
    function total(n){var c=0;n.kids.forEach(function(k){c+=1+total(k);});n.count=c;return c;}
    var all=0;top.forEach(function(n){all+=1+total(n);});
    function build(arr,parentRef){
      arr.forEach(function(n,i){
        var pi=Math.max(0,Math.min(pages.length-1,(n.it.page||1)-1));
        var d=ctx.obj({Title:L.PDFHexString.fromText(n.it.title||'Untitled'),Parent:parentRef,Dest:[pages[pi].ref,L.PDFName.of('XYZ'),null,null,null]});
        if(i>0)d.set(L.PDFName.of('Prev'),arr[i-1].ref);
        if(i<arr.length-1)d.set(L.PDFName.of('Next'),arr[i+1].ref);
        if(n.kids.length){d.set(L.PDFName.of('First'),n.kids[0].ref);d.set(L.PDFName.of('Last'),n.kids[n.kids.length-1].ref);d.set(L.PDFName.of('Count'),L.PDFNumber.of(n.count));}
        ctx.assign(n.ref,d);build(n.kids,n.ref);
      });
    }
    build(top,rootRef);
    ctx.assign(rootRef,ctx.obj({Type:'Outlines',First:top[0].ref,Last:top[top.length-1].ref,Count:all}));
    doc.catalog.set(L.PDFName.of('Outlines'),rootRef);
    doc.catalog.set(L.PDFName.of('PageMode'),L.PDFName.of('UseOutlines'));
  }
  function clampPage(v){v=parseInt(v,10);if(!(v>=1))v=1;return Math.min(count||1,v);}
  function render(){
    var box=$('bm-list');box.textContent='';
    if(!items.length){var e=document.createElement('div');e.className='bm-empty';e.textContent=file?'No bookmarks yet. Tap “Add bookmark”.':'Choose a PDF to see its bookmarks.';box.appendChild(e);}
    items.forEach(function(it,i){
      var r=document.createElement('div');r.className='bm-row';r.setAttribute('role','listitem');r.style.marginLeft=(it.level*18)+'px';
      function btn(t,label,fn,dis){var b=document.createElement('button');b.type='button';b.className='clear-btn';b.textContent=t;b.setAttribute('aria-label',label);b.disabled=!!dis;b.addEventListener('click',fn);r.appendChild(b);return b;}
      btn('◀','Less indent',function(){if(it.level>0){it.level--;render();}},it.level===0);
      btn('▶','More indent',function(){if(i>0&&it.level<=items[i-1].level&&it.level<6){it.level++;render();}},i===0||it.level>items[i-1].level);
      var t=document.createElement('input');t.type='text';t.value=it.title;t.placeholder='Title';t.setAttribute('aria-label','Bookmark title');
      t.addEventListener('input',function(){it.title=t.value;upd();});r.appendChild(t);
      var p=document.createElement('input');p.type='number';p.min=1;p.max=count;p.value=it.page;p.setAttribute('aria-label','Page number');
      p.addEventListener('change',function(){it.page=clampPage(p.value);p.value=it.page;upd();});r.appendChild(p);
      btn('▲','Move up',function(){if(i>0){var x=items[i-1];items[i-1]=it;items[i]=x;render();}},i===0);
      btn('▼','Move down',function(){if(i<items.length-1){var x=items[i+1];items[i+1]=it;items[i]=x;render();}},i===items.length-1);
      btn('✕','Delete bookmark',function(){items.splice(i,1);render();});
      box.appendChild(r);
    });
    upd();
  }
  function upd(){
    var on=!!file&&count>0;
    ['bm-add','bm-perpage','bm-clear','bm-show','bm-apply'].forEach(function(id){$(id).disabled=!on;});
    $('bm-go').disabled=!on;
    $('bm-hint').textContent=on?items.length+' bookmark(s)'+(items.length?'':' — saving will remove all bookmarks from the file'):'';
    $('bm-hint').className='hint'+(on?' ok':'');
  }
  function toText(){return items.map(function(it){return new Array(it.level*2+1).join(' ')+it.title+', '+it.page;}).join('\n');}
  function fromText(s){
    var out=[],bad=0;
    s.split(/\r?\n/).forEach(function(line){
      if(!line.trim())return;
      var m=/^([ \t\-–]*)(.*?)(?:[,|;\t]\s*|\s+)(\d+)\s*$/.exec(line),lead,title,pg;
      if(m&&m[2].trim()){lead=m[1];title=m[2];pg=parseInt(m[3],10);}
      else{var m2=/^([ \t\-–]*)(.*)$/.exec(line);lead=m2[1];title=m2[2];pg=1;bad++;}
      var lv=Math.min(6,Math.floor(lead.replace(/\t/g,'  ').replace(/[\-–]/g,' ').length/2));
      title=title.trim();if(!title)return;
      out.push({title:title,page:clampPage(pg),level:lv});
    });
    var prev=-1;out.forEach(function(o){o.level=Math.max(0,Math.min(o.level,prev+1));prev=o.level;});
    return {items:out,bad:bad};
  }
  async function loadDoc(curFile){
    var loaded=await robustLoadPdf(curFile);
    try{
      if(loaded.mode==='vector')return loaded.doc;
      return await L.PDFDocument.load(await buildPdfFromIndices(loaded,Array.from({length:loaded.pageCount},function(_,i){return i;}),undefined,checkCompressCancel));
    }finally{if(loaded&&loaded.pdf)try{loaded.pdf.destroy();}catch(_){}}
  }
  $('bm-add').addEventListener('click',function(){var last=items[items.length-1];items.push({title:'New bookmark',page:last?last.page:1,level:last?last.level:0});render();var ins=$('bm-list').querySelectorAll('input[type=text]');var x=ins[ins.length-1];if(x){x.focus();x.select();}});
  $('bm-perpage').addEventListener('click',function(){items=Array.from({length:count},function(_,i){return {title:'Page '+(i+1),page:i+1,level:0};});render();});
  $('bm-clear').addEventListener('click',function(){items=[];render();});
  $('bm-show').addEventListener('click',function(){$('bm-ta').value=toText();});
  $('bm-apply').addEventListener('click',function(){var r=fromText($('bm-ta').value);items=r.items;render();setStatus('bm-status',r.items.length+' bookmark(s) read from the text'+(r.bad?' · '+r.bad+' line(s) had no page number, so page 1 was used':'')+'.',r.bad?'':'ok');});
  setupDrop('bm-drop','bm-input',async function(files){
    if(!files.length)return;
    var seq=++loadSeq,f=files[0],loaded=null;
    file=f;count=0;items=[];$('bm-filename').textContent=f.name;setStatus('bm-status','Reading PDF…');render();
    try{
      loaded=await robustLoadPdf(f);if(seq!==loadSeq)return;count=loaded.pageCount;
      if(loaded.mode==='vector'){var r=readOutline(loaded.doc);items=r.items;oldRefs=r.refs;}
      else{items=[];oldRefs=[];}
      $('bm-filename').textContent=f.name+' — '+count+' page(s)';
      setStatus('bm-status',loaded.mode==='raster'?'This PDF needs compatibility mode, so its old bookmarks could not be read and pages will be rebuilt as images.':(items.length?items.length+' existing bookmark(s) loaded.':'This PDF has no bookmarks yet.'));
      render();
    }catch(err){if(seq!==loadSeq)return;file=null;count=0;$('bm-filename').textContent='';setStatus('bm-status','Could not read PDF: '+friendlyError(err),'err');render();}
    finally{if(loaded&&loaded.pdf)try{loaded.pdf.destroy();}catch(_){}}
  },false,isPdfFile,'bm-status');
  withBusy($('bm-go'),'Saving…',async function(){
    if(!file){setStatus('bm-status','Please choose a PDF first.','err');return;}
    var curFile=file;
    var prog=$('bm-progress');prog.style.display='block';prog.removeAttribute('value');setStatus('bm-status','Writing bookmarks…');
    try{
      var doc=await loadDoc(curFile),old=readOutline(doc).refs;
      writeOutline(doc,items.map(function(it){return {title:it.title,page:it.page,level:it.level};}),old);
      var bytes=await doc.save({updateFieldAppearances:false});
      setStatus('bm-status','Done — '+items.length+' bookmark(s) saved.','ok');
      download(bytes,curFile.name.replace(/\.pdf$/i,'')+'-bookmarks.pdf','application/pdf','bm-status');
    }catch(err){if(err&&err.name==='CancelError')throw err;setStatus('bm-status','Error: '+friendlyError(err),'err');}
    finally{prog.style.display='none';}
  });
  render();
})();


})();
