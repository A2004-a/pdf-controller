/* Tool: Verify Signatures (Step 13) */
/* Step 13: Verify Signatures */
(function(){
  if(window.__pdfcMissing) return;
  var inp=document.getElementById('vf-input'),out=document.getElementById('vf-out');if(!inp||!out)return;
  function st(m,c){window.setStatus('vf-status',m,c);}
  /* the drop box opens the file picker and accepts dropped files like the other tools */
  var dz=document.getElementById('vf-drop');
  if(dz){
    dz.addEventListener('click',function(e){if(e.target!==inp)inp.click();});
    dz.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();inp.click();}});
    ['dragenter','dragover'].forEach(function(ev){dz.addEventListener(ev,function(e){e.preventDefault();dz.classList.add('drag');});});
    ['dragleave','drop'].forEach(function(ev){dz.addEventListener(ev,function(e){e.preventDefault();dz.classList.remove('drag');});});
    dz.addEventListener('drop',function(e){var f=e.dataTransfer&&e.dataTransfer.files;if(f&&f.length){try{inp.files=f;}catch(x){}inp.dispatchEvent(new Event('change'));}});
  }
  function unesc(t){return t.replace(/\\([nrtbf()\\])/g,function(_,c){return {n:'\n',r:'\r',t:'\t',b:'\b',f:'\f'}[c]||c;}).replace(/\\([0-7]{1,3})/g,function(_,o){return String.fromCharCode(parseInt(o,8));});}
  function hex(h){h=h.replace(/\s+/g,'');if(h.length%2)h+='0';var b=[];for(var i=0;i<h.length;i+=2)b.push(parseInt(h.substr(i,2),16));
    if(b[0]===0xFE&&b[1]===0xFF){var r='';for(var j=2;j+1<b.length;j+=2)r+=String.fromCharCode(b[j]<<8|b[j+1]);return r;}return b.map(function(x){return String.fromCharCode(x);}).join('');}
  function str(txt,key){var m=new RegExp('/'+key+'\\s*(\\((?:\\\\.|[^\\\\()])*\\)|<[0-9A-Fa-f\\s]*>)').exec(txt);if(!m)return '';var v=m[1];
    if(v[0]==='<')return hex(v.slice(1,-1));v=unesc(v.slice(1,-1));
    if(v.charCodeAt(0)===0xFE&&v.charCodeAt(1)===0xFF){var r='';for(var i=2;i+1<v.length;i+=2)r+=String.fromCharCode(v.charCodeAt(i)<<8|v.charCodeAt(i+1));return r;}return v;}
  function pdate(d){var m=/D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?(\d\d)?/.exec(d||'');if(!m)return d||'';
    return m[1]+'-'+(m[2]||'01')+'-'+(m[3]||'01')+' '+(m[4]||'00')+':'+(m[5]||'00')+(/[Zz+-]/.test(d.slice(2))?' ('+(d.match(/[Zz]|[+-]\d\d'?\d*'?$/)||[''])[0]+')':'');}
  function card(cls,title,lines){var d=document.createElement('div');d.className='vf-it '+cls;var b=document.createElement('b');b.textContent=title;d.appendChild(b);
    lines.forEach(function(l){var p=document.createElement('div');p.textContent=l;d.appendChild(p);});out.appendChild(d);}
  inp.addEventListener('change',async function(){
    out.textContent='';var f=inp.files[0];if(!f)return;
    if(!/\.pdf$/i.test(f.name)&&!/pdf/.test(f.type)){st('Please choose a PDF.','err');return;}
    st('Reading…');
    try{
      var buf=new Uint8Array(await f.arrayBuffer()),txt=new TextDecoder('iso-8859-1').decode(buf),len=buf.length,n=0,m,re=/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;
      while((m=re.exec(txt))){
        n++;var s0=+m[1],a=+m[2],b=+m[3],c=+m[4];
        if(!(s0===0&&a>0&&b>a&&b+c<=len)){card('vf-warn','Signature '+n+': incomplete or damaged',['The signed range does not start at byte 0 or does not fit this file. The file may have been changed, prefixed, or cut.']);continue;}
        var d=txt.slice(Math.max(0,a-1500),a)+' '+txt.slice(b,b+1500),end=b+c,tail=txt.slice(end).replace(/[\s\0]+$/,'').length;
        var nm=str(d,'Name'),dt=pdate(str(d,'M')),rs=str(d,'Reason'),lc=str(d,'Location'),ci=str(d,'ContactInfo'),sf=(/\/SubFilter\s*\/([\w.]+)/.exec(d)||[])[1]||'';
        var L=[];L.push('Signer name: '+(nm||'not stated in the signature (it may be inside the certificate)'));
        if(dt)L.push('Signing time claimed: '+dt);if(rs)L.push('Reason: '+rs);if(lc)L.push('Location: '+lc);if(ci)L.push('Contact: '+ci);if(sf)L.push('Type: '+sf);
        L.push('Note: structural ByteRange check only — cryptographic signature validity is not verified in the browser.');
        if(!tail){L.push('Coverage: ByteRange spans from byte 0 to the end of the file.');card('vf-ok','Signature '+n+' (range intact, unverified)',L);}
        else{L.push('Coverage: '+tail+' bytes follow this signature. Either a later signature or an edit was added after signing.');card('vf-warn','Signature '+n+' (file continues after it)',L);}
      }
      var stamps=[];
      try{var doc=await PDFLib.PDFDocument.load(buf,{ignoreEncryption:true,updateMetadata:false});if(!doc.isEncrypted){var sub=doc.getSubject()||'',r2=/Signed by [^\r\n]*?\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})? UTC/g,x;while((x=r2.exec(sub)))stamps.push(x[0]);}}catch(e){}
      if(stamps.length)card('vf-ok','Visible signature stamps ('+stamps.length+')',stamps.concat(['These come from Request Signature. They show who signed and when, but anyone can edit this text, so they are not proof.']));
      if(!n&&!stamps.length){card('vf-none','No signatures found',['This PDF has no digital signature and no stamps from Request Signature.']);st('No signatures found.');}
      else st('Found '+n+' digital signature'+(n===1?'':'s')+' and '+stamps.length+' stamp'+(stamps.length===1?'':'s')+'.','ok');
    }catch(e){st('Could not read this file: '+e.message,'err');}
  });
})();
