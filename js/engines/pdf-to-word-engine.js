/* Shared PDF Layout & Paragraph Engine (used by PDF->Word, Compare, OCR) */
/* Step 20: smarter PDF -> Word layout engine */
const P2W_CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
const P2W_LIST = /^(?:[•●▪■◦○▫‣∙·*]|[-–—]|\(?\d{1,3}[.)]|\([a-z]\))\s+/;
function p2wPct(arr, q){ const a = arr.slice().sort((x,y)=>x-y); return a[Math.min(a.length-1, Math.max(0, Math.floor(q*(a.length-1))))]; }
function p2wGroup(items){
  const sorted = items.slice().sort((a,b)=>b.y-a.y || a.x-b.x);
  const rows = [];
  for(const it of sorted){
    const r = rows[rows.length-1];
    if(r && Math.abs(r.y - it.y) <= 0.5*Math.max(r.fs, it.fs)){ r.items.push(it); r.fs = Math.max(r.fs, it.fs); }
    else rows.push({y: it.y, fs: it.fs, items: [it]});
  }
  return rows.map(r=>{
    r.items.sort((a,b)=>a.x-b.x);
    let t = '', prev = null; const chars = {};
    for(const it of r.items){
      if(prev){
        const gap = it.x - (prev.x + prev.w);
        if(gap > 2.5*r.fs) t += '\t';
        else if(gap > 0.15*Math.min(prev.fs, it.fs) && !/\s$/.test(t) && !/^\s/.test(it.s)) t += ' ';
      }
      t += it.s; prev = it;
      const k = Math.round(it.fs*2)/2; chars[k] = (chars[k]||0) + it.s.length;
    }
    /* dominant font size by character count, so superscripts / drop caps don't skew it */
    const fs = +Object.keys(chars).sort((a,b)=>chars[b]-chars[a])[0] || 10;
    const last = r.items[r.items.length-1];
    return { text: t.replace(/[ \t]+$/,''), fs, y: r.y, x0: r.items[0].x, x1: last.x + last.w };
  }).filter(l=>l.text.trim());
}
async function p2wExtractPage(page){
  const vp = page.getViewport({scale:1});
  const tc = await page.getTextContent({normalizeWhitespace:true});
  const its = [];
  for(const it of tc.items){
    if(!it.str || !it.str.trim() || !it.transform) continue;
    const t = it.transform, fs = Math.hypot(t[0], t[1]) || it.height || 10;
    if(Math.abs(t[1]) > Math.abs(t[0])*0.5) continue;            /* skip sideways watermark text */
    its.push({ s: it.str, x: t[4], y: t[5], w: it.width || it.str.length*fs*0.5, fs });
  }
  const W = vp.width, H = vp.height;
  let cols = [{ lines: p2wGroup(its) }];
  /* two-column pages: find an empty vertical gutter, then read left column first, right second */
  if(its.length >= 40){
    const bands = 60, cnt = new Array(bands).fill(0);
    for(const it of its) for(let b=0;b<bands;b++){
      const bx0 = W*(0.3 + 0.4*b/bands), bx1 = bx0 + W*0.4/bands;
      if(it.x + it.w > bx0 && it.x < bx1) cnt[b]++;
    }
    let best = -1, bestSum = 1e9;
    for(let b=0;b+3<=bands;b++){
      const m = Math.max(cnt[b], cnt[b+1], cnt[b+2]);
      if(m <= 0.04*its.length && cnt[b]+cnt[b+1]+cnt[b+2] < bestSum){ bestSum = cnt[b]+cnt[b+1]+cnt[b+2]; best = b; }
    }
    if(best >= 0){
      const gx = W*(0.3 + 0.4*(best+1.5)/bands);
      const L = p2wGroup(its.filter(i=>i.x < gx)), R = p2wGroup(its.filter(i=>i.x >= gx));
      const avg = a=>a.reduce((n,l)=>n+l.text.length,0)/Math.max(1,a.length);
      if(L.length >= 8 && R.length >= 8 && Math.min(L.length,R.length) >= 0.4*Math.max(L.length,R.length) && avg(L) >= 25 && avg(R) >= 25)
        cols = [{lines:L},{lines:R}];
    }
  }
  return { W, H, cols };
}
function p2wParas(pg, bodyFs, preserve){
  const paras = [];
  const lvl = l => { if(l.text.length > 160) return 0; const r = l.fs/bodyFs; return r>=1.6?1 : r>=1.3?2 : r>=1.15?3 : 0; };
  for(const col of pg.cols){
    const lines = col.lines; if(!lines.length) continue;
    const left = p2wPct(lines.map(l=>l.x0), 0.1), right = p2wPct(lines.map(l=>l.x1), 0.9), width = Math.max(1, right-left);
    let cur = null;
    lines.forEach((l,i)=>{
      const L = lvl(l), list = !L && P2W_LIST.test(l.text), prev = i ? lines[i-1] : null;
      let brk = !cur;
      if(cur){
        const prevShort = prev.x1 < right - 0.18*width;
        const ends = /[.!?:;]["'”’)\]]?$/.test(prev.text);
        const indent = l.x0 > left + 1.2*l.fs && prev.x0 <= left + 0.6*prev.fs;
        brk = preserve || L !== lvl(prev) || list || (prev.y - l.y) > 1.7*Math.max(prev.fs, l.fs) ||
              (prevShort && (ends || prev.x1 < right - 0.4*width)) || indent;
      }
      if(brk){ if(cur) paras.push(cur); cur = { lines:[l], level:L, list, fs:l.fs, x0:l.x0, x1:l.x1, left, width }; }
      else { cur.lines.push(l); cur.x1 = Math.max(cur.x1, l.x1); }
    });
    if(cur) paras.push(cur);
  }
  paras.forEach(p=>{
    let t = '';
    p.lines.forEach((l,i)=>{
      if(!i) t = l.text;
      else if(/[A-Za-z\u00C0-\u024F]-$/.test(t) && /^[a-z]/.test(l.text)) t = t.slice(0,-1) + l.text;   /* re-join hyphenated words */
      else t += ' ' + l.text;
    });
    if(p.list) t = t.replace(P2W_LIST, m=>m.trim() + '\t');
    p.text = t;
    p.center = p.lines.length === 1 && Math.abs((p.x0+p.x1)/2 - pg.W/2) < 0.04*pg.W && p.x0 > p.left + 0.08*p.width;
  });
  return paras;
}
function p2wRuns(text, sz){
  const rpr = '<w:rPr><w:sz w:val="' + sz + '"/></w:rPr>';
  return text.split('\t').map((seg,i)=>(i ? '<w:r><w:tab/></w:r>' : '') +
    (seg ? '<w:r>' + rpr + '<w:t xml:space="preserve">' + escapeXml(seg.replace(P2W_CTRL,'')) + '</w:t></w:r>' : '')).join('');
}
function p2wParaXml(p, pageBreak){
  const fs = p.level ? Math.min(p.fs, 36) : Math.min(16, Math.max(7, p.fs));
  const sz = Math.round(fs*2);
  return '<w:p><w:pPr>' + (p.level ? '<w:pStyle w:val="Heading' + p.level + '"/>' : '') +
    (pageBreak ? '<w:pageBreakBefore/>' : '') + (p.list ? '<w:ind w:left="360" w:hanging="360"/>' : '') +
    (p.center ? '<w:jc w:val="center"/>' : '') + '</w:pPr>' + p2wRuns(p.text, sz) + '</w:p>';
}
