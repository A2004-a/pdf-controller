/* Tool: Resize Pages */
(function(){
if(window.__pdfcMissing) return;
/* Step 13: Resize Pages */
(function(){
  var $=function(id){return document.getElementById(id);};
  var MM=72/25.4;
  var SZ={a4:[595.28,841.89],a3:[841.89,1190.55],a5:[419.53,595.28],letter:[612,792],legal:[612,1008],tabloid:[792,1224]};
  var file=null,count=0;
  function target(){
    var s=$('resize-size').value;
    if(s==='custom'){var w=Math.max(20,Math.min(2000,parseFloat($('resize-w').value)||210))*MM,h=Math.max(20,Math.min(2000,parseFloat($('resize-h').value)||297))*MM;return [w,h];}
    return SZ[s]||SZ.a4;
  }
  function sel(total){
    var str=$('resize-range').value.trim();
    if(!str)return {idx:Array.from({length:total},function(_,i){return i;})};
    var d=parseRangesDetailed(str,total);
    if(!d.idx.length)return {idx:[],err:'No valid pages — this PDF has '+total+' pages.'};
    return {idx:d.idx,note:d.ignored.length?' · ignored: '+d.ignored.join(', '):''};
  }
  function hex(h){var m=/^#?([0-9a-f]{6})$/i.exec(h)||[0,'ffffff'];var n=parseInt(m[1],16);return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];}
  function placeOnto(pg,e,rot,cx,cy,cw,ch,mode){
    var swap=rot===90||rot===270,ew=swap?e.height:e.width,eh=swap?e.width:e.height,sx,sy;
    if(mode==='stretch'){sx=cw/ew;sy=ch/eh;}
    else if(mode==='fill'){sx=sy=Math.max(cw/ew,ch/eh);}
    else if(mode==='none'){sx=sy=1;}
    else{sx=sy=Math.min(cw/ew,ch/eh);}
    var dw=ew*sx,dh=eh*sy,l=cx+(cw-dw)/2,b=cy+(ch-dh)/2;
    var op={xScale:swap?sy:sx,yScale:swap?sx:sy};
    if(rot===0){op.x=l;op.y=b;}
    else if(rot===90){op.x=l;op.y=b+dh;op.rotate=PDFLib.degrees(-90);}
    else if(rot===180){op.x=l+dw;op.y=b+dh;op.rotate=PDFLib.degrees(-180);}
    else{op.x=l+dw;op.y=b;op.rotate=PDFLib.degrees(-270);}
    pg.drawPage(e,op);
  }
  function update(){
    $('resize-cust').style.display=$('resize-size').value==='custom'?'':'none';
    var h=$('resize-hint'),go=$('resize-go');
    if(!file||!count){h.textContent='';h.className='hint';go.disabled=true;return;}
    var s=sel(count);
    if(s.err||!s.idx.length){h.textContent=s.err||'No pages to resize.';h.className='hint err';go.disabled=true;return;}
    var t=target();
    go.disabled=false;h.className='hint ok';
    h.textContent='Will resize '+s.idx.length+' of '+count+' page(s) to '+Math.round(t[0]/MM)+' × '+Math.round(t[1]/MM)+' mm'+($('resize-orient').value==='match'?' (orientation follows each page)':'')+(s.note||'')+(s.idx.length<count?'. Other pages are kept as they are.':'');
  }
  async function build(){
    var loaded=await robustLoadPdf(file);
    try{
      var s=sel(loaded.pageCount);
      if(!s.idx.length)throw new Error(s.err||'No pages to resize.');
      var src;
      var total=loaded.pageCount;
      if(loaded.mode==='vector'){src=loaded.doc;}
      else{var tmp=await buildPdfFromIndices(loaded,Array.from({length:total},function(_,i){return i;}),checkCompressCancel);src=await PDFLib.PDFDocument.load(tmp);}
      var out=await PDFLib.PDFDocument.create(),on=new Set(s.idx),prog=$('resize-progress');
      var flat={fields:0,drawn:0,links:0},untouched=[];
      var t=target(),orient=$('resize-orient').value,mode=$('resize-fit').value,m=Math.max(0,Math.min(50,parseFloat($('resize-margin').value)||0))*MM,bg=hex($('resize-bg').value);
      var lo=Math.min(t[0],t[1]),hi=Math.max(t[0],t[1]);
      prog.max=total;prog.value=0;
      for(var i=0;i<total;i++){
        if(window.__cancelActive&&window.__cancelActive.cancelled)throw new CancelError();
        var sp=src.getPage(i);
        if(!on.has(i)){untouched.push(i);prog.value=i+1;continue;}
        try{var fa=flattenAnnotAppearances(sp);flat.fields+=fa.fields;flat.drawn+=fa.drawn;flat.links+=fa.links;}catch(e){}
        var cb=sp.getCropBox(),rot=((sp.getRotation().angle%360)+360)%360,swap=rot===90||rot===270;
        var vw=swap?cb.height:cb.width,vh=swap?cb.width:cb.height;
        var land=orient==='landscape'?true:orient==='portrait'?false:vw>vh;
        var W=land?hi:lo,H=land?lo:hi;
        var e=(await out.embedPages([sp],[{left:cb.x,bottom:cb.y,right:cb.x+cb.width,top:cb.y+cb.height}],[[1,0,0,1,-cb.x,-cb.y]]))[0];
        var pg=out.addPage([W,H]);
        if(bg[0]<1||bg[1]<1||bg[2]<1)pg.drawRectangle({x:0,y:0,width:W,height:H,color:PDFLib.rgb(bg[0],bg[1],bg[2])});
        var mm=mode==='fill'?0:m;
        if(W-2*mm<10||H-2*mm<10)throw new Error('The margin is too large for this page size.');
        placeOnto(pg,e,rot,mm,mm,W-2*mm,H-2*mm,mode);
        prog.value=i+1;
      }
      if(untouched.length){
        var copied=await out.copyPages(src,untouched);
        copied.forEach(function(cp,k){out.insertPage(untouched[k],cp);});
      }
      /* Step 41: keep bookmarks (page numbers do not change), fillable fields on pages left alone, and title / author */
      var marks=0;
      if(loaded.mode==='vector'){
        try{var tree=readSourceOutline(src,Array.from({length:total},function(_,i){return i;}));var own=placeOutline(tree,0,0);
          var cnt=function(l){return l.reduce(function(n,it){return n+1+cnt(it.children||[]);},0);};
          if(own.length){addOutline(out,own);marks=cnt(own);}}catch(e){}
        try{var t0=src.getTitle(),a0=src.getAuthor(),s0=src.getSubject();if(t0)out.setTitle(t0);if(a0)out.setAuthor(a0);if(s0)out.setSubject(s0);}catch(e){}
      }
      var keptFields=0;try{keptFields=carryOverForms(out,0,new Set(),[]);}catch(e){}
      try{out.setCreator('PDF Controller');out.setProducer('PDF Controller');}catch(e){}
      return {bytes:await out.save({updateFieldAppearances:false}),n:s.idx.length,total:total,flat:flat,marks:marks,keptFields:keptFields};
    } finally {
      if(loaded&&loaded.mode==='raster'&&loaded.pdf){try{loaded.pdf.destroy();}catch(_){}}
    }
  }
  ['resize-size','resize-w','resize-h','resize-orient','resize-fit','resize-margin','resize-bg','resize-range'].forEach(function(id){var e=$(id);e.addEventListener('change',update);e.addEventListener('input',update);});
  var rzSeq=0;
  setupDrop('resize-drop','resize-input',async function(files){
    if(!files.length)return;
    var my=++rzSeq,l=null;
    file=files[0];count=0;$('resize-filename').textContent=file.name;$('resize-go').disabled=true;setStatus('resize-status','Reading PDF…');
    try{
      l=await robustLoadPdf(file);if(my!==rzSeq)return;
      count=l.pageCount;$('resize-filename').textContent=file.name+' — '+count+' page(s)';
      setStatus('resize-status',l.mode==='raster'?'This PDF needs compatibility mode, so pages will be rebuilt as images.':'');update();
    }catch(err){if(my!==rzSeq)return;file=null;count=0;update();setStatus('resize-status','Could not read PDF: '+friendlyError(err),'err');}
    finally{if(l&&l.mode==='raster'&&l.pdf){try{l.pdf.destroy();}catch(_){}}}
  },false,isPdfFile,'resize-status');
  withBusy($('resize-go'),'Resizing…',async function(){
    if(!file){setStatus('resize-status','Please choose a PDF first.','err');return;}
    var prog=$('resize-progress');prog.style.display='block';setStatus('resize-status','Resizing pages…');
    try{
      var r=await build(),t=target();
      setStatus('resize-status','Done — '+r.n+' page(s) resized'+(r.marks?' · '+r.marks+' bookmark'+(r.marks>1?'s':'')+' kept':'')+(r.flat.fields?' · '+r.flat.fields+' form field'+(r.flat.fields>1?'s':'')+' on resized pages kept as plain text (no longer fillable)':'')+(r.keptFields?' · '+r.keptFields+' fillable field'+(r.keptFields>1?'s':'')+' kept on pages left as they were':'')+(r.flat.links?' · '+r.flat.links+' link'+(r.flat.links>1?'s':'')+' on resized pages not kept':'')+'.','ok');
      download(r.bytes,file.name.replace(/\.pdf$/i,'')+'-resized.pdf','application/pdf','resize-status');
    }catch(err){if(err&&err.name==='CancelError')throw err;setStatus('resize-status','Error: '+friendlyError(err),'err');}
    finally{prog.style.display='none';}
  });
})();

})();
