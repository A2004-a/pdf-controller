/* Preferences Dialog (Step 10) */
/* Step 10: Preferences (saved in this browser) */
(function(){
  var KEY='amiyo_pdf_prefs',D={prefix:'',suffix:'',date:false,compress:'',redact:''};
  function ld(){try{return Object.assign({},D,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){return Object.assign({},D);}}
  function sv(p){try{localStorage.setItem(KEY,JSON.stringify(p));}catch(e){}}
  function clean(x){return String(x||'').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'').trim().slice(0,30);}
  function pad(n){return String(n).padStart(2,'0');}
  function build(base,p){var d=new Date();return clean(p.prefix)+base+clean(p.suffix)+(p.date?'-'+d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()):'');}
  window.__amiyoPrefName=function(base){return build(base,ld());};
  function applyDefaults(){var p=ld();
    [['compress-level',p.compress],['redact-quality',p.redact]].forEach(function(x){var el=document.getElementById(x[0]);if(el&&x[1]&&[].some.call(el.options,function(o){return o.value===x[1];}))el.value=x[1];});}
  applyDefaults();
  var back=document.createElement('div');back.id='pf-back';back.setAttribute('role','dialog');back.setAttribute('aria-modal','true');back.setAttribute('aria-label','Preferences');
  back.innerHTML='<div id="pf-box"><h3>⚙ Preferences</h3>'+
  '<label for="pf-pre">File name starts with</label><input type="text" id="pf-pre" maxlength="30" placeholder="e.g. Amiyo_">'+
  '<label for="pf-suf">File name ends with</label><input type="text" id="pf-suf" maxlength="30" placeholder="e.g. _final">'+
  '<label><input type="checkbox" id="pf-date"> Add today\'s date to every file name</label>'+
  '<div class="pf-prev" id="pf-prev"></div>'+
  '<label for="pf-cmp">Default compress level</label><select id="pf-cmp"><option value="">Balanced (recommended)</option><option value="high">Smallest file</option><option value="low">Best quality</option></select>'+
  '<label for="pf-red">Default redact page quality</label><select id="pf-red"><option value="">Balanced</option><option value="1.5">Smaller file</option><option value="3">Sharp</option></select>'+
  '<label>Layout</label><div class="pf-lay" id="pf-lay"><button type="button" data-lay="app">📱 App layout</button><button type="button" data-lay="classic">🗂 Classic tabs</button></div>'+
  '<label>Theme</label><button type="button" id="pf-theme">Switch light / dark</button>'+
  '<div class="pf-act"><button type="button" id="pf-reset">Reset</button><button type="button" id="pf-save">Save</button></div></div>';
  document.body.appendChild(back);
  function $(i){return document.getElementById(i);}
  function read(){return {prefix:$('pf-pre').value,suffix:$('pf-suf').value,date:$('pf-date').checked,compress:$('pf-cmp').value,redact:$('pf-red').value};}
  function prev(){$('pf-prev').textContent='Example: '+build('merged',read())+'.pdf';}
  function fill(p){$('pf-pre').value=p.prefix;$('pf-suf').value=p.suffix;$('pf-date').checked=!!p.date;$('pf-cmp').value=p.compress;$('pf-red').value=p.redact;prev();}
  ['pf-pre','pf-suf','pf-date'].forEach(function(i){$(i).addEventListener('input',prev);$(i).addEventListener('change',prev);});
  var lastFocus=null;
  function close(){if(!back.classList.contains('open'))return;back.classList.remove('open');try{if(lastFocus&&lastFocus.focus)lastFocus.focus();}catch(e){}}
  back.addEventListener('click',function(e){if(e.target===back)close();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&back.classList.contains('open'))close();});
  $('pf-save').onclick=function(){sv(read());applyDefaults();close();if(window.amiyoToast)window.amiyoToast('Preferences saved.');};
  $('pf-reset').onclick=function(){sv(D);fill(D);};
  $('pf-theme').onclick=function(){var t=document.getElementById('theme-toggle');if(t)t.click();};
  function syncLay(){var cur=(window.__amiyoLayout&&window.__amiyoLayout())||'app';[].forEach.call(document.querySelectorAll('#pf-lay button'),function(b){var on=b.dataset.lay===cur;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false');});}
  [].forEach.call(document.querySelectorAll('#pf-lay button'),function(b){b.onclick=function(){if(window.__amiyoSetLayout)window.__amiyoSetLayout(b.dataset.lay);syncLay();close();if(window.amiyoToast)window.amiyoToast(b.dataset.lay==='app'?'App layout on.':'Classic tabs on.');};});
  window.__amiyoPrefs=function(){lastFocus=document.activeElement;fill(ld());syncLay();back.classList.add('open');$('pf-pre').focus();};
})();
