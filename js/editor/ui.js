/* Studio UI: window chrome, toolbar, side panels, inspector, dialogs and commands. */
(function(){
  const S=window.Studio,V=S.view,L=S.lay,h=S.h,D=window.desktop||null,mac=/Mac/.test(navigator.platform),K=mac?'⌘':'Ctrl+';
  const I={select:'M5 3l13 8-6 1.5L9 19z',hand:'M8 12V6a1.5 1.5 0 013 0v5V4.500a1.500 1.500 0 013 0V11V6a1.500 1.500 0 013 0v8c0 4-2.500 6.500-6 6.500-3 0-4.500-1.500-6-4l-2-3.500c-.7-1.300 1-2.300 2-1.200z',edittext:'M4 6V4h12v2M10 4v13M7.500 17h5M16 20l4.500-4.500 1.500 1.500L17.500 21.500H16z',text:'M5 7V5h14v2M12 5v14M9 19h6',highlight:'M4 20h16M7 15l-1.500-1.500L14 5l5 5-8.500 8.500H8zM12 7l5 5',underline:'M7 4v7a5 5 0 0010 0V4M5 20h14',strike:'M4 12h16M16 7c-.5-1.500-2-2.500-4-2.500-2.500 0-4 1.200-4 3M8 17c.6 1.500 2 2.500 4 2.500 2.600 0 4.200-1.300 4.200-3.200',ink:'M4 19c3-9 6-13 8-12s-4 9-1 9 4-5 6-4.500-.5 4 3 4',eraser:'M9 20h11M5 15l9-9 6 6-7.500 7.500H9z',rect:'M4 6h16v12H4z',ellipse:'M12 5c5 0 8.500 3 8.500 7s-3.500 7-8.500 7-8.500-3-8.500-7S7 5 12 5z',line:'M5 19L19 5',arrow:'M5 19L18 6M10 5h9v9',note:'M4 5h16v11h-8l-4 4v-4H4z',image:'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.500 9.500h.01',sign:'M3 18c3 0 5-13 8-13 2.500 0-2 11 0 11 1.800 0 2-4 4-4 1.500 0 .5 3 2 3s1.500-1 4-1M3 21h18',stamp:'M9 13c0-3-1.500-4-1.500-6a4.500 4.500 0 019 0c0 2-1.500 3-1.500 6h4v4H5v-4zM5 20h14',redact:'M4 5h16M4 19h16M4 9h16v6H4z',undo:'M9 7L4 12l5 5M4 12h10a6 6 0 016 6',redo:'M15 7l5 5-5 5M20 12H10a6 6 0 00-6 6',plus:'M12 5v14M5 12h14',minus:'M5 12h14',search:'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4',side:'M4 5h16v14H4zM9.500 5v14',insp:'M4 5h16v14H4zM14.500 5v14',save:'M12 4v11M7.500 10.500L12 15l4.500-4.500M5 20h14',home:'M4 11l8-7 8 7v9h-5v-6H9v6H4z',grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',pages:'M7 4h11v13H7zM4 7v13h11',outline:'M5 6h14M8 12h11M8 18h11M5 12h.01M5 18h.01',comments:'M4 5h16v11h-8l-4 4v-4H4z',rotate:'M19 12a7 7 0 11-2.200-5.100M19 4v4.500h-4.500',trash:'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13',copy:'M8 8h12v12H8zM16 8V4H4v12h4',more:'M5 12a1 1 0 102 0a1 1 0 10-2 0M11 12a1 1 0 102 0a1 1 0 10-2 0M17 12a1 1 0 102 0a1 1 0 10-2 0',x:'M6 6l12 12M18 6L6 18',up:'M6 15l6-6 6 6',down:'M6 9l6 6 6-6',insert:'M6 3h8l4 4v14H6zM12 10v7M8.500 13.500h7',extract:'M12 15V4M8 8l4-4 4 4M5 14v6h14v-6',moon:'M20 14.500A8 8 0 019.500 4a8 8 0 1010.500 10.500z',print:'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',bold:'M7 4h6a4 4 0 010 8H7zM7 12h7a4 4 0 010 8H7z',italic:'M10 4h8M6 20h8M14 4l-4 16',left:'M4 6h16M4 12h10M4 18h13',center:'M4 6h16M7 12h10M5.500 18h13',right:'M4 6h16M10 12h10M7 18h13',lock:'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3'};
  const ic=S.icon=n=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','i');s.innerHTML='<path d="'+(I[n]||'')+'"/>';return s;};
  const TOOLS=[['select','Select','V'],['hand','Pan','H'],0,['edittext','Edit text','E'],['text','Add text','T'],['image','Image','I'],['sign','Sign','G'],['stamp','Stamp',''],0,['highlight','Highlight','1'],['underline','Underline','2'],['strike','Strikethrough','3'],['note','Comment','N'],0,['ink','Draw','D'],['rect','Rectangle','R'],['ellipse','Ellipse','O'],['line','Line','L'],['arrow','Arrow','A'],['eraser','Eraser','X'],0,['redact','Redact','B']];
  const NAMES={textedit:'Edited text',highlight:'Highlight',underline:'Underline',strike:'Strikethrough',squiggly:'Squiggly',ink:'Drawing',rect:'Rectangle',ellipse:'Ellipse',line:'Line',arrow:'Arrow',text:'Text box',note:'Comment',image:'Image',stamp:'Stamp',redact:'Redaction'};
  const DEF={text:{color:'#16202c',size:14,font:'sans',bold:false,italic:false,align:'left',opacity:1},highlight:{color:'#ffe14d',opacity:.6},underline:{color:'#1f7a4d',opacity:1},strike:{color:'#d92d20',opacity:1},ink:{color:'#1d4ed8',width:2.5,opacity:1},rect:{stroke:'#d92d20',fill:null,width:2,opacity:1},ellipse:{stroke:'#d92d20',fill:null,width:2,opacity:1},line:{color:'#d92d20',width:2,opacity:1},arrow:{color:'#d92d20',width:2,opacity:1},note:{color:'#ffd60a'},redact:{color:'#000000'}};
  const ls=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem('pcs_'+k));localStorage.setItem('pcs_'+k,JSON.stringify(v));}catch(e){return null;}};
  S.store=ls;S.def=Object.assign({},DEF,ls('def')||{});S.sel=[];
  let root,body,left,right,tabs,strip,zoomLbl,saveBtn,pageLbl,status,panel=ls('panel')||'pages';

  /* ---------- small helpers ---------- */
  S.toast=function(m,act){S.untoast();let t=S._toast=h('div',{class:'st-toast',role:'status'},h('span',{},m));if(act)t.append(h('button',{type:'button',onclick:()=>{t.remove();act[1]();}},act[0]));(root&&!root.hidden?root:document.body).append(t);setTimeout(()=>t.remove(),act?9000:Math.min(8000,2600+m.length*35));};
  S.untoast=()=>{if(S._toast)S._toast.remove();S._toast=null;};
  S.fail=e=>{if(e&&e.name==='CancelError')return;console.error(e);S.toast(e&&e.message||String(e));};
  const btn=(icon,label,fn,o)=>h('button',Object.assign({type:'button',class:'b',title:label,'aria-label':label,onclick:e=>{Promise.resolve().then(()=>fn(e)).catch(S.fail);}},o),ic(icon));
  S.modal=function(title,content,buttons,opt){
    return new Promise(res=>{
      const last=document.activeElement,done=v=>{bk.remove();document.removeEventListener('keydown',key,true);try{last&&last.focus({preventScroll:true});}catch(e){}res(v);};
      const f=h('div',{class:'st-foot'},buttons.map(b=>h('button',{type:'button',class:b.primary?'go2':'sec'+(b.danger?' danger':''),onclick:async()=>{const v=b.value===undefined?b.label:typeof b.value==='function'?await b.value():b.value;if(v!==undefined)done(v);}},b.label)));
      const bk=h('div',{class:'st-back',role:'dialog','aria-modal':'true','aria-label':title,onpointerdown:e=>{if(e.target===bk)done(null);}},h('div',{class:'st-dlg '+(opt&&opt.cls||'')},h('h2',{},title),content,f));
      const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();done(null);}else if(e.key==='Enter'&&!/TEXTAREA|BUTTON/.test(e.target.tagName)){const p=f.querySelector('.go2');if(p){e.preventDefault();p.click();}}
        else if(e.key==='Tab'){const l=[...bk.querySelectorAll('button,input,select,textarea,canvas[tabindex]')].filter(x=>x.offsetParent);const a=l[0],z=l[l.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus();}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}}};
      document.addEventListener('keydown',key,true);(root&&!root.hidden?root:document.body).append(bk);const a=bk.querySelector('input,textarea,.go2');if(a)a.focus();
    });
  };
  S.confirm=(t,m,ok,o)=>S.modal(t,h('p',{},m),[{label:'Cancel',value:null},Object.assign({label:ok,primary:true,value:true},o)]);
  S.askPassword=again=>{const i=h('input',{type:'password',placeholder:'Password','aria-label':'Password',autocomplete:'off'});return S.modal('This PDF is locked',h('div',{},h('p',{},again?'That password did not work. Try again.':'Enter the password to open it.'),i),[{label:'Cancel',value:null},{label:'Open',primary:true,value:()=>i.value}]);};

  /* ---------- shell ---------- */
  function build(){
    root=h('div',{id:'studio',hidden:true,class:(mac&&D?'mac ':'')+(D?'desk':'')});
    tabs=h('div',{class:'st-tabs',role:'tablist','aria-label':'Open documents'});
    saveBtn=h('button',{type:'button',class:'go2 sv',onclick:()=>S.cmd.save().catch(S.fail)},'Save');
    zoomLbl=h('button',{type:'button',class:'zl',title:'Zoom',onclick:e=>menu(e.currentTarget,[['Fit width',()=>V.fit('width'),K+'0'],['Fit page',()=>V.fit('page'),K+'9'],0,...[50,75,100,125,150,200,400].map(z=>[z+'%',()=>V.setZoom(z/100)])])},'100%');
    const top=h('div',{class:'st-top'},btn('side','Sidebar',()=>S.cmd.sidebar()),btn('home','All tools',()=>S.hide()),tabs,h('div',{class:'sp'}),
      btn('undo','Undo '+K+'Z',()=>S.cmd.undo(),{id:'st-undo'}),btn('redo','Redo '+(mac?'⇧⌘Z':'Ctrl+Y'),()=>S.cmd.redo(),{id:'st-redo'}),h('i',{class:'dv'}),
      btn('minus','Zoom out',()=>V.setZoom(V.zoom/1.2)),zoomLbl,btn('plus','Zoom in',()=>V.setZoom(V.zoom*1.2)),h('i',{class:'dv'}),
      btn('search','Find '+K+'F',()=>S.cmd.find()),btn('more','More',e=>moreMenu(e.currentTarget)),saveBtn,btn('insp','Inspector',()=>S.cmd.inspector()));
    strip=h('div',{class:'st-tools',role:'toolbar','aria-label':'Tools'},TOOLS.map(t=>t?h('button',{type:'button',class:'t','data-t':t[0],title:t[1]+(t[2]?'  '+t[2]:''),'aria-label':t[1],onclick:()=>S.setTool(t[0])},ic(t[0]),h('span',{},t[1])):h('i',{class:'dv'})));
    left=h('aside',{class:'st-left','aria-label':'Navigation'});right=h('aside',{class:'st-right','aria-label':'Inspector'});
    const canvas=h('div',{class:'st-canvas',tabindex:0,'aria-label':'Document'});
    pageLbl=h('input',{class:'pn',value:'1','aria-label':'Page number',onkeydown:e=>{if(e.key==='Enter'){V.goto((parseInt(e.target.value,10)||1)-1);canvas.focus();}},onfocus:e=>e.target.select()});
    status=h('span',{});
    body=h('div',{class:'st-body'},left,h('div',{class:'st-main',role:'main'},canvas,h('div',{class:'st-pager'},btn('up','Previous page',()=>V.goto(V.cur-1)),pageLbl,status,btn('down','Next page',()=>V.goto(V.cur+1)))),right);
    root.append(top,strip,body);document.body.append(root);V.mount(canvas);
    let was=null;const fit=()=>{const k=(innerWidth<680?2:0)+(innerWidth<1000?1:0);if(k===was)return;was=k;body.classList.toggle('nl',k>1||ls('left')===false);body.classList.toggle('nr',k>0||ls('right')===false);};
    fit();addEventListener('resize',fit);
  }
  function menu(anchor,items,at){
    closeMenu();const r=at||anchor.getBoundingClientRect(),m=h('div',{class:'st-menu',role:'menu'},items.map(i=>i?h('button',{type:'button',role:'menuitem',disabled:i[3]===false,onclick:()=>{closeMenu();Promise.resolve().then(i[1]).catch(S.fail);}},h('span',{},i[0]),i[2]?h('kbd',{},i[2]):null):h('hr',{})));
    root.append(m);const w=m.offsetWidth,H=m.offsetHeight;m.style.left=Math.max(8,Math.min(innerWidth-w-8,at?at.left:r.right-w))+'px';m.style.top=Math.max(8,Math.min(innerHeight-H-8,(at?at.top:r.bottom+6)))+'px';S._menu=m;m.querySelector('button').focus();
    m.onkeydown=e=>{const l=[...m.querySelectorAll('button:not([disabled])')],k=l.indexOf(document.activeElement);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();l[(k+(e.key==='ArrowDown'?1:-1)+l.length)%l.length].focus();}else if(e.key==='Escape'){e.stopPropagation();closeMenu();}};
  }
  S.menu=menu;function closeMenu(){if(S._menu){S._menu.remove();S._menu=null;}}
  document.addEventListener('pointerdown',e=>{if(S._menu&&!S._menu.contains(e.target))closeMenu();},true);
  const moreMenu=a=>menu(a,[['Open…',S.cmd.open,K+'O'],['Save as…',S.cmd.saveAs,mac?'⇧⌘S':'Ctrl+Shift+S'],['Export flattened copy…',S.cmd.exportFlat],['Print…',S.cmd.print,K+'P'],0,['Insert pages from file…',S.cmd.insertFile],['Combine all open documents',S.cmd.combine,'',S.docs.length>1],0,['Compress…',()=>S.sendTo('compress')],['Recognize text (OCR)…',()=>S.sendTo('ocr')],['Convert to Word…',()=>S.sendTo('pdf2word')],['Password protect…',()=>S.sendTo('protect')],['All tools and commands…',S.cmd.palette,K+'K'],0,['Light / dark appearance',()=>document.getElementById('theme-toggle').click()],['Keyboard shortcuts',S.cmd.shortcuts,'?']]);

  /* ---------- show / hide ---------- */
  S.show=function(){if(!root)build();root.hidden=false;document.body.classList.add('studio-on');if(S.active)V.sync();desk();};
  S.hide=function(){if(!root||root.hidden)return;closeMenu();root.hidden=true;document.body.classList.remove('studio-on');S.emit('hidden');};
  S.visible=()=>!!root&&!root.hidden;
  S.root=()=>root;

  /* ---------- side panels ---------- */
  const P={pages:'Pages',outline:'Outline',search:'Find',comments:'Comments'};
  let seen=null,anchorSel=0;S.pageSel=new Set();
  function renderLeft(){
    if(!root)return;left.textContent='';if(seen){seen.disconnect();seen=null;}
    left.append(h('div',{class:'st-seg',role:'tablist'},Object.entries(P).map(([k,n])=>h('button',{type:'button',role:'tab','aria-selected':String(k===panel),'aria-label':n,title:n,onclick:()=>S.panel(k)},ic(k)))));
    const box=h('div',{class:'st-pane '+panel});left.append(box);if(S.active){({pages:thumbs,outline,search,comments})[panel](box);if(panel!=='search')paintHits();}
  }
  S.panel=function(k){panel=k;ls('panel',k);body.classList.remove('nl');ls('left',true);renderLeft();};
  const thumbCache=new Map();let tq=Promise.resolve();
  function thumbKey(p){const o=S.objs(p.id);return S.active.id+p.id+'|'+p.rot+'|'+(o.length?JSON.stringify(o).length+':'+o.map(x=>x.id+(x.dx||'')+(x.r||x.p||'')).join():'');}
  async function drawThumb(p,el){
    const doc=S.active,k=thumbKey(p);if(el.dataset.k===k)return;el.dataset.k=k;const g=S.geo(p,doc),W=132*Math.min(2,devicePixelRatio||1),s=Math.min(W/g.w,W*1.4/g.h),c=h('canvas');c.width=g.w*s;c.height=g.h*s;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
    if(p.src!=null){const o=S.pageSource(p);if(o)await o.ready;const pg=o&&o.page||await doc.pdfs.get(p.src).getPage(p.index+1);await pg.render({canvasContext:x,viewport:pg.getViewport({scale:s,rotation:g.rot}),annotationMode:pdfjsLib.AnnotationMode.ENABLE_STORAGE}).promise;}
    const os=S.objs(p.id);if(os.length){const im=new Image();const t=os.filter(o=>o.type!=='image'&&o.type!=='stamp').map(o=>S.svg(o,doc)).join('').replace(/class="fat"/g,'fill="none" stroke="none"');im.src='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+c.width+'" height="'+c.height+'" viewBox="0 0 '+g.w+' '+g.h+'"><g transform="matrix('+g.m.join(' ')+')">'+t+'</g></svg>');await im.decode().then(()=>x.drawImage(im,0,0)).catch(()=>{});
      for(const o of os)if((o.type==='image'||o.type==='stamp')&&doc.images[o.img]){const m=new Image();m.src=doc.images[o.img].url;await m.decode().catch(()=>{});const f=L.frame(L.norm(o.r),o.rot||0);x.save();x.scale(s,s);x.transform(...g.m);x.transform(...f.m);try{x.drawImage(m,0,0,f.w,f.h);}catch(e){}x.restore();}}
    el.querySelector('canvas')?.remove();el.prepend(c);
  }
  function thumbs(box){
    const doc=S.active,list=h('div',{class:'th-list',role:'listbox','aria-multiselectable':'true','aria-label':'Pages'});
    seen=new IntersectionObserver(es=>es.forEach(e=>{e.target.__vis=e.isIntersecting;if(e.isIntersecting){const el=e.target;tq=tq.then(()=>el.isConnected&&el.__vis&&S.active===doc?drawThumb(el.__p,el.firstChild):0).catch(()=>{});}}),{root:box,rootMargin:'300px'});
    doc.state.pages.forEach((p,i)=>{const g=S.geo(p,doc),s=Math.min(132/g.w,185/g.h),t=h('div',{class:'th',role:'option',tabindex:i===V.cur?0:-1,draggable:true,'aria-label':'Page '+(i+1),'aria-selected':String(S.pageSel.has(p.id)),onclick:e=>pickPage(e,i),oncontextmenu:e=>{e.preventDefault();if(!S.pageSel.has(p.id))pickPage({},i);pageMenu({left:e.clientX,top:e.clientY});},onkeydown:e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();const n=Math.max(0,Math.min(doc.state.pages.length-1,i+(e.key==='ArrowDown'?1:-1)));pickPage({shiftKey:e.shiftKey},n);const x=list.children[n];x&&x.focus();}else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();e.stopPropagation();S.cmd.deletePages();}},
      ondragstart:e=>{if(!S.pageSel.has(p.id))pickPage({},i);e.dataTransfer.setData('text/pcs-pages','1');e.dataTransfer.effectAllowed='move';},ondragover:e=>{if(e.dataTransfer.types.includes('text/pcs-pages')){e.preventDefault();const r=t.getBoundingClientRect(),b=e.clientY>r.top+r.height/2;list.querySelectorAll('.da,.db').forEach(x=>x.classList.remove('da','db'));t.classList.add(b?'db':'da');}},ondragleave:()=>t.classList.remove('da','db'),ondrop:e=>{if(!e.dataTransfer.types.includes('text/pcs-pages'))return;e.preventDefault();e.stopPropagation();const b=t.classList.contains('db');S.movePages([...S.pageSel],i+(b?1:0));}},
      h('div',{class:'tc',style:'width:'+Math.round(g.w*s)+'px;height:'+Math.round(g.h*s)+'px'}),h('span',{},String(i+1)));t.__p=p;list.append(t);seen.observe(t);});
    box.append(list);box.append(h('div',{class:'th-bar'},btn('plus','Insert blank page',()=>S.cmd.insertBlank()),btn('insert','Insert pages from file',()=>S.cmd.insertFile()),btn('rotate','Rotate',()=>S.cmd.rotate()),btn('copy','Duplicate',()=>S.cmd.duplicatePages()),btn('extract','Extract to new document',()=>S.cmd.extractPages()),btn('trash','Delete pages',()=>S.cmd.deletePages())));markThumb();
  }
  function pickPage(e,i){const pg=S.active.state.pages,id=pg[i].id;if(e.shiftKey){S.pageSel=new Set();for(let k=Math.min(anchorSel,i);k<=Math.max(anchorSel,i);k++)S.pageSel.add(pg[k].id);}else if(e.metaKey||e.ctrlKey){S.pageSel.has(id)?S.pageSel.delete(id):S.pageSel.add(id);anchorSel=i;}else{S.pageSel=new Set([id]);anchorSel=i;}V.goto(i);markThumb();}
  function markThumb(){if(panel!=='pages'||!left)return;left.querySelectorAll('.th').forEach((t,i)=>{t.classList.toggle('cur',i===V.cur);t.setAttribute('aria-selected',String(S.pageSel.has(t.__p.id)));if(i===V.cur&&!t.matches(':hover'))t.scrollIntoView({block:'nearest'});});}
  const pageMenu=at=>menu(null,[['Rotate right',()=>S.cmd.rotate(90)],['Rotate left',()=>S.cmd.rotate(270)],['Duplicate',S.cmd.duplicatePages],['Extract to new document',S.cmd.extractPages],0,['Insert blank page after',S.cmd.insertBlank],['Insert pages from file…',S.cmd.insertFile],0,['Delete',S.cmd.deletePages]],at);
  async function outline(box){
    const pdf=S.active.pdfs.get(S.active.main),o=await pdf.getOutline();if(!o||!o.length){box.append(h('p',{class:'em'},'This PDF has no bookmarks. '),h('button',{type:'button',class:'lk',onclick:()=>S.sendTo('bookmarks')},'Add bookmarks'));return;}
    const go=async it=>{let d=it.dest;if(typeof d==='string')d=await pdf.getDestination(d);if(!d)return;const n=typeof d[0]==='object'?await pdf.getPageIndex(d[0]):d[0],i=S.active.state.pages.findIndex(p=>p.src===S.active.main&&p.index===n);if(i<0)S.toast('That page was removed.');else V.goto(i);};
    const add=(l,lv)=>l.forEach(it=>{box.append(h('button',{type:'button',class:'ol',style:'padding-left:'+(10+lv*14)+'px',onclick:()=>go(it).catch(S.fail)},it.title||'(untitled)'));if(it.items&&lv<6)add(it.items,lv+1);});add(o,0);
  }
  let sq='',sopt={},hits=[],hi=-1,srun=0;
  function search(box){
    const q=h('input',{type:'search',value:sq,placeholder:'Find in document','aria-label':'Find in document',oninput:()=>{sq=q.value;clearTimeout(q.t);q.t=setTimeout(run,180);},onkeydown:e=>{if(e.key==='Enter'){e.preventDefault();S.nextHit(e.shiftKey?-1:1);}}}),to=h('input',{type:'text',placeholder:'Replace with','aria-label':'Replace with'}),info=h('p',{class:'em',role:'status'}),list=h('div',{class:'hl'});
    const opt=(k,n,t)=>h('button',{type:'button',class:'chip'+(sopt[k]?' on':''),title:t,'aria-pressed':String(!!sopt[k]),onclick:e=>{sopt[k]=!sopt[k];e.currentTarget.classList.toggle('on',sopt[k]);e.currentTarget.setAttribute('aria-pressed',String(sopt[k]));run();}},n);
    async function run(){const me=++srun;hits=[];hi=-1;list.textContent='';info.textContent=sq?'Searching…':'';paintHits();if(!sq)return;
      try{hits=await S.search(sq,Object.assign({stop:()=>me!==srun},sopt),(hs)=>{if(me!==srun)return;hs.forEach(x=>{if(list.childElementCount<500)list.append(h('button',{type:'button',onclick:()=>{hi=hits.indexOf(x);show();}},h('b',{},String(x.page)),h('span',{},x.ctx[0],h('mark',{},x.ctx[1]),x.ctx[2])));});info.textContent=list.childElementCount+' found so far…';});}catch(e){info.textContent=e.message;return;}
      if(me!==srun)return;info.textContent=hits.length?hits.length+(hits.length===1?' match':' matches'):'No matches. If this is a scan, run text recognition (OCR) first.';paintHits();if(hits.length){hi=hits.findIndex(x=>x.page-1>=V.cur);if(hi<0)hi=0;show();}}
    const all=(type,label)=>()=>{if(!hits.length)return;const ob=Object.assign({},S.active.state.objects);hits.forEach(x=>{ob[x.pid]=(ob[x.pid]||[]).concat(Object.assign({id:S.id(),type,quads:[x.quad],rot:S.geo(S.active.state.pages[x.page-1]).rot,time:Date.now()},S.def[type]));});S.commit(label,{objects:ob});S.toast(hits.length+(type==='redact'?' matches marked for redaction. They are removed when you save.':' matches highlighted.'));};
    box.append(q,h('div',{class:'row'},opt('matchCase','Aa','Match case'),opt('regex','.*','Regular expression'),h('i',{class:'sp'}),btn('up','Previous match',()=>S.nextHit(-1)),btn('down','Next match',()=>S.nextHit(1))),to,h('div',{class:'row'},h('button',{type:'button',class:'sec',onclick:async()=>{if(!sq)return;const n=await S.replace(sq,to.value,sopt);S.toast(n?n+' replaced.':'Nothing to replace.');run();}},'Replace all'),h('button',{type:'button',class:'sec',onclick:all('highlight','Highlight matches')},'Highlight'),h('button',{type:'button',class:'sec',onclick:all('redact','Redact matches')},'Redact')),info,list);
    S._find={q,run,set:v=>{sq=v;q.value=v;return run();}};if(sq)run();q.focus();q.select();
  }
  function show(){const x=hits[hi];if(!x)return;V.goto(x.page-1,x.quad);paintHits();[...left.querySelectorAll('.hl button')].forEach((b,i)=>{b.classList.toggle('on',i===hi);if(i===hi)b.scrollIntoView({block:'nearest'});});}
  S.nextHit=n=>{if(!hits.length)return;hi=(hi+n+hits.length)%hits.length;show();};
  function paintHits(){V.live.forEach(l=>{if(S.tool==='edittext')return;V.marks(l,panel==='search'?hits.filter(x=>x.pid===l.p.id).map(x=>Object.assign(x.quad.slice(),{cls:x===hits[hi]?'hit cur':'hit'})):[]);});}
  function comments(box){
    let n=0;S.active.state.pages.forEach((p,i)=>S.objs(p.id).forEach(o=>{n++;const t=o.text||o.comment||'';box.append(h('button',{type:'button',class:'cm'+(S.sel.includes(o.id)?' on':''),onclick:()=>{S.setTool('select');V.goto(i,S.boxOf(o));S.select([o.id]);}},h('i',{class:'dot',style:'background:'+(o.color||o.stroke||'#888')}),h('span',{},h('b',{},NAMES[o.type]||o.type),h('small',{},'Page '+(i+1)+(o.author?' · '+o.author:'')),t?h('em',{},t.slice(0,140)):null)));}));
    if(!n)box.append(h('p',{class:'em'},'Highlights, comments, drawings and edits you add are listed here.'));
  }

  /* ---------- inspector ---------- */
  const SW=['#16202c','#d92d20','#e8590c','#ffe14d','#1f7a4d','#0b7a75','#1d4ed8','#7c3aed','#ffffff'];
  function renderRight(){
    if(!root)return;if(right.contains(document.activeElement)&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&right.__k===sigKey())return;
    right.textContent='';right.__k=sigKey();const d=S.active;if(!d)return;const os=S.sel.map(id=>S.find(id)).filter(Boolean).map(x=>x.o),o=os[0],line=S.target;
    const t=o?o.type:line?'textedit':S.def[S.tool]?S.tool:null;if(!t){docInfo(d);return;}
    const v=o||(line?S.lineEdit(line.line,line.line.text):Object.assign({},S.def[t]));
    const set=(k,x,m)=>{
      if(os.length){S.patch(os.map(z=>z.id),z=>{const q={[k]:x};if(z.type==='textedit'&&(k==='font'||k==='bold'||k==='italic'))q.keepFont=false;const n=Object.assign({},z,q);if(z.type==='text')q.r=S.fitText(n);return q;},'Change '+k,{merge:m?k+S.sel:null});}
      else if(line){const e=S.add(line.pid,S.lineEdit(line.line,line.line.text,Object.assign({[k]:x},/font|bold|italic/.test(k)?{keepFont:false}:{})),'Edit text');S.target=null;S.select([e.id]);}
      if(S.def[t]&&t!=='textedit'){S.def[t]=Object.assign({},S.def[t],{[k]:x});ls('def',S.def);}
      if(!os.length&&!line)renderRight();
    };
    right.append(h('h3',{},os.length>1?os.length+' items':NAMES[t]||t));
    const f=(n,...e)=>h('div',{class:'f'},h('label',{},n),h('div',{class:'row'},...e));
    const colors=(k,none)=>[none?h('button',{type:'button',class:'sw none'+(!v[k]?' on':''),title:'None','aria-label':'None',onclick:()=>set(k,null)}):null,...SW.map(c=>h('button',{type:'button',class:'sw'+(v[k]===c?' on':''),title:c,'aria-label':'Color '+c,style:'--c:'+c,onclick:()=>set(k,c)})),h('input',{type:'color',value:/^#[0-9a-f]{6}$/i.test(v[k]||'')?v[k]:'#000000','aria-label':'Custom color',oninput:e=>set(k,e.target.value,true)})].filter(Boolean);
    const slide=(k,a,b,s,u)=>{const out=h('output',{},u(v[k]));return [h('input',{type:'range',min:a,max:b,step:s,value:String(v[k]),'aria-label':k,oninput:e=>{out.textContent=u(+e.target.value);set(k,+e.target.value,true);}}),out];};
    if(t==='text'||t==='textedit'){
      right.append(f('Font',h('select',{'aria-label':'Font',onchange:e=>set('font',e.target.value)},[['sans','Sans'],['serif','Serif'],['mono','Mono']].map(([a,b])=>h('option',{value:a,selected:v.font===a},b))),h('input',{type:'number',min:4,max:300,step:1,value:String(Math.round((v.size||14)*10)/10),'aria-label':'Size',onchange:e=>set('size',Math.max(4,Math.min(300,+e.target.value||14)))})),
        f('Style',...['bold','italic'].map(k=>btn(k,k[0].toUpperCase()+k.slice(1),()=>set(k,!v[k]),{class:'b'+(v[k]?' on':'')})),...(t==='text'?['left','center','right'].map(k=>btn(k,'Align '+k,()=>set('align',k),{class:'b'+((v.align||'left')===k?' on':'')})):[])));
      if(t==='textedit')right.append(h('p',{class:'em'},v.keepFont===false?'Uses a bundled font.':'Keeps the document’s own font when it has the letters you type.'));
    }
    if('color' in v||t==='textedit')right.append(f('Color',...colors('color')));
    if('stroke' in v)right.append(f('Outline',...colors('stroke',true)),f('Fill',...colors('fill',true)));
    if(t==='text')right.append(f('Background',...colors('bg',true)));
    if(v.width!=null)right.append(f('Thickness',...slide('width',.5,20,.5,x=>x+' pt')));
    if(v.opacity!=null)right.append(f('Opacity',...slide('opacity',.1,1,.05,x=>Math.round(x*100)+'%')));
    if(o&&os.length===1&&!/^(text|textedit|redact)$/.test(t))right.append(f('Comment',h('textarea',{rows:3,value:(t==='note'?o.text:o.comment)||'',placeholder:'Add a comment',oninput:e=>S.patch(o.id,{[t==='note'?'text':'comment']:e.target.value},'Comment',{merge:'c'+o.id})})));
    if(t==='redact')right.append(h('p',{class:'em'},'Text and images under these boxes are permanently removed from the saved file, not just covered.'));
    if(os.length)right.append(h('div',{class:'row acts'},t!=='textedit'?h('button',{type:'button',class:'sec',onclick:()=>S.cmd.duplicate()},'Duplicate'):null,h('button',{type:'button',class:'sec danger',onclick:()=>S.removeObjs(S.sel)},t==='textedit'?'Restore original':'Delete')));
  }
  const sigKey=()=>S.sel.join()+'|'+S.tool+'|'+(S.active&&S.active.id);
  function docInfo(d){
    const m=d.state.meta||{},f=(k,n)=>h('div',{class:'f'},h('label',{for:'st-m-'+k},n),h('input',{id:'st-m-'+k,type:'text',value:m[k]!=null?m[k]:(d.info&&d.info[k])||'',onchange:e=>S.commit('Edit properties',{meta:Object.assign({},S.active.state.meta,{[k]:e.target.value})})}));
    if(!d.info){d.info={};d.pdfs.get(d.main).getMetadata().then(r=>{const i=r.info||{};d.info={title:i.Title,author:i.Author,subject:i.Subject,keywords:i.Keywords,producer:i.Producer,ver:i.PDFFormatVersion};if(S.active===d)renderRight();}).catch(()=>{});}
    const g=S.geo(d.state.pages[Math.min(Math.max(0,V.cur||0),d.state.pages.length-1)]);
    right.append(h('h3',{},'Document'),h('dl',{},...[['Pages',d.state.pages.length],['Page size',Math.round(g.w/72*25.4)+' × '+Math.round(g.h/72*25.4)+' mm'],['File size',(d.size/1048576>=1?(d.size/1048576).toFixed(1)+' MB':Math.max(1,Math.round(d.size/1024))+' KB')],['PDF version',d.info.ver||'']].filter(x=>x[1]!=='').flatMap(([a,b])=>[h('dt',{},a),h('dd',{},String(b))])),f('title','Title'),f('author','Author'),f('subject','Subject'),f('keywords','Keywords'));
    const n=[];if(d.signed)n.push('This file has a digital signature. Saving changes will invalidate it.');if(d.encrypted)n.push('This file was locked. Copies you save from here have no password. Use Password protect to add one.');if(d.readonly)n.push(d.readonly);n.forEach(x=>right.append(h('p',{class:'warn'},x)));
  }

  /* ---------- refresh ---------- */
  function chrome(){
    if(!root)return;const d=S.active;tabs.textContent='';
    S.docs.forEach(x=>tabs.append(h('div',{class:'tab'+(x===d?' on':'')},h('button',{type:'button',role:'tab','aria-selected':String(x===d),title:x.path||x.name,onclick:()=>x!==S.active&&S.activate(x)},(S.dirty(x)?'• ':'')+x.name),btn('x','Close '+x.name,()=>S.close(x)))));
    tabs.append(btn('plus','Open another PDF',()=>S.cmd.open()));
    if(d){document.getElementById('st-undo').disabled=!d.undo.length;document.getElementById('st-redo').disabled=!d.redo.length;status.textContent='/ '+d.state.pages.length;saveBtn.disabled=!S.dirty(d);if(document.activeElement!==pageLbl)pageLbl.value=(V.cur||0)+1;}
    desk();
  }
  function desk(){const d=S.active;if(D)D.state({visible:S.visible(),name:d&&d.name,path:d&&d.path,dirty:S.docs.filter(S.dirty).map(x=>x.name),cur:!!d&&S.dirty(d)});}
  let lt=0;
  S.on('change',e=>{if(!root)return;chrome();renderRight();const st=S.active&&S.active.state,pv=e.prev;
    if(e.all||!pv||pv.pages!==st.pages)renderLeft();else if(panel==='comments')renderLeft();else if(panel==='pages'){clearTimeout(lt);lt=setTimeout(()=>{left.querySelectorAll('.th').forEach(t=>{if(t.__vis&&pv.objects[t.__p.id]!==S.active?.state.objects[t.__p.id]||t.firstChild.dataset.k&&t.firstChild.dataset.k!==thumbKey(t.__p)&&t.__vis)tq=tq.then(()=>drawThumb(t.__p,t.firstChild)).catch(()=>{});});},350);}});
  S.on('page',()=>{chrome();markThumb();});S.on('zoom',z=>{if(zoomLbl)zoomLbl.textContent=Math.round(z*100)+'%';});
  S.on('drawn',l=>{if(panel==='search'&&hits.length)paintHits();});
  S.on('sel',()=>{renderRight();if(panel==='comments')renderLeft();});S.on('tool',t=>{strip.querySelectorAll('.t').forEach(b=>{const on=b.dataset.t===t;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});renderRight();if(t!=='edittext')paintHits();});
  S.on('info',renderRight);

  /* ---------- files ---------- */
  const pick=(accept,multiple)=>new Promise(r=>{const i=h('input',{type:'file',accept,multiple:!!multiple});i.style.display='none';document.body.append(i);i.onchange=()=>{r([...i.files]);i.remove();};i.oncancel=()=>{r([]);i.remove();};i.click();});
  S.pick=pick;
  S.openFile=async function(f){S.show();const t=S.root();t.classList.add('loading');try{return await S.open(new Uint8Array(await f.arrayBuffer()),f.name,{path:f.path||null});}finally{t.classList.remove('loading');if(!S.active)S.hide();}};
  S.openBytes=(b,name,path)=>S.openFile({name,path,arrayBuffer:async()=>b});
  S.openPath=async function(p){const ex=S.docs.find(d=>d.path===p);if(ex){S.show();S.activate(ex);return ex;}const r=await D.read(p);return S.openBytes(r.bytes,r.name,r.path);};
  S.close=async function(d,force){
    if(S.dirty(d)&&!force){S.activate(d);const r=await S.modal('Save changes to “'+d.name+'”?',h('p',{},'Your changes will be lost if you don’t save them.'),[{label:'Don’t save',value:'no',danger:true},{label:'Cancel',value:null},{label:'Save',value:'yes',primary:true}]);if(!r)return false;if(r==='yes'&&!(await S.cmd.save()))return false;}
    const i=S.docs.indexOf(d);S.docs.splice(i,1);d.pdfs.forEach((p,k)=>{p.destroy();S.call('dropSource',k);});d.over.forEach(o=>o.pdf&&o.pdf.destroy());Object.values(d.images).forEach(m=>URL.revokeObjectURL(m.url));
    if(S.active===d){S.active=null;const n=S.docs[Math.min(i,S.docs.length-1)];if(n)S.activate(n);else{V.reset();S.hide();}}chrome();return true;
  };
  async function reload(d,bytes){
    const src=S.id('s');await S.call('addSource',src,bytes);const pdf=await pdfjsLib.getDocument({data:bytes.slice()}).promise,old=[...d.pdfs];
    const i=S.docs.indexOf(d);S.docs.splice(i,1);old.forEach(([k,p])=>{p.destroy();S.call('dropSource',k);});pdf.destroy();await S.call('dropSource',src);
    const n=await S.open(bytes,d.name,{path:d.path});S.docs.splice(S.docs.indexOf(n),1);S.docs.splice(i,0,n);n.view=Object.assign({},d.view);S.activate(n);return n;
  }
  S.reload=reload;
  S.write=async function(opt){
    opt=opt||{};const d=S.active;if(!d)return false;if(document.activeElement&&document.activeElement.isContentEditable)document.activeElement.blur();
    if(d.saving)return d.saving;
    const job=(async()=>{
      let as=opt.as||!d.path;const reds=Object.values(d.state.objects).flat().filter(o=>o.type==='redact').length;
      if(reds&&!opt.quiet){const r=await S.modal('Apply '+reds+(reds===1?' redaction?':' redactions?'),h('p',{},'The content under the black boxes will be permanently removed from the saved file. Keep your original if you may need it.'),[{label:'Cancel',value:null},!as&&d.path?{label:'Overwrite original',value:'over',danger:true}:null,{label:'Save a redacted copy',value:'copy',primary:true}].filter(Boolean));if(!r)return false;as=as||r==='copy';}
      if(!as&&d.signed&&!opt.quiet&&!d.okSigned){if(!await S.confirm('This PDF is digitally signed','Saving your changes will make the signature invalid.','Save anyway'))return false;d.okSigned=true;}
      if(!as&&d.encrypted&&!opt.quiet)as=true;
      const state=d.state;saveBtn&&saveBtn.classList.add('busy');
      let r;try{r=await S.build(d,opt.flatten?{flatten:true}:null);}finally{saveBtn&&saveBtn.classList.remove('busy');}
      const base=d.name.replace(/\.pdf$/i,''),name=as?base+(opt.flatten?'-flat':reds?'-redacted':d.path||!D?'-edited':'')+'.pdf':d.name;let out=null;
      if(opt.path){await D.write(opt.path,r.bytes);out={path:opt.path,name:opt.path.split(/[\\/]/).pop()};}
      else if(D){out=as?await D.saveAs(name,r.bytes):(await D.write(d.path,r.bytes),{path:d.path,name:d.name});if(!out)return false;}
      else{window.download?window.download(new Blob([r.bytes],{type:'application/pdf'}),name,'application/pdf'):0;const u=URL.createObjectURL(new Blob([r.bytes],{type:'application/pdf'})),a=h('a',{href:u,download:name});if(!opt.quiet)a.click();setTimeout(()=>URL.revokeObjectURL(u),6e4);out={name};}
      if(!opt.flatten){d.size=r.bytes.length;d.saved=state;if(out.path){d.path=out.path;d.name=out.name;}}
      const w=r.report.warnings.slice(0,2);S.toast('Saved '+out.name+(r.report.rasterized.length?'. Page '+r.report.rasterized.join(', ')+' was turned into an image so nothing hidden remains.':'')+(w.length?' '+w.join(' '):''));
      if(reds&&!opt.flatten&&D)await reload(d,r.bytes);
      chrome();return {ok:true,path:out.path,name:out.name,size:r.bytes.length,report:r.report};
    })();
    d.saving=job;try{return await job;}finally{d.saving=null;}
  };
  S.sendTo=async function(id){
    const d=S.active;let file=null;if(d){S.toast('Preparing…');const r=await S.build(d);file=new File([r.bytes],d.name,{type:'application/pdf'});}
    S.hide();if(file&&window.__amiyoUseIn&&window.__amiyoTools().some(t=>t.panel===id))window.__amiyoUseIn(id,file);else{const b=document.querySelector('#tabs [data-panel="'+id+'"]');if(b)b.click();}
  };

  /* ---------- pages ---------- */
  const chosen=()=>{const pg=S.active.state.pages,l=pg.filter(p=>S.pageSel.has(p.id));return l.length?l:[pg[Math.max(0,V.cur||0)]];};
  S.movePages=function(ids,to){const pg=S.active.state.pages,st=new Set(ids),mv=pg.filter(p=>st.has(p.id)),before=pg.slice(0,to).filter(p=>!st.has(p.id)),after=pg.slice(to).filter(p=>!st.has(p.id));S.commit('Move pages',{pages:[...before,...mv,...after]});};
  S.rotatePages=(ids,a)=>{const st=new Set(ids);S.commit('Rotate',{pages:S.active.state.pages.map(p=>st.has(p.id)?Object.assign({},p,{rot:(p.rot+a+360)%360}):p)});};
  S.deletePages=function(ids){const st=new Set(ids),pg=S.active.state.pages.filter(p=>!st.has(p.id));if(!pg.length)throw new Error('A PDF needs at least one page.');const ob=Object.assign({},S.active.state.objects);ids.forEach(i=>delete ob[i]);S.pageSel=new Set();S.commit('Delete pages',{pages:pg,objects:ob});};
  S.insertPages=function(at,add,label,objects){const pg=S.active.state.pages.slice();pg.splice(at,0,...add);S.pageSel=new Set(add.map(p=>p.id));S.commit(label||'Insert pages',{pages:pg,objects:Object.assign({},S.active.state.objects,objects)});V.goto(at);};
  S.dupPages=function(l){const ob={},pg=S.active.state.pages,add=l.map(p=>{const n=Object.assign({},p,{id:S.id('p')});ob[n.id]=S.objs(p.id).map(o=>Object.assign({},o,{id:S.id()}));return n;});S.insertPages(pg.indexOf(l[l.length-1])+1,add,'Duplicate pages',ob);};
  S.blank=function(at){const pg=S.active.state.pages,g=S.geo(pg[Math.min(Math.max(at-1,0),pg.length-1)]);S.insertPages(at,[{id:S.id('p'),src:null,index:0,rot:0,w:g.w,h:g.h}],'Insert blank page');};

  /* ---------- commands (toolbar, menu bar, shortcuts, palette, MCP) ---------- */
  const after=()=>{const c=chosen();return S.active.state.pages.indexOf(c[c.length-1])+1;};
  S.cmd={
    open:async()=>{if(D){const l=await D.openDialog();for(const p of l)await S.openPath(p);}else for(const f of await pick('application/pdf,.pdf',true))await S.openFile(f);},
    save:()=>S.write(),saveAs:()=>S.write({as:true}),exportFlat:()=>S.write({as:true,flatten:true}),
    close:()=>S.active?S.close(S.active):null,undo:()=>{const l=S.undo();if(l)S.toast('Undid: '+l);},redo:()=>S.redo(),
    find:()=>S.panel('search'),sidebar:()=>{const v=body.classList.toggle('nl');ls('left',!v);},inspector:()=>{const v=body.classList.toggle('nr');ls('right',!v);},
    zoomIn:()=>V.setZoom(V.zoom*1.2),zoomOut:()=>V.setZoom(V.zoom/1.2),actual:()=>V.setZoom(1),fitWidth:()=>V.fit('width'),fitPage:()=>V.fit('page'),
    selectAll:()=>{const p=S.active.state.pages[V.cur||0];S.select(S.objs(p.id).map(o=>o.id));},
    remove:()=>S.sel.length&&S.removeObjs(S.sel),
    duplicate:()=>{const n=[],ob=Object.assign({},S.active.state.objects);S.sel.forEach(id=>{const f=S.find(id);if(!f||f.o.type==='textedit')return;const c=Object.assign({},f.o,S.moved(f.o,12,-12),{id:S.id()});delete c.ref;ob[f.pid]=(ob[f.pid]||[]).concat(c);n.push(c.id);});if(n.length){S.commit('Duplicate',{objects:ob});S.select(n);}},
    rotate:a=>S.rotatePages(chosen().map(p=>p.id),typeof a==='number'?a:90),deletePages:()=>S.deletePages(chosen().map(p=>p.id)),duplicatePages:()=>S.dupPages(chosen()),insertBlank:()=>S.blank(after()),
    insertFile:async()=>{const at=after(),add=[];for(const f of await pick('application/pdf,.pdf',true))add.push(...await S.addSource(S.active,new Uint8Array(await f.arrayBuffer()),f.name));if(add.length)S.insertPages(at,add);},
    extractPages:async()=>{const l=chosen(),d=S.active,r=await S.build(d,{pages:S.input(d).pages.filter(p=>l.some(x=>x.id===p.id))});await S.open(r.bytes,d.name.replace(/\.pdf$/i,'')+'-pages.pdf');S.active.saved=null;chrome();},
    combine:async()=>{const parts=[];for(const d of S.docs)parts.push([d,(await S.build(d)).bytes]);const n=await S.open(parts[0][1],'Combined.pdf');const add=[];for(const [d,b] of parts.slice(1))add.push(...await S.addSource(n,b,d.name));S.insertPages(n.state.pages.length,add,'Combine');},
    print:async()=>{
      const d=S.active,r=await S.build(d,{flatten:true});if(D&&D.print)return D.print(d.name,r.bytes);
      const pdf=await pdfjsLib.getDocument({data:r.bytes}).promise,f=h('div',{id:'st-print'});for(let i=1;i<=pdf.numPages;i++){const p=await pdf.getPage(i),v=p.getViewport({scale:150/72}),c=h('canvas');c.width=v.width;c.height=v.height;await p.render({canvasContext:c.getContext('2d'),viewport:v,intent:'print'}).promise;const im=h('img',{src:c.toDataURL('image/jpeg',.92)});await im.decode();f.append(im);c.width=0;}
      document.body.append(f);window.print();setTimeout(()=>f.remove(),1000);},
    palette:()=>palette(),shortcuts:()=>S.modal('Keyboard shortcuts',h('div',{class:'keys'},[...TOOLS.filter(t=>t&&t[2]).map(t=>[t[1],t[2]]),['Save',K+'S'],['Find',K+'F'],['Undo',K+'Z'],['Command palette',K+'K'],['Zoom',K+'+ / '+K+'−'],['Fit width',K+'0'],['Nudge item','Arrow keys'],['Delete item','⌫'],['Next page','PgDn']].map(([a,b])=>h('div',{},h('span',{},a),h('kbd',{},b)))),[{label:'Done',primary:true,value:null}],{cls:'wide'}),
    theme:()=>document.getElementById('theme-toggle').click(),tools:()=>S.hide()
  };
  function palette(){
    const C=[['Open PDF…','open'],['Save','save'],['Save as…','saveAs'],['Export flattened copy…','exportFlat'],['Print…','print'],['Find and replace','find'],['Insert blank page','insertBlank'],['Insert pages from file…','insertFile'],['Extract selected pages','extractPages'],['Rotate pages','rotate'],['Duplicate pages','duplicatePages'],['Delete pages','deletePages'],['Fit width','fitWidth'],['Fit page','fitPage'],['Light / dark appearance','theme'],['Keyboard shortcuts','shortcuts']].map(([n,c])=>({n,g:'Command',f:()=>S.cmd[c]()})).concat(TOOLS.filter(Boolean).map(t=>({n:t[1],g:'Editor tool',f:()=>S.setTool(t[0])})),[...document.querySelectorAll('#tabs [data-panel]')].map(b=>({n:b.textContent.trim().replace(/^[^\w]+/,''),g:'Tool',f:()=>S.sendTo(b.dataset.panel)})));
    let list=[],k=0;const ul=h('div',{class:'pal',role:'listbox'}),q=h('input',{type:'text',placeholder:'Type a command or tool…','aria-label':'Command',oninput:()=>draw(),onkeydown:e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();k=(k+(e.key==='ArrowDown'?1:-1)+list.length)%list.length;mark();}}});
    const run=c=>{done();Promise.resolve().then(c.f).catch(S.fail);};let done=()=>{};
    const mark=()=>[...ul.children].forEach((x,i)=>{x.classList.toggle('on',i===k);if(i===k)x.scrollIntoView({block:'nearest'});});
    const draw=()=>{const w=q.value.toLowerCase().split(/\s+/).filter(Boolean);list=C.filter(c=>w.every(x=>c.n.toLowerCase().includes(x))).slice(0,60);k=0;ul.textContent='';list.forEach(c=>ul.append(h('button',{type:'button',role:'option',onclick:()=>run(c)},h('span',{},c.n),h('small',{},c.g))));mark();};draw();
    const p=S.modal('Commands',h('div',{},q,ul),[{label:'Run',primary:true,value:()=>{const c=list[k];if(c)setTimeout(()=>Promise.resolve().then(c.f).catch(S.fail),0);return true;}}],{cls:'palette'});done=()=>{const b=root.querySelector('.st-back');if(b)b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:false}));};return p.then(()=>{});
  }
  document.addEventListener('keydown',e=>{
    if(!S.visible()||S.root().querySelector('.st-back'))return;const t=e.target,ty=/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)&&!/^(range|checkbox|radio|color)$/.test(t.type)||t.isContentEditable,m=e.metaKey||e.ctrlKey,k=e.key.toLowerCase(),go=f=>{e.preventDefault();e.stopPropagation();Promise.resolve().then(f).catch(S.fail);};
    if(m){const c={s:e.shiftKey?'saveAs':'save',o:'open',f:'find',p:'print',k:'palette',0:'fitWidth',9:'fitPage','=':'zoomIn','+':'zoomIn','-':'zoomOut',w:D?null:undefined,g:null}[k];
      if(k==='g')return go(()=>S.nextHit(e.shiftKey?-1:1));if(c&&!e.altKey)return go(S.cmd[c]);
      if(ty)return;if(k==='z')return go(e.shiftKey?S.cmd.redo:S.cmd.undo);if(k==='y')return go(S.cmd.redo);if(k==='d')return go(S.cmd.duplicate);if(k==='a'&&S.tool==='select'&&S.objs(S.active.state.pages[V.cur||0].id).length&&S.sel.length)return go(S.cmd.selectAll);return;}
    if(ty||e.altKey)return;
    if(k==='escape'){if(S.sel.length)S.select([]);else S.setTool('select');return;}
    if((k==='delete'||k==='backspace')&&S.sel.length)return go(S.cmd.remove);
    if(k.startsWith('arrow')&&S.sel.length){const d=e.shiftKey?10:1,v={arrowleft:[-d,0],arrowright:[d,0],arrowup:[0,-d],arrowdown:[0,d]}[k];return go(()=>{S.patch(S.sel,o=>{const f=S.find(o.id),g=S.geo(S.active.state.pages.find(p=>p.id===f.pid)),a=S.toPdf(g,0,0),b=S.toPdf(g,v[0],v[1]);return S.moved(o,b[0]-a[0],b[1]-a[1]);},'Move',{merge:'nudge'+S.sel});});}
    if(k==='pagedown')return go(()=>V.goto(V.cur+1));if(k==='pageup')return go(()=>V.goto(V.cur-1));if(k==='home')return go(()=>V.goto(0));if(k==='end')return go(()=>V.goto(1e9));
    if(k==='?')return go(S.cmd.shortcuts);
    const T=TOOLS.find(x=>x&&x[2]&&x[2].toLowerCase()===k);if(T)return go(()=>S.setTool(T[0]));
  },true);
  window.addEventListener('beforeunload',e=>{if(!D&&S.docs.some(S.dirty)){e.preventDefault();e.returnValue='';}});
  if(D){
    D.on('open',async l=>{for(const p of l){try{await S.openPath(p);}catch(e){S.fail(e);}}});
    D.on('cmd',c=>{if(!S.visible()&&c!=='open')return;const f=S.cmd[c];if(f)Promise.resolve().then(f).catch(S.fail);});
    D.on('save-all',async()=>{for(const d of S.docs.slice())if(S.dirty(d)){S.activate(d);if(!await S.cmd.save().catch(e=>{S.fail(e);return false;}))return D.closeAnswer(false);}D.closeAnswer(true);});
  }
})();
