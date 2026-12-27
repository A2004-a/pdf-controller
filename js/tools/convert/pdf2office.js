/* Tool: PDF -> Excel / CSV / PowerPoint */
(function(){
if(window.__pdfcMissing) return;
// ===== Step 7: PDF -> Excel / CSV / PowerPoint =====
(function(){
  const $=id=>document.getElementById(id); let file=null,pdf=null;
  const colName=i=>{let n='';i++;while(i>0){const m=(i-1)%26;n=String.fromCharCode(65+m)+n;i=Math.floor((i-1)/26);}return n;};

  async function pageRows(page){
    const vp=page.getViewport({scale:1}), tc=await page.getTextContent();
    const its=tc.items.filter(i=>i.str&&i.str.trim()).map(i=>{
      const m=pdfjsLib.Util.transform(vp.transform,i.transform);
      return {s:i.str,x:m[4],y:vp.height-m[5],w:i.width,h:Math.hypot(m[2],m[3])||i.height||10};
    });
    its.sort((a,b)=>b.y-a.y||a.x-b.x);
    const rows=[];
    its.forEach(it=>{ const r=rows[rows.length-1]; if(r&&Math.abs(r.y-it.y)<Math.max(2,it.h*0.5)) r.its.push(it); else rows.push({y:it.y,its:[it]}); });
    const cellRows=rows.map(r=>{
      r.its.sort((a,b)=>a.x-b.x); const cells=[];
      r.its.forEach(it=>{ const c=cells[cells.length-1];
        if(c&&it.x-c.end<=it.h*0.8){ c.s+=(it.x-c.end>it.h*0.12&&!/\s$/.test(c.s)&&!/^\s/.test(it.s)?' ':'')+it.s; c.end=it.x+it.w; }
        else cells.push({s:it.s,x:it.x,end:it.x+it.w}); });
      return cells; });
    // column anchors supported by >=2 rows
    const xs=[].concat(...cellRows.map(c=>c.map(k=>k.x))).sort((a,b)=>a-b), cl=[];
    xs.forEach(x=>{ const c=cl[cl.length-1]; if(c&&x-c.max<=8){c.sum+=x;c.n++;c.max=x;} else cl.push({sum:x,n:1,max:x}); });
    let anchors=cl.filter(c=>c.n>=2).map(c=>c.sum/c.n); if(!anchors.length) anchors=cl.map(c=>c.sum/c.n);
    return cellRows.map((cells,n)=>{ const row=new Array(anchors.length).fill('');
      row.y=rows[n].y; row.h=Math.max(...rows[n].its.map(i=>i.h));
      cells.forEach(k=>{ let j=0; for(let a=0;a<anchors.length;a++){ if(anchors[a]<=k.x+8) j=a; else break; }
        row[j]=row[j]?row[j]+' '+k.s.trim():k.s.trim(); }); return row; });
  }

  /* Step 65: put text that wrapped inside a cell back into that cell. Deliberately careful - a line joins the row above only if
     (1) it is close to the line above (normal line spacing) AND clearly closer than this page's usual space between rows,
     (2) the row above has at least 2 filled cells, and
     (3) the line fills fewer cells, all in columns that row already uses.
     Evenly spaced tables and ordinary paragraphs are left alone. */
  function joinWrapped(rows){
    const gaps=rows.slice(1).map((r,i)=>rows[i].y-r.y).sort((a,b)=>a-b), wide=gaps.length?gaps[Math.floor((gaps.length-1)*0.75)]:0;
    const out=[]; let base=null, lastY=0, joined=0;
    rows.forEach(r=>{
      const used=r.map((v,i)=>v?i:-1).filter(i=>i>=0), gap=lastY-r.y;
      if(base&&used.length&&gap>0&&gap<=r.h*1.35&&gap<=wide*0.75){
        const have=base.filter(Boolean).length;
        if(have>=2&&used.length<have&&used.every(i=>base[i])){ used.forEach(i=>{ base[i]+=' '+r[i]; }); lastY=r.y; joined++; return; }
      }
      base=r.slice(); out.push(base); lastY=r.y;
    });
    out.joined=joined; return out;
  }

  /* Step 63: what should this cell be in Excel? Returns {v, s: style} for a number, or null to keep it as text.
     More than 15 digits stays text, because Excel would silently change the last ones. */
  function numVal(raw,smart){
    const t=String(raw).trim(), ok=x=>x.replace(/\D/g,'').replace(/^0+/,'').length<=15;
    if(/^-?(0|[1-9]\d*)(\.\d+)?$/.test(t)) return ok(t)?{v:t,s:0}:null;
    if(!smart) return null;
    let m=/^(-?(?:0|[1-9]\d*)(?:\.(\d{1,2}))?)\s?%$/.exec(t);
    if(m) return ok(m[1])?{v:String(+(Number(m[1])/100).toFixed(12)),s:m[2]?4:3}:null;
    let neg=false, u=t; const par=/^\((.+)\)$/.exec(u);
    if(par){ u=par[1]; neg=true; if(!/[,.]/.test(u)) return null; }   /* "(1)" is usually a footnote, not minus one */
    m=/^(-?)((?:[1-9]\d{0,2}(?:,\d{3})+)|(?:[1-9]\d?(?:,\d{2})*,\d{3})|(?:0|[1-9]\d*))(\.\d+)?$/.exec(u);
    if(!m||(neg&&m[1])||!ok(u)) return null;
    const val=(neg?'-':m[1])+m[2].replace(/,/g,'')+(m[3]||''), dp=m[3]?m[3].length-1:0;
    return {v:val,s:dp===0?1:dp===2?2:0};
  }

  function colWidths(rows){
    const w=[]; rows.forEach(r=>r.forEach((v,i)=>{ w[i]=Math.max(w[i]||8,Math.min(60,String(v).length+2)); }));
    return w.length?'<cols>'+Array.from(w,(x,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+(x||8)+'" customWidth="1"/>').join('')+'</cols>':'';
  }
  function xlsx(sheets,smart){
    const z=new JSZip(), esc=s=>escapeXml(String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF]/g,''));
    z.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>');
    z.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    z.file('xl/workbook.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+sheets.map((sh,i)=>'<sheet name="'+esc(sh.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>');
    z.file('xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId'+(sheets.length+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    z.file('xl/styles.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf xfId="0"/>'+[3,4,9,10].map(n=>'<xf numFmtId="'+n+'" xfId="0" applyNumberFormat="1"/>').join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
    sheets.forEach((sh,i)=>{
      const rows=sh.rows.map((r,ri)=>'<row r="'+(ri+1)+'">'+r.map((v,ci)=>{ if(v==='') return ''; const ref=colName(ci)+(ri+1);
        const nv=numVal(v,smart); return nv?'<c r="'+ref+'"'+(nv.s?' s="'+nv.s+'"':'')+'><v>'+nv.v+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>'; }).join('')+'</row>').join('');
      z.file('xl/worksheets/sheet'+(i+1)+'.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+colWidths(sh.rows)+'<sheetData>'+rows+'</sheetData></worksheet>');
    });
    return z.generateAsync({type:'uint8array',compression:'DEFLATE'});
  }

  const NS='xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const HDR='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  const GRP='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>';
  const fills=n=>'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(n);
  function theme(){
    const ac=['4F81BD','C0504D','9BBB59','8064A2','4BACC6','F79646'].map((c,i)=>'<a:accent'+(i+1)+'><a:srgbClr val="'+c+'"/></a:accent'+(i+1)+'>').join('');
    const f='<a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/>';
    return HDR+'<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F497D"/></a:dk2><a:lt2><a:srgbClr val="EEECE1"/></a:lt2>'+ac+'<a:hlink><a:srgbClr val="0000FF"/></a:hlink><a:folHlink><a:srgbClr val="800080"/></a:folHlink></a:clrScheme><a:fontScheme name="Office"><a:majorFont>'+f+'</a:majorFont><a:minorFont>'+f+'</a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst>'+fills(3)+'</a:fillStyleLst><a:lnStyleLst>'+'<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>'.repeat(3)+'</a:lnStyleLst><a:effectStyleLst>'+'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)+'</a:effectStyleLst><a:bgFillStyleLst>'+fills(3)+'</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
  }
  async function pptx(slides,cx,cy){ // slides: {img?:Uint8Array, lines?:string[]}
    const z=new JSZip(), n=slides.length, hasImg=slides.some(s=>s.img);
    z.file('[Content_Types].xml',HDR+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+(hasImg?'<Default Extension="jpeg" ContentType="image/jpeg"/>':'')+'<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'+slides.map((_,i)=>'<Override PartName="/ppt/slides/slide'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>').join('')+'</Types>');
    z.file('_rels/.rels',HDR+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+REL+'officeDocument" Target="ppt/presentation.xml"/></Relationships>');
    z.file('ppt/presentation.xml',HDR+'<p:presentation '+NS+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+slides.map((_,i)=>'<p:sldId id="'+(256+i)+'" r:id="rId'+(i+3)+'"/>').join('')+'</p:sldIdLst><p:sldSz cx="'+cx+'" cy="'+cy+'"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>');
    z.file('ppt/_rels/presentation.xml.rels',HDR+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+REL+'slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="'+REL+'theme" Target="theme/theme1.xml"/>'+slides.map((_,i)=>'<Relationship Id="rId'+(i+3)+'" Type="'+REL+'slide" Target="slides/slide'+(i+1)+'.xml"/>').join('')+'</Relationships>');
    z.file('ppt/theme/theme1.xml',theme());
    z.file('ppt/slideMasters/slideMaster1.xml',HDR+'<p:sldMaster '+NS+'><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>'+GRP+'</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>');
    z.file('ppt/slideMasters/_rels/slideMaster1.xml.rels',HDR+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+REL+'slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="'+REL+'theme" Target="../theme/theme1.xml"/></Relationships>');
    z.file('ppt/slideLayouts/slideLayout1.xml',HDR+'<p:sldLayout '+NS+' type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>'+GRP+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>');
    z.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels',HDR+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+REL+'slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>');
    const base=Math.round(cx/12700/595*14*100);
    slides.forEach((sl,i)=>{
      let body;
      if(sl.img){
        z.file('ppt/media/image'+(i+1)+'.jpeg',sl.img);
        body='<p:pic><p:nvPicPr><p:cNvPr id="2" name="Page '+(i+1)+'"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
      } else {
        const paras=(sl.lines.length?sl.lines:['(no text on this page)']).map((t,k)=>'<a:p><a:r><a:rPr lang="en-US" sz="'+(k===0?Math.round(base*1.6):base)+'"'+(k===0?' b="1"':'')+' dirty="0"/><a:t>'+escapeXml(t)+'</a:t></a:r></a:p>').join('');
        body='<p:sp><p:nvSpPr><p:cNvPr id="2" name="Text"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="'+Math.round(cx*.05)+'" y="'+Math.round(cy*.05)+'"/><a:ext cx="'+Math.round(cx*.9)+'" cy="'+Math.round(cy*.9)+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square"><a:normAutofit/></a:bodyPr><a:lstStyle/>'+paras+'</p:txBody></p:sp>';
      }
      z.file('ppt/slides/slide'+(i+1)+'.xml',HDR+'<p:sld '+NS+'><p:cSld><p:spTree>'+GRP+body+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>');
      z.file('ppt/slides/_rels/slide'+(i+1)+'.xml.rels',HDR+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+REL+'slideLayout" Target="../slideLayouts/slideLayout1.xml"/>'+(sl.img?'<Relationship Id="rId2" Type="'+REL+'image" Target="../media/image'+(i+1)+'.jpeg"/>':'')+'</Relationships>');
    });
    return z.generateAsync({type:'uint8array',compression:'DEFLATE'});
  }

  let cache=new Map(), pages=[], at=0, job=0, loadJob=0, prevTask=null;
  const radio=n=>document.querySelector('#pdf2office input[name="'+n+'"]:checked').value;
  const rowsOf=(doc,i)=>{ const c=cache; if(!c.has(i)) c.set(i,doc.getPage(i+1).then(pageRows)); return c.get(i); };
  function pickPages(){
    const r=$('po-range').value.trim();
    if(!r) return {idx:Array.from({length:pdf.numPages},(_,i)=>i),ignored:[],all:true};
    const d=parseRangesDetailed(r,pdf.numPages); d.idx.sort((a,b)=>a-b); return d;
  }
  function refresh(){
    const kind=radio('po-kind');
    $('po-fmt').value=kind==='xlsx'?radio('po-sheets'):kind==='ppt'?radio('po-slides'):'csv';
    $('po-sub-xlsx').hidden=kind!=='xlsx'; $('po-sub-ppt').hidden=kind!=='ppt'; $('po-join-row').hidden=kind==='ppt';
    const note=$('po-range-note'); note.className='';
    note.textContent='Leave empty for all, or type 1-3, 5';
    pages=[];
    if(pdf){
      const d=pickPages(); pages=d.idx;
      if(!d.all){
        note.textContent=(pages.length?pages.length+' of '+pdf.numPages+' page(s) selected':'No pages match. This PDF has '+pdf.numPages+' page(s).')+(d.ignored.length?' · ignored: '+d.ignored.join(', '):'');
        if(!pages.length||d.ignored.length) note.className='bad';
      }
    }
    const go=$('po-go');
    if(!go.classList.contains('busy')){
      go.disabled=!pdf||!pages.length;
      go.textContent='Convert to '+(kind==='xlsx'?'Excel':kind==='csv'?'CSV':'PowerPoint')+' & Download';
    }
    $('po-why').textContent=!pdf?'Choose a PDF first.':!pages.length?'Fix the page numbers to continue.':'';
    at=Math.min(at,Math.max(0,pages.length-1));
    preview();
  }
  async function preview(){
    const mine=++job, box=$('po-prev');
    if(!pdf||!pages.length){ box.hidden=true; return; }
    const doc=pdf, i=pages[at], fmt=$('po-fmt').value, smart=$('po-nums').checked&&fmt.indexOf('xlsx')===0;
    box.hidden=false; $('po-prev-t').textContent='Preview · page '+(i+1);
    $('po-prev-b').disabled=at<=0; $('po-prev-f').disabled=at>=pages.length-1;
    const body=$('po-prev-body'), info=$('po-prev-n');
    try{
      if(fmt==='pptimg'){
        if(prevTask){ try{prevTask.cancel();}catch(_){} prevTask=null; }
        let page=null;
        try{
          page=await doc.getPage(i+1); if(mine!==job) return;
          const v1=page.getViewport({scale:1}), sc=Math.min(2,600/Math.max(1,v1.width,v1.height)), v=page.getViewport({scale:sc}), c=document.createElement('canvas');
          c.width=Math.max(1,Math.ceil(v.width)); c.height=Math.max(1,Math.ceil(v.height));
          const cx=c.getContext('2d'); cx.fillStyle='#fff'; cx.fillRect(0,0,c.width,c.height);
          const t=page.render({canvasContext:cx,viewport:v}); prevTask=t;
          try{ await t.promise; }catch(re){ if(re&&re.name==='RenderingCancelledException') return; throw re; }
          if(mine!==job){ c.width=c.height=0; return; }
          prevTask=null; body.textContent=''; body.appendChild(c); info.textContent='Each page becomes one picture slide.'; return;
        }finally{ if(page) try{page.cleanup();}catch(_){} }
      }
      const raw=await rowsOf(doc,i); if(mine!==job) return;
      const rows=fmt!=='ppttxt'&&$('po-join').checked?joinWrapped(raw):raw;
      body.textContent='';
      if(!rows.some(r=>r.some(Boolean))){
        const p=document.createElement('p'); p.textContent='No text found on this page. It may be a scan or a blank page.'; body.appendChild(p);
        if(window.__amiyoUseIn&&$('tab-ocr')){ const b=document.createElement('button'); b.type='button'; b.className='po-ocr'; b.textContent='Open this PDF in OCR';
          b.onclick=()=>window.__amiyoUseIn('ocr',file); body.appendChild(b); }
        info.textContent=''; return;
      }
      if(fmt==='ppttxt'){
        const lines=rows.map(r=>r.filter(Boolean).join('  ')).filter(Boolean);
        lines.slice(0,20).forEach(t=>{ const p=document.createElement('p'); p.textContent=t; body.appendChild(p); });
        info.textContent=lines.length+' line(s) on this slide'+(lines.length>20?' · first 20 shown':''); return;
      }
      const cols=rows.reduce((a,r)=>Math.max(a,r.length),0), table=document.createElement('table');
      rows.slice(0,20).forEach(r=>{ const tr=table.insertRow(); r.slice(0,20).forEach(v=>{ const td=tr.insertCell(); td.textContent=v; td.title=v; if(smart&&numVal(v,true)) td.className='n'; }); });
      body.appendChild(table);
      info.textContent=rows.length+' row(s) × '+cols+' column(s)'+(rows.length>20||cols>20?' · first part shown':'')+(rows.joined?' · '+rows.joined+' wrapped line(s) joined':'')+(smart?' · coloured cells will be numbers':'');
    }catch(err){ if(mine===job){ body.textContent=''; info.textContent='Preview not available: '+friendlyError(err); } }
  }
  $('pdf2office').addEventListener('change',e=>{ if(/^po-(kind|sheets|slides)$/.test(e.target.name)||e.target.id==='po-nums'||e.target.id==='po-join') refresh(); });
  let typing=0;
  $('po-range').addEventListener('input',()=>{ clearTimeout(typing); $('po-go').disabled=true; typing=setTimeout(()=>{ at=0; refresh(); },250); });
  $('po-prev-b').addEventListener('click',()=>{ if(at>0){ at--; preview(); } });
  $('po-prev-f').addEventListener('click',()=>{ if(at<pages.length-1){ at++; preview(); } });

  setupDrop('po-drop','po-input',async files=>{
    const mine=++loadJob, f=files[0];
    if(pdf){ try{ pdf.destroy(); }catch(_){} }
    file=f; pdf=null; cache=new Map(); at=0; $('po-range').value=''; $('po-name').value=''; refresh(); setStatus('po-status','Reading PDF…');
    try{
      const doc=await pdfjsLib.getDocument({data:new Uint8Array(await f.arrayBuffer())}).promise;
      if(mine!==loadJob){ try{ doc.destroy(); }catch(_){} return; }
      pdf=doc;
      $('po-filename').textContent=f.name+' — '+doc.numPages+' page(s)';
      $('po-name').placeholder=f.name.replace(/\.pdf$/i,'');
      $('po-drop').classList.add('po-has'); $('po-drop-main').textContent='Change PDF'; $('po-drop-sub').textContent='';
      setStatus('po-status',''); refresh();
    }catch(err){ if(mine!==loadJob) return; file=null; $('po-filename').textContent=''; $('po-drop').classList.remove('po-has'); $('po-drop-main').textContent='Choose a PDF'; setStatus('po-status','Could not read PDF: '+friendlyError(err),'err'); }
  },false,isPdfFile,'po-status');

  withBusy($('po-go'),'Converting…',async ()=>{
    if(!pdf){ setStatus('po-status','Please choose a PDF first.','err'); return; }
    const curPdf=pdf, curFile=file;
    const fmt=$('po-fmt').value, r=$('po-range').value.trim(), prog=$('po-progress');
    const idx=r?[...new Set(parseRanges(r,curPdf.numPages))].sort((a,b)=>a-b):Array.from({length:curPdf.numPages},(_,i)=>i);
    if(!idx.length){ setStatus('po-status','No valid pages in that range.','err'); return; }
    prog.style.display='block'; prog.max=idx.length; prog.value=0; setStatus('po-status','Converting…');
    const base=$('po-name').value.trim().replace(/\.(xlsx|csv|pptx|pdf)$/i,'')||curFile.name.replace(/\.pdf$/i,'');
    try{
      if(fmt==='xlsx'||fmt==='xlsx1'||fmt==='csv'){
        const per=[]; let cells=0; const join=$('po-join').checked;
        for(const i of idx){ checkCompressCancel(); const raw=await rowsOf(curPdf,i), rows=join?joinWrapped(raw):raw; cells+=rows.reduce((a,b)=>a+b.filter(Boolean).length,0); per.push({i,rows}); prog.value++; }
        if(!cells){ setStatus('po-status','No text found — this looks like a scanned PDF. Use the 🔎 OCR tool first.','err'); return; }
        if(fmt==='csv'){
          const q=v=>/[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;
          const csv='\ufeff'+per.map(p=>p.rows.map(r=>r.map(q).join(',')).join('\r\n')).filter(Boolean).join('\r\n\r\n');
          download(new Blob([csv],{type:'text/csv;charset=utf-8'}),base+'.csv','text/csv;charset=utf-8','po-status');
        } else {
          const sheets=fmt==='xlsx'?per.filter(p=>p.rows.length).map(p=>({name:'Page '+(p.i+1),rows:p.rows}))
            :[{name:'All pages',rows:[].concat(...per.map((p,k)=>(k&&p.rows.length?[[]]:[]).concat(p.rows)))}];
          download(await xlsx(sheets,$('po-nums').checked),base+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','po-status');
        }
        setStatus('po-status','Done — '+per.length+' page(s), '+cells+' cell(s) exported. Check columns: layout detection is best on clearly aligned tables.','ok');
      } else {
        const first=await curPdf.getPage(idx[0]+1), v1=first.getViewport({scale:1}), cx=Math.min(51206400,Math.max(914400,Math.round(v1.width*12700))), cy=Math.min(51206400,Math.max(914400,Math.round(v1.height*12700))), slides=[];
        try{ first.cleanup(); }catch(_){}
        for(const i of idx){
          checkCompressCancel();
          const page=await curPdf.getPage(i+1);
          try{
            if(fmt==='pptimg'){
              const vp0=page.getViewport({scale:1}), sc=Math.max(0.5,Math.min(3,1600/vp0.width,2400/vp0.height));
              const v=page.getViewport({scale:sc}), c=document.createElement('canvas');
              try{
                c.width=Math.ceil(v.width); c.height=Math.ceil(v.height);
                const ctx=c.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,c.width,c.height); await page.render({canvasContext:ctx,viewport:v}).promise;
                const blob=await new Promise(res=>c.toBlob(res,'image/jpeg',0.85));
                const jpgBytes=blob?new Uint8Array(await blob.arrayBuffer()):new Uint8Array(await (await fetch(c.toDataURL('image/jpeg',0.85))).arrayBuffer());
                slides.push({img:jpgBytes});
              } finally { c.width=c.height=0; }
            } else { const rows=await pageRows(page); slides.push({lines:rows.map(r=>r.filter(Boolean).join('  ')).filter(Boolean)}); }
          } finally { try{ page.cleanup(); }catch(_){} }
          prog.value++;
        }
        download(await pptx(slides,cx,cy),base+'.pptx','application/vnd.openxmlformats-officedocument.presentationml.presentation','po-status');
        setStatus('po-status','Done — '+slides.length+' slide(s) created.','ok');
      }
    }catch(err){ if(err && err.name === 'CancelError') throw err; setStatus('po-status','Error: '+friendlyError(err),'err'); }
    finally{ prog.style.display='none'; setTimeout(refresh,0); }
  });
})();



})();
