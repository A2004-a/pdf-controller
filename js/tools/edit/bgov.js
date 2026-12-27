/* Tool: Background & Overlay */
(function(){
if(window.__pdfcMissing) return;
/* Step 14: Background & Overlay */
(function(){
  var $=function(id){return document.getElementById(id);};
  var file=null,count=0,second=null,loadSeq=0;
  function visBox(p){
    var mb=p.getMediaBox(),cb=p.getCropBox();
    var x0=Math.max(mb.x,cb.x),y0=Math.max(mb.y,cb.y),x1=Math.min(mb.x+mb.width,cb.x+cb.width),y1=Math.min(mb.y+mb.height,cb.y+cb.height);
    return (x1-x0>1&&y1-y0>1)?{x:x0,y:y0,width:x1-x0,height:y1-y0}:mb;
  }
  function normRot(p){var r=((Math.round((p.getRotation().angle||0)/90)*90)%360+360)%360;return r===360?0:r;}
  function hex(h){var m=/^#?([0-9a-f]{6})$/i.exec(h)||[0,'ffffff'];var n=parseInt(m[1],16);return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];}
  function sel(total){
    var str=$('bgov-range').value.trim();
    if(!str)return {idx:Array.from({length:total},function(_,i){return i;})};
    var d=parseRangesDetailed(str,total);
    if(!d.idx.length)return {idx:[],err:'No valid pages — this PDF has '+total+' pages.'};
    return {idx:d.idx,note:d.ignored.length?' · ignored: '+d.ignored.join(', '):''};
  }
  function secKind(){
    if(!second)return null;
    return (second.type==='application/pdf'||/\.pdf$/i.test(second.name))?'pdf':'image';
  }
  function update(){
    var mode=$('bgov-mode').value;
    $('bgov-colrow').style.display=mode==='color'?'':'none';
    $('bgov-filerow').style.display=mode==='color'?'none':'';
    $('bgov-secname').style.display=mode==='color'?'none':'';
    $('bgov-optrow').style.display=mode==='color'?'none':'';
    $('bgov-posrow').style.display=mode==='pdf'?'':'none';
    $('bgov-pgrow').style.display=mode==='pdf'?'':'none';
    $('bgov-second').accept=mode==='pdf'?'application/pdf':'image/png,image/jpeg,image/webp';
    $('bgov-secl').textContent=mode==='pdf'?'Second PDF':'Picture';
    var h=$('bgov-hint'),go=$('bgov-go');
    if(!file||!count){h.textContent='';h.className='hint';go.disabled=true;return;}
    var s=sel(count);
    if(s.err||!s.idx.length){h.textContent=s.err||'No pages.';h.className='hint err';go.disabled=true;return;}
    if(mode!=='color'&&!second){h.textContent=mode==='pdf'?'Choose the second PDF.':'Choose a picture.';h.className='hint';go.disabled=true;return;}
    if(mode!=='color'&&secKind()!==mode){h.textContent=mode==='pdf'?'Choose a PDF file for the second PDF.':'Choose a PNG, JPG or WebP picture.';h.className='hint err';go.disabled=true;return;}
    go.disabled=false;h.className='hint ok';
    h.textContent='Will add the '+(mode==='color'?'colour':mode==='image'?'picture':'second PDF')+' to '+s.idx.length+' of '+count+' page(s)'+(s.note||'');
  }
  /* draw something of size ow x oh so it looks upright and fitted inside the page as the viewer sees it (page /Rotate = rot) */
  function placeUpright(draw,ow,oh,W,H,rot,fit){
    var swap=rot===90||rot===270,vw=swap?H:W,vh=swap?W:H,sx,sy;
    if(fit==='stretch'){sx=vw/ow;sy=vh/oh;}
    else if(fit==='cover'){sx=sy=Math.max(vw/ow,vh/oh);}
    else{sx=sy=Math.min(vw/ow,vh/oh);}
    var dw=ow*sx,dh=oh*sy,l=(vw-dw)/2,b=(vh-dh)/2,x,y,r=null;
    if(rot===0){x=l;y=b;}
    else if(rot===90){x=W-b;y=l;r=PDFLib.degrees(90);}
    else if(rot===180){x=W-l;y=H-b;r=PDFLib.degrees(180);}
    else{x=b;y=H-l;r=PDFLib.degrees(-90);}
    draw(x,y,sx,sy,r);
  }
  async function toPngBytes(f){
    var bmp=await createImageBitmap(f),c=document.createElement('canvas');
    try{
      c.width=bmp.width;c.height=bmp.height;
      c.getContext('2d').drawImage(bmp,0,0);
      var blob=await new Promise(function(res){c.toBlob(res,'image/png');});
      if(!blob)throw new Error('Could not convert the picture to PNG.');
      return new Uint8Array(await blob.arrayBuffer());
    }finally{c.width=c.height=0;if(bmp&&bmp.close)try{bmp.close();}catch(_){}}
  }
  async function embedImage(out,f){
    var u=new Uint8Array(await f.arrayBuffer());
    if(u[0]===0x89&&u[1]===0x50)return out.embedPng(u);
    if(u[0]===0xFF&&u[1]===0xD8)return out.embedJpg(u);
    return out.embedPng(await toPngBytes(f));
  }
  async function build(){
    var loaded=await robustLoadPdf(file),s=sel(loaded.pageCount),src=null;
    try{
      if(!s.idx.length)throw new Error(s.err||'No pages.');
      var total=loaded.pageCount;
      if(loaded.mode==='vector')src=loaded.doc;
      else src=await PDFLib.PDFDocument.load(await buildPdfFromIndices(loaded,Array.from({length:total},function(_,i){return i;}),undefined,checkCompressCancel));
    }finally{if(loaded&&loaded.pdf)try{loaded.pdf.destroy();}catch(_){}}
    /* The background is drawn on the pages themselves, so form fields, links, comments, bookmarks and document details all stay */
    var out=src,on=new Set(s.idx),prog=$('bgov-progress'),L=PDFLib;
    var mode=$('bgov-mode').value,fit=$('bgov-fit').value,pos=mode==='pdf'?$('bgov-pos').value:'under';
    var rawOp=parseFloat($('bgov-op').value);
    var op=Math.max(5,Math.min(100,isNaN(rawOp)?100:rawOp))/100,col=hex($('bgov-color').value);
    var img=null,ovDoc=null,ovPages=null;
    if(mode==='image'){if(!second||secKind()!=='image')throw new Error('Choose a picture first.');img=await embedImage(out,second);}
    if(mode==='pdf'){
      if(!second||secKind()!=='pdf')throw new Error('Choose the second PDF first.');
      ovDoc=await loadEditable(await second.arrayBuffer());
      if(!ovDoc.getPageCount())throw new Error('The second PDF has no pages.');
    }
    var ovCache={};
    async function ovEmbed(k){
      if(ovCache[k])return ovCache[k];
      var p=ovDoc.getPage(k),cb=visBox(p);
      try{flattenAnnotAppearances(p);}catch(_){}   /* filled-in fields and stamps of the second PDF are part of its look */
      var rot=normRot(p);
      var e=(await out.embedPages([p],[{left:cb.x,bottom:cb.y,right:cb.x+cb.width,top:cb.y+cb.height}],[[1,0,0,1,-cb.x,-cb.y]]))[0];
      return ovCache[k]={e:e,rot:rot};
    }
    prog.max=total;prog.value=0;
    for(var i=0;i<total;i++){
      if(window.__cancelActive&&window.__cancelActive.cancelled)throw new CancelError();
      if(!on.has(i)){prog.value=i+1;continue;}
      var pg=out.getPage(i),cb=visBox(pg),rot=normRot(pg),W=cb.width,H=cb.height;
      /* pages may share one content list: give this page its own before adding to it */
      var list=pg.node.Contents();if(list instanceof L.PDFArray)pg.node.set(L.PDFName.of('Contents'),out.context.obj(list.asArray().slice()));
      var ov=null;
      if(mode==='pdf'){var k=$('bgov-pgmode').value==='same'?Math.min(i,ovDoc.getPageCount()-1):0;ov=await ovEmbed(k);}
      function drawOverlay(){
        /* overlay page that itself has /Rotate is shown upright: swap its size */
        var swp=ov.rot===90||ov.rot===270,ow=swp?ov.e.height:ov.e.width,oh=swp?ov.e.width:ov.e.height;
        if(ov.rot!==0)return placeRotatedOverlay(pg,ov,W,H,rot,fit,op);
        placeUpright(function(x,y,sx,sy,r){var o={x:x,y:y,xScale:sx,yScale:sy,opacity:op};if(r)o.rotate=r;pg.drawPage(ov.e,o);},ow,oh,W,H,rot,fit);
      }
      pg.pushOperators(L.pushGraphicsState(),L.concatTransformationMatrix(1,0,0,1,cb.x,cb.y));
      if(mode==='color')pg.drawRectangle({x:0,y:0,width:W,height:H,color:PDFLib.rgb(col[0],col[1],col[2])});
      if(mode==='image')placeUpright(function(x,y,sx,sy,r){var o={x:x,y:y,width:img.width*sx,height:img.height*sy,opacity:op};if(r)o.rotate=r;pg.drawImage(img,o);},img.width,img.height,W,H,rot,fit);
      if(mode==='pdf')drawOverlay();
      pg.pushOperators(L.popGraphicsState());
      if(pos==='under'){var all=pg.node.Contents();if(all&&all.size()>1){var mine=all.get(all.size()-1);all.remove(all.size()-1);all.insert(0,mine);}}
      prog.value=i+1;
    }
    return {bytes:await out.save({updateFieldAppearances:false}),n:s.idx.length};
  }
  /* overlay pages that carry their own /Rotate: rasterising is avoided by combining the two rotations */
  function placeRotatedOverlay(pg,ov,W,H,rot,fit,op){
    var net=((rot-ov.rot)%360+360)%360;   /* rotation the overlay needs relative to the page's viewing rotation */
    var e=ov.e,swp=ov.rot===90||ov.rot===270,ow=swp?e.height:e.width,oh=swp?e.width:e.height;
    var swapV=rot===90||rot===270,vw=swapV?H:W,vh=swapV?W:H,sx,sy;
    if(fit==='stretch'){sx=vw/ow;sy=vh/oh;}else if(fit==='cover'){sx=sy=Math.max(vw/ow,vh/oh);}else{sx=sy=Math.min(vw/ow,vh/oh);}
    var dw=ow*sx,dh=oh*sy,l=(vw-dw)/2,b=(vh-dh)/2;
    /* map the upright view rectangle to native page coordinates, then rotate the overlay by (rot_view_inverse + its own rotation) */
    var bx,by;
    if(rot===0){bx=l;by=b;}else if(rot===90){bx=W-b;by=l;}else if(rot===180){bx=W-l;by=H-b;}else{bx=b;by=H-l;}
    /* angle (CCW degrees) to apply to the overlay's native content so it looks upright in the viewer */
    var ccw=(rot-ov.rot+360)%360;
    var a=ccw*Math.PI/180,w=e.width*(swp?sy:sx),h=e.height*(swp?sx:sy);
    /* origin shift: the rotated native rectangle must have its bounding box's corner at the target point */
    var cs=Math.cos(a),sn=Math.sin(a),xs=[0,w*cs,-h*sn,w*cs-h*sn],ys=[0,w*sn,h*cs,w*sn+h*cs];
    var minX=Math.min.apply(null,xs),minY=Math.min.apply(null,ys);
    var tx,ty;
    /* target bounding box in native coords */
    if(rot===0){tx=bx;ty=by;}else if(rot===90){tx=bx-dh;ty=by;}else if(rot===180){tx=bx-dw;ty=by-dh;}else{tx=bx;ty=by-dw;}
    pg.drawPage(e,{x:tx-minX,y:ty-minY,xScale:swp?sy:sx,yScale:swp?sx:sy,rotate:PDFLib.degrees(ccw),opacity:op});
  }
  ['bgov-mode','bgov-color','bgov-fit','bgov-pos','bgov-op','bgov-pgmode','bgov-range'].forEach(function(id){var e=$(id);e.addEventListener('change',update);e.addEventListener('input',update);});
  $('bgov-second').addEventListener('change',function(){
    second=this.files&&this.files[0]||null;
    $('bgov-secname').textContent=second?second.name:'';update();
  });
  setupDrop('bgov-drop','bgov-input',async function(files){
    if(!files.length)return;
    var seq=++loadSeq,f=files[0],l=null;
    file=f;count=0;$('bgov-filename').textContent=f.name;$('bgov-go').disabled=true;setStatus('bgov-status','Reading PDF…');
    try{l=await robustLoadPdf(f);if(seq!==loadSeq)return;count=l.pageCount;$('bgov-filename').textContent=f.name+' — '+count+' page(s)';
      setStatus('bgov-status',l.mode==='raster'?'This PDF needs compatibility mode, so pages will be rebuilt as images.':'');update();}
    catch(err){if(seq!==loadSeq)return;file=null;count=0;$('bgov-filename').textContent='';update();setStatus('bgov-status','Could not read PDF: '+friendlyError(err),'err');}
    finally{if(l&&l.pdf)try{l.pdf.destroy();}catch(_){}}
  },false,isPdfFile,'bgov-status');
  withBusy($('bgov-go'),'Applying…',async function(){
    if(!file){setStatus('bgov-status','Please choose a PDF first.','err');return;}
    var curFile=file;
    var prog=$('bgov-progress');prog.style.display='block';setStatus('bgov-status','Adding to pages…');
    try{
      var r=await build();
      setStatus('bgov-status','Done — added to '+r.n+' page(s).','ok');
      download(r.bytes,curFile.name.replace(/\.pdf$/i,'')+'-background.pdf','application/pdf','bgov-status');
    }catch(err){if(err&&err.name==='CancelError')throw err;setStatus('bgov-status','Error: '+friendlyError(err),'err');}
    finally{prog.style.display='none';}
  });
})();

})();
