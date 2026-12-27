/* App Shell Layout (Step 16) & Two-Column Tool Layout (Step 19) */
/* Step 16: app layout */
(function(){
  var nav=document.getElementById('tabs'),main=document.getElementById('main-content');if(!nav||!main)return;
  var KF='amiyo_pdf_favs',KR='amiyo_pdf_recent',KH='amiyo_pdf_history',KL='amiyo_pdf_layout';
  function ld(k){try{var v=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(v)?v:[];}catch(e){return [];}}
  function sv(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
  function pref(){try{return localStorage.getItem(KL)||'auto';}catch(e){return 'auto';}}
  var mq=window.matchMedia('(max-width:900px)');
  var NS='http://www.w3.org/2000/svg';
  var COL={convert:'#0b7a75',organize:'#3a56b0',optimize:'#5d7a1f',edit:'#a4306f',security:'#38506b',workflows:'#b0701a',review:'#1f7fa8',intel:'#5a5f6e'};
  var OV={};
  var ORDER=[['convert','Convert'],['organize','Organize'],['optimize','Optimize'],['edit','Edit'],['security','Security & Sign'],['workflows','Workflows'],['review','Compare'],['intel','PDF Intelligence']];
  function tools(){return [].map.call(nav.querySelectorAll('[data-panel]'),function(b){var t=b.textContent.trim(),i=t.indexOf(' ');return{id:b.dataset.panel,ic:i>0?t.slice(0,i):'📄',nm:i>0?t.slice(i+1):t,cat:b.dataset.category,col:OV[b.dataset.panel]||COL[b.dataset.category]||'#888'};});}
  function T(id){return tools().filter(function(t){return t.id===id;})[0];}
  function el(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;}
  /* icons: static, hard-coded SVG markup only (never built from user data) */
  function LT(ch,fs,x,y){return '<text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="'+fs+'" font-weight="800" fill="#fff" stroke="none" font-family="Inter,Arial,sans-serif">'+ch+'</text>';}
  var BR='<path d="M14.5 14.5l5 5M19.5 14.5v5h-5"/>',TL='<path d="M9.5 9.5l-5-5M4.5 9.5v-5h5"/>';
  var IMG='<rect x="4" y="5.5" width="16" height="13" rx="2"/><circle cx="9" cy="10" r="1.5" fill="#fff" stroke="none"/><path d="M5 17l4.5-4.5 3 3 2.5-2.5 4 4"/>';
  var GL={
    doc:'<path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/>',
    merge:'<path d="M4 4h9v9H4zM11 11h9v9h-9z"/>',
    split:'<path d="M6 3h12v7H6zM6 14h12v7H6zM3 12h3M9 12h2M13 12h2M18 12h3"/>',
    compress:'<path d="M7 3h10v18H7zM10 8l2 2 2-2M10 16l2-2 2 2"/>',
    rmpages:'<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5"/>',
    bookmarks:'<path d="M7 4h10v16l-5-4-5 4z"/>',
    bgov:'<path d="M4 4h16v16H4zM4 14l5-5 4 4 3-3 4 4"/>',
    resize:'<path d="M4 20V9h11v11zM15 4h5v5M20 4l-7 7"/>',
    nup:'<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
    expages:'<path d="M12 15V4M8 8l4-4 4 4M5 14v6h14v-6"/>',
    organize:'<path d="M4 5h5v5H4zM4 14h5v5H4zM13 7h7M13 10h5M13 17h7M13 20h5"/>',
    rotate:'<path d="M19 12a7 7 0 1 1-2.2-5.1M19 4v4.5h-4.5"/>',
    crop:'<path d="M7 3v14h14M3 7h14v14"/>',
    repair:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    watermark:'<path d="M12 3.5a2.5 2.5 0 0 1 2.5 2.5c0 1.5-1 2.2-1 4h4a2 2 0 0 1 2 2v2h-15v-2a2 2 0 0 1 2-2h4c0-1.8-1-2.5-1-4A2.5 2.5 0 0 1 12 3.5zM5 18h14v2.5H5z"/>',
    sign:'<path d="M4 20l1-4L16 5l3 3L8 19zM13.5 7.5l3 3M12 21h8"/>',
    reqsign:'<path d="M4 6h16v12H4zM4 7l8 6 8-6"/>',
    verify:'<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4"/>',
    redact:'<rect x="5" y="6" width="14" height="3" rx="1" fill="#fff" stroke="none"/><rect x="5" y="11" width="9" height="3" rx="1" fill="#fff" stroke="none"/><path d="M5 18h14"/>',
    protect:'<path d="M7 11h10v8H7zM9 11V8a3 3 0 0 1 6 0v3"/>',
    unlock:'<path d="M7 11h10v8H7zM9 11V8a3 3 0 0 1 5.6-1.5"/>',
    pagenum:'<path d="M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z"/>',
    hf:'<path d="M4 6h16M4 9h16M4 15h16M4 18h16M8 12h8"/>',
    editpdf:'<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
    annotate:'<path d="M5 19l4-1 9-9-3-3-9 9zM13 7l3 3"/>',
    clean:'<path d="M12 4v4M12 16v4M4 12h4M16 12h4M7 7l2 2M15 15l2 2M17 7l-2 2M9 15l-2 2"/>',
    forms:'<path d="M5 5h14v14H5zM8 9h8M8 12h8M8 15h4"/>',
    fillform:'<path d="M5 4h14v16H5zM8 9l1.5 1.5L12 8M8 15l1.5 1.5L12 14M14 9h2M14 15h2"/>',
    workflow:'<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    metadata:'<circle cx="12" cy="12" r="8"/><path d="M12 11v5M12 8h.01"/>',
    pdf2word:LT('W',11,9.5,12.5)+BR, word2pdf:LT('W',11,14.5,18)+TL,
    ppt2pdf:LT('P',11,14.5,18)+TL, xls2pdf:LT('X',11,14.5,18)+TL,
    pdfa:LT('A',11,12,16),
    pdf2office:LT('X/P',8,10,11)+BR,
    ocr:LT('OCR',7.5,12,14.2)+'<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/>',
    png2pdf:IMG, pdf2png:IMG, 'extract-images':IMG,
    scan:'<path d="M4 8h3.5L9 6h6l1.5 2H20v11H4zM12 10.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/>',
    txt2pdf:LT('T',13,12,17),
    html2pdf:LT('&lt;/&gt;',8.5,12,15),
    'extract-text':'<path d="M5 6h14M5 10h14M5 14h9M5 18h6"/>',
    pdf2md:LT('MD',9,12,15),
    summ:'<path d="M11 4l1.8 4.2L17 10l-4.2 1.8L11 16l-1.8-4.2L5 10l4.2-1.8zM18 15l.8 1.7 1.7.8-1.7.8L18 20l-.8-1.7-1.7-.8 1.7-.8z"/>',
    trans:'<path d="M4 6h9M8.5 4v2M6 6c0 3 2.5 5 5 6M11 6c0 3-2.5 5-5 6M13 20l4-9 4 9M14.4 17h5.2"/>',
    compare:'<path d="M9 5H5v14h4M15 5h4v14h-4M12 3v18"/>'
  };
  function toolSvg(t){
    var s=document.createElementNS(NS,'svg');s.setAttribute('viewBox','0 0 30 30');s.setAttribute('aria-hidden','true');
    var g=(GL[t.id]||GL.doc).replace(/#fff/g,t.col);
    s.innerHTML='<circle cx="15" cy="15" r="14.5" fill="'+t.col+'" opacity=".14"/><circle cx="15" cy="15" r="14" fill="none" stroke="'+t.col+'" stroke-width="1.2" opacity=".55"/><g transform="translate(5.4 5.4) scale(.8)" fill="none" stroke="'+t.col+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+g+'</g>';
    return s;
  }
  var UI={
    home:'<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
    files:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    tools:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    scan:'<path d="M4 8h3.5L9 6h6l1.5 2H20v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    back:'<path d="M19 12H5M11 6l-6 6 6 6"/>',
    star:'<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9-4.3-4.1 5.9-.8z"/>',
    dots:'<circle cx="12" cy="5" r="1.9" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.9" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.9" fill="currentColor" stroke="none"/>',
    mark:'<rect x="1.5" y="1.5" width="21" height="21" rx="6.5" fill="currentColor" stroke="none"/><path d="M7.5 6.5h6l3.5 3.5v7.5h-9.5z" fill="#fff" stroke="none"/><path d="M13.5 6.5V10H17" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M9.8 14h4.4" stroke="currentColor" stroke-width="1.4"/>',
    grid:'<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
    list:'<path d="M4 6h16M4 12h16M4 18h16"/>',
    panel:'<path d="M4 5h16v14H4zM9 5v14"/>',
    moon:'<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    sun:'<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>',
    pulse:'<path d="M3 12h4l2-6 4 12 2-6h6"/>',
    layout:'<path d="M5 3h14v18H5zM5 17h14"/>',
    install:'<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/>',
    zip:'<path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12H4zM12 5v8M12 15v1"/>'
  };
  function svg(key,cls){var s=document.createElementNS(NS,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');if(cls)s.setAttribute('class',cls);s.innerHTML=UI[key]||'';return s;}
  var shell=el('div');shell.id='pk-shell';
  var top=el('div');top.id='pk-top';
  function isDark(){return document.documentElement.getAttribute('data-theme')==='dark';}
  function makeThemeBtn(){
    var b=el('button','pk-ib pk-theme-btn');b.type='button';
    function sync(){var d=isDark();b.textContent='';b.appendChild(svg(d?'sun':'moon'));var lbl=d?'Switch to light mode':'Switch to dark mode';b.setAttribute('aria-label',lbl);b.title=lbl;}
    b.onclick=function(){var t=document.getElementById('theme-toggle');if(t)t.click();};
    sync();themeBtns.push(sync);return b;
  }
  var themeBtns=[];
  new MutationObserver(function(){themeBtns.forEach(function(fn){fn();});}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  var back=el('button');back.appendChild(svg('back'));back.type='button';back.setAttribute('aria-label','Back');
  var ttl=el('div','t','');var topTheme=makeThemeBtn();var star=el('button');star.appendChild(svg('star'));star.type='button';star.setAttribute('aria-label','Pin this tool');
  top.appendChild(back);top.appendChild(ttl);top.appendChild(topTheme);top.appendChild(star);
  var bn=el('div');bn.id='pk-nav';bn.setAttribute('role','navigation');bn.setAttribute('aria-label','Main');
  var stg=el('button');stg.id='pk-sidetoggle';stg.type='button';stg.setAttribute('aria-label','Expand or collapse the sidebar');stg.appendChild(svg('panel'));stg.onclick=function(){toggleSide();};bn.appendChild(stg);
  var pf=el('div');pf.id='pk-profile';var pav=el('span','pk-av');pav.appendChild(svg('mark'));pf.appendChild(pav);var pft=el('div');pft.appendChild(el('b',null,'PDF Controller'));pft.appendChild(el('small',null,'Private · on-device'));pf.appendChild(pft);bn.appendChild(pf);
  var stt=el('div',null,'PDF Controller');stt.id='pk-sidetitle';bn.appendChild(stt);
  var NAVS=[['home','home','Home'],['files','files','Files'],['tools','tools','Tools'],['scan','scan','Scanner'],['settings','settings','Settings']],nb={};
  NAVS.forEach(function(n){var b=el('button');b.type='button';b.appendChild(svg(n[1]));b.appendChild(document.createTextNode(n[2]));b.onclick=function(){go(n[0]);};nb[n[0]]=b;bn.appendChild(b);});var sn=el('div');sn.id='pk-side-note';var sos=el('div','sn-os');sos.appendChild(el('b',null,'PDF Controller'));sos.appendChild(el('span',null,'100% client-side · files stay on your device'));sn.appendChild(sos);bn.appendChild(sn);
  function sideMode(){var p=null;try{p=localStorage.getItem('amiyo_pdf_side');}catch(e){}if(p==='wide'||p==='rail')return p;return window.innerWidth>=1024?'wide':'rail';}
  function applySide(){document.body.classList.toggle('sw',sideMode()==='wide');}
  function toggleSide(){var n=sideMode()==='wide'?'rail':'wide';try{localStorage.setItem('amiyo_pdf_side',n);}catch(e){}applySide();if(view==='settings')render();}
  window.addEventListener('resize',applySide);
  var hdr=document.querySelector('header');(hdr?hdr.parentNode:document.body).insertBefore(shell,main);
  shell.parentNode.insertBefore(top,shell);document.body.appendChild(bn);
  var view='home',ready=false,tq='';
  function active(){return layout();}
  function layout(){return pref()!=='classic';}
  function ticon(t){var w=el('span','pk-ic');w.appendChild(toolSvg(t));return w;}
  function tile(t,ring){var b=el('button','pk-tile');b.type='button';b.setAttribute('aria-label',t.nm);b.appendChild(ticon(t));b.appendChild(el('span','pk-nm',t.nm));if(ring)b.style.setProperty('--rc',t.col);b.onclick=function(){openTool(t.id);};return b;}
  function fext(n){var m=/\.([a-z0-9]+)$/i.exec(n);m=m?m[1].toLowerCase():'';return /^(png|jpe?g|webp|gif)$/.test(m)?'🖼️':m==='zip'?'🗜️':m==='html'?'🌐':/^(docx?|rtf)$/.test(m)?'📘':/^(xlsx?|csv)$/.test(m)?'📗':/^(pptx?)$/.test(m)?'📙':m==='txt'||m==='md'?'📝':'📄';}
  function fmt(n){return n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';}
  function openFiles(){var d=dlc();if(d&&d.toggle){d.toggle(true);return;}var fab=document.getElementById('dl-fab');if(fab)fab.click();}
  function sectionHead(t,linkTxt,fn){var h=el('div','pk-h');h.appendChild(el('h2',null,t));if(linkTxt){var a=el('button',null,linkTxt);a.type='button';a.onclick=fn;h.appendChild(a);}return h;}

  var TC={},TQ=Promise.resolve();
  function dlc(){return (window.__amiyoDLC&&window.__amiyoDLC.list)?window.__amiyoDLC:null;}
  function fill(box,src){var im=new Image();im.alt='';im.src=src;box.textContent='';box.appendChild(im);}
  function thumb(it,box,emo){
    box.textContent=emo;var k=it.key||it.id;
    if(TC[k]){fill(box,TC[k]);return;}
    if(/\.(png|jpe?g|webp|gif)$/i.test(it.name)){TC[k]=it.url;fill(box,it.url);return;}
    if(/\.pdf$/i.test(it.name)&&window.pdfjsLib&&it.blob){
      TQ=TQ.then(function(){
        if(TC[k])return fill(box,TC[k]);
        var d=null,p=null,c=document.createElement('canvas');
        return it.blob.arrayBuffer()
          .then(function(b){return pdfjsLib.getDocument({data:new Uint8Array(b)}).promise;})
          .then(function(doc){d=doc;return d.getPage(1);})
          .then(function(pg){p=pg;var v=p.getViewport({scale:1}),vp=p.getViewport({scale:220/v.width});c.width=vp.width;c.height=vp.height;return p.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;})
          .then(function(){TC[k]=c.toDataURL('image/jpeg',.72);fill(box,TC[k]);})
          .catch(function(){})
          .then(function(){c.width=c.height=0;try{if(p)p.cleanup();}catch(e){}try{if(d)d.destroy();}catch(e){}});
      });
    }
  }
  var sheet=el('div'),sheetFocus=null;sheet.id='pk-sheet';sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-label','File actions');document.body.appendChild(sheet);
  function closeSheet(){if(!sheet.classList.contains('open'))return;sheet.classList.remove('open');sheet.textContent='';try{if(sheetFocus&&sheetFocus.focus)sheetFocus.focus();}catch(e){}}
  sheet.addEventListener('click',function(e){if(e.target===sheet)closeSheet();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&sheet.classList.contains('open'))closeSheet();});
  function openSheet(it){
    sheetFocus=document.activeElement;
    sheet.textContent='';var sh=el('div','sh'),th=el('div','sh-th');thumb(it,th,fext(it.name));sh.appendChild(th);
    sh.appendChild(el('div','sh-nm',it.name));sh.appendChild(el('div','sh-mt',fmt(it.blob.size)+(it.time?' \u00B7 '+it.time:'')));
    var acts=dlc().buttons(it,true);
    acts.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button');if(b&&/^\u2715/.test(b.textContent))setTimeout(closeSheet,0);});
    acts.addEventListener('change',function(e){if(e.target&&e.target.tagName==='SELECT')setTimeout(closeSheet,0);});
    sh.appendChild(acts);
    var x=el('button','sh-x','Close');x.type='button';x.onclick=closeSheet;sh.appendChild(x);sheet.appendChild(sh);sheet.classList.add('open');x.focus();
  }
  function fcard(it){
    var b=el('button','pk-file');b.type='button';var th=el('div','th');thumb(it,th,fext(it.name));b.appendChild(th);b.appendChild(el('div','nm',it.name));
    b.appendChild(el('div','mt',fmt(it.blob.size)+(it.time?' \u00B7 '+it.time:'')));b.title=it.name;b.onclick=function(){openSheet(it);};return b;
  }
  window.__amiyoFilesChanged=function(){if(layout()&&!document.body.classList.contains('in-tool')&&(view==='home'||view==='files')&&!sheet.classList.contains('open'))render();};
  function logo(){var l=el('span','pk-logo');l.setAttribute('role','img');l.setAttribute('aria-label','PDF Controller');var m=svg('mark');l.appendChild(m);l.appendChild(el('b',null,'PDF'));l.appendChild(el('i',null,'Controller'));return l;}
  function focusSearch(){go('tools');setTimeout(function(){var q=shell.querySelector('.pk-q');if(q)q.focus();},50);}
  function topBar(){
    var bar=el('div','pk-bar');bar.appendChild(logo());
    var sb=el('button','pk-sb');sb.type='button';sb.setAttribute('aria-label','Search tools');sb.appendChild(svg('search'));sb.appendChild(el('span','pk-sbt','Search tools (merge, split, compress)…'));var kbd=el('kbd',null,'Ctrl K');sb.appendChild(kbd);sb.onclick=focusSearch;bar.appendChild(sb);
    bar.appendChild(el('span','pk-bar-sp'));
    var si=el('button','pk-ib pk-ib-s');si.type='button';si.setAttribute('aria-label','Search tools');si.appendChild(svg('search'));si.onclick=focusSearch;bar.appendChild(si);
    bar.appendChild(makeThemeBtn());
    var av=el('button','pk-ib');av.type='button';av.appendChild(svg('dots'));av.setAttribute('aria-label','Settings');av.title='Settings';av.onclick=function(){go('settings');};bar.appendChild(av);
    return bar;
  }
  function deco(){var d=el('div','pk-deco');d.setAttribute('aria-hidden','true');d.appendChild(el('i'));d.appendChild(el('i'));d.appendChild(el('i'));return d;}
  var rtab='files';
  function starHead(t){var h=el('div','pk-h'),h2=el('h2',null,t);h2.appendChild(svg('star'));h.appendChild(h2);return h;}
  function renderHome(){
    shell.textContent='';shell.appendChild(deco());shell.appendChild(topBar());
    var hero=el('section','pk-hero');var h1=el('h1',null,'Every PDF tool. ');h1.appendChild(el('span',null,'Zero uploads.'));hero.appendChild(h1);hero.appendChild(el('p',null,'Merge, split, compress, protect and convert right here. Your files never leave this device.'));
    var qa=el('div','pk-qa');[['merge','Merge'],['split','Split'],['compress','Compress'],['pdf2word','PDF to Word'],['ocr','OCR'],['protect','Protect']].forEach(function(q){var t=T(q[0]);if(!t)return;var b=el('button',null,q[1]);b.type='button';b.style.setProperty('--rc',t.col);b.onclick=function(){openTool(t.id);};qa.appendChild(b);});hero.appendChild(qa);shell.appendChild(hero);
    shell.appendChild(catChips(function(k){tcat=k;tq='';go('tools');},'none'));
    var D=dlc(),its=D?D.list():[],hist=ld(KH),names={};its.forEach(function(i){names[i.name]=1;});
    var extra=hist.filter(function(h){return !names[h.name];});
    if(its.length||extra.length){
      if(rtab==='files'&&!its.length)rtab='tasks';if(rtab==='tasks'&&!extra.length&&its.length)rtab='files';
      shell.appendChild(sectionHead('Recent files',rtab==='files'?'See all':'Clear',function(){if(rtab==='files')go('files');else{sv(KH,[]);renderHome();}}));
      var pl=el('div','pk-pills');pl.setAttribute('role','tablist');
      [['files','Processed',its.length],['tasks','History',extra.length]].forEach(function(p){if(!p[2])return;var b=el('button','pk-pill'+(rtab===p[0]?' on':''),p[1]);b.type='button';b.setAttribute('role','tab');b.setAttribute('aria-selected',rtab===p[0]?'true':'false');b.onclick=function(){rtab=p[0];renderHome();};pl.appendChild(b);});
      if(its.length&&extra.length)shell.appendChild(pl);
      var pn=el('div','pk-panel'),r=el('div','pk-row');
      if(rtab==='files')its.slice(0,12).forEach(function(it){r.appendChild(fcard(it));});
      else extra.slice(0,12).forEach(function(it){var c=el('button','pk-file');c.type='button';c.appendChild(el('div','th',fext(it.name)));c.appendChild(el('div','nm',it.name));c.appendChild(el('div','mt',it.tool));c.title=it.name+' \u00B7 '+it.tool;c.onclick=function(){go('files');};r.appendChild(c);});
      pn.appendChild(r);shell.appendChild(pn);}
    var all=tools(),fv=ld(KF).map(T).filter(Boolean);
    if(fv.length){shell.appendChild(starHead('Favorites'));var p2=el('div','pk-panel'),r2=el('div','pk-row');fv.forEach(function(t){r2.appendChild(tile(t,true));});p2.appendChild(r2);shell.appendChild(p2);}
    var rc=ld(KR).map(T).filter(Boolean).slice(0,8);
    if(rc.length){shell.appendChild(sectionHead('Recent tools','View all',function(){go('tools');}));var p3=el('div','pk-panel'),r3=el('div','pk-row');rc.forEach(function(t){r3.appendChild(tile(t,true));});p3.appendChild(r3);shell.appendChild(p3);}
    var POP=['merge','split','compress','pdf2word','word2pdf','png2pdf','pdf2png','rotate','protect','watermark','ocr','extract-text','editpdf','pagenum','compare'];
    shell.appendChild(sectionHead('Popular tools','All '+all.length+' tools',function(){go('tools');}));
    var gp=el('div','pk-grid pk-home-grid');POP.map(T).filter(Boolean).forEach(function(t){gp.appendChild(tile(t));});shell.appendChild(gp);
    if(!fv.length)shell.appendChild(el('div','pk-hint','Open any tool and tap \u2606 to pin it to Favorites.'));
  }
  var tcat='all';
  function catChips(onPick,cur){var all=tools(),w=el('div','pk-chips');w.setAttribute('role','tablist');w.setAttribute('aria-label','Tool categories');
    function chip(k,nm,n){var b=el('button','pk-chip'+(cur===k?' on':''),nm);b.type='button';b.setAttribute('role','tab');b.setAttribute('aria-selected',cur===k?'true':'false');b.appendChild(el('small',null,String(n)));b.onclick=function(){onPick(k);};w.appendChild(b);}
    chip('all','All tools',all.length);ORDER.forEach(function(c){var n=all.filter(function(t){return t.cat===c[0];}).length;if(n)chip(c[0],c[1],n);});return w;}
  var tv=(function(){try{return localStorage.getItem('amiyo_pdf_tview')==='list'?'list':'grid';}catch(e){return 'grid';}})();
  function lrow(t){var b=el('button','pk-li');b.type='button';b.appendChild(ticon(t));var s=el('span');s.appendChild(el('span',null,t.nm));var cn='';ORDER.forEach(function(c){if(c[0]===t.cat)cn=c[1];});s.appendChild(el('small',null,cn));b.appendChild(s);b.onclick=function(){openTool(t.id);};return b;}
  var S=window.__amiyoSearch,KS='amiyo_pdf_searches';
  function catName(k){var n='';ORDER.forEach(function(c){if(c[0]===k)n=c[1];});return n;}
  var DS={};function toolDesc(id){if(DS[id]==null){var p=document.getElementById(id),d=p&&p.querySelector('.desc');DS[id]=d?d.textContent:'';}return DS[id];}
  function remember(v){v=v.trim().toLowerCase();if(v.length<2)return;sv(KS,[v].concat(ld(KS).filter(function(x){return x!==v;})).slice(0,5));}
  function renderTools(){
    shell.textContent='';shell.appendChild(deco());
    var th=el('div','pk-th');th.appendChild(el('div','pk-title','Tools'));
    var vt=el('button','pk-ib');vt.type='button';vt.appendChild(svg(tv==='list'?'grid':'list'));vt.setAttribute('aria-label',tv==='list'?'Show tools as a grid':'Show tools as a list');
    vt.onclick=function(){tv=tv==='list'?'grid':'list';try{localStorage.setItem('amiyo_pdf_tview',tv);}catch(e){}renderTools();};th.appendChild(vt);shell.appendChild(th);
    var q=el('input','pk-q');q.type='search';q.placeholder='Search tools…';q.value=tq;q.setAttribute('aria-label','Search tools');
    shell.appendChild(q);
    shell.appendChild(catChips(function(k){tcat=k;renderTools();},tcat));
    var all=tools(),groups=[];
    ORDER.forEach(function(c){if(tcat!=='all'&&c[0]!==tcat)return;var items=all.filter(function(t){return t.cat===c[0];});if(!items.length)return;
      var h=el('div','pk-cat',c[1]),g=el('div',tv==='list'?'pk-list':'pk-grid');shell.appendChild(h);
      groups.push({h:h,g:g,rows:items.map(function(t){var e=tv==='list'?lrow(t):tile(t);if(tv!=='list'){var dd=toolDesc(t.id);if(dd){e.appendChild(el('span','pk-ds',dd));e.title=dd;}}g.appendChild(e);return{e:e,t:t,label:tv==='list'?e.querySelector(':scope>span:not(.pk-ic)').firstChild:e.querySelector('.pk-nm')};})});shell.appendChild(g);});
    var rows=[];groups.forEach(function(gr){gr.rows.forEach(function(r){rows.push(r);});});
    var byId={};all.forEach(function(t){byId[t.id]=t;});
    var items=[];rows.forEach(function(r){items.push({id:r.t.id,name:r.t.nm,cat:catName(r.t.cat),desc:toolDesc(r.t.id),r:r});});
    var tools_=el('div','sx-tools'),note=el('div','sx-note'),res=el('div',tv==='list'?'pk-list':'pk-grid'),none=el('div','pk-empty');
    note.setAttribute('role','status');
    shell.insertBefore(tools_,q.nextSibling);shell.appendChild(note);shell.appendChild(res);shell.appendChild(none);
    var hits=[],sel=0,ranked=false;
    function setQuery(v){tq=v;q.value=v;filter();q.focus();}
    function chips(label,list,clear){
      var c=el('div','sx-chips');c.appendChild(el('span',null,label));
      list.forEach(function(v){var b=el('button',null,v);b.type='button';b.onclick=function(){setQuery(v);};c.appendChild(b);});
      if(clear){var x=el('button',null,'Clear');x.type='button';x.onclick=function(){sv(KS,[]);filter();};c.appendChild(x);}
      return c;
    }
    function select(i){if(hits[sel])hits[sel].r.e.classList.remove('sx-sel');sel=i;if(hits[sel])hits[sel].r.e.classList.add('sx-sel');}
    function restore(){
      groups.forEach(function(gr){gr.rows.forEach(function(r){gr.g.appendChild(r.e);S.mark(r.label,r.t.nm,'');});gr.h.style.display=gr.g.style.display='';});
    }
    function filter(){
      var term=tq.trim();select(-1);hits=[];tools_.textContent='';
      if(!term){
        if(ranked){restore();ranked=false;}
        note.style.display=res.style.display=none.style.display='none';
        var old=ld(KS);if(old.length)tools_.appendChild(chips('Recent searches:',old,true));
        return;
      }
      if(!ranked){ranked=true;groups.forEach(function(gr){gr.h.style.display=gr.g.style.display='none';});}
      var out=S.find(term,items);hits=out.list;
      res.textContent='';hits.forEach(function(h){S.mark(h.r.label,h.name,term);res.appendChild(h.r.e);});
      res.style.display=hits.length?'':'none';
      note.style.display=hits.length?'':'none';
      note.textContent=(out.fuzzy?'Closest matches: ':'')+hits.length+(hits.length===1?' tool':' tools')+(tcat==='all'?'':' in '+catName(tcat))+' · Enter opens the highlighted one';
      none.style.display=hits.length?'none':'';none.textContent='';
      if(hits.length)select(0);
      else{none.appendChild(el('div',null,'No matching tool'+(tcat==='all'?'.':' in '+catName(tcat)+'.')));
        if(tcat!=='all'){var a=el('div','sx-chips'),b=el('button',null,'Search all tools');b.type='button';b.onclick=function(){tcat='all';renderTools();var n=shell.querySelector('.pk-q');if(n)n.focus();};a.appendChild(b);none.appendChild(a);}
        none.appendChild(chips('Try:',['merge','compress','password','jpg to pdf'],false));}
    }
    rows.forEach(function(r){r.e.addEventListener('click',function(){remember(tq);});});
    q.oninput=function(){tq=q.value;filter();};
    q.onkeydown=function(e){
      if(e.isComposing)return;
      if(e.key==='Enter'&&hits[sel]){e.preventDefault();hits[sel].r.e.click();}
      else if((e.key==='ArrowDown'||e.key==='ArrowUp')&&hits.length){e.preventDefault();select((sel+(e.key==='ArrowDown'?1:-1)+hits.length)%hits.length);hits[sel].r.e.scrollIntoView({block:'nearest'});}
      else if(e.key==='Escape'&&q.value){e.preventDefault();setQuery('');}
    };
    filter();
  }
  function li(ic,txt,sub,fn){var b=el('button','pk-li');b.type='button';if(UI[ic]){var w=el('span','pk-lic');w.appendChild(svg(ic));b.appendChild(w);}else b.appendChild(el('i',null,ic));var s=el('span',null,txt);if(sub)s.appendChild(el('small',null,sub));b.appendChild(s);b.onclick=fn;return b;}
  function renderFiles(){
    shell.textContent='';shell.appendChild(el('div','pk-title','Files'));
    var D=dlc(),its=D?D.list():[];
    if(its.length){shell.appendChild(sectionHead('Your files ('+its.length+')',its.length>1?'Download all (ZIP)':'',function(){D.zip();}));
      var g=el('div','pk-fgrid');its.forEach(function(it){g.appendChild(fcard(it));});shell.appendChild(g);}
    else{var em=el('div','pk-emptycard'),ei=el('div','pk-eic');ei.appendChild(svg('files'));em.appendChild(ei);em.appendChild(el('b',null,'No files yet'));em.appendChild(el('p',null,'Anything you merge, split or convert shows up here with a preview, ready to download again.'));var eb=el('button','pk-ecta','Browse tools');eb.type='button';eb.onclick=function(){go('tools');};em.appendChild(eb);shell.appendChild(em);}
    shell.appendChild(li('settings','File settings','Auto-save and keep files on this device',openFiles));
    var h=ld(KH);shell.appendChild(sectionHead('Last tasks',h.length?'Clear':'',function(){sv(KH,[]);renderFiles();}));
    if(!h.length)shell.appendChild(el('div','pk-empty','Your recent tasks will be listed here.'));
    h.forEach(function(it){var d=new Date(it.t);var row=el('div','pk-trow');row.appendChild(li(fext(it.name),it.name,it.tool+' \u00B7 '+d.toLocaleDateString(undefined,{month:'short',day:'numeric'})+' '+d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+' \u00B7 '+fmt(it.size||0),function(){openTool(it.panel);}));var x=el('button','pk-tx','✕');x.type='button';x.setAttribute('aria-label','Remove '+it.name+' from history');x.title='Remove from history';x.onclick=function(e){e.stopPropagation();sv(KH,ld(KH).filter(function(z){return !(z.t===it.t&&z.name===it.name&&z.panel===it.panel);}));renderFiles();};row.appendChild(x);shell.appendChild(row);});
  }
  function renderSettings(){
    shell.textContent='';shell.appendChild(el('div','pk-title','Settings'));var g=el('div','pk-group');
    g.appendChild(li('settings','Preferences','File names, default quality',function(){window.__amiyoPrefs&&window.__amiyoPrefs();}));
    g.appendChild(li('moon','Dark / light theme','Switch the look of the app',function(){var t=document.getElementById('theme-toggle');if(t)t.click();}));
    g.appendChild(li('pulse','Run self-test','Check that every tool loads',function(){window.__amiyoPrefs&&window.__amiyoPrefs();setTimeout(function(){var b=document.getElementById('pf-stbtn');if(b)b.click();},80);}));
    var p=pref();g.appendChild(li('layout','Layout: '+(p==='classic'?'Classic tabs':'App layout'),p==='classic'?'Tap to switch to the app layout':'Tap to switch to classic tabs',function(){var n=pref()==='classic'?'app':'classic';try{localStorage.setItem(KL,n);}catch(e){}apply();render();}));
    if(window.innerWidth>=768)g.appendChild(li('panel','Sidebar: '+(sideMode()==='wide'?'Wide':'Compact'),'Tap to switch',toggleSide));
    var ib=document.getElementById('install-btn');if(ib&&!ib.hidden)g.appendChild(li('install','Install app','Add to your home screen',function(){ib.click();}));
    shell.appendChild(g);
    shell.appendChild(el('div','pk-empty','Everything runs in your browser. Files are never uploaded.'));
  }
  function render(){
    if(view==='home')renderHome();else if(view==='tools')renderTools();else if(view==='files')renderFiles();else renderSettings();
    mark();
  }
  function mark(){var it=document.body.classList.contains('in-tool'),cur=nav.querySelector('[aria-selected="true"]'),w=it?(cur&&cur.dataset.panel==='scan'?'scan':'tools'):view;Object.keys(nb).forEach(function(k){var on=k===w;nb[k].classList.toggle('on',on);if(on)nb[k].setAttribute('aria-current','page');else nb[k].removeAttribute('aria-current');});}
  function go(v){if(v==='scan'){openTool('scan');return;}view=v;setIn(false);render();window.scrollTo(0,0);}
  function setIn(on){document.body.classList.toggle('in-tool',!!on);if(on){var c=nav.querySelector('[aria-selected="true"]'),t=c&&T(c.dataset.panel);setTitle(t);updStar();mark();}else render();}
  function setTitle(t){ttl.textContent='';if(!t)return;ttl.appendChild(toolSvg(t));ttl.appendChild(el('span',null,t.nm));}
  function updStar(){var c=nav.querySelector('[aria-selected="true"]'),on=c&&ld(KF).indexOf(c.dataset.panel)>=0;star.classList.toggle('st-on',!!on);star.setAttribute('aria-pressed',on?'true':'false');}
  function openTool(id){var b=nav.querySelector('[data-panel="'+id+'"]');if(!b)return;b.click();setIn(true);window.scrollTo(0,0);if(id==='scan')Object.keys(nb).forEach(function(k){nb[k].classList.toggle('on',k==='scan');});}
  back.onclick=function(){setIn(false);window.scrollTo(0,0);};
  star.onclick=function(){var c=nav.querySelector('[aria-selected="true"]');if(!c)return;var a=ld(KF),i=a.indexOf(c.dataset.panel);if(i>=0)a.splice(i,1);else a.unshift(c.dataset.panel);sv(KF,a);updStar();};
  function apply(){applySide();var on=layout();document.body.classList.toggle('pkshell',on);if(!on)document.body.classList.remove('in-tool');else if(!document.body.classList.contains('in-tool'))render();}
  new MutationObserver(function(){if(ready&&active()&&!document.body.classList.contains('in-tool'))setIn(true);else if(document.body.classList.contains('in-tool')){var c=nav.querySelector('[aria-selected="true"]'),t=c&&T(c.dataset.panel);setTitle(t);updStar();mark();}}).observe(nav,{attributes:true,subtree:true,attributeFilter:['aria-selected']});
  if(mq.addEventListener)mq.addEventListener('change',apply);
  window.__amiyoLayout=function(){return layout()?'app':'classic';};
  window.__amiyoSetLayout=function(n){try{localStorage.setItem(KL,n==='classic'?'classic':'app');}catch(e){}apply();if(layout()){setIn(false);window.scrollTo(0,0);}};
  apply();setTimeout(function(){ready=true;var h=(location.hash||'').slice(1);if(h&&layout()&&nav.querySelector('[data-panel="'+h+'"]'))openTool(h);},600);
})();

/* Step 19: group simple tools into a left (file) and right (options) column; CSS shows two columns on wide screens only */
(function(){
  ['pdf2word','merge','split','word2pdf','ppt2pdf','xls2pdf','pdfa','rotate','compress','pdf2office','ocr','repair','extract-text','png2pdf','clean','metadata','pdf2png'].forEach(function(id){
    var p=document.getElementById(id),c=p&&p.querySelector('.card');if(!c||c.querySelector('.tp-l'))return;
    var L=document.createElement('div'),R=document.createElement('div'),tail=[],seen=false;L.className='tp-l';R.className='tp-r';
    [].slice.call(c.children).forEach(function(k){
      if(k.tagName==='H2'||k.classList.contains('desc'))return;
      if(k.classList.contains('thumbs')){tail.push(k);return;}
      var left=k.classList.contains('drop')||k.classList.contains('filelist')||(!seen&&k.classList.contains('status')&&/filename/.test(k.id)&&(seen=true));
      (left?L:R).appendChild(k);
    });
    c.appendChild(L);c.appendChild(R);tail.forEach(function(t){c.appendChild(t);});p.classList.add('tp2');
  });
})();
