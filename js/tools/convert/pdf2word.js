/* Tool: PDF -> Word (.DOCX) */
(function(){
if(window.__pdfcMissing) return;
let pdf2wordFile = null;
setupDrop('pdf2word-drop', 'pdf2word-input', files=>{
  if(!files.length) return;
  pdf2wordFile = files[0];
  document.getElementById('pdf2word-filename').textContent = pdf2wordFile.name + ' — ' + formatBytes(pdf2wordFile.size);
  document.getElementById('pdf2word-go').disabled = false;
  setStatus('pdf2word-status', '');
}, false, isPdfFile, 'pdf2word-status');

withBusy(document.getElementById('pdf2word-go'), 'Converting to Word…', async ()=>{
  if(!pdf2wordFile){ setStatus('pdf2word-status','Please select a PDF first.','err'); return; }
  const prog = document.getElementById('pdf2word-progress');
  const preserveLines = document.getElementById('pdf2word-preserve-lines').checked;
  const withPageBreaks = document.getElementById('pdf2word-pagebreaks').checked;
  const stripHF = document.getElementById('pdf2word-strip-hf').checked;
  prog.style.display = 'block';
  setStatus('pdf2word-status', 'Extracting pages & text structures…');

  const curFile = pdf2wordFile;
  let pdf = null;
  try {
    const bytes = await curFile.arrayBuffer();
    pdf = await pdfjsLib.getDocument({data: bytes}).promise;
    prog.max = pdf.numPages;
    prog.value = 0;

    /* pass 1: read every page into lines */
    const pageData = [];
    for(let i=1; i<=pdf.numPages; i++){
      const page = await pdf.getPage(i);
      try{ pageData.push(await p2wExtractPage(page)); }
      finally{ try{ page.cleanup(); }catch(_){} }
      prog.value = i;
    }
    if(!pageData.length){ setStatus('pdf2word-status', 'This PDF has no pages.', 'err'); return; }
    setStatus('pdf2word-status', 'Analysing layout…');
    /* pass 2: drop repeating headers / footers / page numbers (needs 3+ pages) */
    let removedHF = 0;
    if(stripHF && pageData.length >= 3){
      const norm = l => l.text.replace(/\d+/g,'#').trim().toLowerCase();
      const edge = (pg,l) => { const f = l.y/pg.H; return f > 0.91 || f < 0.09; };
      const seen = new Map();
      pageData.forEach(pg=>{ const keys = new Set(); pg.cols.forEach(c=>c.lines.forEach(l=>{ if(edge(pg,l)) keys.add(norm(l)); })); keys.forEach(k=>seen.set(k,(seen.get(k)||0)+1)); });
      const need = Math.max(3, Math.ceil(pageData.length*0.5));
      pageData.forEach(pg=>pg.cols.forEach(c=>{
        c.lines = c.lines.filter(l=>{ if(edge(pg,l) && seen.get(norm(l)) >= need){ removedHF++; return false; } return true; });
      }));
    }
    /* body font size = the most common size by character count */
    const sizeChars = {};
    pageData.forEach(pg=>pg.cols.forEach(c=>c.lines.forEach(l=>{ const k = Math.round(l.fs*2)/2; sizeChars[k] = (sizeChars[k]||0) + l.text.length; })));
    const sizeKeys = Object.keys(sizeChars).sort((x,y)=>sizeChars[y]-sizeChars[x]);
    const bodyFs = sizeKeys.length ? +sizeKeys[0] : 11;
    /* pass 3: paragraphs -> Word XML */
    let docxBodyXml = '', nParas = 0, nHeads = 0, scanned = 0;
    pageData.forEach((pg, idx)=>{
      const paras = p2wParas(pg, bodyFs, preserveLines);
      let pb = withPageBreaks && idx > 0;
      if(!paras.length){
        scanned++;
        docxBodyXml += p2wParaXml({text:'[Page ' + (idx+1) + ': no selectable text — scanned page. Run the OCR tool first.]', fs:bodyFs, level:0, list:false, center:false}, pb);
        return;
      }
      paras.forEach(p=>{ docxBodyXml += p2wParaXml(p, pb); pb = false; nParas++; if(p.level) nHeads++; });
    });
    const sectW = Math.min(31680, Math.max(144, Math.round(pageData[0].W*20))), sectH = Math.min(31680, Math.max(144, Math.round(pageData[0].H*20))), sectM = Math.min(1440, Math.round(sectW*0.1));

    setStatus('pdf2word-status', 'Packaging Microsoft Word (.docx) document…');
    const zip = new JSZip();
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '</Types>');

    zip.folder('_rels').file('.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>');

    const wordFolder = zip.folder('word');
    wordFolder.folder('_rels').file('document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>');

    wordFolder.file('styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/><w:color w:val="1E293B"/></w:rPr></w:rPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="0F172A"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:color w:val="0F172A"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:color w:val="1E293B"/></w:rPr></w:style>' +
      '</w:styles>');

    wordFolder.file('document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      docxBodyXml +
      '<w:sectPr><w:pgSz w:w="' + sectW + '" w:h="' + sectH + '"/><w:pgMar w:top="' + sectM + '" w:right="' + sectM + '" w:bottom="' + sectM + '" w:left="' + sectM + '"/></w:sectPr></w:body></w:document>');

    const docxBlob = await zip.generateAsync({type:'blob', mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
    const base = curFile.name.replace(/\.pdf$/i,'');
    setStatus('pdf2word-status', 'Done — ' + pageData.length + ' page(s), ' + nParas + ' paragraph(s), ' + nHeads + ' heading(s)' +
      (removedHF ? ' · removed ' + removedHF + ' repeating header/footer line(s)' : '') +
      (scanned ? ' · ' + scanned + ' scanned page(s) had no text — run OCR first' : '') + '.', scanned === pageData.length ? '' : 'ok');
    download(docxBlob, base + '.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'pdf2word-status');
  } catch(err){
    if(err && err.name === 'CancelError') throw err;
    setStatus('pdf2word-status', 'Error: ' + friendlyError(err), 'err');
  } finally {
    try{ if(pdf) pdf.destroy(); }catch(_){}
    prog.style.display = 'none';
  }
});


})();
