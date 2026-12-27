/* Footer Actions: Theme Sync, Install Sync & Back-to-Top (Step 83) */
/* Step 83: footer buttons (source download, theme, install, back to top) */
(function(){
  var $=function(i){return document.getElementById(i);};
  var src=$('osf-save'),th=$('osf-theme'),tt=$('osf-theme-t'),ins=$('osf-install'),top=$('osf-top');
  if(!th) return;
  function toast(m){try{if(window.amiyoToast){window.amiyoToast(m);return;}}catch(e){} }
  function save(text){
    var b=new Blob([text],{type:'text/html'}),a=document.createElement('a');
    a.href=URL.createObjectURL(b);a.download='amiyo-pdf-controller.html';document.body.appendChild(a);a.click();
    setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},1500);toast('Page saved as amiyo-pdf-controller.html');
  }
  if(src) src.addEventListener('click',function(){
    var done=false;
    function fallback(){if(done)return;done=true;save('<!DOCTYPE html>\n'+document.documentElement.outerHTML);}
    try{fetch(location.href).then(function(r){if(!r.ok)throw 0;return r.text();}).then(function(t){if(done)return;done=true;save(t);}).catch(fallback);}catch(e){fallback();}
  });
  function themeLabel(){var d=document.documentElement.getAttribute('data-theme')==='dark';tt.textContent=d?'Light mode':'Dark mode';th.firstElementChild.textContent=d?'\u2600\uFE0F':'\uD83C\uDF19';}
  th.addEventListener('click',function(){var b=$('theme-toggle');if(b)b.click();setTimeout(themeLabel,30);});
  try{new MutationObserver(themeLabel).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});}catch(e){}
  themeLabel();
  var ib=$('install-btn');
  function syncInstall(){ins.hidden=!ib||ib.hidden;}
  if(ib){ins.addEventListener('click',function(){ib.click();});try{new MutationObserver(syncInstall).observe(ib,{attributes:true,attributeFilter:['hidden']});}catch(e){}syncInstall();}
  top.addEventListener('click',function(){var r=window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches;window.scrollTo({top:0,behavior:r?'auto':'smooth'});});
})();
