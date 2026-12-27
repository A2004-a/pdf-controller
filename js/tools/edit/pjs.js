/* Tool: PDF JavaScript */
(function(){
if(window.__pdfcMissing) return;
/* ===== Step 25: PDF JavaScript (Acrobat "Use JavaScript"): add, read, check, try and remove scripts in documents and form fields ===== */
(function(){
  const $=id=>document.getElementById(id);
  if(!$('pjs')||!window.PDFLib) return;
  const L=PDFLib, N=L.PDFName;
  const TRIG={K:'Keystroke (as you type)',F:'Format (how the value looks)',V:'Validate (when you leave the field)',C:'Calculate (when other fields change)',U:'Mouse up (click)',D:'Mouse down',E:'Mouse enters',X:'Mouse leaves',Fo:'Gets focus',Bl:'Loses focus'};
  const FIELD_LEVEL={K:1,F:1,V:1,C:1};
  const DOCEV={WC:'Before the PDF closes',WS:'Before saving',DS:'After saving',WP:'Before printing',DP:'After printing'};
  const RISKY=/\b(launchURL|getURL|submitForm|mailDoc|mailForm|importDataObject|exportDataObject|importAnFDF|importAnXFDF|importTextData|exportAsText|exportAsFDF|exportAsXFDF|saveAs|execMenuItem|eval|SOAP|Collab|OLE|ADBC|createDataObject|setDataObjectContents)\b|\bNet\.|\bapp\.response|\butil\.stream/;
  let file=null, bytes=null, fields=[], existing=[], removeKeys=new Set(), pending=[], lastTest=null, loadSeq=0, trySeq=0;

  /* ---------- small helpers ---------- */
  const q=s=>JSON.stringify(String(s));
  const csv=s=>String(s||'').split(',').map(x=>x.trim()).filter(Boolean);
  const isStr=o=>o instanceof L.PDFString||o instanceof L.PDFHexString;
  const ascii=s=>/^[\x00-\x7f]*$/.test(s);
  function mkText(js){ /* hex string: plain bytes for ASCII, UTF-16 with BOM otherwise */
    js=String(js).replace(/\r\n?/g,'\n');
    if(ascii(js)) return L.PDFHexString.of(Array.from(js).map(c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join(''));
    return L.PDFHexString.fromText(js);
  }
  function mkKey(name){ return (/^[\x20-\x7e]*$/.test(name)&&!/[()\\]/.test(name))?L.PDFString.of(name):L.PDFHexString.fromText(name); }
  function readJs(o,seen){
    try{
      if(!o) return '';
      if(!seen) seen=new Set();
      if(o instanceof L.PDFRef){ const rk=o.toString(); if(seen.has(rk)) return ''; seen.add(rk); return readJs(bytesCtx.lookup(o),seen); }
      if(isStr(o)) return o.decodeText();
      if(o instanceof L.PDFRawStream||o instanceof L.PDFStream){
        const raw=(o instanceof L.PDFRawStream)?L.decodePDFRawStream(o).decode():o.getContents();
        if(raw[0]===0xFE&&raw[1]===0xFF) return new TextDecoder('utf-16be').decode(raw.subarray(2));
        if(raw[0]===0xFF&&raw[1]===0xFE) return new TextDecoder('utf-16le').decode(raw.subarray(2));
        return new TextDecoder('utf-8').decode(raw);
      }
    }catch(e){}
    return '';
  }
  let bytesCtx=null; /* the pdf-lib context of the document being scanned (for resolving references) */
  const isJsAction=d=>{ const s=d&&d.lookup(N.of('S')); return !!s&&String(s)==='/JavaScript'; };
  function chain(head){
    const out=[], seen=new Set();
    (function walk(d){
      if(!d||seen.has(d)) return; seen.add(d); out.push(d);
      const nx=d.lookup(N.of('Next'));
      if(nx instanceof L.PDFDict) walk(nx);
      else if(nx instanceof L.PDFArray) for(let i=0;i<nx.size();i++){ const e=nx.lookup(i); if(e instanceof L.PDFDict) walk(e); }
    })(head);
    return out;
  }
  function dropFromChain(holder,key,target){
    const head=holder.lookupMaybe(N.of(key),L.PDFDict); if(!head) return;
    const keep=chain(head).filter(d=>d!==target);
    keep.forEach((d,i)=>{ if(i<keep.length-1) d.set(N.of('Next'),keep[i+1]); else d.delete(N.of('Next')); });
    if(keep.length) holder.set(N.of(key),keep[0]); else holder.delete(N.of(key));
  }
  function flat(node,out,seen){
    if(!node||seen.has(node)) return out; seen.add(node);
    const nm=node.lookupMaybe(N.of('Names'),L.PDFArray);
    if(nm) for(let i=0;i+1<nm.size();i+=2){ const k=nm.lookup(i); out.push({name:isStr(k)?k.decodeText():String(k),value:nm.get(i+1)}); }
    const kids=node.lookupMaybe(N.of('Kids'),L.PDFArray);
    if(kids) for(let i=0;i<kids.size();i++) flat(kids.lookupMaybe(i,L.PDFDict),out,seen);
    return out;
  }
  function nsEntries(doc){
    const names=doc.catalog.lookupMaybe(N.of('Names'),L.PDFDict), tree=names&&names.lookupMaybe(N.of('JavaScript'),L.PDFDict);
    return tree?flat(tree,[],new Set()):[];
  }
  function writeNs(doc,entries){
    const cat=doc.catalog; let names=cat.lookupMaybe(N.of('Names'),L.PDFDict);
    if(!entries.length){ if(names) names.delete(N.of('JavaScript')); return; }
    if(!names){ names=doc.context.obj({}); cat.set(N.of('Names'),names); }
    entries.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
    const arr=doc.context.obj([]); entries.forEach(e=>{ arr.push(mkKey(e.name)); arr.push(e.value); });
    names.set(N.of('JavaScript'),doc.context.obj({Names:arr}));
  }
  const mkAction=(doc,js)=>doc.context.obj({Type:'Action',S:'JavaScript',JS:mkText(js)});

  /* ---------- scan: every JavaScript action in the file ---------- */
  function scan(doc){
    bytesCtx=doc.context;
    const items=[], cat=doc.catalog;
    const add=(key,scope,label,js,remove)=>items.push({key,scope,label,js,risky:RISKY.test(js),remove});
    /* document-level scripts (run when the PDF opens) */
    nsEntries(doc).forEach(e=>{
      const a=doc.context.lookupMaybe(e.value,L.PDFDict), js=a?readJs(a.get(N.of('JS'))):'';
      add('ns:'+e.name,'Document script','\u201c'+e.name+'\u201d \u2013 runs when the PDF opens',js,()=>{ writeNs(doc,nsEntries(doc).filter(x=>x.name!==e.name)); });
    });
    /* open action */
    const oa=cat.lookupMaybe(N.of('OpenAction'),L.PDFDict);
    if(oa) chain(oa).filter(isJsAction).forEach((d,i)=>add('open:'+i,'Open action','Runs when the PDF opens',readJs(d.get(N.of('JS'))),()=>dropFromChain(cat,'OpenAction',d)));
    /* document events */
    const caa=cat.lookupMaybe(N.of('AA'),L.PDFDict);
    if(caa) Object.keys(DOCEV).forEach(k=>{
      const h=caa.lookupMaybe(N.of(k),L.PDFDict); if(!h) return;
      chain(h).filter(isJsAction).forEach((d,i)=>add('ev:'+k+':'+i,'Document event',DOCEV[k],readJs(d.get(N.of('JS'))),()=>{ dropFromChain(caa,k,d); if(!caa.keys().length) cat.delete(N.of('AA')); }));
    });
    /* form fields */
    let form=null; try{ form=doc.getForm(); }catch(e){}
    if(form){
      const used=Object.create(null);
      form.getFields().forEach(f=>{
        const nm=f.getName(), holders=[]; const seen=new Set();
        [f.acroField.dict].concat(f.acroField.getWidgets().map(w=>w.dict)).forEach(h=>{ if(!seen.has(h)){ seen.add(h); holders.push(h); } });
        holders.forEach(h=>{
          const aa=h.lookupMaybe(N.of('AA'),L.PDFDict);
          if(aa) aa.keys().forEach(k=>{
            const kk=k.decodeText(); if(!TRIG[kk]) return;
            const head=aa.lookupMaybe(k,L.PDFDict); if(!head) return;
            chain(head).filter(isJsAction).forEach(d=>{
              let key='f:'+nm+':'+kk; used[key]=(used[key]||0)+1; if(used[key]>1) key+='#'+used[key];
              add(key,'Form field','\u201c'+nm+'\u201d \u2013 '+TRIG[kk],readJs(d.get(N.of('JS'))),()=>{ dropFromChain(aa,kk,d); if(!aa.keys().length) h.delete(N.of('AA')); });
            });
          });
          const a=h.lookupMaybe(N.of('A'),L.PDFDict);
          if(a) chain(a).filter(isJsAction).forEach(d=>{
            let key='f:'+nm+':A'; used[key]=(used[key]||0)+1; if(used[key]>1) key+='#'+used[key];
            add(key,'Form field','\u201c'+nm+'\u201d \u2013 click action',readJs(d.get(N.of('JS'))),()=>dropFromChain(h,'A',d));
          });
        });
      });
    }
    /* pages and links */
    doc.getPages().forEach((pg,pi)=>{
      const aa=pg.node.lookupMaybe(N.of('AA'),L.PDFDict);
      if(aa) [['O','opens'],['C','closes']].forEach(([k,w])=>{
        const h=aa.lookupMaybe(N.of(k),L.PDFDict); if(!h) return;
        chain(h).filter(isJsAction).forEach((d,i)=>add('p'+pi+':'+k+':'+i,'Page','Page '+(pi+1)+' '+w,readJs(d.get(N.of('JS'))),()=>{ dropFromChain(aa,k,d); if(!aa.keys().length) pg.node.delete(N.of('AA')); }));
      });
      const an=pg.node.Annots();
      if(an) for(let j=0;j<an.size();j++){
        const ad=an.lookupMaybe(j,L.PDFDict); if(!ad) continue;
        const st=ad.lookup(N.of('Subtype')); if(st&&String(st)==='/Widget') continue;
        const a=ad.lookupMaybe(N.of('A'),L.PDFDict);
        if(a) chain(a).filter(isJsAction).forEach((d,i)=>add('p'+pi+':an'+j+':A'+i,'Link','Page '+(pi+1)+' link or note',readJs(d.get(N.of('JS'))),()=>dropFromChain(ad,'A',d)));
      }
    });
    return items;
  }

  /* ---------- apply one new script ---------- */
  function uniqueName(doc,base){
    const have=new Set(nsEntries(doc).map(e=>e.name)); base=(base||'Script').replace(/[^A-Za-z0-9_ .\-]/g,'_').trim()||'Script';
    let nm=base,i=2; while(have.has(nm)) nm=base+' '+(i++); return nm;
  }
  function applyAdd(doc,it){
    const cat=doc.catalog, ctx=doc.context;
    if(it.scope==='open'){
      const en=nsEntries(doc); en.push({name:uniqueName(doc,it.name),value:ctx.register(mkAction(doc,it.js))}); writeNs(doc,en); return;
    }
    if(DOCEV[it.scope]){
      let aa=cat.lookupMaybe(N.of('AA'),L.PDFDict); if(!aa){ aa=ctx.obj({}); cat.set(N.of('AA'),aa); }
      aa.set(N.of(it.scope),mkAction(doc,it.js)); return;
    }
    /* form field */
    const form=doc.getForm(); const f=form.getFields().find(x=>x.getName()===it.field);
    if(!f) throw new Error('The field \u201c'+it.field+'\u201d is not in this PDF.');
    const holders=FIELD_LEVEL[it.trig]?[f.acroField.dict]:f.acroField.getWidgets().map(w=>w.dict);
    if(!holders.length) throw new Error('The field \u201c'+it.field+'\u201d has no place on the page to attach a click action.');
    holders.forEach(h=>{
      let aa=h.lookupMaybe(N.of('AA'),L.PDFDict); if(!aa){ aa=ctx.obj({}); h.set(N.of('AA'),aa); }
      aa.set(N.of(it.trig),mkAction(doc,it.js));
      if(it.trig==='U') h.delete(N.of('A'));
    });
    const acro=form.acroForm.dict;
    if(it.trig==='C'){
      let co=acro.lookupMaybe(N.of('CO'),L.PDFArray); if(!co){ co=ctx.obj([]); acro.set(N.of('CO'),co); }
      let has=false; for(let i=0;i<co.size();i++){ if(String(co.get(i))===String(f.ref)) has=true; }
      if(!has) co.push(f.ref);
    }
    if(it.trig==='C'||it.trig==='F') acro.set(N.of('NeedAppearances'),L.PDFBool.True);
  }

  /* ---------- recipes ---------- */
  const FMT=[['mm/dd/yyyy','mm/dd/yyyy  (12/31/2026)'],['dd/mm/yyyy','dd/mm/yyyy  (31/12/2026)'],['yyyy-mm-dd','yyyy-mm-dd  (2026-12-31)'],['mmm d, yyyy','mmm d, yyyy  (Dec 31, 2026)'],['d mmmm yyyy','d mmmm yyyy  (31 December 2026)'],['dd-mmm-yy','dd-mmm-yy  (31-Dec-26)']];
  const decP=(def)=>({id:'dec',label:'Decimals',type:'number',def:def,min:0,max:10});
  const RECIPES=[
    {id:'calc',scope:'field',trig:'C',label:'Calculate: sum, product, average, smallest or largest of fields',params:[
      {id:'op',label:'Operation',type:'select',opts:[['sum','Sum'],['product','Product'],['avg','Average'],['min','Smallest'],['max','Largest']]},
      {id:'src',label:'Fields to use',type:'fields',ph:'Qty1, Qty2, Qty3'}, decP(2)],
      gen:p=>{ const dec=Math.max(0,Math.min(10,Math.floor(+p.dec||0)));
        const body={sum:'var r = 0;\nfor (var j = 0; j < vals.length; j++) r += vals[j];',product:'var r = 1;\nfor (var j = 0; j < vals.length; j++) r *= vals[j];',avg:'var r = 0;\nfor (var j = 0; j < vals.length; j++) r += vals[j];\nr = r / vals.length;',min:'var r = Math.min.apply(null, vals);',max:'var r = Math.max.apply(null, vals);'}[p.op]||'';
        return 'var names = '+JSON.stringify(csv(p.src))+';\nvar vals = [];\nfor (var i = 0; i < names.length; i++) {\n  var f = this.getField(names[i]);\n  if (f && f.value !== "" && !isNaN(Number(f.value))) vals.push(Number(f.value));\n}\nif (vals.length === 0) {\n  event.value = "";\n} else {\n'+body.replace(/^/gm,'  ')+'\n  event.value = Number(r.toFixed('+dec+'));\n}'; },
      check:p=>csv(p.src).length?'':'Type at least one field name to calculate from.'},
    {id:'pct',scope:'field',trig:'C',label:'Calculate: add, take off or work out a percentage (tax, discount)',params:[
      {id:'base',label:'Amount field',type:'fields',ph:'Subtotal'},{id:'rate',label:'Percent',type:'number',def:18,min:-1000,max:1000},
      {id:'mode',label:'Result',type:'select',opts:[['add','Amount plus the percentage'],['less','Amount minus the percentage'],['only','Only the percentage']]}],
      gen:p=>'var f = this.getField('+q(csv(p.base)[0]||'')+');\nvar a = f ? Number(f.value) : NaN;\nif (!f || f.value === "" || isNaN(a)) {\n  event.value = "";\n} else {\n  var pct = a * '+(+p.rate||0)+' / 100;\n  event.value = Number(('+({add:'a + pct',less:'a - pct',only:'pct'}[p.mode]||'a + pct')+').toFixed(2));\n}',
      check:p=>csv(p.base).length?'':'Type the name of the amount field.'},
    {id:'numfmt',scope:'field',trig:'F',label:'Format as a number or money',params:[decP(2),{id:'sym',label:'Currency symbol',type:'text',def:'$',ph:'$ or \u20ac or blank'},
      {id:'pre',label:'Symbol position',type:'select',opts:[['true','Before the number'],['false','After the number']]},
      {id:'sep',label:'Separators',type:'select',opts:[['0','1,234.56'],['1','1234.56'],['2','1.234,56'],['3','1234,56']]}],
      gen:p=>'AFNumber_Format('+Math.max(0,Math.min(10,Math.floor(+p.dec||0)))+', '+(+p.sep||0)+', 0, 0, '+q(p.sym||'')+', '+(p.pre==='false'?'false':'true')+');'},
    {id:'pctfmt',scope:'field',trig:'F',label:'Format as a percent',params:[decP(1)],gen:p=>'AFPercent_Format('+Math.max(0,Math.min(10,Math.floor(+p.dec||0)))+', 0);'},
    {id:'datefmt',scope:'field',trig:'F',label:'Format as a date',params:[{id:'fmt',label:'Date style',type:'select',opts:FMT}],gen:p=>'AFDate_FormatEx('+q(p.fmt||'mm/dd/yyyy')+');'},
    {id:'k_num',scope:'field',trig:'K',label:'Allow only numbers while typing',params:[decP(2)],gen:p=>'AFNumber_Keystroke('+Math.max(0,Math.min(10,Math.floor(+p.dec||0)))+', 0, 0, 0, "", true);'},
    {id:'k_digits',scope:'field',trig:'K',label:'Allow only digits 0\u20139 while typing (phone, ID, PIN)',params:[],gen:()=>'// Block anything that is not a digit\nif (!event.willCommit && event.change && !/^[0-9]+$/.test(event.change)) {\n  event.rc = false;\n}'},
    {id:'k_upper',scope:'field',trig:'K',label:'Turn typed letters into CAPITALS',params:[],gen:()=>'if (!event.willCommit) {\n  event.change = event.change.toUpperCase();\n}'},
    {id:'v_req',scope:'field',trig:'V',label:'Required: do not accept an empty answer',params:[{id:'msg',label:'Message',type:'text',def:'This field is required.'}],gen:p=>'if (event.value === "") {\n  app.alert('+q(p.msg||'This field is required.')+');\n  event.rc = false;\n}'},
    {id:'v_range',scope:'field',trig:'V',label:'Accept only numbers between a minimum and a maximum',params:[{id:'min',label:'Minimum',type:'number',def:0},{id:'max',label:'Maximum',type:'number',def:100}],
      gen:p=>'AFRange_Validate(true, '+(+p.min||0)+', true, '+(+p.max||0)+');',check:p=>(+p.min>+p.max)?'The minimum is bigger than the maximum.':''},
    {id:'v_email',scope:'field',trig:'V',label:'Check that the answer looks like an email address',params:[],gen:()=>'if (event.value !== "" && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(event.value)) {\n  app.alert("Please enter a valid email address.");\n  event.rc = false;\n}'},
    {id:'show',scope:'field',trig:'V',label:'Show or hide another field depending on this answer (drop-down or text box)',params:[{id:'target',label:'Other field',type:'fields',ph:'Spouse name'},{id:'val',label:'Show it when this answer is',type:'text',def:'Yes'}],
      gen:p=>'var f = this.getField('+q(csv(p.target)[0]||'')+');\nif (f) {\n  f.display = (event.value === '+q(p.val)+') ? display.visible : display.hidden;\n}',check:p=>csv(p.target).length?'':'Type the name of the field to show or hide.'},
    {id:'a_alert',scope:'field',trig:'U',label:'Click: show a message',params:[{id:'msg',label:'Message',type:'text',def:'Thank you!'}],gen:p=>'app.alert('+q(p.msg||'')+');'},
    {id:'a_reset',scope:'field',trig:'U',label:'Click: clear the whole form',params:[],gen:()=>'this.resetForm();'},
    {id:'a_print',scope:'field',trig:'U',label:'Click: print the PDF',params:[],gen:()=>'this.print({ bUI: true, bSilent: false, bShrinkToFit: true });'},
    {id:'a_url',scope:'field',trig:'U',label:'Click: open a web address',params:[{id:'url',label:'Web address',type:'text',def:'https://',ph:'https://example.com'}],
      gen:p=>'app.launchURL('+q(p.url)+', true);',check:p=>/^https?:\/\/[^\s]+\.[^\s]+/i.test(p.url||'')?'':'Type a full web address that starts with http:// or https://.'},
    {id:'d_today',scope:'doc',label:'Put today\u2019s date into a field',params:[{id:'target',label:'Field',type:'fields',ph:'Date'},{id:'fmt',label:'Date style',type:'select',opts:FMT}],
      gen:p=>'var f = this.getField('+q(csv(p.target)[0]||'')+');\nif (f) {\n  f.value = util.printd('+q(p.fmt||'mm/dd/yyyy')+', new Date());\n}',check:p=>csv(p.target).length?'':'Type the name of the field.'},
    {id:'d_alert',scope:'doc',label:'Show a message',params:[{id:'msg',label:'Message',type:'text',def:'Please fill in every field before you print.'}],gen:p=>'app.alert('+q(p.msg||'')+');'},
    {id:'blank',scope:'any',label:'Write my own script',params:[],gen:()=>'// Write your script here\n'}
  ];

  /* ---------- the try-it sandbox: a worker with no network and no page access ---------- */
  const WORKER_SRC='\
var post=self.postMessage.bind(self);\
self.postMessage=self.fetch=self.XMLHttpRequest=self.WebSocket=self.importScripts=self.indexedDB=self.EventSource=self.caches=self.BroadcastChannel=self.Worker=self.SharedWorker=self.WebTransport=undefined;\
try{Object.defineProperty(self,"navigator",{value:undefined,configurable:false});}catch(_){try{self.navigator=undefined;}catch(__){}}\
var MON=["January","February","March","April","May","June","July","August","September","October","November","December"],DAY=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];\
function pad(n,l){n=String(n);while(n.length<(l||2))n="0"+n;return n;}\
function fmtDate(f,d){return String(f).replace(/yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|HH|H|hh|h|MM|ss|tt/g,function(t){switch(t){case"yyyy":return d.getFullYear();case"yy":return pad(d.getFullYear()%100);case"mmmm":return MON[d.getMonth()];case"mmm":return MON[d.getMonth()].slice(0,3);case"mm":return pad(d.getMonth()+1);case"m":return d.getMonth()+1;case"dddd":return DAY[d.getDay()];case"ddd":return DAY[d.getDay()].slice(0,3);case"dd":return pad(d.getDate());case"d":return d.getDate();case"HH":return pad(d.getHours());case"H":return d.getHours();case"hh":return pad(d.getHours()%12||12);case"h":return d.getHours()%12||12;case"MM":return pad(d.getMinutes());case"ss":return pad(d.getSeconds());case"tt":return d.getHours()<12?"am":"pm";}return t;});}\
function parseNum(v){var s=String(v).replace(/[^0-9.\\-eE]/g,"");var n=parseFloat(s);return isNaN(n)?NaN:n;}\
function groupInt(s,sep){return s.replace(/\\B(?=(\\d{3})+(?!\\d))/g,sep);}\
onmessage=function(m){\
 var d=m.data,out={alerts:[],warn:[],error:null,fields:{},rc:true};\
 var F={};Object.keys(d.fields||{}).forEach(function(k){F[k]={name:k,value:d.fields[k],display:0,readonly:false,required:false};});\
 var display={visible:0,hidden:1,noPrint:2,noView:3};\
 var evt={value:d.value,change:d.change||"",willCommit:!!d.willCommit,rc:true,fieldFull:false,selStart:0,selEnd:0,changeEx:"",target:null};\
 var app={alert:function(x){out.alerts.push(typeof x==="object"&&x?String(x.cMsg):String(x));return 1;},launchURL:function(u){out.alerts.push("[would open the web address] "+u);},beep:function(){},execMenuItem:function(n){out.alerts.push("[menu command blocked in the test] "+n);},viewerVersion:20,viewerType:"Reader"};\
 var util={printd:function(f,dt){return fmtDate(f,dt);},printf:function(){return Array.prototype.join.call(arguments," ");}};\
 var thisObj={getField:function(n){if(!F[n]){out.warn.push("getField(\\""+n+"\\") found no field with that name in the test values; a real PDF would need a field called exactly that.");return null;}return F[n];},resetForm:function(l){var all=l||Object.keys(F);all.forEach(function(k){if(F[k])F[k].value="";});},print:function(){out.alerts.push("[would print the PDF]");},numPages:1,pageNum:0,info:{}};\
 function AFNumber_Format(nd,ss,ns,cs,cur,pre){var n=parseNum(evt.value);if(evt.value===""||isNaN(n)){evt.value="";return;}var neg=n<0;var s=Math.abs(n).toFixed(nd);var p=s.split("."),ip=p[0],fp=p[1]||"";var gs=[",","","." ,""][ss],ds=[".",".",",",","][ss];ip=groupInt(ip,gs);var body=ip+(nd>0?ds+fp:"");if(cur)body=pre?cur+body:body+cur;evt.value=(neg?"-":"")+body;}\
 function AFPercent_Format(nd,ss){var n=parseNum(evt.value);if(evt.value===""||isNaN(n)){evt.value="";return;}var s=(n*100).toFixed(nd);evt.value=s+"%";}\
 function AFDate_FormatEx(f){if(evt.value===""){return;}var t=Date.parse(evt.value);if(isNaN(t)){app.alert("Invalid date/time: please ensure that the date/time exists. Field [ test ] should match format "+f);evt.rc=false;return;}evt.value=fmtDate(f,new Date(t));}\
 function AFNumber_Keystroke(nd,ss,ns,cs,cur,pre){if(evt.willCommit){if(evt.value!==""&&isNaN(parseNum(evt.value))){app.alert("Invalid number.");evt.rc=false;}return;}if(evt.change&&!/^[0-9.,\\-]+$/.test(evt.change)){evt.rc=false;}}\
 function AFRange_Validate(bg,ng,bl,nl){if(evt.value==="")return;var n=parseNum(evt.value);var bad=isNaN(n)||(bg&&n<ng)||(bl&&n>nl);if(bad){var msg="Invalid value: must be ";if(bg&&bl)msg+="greater than or equal to "+ng+" and less than or equal to "+nl;else if(bg)msg+="greater than or equal to "+ng;else msg+="less than or equal to "+nl;app.alert(msg+".");evt.rc=false;}}\
 try{ new Function("event","app","util","display","AFNumber_Format","AFPercent_Format","AFDate_FormatEx","AFNumber_Keystroke","AFRange_Validate","fetch","XMLHttpRequest","importScripts","navigator","caches","BroadcastChannel","Worker","SharedWorker","WebTransport","postMessage","self",d.script).call(thisObj,evt,app,util,display,AFNumber_Format,AFPercent_Format,AFDate_FormatEx,AFNumber_Keystroke,AFRange_Validate); }catch(e){ out.error=String(e&&e.message||e); }\
 out.value=evt.value;out.change=evt.change;out.rc=evt.rc;Object.keys(F).forEach(function(k){out.fields[k]={value:F[k].value,display:F[k].display};});\
 post(out);\
};';

  function runTest(js,vals,evValue,change,willCommit){
    return new Promise((resolve,reject)=>{
      let w,url,done=false;
      try{ url=URL.createObjectURL(new Blob([WORKER_SRC],{type:'text/javascript'})); w=new Worker(url); }catch(e){ reject(new Error('This browser cannot run the test sandbox.')); return; }
      const end=()=>{ done=true; try{ w.terminate(); }catch(e){} try{ URL.revokeObjectURL(url); }catch(e){} };
      const t=setTimeout(()=>{ if(done) return; end(); reject(new Error('The script ran for more than 3 seconds, so the test stopped it. It may contain an endless loop.')); },3000);
      w.onmessage=e=>{ clearTimeout(t); end(); const d=e&&e.data; if(!d||typeof d!=='object'||!Array.isArray(d.alerts)||!Array.isArray(d.warn)||!d.fields||typeof d.fields!=='object'){ reject(new Error('The test sandbox returned an unexpected result.')); return; } resolve(d); };
      w.onerror=e=>{ clearTimeout(t); end(); reject(new Error(e.message||'The test could not run.')); };
      try{ w.postMessage({script:js,fields:vals,value:evValue,change:change,willCommit:willCommit}); }catch(e){ clearTimeout(t); end(); reject(new Error('Could not send the script to the test sandbox.')); }
    });
  }

  /* ---------- UI ---------- */
  const el=(tag,props,kids)=>{ const e=document.createElement(tag); if(props) Object.keys(props).forEach(k=>{ if(k==='text') e.textContent=props[k]; else if(k==='cls') e.className=props[k]; else e.setAttribute(k,props[k]); }); (kids||[]).forEach(c=>e.appendChild(typeof c==='string'?document.createTextNode(c):c)); return e; };
  const scope=()=>$('pjs-where').value;
  const recipe=()=>RECIPES.find(r=>r.id===$('pjs-recipe').value)||RECIPES[RECIPES.length-1];

  function fillTrig(){
    const s=$('pjs-trig'); s.textContent='';
    Object.keys(TRIG).forEach(k=>s.appendChild(el('option',{value:k,text:TRIG[k]})));
  }
  function fillFields(){
    const s=$('pjs-field'); s.textContent='';
    fields.forEach(f=>s.appendChild(el('option',{value:f.name,text:f.name+'  ('+f.type+')'})));
    if(!fields.length) s.appendChild(el('option',{value:'',text:'(no form fields in this PDF)'}));
  }
  function fillRecipes(){
    const s=$('pjs-recipe'), isField=scope()==='field', keep=s.value; s.textContent='';
    RECIPES.filter(r=>r.scope==='any'||(isField?r.scope==='field':r.scope==='doc')).forEach(r=>s.appendChild(el('option',{value:r.id,text:r.label})));
    if(keep&&[...s.options].some(o=>o.value===keep)) s.value=keep;
    syncRecipe(true);
  }
  function paramValues(){
    const p={}; recipe().params.forEach(d=>{ const i=$('pjs-p-'+d.id); if(i) p[d.id]=i.value; }); return p;
  }
  function buildParams(){
    const box=$('pjs-params'); box.textContent='';
    recipe().params.forEach(d=>{
      const id='pjs-p-'+d.id; let inp;
      if(d.type==='select'){ inp=el('select',{id:id}); d.opts.forEach(o=>inp.appendChild(el('option',{value:o[0],text:o[1]}))); }
      else if(d.type==='number'){ inp=el('input',{id:id,type:'number',step:'any'}); if(d.min!=null) inp.min=d.min; if(d.max!=null) inp.max=d.max; inp.value=d.def!=null?d.def:''; }
      else { inp=el('input',{id:id,type:'text',maxlength:'200'}); inp.value=d.def||''; if(d.ph) inp.placeholder=d.ph; if(d.type==='fields'&&fields.length){ inp.setAttribute('list','pjs-fl'); } }
      inp.addEventListener('input',regen); inp.addEventListener('change',regen);
      box.appendChild(el('div',{cls:'row'},[el('label',{for:id,text:d.label}),inp]));
    });
    let dl=$('pjs-fl'); if(!dl){ dl=el('datalist',{id:'pjs-fl'}); box.appendChild(dl); } dl.textContent=''; fields.forEach(f=>dl.appendChild(el('option',{value:f.name})));
    box.appendChild(dl);
  }
  let manual=false;
  function regen(){ const r=recipe(); if(r.id==='blank') return; manual=false; $('pjs-code').value=r.gen(paramValues()); syncUi(); }
  function syncRecipe(force){
    const r=recipe(); buildParams();
    if(scope()==='field'&&r.trig) $('pjs-trig').value=r.trig;
    if(r.id==='blank'){ $('pjs-code').value=r.gen({}); } else $('pjs-code').value=r.gen(paramValues());
    manual=false; syncUi();
  }
  function syncUi(){
    const isField=scope()==='field';
    $('pjs-fieldrow').hidden=!isField; $('pjs-namerow').hidden=scope()!=='open';
    $('pjs-trig').disabled=false;
    const code=$('pjs-code').value;
    $('pjs-add').disabled=!bytes||!code.trim()||(isField&&!fields.length);
    $('pjs-check').disabled=!code.trim(); $('pjs-try').disabled=!code.trim();
    $('pjs-testbox').hidden=!code.trim();
    $('pjs-evrow').hidden=!(isField&&(['K','F','V','C'].indexOf($('pjs-trig').value)>=0));
    $('pjs-chgrow').hidden=!(isField&&$('pjs-trig').value==='K');
    $('pjs-go').disabled=!bytes||!(pending.length||removeKeys.size);
  }
  function note(msg,cls){ const h=$('pjs-hint'); h.textContent=msg||''; h.className='hint'+(cls?' '+cls:''); }
  function styleWarn(js){ return /=>|\blet\b|\bconst\b|`/.test(js)?'Tip: arrow functions, let, const and template strings only work in newer Adobe Acrobat. Older readers need plain var and function.':''; }
  function checkCode(js){
    if(!js.trim()) return 'The script is empty.';
    try{ new Function(js); }catch(e){ return 'Syntax problem: '+(e&&e.message||e); }
    return '';
  }

  function renderExisting(){
    const box=$('pjs-existing'); box.textContent='';
    $('pjs-excount').textContent=existing.length?existing.length+' script'+(existing.length===1?'':'s')+' found':'No scripts in this PDF yet';
    existing.forEach(it=>{
      const id='pjs-x-'+existing.indexOf(it), on=removeKeys.has(it.key);
      const cb=el('input',{type:'checkbox',id:id}); cb.checked=on;
      cb.addEventListener('change',()=>{ if(cb.checked) removeKeys.add(it.key); else removeKeys.delete(it.key); renderExisting(); syncUi(); });
      const pre=el('pre',{cls:'pjs-code',text:it.js.length>1500?it.js.slice(0,1500)+'\n\u2026 ('+(it.js.length-1500)+' more characters)':(it.js||'(empty or unreadable script)')});
      const head=el('div',{cls:'pjs-h'},[el('strong',{text:it.scope+': '}),document.createTextNode(it.label)]);
      if(it.risky) head.appendChild(el('span',{cls:'pjs-risk',text:' \u26a0 uses web, file or menu commands'}));
      box.appendChild(el('div',{cls:'pjs-item'+(on?' off':'')},[head,pre,el('label',{cls:'pjs-rm',for:id},[cb,document.createTextNode(on?' Will be removed when you save':' Remove this script')])]));
    });
  }
  function describe(it){
    if(it.scope==='open') return 'Document script \u201c'+it.name+'\u201d \u2013 runs when the PDF opens';
    if(DOCEV[it.scope]) return 'Document event \u2013 '+DOCEV[it.scope];
    return 'Form field \u201c'+it.field+'\u201d \u2013 '+TRIG[it.trig];
  }
  function renderPending(){
    const box=$('pjs-pending'); box.textContent='';
    pending.forEach((it,i)=>{
      const replaced=existing.some(x=>!removeKeys.has(x.key)&&((it.scope==='field'&&x.key==='f:'+it.field+':'+it.trig)||(DOCEV[it.scope]&&x.key==='ev:'+it.scope+':0')));
      const b=el('button',{type:'button',cls:'clear-btn',text:'Remove'}); b.addEventListener('click',()=>{ pending.splice(i,1); renderPending(); syncUi(); });
      box.appendChild(el('div',{cls:'pjs-item new'},[el('div',{cls:'pjs-h'},[el('strong',{text:'New: '}),document.createTextNode(describe(it))]),
        el('pre',{cls:'pjs-code',text:it.js}), replaced?el('div',{cls:'hint',text:'This replaces the script that is already on that trigger.'}):'', b]));
    });
    $('pjs-pcount').textContent=pending.length?pending.length+' new script'+(pending.length===1?'':'s')+' ready to save':'';
  }

  function resetAll(){ file=null; bytes=null; fields=[]; existing=[]; removeKeys=new Set(); pending=[]; renderExisting(); renderPending(); fillFields(); fillRecipes(); $('pjs-main').hidden=true; $('pjs-testout').textContent=''; syncUi(); }

  $('pjs-where').addEventListener('change',()=>{ fillRecipes(); });
  $('pjs-recipe').addEventListener('change',()=>syncRecipe());
  $('pjs-trig').addEventListener('change',syncUi);
  $('pjs-code').addEventListener('input',()=>{ manual=true; note(''); syncUi(); });

  $('pjs-check').addEventListener('click',()=>{
    const js=$('pjs-code').value, err=checkCode(js);
    if(err) note(err,'err'); else note('Syntax is fine. '+(styleWarn(js)||'Use \u201cTry it\u201d to see what the script does.')+(RISKY.test(js)?' Note: it uses commands that open web pages, files or menus. Acrobat may ask the reader to allow them.':''),'ok');
  });

  $('pjs-try').addEventListener('click',async()=>{
    const myTry=++trySeq, js=$('pjs-code').value, err=checkCode(js), out=$('pjs-testout');
    if(err){ note(err,'err'); return; }
    const vals={}; fields.forEach(f=>vals[f.name]='');
    String($('pjs-sample').value||'').split(/\n/).forEach(l=>{ const i=l.indexOf('='); if(i>0){ const k=l.slice(0,i).trim(), v=l.slice(i+1).trim(); if(k) vals[k]=v; } });
    const isKey=scope()==='field'&&$('pjs-trig').value==='K';
    out.textContent='Running\u2026';
    try{
      const r=await runTest(js,vals,$('pjs-ev').value,isKey?$('pjs-chg').value:'',!isKey);
      if(myTry!==trySeq) return;
      lastTest=r; out.textContent='';
      const line=(label,val)=>out.appendChild(el('div',{},[el('strong',{text:label+' '}),document.createTextNode(val)]));
      if(r.error){ line('Error while running:',r.error); out.className='pjs-testout bad'; return; }
      out.className='pjs-testout good';
      if(scope()==='field'&&['K','F','V','C'].indexOf($('pjs-trig').value)>=0){
        line('Value of this field after the script:',r.value===''||r.value==null?'(empty)':String(r.value));
        if(isKey) line('Typed characters after the script:',r.change===''?'(none)':r.change);
        line('Answer accepted:',r.rc?'yes':'no (the script rejected it)');
      }
      Object.keys(r.fields).forEach(k=>{ if(String(r.fields[k].value)!==String(vals[k]||'')||r.fields[k].display) line('Field \u201c'+k+'\u201d is now:',(r.fields[k].display===1?'hidden. ':(r.fields[k].display===0?'':'display '+r.fields[k].display+'. '))+(r.fields[k].value===''?'(empty)':String(r.fields[k].value))); });
      r.alerts.forEach(a=>line('Message box:',a));
      r.warn.forEach(a=>{ line('Warning:',a); });
      if(!out.children.length) line('The script ran with no visible result.','');
    }catch(e){ if(myTry!==trySeq) return; out.className='pjs-testout bad'; out.textContent=e.message; }
  });

  $('pjs-add').addEventListener('click',()=>{
    const js=$('pjs-code').value.replace(/\r\n?/g,'\n'), r=recipe();
    const miss=(!manual&&r.check)?r.check(paramValues()):''; if(miss){ note(miss,'err'); return; }
    const err=checkCode(js); if(err){ note(err,'err'); return; }
    const sc=scope(), it={scope:sc,js:js};
    if(sc==='open') it.name=($('pjs-name').value||'Script').trim();
    if(sc==='field'){
      it.field=$('pjs-field').value; it.trig=$('pjs-trig').value;
      if(!it.field){ note('Choose a form field first.','err'); return; }
      if(pending.some(p=>p.scope==='field'&&p.field===it.field&&p.trig===it.trig)){ note('You already added a '+TRIG[it.trig].split(' (')[0]+' script to that field. Remove it from the list below first.','err'); return; }
    } else if(DOCEV[sc]&&pending.some(p=>p.scope===sc)){ note('You already added a script for that document event. Remove it from the list below first.','err'); return; }
    pending.push(it); renderPending(); syncUi(); note('Added to the list below. Choose Save PDF when you are done.','ok');
  });

  setupDrop('pjs-drop','pjs-input',async files=>{
    if(!files.length) return;
    const seq=++loadSeq;
    resetAll(); const f=files[0]; $('pjs-filename').textContent=f.name; setStatus('pjs-status','Reading PDF\u2026');
    try{
      const buf=await f.arrayBuffer(); if(seq!==loadSeq) return;
      let doc;
      try{ doc=await L.PDFDocument.load(buf,{updateMetadata:false}); }
      catch(e){ if(/encrypt/i.test(e&&e.message||'')){ setStatus('pjs-status','This PDF is password-protected. Remove the password with the Unlock tool first.','err'); return; } throw e; }
      if(seq!==loadSeq) return;
      file=f; bytes=buf;
      try{ fields=doc.getForm().getFields().map(x=>({name:x.getName(),type:x instanceof L.PDFTextField?'text':x instanceof L.PDFCheckBox?'check box':x instanceof L.PDFRadioGroup?'radio':x instanceof L.PDFDropdown?'drop-down':x instanceof L.PDFOptionList?'list':x instanceof L.PDFButton?'button':x instanceof L.PDFSignature?'signature':'field'})); }catch(e){ fields=[]; }
      existing=scan(doc);
      $('pjs-filename').textContent=f.name+' \u2014 '+doc.getPageCount()+' page(s), '+fields.length+' form field(s)';
      $('pjs-main').hidden=false; fillFields(); fillRecipes(); renderExisting(); renderPending(); syncUi(); setStatus('pjs-status','');
      if(!fields.length) note('This PDF has no form fields. You can still add document scripts. Use Create Form first for field scripts.');
    }catch(err){ if(seq!==loadSeq) return; file=null; bytes=null; $('pjs-filename').textContent=''; setStatus('pjs-status','Could not read this PDF: '+friendlyError(err),'err'); }
  },false,isPdfFile,'pjs-status');

  withBusy($('pjs-go'),'Saving\u2026',async()=>{
    if(!bytes||!file){ setStatus('pjs-status','Please choose a PDF first.','err'); return; }
    if(!pending.length&&!removeKeys.size){ setStatus('pjs-status','Nothing to save yet. Add a script or tick one to remove.','err'); return; }
    const curBytes=bytes, curFile=file;
    try{
      const doc=await L.PDFDocument.load(curBytes,{updateMetadata:false});
      let removed=0; const norm=s=>String(s).replace(/\r\n?/g,'\n').trim(), sig=x=>x.label+'\u0001'+norm(x.js);
      const before=scan(doc), rmItems=before.filter(it=>removeKeys.has(it.key));
      rmItems.forEach(it=>{ it.remove(); removed++; });
      pending.forEach(it=>{
        /* a new script replaces the one on the same trigger, so drop the old one first */
        if(it.scope==='field'||DOCEV[it.scope]) scan(doc).forEach(x=>{ if((it.scope==='field'&&x.key.replace(/#\d+$/,'')==='f:'+it.field+':'+it.trig)||(DOCEV[it.scope]&&x.key.indexOf('ev:'+it.scope+':')===0)) x.remove(); });
        applyAdd(doc,it);
      });
      const out=await doc.save();
      /* self-check: open the saved file again and look for every script */
      const back=await L.PDFDocument.load(out,{updateMetadata:false}), found=scan(back);
      const miss=pending.filter(it=>!found.some(x=>norm(x.js)===norm(it.js)));
      if(miss.length) throw new Error('The saved file did not keep '+miss.length+' script(s), so nothing was downloaded. Please try again.');
      /* compare by content, not by position: removing one script moves the next one into its slot */
      const cnt=(arr,g)=>arr.filter(x=>sig(x)===g).length;
      const stuck=rmItems.filter(it=>{ const g=sig(it); return cnt(found,g)>cnt(before,g)-rmItems.filter(r=>sig(r)===g).length&&!pending.some(p=>norm(p.js)===norm(it.js)); });
      if(stuck.length) throw new Error(stuck.length+' script(s) you asked to remove are still in the saved file, so nothing was downloaded.');
      let t=null; try{ t=await pdfjsLib.getDocument({data:new Uint8Array(out.slice())}).promise; if(!t.numPages) throw 0; }catch(e){ throw new Error('The saved PDF could not be opened again, so nothing was downloaded.'); }finally{ if(t) try{t.destroy();}catch(_){} }
      const msg='Done. Added '+pending.length+' script'+(pending.length===1?'':'s')+(removed?', removed '+removed:'')+'. Checked by reopening the saved file: '+found.length+' script'+(found.length===1?'':'s')+' inside.';
      setStatus('pjs-status',msg,'ok');
      download(out,curFile.name.replace(/\.pdf$/i,'')+'-scripts.pdf','application/pdf','pjs-status');
    }catch(err){ if(err&&err.name==='CancelError') throw err; setStatus('pjs-status','Error: '+friendlyError(err),'err'); }
  });

  window.__pjs={scan:scan,applyAdd:applyAdd,runTest:runTest,recipes:RECIPES,checkCode:checkCode,readJs:readJs};
  fillTrig(); fillFields(); fillRecipes(); syncUi();
})();


})();
