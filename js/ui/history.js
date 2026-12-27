/* Task History (Step 9) */
/* Step 9: Task history (last 50 tasks, saved in this browser) */
(function(){
  var KEY='amiyo_pdf_history';
  function ld(){try{var v=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(v)?v:[];}catch(e){return [];}}
  function sv(v){try{localStorage.setItem(KEY,JSON.stringify(v));}catch(e){}}
  function cur(){var b=document.querySelector('#tabs [aria-selected="true"]');return b?{id:b.dataset.panel,label:b.textContent.trim()}:{id:'',label:'Tool'};}
  window.__amiyoLog=function(name,size){var c=cur(),a=ld();a.unshift({t:Date.now(),tool:c.label,panel:c.id,name:String(name),size:size||0});sv(a.slice(0,50));};
  function fmt(n){return n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';}
  var back=document.createElement('div');back.id='th-back';back.setAttribute('role','dialog');back.setAttribute('aria-modal','true');back.setAttribute('aria-label','Task history');
  back.innerHTML='<div id="th-box"></div>';document.body.appendChild(back);
  var box=back.firstChild, lastFocus=null;
  function close(){if(!back.classList.contains('open'))return;back.classList.remove('open');try{if(lastFocus&&lastFocus.focus)lastFocus.focus();}catch(e){}}
  back.addEventListener('click',function(e){if(e.target===back)close();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&back.classList.contains('open'))close();});
  function render(){
    var a=ld();box.textContent='';
    var h=document.createElement('h3'),t=document.createElement('span');t.textContent='🕘 Last tasks';h.appendChild(t);
    var x=document.createElement('button');x.type='button';x.textContent='Close';x.onclick=close;h.appendChild(x);box.appendChild(h);
    if(!a.length){var e=document.createElement('p');e.textContent='No tasks yet. Files you create will be listed here.';box.appendChild(e);return;}
    var day='';
    a.forEach(function(it){
      var d=new Date(it.t),ds=d.toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'});
      if(ds!==day){day=ds;var dl=document.createElement('div');dl.className='th-day';dl.textContent=ds;box.appendChild(dl);}
      var r=document.createElement('div');r.className='th-it';
      var n=document.createElement('div');n.className='n';n.textContent=it.name;
      var sm=document.createElement('small');sm.textContent=it.tool+' · '+d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+' · '+fmt(it.size);n.appendChild(sm);r.appendChild(n);
      var o=document.createElement('button');o.type='button';o.textContent='Open tool';o.onclick=function(){var b=document.querySelector('#tabs [data-panel="'+it.panel+'"]');if(b){b.click();close();}};r.appendChild(o);var rm=document.createElement('button');rm.type='button';rm.textContent='✕';rm.title='Remove from history';rm.setAttribute('aria-label','Remove '+it.name+' from history');rm.onclick=function(){sv(ld().filter(function(z){return !(z.t===it.t&&z.name===it.name&&z.panel===it.panel);}));render();};r.appendChild(rm);
      box.appendChild(r);
    });
    var c=document.createElement('button');c.type='button';c.textContent='Clear history';c.style.marginTop='12px';c.onclick=function(){sv([]);render();};box.appendChild(c);
  }
  window.__amiyoHist=function(){lastFocus=document.activeElement;render();back.classList.add('open');var xb=box.querySelector('button');if(xb)xb.focus();};
})();
