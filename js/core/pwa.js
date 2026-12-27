/* PWA Manifest, Icons & Install Offer (Step 41) */
/* Step 41: install as an app (works when this page is opened from an https address; otherwise it explains what to do) */
(function(){
  var btn=document.getElementById('install-btn'); if(!btn) return;
  var standalone=(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
    var web=/^https?:$/.test(location.protocol), ua=navigator.userAgent||'';
  var isIOS=/iphone|ipad|ipod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  var deferred=window.__bip||null;

  /* full: square to the edges, for home screens that cut their own shape */
  function icon(size,full){return window.AppLogo.draw(size,0,full).toDataURL('image/png');}
  if(web){
    try{
      var i192=icon(192), i512=icon(512), mask=icon(512,true);
      var man={ name:'PDF Controller', short_name:'PDF Controller', description:'Private PDF tools that run on your device',
        id:location.pathname, start_url:location.origin+location.pathname, scope:new URL('./',location.href).href, display:'standalone',
        background_color:'#f4f7f6', theme_color:'#f4f7f6',
        categories:['productivity','utilities'],
        shortcuts:['merge:Merge PDFs','split:Split PDF','compress:Compress PDF','ocr:OCR a scan'].map(function(t){var p=t.split(':');return {name:p[1],short_name:p[1].split(' ')[0],url:location.origin+location.pathname+'#'+p[0],icons:[{src:i192,sizes:'192x192',type:'image/png'}]};}),
        file_handlers:[{action:location.origin+location.pathname,accept:{'application/pdf':['.pdf'],'image/png':['.png'],'image/jpeg':['.jpg','.jpeg'],'text/plain':['.txt']}}],
        icons:[{src:i192,sizes:'192x192',type:'image/png',purpose:'any'},{src:i512,sizes:'512x512',type:'image/png',purpose:'any'},{src:mask,sizes:'512x512',type:'image/png',purpose:'maskable'}] };
      var manEl=document.getElementById('pwa-manifest');
      if(manEl) manEl.href=URL.createObjectURL(new Blob([JSON.stringify(man)],{type:'application/manifest+json'}));
      var appleEl=document.getElementById('pwa-apple-icon');
      if(appleEl) appleEl.href=icon(180,true);
      var favEl=document.getElementById('pwa-favicon');
      if(favEl) favEl.href=i192;
    }catch(e){}
  }
  /* No pop-up: the Install button only appears when the browser can actually install the app. */
  function sync(){ btn.hidden = standalone || !web || !(deferred || isIOS); }
  sync();
  window.addEventListener('beforeinstallprompt',function(e){ e.preventDefault(); deferred=e; sync(); });
  window.addEventListener('appinstalled',function(){ deferred=null; sync(); });
  btn.addEventListener('click',function(){
    if(deferred){
      var d=deferred; deferred=null;
      d.prompt(); if(d.userChoice&&d.userChoice.then) d.userChoice.then(function(c){ if(c.outcome!=='accepted'){ deferred=d; } sync(); }).catch(function(){});
      return;
    }
    if(window.amiyoToast) window.amiyoToast('Tap Share, then Add to Home Screen.');
  });
})();
