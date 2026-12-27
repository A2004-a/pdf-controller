/* Tool: Certificate Sign (PKCS#7) */
(function(){
if(window.__pdfcMissing) return;
/* ===== Step 19: Certificate Sign (Acrobat "Use a certificate"): real PKCS#7 detached signature from a .pfx/.p12 digital ID ===== */
(function(){
  const $=id=>document.getElementById(id);
  if(!$('certsign')||!window.PDFLib) return;
  const L=PDFLib, N=s=>L.PDFName.of(s);
  const FORGE=['https://cdn.jsdelivr.net/npm/node-forge@1.3.1/dist/forge.min.js','https://unpkg.com/node-forge@1.3.1/dist/forge.min.js'];
  const MARK=[1111111111,2222222222,3333333333], MARKTXT='/ByteRange [ 0 '+MARK.join(' ')+' ]';
  let file=null, ident=null, forgeP=null, signLock=Promise.resolve();
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const toBin=u=>{let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return s;};
  const fromBin=s=>{const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i)&255;return u;};
  function find(h,nd,from){const f=nd[0],n=nd.length,end=h.length-n;for(let i=from||0;i<=end;i++){if(h[i]!==f)continue;let k=1;while(k<n&&h[i+k]===nd[k])k++;if(k===n)return i;}return -1;}
  const pad2=v=>String(v).padStart(2,'0');
  function loadForge(){
    if(window.forge&&window.forge.pkcs7) return Promise.resolve(window.forge);
    if(forgeP) return forgeP;
    forgeP=new Promise((res,rej)=>{let i=0;(function next(){
      if(i>=FORGE.length){forgeP=null;rej(new Error('Could not load the signing library. Connect to the internet once (your browser then keeps it) and try again.'));return;}
      const s=document.createElement('script');s.src=FORGE[i++];
      s.onload=()=>window.forge&&window.forge.pkcs7?res(window.forge):next();
      s.onerror=()=>{s.remove();next();};document.head.appendChild(s);})();});
    return forgeP;
  }
  function describe(forge,cert,key){
    const g=(o,n)=>{const f=o.getField(n);if(!f||!f.value)return '';const v=String(f.value);try{return forge.util.decodeUtf8(v);}catch(e){return v;}};
    const now=Date.now();
    return {name:g(cert.subject,'CN')||g(cert.subject,'O')||'Unnamed signer',email:g(cert.subject,'emailAddress'),issuer:g(cert.issuer,'CN')||g(cert.issuer,'O'),
      self:cert.isIssuer(cert),to:cert.validity.notAfter,expired:now>cert.validity.notAfter.getTime(),early:now<cert.validity.notBefore.getTime(),bits:key.n.bitLength()};
  }
  async function parseP12(bytes,pw){
    const forge=await loadForge(); let p12;
    try{p12=forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.createBuffer(toBin(bytes))),pw);}
    catch(e){const m=(e&&e.message)||'';
      if(/password|MAC|decrypt|PBE|padding/i.test(m)) throw new Error('Wrong password for this certificate.');
      throw new Error('This is not a readable .pfx or .p12 file.');}
    const O=forge.pki.oids, bags=t=>p12.getBags({bagType:t})[t]||[];
    const kb=bags(O.pkcs8ShroudedKeyBag).concat(bags(O.keyBag)), certs=bags(O.certBag).map(b=>b.cert).filter(Boolean);
    if(!kb.length) throw new Error('No private key found in this file, so it cannot sign.');
    const key=kb[0].key;
    if(!key||!key.n) throw new Error('This certificate uses a key type that is not supported yet. Only RSA certificates work.');
    const leaf=certs.find(c=>c.publicKey&&c.publicKey.n&&c.publicKey.n.compareTo(key.n)===0);
    if(!leaf) throw new Error('No certificate in this file matches its private key.');
    return {forge,key,cert:leaf,chain:certs.filter(c=>c!==leaf),info:describe(forge,leaf,key)};
  }
  async function makeId(name,email,years,pw){
    const forge=await loadForge();
    const keys=await new Promise((res,rej)=>forge.pki.rsa.generateKeyPair({bits:2048,workers:0},(e,k)=>e?rej(e):res(k)));
    const cert=forge.pki.createCertificate();cert.publicKey=keys.publicKey;cert.serialNumber='01'+forge.util.bytesToHex(forge.random.getBytesSync(9));
    cert.validity.notBefore=new Date(Date.now()-3600e3);const na=new Date();na.setFullYear(na.getFullYear()+years);cert.validity.notAfter=na;
    const at=[{name:'commonName',value:forge.util.encodeUtf8(name),valueTagClass:forge.asn1.Type.UTF8}];if(email)at.push({name:'emailAddress',value:email});
    cert.setSubject(at);cert.setIssuer(at);
    cert.setExtensions([{name:'basicConstraints',cA:false},{name:'keyUsage',digitalSignature:true,nonRepudiation:true},{name:'extKeyUsage',emailProtection:true},{name:'subjectKeyIdentifier'}]);
    cert.sign(keys.privateKey,forge.md.sha256.create());
    const der=forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(keys.privateKey,[cert],pw,{algorithm:'3des',friendlyName:name})).getBytes();
    return {forge,key:keys.privateKey,cert,chain:[],info:describe(forge,cert,keys.privateKey),p12:fromBin(der)};
  }
  function showId(){
    const b=$('cs-idinfo'); if(!ident){b.hidden=true;b.textContent='';return;}
    const i=ident.info,d=i.to.getFullYear()+'-'+pad2(i.to.getMonth()+1)+'-'+pad2(i.to.getDate());
    b.hidden=false;b.className='cs-id';
    b.innerHTML='<strong>'+esc(i.name)+'</strong>'+(i.email?' ('+esc(i.email)+')':'')+'<br>Issued by '+esc(i.issuer||'unknown')+' &middot; valid until '+d+' &middot; RSA '+i.bits+'-bit'+(i.self?' &middot; self-signed':'');
  }
  function syncUi(){
    const go=$('cs-go'); go.disabled=!(file&&ident);
    $('cs-visopts').hidden=!$('cs-vis').checked; $('cs-pn').hidden=$('cs-pg').value!=='n';
    $('cs-hint').textContent=!file?'Choose a PDF to sign.':!ident?'Load or create a digital ID to continue.':ident.info.self?'This ID is self-signed. Readers will say "unknown identity" unless the signer\u2019s certificate is trusted.':'';
  }
  /* ---- the signing core ---- */
  function sanitize(font,s){let cs=null;try{cs=font.getCharacterSet();}catch(e){}let o='';for(const ch of String(s)){const cp=ch.codePointAt(0);o+=(cs?cs.indexOf(cp)>=0:cp<256)?ch:'?';}return o;}
  const txt=s=>/^[\x20-\x7e]*$/.test(s)?L.PDFString.of(s):L.PDFHexString.fromText(s);
  function when(d){const o=-d.getTimezoneOffset(),a=Math.abs(o);return d.getFullYear()+'.'+pad2(d.getMonth()+1)+'.'+pad2(d.getDate())+' '+pad2(d.getHours())+':'+pad2(d.getMinutes())+':'+pad2(d.getSeconds())+' '+(o<0?'-':'+')+pad2(Math.floor(a/60))+"'"+pad2(a%60)+"'";}
  function pdate(d){const o=-d.getTimezoneOffset(),a=Math.abs(o);return 'D:'+d.getFullYear()+pad2(d.getMonth()+1)+pad2(d.getDate())+pad2(d.getHours())+pad2(d.getMinutes())+pad2(d.getSeconds())+(o<0?'-':'+')+pad2(Math.floor(a/60))+"'"+pad2(a%60)+"'";}
  async function digestOf(forge,out,a,b){
    const len=out.length;
    if(window.crypto&&crypto.subtle){try{const j=new Uint8Array(a+len-b);j.set(out.subarray(0,a),0);j.set(out.subarray(b),a);return toBin(new Uint8Array(await crypto.subtle.digest('SHA-256',j)));}catch(e){}}
    const md=forge.md.sha256.create(),st=1<<20;
    for(let i=0;i<a;i+=st)md.update(toBin(out.subarray(i,Math.min(a,i+st))));
    for(let i=b;i<len;i+=st)md.update(toBin(out.subarray(i,Math.min(len,i+st))));
    return md.digest().getBytes();
  }
  function readRange(out){
    const tail=Math.max(0,out.length-65536), nd=fromBin('/ByteRange');
    let at=-1, idx=tail;
    while((idx=find(out,nd,idx))>=0){ at=idx; idx+=nd.length; }
    if(at<0){ idx=0; while((idx=find(out,nd,idx))>=0){ at=idx; idx+=nd.length; } }
    if(at<0) return null;
    const m=/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/.exec(toBin(out.subarray(at,at+120))); if(!m) return null;
    return {s0:+m[1],l0:+m[2],s1:+m[3],l1:+m[4]};
  }
  /* Re-reads the finished file: range covers everything, digest matches, and the RSA signature checks out. */
  async function verifyOut(forge,out,cert){
    const r=readRange(out); if(!r) return {ok:false,msg:'No signature found in the result.'};
    if(r.s0!==0||r.s1+r.l1!==out.length||out[r.l0]!==0x3c||out[r.s1-1]!==0x3e) return {ok:false,msg:'The signed range does not cover the whole file.'};
    let p7;
    try{p7=forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(forge.util.createBuffer(forge.util.hexToBytes(toBin(out.subarray(r.l0+1,r.s1-1)))),{strict:false,parseAllBytes:false}));}
    catch(e){return {ok:false,msg:'The signature data could not be read back.'};}
    const rc=p7.rawCapture, want=await digestOf(forge,out,r.l0,r.s1);
    let got=null; (rc.authenticatedAttributes||[]).forEach(a=>{if(forge.asn1.derToOid(a.value[0].value)===forge.pki.oids.messageDigest)got=a.value[1].value[0].value;});
    if(got!==want) return {ok:false,msg:'The file content no longer matches the signature.'};
    const set=forge.asn1.create(forge.asn1.Class.UNIVERSAL,forge.asn1.Type.SET,true,rc.authenticatedAttributes);
    const md=forge.md.sha256.create();md.update(forge.asn1.toDer(set).getBytes());
    const cands=cert?[cert]:(p7.certificates||[]); let good=false;
    for(const c of cands){try{if(c.publicKey.verify(md.digest().bytes(),rc.signature)){good=true;break;}}catch(e){}}
    return good?{ok:true,msg:'Signature intact. It covers the whole file.'}:{ok:false,msg:'The signature does not verify with this certificate.'};
  }
  async function signCore(bytes,id,o){
    const forge=id.forge, doc=await L.PDFDocument.load(bytes,{updateMetadata:false}), ctx=doc.context;
    for(const [,obj] of ctx.enumerateIndirectObjects()){ if(obj instanceof L.PDFDict&&obj.has(N('ByteRange'))) throw new Error('This PDF is already signed. Signing again with this tool would break the earlier signature. Sign a copy that has no signatures.'); }
    const nm=id.info.name, now=new Date(), pages=doc.getPageCount();
    const font=await doc.embedFont(L.StandardFonts.Helvetica), bold=await doc.embedFont(L.StandardFonts.HelveticaBold);
    let rect=[0,0,0,0], pageIdx=o.visible?(o.page==='first'?0:o.page==='last'?pages-1:Math.max(0,Math.min(pages-1,(o.pn|0)-1))):0, note='';
    const page=doc.getPage(pageIdx);
    if(o.visible){
      const cb=page.getCropBox(), rot=((page.getRotation().angle%360)+360)%360;
      if(rot!==0){ note=' The page is rotated, so the signature was added without a visible box.'; }
      else{
        const lines=[['Digitally signed by '+nm,bold],['Date: '+when(now),font]]; if(o.reason)lines.push(['Reason: '+o.reason,font]); if(o.location)lines.push(['Location: '+o.location,font]);
        const w=Math.min(220,cb.width-32), h=10*lines.length+8, M=24;
        const x=o.pos[1]==='l'?cb.x+M:o.pos==='bc'?cb.x+(cb.width-w)/2:cb.x+cb.width-M-w, y=o.pos[0]==='t'?cb.y+cb.height-M-h:cb.y+M;
        page.drawRectangle({x,y,width:w,height:h,color:L.rgb(.96,.98,1),borderColor:L.rgb(.2,.35,.65),borderWidth:.75});
        lines.forEach((ln,i)=>{let t=sanitize(ln[1],ln[0]),sz=7.5;while(sz>5.5&&ln[1].widthOfTextAtSize(t,sz)>w-10)sz-=.5;
          if(ln[1].widthOfTextAtSize(t,sz)>w-10){let bs=t;while(bs.length>4&&ln[1].widthOfTextAtSize(bs+'..',sz)>w-10)bs=bs.slice(0,-1);t=bs+'..';}
          page.drawText(t,{x:x+5,y:y+h-11-i*10,size:sz,font:ln[1],color:L.rgb(.1,.15,.3)});});
        rect=[x,y,x+w,y+h];
      }
    }
    let est=forge.asn1.toDer(forge.pki.certificateToAsn1(id.cert)).getBytes().length+1600;
    id.chain.forEach(c=>{est+=forge.asn1.toDer(forge.pki.certificateToAsn1(c)).getBytes().length;});
    const size=Math.max(16384,Math.ceil(est*2*1.25/1024)*1024);
    const sd={Type:'Sig',Filter:'Adobe.PPKLite',SubFilter:'adbe.pkcs7.detached',ByteRange:[0].concat(MARK),Contents:L.PDFHexString.of('0'.repeat(size)),Name:txt(nm),M:L.PDFString.of(pdate(now))};
    if(o.reason)sd.Reason=txt(o.reason); if(o.location)sd.Location=txt(o.location);
    const sigRef=ctx.register(ctx.obj(sd));
    const wref=ctx.register(ctx.obj({Type:'Annot',Subtype:'Widget',FT:'Sig',Rect:rect,V:sigRef,T:L.PDFString.of('Signature_'+now.getTime()),F:132,P:page.ref}));
    const an=page.node.lookup(N('Annots')); if(an instanceof L.PDFArray)an.push(wref); else page.node.set(N('Annots'),ctx.obj([wref]));
    const af=doc.catalog.lookup(N('AcroForm'));
    if(af instanceof L.PDFDict){const fl=af.lookup(N('Fields'));if(fl instanceof L.PDFArray)fl.push(wref);else af.set(N('Fields'),ctx.obj([wref]));af.set(N('SigFlags'),L.PDFNumber.of(3));}
    else doc.catalog.set(N('AcroForm'),ctx.obj({Fields:[wref],SigFlags:3}));
    const out=await doc.save({useObjectStreams:false});
    const bi=find(out,fromBin(MARKTXT),0); if(bi<0) throw new Error('Could not prepare the signature space in this PDF.');
    const ci=find(out,fromBin('/Contents <'),bi); const a=ci+10, b=a+size+2;
    if(ci<0||out[a]!==0x3c||out[b-1]!==0x3e) throw new Error('Could not locate the signature space in this PDF.');
    out.set(fromBin('/ByteRange [ '+('0 '+a+' '+b+' '+(out.length-b)).padEnd(34,' ')+' ]'),bi);
    const dg=await digestOf(forge,out,a,b);
    const p7=forge.pkcs7.createSignedData(); p7.content=forge.util.createBuffer('');
    p7.addCertificate(id.cert); id.chain.forEach(c=>p7.addCertificate(c));
    const O=forge.pki.oids;
    p7.addSigner({key:id.key,certificate:id.cert,digestAlgorithm:O.sha256,authenticatedAttributes:[{type:O.contentType,value:O.data},{type:O.messageDigest,value:dg},{type:O.signingTime,value:now}]});
    /* forge would hash the (empty) content itself; serialize patch so concurrent calls cannot race */
    const prevLock=signLock; let unlock; signLock=new Promise(r=>{unlock=r;});
    await prevLock;
    try{
      const orig=forge.md.sha256.create; let calls=0;
      forge.md.sha256.create=function(){if(calls++===0)return{start(){return this;},update(){return this;},digest(){return forge.util.createBuffer(dg);}};return orig.apply(this,arguments);};
      try{p7.sign({detached:true});}finally{forge.md.sha256.create=orig;}
    }finally{unlock();}
    const hex=forge.util.bytesToHex(forge.asn1.toDer(p7.toAsn1()).getBytes());
    if(hex.length>size) throw new Error('The certificate chain is too large for the signature space.');
    out.set(fromBin(hex.padEnd(size,'0')),a+1);
    const chk=await verifyOut(forge,out,id.cert);
    return {out,chk,note,pageIdx};
  }
  window.__amiyoCertSign={loadForge,parseP12,makeId,signCore,verifyOut};
  /* ---- wiring ---- */
  setupDrop('cs-drop','cs-input',async files=>{
    if(!files.length)return; file=files[0]; $('cs-filename').textContent=file.name+' \u2014 '+Math.max(1,Math.round(file.size/1024))+' KB'; setStatus('cs-status',''); syncUi();
  },false,isPdfFile,'cs-status');
  async function useId(make){
    $('cs-make').disabled=true; $('cs-load').disabled=true; $('cs-go').disabled=true;
    setStatus('cs-status',make?'Creating your digital ID\u2026 this can take a few seconds.':'Reading certificate\u2026');
    try{
      if(make){
        const nm=$('cs-nn').value.trim(), pw=$('cs-np').value;
        if(!nm){setStatus('cs-status','Type your name for the digital ID.','err');return;}
        if(pw.length<4){setStatus('cs-status','Choose a password with at least 4 characters.','err');return;}
        await new Promise(r=>setTimeout(r,30));
        const id=await makeId(nm,$('cs-ne').value.trim(),+$('cs-ny').value,pw); ident=id;
        const safeNm=nm.replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-')||'my';
        download(id.p12,safeNm+'-digital-id.pfx','application/x-pkcs12','cs-status');
        $('cs-np').value=''; setStatus('cs-status','Digital ID created and loaded. A .pfx copy was saved; keep it and its password safe.','ok');
      }else{
        const f=$('cs-p12').files[0]; if(!f){setStatus('cs-status','Choose your .pfx or .p12 certificate file first.','err');return;}
        const id=await parseP12(new Uint8Array(await f.arrayBuffer()),$('cs-pw').value);
        if(id.info.expired){setStatus('cs-status','This certificate expired on '+id.info.to.toISOString().slice(0,10)+'. Use a valid one.','err');ident=null;showId();syncUi();return;}
        if(id.info.early){setStatus('cs-status','This certificate is not valid yet.','err');ident=null;showId();syncUi();return;}
        ident=id; $('cs-pw').value=''; setStatus('cs-status','Certificate loaded.','ok');
      }
    }catch(err){ident=null;setStatus('cs-status',(err&&err.message)||friendlyError(err),'err');}
    finally{$('cs-make').disabled=false;$('cs-load').disabled=false;showId();syncUi();}
  }
  $('cs-load').addEventListener('click',()=>useId(false));
  $('cs-make').addEventListener('click',()=>useId(true));
  $('cs-pw').addEventListener('keydown',e=>{if(e.key==='Enter')useId(false);});
  $('cs-p12').addEventListener('change',()=>{ident=null;showId();syncUi();});
  ['cs-vis','cs-pg'].forEach(i=>$(i).addEventListener('change',syncUi));
  withBusy($('cs-go'),'Signing\u2026',async()=>{
    if(!file){setStatus('cs-status','Please choose a PDF first.','err');return;}
    if(!ident){setStatus('cs-status','Load or create a digital ID first.','err');return;}
    const prog=$('cs-progress');prog.style.display='block';prog.removeAttribute('value');
    try{
      setStatus('cs-status','Signing\u2026');
      const bytes=new Uint8Array(await file.arrayBuffer());
      let r; try{ r=await signCore(bytes,ident,{visible:$('cs-vis').checked,page:$('cs-pg').value,pn:+$('cs-pn').value,pos:$('cs-pos').value,reason:$('cs-reason').value.trim(),location:$('cs-loc').value.trim()}); }
      catch(e){ if(/encrypt/i.test((e&&e.message)||'')){setStatus('cs-status','This PDF is password-protected. Remove the password with the Unlock tool first.','err');return;} throw e; }
      if(!r.chk.ok){setStatus('cs-status','Signing failed its own check, so nothing was saved: '+r.chk.msg,'err');return;}
      checkCompressCancel();
      setStatus('cs-status','Signed by '+ident.info.name+'. Checked after signing: '+r.chk.msg+(ident.info.self?' It is self-signed, so other readers will not trust the identity by default.':'')+r.note,'ok');
      download(r.out,file.name.replace(/\.pdf$/i,'')+'-certsigned.pdf','application/pdf','cs-status');
    }catch(err){if(err&&err.name==='CancelError')throw err;setStatus('cs-status','Error: '+((err&&err.message)||friendlyError(err)),'err');}
    finally{prog.style.display='none';}
  });
  syncUi();
})();


})();
