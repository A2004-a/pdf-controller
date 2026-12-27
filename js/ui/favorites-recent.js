/* Favorites & Recent Tools Bar (Step 8) */
/* Step 8: Favorites + Recent tools */
(function(){
  var KEY_F='amiyo_pdf_favs',KEY_R='amiyo_pdf_recent',bar=document.getElementById('fav-bar'),nav=document.getElementById('tabs');
  if(!bar||!nav) return;
  function ld(k){try{var v=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(v)?v:[];}catch(e){return [];}}
  function sv(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
  function btn(id){return nav.querySelector('[data-panel="'+id+'"]');}
  function label(id){var b=btn(id);return b?b.textContent.trim():null;}
  function cur(){var b=nav.querySelector('[aria-selected="true"]');return b?b.dataset.panel:null;}
  function chip(id){var l=label(id);if(!l)return null;var c=document.createElement('button');c.type='button';c.className='fb-chip';c.textContent=l;c.onclick=function(){var b=btn(id);if(b)b.click();};return c;}
  function row(title,ids){
    var t=document.createElement('span');t.className='fb-l';t.textContent=title;bar.appendChild(t);
    var n=0;ids.forEach(function(id){var c=chip(id);if(c){bar.appendChild(c);n++;}});
    if(!n){var e=document.createElement('span');e.className='fb-empty';e.textContent='none yet';bar.appendChild(e);}
  }
  function render(){
    bar.textContent='';
    var f=ld(KEY_F),r=ld(KEY_R).filter(function(x){return f.indexOf(x)<0;}).slice(0,5),c=cur();
    row('★ Favorites',f);row('Recent',r);
    var p=document.createElement('button');p.type='button';p.className='fb-pin'+(c&&f.indexOf(c)>=0?' on':'');
    p.textContent=(c&&f.indexOf(c)>=0)?'★ Pinned':'☆ Pin this tool';p.setAttribute('aria-pressed',p.className.indexOf('on')>=0);
    p.onclick=function(){var cc=cur();if(!cc)return;var a=ld(KEY_F),i=a.indexOf(cc);if(i>=0)a.splice(i,1);else a.unshift(cc);sv(KEY_F,a);render();};
    bar.appendChild(p);
    var h=document.createElement('button');h.type='button';h.className='fb-chip';h.textContent='🕘 History';h.onclick=function(){window.__amiyoHist&&window.__amiyoHist();};bar.appendChild(h);var g=document.createElement('button');g.type='button';g.className='fb-chip';g.textContent='⚙ Preferences';g.onclick=function(){window.__amiyoPrefs&&window.__amiyoPrefs();};bar.appendChild(g);var gr=document.createElement('button');gr.type='button';gr.className='fb-chip';gr.textContent='▦ All tools';gr.onclick=function(){window.__amiyoGrid&&window.__amiyoGrid();};bar.insertBefore(gr,bar.firstChild);var ap=document.createElement('button');ap.type='button';ap.className='fb-chip fb-app';ap.textContent='📱 App layout';ap.onclick=function(){window.__amiyoSetLayout&&window.__amiyoSetLayout('app');};bar.insertBefore(ap,bar.firstChild);
  }
  var last=cur();
  function track(){var c=cur();if(c&&c!==last){last=c;var r=ld(KEY_R).filter(function(x){return x!==c;});r.unshift(c);sv(KEY_R,r.slice(0,12));}render();}
  new MutationObserver(track).observe(nav,{attributes:true,subtree:true,attributeFilter:['aria-selected']});
  render();
})();
