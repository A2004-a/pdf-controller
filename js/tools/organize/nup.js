/* Tool: N-up & Booklet */
(function(){
if(window.__pdfcMissing) return;
/* Step 12: N-up & Booklet (several pages on one sheet, or a folded booklet) */
(function(){
  var $=function(id){return document.getElementById(id);};
  var MM=72/25.4;
  var SIZES={a4:[595.28,841.89],letter:[612,792],a3:[841.89,1190.55],a5:[419.53,595.28],legal:[612,1008]};
  var file=null,count=0,pageDims=null;   /* Step 41: real page sizes, so the hint and preview match what is built */
  function gridFor(n,landscape){
    var p={2:[1,2],4:[2,2],6:[2,3],9:[3,3],16:[4,4]}[n]||[2,2];
    return landscape?[p[1],p[0]]:p.slice();
  }
  /* page order on each sheet: returns an array of sheets, each a list of page positions (-1 = empty cell) */
  function nupSheets(total,cols,rows,order){
    var per=cols*rows,out=[];
    for(var s=0;s<total;s+=per){
      var cells=[];
      for(var r=0;r<rows;r++)for(var c=0;c<cols;c++){
        var off=order==='cols'?c*rows+r:r*cols+c;
        cells.push(s+off<total?s+off:-1);
      }
      out.push(cells);
    }
    return out;
  }
  /* saddle-stitch imposition: pages padded to a multiple of 4; every side holds a left and a right page */
  function bookletSheets(total,rtl){
    var m=Math.max(4,Math.ceil(total/4)*4),sides=[];
    function v(i){return i<total?i:-1;}
    for(var s=0;s<m/4;s++){
      var f=[v(m-1-2*s),v(2*s)],b=[v(2*s+1),v(m-2-2*s)];
      if(rtl){f.reverse();b.reverse();}
      sides.push(f);sides.push(b);
    }
    return {sides:sides,padded:m};
  }
  function opts(){
    var n=parseInt($('nup-n').value,10)||4;
    return {mode:$('nup-mode').value,n:n,bind:$('nup-bind').value,size:$('nup-size').value,orient:$('nup-orient').value,
      order:$('nup-order').value,margin:Math.max(0,Math.min(50,parseFloat($('nup-margin').value)||0))*MM,
      gap:Math.max(0,Math.min(30,parseFloat($('nup-gap').value)||0))*MM,border:$('nup-border').checked};
  }
  function selection(total){
    var str=$('nup-range').value.trim();
    if(!str)return {idx:Array.from({length:total},function(_,i){return i;})};
    var det=parseRangesDetailed(str,total);
    if(!det.idx.length)return {idx:[],err:'No valid pages — this PDF has '+total+' pages.'};
    return {idx:det.idx,note:det.ignored.length?' · ignored: '+det.ignored.join(', '):''};
  }
  /* sheet size in points [W,H]; ew/eh = size of the first used page as it appears (rotation applied) */
  function sheetSize(o,ew,eh){
    var base=o.size==='same'?[ew,eh]:SIZES[o.size]||SIZES.a4;
    var lo=Math.min(base[0],base[1]),hi=Math.max(base[0],base[1]),land;
    if(o.mode==='booklet'){
      if(o.size==='same')return [ew*2,eh];
      return [hi,lo];
    }
    if(o.orient==='landscape')land=true;
    else if(o.orient==='portrait')land=false;
    else{var firstPortrait=eh>=ew,wide=(o.n===2||o.n===6);land=wide?firstPortrait:!firstPortrait;}
    return land?[hi,lo]:[lo,hi];
  }
  function layoutFor(o,W,H){
    if(o.mode==='booklet')return [2,1];
    return gridFor(o.n,W>H);
  }
  function drawCell(pg,e,rot,cx,cy,cw,ch,border){
    var swap=rot===90||rot===270,ew=swap?e.height:e.width,eh=swap?e.width:e.height;
    var s=Math.min(cw/ew,ch/eh),dw=ew*s,dh=eh*s,l=cx+(cw-dw)/2,b=cy+(ch-dh)/2;
    var op={xScale:s,yScale:s};
    if(rot===0){op.x=l;op.y=b;}
    else if(rot===90){op.x=l;op.y=b+dh;op.rotate=PDFLib.degrees(-90);}
    else if(rot===180){op.x=l+dw;op.y=b+dh;op.rotate=PDFLib.degrees(-180);}
    else{op.x=l+dw;op.y=b;op.rotate=PDFLib.degrees(-270);}
    pg.drawPage(e,op);
    if(border)pg.drawRectangle({x:l,y:b,width:dw,height:dh,borderColor:PDFLib.rgb(.55,.55,.55),borderWidth:.6});
  }
  function planFor(total,o,W,H){
    if(o.mode==='booklet'){var bk=bookletSheets(total,o.bind==='rtl');return {sheets:bk.sides,cols:2,rows:1,padded:bk.padded};}
    var g=layoutFor(o,W,H);return {sheets:nupSheets(total,g[0],g[1],o.order),cols:g[0],rows:g[1]};
  }
  function preview(plan,o,W,H){
    var box=$('nup-prev');box.textContent='';
    if(!plan)return;
    var show=plan.sheets.slice(0,o.mode==='booklet'?4:2);
    show.forEach(function(cells,si){
      var d=document.createElement('div');
      d.className='nup-sheet '+(W>H?'wide':'tall');
      d.style.gridTemplateColumns='repeat('+plan.cols+',1fr)';d.style.gridTemplateRows='repeat('+plan.rows+',1fr)';
      cells.forEach(function(p){var c=document.createElement('div');c.className='nup-cell'+(p<0?' blank':'');c.textContent=p<0?'blank':String(plan.map?plan.map[p]+1:p+1);d.appendChild(c);});
      d.title=o.mode==='booklet'?('Side '+(si+1)+(si%2?' (back)':' (front)')):('Sheet '+(si+1));
      box.appendChild(d);
    });
    if(plan.sheets.length>show.length){var cap=document.createElement('div');cap.className='nup-cap';cap.textContent='…and '+(plan.sheets.length-show.length)+' more';box.appendChild(cap);}
  }
  function update(){
    var o=opts(),bk=o.mode==='booklet';
    $('nup-nrow').style.display=bk?'none':'';$('nup-brow').style.display=bk?'':'none';
    $('nup-orow').style.display=bk?'none':'';$('nup-drow').style.display=bk?'none':'';
    var hint=$('nup-hint'),go=$('nup-go');
    if(!file||!count){hint.textContent='';hint.className='hint';go.disabled=true;preview(null);return;}
    var sel=selection(count);
    if(sel.err||!sel.idx.length){hint.textContent=sel.err||'No pages to use.';hint.className='hint err';go.disabled=true;preview(null);return;}
    var total=sel.idx.length,W=595.28,H=841.89;
    var fd=(pageDims&&pageDims[sel.idx[0]])||[595.28,841.89];
    var s=sheetSize(o,fd[0],fd[1]);W=s[0];H=s[1];
    var plan=planFor(total,o,W,H);plan.map=sel.idx;
    go.disabled=false;
    if(bk){
      var pad=plan.padded-total;
      hint.textContent=total+' page(s) → '+plan.sheets.length/2+' sheet(s), '+plan.sheets.length+' printed sides'+(pad?' (+'+pad+' blank page'+(pad>1?'s':'')+' to fill the last sheet)':'')+'. Print double-sided, flip on the short edge, then fold.'+(sel.note||'');
    }else{
      hint.textContent=total+' page(s) → '+plan.sheets.length+' sheet(s), '+o.n+' per sheet ('+plan.cols+'×'+plan.rows+')'+(sel.note||'');
    }
    hint.className='hint ok';
    preview(plan,o,W,H);
  }
  async function build(){
    var o=opts(),loaded=await robustLoadPdf(file);
    try{
      var sel=selection(loaded.pageCount);
      if(!sel.idx.length)throw new Error(sel.err||'No pages to use.');
      var srcDoc,map;
      if(loaded.mode==='vector'){srcDoc=loaded.doc;map=sel.idx;}
      else{var tmp=await buildPdfFromIndices(loaded,sel.idx,checkCompressCancel);srcDoc=await PDFLib.PDFDocument.load(tmp);map=sel.idx.map(function(_,i){return i;});}
      var total=sel.idx.length,prog=$('nup-progress');
      var out=await PDFLib.PDFDocument.create();
      /* embed with the visible (crop) box, moved to the origin, so offset boxes land in the right place */
      var pages=map.map(function(i){return srcDoc.getPage(i);});
      pages.forEach(function(pg){try{flattenAnnotAppearances(pg);}catch(e){}});   /* Step 41: keep the look of filled form fields and stamps */
      var boxes=[],mats=[];
      pages.forEach(function(p){var cb=p.getCropBox();boxes.push({left:cb.x,bottom:cb.y,right:cb.x+cb.width,top:cb.y+cb.height});mats.push([1,0,0,1,-cb.x,-cb.y]);});
      /* sheet size depends on the first page's look, so work out the plan after embedding the first one */
      var rots=pages.map(function(p){return ((p.getRotation().angle%360)+360)%360;});
      var firstW=boxes[0].right-boxes[0].left,firstH=boxes[0].top-boxes[0].bottom;
      if(rots[0]===90||rots[0]===270){var t=firstW;firstW=firstH;firstH=t;}
      var sz=sheetSize(o,firstW,firstH),W=sz[0],H=sz[1];
      var plan=planFor(total,o,W,H);
      var used={};plan.sheets.forEach(function(c){c.forEach(function(p){if(p>=0)used[p]=1;});});
      var upos=Object.keys(used).map(Number).sort(function(a,b){return a-b;});
      var emb=await out.embedPages(upos.map(function(p){return pages[p];}),upos.map(function(p){return boxes[p];}),upos.map(function(p){return mats[p];}));
      var E={};upos.forEach(function(p,i){E[p]=emb[i];});
      prog.max=plan.sheets.length;prog.value=0;
      var gx=plan.cols,gy=plan.rows,m=o.margin,g=o.gap;
      var cw=(W-2*m-(gx-1)*g)/gx,ch=(H-2*m-(gy-1)*g)/gy;
      if(cw<10||ch<10)throw new Error('Margin and gap are too large for this sheet. Lower them.');
      for(var si=0;si<plan.sheets.length;si++){
        if(window.__cancelActive&&window.__cancelActive.cancelled)throw new CancelError();
        var pg=out.addPage([W,H]),cells=plan.sheets[si];
        for(var k=0;k<cells.length;k++){
          var p=cells[k];if(p<0)continue;
          var c=k%gx,r=Math.floor(k/gx);
          var cx=m+c*(cw+g),cy=H-m-(r+1)*ch-r*g;
          drawCell(pg,E[p],rots[p],cx,cy,cw,ch,o.border);
        }
        prog.value=si+1;
      }
      var bytes=await out.save();
      return {bytes:bytes,sheets:plan.sheets.length,total:total,padded:plan.padded,mode:o.mode,n:o.n};
    } finally {
      if(loaded&&loaded.mode==='raster'&&loaded.pdf){try{loaded.pdf.destroy();}catch(_){}}
    }
  }
  ['nup-mode','nup-n','nup-bind','nup-size','nup-orient','nup-order','nup-margin','nup-gap','nup-border','nup-range'].forEach(function(id){
    var e=$(id);e.addEventListener('change',update);e.addEventListener('input',update);
  });
  var nupSeq=0;
  setupDrop('nup-drop','nup-input',async function(files){
    if(!files.length)return;
    var my=++nupSeq,loaded=null;
    file=files[0];count=0;pageDims=null;$('nup-filename').textContent=file.name;$('nup-go').disabled=true;
    setStatus('nup-status','Reading PDF…');
    try{
      loaded=await robustLoadPdf(file);if(my!==nupSeq)return;
      count=loaded.pageCount;
      if(loaded.mode==='vector'){try{pageDims=loaded.doc.getPages().map(function(pg){var cb=pg.getCropBox(),r=((pg.getRotation().angle%360)+360)%360;return (r===90||r===270)?[cb.height,cb.width]:[cb.width,cb.height];});}catch(e){pageDims=null;}}
      $('nup-filename').textContent=file.name+' — '+count+' page(s)';
      setStatus('nup-status',loaded.mode==='raster'?'This PDF needs compatibility mode, so pages will be rebuilt as images.':'');
      update();
    }catch(err){if(my!==nupSeq)return;file=null;count=0;pageDims=null;update();setStatus('nup-status','Could not read PDF: '+friendlyError(err),'err');}
    finally{if(loaded&&loaded.mode==='raster'&&loaded.pdf){try{loaded.pdf.destroy();}catch(_){}}}
  },false,isPdfFile,'nup-status');
  withBusy($('nup-go'),'Creating…',async function(){
    if(!file){setStatus('nup-status','Please choose a PDF first.','err');return;}
    var prog=$('nup-progress');prog.style.display='block';setStatus('nup-status','Arranging pages…');
    try{
      var r=await build();
      var base=file.name.replace(/\.pdf$/i,'');
      setStatus('nup-status','Done — '+r.total+' page(s) on '+r.sheets+(r.mode==='booklet'?' side(s).':' sheet(s).'),'ok');
      download(r.bytes,base+(r.mode==='booklet'?'-booklet.pdf':'-'+r.n+'up.pdf'),'application/pdf','nup-status');
    }catch(err){
      if(err&&err.name==='CancelError')throw err;
      setStatus('nup-status','Error: '+friendlyError(err),'err');
    }finally{prog.style.display='none';}
  });
  window.__nup={nupSheets:nupSheets,bookletSheets:bookletSheets,gridFor:gridFor,sheetSize:sheetSize};
})();

})();
