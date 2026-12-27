/* Tool: Text -> PDF */
(function(){
if(window.__pdfcMissing) return;
// =============================================================================
// 15. TEXT TO PDF
// =============================================================================
let txt2pdfFile = null;
setupDrop('txt2pdf-drop', 'txt2pdf-input', files => {
  if(!files.length) return;
  txt2pdfFile = files[0];
  document.getElementById('txt2pdf-filename').textContent = txt2pdfFile.name + ' — ' + formatBytes(txt2pdfFile.size);
  const reader = new FileReader();
  reader.onerror = ()=>{ setStatus('txt2pdf-status', 'Could not read this file.', 'err'); };
  reader.onload = ()=>{
    document.getElementById('txt2pdf-textarea').value = reader.result;
  };
  reader.readAsText(txt2pdfFile);
  setStatus('txt2pdf-status', 'File loaded into editor.');
}, false, f => /\.(txt|md|text|csv)$/i.test(f.name) || /text\//.test(f.type), 'txt2pdf-status');

withBusy(document.getElementById('txt2pdf-go'), 'Generating PDF…', async ()=>{
  const rawText = document.getElementById('txt2pdf-textarea').value;
  if(!rawText.trim()){
    setStatus('txt2pdf-status', 'Please enter text or drop a .txt/.md file first.', 'err');
    return;
  }
  const mdBox = document.getElementById('txt2pdf-md');
  const mdOn = !mdBox || mdBox.checked;
  const isLetter = document.getElementById('txt2pdf-pagesize').value === 'letter';
  const fontSize = parseFloat(document.getElementById('txt2pdf-fontsize').value) || 12;
  const lineSpacingMult = parseFloat(document.getElementById('txt2pdf-lineheight').value) || 1.5;
  const prog = document.getElementById('txt2pdf-progress');
  prog.style.display = 'block';
  setStatus('txt2pdf-status', 'Formatting & paginating…');
  try {
    const doc = await PDFDocument.create();
    const FONT = {
      r: await doc.embedFont(PDFLib.StandardFonts.Helvetica),
      b: await doc.embedFont(PDFLib.StandardFonts.HelveticaBold),
      i: await doc.embedFont(PDFLib.StandardFonts.HelveticaOblique),
      bi: await doc.embedFont(PDFLib.StandardFonts.HelveticaBoldOblique),
      c: await doc.embedFont(PDFLib.StandardFonts.Courier)
    };
    const pick = st => st.code ? FONT.c : (st.bold && st.italic) ? FONT.bi : st.bold ? FONT.b : st.italic ? FONT.i : FONT.r;
    const supported = new Set(FONT.r.getCharacterSet());
    const pageWidth = isLetter ? 612 : 595.28, pageHeight = isLetter ? 792 : 841.89, margin = 48;
    const maxW = pageWidth - 2 * margin;
    const INK = PDFLib.rgb(0.15, 0.18, 0.25), HEAD = PDFLib.rgb(0.08, 0.12, 0.2), MUTE = PDFLib.rgb(0.4, 0.43, 0.5);

    /* characters the standard PDF fonts can hold stay real, selectable text; invisible/odd ones are tidied;
       everything else (₹, Bengali, Hindi, CJK, emoji …) is drawn with the browser's own fonts so nothing fails or is lost */
    const SUBS = {'\u200b':'','\ufeff':'','\u00ad':'','\u00a0':' ','\u2000':' ','\u2001':' ','\u2002':' ','\u2003':' ','\u2004':' ','\u2005':' ','\u2006':' ','\u2007':' ','\u2008':' ','\u2009':' ','\u200a':' ','\u202f':' ','\u205f':' ','\u3000':' ','\u2011':'-','\u2212':'-','\ufb01':'fi','\ufb02':'fl'};
    const tidy = str => { let o = ''; for(const ch of str.normalize('NFC')){ const c = ch.codePointAt(0);
      if(ch in SUBS) o += SUBS[ch]; else if(c === 9) o += '    '; else if(c < 32 || c === 127) continue; else o += ch; } return o; };
    const needsImg = str => { for(const ch of str){ if(!supported.has(ch.codePointAt(0)) && ch !== ' ' && ch !== '\t') return true; } return false; };

    /* inline Markdown -> styled tokens */
    function inline(str){
      str = str.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1 ($2)');
      const out = []; let bold = false, italic = false, code = false, buf = '', i = 0;
      const flush = () => { if(buf){ out.push({t:buf, bold, italic, code}); buf = ''; } };
      while(i < str.length){
        const ch = str[i], rest = str.slice(i, i + 3);
        if(!code && ch === '\\' && i + 1 < str.length && /[\\`*_#>\-\[\]()]/.test(str[i+1])){ buf += str[i+1]; i += 2; continue; }
        if(ch === '`'){
          if(code){ flush(); code = false; i++; continue; }
          if(str.indexOf('`', i + 1) > -1){ flush(); code = true; i++; continue; }
        }
        if(!code){
          let m = null;
          if(rest === '***') m = '***'; else if(rest.startsWith('**') || rest.startsWith('__')) m = rest.slice(0, 2);
          else if(ch === '*' || (ch === '_' && (i === 0 || /[\s(]/.test(str[i-1])))) m = ch;
          if(m){
            const open = m === '***' ? (bold && italic) : m.length === 2 ? bold : italic;
            const prevOk = i > 0 && !/\s/.test(str[i-1]);
            const nextOk = i + m.length < str.length && !/\s/.test(str[i + m.length]);
            if(open && prevOk){ flush(); if(m === '***'){ bold = false; italic = false; } else if(m.length === 2) bold = false; else italic = false; i += m.length; continue; }
            if(!open && nextOk && str.indexOf(m, i + m.length) > -1){ flush(); if(m === '***'){ bold = true; italic = true; } else if(m.length === 2) bold = true; else italic = true; i += m.length; continue; }
          }
        }
        buf += ch; i++;
      }
      flush(); return out;
    }
    function wrapRuns(tokens, size, width, forceBold){
      const lines = []; let cur = [], w = 0;
      const push = () => { while(cur.length && /^\s+$/.test(cur[cur.length-1].t)){ w -= cur[cur.length-1].w; cur.pop(); } lines.push(cur); cur = []; w = 0; };
      const add = (t, f, sz) => { const rw = f.widthOfTextAtSize(t, sz); cur.push({t, f, sz, w: rw}); w += rw; };
      for(const tk of tokens){
        const st = forceBold ? Object.assign({}, tk, {bold:true}) : tk;
        const f = pick(st), sz = tk.code ? size * 0.92 : size;
        for(const part of tk.t.split(/(\s+)/)){
          if(!part) continue;
          if(/^\s+$/.test(part)){ if(cur.length) add(' ', f, sz); continue; }
          const pw = f.widthOfTextAtSize(part, sz);
          if(w + pw > width && cur.length) push();
          if(pw > width){            /* a single very long word / URL: break it so it never leaves the page */
            let piece = '';
            for(const ch of part){
              if(piece && f.widthOfTextAtSize(piece + ch, sz) > width){ add(piece, f, sz); push(); piece = ch; } else piece += ch;
            }
            if(piece) add(piece, f, sz);
          } else add(part, f, sz);
        }
      }
      if(cur.length || !lines.length) push();
      return lines;
    }

    /* Unicode fallback: draw a line with the browser's fonts and place it as an image */
    const STACK = '"Noto Sans","Noto Sans Bengali","Noto Sans Devanagari","Nirmala UI","Segoe UI","Arial Unicode MS","Apple Color Emoji","Segoe UI Emoji",sans-serif';
    const cv = document.createElement('canvas'), cx = cv.getContext('2d'), SC = 3;
    const cfont = (sz, bold, italic, mono) => (italic ? 'italic ' : '') + (bold ? '700 ' : '400 ') + (sz * SC) + 'px ' + (mono ? 'monospace' : STACK);
    function wrapCanvas(text, sz, bold, italic, mono, width){
      cx.font = cfont(sz, bold, italic, mono);
      const m = s => cx.measureText(s).width / SC, out = []; let line = '';
      for(const word of text.split(/(\s+)/)){
        if(!word) continue;
        if(line && m(line + word) > width && !/^\s+$/.test(word)){ out.push(line.trimEnd()); line = ''; }
        if(!line && /^\s+$/.test(word)) continue;
        if(m(word) > width){ for(const ch of word){ if(line && m(line + ch) > width){ out.push(line); line = ch; } else line += ch; } }
        else line += word;
      }
      if(line.trim() || !out.length) out.push(line.trimEnd());
      return out;
    }
    const imgCache = new Map(); let imgLines = 0;
    async function lineImage(text, sz, bold, italic, mono, lh){
      const key = [text, sz, bold, italic, mono, lh].join('\u0001');
      if(imgCache.has(key)) return imgCache.get(key);
      cx.font = cfont(sz, bold, italic, mono);
      const w = Math.ceil(cx.measureText(text).width) + 8, h = Math.ceil(lh * SC);
      cv.width = Math.max(8, w); cv.height = h;
      cx.font = cfont(sz, bold, italic, mono); cx.fillStyle = '#263040'; cx.textBaseline = 'middle';
      cx.fillText(text, 2, h / 2);
      const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
      const pngBytes = blob ? new Uint8Array(await blob.arrayBuffer()) : new Uint8Array(await (await fetch(cv.toDataURL('image/png'))).arrayBuffer());
      const img = await doc.embedPng(pngBytes);
      const rec = {img, w: cv.width / SC, h: cv.height / SC}; cv.width = cv.height = 0; imgCache.set(key, rec); imgLines++; return rec;
    }

    /* ---- parse the text into layout items ---- */
    const items = [];
    const HSIZE = [1.9, 1.5, 1.28, 1.14, 1.05, 1];
    let inFence = false, plainMax = maxW * 0.5;
    const lines = rawText.split(/\r?\n/);
    for(let li = 0; li < lines.length; li++){
      let raw = lines[li].replace(/\t/g, '    ');
      if(mdOn && /^\s*(```|~~~)/.test(raw)){ inFence = !inFence; continue; }
      if(inFence){
        const t = tidy(raw), sz = fontSize * 0.9, cw = FONT.c.widthOfTextAtSize('M', sz), per = Math.max(8, Math.floor((maxW - 12) / cw));
        if(needsImg(t)){ items.push({kind:'img', text:t, size:sz, mono:true, x:margin + 6, width:maxW - 12, lh:sz * 1.35, bg:true}); }
        else {
          const chunks = []; for(let p = 0; p < Math.max(1, t.length); p += per) chunks.push(t.slice(p, p + per));
          items.push({kind:'lines', runs:chunks.map(c => [{t:c, f:FONT.c, sz, w:FONT.c.widthOfTextAtSize(c, sz)}]), x:margin + 6, lh:sz * 1.35, bg:true, size:sz});
        }
        continue;
      }
      if(!raw.trim()){ items.push({kind:'blank', lh:fontSize * lineSpacingMult * 0.6}); continue; }
      let text = tidy(raw), x = margin, size = fontSize, lh = fontSize * lineSpacingMult, label = null, labelRight = false, bar = false, head = false, color = INK, before = 0;
      let width = maxW;
      if(mdOn){
        let m;
        if((m = /^\s{0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/.exec(text))){
          const lv = m[1].length; head = true; text = m[2]; size = fontSize * HSIZE[lv-1]; lh = size * 1.3; color = HEAD; before = lv <= 2 ? fontSize * 0.7 : fontSize * 0.35;
        } else if(/^\s*([-*_])(\s*\1){2,}\s*$/.test(text)){
          items.push({kind:'rule', lh:fontSize * 1.1}); continue;
        } else if((m = /^(\s*)[-*+•]\s+(.*)$/.exec(text))){
          const lvl = Math.min(4, Math.floor(m[1].length / 2)); x = margin + 18 + lvl * 16; width = maxW - 18 - lvl * 16; label = '•'; text = m[2];
        } else if((m = /^(\s*)(\d{1,3})[.)]\s+(.*)$/.exec(text))){
          const lvl = Math.min(4, Math.floor(m[1].length / 2)); x = margin + 22 + lvl * 16; width = maxW - 22 - lvl * 16; label = m[2] + '.'; labelRight = true; text = m[3];
        } else if((m = /^\s{0,3}>\s?(.*)$/.exec(text))){
          x = margin + 16; width = maxW - 16; bar = true; color = MUTE; text = m[1];
        } else { text = text.trim(); }
      } else {
        const lead = (text.match(/^ */) || [''])[0].length;
        const off = Math.min(plainMax, lead * FONT.r.widthOfTextAtSize(' ', fontSize));
        x = margin + off; width = maxW - off; text = text.trim();
      }
      const toks = mdOn ? inline(text) : [{t:text}];
      const plain = toks.map(t => t.t).join('');
      if(needsImg(plain)){
        items.push({kind:'img', text:plain, size, bold:head, italic:false, x, width, lh, label, labelRight, bar, before});
      } else {
        const wrapped = wrapRuns(toks, size, width, head);
        items.push({kind:'lines', runs:wrapped, x, lh, label, labelRight, bar, color, before, size});
      }
    }

    /* ---- draw ---- */
    let page = doc.addPage([pageWidth, pageHeight]), y = pageHeight - margin, pageNum = 1;
    const footer = () => { const t = 'Page ' + pageNum; page.drawText(t, {x:(pageWidth - FONT.r.widthOfTextAtSize(t, 9)) / 2, y:margin / 2, size:9, font:FONT.r, color:PDFLib.rgb(0.5, 0.5, 0.5)}); };
    const room = h => { if(y - h < margin + 20){ footer(); page = doc.addPage([pageWidth, pageHeight]); pageNum++; y = pageHeight - margin; } };
    const drawLabel = (it, size) => {
      if(!it.label) return;
      const lw = FONT.r.widthOfTextAtSize(it.label, size);
      page.drawText(it.label, {x: it.labelRight ? it.x - 6 - lw : it.x - 12, y, size, font:FONT.r, color:INK});
    };
    prog.max = Math.max(1, items.length); prog.value = 0;
    for(let n = 0; n < items.length; n++){
      checkCompressCancel();
      const it = items[n];
      if(it.kind === 'blank'){ y -= it.lh; continue; }
      if(it.kind === 'rule'){ room(it.lh); y -= it.lh * 0.5; page.drawLine({start:{x:margin, y}, end:{x:pageWidth - margin, y}, thickness:0.8, color:PDFLib.rgb(0.75, 0.75, 0.78)}); y -= it.lh * 0.5; continue; }
      if(it.before){ y -= it.before; }
      if(it.kind === 'lines'){
        const firstLine = it.runs.length ? it.runs : [[]];
        let first = true;
        for(const runs of firstLine){
          room(it.lh);
          y -= it.lh * 0.78;
          if(it.bg) page.drawRectangle({x:margin, y:y - it.lh * 0.25, width:maxW, height:it.lh, color:PDFLib.rgb(0.95, 0.95, 0.96)});
          if(it.bar) page.drawRectangle({x:margin + 4, y:y - it.lh * 0.25, width:2.5, height:it.lh, color:PDFLib.rgb(0.78, 0.8, 0.84)});
          if(first){ drawLabel(it, it.size || fontSize); first = false; }
          let cx0 = it.x;
          for(const r of runs){ page.drawText(r.t, {x:cx0, y, size:r.sz, font:r.f, color: it.color || INK}); cx0 += r.w; }
          y -= it.lh * 0.22;
        }
      } else {
        const wl = wrapCanvas(it.text, it.size, it.bold, it.italic, it.mono, it.width);
        let first = true;
        for(const t of wl){
          room(it.lh);
          y -= it.lh * 0.78;
          if(it.bg) page.drawRectangle({x:margin, y:y - it.lh * 0.25, width:maxW, height:it.lh, color:PDFLib.rgb(0.95, 0.95, 0.96)});
          if(it.bar) page.drawRectangle({x:margin + 4, y:y - it.lh * 0.25, width:2.5, height:it.lh, color:PDFLib.rgb(0.78, 0.8, 0.84)});
          if(first){ drawLabel(it, it.size); first = false; }
          if(t.trim()){ const rec = await lineImage(t, it.size, it.bold, it.italic, it.mono, it.lh); page.drawImage(rec.img, {x:it.x, y:y - it.lh * 0.25, width:rec.w, height:rec.h}); }
          y -= it.lh * 0.22;
        }
      }
      if(n % 40 === 0) await new Promise(r => setTimeout(r, 0));
      prog.value = n + 1;
    }
    footer();
    const titleLine = lines.find(l => l.trim()); try{ doc.setTitle(tidy(titleLine.replace(/^#+\s*/, '')).slice(0, 120) || 'Document'); }catch(e){}
    const out = await doc.save();
    const base = txt2pdfFile ? txt2pdfFile.name.replace(/\.[^.]+$/, '') : 'document';
    setStatus('txt2pdf-status', 'Done — ' + pageNum + ' page document generated.' + (imgLines ? ' ' + imgLines + ' line(s) use characters the built-in PDF fonts cannot hold (such as ₹, Indic scripts, CJK or emoji); they were drawn with your device fonts so they stay readable, but that text is not selectable.' : ''), 'ok');
    download(out, base + '.pdf', 'application/pdf', 'txt2pdf-status');
  } catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('txt2pdf-status', 'Error: ' + friendlyError(err), 'err');
  } finally {
    prog.style.display = 'none';
  }
});


})();
