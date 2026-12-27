/* Searchable All Tools Grid (Step 14) */
/* Step 14: tool grid (all tools as cards, searchable) */
(function(){
  var nav=document.getElementById('tabs');if(!nav)return;
  var CATS=[['convert','Convert'],['organize','Organize'],['optimize','Optimize'],['edit','Edit'],['security','Security & Sign'],['workflows','Workflows'],['review','Compare'],['intel','PDF Intelligence']];
  var back=document.createElement('div');back.id='tg-back';back.setAttribute('role','dialog');back.setAttribute('aria-modal','true');back.setAttribute('aria-label','All tools');
  back.innerHTML='<div id="tg-top"><input id="tg-q" type="search" placeholder="Search tools…" aria-label="Search tools" autocomplete="off"><button id="tg-x" type="button">Close</button></div><div id="tg-list"></div>';
  document.body.appendChild(back);
  var q=back.querySelector('#tg-q'),list=back.querySelector('#tg-list'),lastFocus=null;
  function close(){if(!back.classList.contains('open'))return;back.classList.remove('open');try{if(lastFocus&&lastFocus.focus)lastFocus.focus();}catch(e){}}
  back.querySelector('#tg-x').onclick=close;
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&back.classList.contains('open'))close();});
  function desc(id){var p=document.getElementById(id),d=p&&p.querySelector('.desc');if(!d)return '';var t=d.textContent.replace(/\s+/g,' ').trim(),i=t.search(/[.!?](\s|$)/);t=i>0?t.slice(0,i+1):t;return t.length>110?t.slice(0,107)+'…':t;}
  var groups=[],items=[],hits=[],sel=0,none=null,note=null;
  function build(){
    list.textContent='';groups=[];items=[];
    note=document.createElement('p');note.className='sx-note';note.setAttribute('role','status');list.appendChild(note);
    CATS.forEach(function(c){
      var found=[].filter.call(nav.querySelectorAll('[data-panel]'),function(b){return b.dataset.category===c[0];});
      if(!found.length)return;
      var h=document.createElement('div');h.className='tg-h';h.textContent=c[1]+' ('+found.length+')';list.appendChild(h);
      var g={h:h,rows:[]};groups.push(g);
      found.forEach(function(src){var id=src.dataset.panel,name=src.textContent.trim(),short=desc(id);
        var b=document.createElement('button');b.type='button';b.className='tg-card';
        var t=document.createElement('b');t.textContent=name;var d=document.createElement('span');d.textContent=short;b.appendChild(t);b.appendChild(d);
        b.onclick=function(){src.click();close();window.scrollTo({top:0});};list.appendChild(b);
        var p=document.getElementById(id),full=p&&p.querySelector('.desc');
        var it={id:id,name:name.slice(name.indexOf(' ')+1),full:name,cat:c[1],desc:full?full.textContent:'',e:b,t:t};g.rows.push(it);items.push(it);});
    });
    none=document.createElement('p');none.textContent='No matching tool.';list.appendChild(none);
  }
  function select(i){if(hits[sel])hits[sel].e.classList.remove('sx-sel');sel=i;if(hits[sel])hits[sel].e.classList.add('sx-sel');}
  function render(){
    var term=q.value.trim(),S=window.__amiyoSearch;select(-1);hits=[];
    if(!term){
      groups.forEach(function(g){list.insertBefore(g.h,none);g.h.style.display='';g.rows.forEach(function(r){list.insertBefore(r.e,none);r.e.style.display='';S.mark(r.t,r.full,'');});});
      note.style.display=none.style.display='none';return;
    }
    var out=S.find(term,items);hits=out.list;
    groups.forEach(function(g){g.h.style.display='none';});
    items.forEach(function(r){r.e.style.display='none';});
    hits.forEach(function(r){r.e.style.display='';S.mark(r.t,r.full,term);list.insertBefore(r.e,none);});
    note.style.display=hits.length?'':'none';note.textContent=(out.fuzzy?'Closest matches: ':'')+hits.length+(hits.length===1?' tool':' tools');
    none.style.display=hits.length?'none':'';if(hits.length)select(0);
  }
  q.addEventListener('keydown',function(e){
    if(e.isComposing||!hits.length)return;
    if(e.key==='Enter'){e.preventDefault();if(hits[sel])hits[sel].e.click();}
    else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();select((sel+(e.key==='ArrowDown'?1:-1)+hits.length)%hits.length);hits[sel].e.scrollIntoView({block:'nearest'});}
  });
  q.addEventListener('input',render);
  window.__amiyoGrid=function(){lastFocus=document.activeElement;q.value='';build();render();back.classList.add('open');q.focus();};
})();
