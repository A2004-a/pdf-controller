/* Tool: Request Signature (Offline Signing File, Step 11) */
(function(){
  if(window.__pdfcMissing) return;
  var TPL = window.__SIGN_REQ_TPL || "";
  var $=function(i){return document.getElementById(i)},file=null;
  var inp=$('rs-input'),go=$('rs-go');if(!inp||!go)return;
  /* the drop box opens the file picker and accepts dropped files like every other tool */
  var dz=$('rs-drop');
  if(dz){
    dz.addEventListener('click',function(e){if(e.target!==inp)inp.click();});
    dz.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();inp.click();}});
    ['dragenter','dragover'].forEach(function(ev){dz.addEventListener(ev,function(e){e.preventDefault();dz.classList.add('drag');});});
    ['dragleave','drop'].forEach(function(ev){dz.addEventListener(ev,function(e){e.preventDefault();dz.classList.remove('drag');});});
    dz.addEventListener('drop',function(e){var f=e.dataTransfer&&e.dataTransfer.files;if(f&&f.length){try{inp.files=f;}catch(x){}inp.dispatchEvent(new Event('change'));}});
  }
  inp.addEventListener('change',function(){file=inp.files[0]||null;var ok=file&&(/pdf$/i.test(file.type)||/\.pdf$/i.test(file.name));if(!ok)file=null;
    window.setStatus('rs-filename',file?file.name+' ('+Math.max(1,Math.round(file.size/1024))+' KB)':'Please choose a PDF.',file?'':'err');go.disabled=!file;});
  function lit(x){return JSON.stringify(x).replace(/</g,'\\u003c');}
  /* Step 6: the signing file carries its own copies of pdf-lib and pdf.js, so the signer needs no internet */
  var CS='<'+'/script',sx=function(t){return t.replace(/<\/script/gi,'<\\/script');};
  var JD='https://cdn.jsdelivr.net/npm/',UP='https://unpkg.com/';
  var TAG1='<script src="'+JD+'pdf-lib@1.17.1/dist/pdf-lib.min.js">'+CS+'>',TAG2='<script src="'+JD+'pdfjs-dist@3.11.174/build/pdf.min.js">'+CS+'>';
  var WK="pdfjsLib.GlobalWorkerOptions.workerSrc='"+JD+"pdfjs-dist@3.11.174/build/pdf.worker.min.js';";
  var WKN="pdfjsLib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([document.getElementById('pjw').textContent],{type:'text/javascript'}));";
  async function rsLib(path){
    var urls=[new URL('js/vendor/'+(/pdfjs/.test(path)?'pdfjs/':'')+path.split('/').pop(),document.baseURI).href,JD+path,UP+path],c=null;
    try{if(window.caches)c=await caches.open('amiyo-sign-libs');}catch(e){}
    for(var i=0;i<urls.length;i++){try{if(c){var m=await c.match(urls[i]);if(m){var t0=await m.text();if(t0.length>20000)return t0;}}}catch(e){}}
    for(var j=0;j<urls.length;j++){try{var r=await fetch(urls[j]);if(r.ok){var t=await r.text();if(t.length>20000){try{if(c)await c.put(urls[j],new Response(t));}catch(e){}return t;}}}catch(e){}}
    return null;}
  async function rsLibs(){var pl=await rsLib('pdf-lib@1.17.1/dist/pdf-lib.min.js'),pj=await rsLib('pdfjs-dist@3.11.174/build/pdf.min.js'),pw=await rsLib('pdfjs-dist@3.11.174/build/pdf.worker.min.js');
    return pl&&pj&&pw?{pl:pl,pj:pj,pw:pw}:null;}
  go.addEventListener('click',async function(){
    if(!file)return;
    if(file.size>20*1048576){window.setStatus('rs-status','This PDF is over 20 MB. Compress it first.','err');return;}
    go.disabled=true;window.setStatus('rs-status','Preparing…');
    try{
      var buf=new Uint8Array(await file.arrayBuffer()),bin='';
      for(var i=0;i<buf.length;i+=32768)bin+=String.fromCharCode.apply(null,buf.subarray(i,i+32768));
      var name=$('rs-name').value.trim(),msg=$('rs-msg').value.trim()||'Please sign this document.';
      var T=TPL,emb=false;
      window.setStatus('rs-status','Embedding the signing tools so the file works offline…');
      var libs=await rsLibs();
      if(libs){T=T.split(TAG1).join('<script>'+sx(libs.pl)+CS+'>').split(TAG2).join('<script>'+sx(libs.pj)+CS+'><script type="text/plain" id="pjw">'+sx(libs.pw)+CS+'>').split(WK).join(WKN);emb=T.indexOf('https://cdn.jsdelivr.net')<0;}
      var map={__PDF__:btoa(bin),__FILE__:lit(file.name),__NAME__:lit(name),__MSG__:lit(msg)};
      var html=T.replace(/__PDF__|__FILE__|__NAME__|__MSG__/g,function(k){return map[k];});
      var base=file.name.replace(/\.pdf$/i,'');
      window.download(new Blob([html],{type:'text/html'}),'sign-request-'+base+'.html','text/html','rs-status');
      window.setStatus('rs-status',emb?'Done. The file carries its own signing tools: send it to the signer, who can open it in any browser, even offline.':'Done, but the signing tools could not be embedded (they are downloaded once while you are online, then saved on this device). Connect to the internet and create the file again for an offline version. This copy needs internet to open.',emb?'ok':'err');
    }catch(e){window.setStatus('rs-status','Could not create the file: '+e.message,'err');}
    go.disabled=false;
  });
})();
