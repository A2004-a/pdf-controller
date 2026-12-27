'use strict';
const fs = require('node:fs');
const path = require('node:path');

function decodeEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function loadHiddenIds(rootDir) {
  try {
    const src = fs.readFileSync(path.join(rootDir, 'js', 'core', 'hidden-tools.js'), 'utf8');
    const m = src.match(/\[([^\]]+)\]\.forEach/);
    if (!m) return new Set();
    const ids = [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map(x => x[1]);
    return new Set(ids);
  } catch (_) {
    return new Set();
  }
}

function buildCatalog(rootDir) {
  const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const hiddenIds = loadHiddenIds(rootDir);

  // Extract tab metadata (including data-category)
  const tabs = new Map();
  const btnRe = /<button\b([^>]*)>([\s\S]*?)<\/button>/g;
  let m;
  while ((m = btnRe.exec(html))) {
    const attrs = m[1];
    const panel = (attrs.match(/data-panel="([^"]+)"/) || [])[1];
    if (!panel) continue;
    tabs.set(panel, {
      tabId: (attrs.match(/\bid="([^"]+)"/) || [])[1] || `tab-${panel}`,
      catKey: (attrs.match(/data-category="([^"]+)"/) || [])[1] || '',
      label: decodeEntities(m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
    });
  }

  // Extract category display titles from tabs-group.js G table
  const catNames = {};
  try {
    const tg = fs.readFileSync(path.join(rootDir, 'js', 'ui', 'tabs-group.js'), 'utf8');
    const re = /\[\s*'([a-z0-9_-]+)'\s*,\s*'[^']*'\s*,\s*'([^']+)'/gi;
    while ((m = re.exec(tg))) {
      catNames[m[1]] = m[2];
    }
  } catch (_) {}

  // Extract panels and their file inputs / primary buttons / status IDs
  const starts = [];
  const openRe = /<(section|div)\b([^>]*\bclass="[^"]*\bpanel\b[^"]*"[^>]*)>/g;
  while ((m = openRe.exec(html))) {
    const id = (m[2].match(/\bid="([^"]+)"/) || [])[1];
    if (id) starts.push({ id, tag: m[1], start: m.index, bodyStart: m.index + m[0].length });
  }

  const tools = [];
  for (let i = 0; i < starts.length; i++) {
    const cur = starts[i];
    let end = i + 1 < starts.length ? starts[i + 1].start : html.length;
    if (cur.tag === 'section') {
      const closeIdx = html.indexOf('</section>', cur.bodyStart);
      if (closeIdx > cur.bodyStart && closeIdx < end) end = closeIdx;
    }
    const footIdx = html.indexOf('<footer', cur.bodyStart);
    if (footIdx > cur.bodyStart && footIdx < end) end = footIdx;
    const slice = html.slice(cur.bodyStart, end);
    const fileInputs = [...slice.matchAll(/<input\b[^>]*type="file"[^>]*>/g)].map(x => {
      const a = x[0];
      return {
        id: (a.match(/\bid="([^"]+)"/) || [])[1] || '',
        accept: (a.match(/\baccept="([^"]+)"/) || [])[1] || '',
        multiple: /\bmultiple\b/.test(a)
      };
    });
    const btns = [...slice.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
      .map(x => ({
        id: (x[1].match(/\bid="([^"]+)"/) || [])[1] || '',
        text: decodeEntities(x[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
      }))
      .filter(b => b.id);
    const goBtn = btns.find(b => b.id.endsWith('-go')) || btns.find(b => /download|convert|apply|save|merge|split|compress|compare|search|extract/i.test(b.text)) || btns[0] || null;
    const statusId = ((slice.match(/\bid="([^"]*-status)"/) || [])[1]) || '';
    const tab = tabs.get(cur.id) || { tabId: `tab-${cur.id}`, catKey: '', label: cur.id };
    tools.push({
      id: cur.id,
      tabId: tab.tabId,
      label: tab.label,
      category: catNames[tab.catKey] || tab.catKey || 'General',
      categoryKey: tab.catKey || 'general',
      hidden: hiddenIds.has(cur.id),
      fileInputs,
      primaryAction: goBtn ? goBtn.id : '',
      statusId
    });
  }
  return tools;
}

// Verified panel presets for high-level MCP actions
const PANEL_DEFAULTS = {
  merge: { fileInput: 'merge-input', action: 'merge-go', statusId: 'merge-status', expectsDownload: true },
  split: { fileInput: 'split-input', action: 'split-go', statusId: 'split-status', expectsDownload: true },
  rmpages: { fileInput: 'rmpages-input', action: 'rmpages-go', statusId: 'rmpages-status', expectsDownload: true },
  expages: { fileInput: 'expages-input', action: 'expages-go', statusId: 'expages-status', expectsDownload: true },
  organize: { fileInput: 'organize-input', action: 'organize-go', statusId: 'organize-status', expectsDownload: true },
  rotate: { fileInput: 'rotate-input', action: 'rotate-go', statusId: 'rotate-status', expectsDownload: true },
  nup: { fileInput: 'nup-input', action: 'nup-go', statusId: 'nup-status', expectsDownload: true },
  resize: { fileInput: 'resize-input', action: 'resize-go', statusId: 'resize-status', expectsDownload: true },
  crop: { fileInput: 'crop-input', action: 'crop-go', statusId: 'crop-status', expectsDownload: true },
  compress: { fileInput: 'compress-input', action: 'compress-go', statusId: 'compress-status', expectsDownload: true },
  repair: { fileInput: 'rp-input', action: 'rp-go', statusId: 'rp-status', expectsDownload: true },
  watermark: { fileInput: 'watermark-input', action: 'watermark-go', statusId: 'watermark-status', expectsDownload: true },
  protect: { fileInput: 'protect-input', action: 'protect-go', statusId: 'protect-status', expectsDownload: true },
  unlock: { fileInput: 'ul-input', action: 'ul-go', statusId: 'ul-status', expectsDownload: true },
  pagenum: { fileInput: 'pagenum-input', action: 'pagenum-go', statusId: 'pagenum-status', expectsDownload: true },
  hf: { fileInput: 'hf-input', action: 'hf-go', statusId: 'hf-status', expectsDownload: true },
  metadata: { fileInput: 'metadata-input', action: 'metadata-go', statusId: 'metadata-status', expectsDownload: true },
  clean: { fileInput: 'cl-input', action: 'cl-go', statusId: 'cl-status', expectsDownload: true },
  bookmarks: { fileInput: 'bm-input', action: 'bm-go', statusId: 'bm-status', expectsDownload: true },
  'extract-text': { fileInput: 'extract-text-input', action: 'extract-text-go', statusId: 'extract-text-status', expectsDownload: true },
  'extract-images': { fileInput: 'extract-images-input', action: 'extract-images-go', statusId: 'extract-images-status', expectsDownload: true },
  pdf2md: { fileInput: 'md-input', action: 'md-go', statusId: 'md-status', expectsDownload: true },
  pdf2word: { fileInput: 'pdf2word-input', action: 'pdf2word-go', statusId: 'pdf2word-status', expectsDownload: true },
  pdf2office: { fileInput: 'po-input', action: 'po-go', statusId: 'po-status', expectsDownload: true },
  pdf2png: { fileInput: 'pdf2png-input', action: 'pdf2png-go', statusId: 'pdf2png-status', expectsDownload: true },
  png2pdf: { fileInput: 'png2pdf-input', action: 'png2pdf-go', statusId: 'png2pdf-status', expectsDownload: true },
  txt2pdf: { fileInput: 'txt2pdf-input', action: 'txt2pdf-go', statusId: 'txt2pdf-status', expectsDownload: true },
  html2pdf: { fileInput: 'h2p-input', action: 'h2p-go', statusId: 'h2p-status', expectsDownload: true },
  word2pdf: { fileInput: 'word2pdf-input', action: 'word2pdf-go', statusId: 'word2pdf-status', expectsDownload: true },
  ppt2pdf: { fileInput: 'ppt2pdf-input', action: 'ppt2pdf-go', statusId: 'ppt2pdf-status', expectsDownload: true },
  xls2pdf: { fileInput: 'xls2pdf-input', action: 'xls2pdf-go', statusId: 'xls2pdf-status', expectsDownload: true },
  access: { fileInput: 'access-input', action: 'access-go', statusId: 'access-status', expectsDownload: true },
  pdfa: { fileInput: 'pdfa-input', action: 'pdfa-go', statusId: 'pdfa-status', expectsDownload: true },
  pdfstd: { fileInput: 'std-input', action: 'std-go', statusId: 'std-status', expectsDownload: true },
  compare: { fileInput: 'compare-input-a', action: 'compare-go', statusId: 'compare-status', expectsDownload: false },
  comments: { fileInput: 'cm-input', action: 'cm-list', statusId: 'cm-status', expectsDownload: false },
  searchidx: { fileInput: 'ix-input', action: 'ix-search', statusId: 'ix-status', expectsDownload: false },
  attach: { fileInput: 'at-input', action: 'at-save', statusId: 'at-status', expectsDownload: true },
  bgov: { fileInput: 'bgov-input', action: 'bgov-go', statusId: 'bgov-status', expectsDownload: true },
  stamp: { fileInput: 'stamp-input', action: 'stamp-go', statusId: 'stamp-status', expectsDownload: true },
  measure: { fileInput: 'measure-input', action: 'measure-go', statusId: 'measure-status', expectsDownload: true },
  prodprep: { fileInput: 'pp-input', action: 'pp-go', statusId: 'pp-status', expectsDownload: true },
  pjs: { fileInput: 'pjs-input', action: 'pjs-go', statusId: 'pjs-status', expectsDownload: true },
  editpdf: { fileInput: 'editpdf-input', action: 'editpdf-go', statusId: 'editpdf-status', expectsDownload: true },
  forms: { fileInput: 'forms-input', action: 'forms-go', statusId: 'forms-status', expectsDownload: true },
  summ: { fileInput: 'summ-input', action: 'summ-go', statusId: 'summ-status', expectsDownload: false },
  askpdf: { fileInput: 'ask-input', action: 'ask-send', statusId: 'ask-status', expectsDownload: false },
  trans: { fileInput: 'trans-input', action: 'trans-go', statusId: 'trans-status', expectsDownload: true },
  scan: { fileInput: 'sc-gal-input', action: 'sc-go', statusId: 'sc-status', expectsDownload: true },
  annotate: { fileInput: 'an-input', action: 'an-go', statusId: 'an-status', expectsDownload: true },
  fillform: { fileInput: 'ff-input', action: 'ff-go', statusId: 'ff-status', expectsDownload: true },
  mytools: { fileInput: 'mt-input', action: 'mt-go', statusId: 'mt-status', expectsDownload: true },
  workflow: { fileInput: 'wf-input', action: 'wf-go', statusId: 'wf-status', expectsDownload: true },
  ocr: { fileInput: 'ocr-input', action: 'ocr-go', statusId: 'ocr-status', expectsDownload: true },
  redact: { fileInput: 'redact-input', action: 'redact-go', statusId: 'redact-status', expectsDownload: true }
};

module.exports = { buildCatalog, PANEL_DEFAULTS };
