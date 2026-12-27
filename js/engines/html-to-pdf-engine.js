/* HTML -> PDF Conversion Engine */
/* ===== HTML -> PDF: real, selectable text (headings, paragraphs, lists, tables, images, links). CSS is only partly applied. ===== */
const HtmlPdf = (function(){
  const SKIP = new Set(['SCRIPT','STYLE','HEAD','TITLE','META','LINK','NOSCRIPT','TEMPLATE','SVG','IFRAME','CANVAS','VIDEO','AUDIO','OBJECT','EMBED','BUTTON','SELECT','OPTION','INPUT','TEXTAREA','MAP','DIALOG']);
  const BLOCK = new Set(['DIV','P','H1','H2','H3','H4','H5','H6','UL','OL','LI','TABLE','PRE','BLOCKQUOTE','HR','SECTION','ARTICLE','HEADER','FOOTER','MAIN','NAV','ASIDE','FIGURE','FIGCAPTION','FORM','ADDRESS','DL','DT','DD','FIELDSET','DETAILS','SUMMARY','CENTER','BODY','HTML','IMG']);
  const HSIZE = { H1:24, H2:20, H3:16.5, H4:14, H5:12, H6:11 };
  const NAMED = { black:[0,0,0], white:[1,1,1], red:[.8,0,0], green:[0,.5,0], blue:[0,0,.85], gray:[.4,.4,.4], grey:[.4,.4,.4], orange:[.9,.5,0], purple:[.5,0,.5], navy:[0,0,.5], teal:[0,.5,.5], maroon:[.5,0,0] };

  function parseColor(v){
    if(!v) return null; v = v.trim().toLowerCase();
    if(NAMED[v]) return NAMED[v];
    let m = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
    if(m){ let h = m[1]; if(h.length === 3) h = h.split('').map(c => c + c).join(''); return [0,2,4].map(i => parseInt(h.substr(i,2),16)/255); }
    m = v.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    if(m) return [m[1],m[2],m[3]].map(n => Math.min(255,+n)/255);
    return null;
  }
  function styleOf(el){
    const st = {}; const s = (el.getAttribute && el.getAttribute('style')) || '';
    s.split(';').forEach(p => { const i = p.indexOf(':'); if(i > 0) st[p.slice(0,i).trim().toLowerCase()] = p.slice(i+1).trim().toLowerCase(); });
    return st;
  }
  function sizeFrom(v, base){
    if(!v) return null; const m = v.match(/^([\d.]+)(px|pt|em|rem|%)?$/); if(!m) return null; const n = parseFloat(m[1]);
    switch(m[2]){ case 'pt': return n; case 'em': case 'rem': return n * base; case '%': return base * n / 100; default: return n * 0.75; }
  }

  async function build(PDFLib, html, opts){
    opts = opts || {};
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const dom = new DOMParser().parseFromString(html, 'text/html');
    const doc = await PDFDocument.create();
    const FN = { r: StandardFonts.Helvetica, b: StandardFonts.HelveticaBold, i: StandardFonts.HelveticaOblique, bi: StandardFonts.HelveticaBoldOblique, m: StandardFonts.Courier, mb: StandardFonts.CourierBold };
    const fonts = {}; for(const k in FN) fonts[k] = await doc.embedFont(FN[k]);
    const stats = { pages: 0, images: 0, imagesSkipped: 0, unsupported: 0 };
    const okSet = new Set(fonts.r.getCharacterSet());
    const clean = s => { let o = ''; for(const ch of String(s).replace(/\u00a0/g,' ').replace(/\t/g,'    ').replace(/[\u200b\u200e\u200f\u2060\ufeff]/g,'')){ const c = ch.codePointAt(0); if(c >= 32) o += ch; else if(c === 10) o += ' '; } return o; };
    /* Letters the built-in PDF fonts don't have (Bengali, Chinese, emoji…) are drawn with this device's fonts as small pictures */
    const plain = t => { for(const ch of t) if(!okSet.has(ch.codePointAt(0))) return false; return true; };
    const cv = document.createElement('canvas'), cx = cv.getContext('2d'), later = [], drawn = new Map();
    const cssFont = (st, k) => (st.italic ? 'italic ' : '') + (st.bold ? 'bold ' : '') + (st.size * k) + 'px ' + (st.mono ? 'monospace' : 'Helvetica, Arial, sans-serif');
    const letters = t => typeof Intl !== 'undefined' && Intl.Segmenter ? Array.from(new Intl.Segmenter().segment(t), x => x.segment) : Array.from(t);
    function drawPicture(pg, text, st, x, base, w){
      const css = 'rgb(' + (st.color || [0,0,0]).map(v => Math.round(v * 255)).join(',') + ')', key = [text, cssFont(st, 1), css].join('|');
      stats.unsupported++;
      later.push(async () => {
        if(!drawn.has(key)){
          const K = 3; cv.width = Math.max(1, Math.ceil(w * K)); cv.height = Math.ceil(st.size * 1.7 * K);
          cx.font = cssFont(st, K); cx.fillStyle = css; cx.textBaseline = 'alphabetic'; cx.fillText(text, 0, st.size * 1.2 * K);
          const blob = await new Promise(r => cv.toBlob(r, 'image/png')); if(!blob) throw new Error('This page has too much text for the memory available.');
          drawn.set(key, await doc.embedPng(await blob.arrayBuffer()));
        }
        pg.drawImage(drawn.get(key), { x, y: base - st.size * 0.5, width: w, height: st.size * 1.7 });
      });
    }
    const PAGES = { a4:[595.28,841.89], letter:[612,792], legal:[612,1008] };
    const [PW, PH] = PAGES[opts.pageSize] || PAGES.a4;
    const M = opts.margin != null ? opts.margin : 48;
    const baseSize = opts.fontSize || 11;
    let page = null, y = 0;
    const newPage = () => { page = doc.addPage([PW, PH]); y = PH - M; stats.pages++; };
    const ensure = h => { if(!page) newPage(); else if(y - h < M) newPage(); };
    const fontKey = st => st.mono ? (st.bold ? 'mb' : 'm') : (st.bold && st.italic ? 'bi' : st.bold ? 'b' : st.italic ? 'i' : 'r');
    const wOf = (text, st) => { if(plain(text)) return fonts[fontKey(st)].widthOfTextAtSize(text, st.size); cx.font = cssFont(st, 4); return cx.measureText(text).width / 4; };
    const textOnly = /[^\s]/.test(dom.body ? dom.body.textContent : '');
    if(!dom.body || (!textOnly && !dom.querySelector('img'))) throw new Error('There is nothing to print in this HTML (no visible text or images).');

    /* ---- inline tokens ---- */
    function derive(el, st){
      const n = Object.assign({}, st), tag = el.tagName, cs = styleOf(el);
      if(tag === 'B' || tag === 'STRONG' || /^H[1-6]$/.test(tag) || tag === 'TH') n.bold = true;
      if(tag === 'I' || tag === 'EM' || tag === 'CITE' || tag === 'DFN' || tag === 'VAR') n.italic = true;
      if(tag === 'CODE' || tag === 'KBD' || tag === 'SAMP' || tag === 'TT' || tag === 'PRE') n.mono = true;
      if(tag === 'U' || tag === 'INS') n.underline = true;
      if(tag === 'A' && el.getAttribute('href')){ n.underline = true; n.color = [0.05,0.25,0.75]; }
      if(tag === 'SMALL') n.size = st.size * 0.85;
      if(tag === 'BIG') n.size = st.size * 1.2;
      if(tag === 'SUP' || tag === 'SUB') n.size = st.size * 0.75;
      if(HSIZE[tag]) n.size = HSIZE[tag] * (baseSize / 11);
      const fw = cs['font-weight']; if(fw && (fw === 'bold' || +fw >= 600)) n.bold = true;
      if(cs['font-style'] === 'italic') n.italic = true;
      if((cs['text-decoration'] || '').includes('underline')) n.underline = true;
      const c = parseColor(cs.color || el.getAttribute('color')); if(c) n.color = c;
      const fs = sizeFrom(cs['font-size'], st.size); if(fs && fs >= 5 && fs <= 72) n.size = fs;
      if(cs['font-family'] && /mono|courier|consolas/.test(cs['font-family'])) n.mono = true;
      return n;
    }
    function align(el, cur){
      const cs = styleOf(el), a = cs['text-align'] || (el.getAttribute && el.getAttribute('align')) || (el.tagName === 'CENTER' ? 'center' : '');
      return (a === 'center' || a === 'right' || a === 'left' || a === 'justify') ? (a === 'justify' ? 'left' : a) : cur;
    }
    /* flatten an element's inline content into tokens; block children become line breaks */
    function runs(node, st, out, pre){
      for(const ch of node.childNodes){
        if(ch.nodeType === 3){
          let t = ch.nodeValue;
          if(pre){
            t.split('\n').forEach((ln, i, arr) => { if(ln) out.push({ t:'w', text: ln, st }); if(i < arr.length - 1) out.push({ t:'br' }); });
          } else {
            t = t.replace(/[\s\u00a0]+/g, ' ');
            const parts = t.split(/( )/);
            for(const p of parts){ if(p === ' ') out.push({ t:'s', st }); else if(p) out.push({ t:'w', text: p, st }); }
          }
        } else if(ch.nodeType === 1){
          const tag = ch.tagName; if(SKIP.has(tag)) continue;
          if(tag === 'BR'){ out.push({ t:'br' }); continue; }
          if(tag === 'IMG'){ out.push({ t:'img', el: ch }); continue; }
          const n = derive(ch, st), isBlock = BLOCK.has(tag);
          if(isBlock && out.length && out[out.length-1].t !== 'br') out.push({ t:'br' });
          if(tag === 'LI') out.push({ t:'w', text: '• ', st: n });
          runs(ch, n, out, pre || tag === 'PRE');
          if(isBlock && out.length && out[out.length-1].t !== 'br') out.push({ t:'br' });
        }
      }
      return out;
    }
    /* tokens -> wrapped lines */
    function layout(tokens, maxW){
      const lines = []; let cur = { items: [], w: 0, h: 0 };
      const push = () => { while(cur.items.length && cur.items[cur.items.length-1].space) cur.w -= cur.items.pop().w; lines.push(cur); cur = { items: [], w: 0, h: 0 }; };
      for(const tk of tokens){
        if(tk.t === 'br'){ if(!cur.items.length) cur.h = cur.h || 0; push(); continue; }
        if(tk.t === 'img'){ if(cur.items.length) push(); lines.push({ img: tk.el, items: [], w: 0, h: 0 }); continue; }
        const st = tk.st;
        if(tk.t === 's'){ if(!cur.items.length) continue; const w = wOf(' ', st); cur.items.push({ text: ' ', st, w, space: true }); cur.w += w; cur.h = Math.max(cur.h, st.size * 1.3); continue; }
        let text = clean(tk.text); if(!text) continue;
        let w = wOf(text, st);
        while(cur.w + w > maxW && w > 0){
          if(cur.items.length){ push(); continue; }
          /* a single word wider than the line: split it */
          const ls = letters(text); let n = ls.length; while(n > 1 && wOf(ls.slice(0,n).join(''), st) > maxW) n--;
          const k = ls.slice(0,n).join('').length;
          const part = text.slice(0,k); cur.items.push({ text: part, st, w: wOf(part, st) }); cur.w += wOf(part, st); cur.h = Math.max(cur.h, st.size * 1.3); push();
          text = text.slice(k); w = wOf(text, st); if(!text) break;
        }
        if(text){ cur.items.push({ text, st, w }); cur.w += w; cur.h = Math.max(cur.h, st.size * 1.3); }
      }
      if(cur.items.length) push();
      return lines;
    }
    async function loadImage(el){
      const src = el.getAttribute('src') || '';
      if(!/^(data:image\/|https?:|blob:)/i.test(src)) return null;
      try{
        const img = await new Promise((res, rej) => {
          const im = new Image();
          im.crossOrigin = 'anonymous';
          const tid = setTimeout(() => rej(new Error('timeout')), 8000);
          im.onload = () => { clearTimeout(tid); res(im); };
          im.onerror = () => { clearTimeout(tid); rej(new Error('img')); };
          im.src = src;
        });
        const c = document.createElement('canvas');
        try{
          const sc = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight, 1));
          c.width = Math.max(1, Math.round(img.naturalWidth * sc)); c.height = Math.max(1, Math.round(img.naturalHeight * sc));
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(img, 0, 0, c.width, c.height);
          const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
          if(!blob) return null;
          return await doc.embedJpg(await blob.arrayBuffer());
        } finally {
          c.width = c.height = 0;
        }
      }catch(e){ return null; }
    }
    async function drawImage(el, x0, maxW){
      const emb = await loadImage(el);
      if(!emb){ stats.imagesSkipped++; const alt = el.getAttribute('alt'); if(alt){ drawLines(layout([{ t:'w', text:'[' + alt + ']', st:{ size: baseSize, italic:true, color:[.4,.4,.4] } }], maxW), x0, maxW, 'left'); } return; }
      let w = emb.width, h = emb.height;
      const wa = sizeFrom(el.getAttribute('width') && el.getAttribute('width') + 'px', baseSize);
      if(wa && wa < w) { h = h * wa / w; w = wa; }
      const sc = Math.min(1, maxW / w, (PH - 2*M) / h); w *= sc; h *= sc;
      ensure(h + 6);
      page.drawImage(emb, { x: x0, y: y - h, width: w, height: h });
      y -= h + 6; stats.images++;
    }
    function drawLines(lines, x0, maxW, al, extra){
      for(const ln of lines){
        if(ln.img){ continue; }
        const h = ln.h || baseSize * 1.3; ensure(h);
        let x = x0 + (al === 'center' ? (maxW - ln.w) / 2 : al === 'right' ? (maxW - ln.w) : 0);
        const base = y - h * 0.78;
        const segs = [];
        for(const it of ln.items){
          const key = fontKey(it.st) + '|' + it.st.size + '|' + (it.st.color || []).join(',') + '|' + (it.st.underline ? 1 : 0);
          const last = segs[segs.length - 1];
          const ok = it.space ? null : plain(it.text);
          if(last && last.key === key && (ok === null || last.ok === null || last.ok === ok)){ last.text += it.text; last.w += it.w; if(ok !== null) last.ok = ok; } else segs.push({ key, st: it.st, text: it.text, w: it.w, ok });
        }
        for(const sg of segs){
          const col = rgb(...(sg.st.color || [0,0,0]));
          if(sg.ok === false) drawPicture(page, sg.text, sg.st, x, base, sg.w);
          else if(sg.text.trim() || sg.st.underline) page.drawText(sg.text, { x, y: base, size: sg.st.size, font: fonts[fontKey(sg.st)], color: col });
          if(sg.st.underline && sg.text.trim()) page.drawLine({ start:{x, y: base - 1.5}, end:{x: x + sg.w, y: base - 1.5}, thickness: 0.6, color: col });
          x += sg.w;
        }
        y -= h;
      }
    }
    async function paragraph(el, st, x0, maxW, al, pre){
      const tokens = runs(el, st, [], pre);
      const lines = layout(tokens, maxW);
      for(const ln of lines){
        if(ln.img){ await drawImage(ln.img, x0, maxW); continue; }
        drawLines([ln], x0, maxW, al);
      }
      return lines.length;
    }
    const gap = n => { y -= n; };
    const hasBlockChild = el => Array.from(el.children).some(c => BLOCK.has(c.tagName) && !SKIP.has(c.tagName));

    async function table(el, st, x0, maxW){
      const rows = Array.from(el.querySelectorAll('tr')).filter(tr => tr.closest('table') === el);
      if(!rows.length) return;
      const data = rows.map(tr => Array.from(tr.children).filter(c => c.tagName === 'TD' || c.tagName === 'TH').map(c => ({ el: c, span: Math.max(1, parseInt(c.getAttribute('colspan') || '1', 10) || 1) })));
      const cols = Math.max(1, ...data.map(r => r.reduce((a,c) => a + c.span, 0)));
      /* column widths follow the amount of text, with a minimum so nothing collapses */
      const want = new Array(cols).fill(0);
      data.forEach(r => { let ci = 0; r.forEach(c => { if(c.span === 1) want[ci] = Math.max(want[ci], Math.min(40, (c.el.textContent || '').trim().length)); ci += c.span; }); });
      const minW = Math.min(46, maxW / cols), pad = 4;
      let tot = want.reduce((a,b) => a + Math.max(b, 4), 0); const cw = want.map(w => Math.max(minW, maxW * Math.max(w,4) / tot));
      const sum = cw.reduce((a,b) => a + b, 0); for(let i = 0; i < cols; i++) cw[i] *= maxW / sum;
      for(const r of data){
        let ci = 0; const cells = [];
        for(const c of r){
          const w = cw.slice(ci, ci + c.span).reduce((a,b) => a + b, 0);
          const n = derive(c.el, Object.assign({}, st, { size: baseSize * 0.95 }));
          const lines = layout(runs(c.el, n, [], false).filter(t => t.t !== 'img'), w - pad * 2);
          const h = Math.max(baseSize * 1.3, lines.reduce((a,l) => a + (l.h || 0), 0)) + pad * 2;
          cells.push({ x: cw.slice(0, ci).reduce((a,b) => a + b, 0), w, lines, h, th: c.el.tagName === 'TH', al: align(c.el, c.el.tagName === 'TH' ? 'center' : 'left') });
          ci += c.span;
        }
        const rh = Math.max(...cells.map(c => c.h), baseSize * 1.3 + pad * 2);
        ensure(Math.min(rh, PH - 2*M));
        const top = y;
        for(const c of cells){
          if(c.th) page.drawRectangle({ x: x0 + c.x, y: top - rh, width: c.w, height: rh, color: rgb(.93,.93,.93) });
          page.drawRectangle({ x: x0 + c.x, y: top - rh, width: c.w, height: rh, borderColor: rgb(.6,.6,.6), borderWidth: 0.6 });
          y = top - pad; drawLines(c.lines, x0 + c.x + pad, c.w - pad * 2, c.al);
        }
        y = top - rh;
      }
      gap(8);
    }

    async function block(el, st, x0, maxW, al, depth){
      const tag = el.tagName; if(SKIP.has(tag)) return;
      const n = derive(el, st), a = align(el, al);
      if(tag === 'HR'){ ensure(14); y -= 6; page.drawLine({ start:{x:x0,y}, end:{x:x0+maxW,y}, thickness:0.8, color: rgb(.7,.7,.7) }); y -= 8; return; }
      if(tag === 'IMG'){ await drawImage(el, x0, maxW); return; }
      if(tag === 'TABLE'){ ensure(30); await table(el, n, x0, maxW); return; }
      if(tag === 'UL' || tag === 'OL'){
        let i = parseInt(el.getAttribute('start') || '1', 10) || 1;
        for(const li of el.children){
          if(li.tagName !== 'LI'){ if(!SKIP.has(li.tagName)) await block(li, n, x0 + 18, maxW - 18, a, depth + 1); continue; }
          const marker = tag === 'OL' ? (i++) + '.' : (depth % 2 ? '-' : '•');
          const mst = Object.assign({}, n, { bold:false, italic:false, mono:false });
          ensure(baseSize * 1.5);
          const mw = wOf(marker, mst);
          page.drawText(clean(marker), { x: x0 + 14 - mw - 3 + 4, y: y - baseSize * 1.0, size: mst.size, font: fonts[fontKey(mst)], color: rgb(0,0,0) });
          await container(li, derive(li, n), x0 + 18, maxW - 18, a, depth + 1);
          gap(1);
        }
        gap(5); return;
      }
      if(tag === 'PRE'){
        ensure(20); gap(3); await paragraph(el, Object.assign({}, n, { mono:true, size: n.size * 0.92 }), x0 + 6, maxW - 12, 'left', true); gap(7); return;
      }
      if(tag === 'BLOCKQUOTE'){
        const y0 = y; await container(el, Object.assign({}, n, { italic: true, color: n.color || [.3,.3,.3] }), x0 + 18, maxW - 18, a, depth);
        if(page && y0 > y) page.drawLine({ start:{x:x0+6,y:y0}, end:{x:x0+6,y}, thickness:2, color: rgb(.75,.75,.75) });
        gap(5); return;
      }
      const hs = HSIZE[tag];
      if(hs){ gap(hs * 0.45); }
      await container(el, n, x0, maxW, a, depth);
      if(hs) gap(hs * 0.25); else if(tag === 'P') gap(7);
    }
    /* children: group inline runs into paragraphs, handle block children in order */
    async function container(el, st, x0, maxW, al, depth){
      if(!hasBlockChild(el)){
        await paragraph(el, st, x0, maxW, al, false);
        return;
      }
      let buf = [];
      const flush = async () => {
        if(!buf.length) return;
        const wrap = dom.createElement('span'); buf.forEach(b => wrap.appendChild(b.cloneNode(true)));
        if(/\S/.test(wrap.textContent) || wrap.querySelector('img')) await paragraph(wrap, st, x0, maxW, al, false);
        buf = [];
      };
      for(const ch of Array.from(el.childNodes)){
        if(ch.nodeType === 1 && BLOCK.has(ch.tagName) && !SKIP.has(ch.tagName)){ await flush(); await block(ch, st, x0, maxW, al, depth); }
        else if(ch.nodeType === 3 || (ch.nodeType === 1 && !SKIP.has(ch.tagName))) buf.push(ch);
      }
      await flush();
    }

    const bodyStyle = derive(dom.body, { size: baseSize });
    const bodyAl = align(dom.body, 'left');
    if(dom.title && /\S/.test(dom.title)) doc.setTitle(dom.title.trim().slice(0,200));
    await container(dom.body, bodyStyle, M, PW - 2*M, bodyAl, 0);
    if(!page) throw new Error('Nothing could be drawn from this HTML.');
    for(const job of later) await job();
    cv.width = cv.height = 0;
    const bytes = await doc.save();
    return { bytes, pages: doc.getPageCount(), stats };
  }
  return { build };
})();

window.HtmlPdf = HtmlPdf;
