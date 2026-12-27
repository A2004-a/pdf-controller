/* Shared PDF Structure Helpers: Bookmarks/Outlines, Annotation Flattening, Form Field Carry-over & Cancel Guard */
function checkCompressCancel(){
  if(window.__cancelActive && window.__cancelActive.cancelled) throw new CancelError();
}
function compressPages(idx){
  if(!idx || !idx.length) return '';
  const sorted = Array.from(new Set(idx)).sort((a,b)=>a-b);
  const out = []; let s = sorted[0], e = sorted[0];
  for(let i=1;i<sorted.length;i++){
    if(sorted[i] === e + 1) e = sorted[i];
    else { out.push(s === e ? String(s+1) : (s+1) + '-' + (e+1)); s = e = sorted[i]; }
  }
  out.push(s === e ? String(s+1) : (s+1) + '-' + (e+1));
  return out.join(', ');
}
function addOutline(doc, items){
  if(!items || !items.length) return;
  const L = PDFLib, ctx = doc.context, pages = doc.getPages(), N = n => L.PDFName.of(n);
  const nPages = pages.length;
  if(!nPages) return;
  /* returns {refs, visible}: top level files are open, everything below them is closed */
  const build = (list, parent, depth)=>{
    const refs = list.map(()=>ctx.nextRef());
    let visible = list.length;
    list.forEach((it, i)=>{
      const pg = pages[Math.min(Math.max(it.page | 0, 0), nPages - 1)];
      const d = ctx.obj({Title: L.PDFHexString.fromText(String(it.title || '').slice(0, 500)), Parent: parent, Dest: [pg.ref, N('Fit')]});
      if(i > 0) d.set(N('Prev'), refs[i-1]);
      if(i < list.length - 1) d.set(N('Next'), refs[i+1]);
      if(it.children && it.children.length){
        const sub = build(it.children, refs[i], depth + 1);
        d.set(N('First'), sub.refs[0]); d.set(N('Last'), sub.refs[sub.refs.length - 1]);
        d.set(N('Count'), L.PDFNumber.of(depth === 0 ? sub.visible : -sub.visible));
        if(depth === 0) visible += sub.visible;
      }
      ctx.assign(refs[i], d);
    });
    return { refs, visible };
  };
  const root = ctx.nextRef();
  const top = build(items, root, 0);
  ctx.assign(root, ctx.obj({Type:'Outlines', First:top.refs[0], Last:top.refs[top.refs.length-1], Count:top.visible}));
  doc.catalog.set(N('Outlines'), root);
  doc.catalog.set(N('PageMode'), N('UseOutlines'));
}
/* reads the bookmarks of one source file; `sel` is the list of source page numbers (0-based) that are being merged, in order.
   Bookmarks that point at pages that are left out are dropped (their children move up). Returns a tree with page = position in `sel`. */
function readSourceOutline(doc, sel){
  const L = PDFLib, N = n => L.PDFName.of(n);
  const { PDFDict, PDFArray, PDFRef, PDFString, PDFHexString, PDFName } = L;
  let root = null;
  try{ root = doc.catalog.lookup(N('Outlines')); }catch(e){}
  if(!(root instanceof PDFDict)) return [];
  const ctx = doc.context, tagToIdx = new Map(), pos = new Map();
  doc.getPages().forEach((p, i)=> tagToIdx.set(p.ref.tag, i));
  sel.forEach((s, k)=> pos.set(s, k));
  const namedDest = (name)=>{
    try{
      const dests = doc.catalog.lookup(N('Dests'));
      if(dests instanceof PDFDict){ const v = dests.lookup(PDFName.of(name)); if(v) return v; }
      const names = doc.catalog.lookup(N('Names'));
      const tree = names instanceof PDFDict ? names.lookup(N('Dests')) : null;
      let guard = 0;
      const walkTree = node=>{
        if(!(node instanceof PDFDict) || guard++ > 400) return null;
        const arr = node.lookup(N('Names'));
        if(arr instanceof PDFArray){
          for(let i=0;i+1<arr.size();i+=2){ const k = arr.lookup(i); let kt = ''; try{ kt = k.decodeText(); }catch(e){} if(kt === name) return arr.lookup(i+1); }
        }
        const kids = node.lookup(N('Kids'));
        if(kids instanceof PDFArray) for(let i=0;i<kids.size();i++){ const r = walkTree(kids.lookup(i)); if(r) return r; }
        return null;
      };
      return walkTree(tree);
    }catch(e){ return null; }
  };
  const destPage = it=>{
    try{
      let d = it.lookup(N('Dest'));
      if(!d){ const a = it.lookup(N('A')); if(a instanceof PDFDict && a.get(N('S')) === N('GoTo')) d = a.lookup(N('D')); }
      if(d instanceof PDFString || d instanceof PDFHexString) d = namedDest(d.decodeText());
      else if(d instanceof PDFName) d = namedDest(d.decodeText());
      if(d instanceof PDFDict) d = d.lookup(N('D'));
      if(d instanceof PDFArray){ const f = d.get(0); if(f instanceof PDFRef && tagToIdx.has(f.tag)) return tagToIdx.get(f.tag); }
    }catch(e){}
    return -1;
  };
  let budget = 4000;
  const walk = (first, depth)=>{
    const list = [], seen = new Set();
    let cur = first;
    while(cur && budget > 0){
      if(cur instanceof PDFRef){ if(seen.has(cur.tag)) break; seen.add(cur.tag); }
      const it = ctx.lookup(cur);
      if(!(it instanceof PDFDict)) break;
      budget--;
      let title = '';
      try{ const t = it.lookup(N('Title')); title = t && t.decodeText ? t.decodeText() : ''; }catch(e){}
      const kids = depth < 8 ? walk(it.get(N('First')), depth + 1) : [];
      const sp = destPage(it);
      if(sp >= 0 && !pos.has(sp)) list.push(...kids);   /* its page is not merged: keep the children, drop this entry */
      else list.push({ title: (title || '').trim() || '(untitled)', page: sp >= 0 ? pos.get(sp) : -1, children: kids });
      cur = it.get(N('Next'));
    }
    return list;
  };
  try{ return walk(root.get(N('First')), 0); }catch(e){ return []; }
}
/* moves a bookmark tree to its place in the merged file; entries with no usable page point at the first page of their group */
function placeOutline(list, startAt, fallback){
  return list.map(it=>{
    const own = it.page >= 0 ? startAt + it.page : -1;
    const kids = placeOutline(it.children || [], startAt, own >= 0 ? own : fallback);
    const page = own >= 0 ? own : (kids.length ? kids[0].page : fallback);
    return { title: it.title, page, children: kids };
  });
}
/* Step 41: Resize and N-up draw a page as a picture of its content, which leaves out annotations. Filled-in form fields, stamps and
   highlights disappeared. This draws each annotation's own appearance onto the page first (so the look is kept, it just stops being
   interactive). Links have no look to keep; they are only counted so the tool can say so. Call it once per page, on the loaded copy. */
function flattenAnnotAppearances(page){
  const L = PDFLib, N = n => L.PDFName.of(n), { PDFDict, PDFArray, PDFStream, PDFName, PDFRef } = L;
  const ctx = page.doc.context;
  let annots = null; try{ annots = page.node.Annots(); }catch(e){}
  const res = { drawn:0, links:0, fields:0 };
  if(!annots) return res;
  const num = (arr, i)=>{ const v = arr.lookup(i); return v && v.asNumber ? v.asNumber() : 0; };
  const ops = [];
  for(let k=0;k<annots.size();k++){
    try{
      const a = annots.lookup(k); if(!(a instanceof PDFDict)) continue;
      const st = a.get(N('Subtype'));
      if(st === N('Link')){ res.links++; continue; }
      if(st === N('Popup')) continue;
      const fl = a.lookup(N('F')), f = fl && fl.asNumber ? fl.asNumber() : 0;
      if((f & 2) || (f & 32)) continue;                       /* hidden / not shown */
      const ap = a.lookup(N('AP')); if(!(ap instanceof PDFDict)) continue;
      let ref = ap.get(N('N')), obj = ctx.lookup(ref);
      if(obj instanceof PDFDict){                              /* check boxes and radio buttons: pick the current state */
        const as = a.get(N('AS')); if(!(as instanceof PDFName)) continue;
        ref = obj.get(as); obj = ctx.lookup(ref);
      }
      if(!(obj instanceof PDFStream)) continue;
      if(!(ref instanceof PDFRef)) ref = ctx.register(obj);
      const rect = a.lookup(N('Rect')); if(!(rect instanceof PDFArray) || rect.size() < 4) continue;
      const rx0 = Math.min(num(rect,0), num(rect,2)), rx1 = Math.max(num(rect,0), num(rect,2));
      const ry0 = Math.min(num(rect,1), num(rect,3)), ry1 = Math.max(num(rect,1), num(rect,3));
      let b = [0,0,1,1]; const bb = obj.dict.lookup(N('BBox'));
      if(bb instanceof PDFArray && bb.size() >= 4) b = [num(bb,0), num(bb,1), num(bb,2), num(bb,3)];
      let m = [1,0,0,1,0,0]; const mx = obj.dict.lookup(N('Matrix'));
      if(mx instanceof PDFArray && mx.size() >= 6) m = [0,1,2,3,4,5].map(i=>num(mx,i));
      const xs = [], ys = [];
      [[b[0],b[1]],[b[2],b[1]],[b[0],b[3]],[b[2],b[3]]].forEach(c=>{ xs.push(m[0]*c[0] + m[2]*c[1] + m[4]); ys.push(m[1]*c[0] + m[3]*c[1] + m[5]); });
      const tx0 = Math.min.apply(null, xs), tx1 = Math.max.apply(null, xs), ty0 = Math.min.apply(null, ys), ty1 = Math.max.apply(null, ys);
      if(!(tx1 - tx0 > 0) || !(ty1 - ty0 > 0)) continue;
      const sx = (rx1 - rx0) / (tx1 - tx0), sy = (ry1 - ry0) / (ty1 - ty0);
      const key = page.node.newXObject('FlatAp', ref);
      ops.push(L.pushGraphicsState(), L.concatTransformationMatrix(sx, 0, 0, sy, rx0 - tx0*sx, ry0 - ty0*sy), L.drawObject(key), L.popGraphicsState());
      res.drawn++; if(st === N('Widget')) res.fields++;
    }catch(e){}
  }
  if(ops.length){ try{ page.pushOperators.apply(page, ops); }catch(e){ res.drawn = 0; res.fields = 0; } }
  return res;
}
/* keeps form fields working after pages are copied into the merged file */
function carryOverForms(outDoc, fromPage, usedNames, renamed){
  const L = PDFLib, N = n => L.PDFName.of(n);
  const { PDFDict, PDFRef } = L, ctx = outDoc.context, pages = outDoc.getPages();
  const tops = [], seen = new Set();
  for(let i=fromPage;i<pages.length;i++){
    let annots = null;
    try{ annots = pages[i].node.Annots(); }catch(e){}
    if(!annots) continue;
    for(let k=0;k<annots.size();k++){
      const aref = annots.get(k), a = annots.lookup(k);
      if(!(a instanceof PDFDict) || a.get(N('Subtype')) !== N('Widget')) continue;
      let ref = aref instanceof PDFRef ? aref : null, node = a, guard = 0;
      while(guard++ < 20){
        const p = node.get(N('Parent'));
        if(p instanceof PDFRef){ const pd = ctx.lookup(p); if(pd instanceof PDFDict){ ref = p; node = pd; continue; } }
        break;
      }
      if(ref && !seen.has(ref.tag)){ seen.add(ref.tag); tops.push({ ref, node }); }
    }
  }
  if(!tops.length) return 0;
  const form = outDoc.getForm();
  const af = form.acroForm.dict;
  if(!af.get(N('DA'))) af.set(N('DA'), L.PDFString.of('/Helv 0 Tf 0 g'));
  if(!af.get(N('DR'))){
    const font = ctx.register(ctx.obj({Type:'Font', Subtype:'Type1', BaseFont:'Helvetica', Encoding:'WinAnsiEncoding'}));
    af.set(N('DR'), ctx.obj({ Font: ctx.obj({ Helv: font }) }));
  }
  for(const t of tops){
    let name = '';
    try{ const tv = t.node.lookup(N('T')); name = tv && tv.decodeText ? tv.decodeText() : ''; }catch(e){}
    if(name){
      if(usedNames.has(name)){
        let k = 2; while(usedNames.has(name + '_' + k)) k++;
        const nn = name + '_' + k;
        t.node.set(N('T'), L.PDFHexString.fromText(nn));
        renamed.push(name + ' → ' + nn);
        name = nn;
      }
      usedNames.add(name);
    }
    form.acroForm.addField(t.ref);
  }
  return tops.length;
}
/* page count of one file (cheap: pdf.js reads only the file index; pdf-lib is the fallback) */
const mergeInfo = new WeakMap();

function filterOutline(list, pos){
  const out = [];
  list.forEach(it=>{
    const kids = filterOutline(it.children || [], pos);
    if(it.page >= 0 && !pos.has(it.page)) out.push(...kids);
    else out.push({ title: it.title, page: it.page >= 0 ? pos.get(it.page) : -1, children: kids });
  });
  return out;
}

/* copies the bookmarks of `src` into `out`; `pos` maps a source page number to its place in `out` (both 0-based). Nothing is added if there are none. */
function keepOutline(src, out, pos){
  try{
    const tree = readSourceOutline(src, Array.from({length: src.getPageCount()}, (_,i)=>i));
    const own = placeOutline(filterOutline(tree, pos), 0, 0);
    if(own.length) addOutline(out, own);
  }catch(e){}
}

/* Step 40: Remove Pages / Extract Pages keep the bookmarks of the pages that stay, their fillable form fields and the title/author */
async function buildKeepingExtras(loaded, indices, onProg){
  const outDoc = await PDFDocument.create();
  await buildPdfFromIndices(loaded, indices, onProg, outDoc);
  if(loaded.mode === 'vector'){
    keepOutline(loaded.doc, outDoc, new Map(indices.map((src, k)=> [src, k])));
    try{ carryOverForms(outDoc, 0, new Set(), []); }catch(e){}
    try{
      const src = loaded.doc, t = src.getTitle(), au = src.getAuthor(), su = src.getSubject();
      if(t) outDoc.setTitle(t); if(au) outDoc.setAuthor(au); if(su) outDoc.setSubject(su);
      outDoc.setCreator('PDF Controller'); outDoc.setProducer('PDF Controller');
    }catch(e){}
  }
  return await outDoc.save({ updateFieldAppearances:false });
}

/* Fair vector cost estimator (shared by Compress and Split) */
async function estimateVectorCosts(srcDoc, numPages, budgetMs){
  const { PDFDict, PDFArray, PDFRef, PDFStream } = PDFLib;
  const ctx = srcDoc.context, pages = srcDoc.getPages();
  const pageRefs = new Set(pages.map(p=>p.ref.tag));
  const SKIP = new Set(['Parent','P','Prev','Next','First','Last','Dest','D','StructParent','StructParents']);
  const sizeOf = new Map(), users = new Map(), perPage = [];
  const t0 = Date.now();
  for(let i=0;i<numPages;i++){
    const seen = new Set(), stack = [pages[i].node];
    try{ const r = pages[i].node.Resources(); if(r) stack.push(r); }catch(e){}   /* resources can be inherited from the page tree */
    let guard = 0;
    while(stack.length){
      if(++guard > 60000 || (guard % 400 === 0 && Date.now() - t0 > budgetMs)) return null;
      let o = stack.pop();
      if(o instanceof PDFRef){
        const tag = o.tag;
        if(seen.has(tag) || pageRefs.has(tag)) continue;
        seen.add(tag);
        const target = ctx.lookup(o);
        if(!target) continue;
        if(!sizeOf.has(tag)){
          let n = 60;
          if(target instanceof PDFStream){ try{ n += target.getContentsSize(); }catch(e){} }
          sizeOf.set(tag, n);
        }
        o = target;
      }
      if(o instanceof PDFStream) o = o.dict;
      if(o instanceof PDFDict){
        for(const [k, v] of o.entries()){
          let name = ''; try{ name = k.decodeText(); }catch(e){}
          if(!SKIP.has(name)) stack.push(v);
        }
      } else if(o instanceof PDFArray){
        for(const v of o.asArray()) stack.push(v);
      }
    }
    seen.forEach(tag=> users.set(tag, (users.get(tag) || 0) + 1));
    perPage.push(seen);
    if(i % 15 === 14) await new Promise(r=>setTimeout(r, 0));   /* let the page breathe on big files */
  }
  return perPage.map(seen=>{
    let c = 300;
    seen.forEach(tag=>{ c += (sizeOf.get(tag) || 0) / users.get(tag); });
    return c;
  });
}
