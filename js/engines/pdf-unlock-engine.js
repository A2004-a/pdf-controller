/* PDF Unlock Engine: RC4 40/128, AES-128, AES-256 Decryption */
/* ===== Unlock PDF: remove a PDF's password / restrictions (RC4 40/128, AES-128, AES-256) — runs fully in the browser ===== */
const PdfUnlock = (function(){
  const subtle = (typeof crypto !== 'undefined' && crypto.subtle) ? crypto.subtle : null;
  const te = new TextEncoder();
  const cat = (...a) => { const o = new Uint8Array(a.reduce((n,x)=>n+x.length,0)); let p=0; a.forEach(x=>{o.set(x,p);p+=x.length;}); return o; };
  const PAD = Uint8Array.from([0x28,0xBF,0x4E,0x5E,0x4E,0x75,0x8A,0x41,0x64,0x00,0x4E,0x56,0xFF,0xFA,0x01,0x08,0x2E,0x2E,0x00,0xB6,0xD0,0x68,0x3E,0x80,0x2F,0x0C,0xA9,0xFE,0x64,0x53,0x69,0x7A]);
  const same = (a,b,n) => { for(let i=0;i<n;i++) if(a[i]!==b[i]) return false; return a.length>=n && b.length>=n; };

  /* ---- MD5 (WebCrypto has none) ---- */
  const MD5_S = [7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
  const MD5_K = new Int32Array(64); for(let i=0;i<64;i++) MD5_K[i] = Math.floor(Math.abs(Math.sin(i+1)) * 4294967296) | 0;
  function md5(data){
    const len = data.length, padLen = ((len + 8) >> 6 << 6) + 64, buf = new Uint8Array(padLen);
    buf.set(data); buf[len] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(padLen-8, (len << 3) >>> 0, true); dv.setUint32(padLen-4, Math.floor(len / 536870912) >>> 0, true);
    let a0 = 0x67452301|0, b0 = 0xefcdab89|0, c0 = 0x98badcfe|0, d0 = 0x10325476|0;
    const M = new Int32Array(16);
    for(let off=0; off<padLen; off+=64){
      for(let i=0;i<16;i++) M[i] = dv.getInt32(off + i*4, true);
      let A=a0, B=b0, C=c0, D=d0;
      for(let i=0;i<64;i++){
        let F, g;
        if(i<16){ F = (B & C) | (~B & D); g = i; }
        else if(i<32){ F = (D & B) | (~D & C); g = (5*i + 1) & 15; }
        else if(i<48){ F = B ^ C ^ D; g = (3*i + 5) & 15; }
        else { F = C ^ (B | ~D); g = (7*i) & 15; }
        F = (F + A + MD5_K[i] + M[g]) | 0;
        A = D; D = C; C = B;
        B = (B + ((F << MD5_S[i]) | (F >>> (32 - MD5_S[i])))) | 0;
      }
      a0 = (a0 + A)|0; b0 = (b0 + B)|0; c0 = (c0 + C)|0; d0 = (d0 + D)|0;
    }
    const out = new Uint8Array(16), od = new DataView(out.buffer);
    od.setInt32(0,a0,true); od.setInt32(4,b0,true); od.setInt32(8,c0,true); od.setInt32(12,d0,true);
    return out;
  }
  /* ---- RC4 ---- */
  function rc4(key, data){
    const S = new Uint8Array(256); for(let i=0;i<256;i++) S[i]=i;
    for(let i=0,j=0;i<256;i++){ j = (j + S[i] + key[i % key.length]) & 255; const t=S[i]; S[i]=S[j]; S[j]=t; }
    const out = new Uint8Array(data.length);
    for(let n=0,i=0,j=0;n<data.length;n++){ i=(i+1)&255; j=(j+S[i])&255; const t=S[i]; S[i]=S[j]; S[j]=t; out[n] = data[n] ^ S[(S[i]+S[j])&255]; }
    return out;
  }
  /* ---- AES-CBC decrypt ---- */
  async function aesDecrypt(key, iv, body, padded){
    const k = await subtle.importKey('raw', key, 'AES-CBC', false, ['decrypt','encrypt']);
    if(padded) return new Uint8Array(await subtle.decrypt({name:'AES-CBC', iv}, k, body));
    /* no padding (used for the AES-256 key blobs): append a block that decrypts to valid padding, then drop it */
    if(!body || body.length < 16) throw new Error('Invalid encrypted key block.');
    const last = body.slice(body.length-16);
    const fake = new Uint8Array(await subtle.encrypt({name:'AES-CBC', iv:last}, k, new Uint8Array(16).fill(16))).slice(0,16);
    return new Uint8Array(await subtle.decrypt({name:'AES-CBC', iv}, k, cat(body, fake)));
  }

  /* ---- read the /Encrypt dictionary ---- */
  function readInfo(PDFLib, context){
    const { PDFDict, PDFName, PDFNumber, PDFBool, PDFRef, PDFArray, PDFString, PDFHexString } = PDFLib;
    const tr = context.trailerInfo || {};
    if(!tr.Encrypt) return null;
    const encRef = (tr.Encrypt instanceof PDFRef) ? tr.Encrypt : null;
    const d = context.lookup(tr.Encrypt);
    if(!(d instanceof PDFDict)) return null;
    const N = n => PDFName.of(n);
    const num = (k, def) => { const v = d.lookup(N(k)); return (v instanceof PDFNumber) ? v.asNumber() : def; };
    const bytes = k => { const v = d.lookup(N(k)); return (v instanceof PDFString || v instanceof PDFHexString) ? v.asBytes() : null; };
    const nameOf = v => (v instanceof PDFName) ? v.decodeText() : null;
    const filter = nameOf(d.lookup(N('Filter')));
    const info = {
      encRef, filter, V: num('V',0), R: num('R',2), Length: num('Length',40), P: num('P',0)|0,
      O: bytes('O'), U: bytes('U'), OE: bytes('OE'), UE: bytes('UE'),
      encMeta: true, stmF: 'Identity', strF: 'Identity', cf: {}, id0: new Uint8Array(0)
    };
    const em = d.lookup(N('EncryptMetadata')); if(em instanceof PDFBool) info.encMeta = em.asBoolean();
    const ids = tr.ID ? context.lookup(tr.ID) : null;
    if(ids instanceof PDFArray && ids.size() > 0){ const f = ids.lookup(0); if(f instanceof PDFString || f instanceof PDFHexString) info.id0 = f.asBytes(); }
    if(info.V >= 4){
      info.stmF = nameOf(d.lookup(N('StmF'))) || 'Identity';
      info.strF = nameOf(d.lookup(N('StrF'))) || 'Identity';
      const cf = d.lookup(N('CF'));
      if(cf instanceof PDFDict){
        cf.keys().forEach(k => {
          const f = cf.lookup(k);
          if(f instanceof PDFDict) info.cf[k.decodeText()] = { cfm: nameOf(f.lookup(N('CFM'))) || 'None', len: (f.lookup(N('Length')) instanceof PDFNumber) ? f.lookup(N('Length')).asNumber() : null };
        });
      }
    } else { info.stmF = info.strF = '__RC4'; info.cf.__RC4 = { cfm:'V2' }; }
    return info;
  }
  const methodOf = (info, name) => name === 'Identity' || !info.cf[name] ? 'None' : info.cf[name].cfm;   /* V2 = RC4, AESV2, AESV3, None */

  /* ---- password -> file key ---- */
  function pwCandidates(pw){
    const s = String(pw || '');
    const list = [];
    if(/^[\u0000-\u00ff]*$/.test(s)) list.push(Uint8Array.from(Array.from(s, c => c.charCodeAt(0))));
    const u8 = te.encode(s);
    if(!list.length || !same(list[0], u8, Math.max(u8.length, list[0].length)) || u8.length !== list[0].length) list.push(u8);
    return list;
  }
  const padPw = b => cat(b.slice(0,32), PAD).slice(0,32);
  function keyLenBytes(info){ return info.V === 1 ? 5 : (info.V === 4 ? 16 : Math.max(5, Math.min(16, (info.Length || 40) >> 3))); }
  function fileKeyFromUser(info, userPadded){
    const n = keyLenBytes(info), pb = new Uint8Array(4); new DataView(pb.buffer).setInt32(0, info.P, true);
    let h = md5(cat(userPadded, info.O.slice(0,32), pb, info.id0, (info.R >= 4 && !info.encMeta) ? Uint8Array.from([255,255,255,255]) : new Uint8Array(0)));
    if(info.R >= 3) for(let i=0;i<50;i++) h = md5(h.slice(0,n));
    return h.slice(0, info.R === 2 ? 5 : n);
  }
  function checkUser(info, key){
    if(info.R === 2) return same(rc4(key, PAD), info.U, 32);
    let x = rc4(key, md5(cat(PAD, info.id0)));
    for(let i=1;i<=19;i++) x = rc4(key.map(b => b ^ i), x);
    return same(x, info.U, 16);
  }
  function userFromOwner(info, ownerPadded){
    const n = keyLenBytes(info);
    let h = md5(ownerPadded);
    if(info.R >= 3) for(let i=0;i<50;i++) h = md5(h);
    const ok = h.slice(0, info.R === 2 ? 5 : n);
    if(info.R === 2) return rc4(ok, info.O.slice(0,32));
    let x = info.O.slice(0,32);
    for(let i=19;i>=0;i--) x = rc4(ok.map(b => b ^ i), x);
    return x;
  }
  /* returns {key, who:'none'|'user'|'owner'} or null when the password is wrong */
  async function openWith(info, pw, PdfCrypt){
    if(info.R <= 4){
      if(!info.O || !info.U) return null;
      for(const cand of pwCandidates(pw)){
        let key = fileKeyFromUser(info, padPw(cand));
        if(checkUser(info, key)) return { key, who: pw ? 'user' : 'none' };
        key = fileKeyFromUser(info, userFromOwner(info, padPw(cand)));
        if(checkUser(info, key)) return { key, who: 'owner' };
      }
      return null;
    }
    /* AES-256: R5 (Adobe extension) and R6 (PDF 2.0) */
    if(!info.O || !info.U || !info.OE || !info.UE) return null;
    const pwb = PdfCrypt.prep(pw);
    const H = async (salt, udata) => info.R === 5
      ? new Uint8Array(await subtle.digest('SHA-256', cat(pwb, salt, udata)))
      : await PdfCrypt.hash2B(pwb, salt, udata);
    const U48 = info.U.slice(0,48), zero = new Uint8Array(0), iv0 = new Uint8Array(16);
    if(same(await H(info.U.slice(32,40), zero), info.U, 32)){
      return { key: await aesDecrypt(await H(info.U.slice(40,48), zero), iv0, info.UE.slice(0,32), false), who: pw ? 'user' : 'none' };
    }
    if(same(await H(info.O.slice(32,40), U48), info.O, 32)){
      return { key: await aesDecrypt(await H(info.O.slice(40,48), U48), iv0, info.OE.slice(0,32), false), who: 'owner' };
    }
    return null;
  }

  /* ---- per-object decryptor ---- */
  function makeDecryptor(info, fileKey){
    const stmM = methodOf(info, info.stmF), strM = methodOf(info, info.strF);
    async function run(method, num, gen, data){
      if(method === 'None') return data;
      let key = fileKey;
      if(method !== 'AESV3'){
        const ext = [num & 255, (num >> 8) & 255, (num >> 16) & 255, gen & 255, (gen >> 8) & 255];
        key = md5(cat(fileKey, Uint8Array.from(ext), method === 'AESV2' ? Uint8Array.from([0x73,0x41,0x6C,0x54]) : new Uint8Array(0))).slice(0, Math.min(fileKey.length + 5, 16));
      }
      if(method === 'V2') return rc4(key, data);
      if(data.length < 32) return new Uint8Array(0);               /* IV only (or empty): nothing inside */
      const body = data.slice(16, 16 + ((data.length - 16) >> 4 << 4));
      return await aesDecrypt(key, data.slice(0,16), body, true);
    }
    return { stream: (n,g,d) => run(stmM, n, g, d), string: (n,g,d) => run(strM, n, g, d), stmM, strM };
  }

  const toHex = u => { let s=''; for(let i=0;i<u.length;i++) s += (u[i] < 16 ? '0' : '') + u[i].toString(16); return s; };

  /* walk a PDF object, decrypting every string in it (dicts / arrays are changed in place) */
  async function decryptStrings(PDFLib, obj, num, gen, dec, skipContents){
    const { PDFDict, PDFArray, PDFString, PDFHexString, PDFRawStream, PDFHexString: HS } = PDFLib;
    const fix = async v => (v instanceof PDFString || v instanceof PDFHexString) ? HS.of(toHex(await dec.string(num, gen, v.asBytes()))) : null;
    if(obj instanceof PDFRawStream) obj = obj.dict;
    if(obj instanceof PDFDict){
      const skip = skipContents || obj.has(PDFLib.PDFName.of('ByteRange'));
      for(const [k, v] of obj.entries()){
        if(skip && k.decodeText() === 'Contents') continue;
        const r = await fix(v);
        if(r) obj.set(k, r); else if(v instanceof PDFDict || v instanceof PDFArray) await decryptStrings(PDFLib, v, num, gen, dec, false);
      }
    } else if(obj instanceof PDFArray){
      for(let i=0;i<obj.size();i++){
        const v = obj.get(i), r = await fix(v);
        if(r) obj.set(i, r); else if(v instanceof PDFDict || v instanceof PDFArray) await decryptStrings(PDFLib, v, num, gen, dec, false);
      }
    }
  }

  /* parser that can decrypt each object the moment it is read (needed so encrypted object streams can be opened) */
  function makeParserClass(PDFLib){
    const { PDFParser, PDFObjectStreamParser, PDFRawStream, PDFName, PDFDict, PDFArray } = PDFLib;
    const ENDOBJ = Array.from('endobj', c => c.charCodeAt(0));
    return class UnlockParser extends PDFParser {
      constructor(bytes, hook){ super(bytes, Infinity, false, false); this.hook = hook; this.failed = 0; }
      async parseIndirectObject(){
        const ref = this.parseIndirectObjectHeader();
        this.skipWhitespaceAndComments();
        const object = this.parseObject();
        this.skipWhitespaceAndComments();
        this.matchKeyword(ENDOBJ);
        const typeOf = o => { try{ const t = o.dict.lookup(PDFName.of('Type')); return t instanceof PDFName ? t.decodeText() : ''; }catch(e){ return ''; } };
        if(object instanceof PDFRawStream && typeOf(object) === 'XRef'){
          PDFLib.PDFXRefStreamParser ? PDFLib.PDFXRefStreamParser.forStream(object).parseIntoContext() : null;
          return ref;
        }
        const dec = this.hook && this.hook.decryptor;
        const isEncObj = this.hook && this.hook.encRef && this.hook.encRef.objectNumber === ref.objectNumber;
        if(dec && !isEncObj){
          try{
            if(object instanceof PDFRawStream){
              const t = typeOf(object);
              const filt = object.dict.lookup(PDFName.of('Filter'));
              const hasCrypt = (filt instanceof PDFName && filt.decodeText() === 'Crypt') || (filt instanceof PDFArray && filt.size() && filt.lookup(0) instanceof PDFName && filt.lookup(0).decodeText() === 'Crypt');
              const plainMeta = t === 'Metadata' && !this.hook.encMeta;
              if(!hasCrypt && !plainMeta){
                object.contents = await dec.stream(ref.objectNumber, ref.generationNumber, object.contents);
              }
            }
            await decryptStrings(PDFLib, object, ref.objectNumber, ref.generationNumber, dec, false);
          }catch(e){ this.failed++; }
        }
        if(object instanceof PDFRawStream && typeOf(object) === 'ObjStm'){
          if(dec) await PDFObjectStreamParser.forStream(object, this.shouldWaitForTick).parseIntoContext();
          else { try{ await PDFObjectStreamParser.forStream(object, this.shouldWaitForTick).parseIntoContext(); }catch(e){} }
        } else this.context.assign(ref, object);
        return ref;
      }
    };
  }

  /* Step A: look at a file. Tells whether it is encrypted and whether it opens without a password. */
  async function inspect(PDFLib, PdfCrypt, bytes){
    const Parser = makeParserClass(PDFLib);
    const p = new Parser(bytes, { decryptor: null, encRef: null, encMeta: true });
    const context = await p.parseDocument();
    const info = readInfo(PDFLib, context);
    if(!info) return { encrypted:false };
    if(info.filter && info.filter !== 'Standard') return { encrypted:true, unsupported:'This PDF uses a custom security system (' + info.filter + '), which can’t be removed here.' };
    if(info.V > 5 || info.R > 6 || info.R < 2) return { encrypted:true, unsupported:'This PDF uses a newer type of protection that this tool does not know yet.' };
    const m = (info.V >= 4) ? [methodOf(info, info.stmF), methodOf(info, info.strF)] : ['V2','V2'];
    if(m.some(x => x !== 'None' && x !== 'V2' && x !== 'AESV2' && x !== 'AESV3')) return { encrypted:true, unsupported:'This PDF uses an unknown encryption method.' };
    const empty = await openWith(info, '', PdfCrypt);
    return { encrypted:true, info, needsPassword: !empty, pages: null };
  }

  /* Step B: unlock. Returns {bytes, who, failed} — throws {name:'WrongPassword'} when the password does not fit. */
  async function unlock(PDFLib, PdfCrypt, bytes, pw){
    if(!subtle) throw new Error('This browser blocks the built-in decryption (it needs a secure page). Open the toolkit over https or from a local file in a current Chrome, Edge, Firefox or Safari.');
    const first = await inspect(PDFLib, PdfCrypt, bytes);
    if(!first.encrypted) return { bytes: null, notEncrypted: true };
    if(first.unsupported) throw new Error(first.unsupported);
    const opened = await openWith(first.info, pw || '', PdfCrypt);
    if(!opened){ const e = new Error(pw ? 'That password is not correct.' : 'This PDF needs a password to open.'); e.name = 'WrongPassword'; throw e; }
    const info = first.info, dec = makeDecryptor(info, opened.key);
    const Parser = makeParserClass(PDFLib);
    const p = new Parser(bytes, { decryptor: dec, encRef: info.encRef, encMeta: info.encMeta });
    const context = await p.parseDocument();
    if(p.failed) throw new Error('Part of this PDF could not be decrypted (' + p.failed + ' object(s)). It may be damaged, so no file was saved.');
    if(info.encRef) context.delete(info.encRef);
    delete context.trailerInfo.Encrypt;
    const doc = new PDFLib.PDFDocument(context, true, false);
    const out = await doc.save({ useObjectStreams:false, addDefaultPage:false });
    return { bytes: out, who: opened.who, pages: doc.getPageCount(), failed: 0 };
  }
  return { inspect, unlock, md5, rc4 };
})();
window.PdfUnlock = PdfUnlock;
