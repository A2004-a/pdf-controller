/* Command Palette (Ctrl+K / /), Remembered State, Use-In Transfer, Paste & Open-With (Step 1/42-44) */
(function(){ if(window.__pdfcMissing) return;
const themeBtn = window.themeBtn;
const tabButtons = window.tabButtons || Array.from(document.querySelectorAll('#tabs button'));
const catPills = window.catPills || Array.from(document.querySelectorAll('.cat-pill'));
const activateTab = window.activateTab || function(){};
// ===== Step 1: command palette, remembered state, shortcuts =====
(function(){
  const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
  // remember theme
  if(store.get('amiyo_pdf_theme')==='dark' && document.documentElement.getAttribute('data-theme')!=='dark' && themeBtn) themeBtn.click();
  if(themeBtn) themeBtn.addEventListener('click',()=>store.set('amiyo_pdf_theme',document.documentElement.getAttribute('data-theme')==='dark'?'dark':'light'));
  // remember last tool (and allow #hash deep links)
  tabButtons.forEach(b=>b.addEventListener('click',()=>{if(store.get('amiyo_pdf_tab')!==b.dataset.panel)store.set('amiyo_pdf_tab',b.dataset.panel);if(location.hash!=='#'+b.dataset.panel){try{history.replaceState(null,'','#'+b.dataset.panel)}catch(e){}}}));
  const want=(location.hash||'').slice(1)||store.get('amiyo_pdf_tab');
  const first=tabButtons.find(b=>b.dataset.panel===want);
  if(first){ const pill=catPills.find(p=>p.dataset.cat==='all'); if(pill) pill.click(); activateTab(first); }
  // palette
  const back=document.getElementById('cp-back'),inp=document.getElementById('cp-input'),list=document.getElementById('cp-list'),empty=document.getElementById('cp-empty');
  const catName={convert:'Convert',organize:'Organize',optimize:'Optimize',edit:'Edit',security:'Security & Sign',workflows:'Workflows',review:'Compare',intel:'PDF Intelligence'};
  let items=[],sel=0;
  const recent=()=>{try{return JSON.parse(store.get('amiyo_pdf_recent')||'[]')}catch(e){return[]}};
  function render(){
    const q=inp.value.trim().toLowerCase();
    const rec=recent();
    const all=tabButtons.map(b=>{const label=b.textContent.trim(),p=document.getElementById(b.dataset.panel),d=p&&p.querySelector('.desc');
      return {b,label,id:b.dataset.panel,name:label.slice(label.indexOf(' ')+1),cat:catName[b.dataset.category]||'',desc:d?d.textContent:''};});
    items=q?window.__amiyoSearch.find(q,all).list
      :all.sort((a,c)=>(rec.indexOf(a.id)+1||99)-(rec.indexOf(c.id)+1||99));
    sel=0;
    list.innerHTML='';
    items.forEach((x,i)=>{const li=document.createElement('li');li.innerHTML='<span></span><small></small>';window.__amiyoSearch.mark(li.firstChild,x.label,q);li.lastChild.textContent=x.cat;
      li.onclick=()=>pick(i);li.onmousemove=()=>{if(sel!==i){sel=i;mark(true)}};list.appendChild(li)});
    empty.style.display=items.length?'none':'block';mark();
  }
  function mark(noScroll){Array.from(list.children).forEach((li,i)=>{li.classList.toggle('sel',i===sel);if(i===sel&&!noScroll)li.scrollIntoView({block:'nearest'})})}
  function pick(i){const x=items[i];if(!x)return;
    const pill=catPills.find(p=>p.dataset.cat==='all');if(pill)pill.click();
    activateTab(x.b);x.b.scrollIntoView({block:'nearest',inline:'center'});
    store.set('amiyo_pdf_recent',JSON.stringify([x.b.dataset.panel].concat(recent().filter(p=>p!==x.b.dataset.panel)).slice(0,5)));
    store.set('amiyo_pdf_tab',x.b.dataset.panel);try{history.replaceState(null,'','#'+x.b.dataset.panel)}catch(e){};close();}
  function open(){window.__cpLast=document.activeElement;back.classList.add('open');inp.value='';render();setTimeout(()=>inp.focus(),0)}
  function close(){back.classList.remove('open');try{if(window.__cpLast&&window.__cpLast.focus)window.__cpLast.focus();}catch(e){}}
  document.getElementById('cp-open').onclick=open;
  back.addEventListener('mousedown',e=>{if(e.target===back)close()});
  inp.addEventListener('input',render);
  inp.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'){e.preventDefault();sel=Math.min(sel+1,items.length-1);mark()}
    else if(e.key==='ArrowUp'){e.preventDefault();sel=Math.max(sel-1,0);mark()}
    else if(e.key==='Enter'){e.preventDefault();pick(sel)}
  });
  document.addEventListener('keydown',e=>{
    const typing=/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName)||(document.activeElement||{}).isContentEditable;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();back.classList.contains('open')?close():open()}
    else if(e.key==='/'&&!typing){e.preventDefault();open()}
    else if(e.key==='Escape'&&back.classList.contains('open')){close()}
  });
  // keep the "All Tools (N)" count honest
  const all=catPills.find(p=>p.dataset.cat==='all'); if(all) all.textContent='All Tools ('+tabButtons.length+')';
  catPills.forEach(p=>{ const c=p.dataset.cat; if(c==='all') return; const n=tabButtons.filter(b=>b.dataset.category===c).length; p.textContent=p.textContent.replace(/\s*\(\d+\)\s*$/,'')+' ('+n+')'; });
  // drop a file anywhere -> loads into the open tool
  const hasFiles=e=>e.dataTransfer&&Array.from(e.dataTransfer.types||[]).indexOf('Files')>=0;
  let dragN=0;
  document.addEventListener('dragenter',e=>{ if(hasFiles(e)){ dragN++; document.body.classList.add('dragging-file'); } });
  document.addEventListener('dragleave',e=>{ if(hasFiles(e)&&--dragN<=0){ dragN=0; document.body.classList.remove('dragging-file'); } });
  document.addEventListener('dragover',e=>{ if(hasFiles(e)) e.preventDefault(); });
  document.addEventListener('drop',e=>{
    dragN=0; document.body.classList.remove('dragging-file');
    if(!hasFiles(e)||e.defaultPrevented||(e.target.closest&&e.target.closest('.drop'))) return;
    e.preventDefault();
    loadFiles(Array.from(e.dataTransfer.files));
  });
  function loadFiles(files){
    const panel=document.querySelector('.panel.active'), input=panel&&panel.querySelector('input[type=file]'); if(!input) return false;
    const acc=(input.accept||'').split(',').map(a=>a.trim().toLowerCase()).filter(Boolean);
    const ok=f=>!acc.length||acc.some(a=>a[0]==='.'?f.name.toLowerCase().endsWith(a):a.slice(-2)==='/*'?f.type.indexOf(a.slice(0,-1))===0:f.type===a);
    let list=files.filter(ok); if(!input.multiple) list=list.slice(0,1);
    if(!list.length){ if(window.amiyoToast) window.amiyoToast('This tool does not take that kind of file. Pick another tool first.'); return false; }
    const dt=new DataTransfer(); list.forEach(f=>dt.items.add(f)); input.files=dt.files; input.dispatchEvent(new Event('change',{bubbles:true}));
    return true;
  }
  /* Step 44: send a finished PDF straight into another tool (merge, then compress, then protect...) */
  window.__amiyoTools=function(){
    return tabButtons.filter(function(b){ const p=document.getElementById(b.dataset.panel), i=p&&p.querySelector('input[type=file]'); return i&&/pdf/.test(i.accept||''); })
      .map(function(b){ return {panel:b.dataset.panel,label:b.textContent.trim()}; });
  };
  window.__amiyoUseIn=function(panelId,file){
    const b=tabButtons.find(function(x){ return x.dataset.panel===panelId; }); if(!b) return;
    const pill=catPills.find(function(p){ return p.dataset.cat==='all'; }); if(pill) pill.click();
    activateTab(b); try{ b.scrollIntoView({block:'nearest',inline:'center'}); }catch(e){}
    store.set('amiyo_pdf_tab',panelId);
    setTimeout(function(){ if(loadFiles([file]) && window.amiyoToast) window.amiyoToast('Loaded '+file.name+' into '+b.textContent.trim()+'.'); window.scrollTo({top:0,behavior:'smooth'}); },60);
  };
  /* Step 43: paste a copied PDF or image (Ctrl/⌘ V) into the open tool */
  document.addEventListener('paste',function(e){
    const t=(document.activeElement||{}).tagName; if(/^(INPUT|TEXTAREA|SELECT)$/.test(t)||(document.activeElement||{}).isContentEditable) return;
    const files=Array.from((e.clipboardData&&e.clipboardData.files)||[]); if(!files.length) return;
    e.preventDefault(); loadFiles(files);
  });
  window.addEventListener('offline',function(){ if(window.amiyoToast) window.amiyoToast('You are offline. Tools that already loaded keep working.'); });
  window.addEventListener('online',function(){ if(window.amiyoToast) window.amiyoToast('Back online.'); });
  /* Step 42: files opened with the installed app ("Open with PDF Controller") land in the open tool */
  if('launchQueue' in window){
    window.launchQueue.setConsumer(async function(p){
      if(!p||!p.files||!p.files.length) return;
      const files=[]; for(const h of p.files){ try{ files.push(await h.getFile()); }catch(e){} }
      if(files.length) loadFiles(files);
    });
  }
  window.addEventListener('beforeunload',e=>{ if(document.querySelector('.go.busy')){ e.preventDefault(); e.returnValue=''; } });
})();

})();
