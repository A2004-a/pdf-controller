/* PDF -> Markdown Conversion Engine */
/* ===== PDF -> Markdown (text-based PDFs): headings by font size, lists, paragraphs ===== */
const PdfToMd = (function(){
  const BULLET = /^([\u2022\u25CF\u25AA\u25E6\u00B7\u2023\u25A0\u2043*\-\u2013\u2014])\s+/;
  const NUMBERED = /^(\d{1,3}|[A-Za-z])[.)]\s+/;
  const esc = s => s.replace(/([\\`*_\[\]<>])/g, '\\$1');

  /* items: [{str,x,y,size}] (y grows upward, like PDF). Returns lines top-to-bottom: [{y,x,size,text}] */
  function toLines(items){
    const its = items.filter(i => i.str && i.str.trim() !== '' || (i.str === ' '));
    its.sort((a,b) => (b.y - a.y) || (a.x - b.x));
    const lines = [];
    for(const it of its){
      const tol = Math.max(1.5, it.size * 0.45);
      let ln = null;
      for(let k = lines.length - 1; k >= 0 && k >= lines.length - 3; k--){ if(Math.abs(lines[k].y - it.y) <= tol){ ln = lines[k]; break; } }
      if(!ln){ ln = { y: it.y, parts: [] }; lines.push(ln); }
      ln.parts.push(it);
    }
    return lines.map(ln => {
      ln.parts.sort((a,b) => a.x - b.x);
      let text = '', prevEnd = null, size = 0, chars = 0, sizeChars = {};
      for(const p of ln.parts){
        if(prevEnd !== null){
          const gap = p.x - prevEnd;
          if(gap > p.size * 0.18 && !/\s$/.test(text) && !/^\s/.test(p.str)) text += ' ';
        }
        text += p.str; prevEnd = p.x + (p.w || 0);
        const n = p.str.trim().length; if(n){ const key = Math.round(p.size * 2) / 2; sizeChars[key] = (sizeChars[key] || 0) + n; chars += n; }
      }
      let best = 0; for(const k in sizeChars) if(sizeChars[k] > best){ best = sizeChars[k]; size = +k; }
      return { y: ln.y, x: ln.parts[0].x, size: size || ln.parts[0].size, text: text.replace(/\s+/g,' ').trim() };
    }).filter(l => l.text);
  }

  /* pages: [{items, height}], opts: {pageBreaks:boolean, dropNumbers:boolean} */
  function convert(pages, opts){
    opts = opts || {};
    const pl = pages.map(p => ({ height: p.height || 800, lines: toLines(p.items) }));
    /* body size = most common size by characters */
    const freq = {};
    pl.forEach(p => p.lines.forEach(l => { freq[l.size] = (freq[l.size] || 0) + l.text.length; }));
    let body = 0, bc = 0; for(const k in freq) if(freq[k] > bc){ bc = freq[k]; body = +k; }
    if(!body) return '';
    /* heading levels: the biggest heading size is #, the next ## ... (by distinct sizes found in the document) */
    const hs = {};
    pl.forEach(p => p.lines.forEach(l => { if(l.text.length <= 140 && l.size / body >= 1.12) hs[l.size] = 1; }));
    const hsizes = Object.keys(hs).map(Number).sort((a,b) => b - a);
    const levelOf = size => { const i = hsizes.indexOf(size); return i < 0 ? 0 : Math.min(i + 1, 4); };
    const out = [];
    pl.forEach((p, pi) => {
      let lines = p.lines;
      if(opts.dropNumbers !== false){
        lines = lines.filter(l => !(/^(page\s+)?\d{1,4}(\s*(of|\/)\s*\d{1,4})?$/i.test(l.text) && (l.y < p.height * 0.08 || l.y > p.height * 0.92)));
      }
      let para = null;
      const flush = () => { if(para){ out.push(para.prefix + para.text); out.push(''); para = null; } };
      let prev = null;
      for(const l of lines){
        const r = l.size / body;
        let level = (l.text.length <= 140 && r >= 1.12) ? levelOf(l.size) : 0;
        const gap = prev ? (prev.y - l.y) : 0;
        if(level){
          flush();
          if(prev && prev.heading === level && gap < l.size * 1.8 && out.length >= 2 && out[out.length-2].startsWith('#'.repeat(level) + ' ')){
            out[out.length-2] += ' ' + esc(l.text);              /* wrapped heading */
          } else { out.push('#'.repeat(level) + ' ' + esc(l.text)); out.push(''); }
          prev = { y: l.y, heading: level }; continue;
        }
        let m = l.text.match(BULLET), n = !m && l.text.match(NUMBERED);
        if(m || n){
          flush();
          const body_ = l.text.replace(m ? BULLET : NUMBERED, '');
          para = { prefix: m ? '- ' : (n[1] + '. ').replace(/^([A-Za-z])\./, '1.'), text: esc(body_), list: true, x: l.x };
        } else if(para && gap > 0 && gap <= l.size * 1.75){
          /* continuation of the same paragraph / list item */
          if(/[A-Za-z]-$/.test(para.text) && /^[a-z]/.test(l.text)) para.text = para.text.slice(0,-1) + esc(l.text);
          else para.text += ' ' + esc(l.text);
        } else {
          flush(); para = { prefix: '', text: esc(l.text), list: false, x: l.x };
        }
        prev = { y: l.y, size: l.size };
      }
      flush();
      if(opts.pageBreaks && pi < pl.length - 1){ out.push('---'); out.push(''); }
    });
    /* tidy: list items that are consecutive should not have blank lines between them */
    let md = out.join('\n').replace(/\n{3,}/g, '\n\n');
    md = md.replace(/^((?:- |\d+\. ).*)\n\n(?=(?:- |\d+\. ))/gm, '$1\n');
    return md.trim() + '\n';
  }
  return { convert, toLines };
})();

window.PdfToMd = PdfToMd;
