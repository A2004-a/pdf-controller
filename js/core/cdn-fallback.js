/* Backup CDN loader: runs in order before app starts only if jsDelivr failed */
(function(){
  function loadBackup(url){
    try{
      var x = new XMLHttpRequest();
      x.open("GET", url, false);
      x.send();
      if(x.status === 200) (0, eval)(x.responseText);
    }catch(e){}
  }
  if(!window.PDFLib) loadBackup("https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js");
  if(!window.pdfjsLib){ window.__pdfjsFallback = true; loadBackup("https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.min.js"); }
  if(!window.JSZip) loadBackup("https://unpkg.com/jszip@3.10.1/dist/jszip.min.js");
})();
