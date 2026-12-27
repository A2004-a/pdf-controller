/* Protect: AES-256 PDF Encryption Engine (ISO 32000-2 / revision 6) */
/* ===== Protect: real PDF password encryption (AES-256, PDF 2.0 / revision 6) ===== */
const PdfCrypt = (function(){
  const subtle = (typeof crypto !== 'undefined' && crypto.subtle) ? crypto.subtle : null;
  const te = new TextEncoder();
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  const hex = u => Array.from(u, b => b.toString(16).padStart(2,'0')).join('');
  const cat = (...a) => { const o = new Uint8Array(a.reduce((n,x)=>n+x.length,0)); let p=0; a.forEach(x=>{o.set(x,p);p+=x.length;}); return o; };
  const ZERO16 = new Uint8Array(16), EMPTY = new Uint8Array(0);
  function supported(){ return !!subtle; }
  /* PDF passwords are UTF-8, at most 127 bytes */
  function prep(pw){ let b = te.encode(String(pw||'').normalize('NFKC')); if(b.length > 127) b = b.slice(0,127); return b; }
  function pwBytes(pw){ return te.encode(String(pw||'').normalize('NFKC')).length; }
  async function aesCbc(key, iv, data){            /* AES-CBC without padding: drop WebCrypto's padding block */
    const k = await subtle.importKey('raw', key, 'AES-CBC', false, ['encrypt']);
    return new Uint8Array(await subtle.encrypt({name:'AES-CBC', iv}, k, data)).slice(0, data.length);
  }
  const sha = async (bits, d) => new Uint8Array(await subtle.digest('SHA-'+bits, d));
  /* ISO 32000-2 algorithm 2.B */
  async function hash2B(pw, salt, udata){
    let K = await sha(256, cat(pw, salt, udata)), i = 0, E;
    for(;;){
      const unit = cat(pw, K, udata), K1 = new Uint8Array(unit.length*64);
      for(let j=0;j<64;j++) K1.set(unit, j*unit.length);
      E = await aesCbc(K.slice(0,16), K.slice(16,32), K1);
      let m = 0; for(let x=0;x<16;x++) m += E[x];
      K = await sha([256,384,512][m%3], E);
      i++;
      if(i >= 64 && E[E.length-1] <= i-32) break;
    }
    return K.slice(0,32);
  }
  async function makeKeys(userPw, ownerPw, P){
    const fileKey = rnd(32), u = prep(userPw), o = prep(ownerPw);
    const uvs = rnd(8), uks = rnd(8), ovs = rnd(8), oks = rnd(8);
    const U  = cat(await hash2B(u, uvs, EMPTY), uvs, uks);
    const UE = await aesCbc(await hash2B(u, uks, EMPTY), ZERO16, fileKey);
    const O  = cat(await hash2B(o, ovs, U), ovs, oks);
    const OE = await aesCbc(await hash2B(o, oks, U), ZERO16, fileKey);
    const pb = new Uint8Array(16), dv = new DataView(pb.buffer);
    dv.setUint32(0, P>>>0, true); dv.setUint32(4, 0xFFFFFFFF); pb[8] = 0x54;   /* 'T' = metadata encrypted */
    pb.set([0x61,0x64,0x62], 9); pb.set(rnd(4), 12);                          /* 'adb' + filler */
    const Perms = await aesCbc(fileKey, ZERO16, pb);
    return {fileKey, U, UE, O, OE, Perms};
  }
  /* permission flags: P = 0xFFFFF0C0 | allowed bits (print 4, edit 8, copy 16, annotate 32, forms 256, accessibility 512, assemble 1024, hi-res print 2048) */
  function permBits(p){
    p = p || {};
    const on = (k)=> p[k] !== false;
    let f = 0;
    if(on('print')) f |= 4 | (on('printHi') ? 2048 : 0);
    if(on('edit')) f |= 8;
    if(on('copy')) f |= 16;
    if(on('annotate')) f |= 32;
    if(on('forms')) f |= 256;
    if(on('access')) f |= 512;         /* screen-reader access (on by default) */
    if(on('assemble')) f |= 1024;
    return (0xFFFFF0C0 | f) | 0;
  }
  /* ---- AES-128 (V4 / R4): older readers. Needs MD5 + RC4 for the key set-up, taken from the Unlock engine ---- */
  const PADB = Uint8Array.from([0x28,0xBF,0x4E,0x5E,0x4E,0x75,0x8A,0x41,0x64,0x00,0x4E,0x56,0xFF,0xFA,0x01,0x08,0x2E,0x2E,0x00,0xB6,0xD0,0x68,0x3E,0x80,0x2F,0x0C,0xA9,0xFE,0x64,0x53,0x69,0x7A]);
  const SALT = Uint8Array.from([0x73,0x41,0x6C,0x54]);      /* "sAlT" */
  function latin1(pw){ const t = String(pw||''), b = new Uint8Array(t.length); for(let i=0;i<t.length;i++){ const c = t.charCodeAt(i); if(c > 255) return null; b[i] = c; } return b; }
  function ok128(pw){ const b = latin1(pw); return b !== null && b.length <= 32; }
  function keys128(userB, ownerB, P, id){
    const md5 = PdfUnlock.md5, rc4 = PdfUnlock.rc4;
    const pad = b => cat(b, PADB).slice(0, 32);
    const xor = (k, i) => k.map(v => v ^ i);
    const u = pad(userB), o = pad(ownerB);
    let h = md5(o); for(let i=0;i<50;i++) h = md5(h);
    const rk = h.slice(0,16);
    let O = rc4(rk, u); for(let i=1;i<=19;i++) O = rc4(xor(rk,i), O);
    const pb = new Uint8Array(4); new DataView(pb.buffer).setUint32(0, P>>>0, true);
    let k = md5(cat(u, O, pb, id)); for(let i=0;i<50;i++) k = md5(k.slice(0,16));
    const fileKey = k.slice(0,16);
    let U = rc4(fileKey, md5(cat(PADB, id))); for(let i=1;i<=19;i++) U = rc4(xor(fileKey,i), U);
    return {fileKey, O, U: cat(U, new Uint8Array(16))};
  }
  /* bytes: a saved, NOT yet encrypted PDF (no object streams). opts: {userPw, ownerPw, perms, mode:'aes256'|'aes128'} */
  async function encrypt(PDFLib, bytes, opts){
    if(!subtle) throw new Error('This browser blocks the built-in encryption (it needs a secure page). Open the toolkit over https or from a local file in Chrome, Edge, Firefox or Safari.');
    const {PDFDocument, PDFName, PDFNumber, PDFHexString, PDFString, PDFDict, PDFArray, PDFRawStream} = PDFLib;
    const doc = await PDFDocument.load(bytes, {updateMetadata:false, throwOnInvalidObject:false});
    if(doc.isEncrypted) throw new Error('This PDF is already protected.');
    const is128 = opts.mode === 'aes128';
    const userPw = opts.userPw || '';
    const ownerPw = opts.ownerPw || hex(rnd(is128 ? 12 : 24));      /* no owner password given: random, so the user password can never be upgraded */
    const P = permBits(opts.perms);
    const id = rnd(16);
    let K, key256 = null;
    if(is128){
      const ub = latin1(userPw), ob = latin1(ownerPw);
      if(ub === null || ob === null) throw new Error('AES-128 passwords can only use Western letters, numbers and symbols. Use AES-256 for other characters.');
      if(typeof PdfUnlock === 'undefined' || !PdfUnlock.md5) throw new Error('The AES-128 helper did not load.');
      K = keys128(ub, ob, P, id);
    } else {
      K = await makeKeys(userPw, ownerPw, P);
      key256 = await subtle.importKey('raw', K.fileKey, 'AES-CBC', false, ['encrypt']);
    }
    const keyFor = async (ref) => {
      if(!is128) return key256;
      const n = ref.objectNumber, g = ref.generationNumber || 0;
      const h = PdfUnlock.md5(cat(K.fileKey, Uint8Array.of(n & 255, (n >> 8) & 255, (n >> 16) & 255, g & 255, (g >> 8) & 255), SALT));
      return subtle.importKey('raw', h, 'AES-CBC', false, ['encrypt']);
    };
    const encWith = async (ck, d) => { const iv = rnd(16); return cat(iv, new Uint8Array(await subtle.encrypt({name:'AES-CBC', iv}, ck, d))); };
    const isStr = v => v instanceof PDFString || v instanceof PDFHexString;
    async function walk(node, enc){
      if(node instanceof PDFDict){
        for(const [k,v] of node.entries()){
          if(isStr(v)) node.set(k, PDFHexString.of(hex(await enc(v.asBytes()))));
          else if(v instanceof PDFDict || v instanceof PDFArray) await walk(v, enc);
        }
      } else if(node instanceof PDFArray){
        for(let i=0;i<node.size();i++){
          const v = node.get(i);
          if(isStr(v)) node.set(i, PDFHexString.of(hex(await enc(v.asBytes()))));
          else if(v instanceof PDFDict || v instanceof PDFArray) await walk(v, enc);
        }
      }
    }
    let count = 0;
    for(const [ref, obj] of doc.context.enumerateIndirectObjects()){
      const ck = await keyFor(ref), enc = d => encWith(ck, d);
      if(obj instanceof PDFRawStream){
        const type = obj.dict.get(PDFName.of('Type'));
        if(type === PDFName.of('XRef')) continue;
        await walk(obj.dict, enc);
        obj.contents = await enc(obj.contents);
        obj.dict.set(PDFName.of('Length'), PDFNumber.of(obj.contents.length));
      } else if(obj instanceof PDFDict || obj instanceof PDFArray){
        await walk(obj, enc);
      } else if(isStr(obj)){
        doc.context.assign(ref, PDFHexString.of(hex(await enc(obj.asBytes()))));
      }
      count++;
    }
    const H = u => PDFHexString.of(hex(u));
    const enc = doc.context.obj(is128 ? {
      Filter:'Standard', V:4, R:4, Length:128, P:P,
      CF:{ StdCF:{ AuthEvent:'DocOpen', CFM:'AESV2', Length:16 } },
      StmF:'StdCF', StrF:'StdCF',
      O:H(K.O), U:H(K.U), EncryptMetadata:true
    } : {
      Filter:'Standard', V:5, R:6, Length:256, P:P,
      CF:{ StdCF:{ AuthEvent:'DocOpen', CFM:'AESV3', Length:32 } },
      StmF:'StdCF', StrF:'StdCF',
      O:H(K.O), U:H(K.U), OE:H(K.OE), UE:H(K.UE), Perms:H(K.Perms), EncryptMetadata:true
    });
    doc.context.trailerInfo.Encrypt = doc.context.register(enc);
    const idh = H(id);
    doc.context.trailerInfo.ID = doc.context.obj([idh, idh]);
    return await doc.save({useObjectStreams:false});
  }
  return {supported, encrypt, permBits, pwBytes, hash2B, prep, ok128, latin1};
})();

/* Protect: password + permission fields (steps 2-3) */
(function(){
  const $ = id => document.getElementById(id);
  const on = $('protect-pw-on'), box = $('protect-pw-box'), a = $('protect-pw'), b = $('protect-pw2'), eye = $('protect-pw-eye'), msg = $('protect-pw-msg');
  const pon = $('protect-perm-on'), pbox = $('protect-perm-box'), own = $('protect-owner');
  if(!on) return;
  function problem(o){
    if(!PdfCrypt.supported()) return 'This browser blocks the built-in encryption. Open the toolkit from a local file or an https page in a current Chrome, Edge, Firefox or Safari.';
    if(o.mode === 'aes128'){
      const bad = [o.needOpen ? o.p1 : '', o.needPerm ? o.owner : ''].filter(Boolean);
      if(bad.some(x => PdfCrypt.latin1(x) === null)) return 'AES-128 passwords can only use Western letters, numbers and symbols. Switch to AES-256 for other characters.';
      if(bad.some(x => !PdfCrypt.ok128(x))) return 'AES-128 passwords can be at most 32 characters. Use a shorter one, or switch to AES-256.';
    }
    if(o.needOpen){
      if(!o.p1) return 'Type a password, or turn the password option off.';
      if(PdfCrypt.pwBytes(o.p1) > 127) return 'That password is too long (limit is 127 bytes, about 127 English letters). Use a shorter one.';
      if(o.p1 !== o.p2) return 'The two passwords do not match.';
    }
    if(o.needPerm){
      const p = o.perms || {};
      if(['print','printHi','copy','edit','assemble','annotate','forms','access'].every(k => p[k] !== false)) return 'Nothing is limited yet. Untick at least one action, or turn the limits off.';
      if(PdfCrypt.pwBytes(o.owner) > 127) return 'The owner password is too long (limit is 127 bytes).';
      if(o.needOpen && o.owner && String(o.owner).normalize('NFKC') === String(o.p1).normalize('NFKC')) return 'Use a different owner password from the open password, otherwise the limits mean nothing.';
    }
    return '';
  }
  window.protectPwProblem = problem;
  function refresh(){
    box.hidden = !on.checked; pbox.hidden = !pon.checked;
    msg.textContent=''; msg.className='status';
    const mode = ($('protect-enc-mode') || {}).value === 'aes128' ? 'aes128' : 'aes256';
    if(mode === 'aes128'){
      const chk = [on.checked ? a.value : '', pon.checked ? own.value : ''].filter(Boolean);
      if(chk.some(x => PdfCrypt.latin1(x) === null)){ msg.textContent='AES-128 passwords can only use Western letters, numbers and symbols.'; msg.className='status err'; return; }
      if(chk.some(x => !PdfCrypt.ok128(x))){ msg.textContent='AES-128 passwords can be at most 32 characters.'; msg.className='status err'; return; }
    }
    if(!on.checked) return;
    if(PdfCrypt.pwBytes(a.value) > 127){ msg.textContent='Too long: the limit is 127 bytes.'; msg.className='status err'; return; }
    if(b.value && a.value !== b.value){ msg.textContent='Passwords do not match yet.'; msg.className='status err'; return; }
    if(a.value && a.value === b.value){ msg.textContent='Passwords match.'; msg.className='status ok'; }
  }
  on.addEventListener('change', refresh); pon.addEventListener('change', refresh); a.addEventListener('input', refresh); b.addEventListener('input', refresh); own.addEventListener('input', refresh);
  if($('protect-enc-mode')) $('protect-enc-mode').addEventListener('change', refresh);
  eye.addEventListener('click', ()=>{
    const show = a.type === 'password';
    a.type = b.type = show ? 'text' : 'password';
    eye.setAttribute('aria-pressed', show ? 'true' : 'false');
    eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });
  refresh();
})();
window.PdfCrypt = PdfCrypt;
