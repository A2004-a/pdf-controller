'use strict';
const path = require('node:path'), fs = require('node:fs');
const R = path.join(__dirname, '..');
const PDFLib = require(R + '/js/vendor/pdf-lib.min.js');
const fontkit = require(R + '/js/vendor/fontkit.umd.min.js');
global.window = global.window || {};
require(R + '/js/data/liberation-fonts.js');
const Content = require(R + '/js/editor/content.js');
const FONTS = global.window.__LF_DATA;
const engine = require(R + '/js/editor/engine.js')(PDFLib, fontkit, Content, FONTS);
let pdfjs;
function getPdfjs() {
  if (pdfjs) return pdfjs;
  const w = global.window; delete global.window;
  pdfjs = require(R + '/js/vendor/pdfjs/pdf.min.js');
  pdfjs.GlobalWorkerOptions.workerSrc = R + '/js/vendor/pdfjs/pdf.worker.min.js';
  global.window = w; return pdfjs;
}
async function textOf(bytes, pageNo) {
  const doc = await getPdfjs().getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, verbosity: 0, standardFontDataUrl: R + '/js/vendor/pdfjs/standard_fonts/' }).promise;
  const out = [];
  for (let i = 1; i <= doc.numPages; i++) { const p = await doc.getPage(i); out.push((await p.getTextContent()).items.map(t => t.str + (t.hasEOL ? '\n' : '')).join('')); }
  await doc.destroy(); return pageNo == null ? out : out[pageNo];
}
/* every decoded byte in the file, so tests can prove removed text is really gone */
async function allBytes(bytes) {
  const d = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false }); let s = '';
  for (const [, o] of d.context.enumerateIndirectObjects()) { s += o instanceof PDFLib.PDFRawStream ? o.dict.toString() + (/DCT/.test(o.dict.toString()) ? '' : Buffer.from(PDFLib.decodePDFRawStream(o).decode()).toString('latin1')) : o.toString(); s += '\n'; }
  return s;
}
const input = (bytes, n, extra) => ({ sources: { m: bytes }, main: 'm', pages: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, src: 'm', index: i, rot: 0 })), objects: {}, ...extra });
module.exports = { R, PDFLib, fontkit, FONTS, engine, textOf, allBytes, input, fs };
