/* Tool: Compress PDF */
(function(){
if(window.__pdfcMissing) return;
// =============================================================================
// 6. COMPRESS
// Steps 47-56 improved this tool without adding features:
//  47 shared fonts/images copied once (files no longer balloon)   48 file read/parsed once, memory released
//  49 fair per-page cost, no slow per-page test saves              50 faster, more truthful size estimate
//  51 title/author/language kept                                   52 Cancel works in every phase + live status
//  53 re-draw pages only when it saves 5%+ more; result is cached  54 one bad page no longer fails the job
//  55 clearer wording, mobile layout, accessibility                 56 final regression check
// =============================================================================
/* Step 48: the file is read ONCE and parsed once by pdf-lib (it used to be read and parsed 3 times, which is slow and
   memory-hungry on big files), and the pdf.js document is always released when the job ends, even after Cancel or an error. */
/* Step 52: Cancel now works during every phase (reading, analysing, page by page, saving), not only between pages,
   and the status line says what is happening instead of a plain "Compressing…".
   (checkCompressCancel is provided by js/core/pdf-structure.js) */
/* Step 22: compression — shrink the pictures inside the PDF and leave text, links and bookmarks alone.
   Only plain JPEG (DCTDecode) RGB/grey pictures are touched. Each one is drawn smaller and saved again at the level's quality;
   it is replaced only when the new version is clearly smaller. Everything else is left exactly as it was. */
/* Step 58: how big is each picture really shown on its page? A 2400 px photo placed 2 inches wide only needs about 240 px at 120 dpi,
   but the old cap was set from the whole page size, so big photos stayed far sharper than needed and the file stayed big.
   This reads each page's drawing instructions (q, Q, cm, Do) and remembers the largest size every picture is shown at, in points.
   Pictures that are drawn inside other objects are not tracked; they keep the old whole-page cap. */
function scanPlacedImageSizes(srcDoc, budgetMs){
  const { PDFName, PDFArray, PDFRef, PDFStream, decodePDFRawStream } = PDFLib;
  const sizes = new Map(), t0 = Date.now();
  const latin = bytes => { let o = '', i = 0; for(; i<bytes.length; i += 8192) o += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); return o; };
  let pages = [];
  try{ pages = srcDoc.getPages(); }catch(e){ return sizes; }
  for(const page of pages){
    if(Date.now() - t0 > budgetMs) break;
    try{
      const res = page.node.Resources();
      const xo = res && res.lookup(PDFName.of('XObject'));
      const names = new Map();
      if(xo && xo.entries) for(const [k, v] of xo.entries()) if(v instanceof PDFRef) names.set(k.decodeText(), v.tag);
      if(!names.size) continue;
      const c = page.node.Contents();
      const parts = [];
      if(c instanceof PDFStream) parts.push(c);
      else if(c instanceof PDFArray) for(let i=0;i<c.size();i++){ const st = c.lookup(i); if(st instanceof PDFStream) parts.push(st); }
      let txt = '';
      for(const st of parts){ txt += latin(decodePDFRawStream(st).decode()) + '\n'; if(txt.length > 6e6) break; }
      const re = /\(|%[^\n\r]*|\/[^\s\/\[\]()<>%{}]*|<<|>>|<[0-9A-Fa-f\s]*>|[-+]?(?:\d+\.?\d*|\.\d+)|[A-Za-z'"*]+|[\[\]]/g;
      let m, nums = [], name = '', M = [1,0,0,1,0,0];
      const stack = [];
      while((m = re.exec(txt))){
        const t = m[0], ch = t[0];
        if(ch === '('){            /* skip a text string */
          let depth = 1, i = re.lastIndex;
          while(i < txt.length && depth){ const x = txt[i++]; if(x === '\\') i++; else if(x === '(') depth++; else if(x === ')') depth--; }
          re.lastIndex = i; nums = []; continue;
        }
        if(ch === '%' || ch === '<' || ch === '>' || ch === '[' || ch === ']') continue;
        if(ch === '/'){ name = t.slice(1); continue; }
        if((ch >= '0' && ch <= '9') || ch === '-' || ch === '+' || ch === '.'){ nums.push(parseFloat(t)); if(nums.length > 6) nums.shift(); continue; }
        if(t === 'q') stack.push(M);
        else if(t === 'Q'){ if(stack.length) M = stack.pop(); }
        else if(t === 'cm' && nums.length === 6){
          const n = nums;   /* new CTM = n x current */
          M = [ n[0]*M[0] + n[1]*M[2], n[0]*M[1] + n[1]*M[3], n[2]*M[0] + n[3]*M[2], n[2]*M[1] + n[3]*M[3], n[4]*M[0] + n[5]*M[2] + M[4], n[4]*M[1] + n[5]*M[3] + M[5] ];
        }
        else if(t === 'Do'){
          const tag = names.get(name);
          if(tag){
            const w = Math.hypot(M[0], M[1]), h = Math.hypot(M[2], M[3]), old = sizes.get(tag);
            sizes.set(tag, old ? { w: Math.max(old.w, w), h: Math.max(old.h, h) } : { w, h });
          }
        }
        else if(t === 'BI'){ const e = txt.indexOf('\nEI', re.lastIndex), e2 = txt.indexOf(' EI', re.lastIndex); const end = Math.min(e < 0 ? 1e12 : e, e2 < 0 ? 1e12 : e2); if(end < 1e12) re.lastIndex = end + 3; }
        nums = []; name = '';
      }
    }catch(e){}
  }
  return sizes;
}
async function recompressEmbeddedImages(srcDoc, settings, onPhase, originals){
  /* Step 58: also shrinks Flate (PNG-style) pictures and pictures with an ICC colour profile (what Word, PowerPoint, Acrobat and
     phones usually write), keeps flat graphics/screenshots sharp, never rotates a picture because of its EXIF tag, and shows
     "n of total" while it works. When a Map is passed as `originals`, every picture is always re-made from its untouched
     original, so the same document can be tried at several strengths (used by the custom target size search). */
  const { PDFName, PDFRawStream, PDFArray, PDFNumber, decodePDFRawStream } = PDFLib;
  const ctx = srcDoc.context;
  const maxDim = Math.round(settings.dpi * 11.7);   /* longest side in pixels for a full page at this detail level */
  const N = n => PDFName.of(n);
  let scanned = 0, changed = 0, savedBytes = 0;
  const entries = Array.from(ctx.enumerateIndirectObjects());
  const numOf = v => { try{ return v ? v.asNumber() : NaN; }catch(e){ return NaN; } };
  /* what kind of picture is this? returns null for anything we leave alone */
  const classify = (obj)=>{
    const d = obj.dict;
    if(d.get(N('Subtype')) !== N('Image')) return null;
    const f = d.get(N('Filter'));
    const one = f instanceof PDFArray ? (f.size() === 1 ? f.get(0) : null) : f;
    const kind = one === N('DCTDecode') ? 'dct' : (one === N('FlateDecode') ? 'flate' : null);
    if(!kind) return null;
    if(d.get(N('ImageMask')) || d.get(N('Decode')) || d.get(N('Mask'))) return null;
    let comps = 0;
    const cs = d.lookup(N('ColorSpace'));
    if(cs === N('DeviceRGB')) comps = 3;
    else if(cs === N('DeviceGray')) comps = 1;
    else if(cs instanceof PDFArray && cs.size() === 2 && cs.lookup(0) === N('ICCBased')){
      try{ const prof = cs.lookup(1); comps = numOf(prof.dict.get(N('N'))); }catch(e){ comps = 0; }
    }
    if(comps !== 1 && comps !== 3) return null;
    if(kind === 'flate' && numOf(d.get(N('BitsPerComponent'))) !== 8) return null;
    /* a picture whose see-through layer is "premultiplied" (Matte) must not be touched */
    try{ const sm = d.lookup(N('SMask')); if(sm && sm.dict && sm.dict.get(N('Matte'))) return null; }catch(e){}
    const w = numOf(d.lookup(N('Width'))), h = numOf(d.lookup(N('Height')));
    if(!(w > 0 && h > 0)) return null;
    if(kind === 'flate' && w * h > 36e6) return null;
    return { kind, comps, w, h };
  };
  if(!srcDoc.__placedSizes) srcDoc.__placedSizes = scanPlacedImageSizes(srcDoc, 3000);
  const placed = srcDoc.__placedSizes;
  const cands = [];
  for(let k=0;k<entries.length;k++){
    const ref = entries[k][0];
    let obj = entries[k][1];
    if(originals && originals.has(ref.tag)){ obj = originals.get(ref.tag); ctx.assign(ref, obj); }   /* start again from the untouched picture */
    if(!(obj instanceof PDFRawStream)) continue;
    const orig = obj.contents;
    if(!orig || orig.length < 20*1024) continue;
    const info = classify(obj);
    if(!info) continue;
    if(info.kind === 'flate' && orig.length < 30*1024) continue;
    cands.push({ ref, obj, info, orig });
  }
  for(let c=0;c<cands.length;c++){
    checkCompressCancel();
    const { ref, obj, info, orig } = cands[c];
    const d = obj.dict;
    scanned++;
    if(onPhase) onPhase('Shrinking pictures… (' + scanned + ' of ' + cands.length + ')');
    let scale = Math.min(1, maxDim / Math.max(info.w, info.h));
    const shown = placed.get(ref.tag);
    if(shown && shown.w > 0 && shown.h > 0){   /* never keep more detail than the page can show at this level */
      const need = Math.max(shown.w / 72 * settings.dpi / info.w, shown.h / 72 * settings.dpi / info.h);
      scale = Math.min(scale, Math.max(need, 0.04));
    }
    const nw = Math.max(1, Math.round(info.w * scale)), nh = Math.max(1, Math.round(info.h * scale));
    let bmp = null, blob = null, cv = null, flat = false;
    try{
      cv = document.createElement('canvas'); cv.width = nw; cv.height = nh;
      const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, nw, nh);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      if(info.kind === 'dct'){
        const jb = new Blob([orig], {type:'image/jpeg'});
        try{ bmp = await createImageBitmap(jb, { imageOrientation:'none' }); }catch(e){ bmp = await createImageBitmap(jb); }
        g.drawImage(bmp, 0, 0, nw, nh);
      } else {
        const raw = decodePDFRawStream(obj).decode();
        if(!raw || raw.length < info.w * info.h * info.comps) throw new Error('short');
        const px = new Uint8ClampedArray(info.w * info.h * 4);
        const seen = new Set(), step = Math.max(1, Math.floor(info.w * info.h / 6000));
        for(let i=0, p=0, q=0; i<info.w*info.h; i++, p+=info.comps, q+=4){
          const r = raw[p], gg = info.comps === 3 ? raw[p+1] : r, bb = info.comps === 3 ? raw[p+2] : r;
          px[q] = r; px[q+1] = gg; px[q+2] = bb; px[q+3] = 255;
          if(i % step === 0) seen.add(((r>>3)<<10) | ((gg>>3)<<5) | (bb>>3));
        }
        flat = seen.size < 48;   /* few colours = logo, chart or screenshot: JPEG would blur its edges */
        if(!flat || settings.force){
          const src = document.createElement('canvas'); src.width = info.w; src.height = info.h;
          src.getContext('2d').putImageData(new ImageData(px, info.w, info.h), 0, 0);
          g.drawImage(src, 0, 0, nw, nh);
          src.width = src.height = 0;
        } else { cv.width = cv.height = 0; cv = null; }
      }
      if(cv) blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', settings.quality));
    }catch(e){ if(e && e.name === 'CancelError') throw e; blob = null; }
    try{ if(bmp && bmp.close) bmp.close(); }catch(e){}
    if(cv){ try{ cv.width = cv.height = 0; }catch(e){} }
    if(!blob) continue;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if(bytes.length > orig.length * (info.kind === 'flate' ? 0.6 : 0.85)) continue;   /* not clearly smaller: keep the original picture */
    const dict = ctx.obj({ Type:'XObject', Subtype:'Image', Width:nw, Height:nh, ColorSpace:'DeviceRGB', BitsPerComponent:8, Filter:'DCTDecode', Length:bytes.length });
    const sm = d.get(N('SMask')); if(sm) dict.set(N('SMask'), sm);
    if(originals && !originals.has(ref.tag)) originals.set(ref.tag, obj);
    ctx.assign(ref, PDFRawStream.of(dict, bytes));
    changed++; savedBytes += orig.length - bytes.length;
    if(c % 4 === 3) await new Promise(r=>setTimeout(r, 0));
  }
  if(!changed) return { bytes:null, scanned, changed:0, savedBytes:0 };
  if(onPhase) onPhase('Saving the compressed file…');
  const bytes = await srcDoc.save({ useObjectStreams:true, updateFieldAppearances:false });
  return { bytes, scanned, changed, savedBytes };
}
async function adaptiveCompressPdf(file, settings, onProgress, onPhase){
  if(onPhase) onPhase('Reading the file…');
  const rawBuf = await file.arrayBuffer();
  checkCompressCancel();
  let srcDoc = null, losslessBytes = null;
  try{
    const d = await PDFDocument.load(new Uint8Array(rawBuf), {ignoreEncryption:true, updateMetadata:false, throwOnInvalidObject:false});
    /* Step 28: a protected file's streams are still encrypted, so the lossless copy and page copies would be garbled */
    if(!d.isEncrypted) srcDoc = d;
  }catch(e){}
  if(srcDoc){
    /* updateFieldAppearances:false so a size tool never rewrites form field looks */
    try{ losslessBytes = await srcDoc.save({ useObjectStreams:true, updateFieldAppearances:false }); }catch(e){}
  }
  checkCompressCancel();
  /* Step 22: first shrink the embedded pictures (text, links and bookmarks stay untouched). The result becomes the no-quality-loss baseline. */
  let imgRes = null;
  if(srcDoc){
    try{ imgRes = await recompressEmbeddedImages(srcDoc, settings, onPhase); }catch(e){ if(e && e.name === 'CancelError') throw e; imgRes = null; }
    if(imgRes && imgRes.bytes && (!losslessBytes || imgRes.bytes.length < losslessBytes.length)) losslessBytes = imgRes.bytes; else imgRes = null;
  }
  checkCompressCancel();
  /* pdf.js takes over the buffer it is given, so it gets its own copy */
  const pdfjsDoc = await pdfjsLib.getDocument({data: new Uint8Array(rawBuf.slice(0))}).promise;
  try{
    const res = await adaptiveCompressCore(file.size, settings, onProgress, pdfjsDoc, srcDoc, losslessBytes, onPhase);
    if(imgRes && res.best.label === 'lossless') res.best.imagesRecompressed = imgRes.changed;
    if(!res.best.bytes) res.best.bytes = new Uint8Array(rawBuf);   /* nothing beat the original: hand the original back */
    return res;
  } finally {
    try{ await pdfjsDoc.destroy(); }catch(e){}
  }
}
/* Step 49: fair "keep as is" cost per page. It used to save every page as its own tiny PDF to measure it, which (a) was slow on
   big files and (b) charged each page the FULL cost of fonts/images shared with other pages, so image pages often won unfairly
   and text got flattened. Now every stored object (image, font file, page content) is counted once and split between the pages
   that use it. Returns null when the file is too complex to walk quickly; the caller then uses the average page size. */
/* Step 51: a rebuilt (compressed) file used to come out with no title, no author and "pdf-lib" as its creator, so it showed
   up as "untitled" in tabs, search and file managers. The document details of the original are carried over. */
async function copyDocInfo(pdfjsDoc, srcDoc, outDoc){
  let info = {};
  try{ info = (await pdfjsDoc.getMetadata()).info || {}; }catch(e){}
  const str = v => (v === undefined || v === null) ? '' : String(v).trim();
  try{
    if(str(info.Title)) outDoc.setTitle(str(info.Title));
    if(str(info.Author)) outDoc.setAuthor(str(info.Author));
    if(str(info.Subject)) outDoc.setSubject(str(info.Subject));
    if(str(info.Keywords)) outDoc.setKeywords(str(info.Keywords).split(/\s*[;,]\s*/).filter(Boolean));
    outDoc.setCreator(str(info.Creator) || 'PDF Controller');
    outDoc.setProducer('PDF Controller');
    if(srcDoc){ try{ const cd = srcDoc.getCreationDate(); if(cd) outDoc.setCreationDate(cd); }catch(e){} }
    outDoc.setModificationDate(new Date());
  }catch(e){}
  /* the document language (helps screen readers) */
  try{
    if(srcDoc){
      const { PDFName, PDFString, PDFHexString } = PDFLib;
      const lang = srcDoc.catalog.get(PDFName.of('Lang'));
      if(lang instanceof PDFString || lang instanceof PDFHexString) outDoc.catalog.set(PDFName.of('Lang'), lang);
    }
  }catch(e){}
}
/* Step 54: draws one page to a JPEG (used by the compressor) */
async function renderPageJpeg(page, pageBox, scale, quality){
  const sc = Math.max(0.3, Math.min(scale, 8192/Math.max(pageBox.width, pageBox.height), Math.sqrt(16e6/(pageBox.width*pageBox.height))));
  const viewport = page.getViewport({scale: sc});
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
  try{
    const ctx = canvas.getContext('2d');
    if(!ctx) throw new Error('canvas unavailable');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({canvasContext: ctx, viewport}).promise;
    const blob = await new Promise(res=>canvas.toBlob(res, 'image/jpeg', quality));
    return new Uint8Array(blob ? await blob.arrayBuffer() : await (await fetch(canvas.toDataURL('image/jpeg', quality))).arrayBuffer());
  } finally {
    canvas.width = canvas.height = 0;
  }
}
/* Step 57: "Custom target size". The user types a size (e.g. 50 KB) and the result lands between 90% and 100% of it (45–50 KB).
   One "strength" number (0 = smallest, 1 = best quality) sets the redraw detail and JPEG quality; the size grows with it, so a
   short bisection finds the strongest setting that still fits. If even the smallest normal setting is too big, text pages are
   redrawn as images too. If the file simply cannot get that small, the smallest possible result is returned and said so. */
async function adaptiveCompressToTarget(file, targetBytes, onProgress, onPhase){
  onPhase('Reading the file…');
  const rawBuf = await file.arrayBuffer();
  checkCompressCancel();
  let srcDoc = null, losslessBytes = null;
  try{
    const d = await PDFDocument.load(new Uint8Array(rawBuf), {ignoreEncryption:true, updateMetadata:false, throwOnInvalidObject:false});
    if(!d.isEncrypted) srcDoc = d;
  }catch(e){}
  if(srcDoc){ try{ losslessBytes = await srcDoc.save({ useObjectStreams:true, updateFieldAppearances:false }); }catch(e){} }
  checkCompressCancel();
  const originalSize = file.size;
  const pdfjsDoc = await pdfjsLib.getDocument({data: new Uint8Array(rawBuf.slice(0))}).promise;
  try{
    const numPages = pdfjsDoc.numPages;
    /* already small enough without touching any page */
    if(losslessBytes && losslessBytes.length <= targetBytes){
      return { best:{ bytes: losslessBytes, label:'lossless' }, originalSize, totalPages: numPages, target:{ bytes: targetBytes, already:true } };
    }
    const lowEdge = targetBytes * 0.9;
    /* Step 58: try the gentle way first. Shrinking only the pictures keeps every word selectable and every link and bookmark
       working, so it is used whenever it can reach the target. Pages are redrawn as images only when it cannot. */
    if(srcDoc){
      const originals = new Map(), origRefs = new Map();
      let pt = 0;
      const imgSet = s => ({ dpi: Math.round(40 + s * 140), quality: 0.2 + s * 0.65, force: s < 0.34 });
      const tryImg = async s=>{
        pt++;
        const r = await recompressEmbeddedImages(srcDoc, imgSet(s), m => onPhase('Fitting to your target (pictures only) — try ' + pt + ': ' + m), originals);
        return { bytes: r.bytes || losslessBytes, changed: r.changed };
      };
      const first = await tryImg(0);
      if(first.changed && first.bytes && first.bytes.length <= targetBytes){
        let pick = first;
        if(first.bytes.length < lowEdge){
          const top = await tryImg(1);
          if(top.changed && top.bytes && top.bytes.length <= targetBytes) pick = top;
          else {
            let loS = 0, hiS = 1;
            while(pt < 9 && hiS - loS > 0.03){
              const s = (loS + hiS) / 2, x = await tryImg(s);
              if(x.changed && x.bytes && x.bytes.length <= targetBytes){ if(x.bytes.length > pick.bytes.length) pick = x; loS = s; if(x.bytes.length >= lowEdge) break; }
              else hiS = s;
            }
          }
        }
        return { best:{ bytes: pick.bytes, label:'images', imagesRecompressed: pick.changed }, originalSize, totalPages: numPages, target:{ bytes: targetBytes, tries: pt } };
      }
      /* pictures alone are not enough: keep them only if they actually beat the baseline, otherwise restore originals */
      if(first.changed && first.bytes && (!losslessBytes || first.bytes.length < losslessBytes.length)){
        losslessBytes = first.bytes;
      } else if(originals.size){
        for(const [ref] of srcDoc.context.enumerateIndirectObjects()){
          if(originals.has(ref.tag)) srcDoc.context.assign(ref, originals.get(ref.tag));
        }
      }
    }
    onPhase('Checking how the pages are built…');
    const vectorCosts = srcDoc ? await estimateVectorCosts(srcDoc, numPages, 4000) : null;
    const MAXTRIES = 11;
    let tries = 0, rasterAll = false, smallest = null, best = null;
    const attempt = async s=>{
      tries++;
      const tag = 'Fitting to your target — try ' + tries + ': ';
      const res = await adaptiveCompressCore(originalSize, { dpi: Math.round(30 + s * 170), quality: 0.15 + s * 0.7 },
        (d, t)=>{ onProgress(d, t); if(d < t) onPhase(tag + 'page ' + (d + 1) + ' of ' + t); },
        pdfjsDoc, srcDoc, losslessBytes, m => onPhase(tag + m), { vectorCosts, rasterAll, forceAdaptive:true });
      const b = res.best;
      if(!smallest || b.bytes.length < smallest.bytes.length) smallest = b;
      return b;
    };
    let r = await attempt(0);
    if(r.bytes.length > targetBytes && srcDoc){ rasterAll = true; r = await attempt(0); }   /* text pages become images too */
    if(r.bytes.length <= targetBytes){
      best = r;
      if(r.bytes.length < lowEdge){
        let loS = 0, hiS = 1;
        const top = await attempt(1);                       /* is the best quality still under the target? */
        if(top.bytes.length <= targetBytes){ best = top; }
        else {
          while(tries < MAXTRIES && hiS - loS > 0.02){
            const s = (loS + hiS) / 2, x = await attempt(s);
            if(x.bytes.length <= targetBytes){ if(x.bytes.length > best.bytes.length) best = x; loS = s; if(x.bytes.length >= lowEdge) break; }
            else hiS = s;
          }
        }
      }
    }
    if(!best && losslessBytes && (!smallest || losslessBytes.length < smallest.bytes.length)){
      smallest = { bytes: losslessBytes, label:'lossless' };
    }
    const final = best || smallest;
    return { best: final, originalSize, totalPages: numPages, target:{ bytes: targetBytes, tries } };
  } finally {
    try{ await pdfjsDoc.destroy(); }catch(e){}
  }
}
async function adaptiveCompressCore(originalSize, settings, onProgress, pdfjsDoc, srcDoc, losslessBytes, onPhase, opts){
  opts = opts || {};   /* Step 57: {vectorCosts, rasterAll, forceAdaptive} are used by the target-size search */
  const numPages = pdfjsDoc.numPages;
  checkCompressCancel();
  if(onPhase) onPhase('Checking how the pages are built…');
  const vectorCosts = opts.vectorCosts !== undefined ? opts.vectorCosts : (srcDoc ? await estimateVectorCosts(srcDoc, numPages, 4000) : null);
  checkCompressCancel();
  const avgPage = losslessBytes ? losslessBytes.length / numPages : 50*1024;
  const outDoc = await PDFDocument.create();
  await copyDocInfo(pdfjsDoc, srcDoc, outDoc);
  const scale = settings.dpi / 72;
  let rasterizedPages = 0, textKept = 0, interactiveKept = 0, linkPagesFlattened = 0, failedPages = 0;
  const vectorIdx = [];   /* Step 47: pages that keep their original content are copied together at the end */

  for(let i=0;i<numPages;i++){
    checkCompressCancel();
    const vectorSize = srcDoc ? (vectorCosts ? vectorCosts[i] : avgPage) : Infinity;

    const page = await pdfjsDoc.getPage(i+1);
    const pageBox = page.getViewport({scale:1});   // the page's real size in points
    // Step 16: pages with a real text layer keep their selectable text unless the image is much smaller
    let hasText = false;
    try{
      const tc = await page.getTextContent();
      hasText = tc.items.reduce((n, it)=> n + ((it.str || '').trim().length), 0) >= 25;
    }catch(e){}
    /* Step 28: form fields and comments would be destroyed by re-rendering, so those pages stay as they are */
    let hasInteractive = false, hasLinks = false;
    try{
      const an = await page.getAnnotations();
      hasInteractive = an.some(x=>x.subtype && x.subtype !== 'Link' && x.subtype !== 'Popup');
      hasLinks = an.some(x=>x.subtype === 'Link');
    }catch(e){}
    let keepVector = false;
    if(srcDoc){
      if(hasInteractive){ keepVector = true; interactiveKept++; }
      /* a small text page can never beat its own vector size, so skip the (slow) trial render */
      else if(!opts.rasterAll && hasText && vectorSize < 20*1024){ keepVector = true; }
    }
    let jpegBytes = null;
    if(!keepVector){
      /* Step 54: one bad page no longer ruins the whole job. If a page will not draw (damaged content, not enough memory) it is
         retried once at half the detail; if that also fails, the page is kept exactly as it was and counted in the summary. */
      try{ jpegBytes = await renderPageJpeg(page, pageBox, scale, settings.quality); }
      catch(e){
        if(e && e.name === 'CancelError') throw e;
        try{ jpegBytes = await renderPageJpeg(page, pageBox, scale * 0.5, settings.quality); }catch(e2){ jpegBytes = null; }
      }
      if(!jpegBytes){
        if(!srcDoc) throw new Error('Page ' + (i + 1) + ' could not be read, so this file cannot be compressed here.');
        keepVector = true; failedPages++;
      }
    }

    const rasterWins = !keepVector && (opts.rasterAll || (hasText ? (jpegBytes.length < vectorSize * 0.5) : (jpegBytes.length < vectorSize)));
    if(srcDoc && !rasterWins){
      vectorIdx.push(i);
      if(hasText) textKept++;
    } else {
      let img = null;
      try{ img = await outDoc.embedJpg(jpegBytes); }catch(e){ img = null; }
      if(!img && srcDoc){
        vectorIdx.push(i); failedPages++;   /* the picture could not be stored: keep the original page */
      } else {
        if(!img) throw new Error('Page ' + (i + 1) + ' could not be processed.');
        // Step 16: keep the ORIGINAL page size (it used to grow to the render size, e.g. A4 at 120 dpi became ~1.7x bigger)
        const pageOut = outDoc.addPage([pageBox.width, pageBox.height]);
        pageOut.drawImage(img, {x:0, y:0, width:pageBox.width, height:pageBox.height});
        rasterizedPages++;
        if(hasLinks) linkPagesFlattened++;
      }
    }
    try{ page.cleanup(); }catch(e){}   /* Step 48: free this page's memory before the next one */
    if(onProgress) onProgress(i+1, numPages);
  }
  /* Step 47: copying pages ONE AT A TIME duplicated every shared font/image for each page (a 20-page file grew ~20x).
     Copying them in a single call keeps shared resources once; each page is then put back at its own position. */
  checkCompressCancel();
  if(onPhase) onPhase('Putting the pages back together…');
  if(vectorIdx.length){
    const copiedPages = await outDoc.copyPages(srcDoc, vectorIdx);
    copiedPages.forEach((p, k)=> outDoc.insertPage(vectorIdx[k], p));
    try{ carryOverForms(outDoc, 0, new Set(), []); }catch(e){}
  }
  if(srcDoc) keepOutline(srcDoc, outDoc, new Map(Array.from({length: numPages}, (_, i)=> [i, i])));
  if(onPhase) onPhase('Saving the compressed file…');
  const adaptiveBytes = await outDoc.save();

  /* Step 53: choose with quality in mind. Re-rendering pages costs something (links, selectable text on those pages),
     so it only wins when it saves at least 5% MORE than simply tidying the file without touching any page. If neither beats
     the original, the original is kept untouched. */
  const adaptive = { bytes: adaptiveBytes, label:'adaptive', rasterizedPages, textKept, interactiveKept, linkPagesFlattened, failedPages };
  const tidy = (losslessBytes && losslessBytes.length < originalSize) ? { bytes: losslessBytes, label:'lossless' } : null;
  const baseline = tidy ? tidy.bytes.length : originalSize;
  let best;
  if(opts.forceAdaptive || adaptiveBytes.length <= baseline * 0.95) best = adaptive;
  else if(tidy) best = tidy;
  else best = { bytes: null, label:'original', failedPages };
  return { best, originalSize, totalPages: numPages };
}

/* Step 16: sample-based size estimates for each level */
const COMPRESS_LEVELS = {
  high:   {dpi: 96,  quality:0.45, label:'Smallest file (lower quality)'},
  medium: {dpi: 120, quality:0.6,  label:'Balanced (recommended)'},
  low:    {dpi: 150, quality:0.75, label:'Best quality (larger file)'}
};
let compressEstimate = null, compressEstimateId = 0;
/* Step 50: a more truthful, 3x faster size estimate.
   - each sample page is drawn ONCE at the sharpest setting and shrunk for the other levels (it used to be drawn 3 times)
   - it uses each page's real "keep as is" cost (same fair-share numbers the compressor uses) instead of the file's average page,
     which made text pages look huge and the estimate far too high on mixed files
   - pages the compressor would leave alone (forms/comments, small text pages) are treated the same way here */
async function estimateCompressLevels(file, isStale){
  const buf = await file.arrayBuffer();
  let costs = null, avgShare = file.size;
  try{
    const d = await PDFDocument.load(new Uint8Array(buf), {ignoreEncryption:true, updateMetadata:false, throwOnInvalidObject:false});
    if(!d.isEncrypted && d.getPageCount() <= 2000) costs = await estimateVectorCosts(d, d.getPageCount(), 2500);
  }catch(e){}
  if(isStale()) return null;
  const pdf = await pdfjsLib.getDocument({data: new Uint8Array(buf.slice(0))}).promise;
  try{
    const n = pdf.numPages;
    if(costs && costs.length !== n) costs = null;
    avgShare = file.size / n;
    const k = Math.min(6, n);
    const picks = k === 1 ? [1] : Array.from({length:k}, (_, j)=> 1 + Math.round(j * (n - 1) / (k - 1)));
    const keys = Object.keys(COMPRESS_LEVELS);
    const top = keys.reduce((m, key)=> Math.max(m, COMPRESS_LEVELS[key].dpi), 0);
    const per = { high:[], medium:[], low:[] };
    for(const pn of picks){
      if(isStale()) return null;
      const page = await pdf.getPage(pn);
      const cost = costs ? costs[pn - 1] : avgShare;
      let hasText = false, hasInteractive = false;
      try{ hasText = (await page.getTextContent()).items.reduce((a, it)=> a + ((it.str || '').trim().length), 0) >= 25; }catch(e){}
      try{ hasInteractive = (await page.getAnnotations()).some(x=>x.subtype && x.subtype !== 'Link' && x.subtype !== 'Popup'); }catch(e){}
      if(hasInteractive || (hasText && costs && cost < 20*1024)){
        keys.forEach(key=> per[key].push(cost));      /* the compressor keeps these pages untouched */
        try{ page.cleanup(); }catch(e){}
        continue;
      }
      const b0 = page.getViewport({scale:1});
      const fit = dpi => Math.max(0.3, Math.min(dpi / 72, 8192/Math.max(b0.width, b0.height), Math.sqrt(16e6/(b0.width*b0.height))));
      const vp = page.getViewport({scale: fit(top)});
      const big = document.createElement('canvas');
      big.width = Math.ceil(vp.width); big.height = Math.ceil(vp.height);
      const bctx = big.getContext('2d');
      bctx.fillStyle = '#fff'; bctx.fillRect(0, 0, big.width, big.height);
      await page.render({canvasContext: bctx, viewport: vp}).promise;
      for(const key of keys){
        const L = COMPRESS_LEVELS[key];
        const ratio = fit(L.dpi) / fit(top);
        let c = big, own = false;
        if(ratio < 0.999){
          c = document.createElement('canvas'); own = true;
          c.width = Math.max(1, Math.round(big.width * ratio)); c.height = Math.max(1, Math.round(big.height * ratio));
          const cx = c.getContext('2d');
          cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
          cx.drawImage(big, 0, 0, c.width, c.height);
        }
        const blob = await new Promise(res=> c.toBlob(res, 'image/jpeg', L.quality));
        const jpeg = blob ? blob.size : cost;
        if(own) c.width = c.height = 0;
        const raster = hasText ? jpeg < cost * 0.5 : jpeg < cost;
        per[key].push(raster ? jpeg : cost);
      }
      big.width = big.height = 0;
      try{ page.cleanup(); }catch(e){}
    }
    const out = {};
    Object.keys(per).forEach(key=>{
      const arr = per[key];
      const mean = arr.reduce((a, b)=>a + b, 0) / arr.length;
      const sd = Math.sqrt(arr.reduce((a, b)=>a + (b - mean) * (b - mean), 0) / arr.length);
      const est = Math.min(file.size, mean * n);
      const rel = Math.max(0.08, Math.min(0.5, 1.28 * (mean ? sd / mean : 0) / Math.sqrt(arr.length)));
      out[key] = { bytes: est, lo: est * (1 - rel), hi: Math.min(file.size, est * (1 + rel)) };
    });
    return { levels: out, sampled: picks.length, pages: n };
  } finally { try{ await pdf.destroy(); }catch(e){} }
}
function getCompressTarget(){
  const v = parseFloat(document.getElementById('compress-target').value);
  const u = Number(document.getElementById('compress-target-unit').value) || 1024;
  return (isFinite(v) && v > 0) ? Math.round(v * u) : null;
}
function updateCompressHint(){
  const hint = document.getElementById('compress-hint');
  const level = document.getElementById('compress-level').value;
  document.getElementById('compress-target-row').hidden = level !== 'custom';
  if(level === 'custom'){
    hint.className = 'hint'; hint.setAttribute('aria-busy', 'false');
    const t = getCompressTarget();
    if(!t) hint.textContent = 'Type the size you want, for example 50 KB. The result will land between 90% and 100% of it (50 KB → 45–50 KB).';
    else if(compressFile && t >= compressFile.size) hint.textContent = 'Your file is already ' + formatBytes(compressFile.size) + ', which is not bigger than that target — pick a smaller size.';
    else hint.textContent = 'Aim: ' + formatBytes(Math.round(t * 0.9)) + ' – ' + formatBytes(t) + '. It takes a few tries; pages are redrawn as lighter images, and very small targets lower the quality a lot.';
    return;
  }
  const L = COMPRESS_LEVELS[level];
  const detail = 'Scans and photo pages are redrawn at ' + L.dpi + ' dpi (quality ' + Math.round(L.quality * 100) + '%); text stays selectable. Redrawn pages lose their links.';
  hint.className = 'hint';
  hint.setAttribute('aria-busy', compressEstimate === 'busy' ? 'true' : 'false');
  if(!compressFile){ hint.textContent = ''; return; }
  if(compressEstimate === 'busy'){ hint.textContent = 'Estimating sizes from a few sample pages…'; return; }
  if(!compressEstimate){ hint.textContent = detail; return; }
  const e = compressEstimate.levels[level];
  const saved = Math.round((1 - e.bytes / compressFile.size) * 100);
  if(saved < 3){ hint.textContent = 'Probably little to gain — this PDF looks already compact. ' + detail; return; }
  hint.textContent = 'Estimate: ≈ ' + formatBytes(e.bytes) + ' (' + formatBytes(e.lo) + '–' + formatBytes(e.hi) + ', about ' + saved + '% smaller), based on ' +
    compressEstimate.sampled + ' of ' + compressEstimate.pages + ' page' + (compressEstimate.pages > 1 ? 's' : '') + ' (a guide, not a promise). ' + detail;
}
function resetCompressOptions(){
  document.querySelectorAll('#compress-level option').forEach(o=>{ if(COMPRESS_LEVELS[o.value]) o.textContent = COMPRESS_LEVELS[o.value].label; });
}
async function runCompressEstimate(file){
  const id = ++compressEstimateId;
  compressEstimate = 'busy';
  resetCompressOptions();
  updateCompressHint();
  try{
    const res = await estimateCompressLevels(file, () => id !== compressEstimateId);
    if(id !== compressEstimateId) return;
    compressEstimate = res;
    if(res){
      document.querySelectorAll('#compress-level option').forEach(o=>{
        const e = res.levels[o.value];
        if(!e) return;   /* the custom-size option has no estimate */
        o.textContent = COMPRESS_LEVELS[o.value].label + ' — ≈ ' + formatBytes(e.bytes);
      });
    }
  }catch(err){
    if(id === compressEstimateId) compressEstimate = null;
  }
  if(id === compressEstimateId) updateCompressHint();
}
document.getElementById('compress-level').addEventListener('change', updateCompressHint);
['input','change'].forEach(ev=>{ document.getElementById('compress-target').addEventListener(ev, updateCompressHint); document.getElementById('compress-target-unit').addEventListener(ev, updateCompressHint); });
let compressFile = null, compressCache = null, compressBatch = [];
setupDrop('compress-drop','compress-input', files=>{
  if(!files.length) return;
  compressBatch = files.slice();
  compressFile = files[0];
  compressCache = null;
  const fn = document.getElementById('compress-filename');
  fn.textContent = files.length > 1
    ? files.length + ' files — ' + formatBytes(files.reduce((a,f)=>a+f.size,0)) + ' total (each is compressed separately and delivered in one zip)'
    : compressFile.name + ' — ' + formatBytes(compressFile.size);
  document.getElementById('compress-go').disabled = false;
  setStatus('compress-status','');
  if(files.length === 1) runCompressEstimate(compressFile);
  else { compressEstimateId++; compressEstimate = null; resetCompressOptions(); updateCompressHint(); }
}, true, isPdfFile, 'compress-status');

withBusy(document.getElementById('compress-go'), 'Compressing…', async ()=>{
  if(compressBatch.length > 1){
    const lv = document.getElementById('compress-level').value, st = COMPRESS_LEVELS[lv], cu = lv === 'custom';
    const tb = cu ? getCompressTarget() : null;
    if(cu && (!tb || tb < 2048)){ setStatus('compress-status','Type a target size of at least 2 KB (it applies to each file).', 'err'); return; }
    const ls = document.getElementById('compress-level'), ti = document.getElementById('compress-target'), tu = document.getElementById('compress-target-unit');
    ls.disabled = ti.disabled = tu.disabled = true;
    compressEstimateId++;
    const batch = compressBatch.slice();
    const pg = document.getElementById('compress-progress'); pg.style.display = 'block';
    try{
      const zip = new JSZip(), used = new Set(), notes = []; let before = 0, after = 0;
      for(let i=0;i<batch.length;i++){
        checkCompressCancel();
        const f = batch[i]; before += f.size;
        setStatus('compress-status','File ' + (i+1) + ' of ' + batch.length + ': ' + f.name + '…');
        pg.max = 1; pg.value = 0;
        let bytes, kept = false;
        try{
          let res = null;
          if(!(cu && f.size <= tb)){
            const cb = (d,t)=>{ pg.max = t; pg.value = d; };
            res = cu ? await adaptiveCompressToTarget(f, tb, cb, ()=>{}) : await adaptiveCompressPdf(f, st, cb, ()=>{});
          }
          if(res && res.best.bytes.length < f.size) bytes = res.best.bytes; else { bytes = new Uint8Array(await f.arrayBuffer()); kept = true; }
        }catch(e){
          if(e && e.name === 'CancelError') throw e;
          notes.push(f.name + ' (' + friendlyError(e) + ')'); bytes = new Uint8Array(await f.arrayBuffer()); kept = true;
        }
        after += bytes.length;
        let nm = f.name.replace(/\.pdf$/i,'') + (kept ? '' : '-compressed'), k = nm, c = 2;
        while(used.has(k.toLowerCase())) k = nm + '-' + (c++);
        used.add(k.toLowerCase()); zip.file(k + '.pdf', bytes);
      }
      checkCompressCancel();
      const blob = await zip.generateAsync({type:'blob', compression:'STORE'});
      const pct = before ? Math.max(0, Math.round(100 - after/before*100)) : 0;
      setStatus('compress-status','Done — ' + batch.length + ' files, ' + formatBytes(before) + ' → ' + formatBytes(after) + ' (' + pct + '% smaller). Files that could not get smaller were kept as they were' + (notes.length ? ' · problems: ' + notes.join(' · ') : '') + '.', notes.length ? '' : 'ok');
      download(blob, 'compressed-pdfs.zip', 'application/zip', 'compress-status');
    }catch(err){
      if(err && err.name === 'CancelError') throw err;
      setStatus('compress-status','Error: ' + friendlyError(err), 'err');
    } finally {
      pg.style.display = 'none'; ls.disabled = ti.disabled = tu.disabled = false;
    }
    return;
  }
  const level = document.getElementById('compress-level').value;
  const settings = COMPRESS_LEVELS[level];
  const custom = level === 'custom';
  const targetBytes = custom ? getCompressTarget() : null;
  if(custom){
    if(!targetBytes){ setStatus('compress-status', 'Type a target size first, for example 50 KB.', 'err'); return; }
    if(targetBytes < 2048){ setStatus('compress-status', 'That target is too small — even an empty PDF needs about 2 KB. Try 5 KB or more.', 'err'); return; }
    if(targetBytes >= compressFile.size){ setStatus('compress-status', 'Your file is already ' + formatBytes(compressFile.size) + ' — choose a target smaller than that.', 'err'); return; }
  }
  const levelSelect = document.getElementById('compress-level');
  const tIn = document.getElementById('compress-target'), tUn = document.getElementById('compress-target-unit');
  levelSelect.disabled = tIn.disabled = tUn.disabled = true;   /* Step 55: the level cannot change under a running job */
  /* Step 50: stop a still-running estimate so it does not compete with the real job (and never leave the hint stuck on "Estimating…") */
  compressEstimateId++;
  if(compressEstimate === 'busy'){ compressEstimate = null; updateCompressHint(); }
  const prog = document.getElementById('compress-progress');
  prog.style.display='block'; prog.max=1; prog.value=0;
  setStatus('compress-status','Compressing…');
  try{
    const base = compressFile.name.replace(/\.pdf$/i,'');
    /* Step 53: pressing the button again for the same file and level re-uses the finished result instead of redoing the work */
    const cacheKey = [compressFile.name, compressFile.size, compressFile.lastModified, level, targetBytes || ''].join('|');
    let result = (compressCache && compressCache.key === cacheKey) ? compressCache.res : null;
    if(!result){
      result = custom
        ? await adaptiveCompressToTarget(compressFile, targetBytes, (done,total)=>{ prog.max = total; prog.value = done; }, msg => setStatus('compress-status', msg))
        : await adaptiveCompressPdf(compressFile, settings, (done,total)=>{
            prog.max = total; prog.value = done;
            if(done < total) setStatus('compress-status', 'Compressing… page ' + (done + 1) + ' of ' + total);
          }, msg => setStatus('compress-status', msg));
      compressCache = { key: cacheKey, res: result };
    }
    const { best, originalSize, totalPages } = result;

    if(custom){
      const n = best.bytes.length, T = targetBytes;
      let msg;
      if(best.label === 'images') msg = 'Done — ' + formatBytes(originalSize) + ' → ' + formatBytes(n) + (n >= T * 0.9 ? ', right on your ' + formatBytes(T) + ' target (within 10%)' : ', under your ' + formatBytes(T) + ' target (picture quality is already at its best for this file)') + '. ' + best.imagesRecompressed + ' picture(s) shrunk — pages were not redrawn, so text, links and bookmarks are untouched.';
      else if(best.label === 'lossless') msg = 'Done — ' + formatBytes(originalSize) + ' → ' + formatBytes(n) + ', already under your ' + formatBytes(T) + ' target with no quality lost.';
      else if(n > T) msg = 'Could not reach ' + formatBytes(T) + ' — the smallest this file can get is ' + formatBytes(n) + '. Try a larger target. (Saved that smallest version.)' + (best.interactiveKept ? ' Pages with forms or comments are kept untouched, which limits how small it can get.' : '');
      else if(n >= T * 0.9) msg = 'Done — ' + formatBytes(originalSize) + ' → ' + formatBytes(n) + ', right on your ' + formatBytes(T) + ' target (within 10%).';
      else msg = 'Done — ' + formatBytes(originalSize) + ' → ' + formatBytes(n) + '. That is the closest we could get under ' + formatBytes(T) + ' (the quality setting is already at its best for this file).';
      if(best.rasterizedPages) msg += ' ' + best.rasterizedPages + ' of ' + totalPages + ' page(s) were redrawn as images' + (best.linkPagesFlattened ? ', so links on ' + best.linkPagesFlattened + ' page(s) no longer click' : '') + '.';
      setStatus('compress-status', msg, 'ok');
      download(best.bytes, base + '-compressed.pdf', 'application/pdf', 'compress-status');
    } else if(best.bytes.length >= originalSize){
      const freshBytes = await compressFile.arrayBuffer();
      setStatus('compress-status', best.failedPages
        ? best.failedPages + ' page(s) could not be re-rendered here, so there was nothing safe to shrink — your original was kept as is.'
        : 'This PDF is already about as small as it can get — compressing it further would only lower quality, so your original was kept as is.', 'ok');
      download(freshBytes, base + '.pdf', 'application/pdf', 'compress-status');
    } else {
      const pct = (100 - (best.bytes.length/originalSize*100)).toFixed(0);
      let note = '';
      if(best.label === 'lossless') note = best.imagesRecompressed ? ', ' + best.imagesRecompressed + ' picture(s) shrunk — pages were not re-rendered, text, links and bookmarks are untouched' : ', no quality lost — pages were not re-rendered, text, links and bookmarks are untouched';
      else if(best.rasterizedPages) note = ', ' + best.rasterizedPages + ' of ' + totalPages + ' page(s) re-rendered as images' + (best.textKept ? ', text kept on ' + best.textKept : '') +
        (best.interactiveKept ? ', ' + best.interactiveKept + ' page(s) with forms/comments left untouched' : '') +
        (best.linkPagesFlattened ? ', links on ' + best.linkPagesFlattened + ' page(s) are no longer clickable' : '') +
        (best.failedPages ? ', ' + best.failedPages + ' page(s) could not be re-rendered and were kept as they were' : '');
      setStatus('compress-status', 'Done — ' + formatBytes(originalSize) + ' → ' + formatBytes(best.bytes.length) + ' (' + pct + '% smaller' + note + ').', 'ok');
      download(best.bytes, base + '-compressed.pdf', 'application/pdf', 'compress-status');
    }
  }catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('compress-status','Error: ' + friendlyError(err), 'err');
  } finally {
    prog.style.display='none';
    levelSelect.disabled = tIn.disabled = tUn.disabled = false;
  }
});

})();
