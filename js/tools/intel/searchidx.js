/* Tool: Search Index Across PDFs */
(function(){
if(window.__pdfcMissing) return;
/* ===== Search index across PDFs ===== */
(function(root){
  function norm(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
  async function extractPdfText(pdfjs,data,onProgress){
    var pdf=await pdfjs.getDocument({data:data}).promise,pages=[],empty=0;
    try{
      for(var i=1;i<=pdf.numPages;i++){
        if(typeof checkCompressCancel==='function') checkCompressCancel();
        var pg=await pdf.getPage(i);
        try{
          var tc=await pg.getTextContent(),t='';
          tc.items.forEach(function(it){if(typeof it.str!=='string')return;t+=it.str;t+=it.hasEOL?'\n':' ';});
          t=t.replace(/[ \t]+/g,' ').replace(/ ?\n ?/g,'\n').trim();if(t.replace(/\s/g,'').length<3)empty++;pages.push(t);
        }finally{try{pg.cleanup();}catch(_){}}
        if(onProgress)onProgress(i,pdf.numPages);
      }
      return {pages:pages,empty:empty};
    }finally{try{pdf.destroy();}catch(_){}}
  }
  function makeDoc(name,size,pages){return {name:name,size:size,pages:pages,np:pages.map(norm)};}
  function parseQuery(q){var terms=[],re=/"([^"]+)"|(\S+)/g,m;while((m=re.exec(q))){var t=norm((m[1]||m[2]).trim());if(t)terms.push(t);}return terms;}
  function search(docs,q,opt){opt=opt||{};var terms=parseQuery(q),res=[],any=opt.mode==='any';if(!terms.length)return res;
    docs.forEach(function(d,di){d.np.forEach(function(txt,pi){
      var hits=terms.map(function(t){var c=0,k=txt.indexOf(t);while(k>=0&&c<500){c++;k=txt.indexOf(t,k+t.length);}return c;});
      var okAll=hits.every(function(h){return h>0;}),okAny=hits.some(function(h){return h>0;});if(any?!okAny:!okAll)return;
      var first=-1,len=0;terms.forEach(function(t,i){if(hits[i]){var k=txt.indexOf(t);if(first<0||k<first){first=k;len=t.length;}}});
      var s=Math.max(0,first-60),e=Math.min(txt.length,first+len+90),orig=d.pages[pi];
      res.push({doc:di,name:d.name,page:pi+1,score:hits.reduce(function(a,b){return a+b;},0)*(hits.filter(Boolean).length),snippet:(s>0?'…':'')+orig.slice(s,e).replace(/\s+/g,' ')+(e<txt.length?'…':''),terms:terms});});});
    res.sort(function(a,b){return b.score-a.score||a.doc-b.doc||a.page-b.page;});return res;}
  function toJson(docs){return JSON.stringify({format:'pdf-toolkit-index',version:1,docs:docs.map(function(d){return {name:d.name,size:d.size,pages:d.pages};})});}
  function fromJson(t){var j=JSON.parse(t);if(!j||j.format!=='pdf-toolkit-index'||!Array.isArray(j.docs))throw new Error('This is not an index file from this app.');
    return j.docs.filter(function(d){return d&&typeof d.name==='string'&&Array.isArray(d.pages)&&d.pages.every(function(p){return typeof p==='string';});}).map(function(d){return makeDoc(d.name,d.size||0,d.pages);});}
  root.PDFIdx={norm:norm,extractPdfText:extractPdfText,makeDoc:makeDoc,parseQuery:parseQuery,search:search,toJson:toJson,fromJson:fromJson};if(typeof module!=='undefined')module.exports=root.PDFIdx;
})(typeof window!=='undefined'?window:globalThis);

(function(){
  const $=id=>document.getElementById(id);let docs=[],last=[],ixBusy=false;
  const nPages=()=>docs.reduce((a,d)=>a+d.pages.length,0);
  function refresh(){const l=$('ix-list');l.textContent='';
    docs.forEach((d,i)=>{const r=document.createElement('div');r.style.cssText='display:flex;gap:8px;align-items:center;padding:4px 0';
      const t=document.createElement('span');t.style.flex='1';t.textContent=d.name+' · '+d.pages.length+' page(s)';
      const x=document.createElement('button');x.type='button';x.className='clear-btn';x.textContent='Remove';x.addEventListener('click',()=>{docs.splice(i,1);refresh();});r.appendChild(t);r.appendChild(x);l.appendChild(r);});
    $('ix-count').textContent=docs.length?docs.length+' file(s), '+nPages()+' page(s) in the index.':'The index is empty.';
    ['ix-q','ix-search','ix-save','ix-clear'].forEach(i=>$(i).disabled=!docs.length);$('ix-res').textContent='';}
  setupDrop('ix-drop','ix-input',async fs=>{
    if(!fs.length||ixBusy)return;ixBusy=true;const prog=$('ix-progress');prog.style.display='block';let added=0,empty=0;const bad=[];
    try{
      for(const f of fs){
        if(docs.some(d=>d.name===f.name&&d.size===f.size))continue;
        setStatus('ix-status','Reading '+f.name+'…');
        try{const r=await PDFIdx.extractPdfText(pdfjsLib,new Uint8Array(await f.arrayBuffer()),(i,n)=>{prog.max=n;prog.value=i;});
          docs.push(PDFIdx.makeDoc(f.name,f.size,r.pages));added++;empty+=r.empty;}
        catch(e){if(e&&e.name==='CancelError')throw e;bad.push(f.name+(/password/i.test(String(e&&(e.name||e.message)))?' (password protected)':''));}
      }
      refresh();
      setStatus('ix-status',(added?'Added '+added+' file(s). ':'')+(empty?empty+' page(s) have no text (scans): run OCR first to make them searchable. ':'')+(bad.length?'Could not read: '+bad.join(', ')+'.':''),bad.length&&!added?'err':'ok');
    }catch(e){refresh();setStatus('ix-status',e&&e.name==='CancelError'?'Cancelled.':'Error: '+friendlyError(e),'err');}
    finally{ixBusy=false;prog.style.display='none';}
  },true,isPdfFile,'ix-status');
  function run(){const q=$('ix-q').value.trim();const box=$('ix-res');box.textContent='';
    if(!q){setStatus('ix-status','Type a word or phrase to find.','err');return;}
    const r=PDFIdx.search(docs,q,{mode:$('ix-mode').value});last=r;
    const summary=r.length?r.length+' page(s) match'+(r.length>100?' (showing the best 100)':''):'No pages match.';
    const h=document.createElement('div');h.style.cssText='font-weight:700;margin-bottom:8px';h.textContent=summary;box.appendChild(h);
    r.slice(0,100).forEach(x=>{const d=document.createElement('div');d.style.cssText='padding:6px 0;border-top:1px solid rgba(128,128,128,.25)';
      const t=document.createElement('div');t.style.fontWeight='600';t.textContent=x.name+' · page '+x.page;d.appendChild(t);
      const s=document.createElement('div');s.style.cssText='font-size:.9em;opacity:.85';const nt=PDFIdx.norm(x.snippet);let i=0;
      const spans=[];x.terms.forEach(tm=>{let k=nt.indexOf(tm);while(k>=0){spans.push([k,k+tm.length]);k=nt.indexOf(tm,k+tm.length);}});spans.sort((a,b)=>a[0]-b[0]);
      spans.forEach(([a,b])=>{if(a<i)return;s.appendChild(document.createTextNode(x.snippet.slice(i,a)));const m=document.createElement('mark');m.textContent=x.snippet.slice(a,b);s.appendChild(m);i=b;});
      s.appendChild(document.createTextNode(x.snippet.slice(i)));d.appendChild(s);box.appendChild(d);});
    setStatus('ix-status',summary,r.length?'ok':'');}
  $('ix-search').addEventListener('click',run);$('ix-q').addEventListener('keydown',e=>{if(e.key==='Enter')run();});
  $('ix-save').addEventListener('click',()=>{download(new Blob([PDFIdx.toJson(docs)],{type:'application/json'}),'pdf-search-index.json','application/json','ix-status');setStatus('ix-status','Index saved ('+docs.length+' file(s)).','ok');});
  $('ix-load').addEventListener('click',()=>$('ix-file').click());
  $('ix-file').addEventListener('change',async()=>{const f=$('ix-file').files[0];$('ix-file').value='';if(!f)return;
    try{const l=PDFIdx.fromJson(await f.text());let n=0;l.forEach(d=>{if(!docs.some(e=>e.name===d.name&&e.size===d.size)){docs.push(d);n++;}});refresh();setStatus('ix-status','Loaded '+n+' file(s) from the index file.','ok');}
    catch(e){setStatus('ix-status','Could not load: '+(e&&e.message||e),'err');}});
  $('ix-clear').addEventListener('click',()=>{docs=[];refresh();setStatus('ix-status','Index cleared.','ok');});
  refresh();
})();


})();
