/* Tools: AI Summarizer & Translate PDF */
(function(){
if(window.__pdfcMissing) return;
/* ===== Step 6: PDF Intelligence (AI Summarizer + Translate PDF) ===== */
(function(){
  /*AICORE*/
  function aiJsonArray(t,n){
    t=String(t||'').replace(/```json|```/g,'');const a=t.indexOf('['),b=t.lastIndexOf(']');if(a<0||b<a)return null;
    try{const r=JSON.parse(t.slice(a,b+1));return Array.isArray(r)&&r.length===n?r.map(x=>String(x)):null;}catch(e){return null;}
  }
  function aiLines(items){
    const its=items.filter(i=>i.str&&i.str.trim()&&i.width>0).map(i=>({s:i.str,x:i.transform[4],y:i.transform[5],fs:Math.abs(i.transform[3])||i.height||10,w:i.width}));
    its.sort((p,q)=>Math.abs(q.y-p.y)<Math.min(p.fs,q.fs)*0.5?p.x-q.x:q.y-p.y);
    const out=[];
    its.forEach(i=>{const l=out[out.length-1];
      if(l&&Math.abs(l.y-i.y)<l.fs*0.5&&i.x-(l.x+l.w)<l.fs*2.5&&i.x>=l.x-1){l.text+=(i.x-(l.x+l.w)>l.fs*0.15&&!/\s$/.test(l.text)&&!/^\s/.test(i.s)?' ':'')+i.s;l.w=Math.max(l.w,i.x+i.w-l.x);l.fs=Math.max(l.fs,i.fs);}
      else out.push({text:i.s,x:i.x,y:i.y,w:i.w,fs:i.fs});});
    return out.filter(l=>l.text.trim());
  }
  async function aiDraw(L,doc,page,lines,tr,canvasLine){
    const font=await doc.embedFont(L.StandardFonts.Helvetica),ok=new Set(font.getCharacterSet()),pw=page.getWidth();let n=0;
    for(let i=0;i<lines.length;i++){
      const l=lines[i],t=String(tr[i]||'').replace(/\s+/g,' ').trim();if(!t||t===l.text.trim())continue;
      page.drawRectangle({x:l.x-1,y:l.y-l.fs*0.28,width:l.w+2,height:l.fs*1.3,color:L.rgb(1,1,1)});
      const avail=Math.max(l.w,Math.min(l.w*1.3,pw-l.x-8));let plain=true;for(const c of t){if(!ok.has(c.codePointAt(0))){plain=false;break;}}
      if(plain){const w1=font.widthOfTextAtSize(t,l.fs),sz=Math.max(5,Math.min(l.fs,l.fs*avail/w1));page.drawText(t,{x:l.x,y:l.y,size:sz,font,color:L.rgb(0,0,0)});}
      else if(canvasLine){const r=await canvasLine(t,l.fs,avail);const png=await doc.embedPng(r.bytes);page.drawImage(png,{x:l.x,y:l.y-l.fs*0.3,width:r.w,height:r.h});}
      n++;
    }
    return n;
  }
  /*ENDAICORE*/
  const $=id=>document.getElementById(id),st=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
  const cfg=Object.assign({provider:'free',base:'',model:'',key:''},(()=>{try{return JSON.parse(st('amiyo_pdf_ai')||'{}')}catch(e){return{}}})());
  function syncCfg(){document.querySelectorAll('[data-ai]').forEach(e=>{if(document.activeElement!==e)e.value=cfg[e.dataset.ai]||'';});document.querySelectorAll('.ai-own').forEach(e=>e.style.display=(cfg.provider==='own'||cfg.provider==='local')?'':'none');}
  document.querySelectorAll('[data-ai]').forEach(e=>e.addEventListener('input',()=>{cfg[e.dataset.ai]=e.value;try{localStorage.setItem('amiyo_pdf_ai',JSON.stringify(cfg));}catch(x){}syncCfg();}));
  syncCfg();
  function validAiBase(base, loc){
    let u; try{ u=new URL(String(base||'').trim()); }catch(_){ throw new Error('Enter a valid AI base URL (starting with https://, or http://localhost for local AI).'); }
    const isLocalHost=/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(u.hostname);
    if(u.protocol!=='https:'&&!(u.protocol==='http:'&&(loc||isLocalHost))) throw new Error('For security, API keys are only sent over https:// (or http://localhost).');
    return u.href.replace(/\/+$/,'');
  }
  async function ask(system,user){
    const loc=cfg.provider==='local',own=cfg.provider==='own'||loc,aBase=String(loc?(cfg.base||'http://localhost:11434/v1'):cfg.base||'').trim(),aModel=String(loc?(cfg.model||'llama3.2'):cfg.model||'').trim();
    if(cfg.provider==='offline') throw new Error('Offline mode only makes summaries. For translation pick Local AI on this device or an online provider under AI settings.');
    if(cfg.provider==='free'&&navigator.onLine===false) throw new Error('You are offline. Translation needs an AI model: reconnect, or choose "Local AI on this device" under AI settings (install Ollama and a model once).');
    if(own&&!loc&&(!aBase||!aModel)) throw new Error('Fill in the base URL and model under AI settings.');
    const url=own?validAiBase(aBase,loc)+'/chat/completions':'https://text.pollinations.ai/openai';
    const body={model:own?aModel:'openai',messages:[{role:'system',content:system},{role:'user',content:user}]};
    let last;
    for(let a=0;a<3;a++){
      const ac=new AbortController(),to=setTimeout(()=>ac.abort(),90000);
      try{
        const r=await fetch(url,{method:'POST',signal:ac.signal,headers:Object.assign({'Content-Type':'application/json'},own&&cfg.key?{Authorization:'Bearer '+cfg.key}:{}),body:JSON.stringify(body)});
        if(r.status===429||r.status>=500){last=new Error('The AI service is busy (error '+r.status+').');await new Promise(z=>setTimeout(z,2500*(a+1)));continue;}
        if(!r.ok)throw new Error('The AI service said no (error '+r.status+').'+(own?' Check your key, URL and model.':' Try your own API under AI settings.'));
        const j=await r.json(),t=j&&j.choices&&j.choices[0]&&j.choices[0].message&&j.choices[0].message.content;
        if(!t)throw new Error('The AI service returned an empty answer.');return t;
      }catch(e){if(e.name==='AbortError')last=new Error('The AI service took too long.');else if(e instanceof TypeError)last=new Error(loc?'Could not reach Local AI. Start Ollama (with OLLAMA_ORIGINS=* so the browser may connect), and check the model name under AI settings.':'Could not reach the AI service. Check your internet connection'+(own?' and the base URL (it must allow browser requests).':'.'));else throw e;}
      finally{clearTimeout(to);}
    }
    throw last||new Error('AI request failed.');
  }
  async function loadPdf(file){const b=new Uint8Array(await file.arrayBuffer());return {bytes:b,pdf:await pdfjsLib.getDocument({data:b.slice()}).promise};}
  /* ---- Step 25: offline summary (key sentences chosen on this device, no internet, no AI) ---- */
  function extractSummary(text,len,style){
    const SW=new Set('the and for are but not you all any can had her was one our out has his how its may new now see two who did get him she too use that this with have from they will been were what when your said each which their there about would these other into than then them some could more also only over such very just like most much many does done being both after before where while should those because between through during under again further once here against'.split(' '));
    const sents=(text.replace(/\s+/g,' ').match(/[^.!?।。\n]+[.!?।。]+|[^.!?।。\n]+$/g)||[]).map(s=>s.trim()).filter(s=>s.length>=25&&s.length<=600&&/[\p{L}]{3}/u.test(s));
    if(!sents.length)return '';
    const toks=s=>(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[]).filter(w=>!SW.has(w)&&!/^\d+$/.test(w));
    const f={};sents.forEach(s=>toks(s).forEach(w=>f[w]=(f[w]||0)+1));
    const mx=Math.max(1,...Object.values(f));
    const sc=sents.map((s,i)=>{const t=toks(s);if(t.length<3)return 0;let v=0;t.forEach(w=>v+=f[w]/mx);
      return v/Math.pow(t.length,0.65)*(i<sents.length*0.1?1.25:1)*(s.length>350?0.85:1);});
    let k={short:5,medium:10,long:18}[len]||10;k=Math.max(1,Math.min(k,Math.ceil(sents.length/3)));
    const picked=sc.map((v,i)=>[v,i]).sort((a,b)=>b[0]-a[0]).slice(0,k).map(x=>x[1]).sort((a,b)=>a-b);
    const seen=[],out=[];
    picked.forEach(i=>{const w=new Set(toks(sents[i]));if(seen.some(q=>{let c=0;w.forEach(x=>q.has(x)&&c++);return c/Math.max(1,w.size)>0.8;}))return;seen.push(w);out.push(sents[i]);});
    return style==='bullets'?out.map(s=>'- '+s).join('\n'):out.join(' ');
  }
  /* ---- Summarizer ---- */
  let sFile=null;
  setupDrop('summ-drop','summ-input',fs=>{if(!fs.length)return;sFile=fs[0];$('summ-filename').textContent=sFile.name+' - '+formatBytes(sFile.size);$('summ-go').disabled=false;setStatus('summ-status','');},false,isPdfFile,'summ-status');
  withBusy($('summ-go'),'Summarizing…',async()=>{
    if(!sFile){setStatus('summ-status','Please choose a PDF first.','err');return;}
    const prog=$('summ-progress');prog.style.display='block';$('summ-out').style.display='none';$('summ-act').style.display='none';
    let curSumm=null, pdf=null;
    try{
      setStatus('summ-status','Reading the PDF…');({pdf}=await loadPdf(sFile));let text='';
      for(let p=1;p<=pdf.numPages&&text.length<400000;p++){const pg=await pdf.getPage(p);try{const tc=await pg.getTextContent();text+=tc.items.map(i=>i.str+(i.hasEOL?'\n':' ')).join('')+'\n\n';}finally{try{pg.cleanup();}catch(_){}}}
      text=text.replace(/[ \t]+/g,' ').trim();
      if(text.length<40){setStatus('summ-status','This PDF has no readable text. If it is a scan, run OCR first.','err');return;}
      const len=$('summ-len').value,style=$('summ-style').value,lang=$('summ-lang').value.trim();
      const target={short:'about 5 short bullet points or one short paragraph',medium:'a clear summary of the main points',long:'a detailed summary that covers every major section'}[len];
      const sys='You summarize documents faithfully. Use only the document. Do not invent facts. '+(style==='bullets'?'Write bullet points starting with "- ".':'Write plain paragraphs.')+(lang&&!/same/i.test(lang)?' Write in '+lang+'.':' Write in the document language.');
      curSumm={text,len,style};
      if(cfg.provider==='offline'||(cfg.provider==='free'&&navigator.onLine===false)){const o=extractSummary(text,len,style);if(!o){setStatus('summ-status','Could not find enough sentences to summarize.','err');return;}$('summ-out').value=o;$('summ-out').style.display='block';$('summ-act').style.display='flex';setStatus('summ-status','Done offline. These are the key sentences of the document in their original wording, picked on this device with no AI. The Language box is ignored in this mode.','ok');return;}
      const chunks=[];for(let i=0;i<text.length;i+=12000)chunks.push(text.slice(i,i+12000));
      const parts=[];prog.max=chunks.length+1;prog.value=0;
      for(let i=0;i<chunks.length;i++){setStatus('summ-status','Summarizing part '+(i+1)+' of '+chunks.length+'…');
        parts.push(chunks.length===1?await ask(sys,'Give '+target+' of this document:\n\n'+chunks[i]):await ask(sys,'Summarize the key points of this part of a longer document in detail:\n\n'+chunks[i]));prog.value++;}
      let out=parts[0];
      if(chunks.length>1){setStatus('summ-status','Combining…');out=await ask(sys,'These are notes from consecutive parts of one document. Merge them into '+target+':\n\n'+parts.join('\n\n---\n\n'));}
      prog.value=prog.max;$('summ-out').value=out.trim();$('summ-out').style.display='block';$('summ-act').style.display='flex';
      setStatus('summ-status','Done. '+(text.length>=400000?'Only the first part of a very long document was used.':''),'ok');
    }catch(err){if(err&&err.name==='CancelError')throw err;if(curSumm&&/Could not reach|offline/i.test(String(err&&err.message))&&cfg.provider!=='local'){const o=extractSummary(curSumm.text,curSumm.len,curSumm.style);if(o){$('summ-out').value=o;$('summ-out').style.display='block';$('summ-act').style.display='flex';setStatus('summ-status','The AI service could not be reached, so this is an offline summary: key sentences in the document\'s own wording, picked on this device.','ok');return;}}setStatus('summ-status','Could not summarize: '+friendlyError(err),'err');}
    finally{try{if(pdf)pdf.destroy();}catch(_){}prog.style.display='none';}
  });
  $('summ-copy').onclick=async()=>{try{await navigator.clipboard.writeText($('summ-out').value);setStatus('summ-status','Copied.','ok');}catch(e){$('summ-out').select();setStatus('summ-status','Press copy on your keyboard to copy the selected text.');}};
  $('summ-dl').onclick=()=>download(new TextEncoder().encode($('summ-out').value),sFile.name.replace(/\.pdf$/i,'')+'-summary.txt','text/plain','summ-status');
  /* ---- Translate ---- */
  let tFile=null;
  setupDrop('trans-drop','trans-input',fs=>{if(!fs.length)return;tFile=fs[0];$('trans-filename').textContent=tFile.name+' - '+formatBytes(tFile.size);$('trans-go').disabled=false;setStatus('trans-status','');},false,isPdfFile,'trans-status');
  const canvasLine=async(t,fs,avail)=>{const sc=3,c=document.createElement('canvas'),x=c.getContext('2d');x.font=(fs*sc)+'px sans-serif';
    const w0=x.measureText(t).width/sc,k=w0>avail?avail/w0:1;c.width=Math.ceil(w0*k*sc)+4;c.height=Math.ceil(fs*1.4*sc);const y=c.getContext('2d');y.scale(k,1);y.font=(fs*sc)+'px sans-serif';y.fillStyle='#000';y.textBaseline='alphabetic';y.fillText(t,0,fs*1.05*sc);
    const bl=await new Promise(r=>c.toBlob(r,'image/png'));const w=c.width/sc,h=c.height/sc;c.width=c.height=0;if(!bl)throw new Error('Could not render translated text.');return {bytes:new Uint8Array(await bl.arrayBuffer()),w,h};};
  /* Step 5: on-device translation (Chrome / Edge built-in Translator API; language packs are downloaded once, then it works offline) */
  const LCODE={english:'en',spanish:'es',french:'fr',german:'de',portuguese:'pt',italian:'it',hindi:'hi',bengali:'bn',chinese:'zh',japanese:'ja',korean:'ko',russian:'ru',arabic:'ar',turkish:'tr',dutch:'nl',polish:'pl',indonesian:'id',vietnamese:'vi',thai:'th',ukrainian:'uk',czech:'cs',swedish:'sv',hebrew:'he',tamil:'ta',telugu:'te',urdu:'ur',greek:'el',romanian:'ro',slovak:'sk',hungarian:'hu',bulgarian:'bg',norwegian:'no',danish:'da',finnish:'fi',croatian:'hr',serbian:'sr',persian:'fa',marathi:'mr',gujarati:'gu',punjabi:'pa',kannada:'kn',malayalam:'ml',nepali:'ne',sinhala:'si',malay:'ms',filipino:'fil','chinese (traditional)':'zh-Hant',swahili:'sw'};
  $('trans-lang').addEventListener('change',()=>{const o=$('trans-lang').value==='__other',i=$('trans-lang-other');i.style.display=o?'':'none';if(o)i.focus();});
  const devTr={};
  async function deviceTranslate(src,lang){
    const noApi='You are offline and this browser has no built-in translator. Reconnect, or use Chrome 138 or newer on a computer (it downloads the language pack once and then translates offline), or choose Local AI on this device under AI settings.';
    if(!('Translator' in self))throw new Error(noApi);
    const l=String(lang).trim().toLowerCase(),tgt=LCODE[l]||(/^[a-z]{2,3}(-[a-z]{2,4})?$/.test(l)?l:null);
    if(!tgt)throw new Error('The built-in translator needs a language name from the list (for example Spanish) or a code such as es.');
    let sl='en';
    if('LanguageDetector' in self){try{const d=await LanguageDetector.create();const r=await d.detect(src.join(' ').slice(0,1500));if(r&&r[0]&&r[0].detectedLanguage&&r[0].detectedLanguage!=='und'&&r[0].confidence>.4)sl=r[0].detectedLanguage;}catch(e){}}
    if(sl.split('-')[0]===tgt.split('-')[0])return src;
    const key=sl+'>'+tgt;
    if(!devTr[key]){
      const av=await Translator.availability({sourceLanguage:sl,targetLanguage:tgt});
      if(av==='unavailable')throw new Error('This browser cannot translate '+sl+' to '+tgt+' on the device.');
      try{devTr[key]=await Translator.create({sourceLanguage:sl,targetLanguage:tgt});}
      catch(e){throw new Error(/NotAllowed|activation/i.test(String(e&&(e.name||e.message)))?'The language pack must be downloaded while online. Reconnect once, press Translate again, and it will work offline afterwards.':String(e&&e.message||e));}
    }
    const out=[];for(const t of src){try{out.push(await devTr[key].translate(t));}catch(e){out.push(t);}}
    return out;
  }
  async function translateBatch(lines,lang){
    const sys='You are a translation engine. Translate into '+lang+'. Keep numbers, names, codes and symbols unchanged. Return ONLY a JSON array of strings, same length and order as the input, with no comments.';
    const src=lines.map(l=>l.text);
    /* Step 5: no internet (or Offline mode) -> use the translator built into the browser, which runs on this device */
    if(cfg.provider==='offline'||(cfg.provider==='free'&&navigator.onLine===false))return await deviceTranslate(src,lang);
    try{
      for(let a=0;a<2;a++){const r=aiJsonArray(await ask(sys,JSON.stringify(src)),src.length);if(r)return r;}
    }catch(e){if(/Could not reach|offline|network|failed to fetch/i.test(String(e&&e.message))&&('Translator' in self))return await deviceTranslate(src,lang);throw e;}
    if(src.length>1){const h=Math.ceil(src.length/2);return (await translateBatch(lines.slice(0,h),lang)).concat(await translateBatch(lines.slice(h),lang));}
    return src;
  }
  /* Several languages at once */
  const trSel=()=>Array.from($('trans-checks').querySelectorAll('input:checked')).map(i=>i.value);
  function trCount(){const n=trSel().length;$('trans-count').textContent=n?n+' language'+(n>1?'s':'')+' selected':'';}
  Array.from($('trans-lang').options).forEach(o=>{if(o.value==='__other')return;const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.value=o.value;c.addEventListener('change',trCount);l.append(c,document.createTextNode(o.textContent));$('trans-checks').appendChild(l);});
  $('trans-multi').addEventListener('change',()=>{const m=$('trans-multi').checked;$('trans-multibox').style.display=m?'':'none';$('trans-row').style.display=m?'none':'';trCount();});
  $('trans-all').onclick=()=>{$('trans-checks').querySelectorAll('input').forEach(i=>i.checked=true);trCount();};
  $('trans-none').onclick=()=>{$('trans-checks').querySelectorAll('input').forEach(i=>i.checked=false);trCount();};
  withBusy($('trans-go'),'Translating…',async()=>{
    if(!tFile){setStatus('trans-status','Please choose a PDF first.','err');return;}
    const multi=$('trans-multi').checked;
    const langs=multi?trSel():[($('trans-lang').value==='__other'?$('trans-lang-other').value:$('trans-lang').value).trim()].filter(Boolean);
    if(!langs.length){setStatus('trans-status',multi?'Tick at least one language.':'Choose or type a language first.','err');return;}
    const prog=$('trans-progress');prog.style.display='block';
    let pdf=null;
    try{
      setStatus('trans-status','Reading the PDF…');const loaded=await loadPdf(tFile);const bytes=loaded.bytes;pdf=loaded.pdf;
      let idx=Array.from({length:pdf.numPages},(_,i)=>i);const rg=$('trans-pages').value.trim();
      if(rg){idx=parseRanges(rg,pdf.numPages);if(!idx.length){setStatus('trans-status','No valid pages in that range.','err');return;}}
      try{await PDFLib.PDFDocument.load(bytes,{updateMetadata:false});}
      catch(e){if(/encrypt/i.test(String(e&&(e.name||e.message)))){setStatus('trans-status','This PDF is password protected. Unlock it first.','err');return;}throw e;}
      const pageLines={};let total=0;
      for(const i of idx){const tc=await (await pdf.getPage(i+1)).getTextContent();pageLines[i]=aiLines(tc.items);total+=pageLines[i].length;}
      if(!total){setStatus('trans-status','This PDF has no readable text. If it is a scan, run OCR first.','err');return;}
      prog.max=idx.length*langs.length;prog.value=0;const results=[],fails=[],base=tFile.name.replace(/\.pdf$/i,'');let lastDone=0;
      for(let li=0;li<langs.length;li++){const lang=langs[li];
        try{const doc=await PDFLib.PDFDocument.load(bytes,{updateMetadata:false});let done=0;
          for(const i of idx){const lines=pageLines[i];
            setStatus('trans-status',(langs.length>1?lang+' ('+(li+1)+' of '+langs.length+'): ':'')+'page '+(i+1)+' ('+((prog.value%idx.length)+1)+' of '+idx.length+')…');
            if(lines.length){const tr=[];for(let k=0;k<lines.length;){let j=k,ch=0;while(j<lines.length&&j-k<40&&ch<3000){ch+=lines[j].text.length;j++;}tr.push(...await translateBatch(lines.slice(k,j),lang));k=j;}
              done+=await aiDraw(PDFLib,doc,doc.getPage(i),lines,tr,canvasLine);}
            prog.value++;}
          lastDone=done;results.push({lang,name:base+'-'+lang.toLowerCase().replace(/[^a-z0-9]+/g,'')+'.pdf',bytes:await doc.save()});
        }catch(err){if(err&&err.name==='CancelError')throw err;fails.push(lang+': '+friendlyError(err));prog.value=Math.min(prog.max,(li+1)*idx.length);}
      }
      if(!results.length){setStatus('trans-status','Could not translate: '+fails.join(' | '),'err');return;}
      if(results.length===1){download(results[0].bytes,results[0].name,'application/pdf','trans-status');
        setStatus('trans-status','Done. '+lastDone+' of '+total+' line(s) translated into '+results[0].lang+'.','ok');}
      else{const z=new JSZip();results.forEach(r=>z.file(r.name,r.bytes));download(await z.generateAsync({type:'uint8array'}),base+'-translations.zip','application/zip','trans-status');
        setStatus('trans-status','Done. '+results.length+' language(s) in one ZIP.'+(fails.length?' Failed: '+fails.join(' | '):''),fails.length?'err':'ok');}
      if(results.length===1&&fails.length)setStatus('trans-status','Done with errors: '+fails.join(' | '),'err');
    }catch(err){if(err&&err.name==='CancelError')throw err;setStatus('trans-status','Could not translate: '+friendlyError(err),'err');}
    finally{try{if(pdf)pdf.destroy();}catch(_){}prog.style.display='none';}
  });
})();


})();
