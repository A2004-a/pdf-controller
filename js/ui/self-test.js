/* Built-in Self-Test (Step 15) */
/* Step 15: Self-test (Preferences → Run self-test) */
(function(){
  var box=document.getElementById('pf-box'),act=box&&box.querySelector('.pf-act');if(!box||!act)return;
  var b=document.createElement('button');b.type='button';b.id='pf-stbtn';b.textContent='🩺 Run self-test';b.style.marginTop='12px';
  var out=document.createElement('div');out.id='pf-st';out.setAttribute('aria-live','polite');
  box.insertBefore(b,act);box.insertBefore(out,act);
  function line(ok,t){var d=document.createElement('div');d.className=ok?'ok':'bad';d.textContent=t;out.appendChild(d);return ok;}
  b.onclick=async function(){
    b.disabled=true;out.textContent='Running…';var bad=0,tot=0;
    function chk(ok,t){tot++;if(!line(ok,t))bad++;}
    out.textContent='';
    var tabs=[].slice.call(document.querySelectorAll('#tabs [data-panel]'));
    var miss=tabs.filter(function(t){var p=document.getElementById(t.dataset.panel);return !p||!p.classList.contains('panel')||t.getAttribute('aria-controls')!==t.dataset.panel;}).map(function(t){return t.dataset.panel;});
    chk(!miss.length,tabs.length+' tools, each tab linked to its panel'+(miss.length?' — broken: '+miss.join(', '):''));
    var seen={},dup={};[].forEach.call(document.querySelectorAll('[id]'),function(e){if(seen[e.id])dup[e.id]=1;seen[e.id]=1;});
    var dk=Object.keys(dup);chk(!dk.length,'No duplicate element ids'+(dk.length?': '+dk.slice(0,8).join(', '):''));
    [['PDFLib','PDF engine (pdf-lib)'],['pdfjsLib','PDF viewer (pdf.js)'],['JSZip','ZIP support'],['mammoth','Word reader'],['XLSX','Excel reader']].forEach(function(l){var lazy=l[0]==='mammoth'||l[0]==='XLSX';chk(!!window[l[0]]||lazy,l[1]+(window[l[0]]?' loaded':(lazy?' loads when its tool is opened':' NOT loaded (needs internet)')));});
    var all=document.querySelector('.cat-pill[data-cat="all"]'),m=all&&/\((\d+)\)/.exec(all.textContent);
    if(m)chk(+m[1]===tabs.length,'Tool count label ('+m[1]+') matches real tools ('+tabs.length+')');
    var ls=false;try{localStorage.setItem('amiyo_selftest','1');ls=localStorage.getItem('amiyo_selftest')==='1';localStorage.removeItem('amiyo_selftest');}catch(e){}
    chk(ls,'Browser storage (for favorites, history, preferences)');
    if(window.PDFLib){
      try{var d=await PDFLib.PDFDocument.create();d.addPage([200,200]);d.addPage([200,200]);var by=await d.save(),r=await PDFLib.PDFDocument.load(by);chk(r.getPageCount()===2,'Create, save and reload a 2-page PDF');
        if(window.pdfjsLib){try{var pd=await pdfjsLib.getDocument({data:by.slice()}).promise;chk(pd.numPages===2,'Open that PDF in the viewer');}catch(e){chk(false,'Viewer could not open a PDF: '+e.message);}}
      }catch(e){chk(false,'PDF engine test failed: '+e.message);}
    }
    var h=document.createElement('div');h.style.fontWeight='700';h.style.marginTop='6px';h.textContent=bad?bad+' of '+tot+' checks failed.':'All '+tot+' checks passed.';out.appendChild(h);
    b.disabled=false;
  };
})();
