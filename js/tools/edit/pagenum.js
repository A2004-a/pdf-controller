/* Tool: Page Numbers */
(function(){
if(window.__pdfcMissing) return;
// =============================================================================
// 11. PAGE NUMBERS
// =============================================================================
let pagenumFile = null, pagenumPdf = null, pagenumCount = 0, pagenumSeq = 0, pagenumLoadSeq = 0, pagenumTask = null, pagenumTimer = null, pagenumPrev = 0;
const pnEl = id => document.getElementById(id);
function pnSettings(){
  const size = Math.min(40, Math.max(6, parseFloat(pnEl('pagenum-size').value) || 11));
  const rawStart = parseInt(pnEl('pagenum-start').value, 10);
  const start = Math.max(0, isNaN(rawStart) ? 1 : rawStart);
  const rawMargin = parseInt(pnEl('pagenum-margin').value, 10);
  return { format: pnEl('pagenum-format').value, start, size, position: pnEl('pagenum-position').value,
           margin: Math.max(0, isNaN(rawMargin) ? 28 : rawMargin), scope: pnEl('pagenum-scope').value,
           renumber: pnEl('pagenum-renumber').checked, rangeStr: pnEl('pagenum-range').value.trim() };
}
/* which pages get a number, and what number each one shows */
function pnPlan(count, st){
  let idx = [], notes = '';
  if(st.scope === 'all') idx = Array.from({length:count}, (_,i)=>i);
  else if(st.scope === 'skip1') idx = Array.from({length:Math.max(0,count-1)}, (_,i)=>i+1);
  else if(st.scope === 'odd') idx = Array.from({length:count}, (_,i)=>i).filter(i=>i%2===0);
  else if(st.scope === 'even') idx = Array.from({length:count}, (_,i)=>i).filter(i=>i%2===1);
  else {
    if(!st.rangeStr) return { idx:[], err:'Type the pages to number, like 2-8, 10.' };
    const det = parseRangesDetailed(st.rangeStr, count);
    idx = det.idx.slice().sort((x,y)=>x-y);
    if(!idx.length) return { idx:[], err:'No valid pages — this PDF has ' + count + ' pages.' };
    if(det.ignored.length) notes = ' · ignored: ' + det.ignored.join(', ');
  }
  const nums = new Map();
  idx.forEach((pageIdx, rank)=> nums.set(pageIdx, st.start + (st.renumber ? rank : pageIdx)));
  const total = st.renumber ? st.start + idx.length - 1 : st.start + count - 1;
  return { idx, nums, total, notes };
}
function pnRoman(n){ if(!(n > 0 && n < 4000)) return String(n); const m=[[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],[50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']]; let r=''; for(const [v,t] of m){ while(n>=v){ r+=t; n-=v; } } return r; }
function pnLabel(n, total, format){
  if(format === 'n') return String(n);
  if(format === 'page-n') return 'Page ' + n;
  if(format === 'dash') return '- ' + n + ' -';
  if(format === 'roman') return pnRoman(n);
  return 'Page ' + n + ' of ' + total;
}
/* baseline origin in VISUAL space (origin bottom-left of the page as you see it) */
function pnPlace(vw, vh, tw, st){
  const m = st.margin;
  const x = st.position.endsWith('center') ? vw/2 - tw/2 : st.position.endsWith('right') ? vw - m - tw : m;
  const y = st.position.startsWith('top') ? vh - m - st.size*0.72 : m;
  return { x, y };
}
function pnUpdateHint(){
  const hint = pnEl('pagenum-hint');
  const set = (t, c) => { hint.textContent = t; hint.className = 'hint' + (c ? ' ' + c : ''); };
  pnEl('pagenum-range').style.display = pnEl('pagenum-scope').value === 'range' ? 'inline-block' : 'none';
  if(!pagenumFile || !pagenumCount){ set(''); return; }
  const st = pnSettings(), plan = pnPlan(pagenumCount, st);
  if(plan.err){ set(plan.err, 'err'); pnEl('pagenum-go').disabled = true; return; }
  pnEl('pagenum-go').disabled = !plan.idx.length;
  if(!plan.idx.length){ set('No pages to number with these settings.', 'err'); return; }
  const first = plan.idx[0], last = plan.idx[plan.idx.length-1];
  set('Will number ' + plan.idx.length + ' of ' + pagenumCount + ' pages (' + compressPages(plan.idx) + ') · first label: “' +
      pnLabel(plan.nums.get(first), plan.total, st.format) + '”, last: “' + pnLabel(plan.nums.get(last), plan.total, st.format) + '”' + plan.notes,
      plan.notes ? '' : 'ok');
}
/* live preview: first page that will be numbered, drawn with the same placement maths as the real stamp */
function pnSchedulePreview(){ clearTimeout(pagenumTimer); pagenumTimer = setTimeout(pnRenderPreview, 150); }
async function pnRenderPreview(){
  const wrap = pnEl('pagenum-preview-wrap');
  if(!pagenumPdf){ wrap.style.display = 'none'; return; }
  const st = pnSettings(), plan = pnPlan(pagenumCount, st);
  if(plan.err || !plan.idx.length){ wrap.style.display = 'none'; return; }
  const seq = ++pagenumSeq;
  if(pagenumTask){ try{ pagenumTask.cancel(); }catch(e){} pagenumTask = null; }
  let page = null;
  try{
    pagenumPrev = Math.min(Math.max(0, pagenumPrev), plan.idx.length - 1);
    const pageIdx = plan.idx[pagenumPrev];
    page = await pagenumPdf.getPage(pageIdx + 1);
    if(seq !== pagenumSeq) return;
    const base = page.getViewport({scale:1, rotation: page.rotate});
    const scale = Math.min(1.5, 260 / base.width);
    const vp = page.getViewport({scale, rotation: page.rotate});
    const cv = pnEl('pagenum-preview');
    cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,cv.width,cv.height);
    const task = page.render({canvasContext: ctx, viewport: vp});
    pagenumTask = task;
    try{ await task.promise; }catch(e){ if(e && e.name === 'RenderingCancelledException') return; throw e; }
    if(seq !== pagenumSeq) return;
    pagenumTask = null;
    const label = pnLabel(plan.nums.get(pageIdx), plan.total, st.format);
    ctx.font = (st.size*scale) + 'px Helvetica, Arial, sans-serif';
    const tw = ctx.measureText(label).width / scale;
    const pos = pnPlace(base.width, base.height, tw, st);
    ctx.fillStyle = '#404040'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(label, pos.x*scale, (base.height - pos.y)*scale);
    wrap.style.display = 'block';
    pnEl('pagenum-preview-label').textContent = 'Preview — page ' + (pageIdx+1) + (plan.idx.length > 1 ? ' (' + (pagenumPrev+1) + ' of ' + plan.idx.length + ' numbered)' : '');
    pnEl('pagenum-prev-b').disabled = pagenumPrev <= 0; pnEl('pagenum-next-b').disabled = pagenumPrev >= plan.idx.length - 1;
  }catch(e){ if(seq === pagenumSeq){ wrap.style.display = 'none'; setStatus('pagenum-status','Preview unavailable: ' + friendlyError(e),'err'); } }
  finally{ if(page) try{ page.cleanup(); }catch(_){} }
}
['pagenum-format','pagenum-start','pagenum-scope','pagenum-range','pagenum-position','pagenum-size','pagenum-margin','pagenum-renumber']
  .forEach(id=>{ const el = pnEl(id); const fresh = ()=>{ const stEl = pnEl('pagenum-status'); if(/^Done/.test(stEl.textContent)) setStatus('pagenum-status',''); pnUpdateHint(); pnSchedulePreview(); }; el.addEventListener('input', fresh); el.addEventListener('change', fresh); });
pnEl('pagenum-prev-b').addEventListener('click', ()=>{ pagenumPrev = Math.max(0, pagenumPrev - 1); pnSchedulePreview(); });
pnEl('pagenum-next-b').addEventListener('click', ()=>{ pagenumPrev++; pnSchedulePreview(); });
(function(){ /* position picker stays in step with the (hidden) position select */
  const sel = pnEl('pagenum-position'), box = document.querySelector('#pagenum .pn-pos'); if(!sel || !box) return;
  const sync = ()=>{ [].forEach.call(box.children, b=>{ const on = b.dataset.pos === sel.value; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }); };
  box.addEventListener('click', e=>{ const b = e.target.closest('button[data-pos]'); if(!b) return; sel.value = b.dataset.pos; sel.dispatchEvent(new Event('change', {bubbles:true})); sync(); });
  sel.addEventListener('change', sync); sync();
})();

setupDrop('pagenum-drop','pagenum-input', async files=>{
  if(!files.length) return;
  const seq = ++pagenumLoadSeq, f = files[0];
  pagenumFile = f; pagenumCount = 0; pagenumPrev = 0; pagenumSeq++;
  if(pagenumTask){ try{ pagenumTask.cancel(); }catch(e){} pagenumTask = null; }
  if(pagenumPdf){ try{ pagenumPdf.destroy(); }catch(e){} pagenumPdf = null; }
  pnEl('pagenum-filename').textContent = f.name;
  pnEl('pagenum-go').disabled = true;
  pnEl('pagenum-preview-wrap').style.display = 'none';
  setStatus('pagenum-status','Reading PDF…');
  try{
    const bytes = new Uint8Array(await f.arrayBuffer());
    const doc = await pdfjsLib.getDocument({data: bytes}).promise;
    if(seq !== pagenumLoadSeq){ try{ doc.destroy(); }catch(e){} return; }
    pagenumPdf = doc;
    pagenumCount = pagenumPdf.numPages;
    pnEl('pagenum-filename').textContent = f.name + ' — ' + pagenumCount + ' page(s)';
    setStatus('pagenum-status','');
    pnUpdateHint(); pnSchedulePreview();
  }catch(err){
    if(seq !== pagenumLoadSeq) return;
    pagenumFile = null; pagenumCount = 0; pnEl('pagenum-filename').textContent = ''; pnUpdateHint();
    setStatus('pagenum-status','Could not read this PDF: ' + friendlyError(err), 'err');
  }
}, false, isPdfFile, 'pagenum-status');

withBusy(pnEl('pagenum-go'), 'Numbering…', async ()=>{
  if(!pagenumFile){ setStatus('pagenum-status','Please choose a PDF first.', 'err'); return; }
  const curFile = pagenumFile;
  const prog = pnEl('pagenum-progress');
  setStatus('pagenum-status','Numbering…');
  try{
    const st = pnSettings();
    const bytes = await curFile.arrayBuffer();
    const doc = await loadEditable(bytes);
    const pages = doc.getPages();
    const plan = pnPlan(pages.length, st);
    if(plan.err || !plan.idx.length){ setStatus('pagenum-status', plan.err || 'No pages to number with these settings.', 'err'); return; }
    const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    prog.style.display='block'; prog.max=plan.idx.length; prog.value=0;
    for(const i of plan.idx){
      checkCompressCancel();
      const page = pages[i];
      const mb = page.getMediaBox(), rawCb = page.getCropBox();
      const ix0=Math.max(mb.x,rawCb.x), iy0=Math.max(mb.y,rawCb.y), ix1=Math.min(mb.x+mb.width,rawCb.x+rawCb.width), iy1=Math.min(mb.y+mb.height,rawCb.y+rawCb.height);
      const cb = (ix1-ix0>1&&iy1-iy0>1) ? {x:ix0,y:iy0,width:ix1-ix0,height:iy1-iy0} : mb;
      const pw = cb.width, ph = cb.height;
      let rot = ((page.getRotation().angle % 360) + 360) % 360;
      if(rot % 90) rot = 0;
      const sw = rot === 90 || rot === 270, vw = sw ? ph : pw, vh = sw ? pw : ph;
      const label = pnLabel(plan.nums.get(i), plan.total, st.format);
      const tw = font.widthOfTextAtSize(label, st.size);
      const v = pnPlace(vw, vh, tw, st);
      /* map the visual position back to the page's raw space so the number is upright on rotated pages */
      let x = v.x, y = v.y;
      if(rot === 90){ x = pw - v.y; y = v.x; }
      else if(rot === 180){ x = pw - v.x; y = ph - v.y; }
      else if(rot === 270){ x = v.y; y = ph - v.x; }
      page.drawText(label, {x: cb.x + x, y: cb.y + y, size: st.size, font, color: PDFLib.rgb(0.25,0.25,0.25), rotate: PDFLib.degrees(rot)});
      prog.value++;
    }
    const out = await doc.save();
    const base = curFile.name.replace(/\.pdf$/i,'');
    setStatus('pagenum-status','Done — ' + plan.idx.length + ' of ' + pages.length + ' page(s) numbered.', 'ok');
    download(out, base + '-numbered.pdf', 'application/pdf', 'pagenum-status');
  }catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('pagenum-status','Error: ' + friendlyError(err), 'err');
  } finally {
    prog.style.display='none';
  }
});


})();
