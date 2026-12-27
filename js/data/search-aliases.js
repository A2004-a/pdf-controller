/* Tool Search Aliases & Fuzzy Search Engine (Step 62) */
/* Step 62: one search engine for the Tools screen, the All tools popup and Ctrl+K.
   To teach it a new everyday word, add it to that tool's line below (phrases are separated by commas). */
(function(){
  var ALIAS={
    pdf2word:'pdf to doc, pdf to docx, editable word', merge:'combine, join, append, put together', split:'separate, divide, cut pages, break apart',
    rmpages:'delete pages, erase pages, drop pages', expages:'save pages, copy pages, take out pages', organize:'reorder, rearrange, sort pages, move pages, duplicate, insert pages',
    rotate:'turn, flip, sideways, upside down, landscape, portrait', nup:'booklet, multiple pages per sheet, save paper, 2 up, 4 up', resize:'a4, a3, letter, page size, scale',
    bgov:'background, letterhead, overlay', stamp:'approved, draft, confidential', measure:'ruler, distance, area, length', access:'screen reader, alt text',
    bookmarks:'outline, table of contents, toc', crop:'trim, margins, cut edges, whitespace', compress:'shrink, reduce size, reduce file size, smaller, make small, optimize, kb, mb',
    repair:'fix, recover, corrupt, broken, damaged, not opening', watermark:'logo, brand', redact:'black out, blackout, censor, hide text, sensitive',
    protect:'password, add password, lock, encrypt, secure', unlock:'remove password, delete password, decrypt, open locked, forgot restrictions',
    pagenum:'numbering, add numbers', hf:'header, footer, bates', editpdf:'write on pdf, add text, add image, modify, change', annotate:'highlight, draw, pen, mark up, underline',
    clean:'flatten, sanitize, black and white, grayscale, remove hidden data', forms:'make form, fillable', fillform:'fill in, complete form, application form',
    workflow:'batch, bulk, automate, many files', mytools:'custom tool, saved tool', metadata:'title, author, keywords, properties, info',
    word2pdf:'doc to pdf, docx to pdf', ppt2pdf:'ppt to pdf, pptx to pdf, slides to pdf, presentation', xls2pdf:'xls to pdf, xlsx to pdf, csv to pdf, spreadsheet to pdf, sheet',
    pdfa:'archive, long term', pdfstd:'print standard, compliance, validate', prodprep:'cmyk, preflight, printing', comments:'review, feedback',
    searchidx:'find words, find text, search inside files', attach:'attachment, embed file, audio, video', pjs:'script, calculation, validation',
    png2pdf:'image to pdf, jpg to pdf, jpeg to pdf, png to pdf, photo to pdf, picture to pdf', scan:'camera, scanner, photograph document',
    pdf2png:'pdf to jpg, pdf to jpeg, pdf to png, pdf to photo, pdf to picture, screenshot', txt2pdf:'txt to pdf, notes to pdf', html2pdf:'webpage to pdf, web page to pdf',
    'extract-text':'copy text, pdf to text, pdf to txt, get text', pdf2md:'pdf to md', 'extract-images':'get pictures, get photos, save images',
    pdf2office:'pdf to excel, pdf to xlsx, pdf to ppt, pdf to powerpoint, pdf to slides, table', ocr:'scanned, recognize text, image to text, searchable',
    summ:'summary, summarize, key points', askpdf:'chat, question, ai assistant', trans:'language, hindi, bengali, convert language', compare:'difference, diff, changes, two versions'
  };
  var FILL={a:1,an:1,the:1,to:1,into:1,my:1,of:1,in:1,on:1,from:1,file:1,files:1};
  function norm(s){return String(s||'').toLowerCase().replace(/→/g,' to ').replace(/[^a-z0-9\u0080-ɏऀ-෿]+/g,' ').trim();}
  function words(s){return s?s.split(' '):[];}
  /* true when a and b differ by at most max edits (a swapped pair counts as one) */
  function near(a,b,max){
    if(Math.abs(a.length-b.length)>max)return false;
    var p2=null,p=[],c,i,j;for(j=0;j<=b.length;j++)p[j]=j;
    for(i=1;i<=a.length;i++){c=[i];var low=i;for(j=1;j<=b.length;j++){var v=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));
      if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])v=Math.min(v,p2[j-2]+1);c[j]=v;if(v<low)low=v;}
      if(low>max)return false;p2=p;p=c;}
    return p[b.length]<=max;
  }
  var cache={};
  function info(x){
    var k=x.id+'|'+x.name+'|'+(x.desc||'');if(cache[k])return cache[k];
    var n=norm(x.name),al=(ALIAS[x.id]||'').split(',').map(norm).filter(Boolean);
    return cache[k]={n:n,nw:words(n),al:al,aw:words(al.join(' ')),c:words(norm(String(x.cat||'').replace(/& Sign/i,''))),d:words(norm(x.desc))};
  }
  function starts(list,t){for(var i=0;i<list.length;i++)if(list[i].indexOf(t)===0)return true;return false;}
  function one(f,t){
    var short=t.length<2;
    if(f.nw.indexOf(t)>=0)return 100;
    if(starts(f.nw,t))return 70;
    if(f.aw.indexOf(t)>=0)return 55;
    if(!short&&starts(f.aw,t))return 45;
    if(t.length>2&&f.n.indexOf(t)>=0)return 40;
    if(t.length>2&&starts(f.c,t))return 15;
    if(t.length>2&&starts(f.d,t))return 8;
    return 0;
  }
  function typo(f,t){
    if(t.length<4)return 0;
    var max=t.length>=8?2:1,all=f.nw.concat(f.aw);
    for(var i=0;i<all.length;i++){var w=all[i];if(w.length<4)continue;
      if(near(t,w,max)||(t.length>=5&&w.length>t.length&&near(t,w.slice(0,t.length),1)))return i<f.nw.length?30:22;}
    return 0;
  }
  /* items: [{id,name,cat,desc}] -> best matches first. Returns {list, fuzzy} */
  function find(query,items){
    var q=norm(query);if(!q)return {list:items.slice(),fuzzy:false};
    var toks=words(q).filter(function(t){return !FILL[t];});if(!toks.length)toks=words(q);
    function run(useTypo){
      var out=[];
      items.forEach(function(x,order){
        var f=info(x),sum=0,strong=true,i;
        for(i=0;i<toks.length;i++){var s=one(f,toks[i]);if(s<22&&useTypo)s=Math.max(s,typo(f,toks[i]));if(!s)return;if(s<22)strong=false;sum+=s;}
        var sc=sum/toks.length;
        if(f.n===q)sc+=300;else if(f.al.indexOf(q)>=0)sc+=250;else if(f.n.indexOf(q)===0)sc+=120;
        else if(q.length>2&&(' '+f.n).indexOf(' '+q)>=0)sc+=90;
        else if(q.length>2&&f.al.some(function(a){return (' '+a).indexOf(' '+q)===0;}))sc+=70;
        out.push({x:x,sc:sc,strong:strong,o:order});
      });
      return out;
    }
    var res=run(false),fz=false;
    if(!res.some(function(r){return r.strong;})){var t=run(true);if(t.some(function(r){return r.strong;})){res=t;fz=true;}else if(!res.length)res=t;}
    if(res.some(function(r){return r.strong;}))res=res.filter(function(r){return r.strong;});
    res.sort(function(a,b){return b.sc-a.sc||a.o-b.o;});
    return {list:res.map(function(r){return r.x;}),fuzzy:fz};
  }
  /* write text into node, highlighting the typed words (text nodes only, never HTML) */
  function mark(node,text,query){
    var toks=norm(query).split(' ').filter(function(t){return t&&!FILL[t];}),low=text.toLowerCase(),hit=[];
    toks.forEach(function(t){var i=low.indexOf(t);while(i>=0){if(i===0||!/[a-z0-9]/.test(low[i-1])||t.length>2)for(var j=i;j<i+t.length;j++)hit[j]=1;i=low.indexOf(t,i+1);}});
    node.textContent='';
    for(var a=0;a<text.length;){var b=a+1;while(b<text.length&&!hit[b]===!hit[a])b++;
      var part=text.slice(a,b);if(hit[a]){var m=document.createElement('mark');m.className='sx-m';m.textContent=part;node.appendChild(m);}else node.appendChild(document.createTextNode(part));a=b;}
  }
  window.__amiyoSearch={find:find,mark:mark};
})();
