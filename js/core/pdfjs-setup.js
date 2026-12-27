/* pdf.js setup: local assets, and safe defaults for every getDocument() call in the app.
   - isEvalSupported:false closes CVE-2024-4367 (script execution from a crafted font in pdf.js < 4.2.67).
   - cMaps and standard fonts make CJK text and non-embedded fonts render correctly, offline.
   - The animation-frame guard keeps long jobs running when the window is hidden or covered. */
(function(){
  var lib=window.pdfjsLib; if(!lib) return;
  var base=new URL('js/vendor/pdfjs/',document.baseURI).href, open=lib.getDocument;
  function safe(src){
    var o;
    if(typeof src==='string'||src instanceof URL) o={url:src};
    else if(src instanceof ArrayBuffer||ArrayBuffer.isView(src)) o={data:src};
    else o=Object.assign({},src);
    o.isEvalSupported=false;
    if(!o.cMapUrl){o.cMapUrl=base+'cmaps/';o.cMapPacked=true;}
    if(!o.standardFontDataUrl) o.standardFontDataUrl=base+'standard_fonts/';
    return open.call(lib,o);
  }
  var copy={}; Object.keys(lib).forEach(function(k){copy[k]=lib[k];});
  copy.getDocument=safe; copy.__safe=true; window.pdfjsLib=copy;
  copy.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.js';

  var raf=window.requestAnimationFrame.bind(window), caf=window.cancelAnimationFrame.bind(window), live=new Map(), n=1e9;
  window.requestAnimationFrame=function(cb){
    var id=++n, done=false, r, t;
    function run(ts){ if(done) return; done=true; caf(r); clearTimeout(t); live.delete(id); cb(typeof ts==='number'?ts:performance.now()); }
    r=raf(run); t=setTimeout(run,document.hidden?16:250);
    live.set(id,function(){done=true;caf(r);clearTimeout(t);});
    return id;
  };
  window.cancelAnimationFrame=function(id){ var f=live.get(id); if(f){f();live.delete(id);} else caf(id); };
})();
