/* Early head initialization: install prompt capture & saved theme restore (light default) */
window.__bip = null;
window.addEventListener("beforeinstallprompt", function(e){ e.preventDefault(); window.__bip = e; });
/* Light mode is the default. Only a theme chosen with the toggle is remembered and applied. */
(function(){
  var t = null;
  try{ t = localStorage.getItem('amiyo_pdf_theme'); }catch(e){}
  if(t === 'dark'){
    document.documentElement.setAttribute('data-theme', 'dark');
    var cs = document.querySelector('meta[name="color-scheme"]');
    if(cs) cs.setAttribute('content', 'dark');
    var tc = document.querySelector('meta[name="theme-color"]');
    if(tc) tc.setAttribute('content', '#12161f');
  }
})();
