/* Tool: Compare PDFs */
(function(){
if(window.__pdfcMissing) return;
// =============================================================================
// 18. COMPARE (Whitespace preserved between tokens)
// =============================================================================
/* Step 21: Compare — shared layout reader, scalable diff, word-level highlights, change navigator */
const cmpNorm = t => String(t).replace(/\s+/g,' ').trim();
async function cmpUnits(pdf, mode, prog){
  const pages = [];
  for(let i=1;i<=pdf.numPages;i++){ pages.push(await p2wExtractPage(await pdf.getPage(i))); prog.value++; }
  const units = [];
  if(mode === 'lines'){
    pages.forEach((pg,idx)=>pg.cols.forEach(c=>c.lines.forEach(l=>{ const t = cmpNorm(l.text); if(t) units.push({text:t, page:idx+1}); })));
  } else {
    const sizes = {};
    pages.forEach(pg=>pg.cols.forEach(c=>c.lines.forEach(l=>{ const k = Math.round(l.fs*2)/2; sizes[k] = (sizes[k]||0) + l.text.length; })));
    const keys = Object.keys(sizes).sort((x,y)=>sizes[y]-sizes[x]);
    const bodyFs = keys.length ? +keys[0] : 11;
    pages.forEach((pg,idx)=>p2wParas(pg, bodyFs, false).forEach(pa=>{ const t = cmpNorm(pa.text); if(t) units.push({text:t, page:idx+1}); }));
  }
  return units;
}
/* line diff that scales: trims common ends, uses exact LCS on small windows and unique-line anchors (patience) on big ones */
function cmpDiff(A, B){
  const ids = new Map(), id = s=>{ let v = ids.get(s); if(v === undefined){ v = ids.size; ids.set(s, v); } return v; };
  const a = A.map(id), b = B.map(id), ops = [];
  const same = (i,j)=>ops.push({type:'same', ai:i, bi:j});
  const rem = i=>ops.push({type:'remove', ai:i}), add = j=>ops.push({type:'add', bi:j});
  function dp(al,ah,bl,bh){
    const n = ah-al, m = bh-bl, W = m+1, t = new Int32Array((n+1)*W);
    for(let i=n-1;i>=0;i--) for(let j=m-1;j>=0;j--)
      t[i*W+j] = a[al+i] === b[bl+j] ? t[(i+1)*W+j+1]+1 : Math.max(t[(i+1)*W+j], t[i*W+j+1]);
    let i=0, j=0;
    while(i<n && j<m){
      if(a[al+i] === b[bl+j]){ same(al+i, bl+j); i++; j++; }
      else if(t[(i+1)*W+j] >= t[i*W+j+1]){ rem(al+i); i++; }
      else { add(bl+j); j++; }
    }
    while(i<n){ rem(al+i); i++; } while(j<m){ add(bl+j); j++; }
  }
  function middle(al,ah,bl,bh){
    if(al === ah){ for(let j=bl;j<bh;j++) add(j); return; }
    if(bl === bh){ for(let i=al;i<ah;i++) rem(i); return; }
    if((ah-al)*(bh-bl) <= 4000000){ dp(al,ah,bl,bh); return; }
    const cA = new Map(), cB = new Map();
    for(let i=al;i<ah;i++) cA.set(a[i], (cA.get(a[i])||0)+1);
    for(let j=bl;j<bh;j++) cB.set(b[j], (cB.get(b[j])||0)+1);
    const posB = new Map();
    for(let j=bl;j<bh;j++) if(cA.get(b[j]) === 1 && cB.get(b[j]) === 1) posB.set(b[j], j);
    const pairs = [];
    for(let i=al;i<ah;i++) if(posB.has(a[i])) pairs.push([i, posB.get(a[i])]);
    /* longest increasing subsequence over B positions = anchors */
    const tails = [], prev = new Array(pairs.length).fill(-1), tailIdx = [];
    pairs.forEach((pr,k)=>{
      let lo=0, hi=tails.length;
      while(lo<hi){ const mid=(lo+hi)>>1; if(tails[mid] < pr[1]) lo = mid+1; else hi = mid; }
      tails[lo] = pr[1]; tailIdx[lo] = k; prev[k] = lo ? tailIdx[lo-1] : -1;
    });
    const anchors = []; for(let k = tails.length ? tailIdx[tails.length-1] : -1; k >= 0; k = prev[k]) anchors.unshift(pairs[k]);
    if(!anchors.length){ for(let i=al;i<ah;i++) rem(i); for(let j=bl;j<bh;j++) add(j); return; }
    let pa = al, pb = bl;
    for(const [i,j] of anchors){ rec(pa,i,pb,j); same(i,j); pa = i+1; pb = j+1; }
    rec(pa,ah,pb,bh);
  }
  function rec(al,ah,bl,bh){
    while(al<ah && bl<bh && a[al] === b[bl]){ same(al,bl); al++; bl++; }
    let ea = ah, eb = bh;
    while(al<ea && bl<eb && a[ea-1] === b[eb-1]){ ea--; eb--; }
    middle(al,ea,bl,eb);
    for(let k=0; ea+k<ah; k++) same(ea+k, eb+k);
  }
  rec(0,a.length,0,b.length);
  return ops;
}
function cmpSim(x,y){
  const sx = new Set(x.toLowerCase().split(/\s+/)), sy = new Set(y.toLowerCase().split(/\s+/));
  let c = 0; sx.forEach(w=>{ if(sy.has(w)) c++; });
  return c / Math.max(1, sx.size + sy.size - c);
}
function cmpWordDiff(x, y){
  const ta = x.split(/(\s+)/).filter(Boolean), tb = y.split(/(\s+)/).filter(Boolean);
  const n = ta.length, m = tb.length;
  if(n*m > 250000) return null;
  const W = m+1, t = new Int32Array((n+1)*W);
  for(let i=n-1;i>=0;i--) for(let j=m-1;j>=0;j--)
    t[i*W+j] = ta[i] === tb[j] ? t[(i+1)*W+j+1]+1 : Math.max(t[(i+1)*W+j], t[i*W+j+1]);
  const segs = [], push = (k,str)=>{ const l = segs[segs.length-1]; if(l && l.t === k) l.s += str; else segs.push({t:k, s:str}); };
  let i=0, j=0;
  while(i<n && j<m){
    if(ta[i] === tb[j]){ push('same', ta[i]); i++; j++; }
    else if(t[(i+1)*W+j] >= t[i*W+j+1]){ push('del', ta[i]); i++; }
    else { push('ins', tb[j]); j++; }
  }
  while(i<n){ push('del', ta[i]); i++; } while(j<m){ push('ins', tb[j]); j++; }
  return segs;
}
/* turn raw ops into display rows: pairs a removed unit with a similar added one -> one "changed" row with word marks */
function cmpRows(ops, A, B){
  const rows = []; let k = 0;
  while(k < ops.length){
    if(ops[k].type === 'same'){ rows.push({type:'same', text:A[ops[k].ai].text, pa:A[ops[k].ai].page, pb:B[ops[k].bi].page}); k++; continue; }
    const rems = [], adds = [];
    while(k < ops.length && ops[k].type !== 'same'){ (ops[k].type === 'remove' ? rems : adds).push(ops[k].type === 'remove' ? ops[k].ai : ops[k].bi); k++; }
    const pairOf = new Array(rems.length).fill(-1);
    if(rems.length * adds.length <= 40000){
      let last = -1;
      rems.forEach((ri,r)=>{
        let best = -1, bs = 0.5;
        for(let q=last+1;q<adds.length;q++){ const sim = cmpSim(A[ri].text, B[adds[q]].text); if(sim >= bs){ bs = sim; best = q; } }
        if(best >= 0){ pairOf[r] = best; last = best; }
      });
    }
    const done = new Set(); let nextAdd = 0;
    const flushAdds = upto=>{ for(; nextAdd < upto; nextAdd++) if(!done.has(nextAdd)){ rows.push({type:'add', text:B[adds[nextAdd]].text, pb:B[adds[nextAdd]].page}); done.add(nextAdd); } };
    rems.forEach((ri,r)=>{
      if(pairOf[r] >= 0){
        flushAdds(pairOf[r]);
        const bi = adds[pairOf[r]]; done.add(pairOf[r]); nextAdd = pairOf[r] + 1;
        rows.push({type:'change', segs: cmpWordDiff(A[ri].text, B[bi].text), a:A[ri].text, b:B[bi].text, pa:A[ri].page, pb:B[bi].page});
      } else rows.push({type:'remove', text:A[ri].text, pa:A[ri].page});
    });
    flushAdds(adds.length);
  }
  return rows;
}
let cmpState = { rows: [], idx: -1, els: [] };
function cmpRowEl(r){
  const d = document.createElement('div');
  const pg = document.createElement('span'); pg.className = 'diff-pg';
  const tag = (r.pa && r.pb && r.pa !== r.pb) ? 'p.' + r.pa + '→' + r.pb : 'p.' + (r.pa || r.pb);
  pg.textContent = tag; d.appendChild(pg);
  if(r.type === 'same'){ d.className = 'diff-same'; d.appendChild(document.createTextNode('  ' + r.text)); }
  else if(r.type === 'add'){ d.className = 'diff-add diff-chg'; d.appendChild(document.createTextNode('+ ' + r.text)); }
  else if(r.type === 'remove'){ d.className = 'diff-remove diff-chg'; d.appendChild(document.createTextNode('- ' + r.text)); }
  else {
    d.className = 'diff-change diff-chg'; d.appendChild(document.createTextNode('~ '));
    if(r.segs) r.segs.forEach(sg=>{
      if(sg.t === 'same') d.appendChild(document.createTextNode(sg.s));
      else { const e = document.createElement(sg.t === 'del' ? 'del' : 'ins'); e.textContent = sg.s; d.appendChild(e); }
    });
    else { const x = document.createElement('del'), y = document.createElement('ins'); x.textContent = r.a; y.textContent = r.b; d.appendChild(x); d.appendChild(document.createTextNode(' ')); d.appendChild(y); }
  }
  return d;
}
function cmpRender(){
  const el = document.getElementById('compare-result'), rows = cmpState.rows;
  const only = document.getElementById('compare-only').checked, CTX = 2;
  el.innerHTML = ''; cmpState.els = []; cmpState.idx = -1;
  const frag = document.createDocumentFragment();
  const put = (r, parent)=>{ const d = cmpRowEl(r); (parent || frag).appendChild(d); if(d.classList.contains('diff-chg')) cmpState.els.push(d); };
  let i = 0;
  while(i < rows.length){
    if(rows[i].type !== 'same'){ put(rows[i]); i++; continue; }
    let j = i; while(j < rows.length && rows[j].type === 'same') j++;
    const len = j - i, head = i > 0 ? CTX : 0, tail = j < rows.length ? CTX : 0;
    if(only && head + tail < len - 1){
      for(let q=i;q<i+head;q++) put(rows[q]);
      const hidden = len - head - tail, from = i + head, to = j - tail;
      const fold = document.createElement('div'); fold.className = 'diff-fold';
      const btn = document.createElement('button'); btn.type = 'button';
      btn.textContent = '⋯ ' + hidden + ' unchanged ' + (hidden === 1 ? 'item' : 'items') + ' — show';
      btn.addEventListener('click', ()=>{
        const f = document.createDocumentFragment(), lim = Math.min(to, from + 1500);
        for(let q=from;q<lim;q++) f.appendChild(cmpRowEl(rows[q]));
        if(lim < to){ const m = document.createElement('div'); m.className = 'diff-same'; m.textContent = '… ' + (to-lim) + ' more unchanged (not shown)'; f.appendChild(m); }
        fold.replaceWith(f);
      });
      fold.appendChild(btn); frag.appendChild(fold);
      for(let q=to;q<j;q++) put(rows[q]);
    } else for(let q=i;q<j;q++) put(rows[q]);
    i = j;
  }
  el.appendChild(frag); el.classList.add('show');
  cmpCount();
}
function cmpCount(){ const c = document.getElementById('compare-count'); c.textContent = cmpState.els.length ? (cmpState.idx + 1) + ' / ' + cmpState.els.length + ' changes' : 'no changes'; }
function cmpJump(dir){
  const n = cmpState.els.length; if(!n) return;
  cmpState.idx = (cmpState.idx + dir + n) % n;
  const e = cmpState.els[cmpState.idx];
  e.scrollIntoView({block:'center', behavior:'smooth'});
  e.classList.add('diff-flash'); setTimeout(()=>e.classList.remove('diff-flash'), 1200);
  cmpCount();
}
let compareFileA = null, compareFileB = null;
function updateCompareGoState(){
  document.getElementById('compare-go').disabled = !(compareFileA && compareFileB);
}
setupDrop('compare-drop-a','compare-input-a', files=>{
  if(!files.length) return;
  compareFileA = files[0];
  document.getElementById('compare-filename-a').textContent = compareFileA.name;
  updateCompareGoState();
  setStatus('compare-status','');
}, false, isPdfFile, 'compare-status');
setupDrop('compare-drop-b','compare-input-b', files=>{
  if(!files.length) return;
  compareFileB = files[0];
  document.getElementById('compare-filename-b').textContent = compareFileB.name;
  updateCompareGoState();
  setStatus('compare-status','');
}, false, isPdfFile, 'compare-status');
document.getElementById('compare-only').addEventListener('change', ()=>{ if(cmpState.rows.length) cmpRender(); });
document.getElementById('compare-prev').addEventListener('click', ()=>cmpJump(-1));
document.getElementById('compare-next').addEventListener('click', ()=>cmpJump(1));

withBusy(document.getElementById('compare-go'), 'Comparing…', async ()=>{
  const prog = document.getElementById('compare-progress');
  const resultEl = document.getElementById('compare-result'), tools = document.getElementById('compare-tools');
  resultEl.classList.remove('show'); resultEl.innerHTML = ''; tools.style.display = 'none';
  cmpState = { rows: [], idx: -1, els: [] };
  prog.style.display = 'block';
  setStatus('compare-status','Reading both files…');
  try{
    const mode = document.getElementById('compare-mode').value;
    let pdfA = null, pdfB = null;
    try{
      pdfA = await pdfjsLib.getDocument({data: await compareFileA.arrayBuffer()}).promise;
      pdfB = await pdfjsLib.getDocument({data: await compareFileB.arrayBuffer()}).promise;
      prog.max = pdfA.numPages + pdfB.numPages; prog.value = 0;
      const A = await cmpUnits(pdfA, mode, prog), B = await cmpUnits(pdfB, mode, prog);
      if(!A.length || !B.length){
        setStatus('compare-status', (!A.length ? 'File A' : 'File B') + ' has no selectable text (scanned?). Run the OCR tool on it first, then compare.', 'err');
        return;
      }
      setStatus('compare-status','Comparing ' + A.length + ' vs ' + B.length + ' ' + (mode === 'lines' ? 'lines' : 'paragraphs') + '…');
      await new Promise(r=>setTimeout(r, 30));   /* let the status paint before the heavy part */
      checkCompressCancel();
      const rows = cmpRows(cmpDiff(A.map(u=>u.text), B.map(u=>u.text)), A, B);
      const cnt = {add:0, remove:0, change:0}; rows.forEach(r=>{ if(cnt[r.type] !== undefined) cnt[r.type]++; });
      if(!cnt.add && !cnt.remove && !cnt.change){
        setStatus('compare-status','No differences found — text content is identical (' + pdfA.numPages + ' vs ' + pdfB.numPages + ' pages).', 'ok');
        return;
      }
      cmpState.rows = rows;
      setStatus('compare-status', cnt.change + ' changed, ' + cnt.add + ' added, ' + cnt.remove + ' removed (A: ' + pdfA.numPages + ' pages, B: ' + pdfB.numPages + ' pages). Red = only in A, green = only in B.', 'ok');
      tools.style.display = 'flex';
      cmpRender();
    } finally {
      try{ if(pdfA) pdfA.destroy(); }catch(_){}
      try{ if(pdfB) pdfB.destroy(); }catch(_){}
    }
  }catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('compare-status','Error: ' + friendlyError(err), 'err');
  } finally {
    prog.style.display = 'none';
  }
});

})();
