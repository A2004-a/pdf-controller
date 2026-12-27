'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.resolve(__dirname, '..', 'www');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(path.join(ROOT, 'css'), path.join(OUT, 'css'), { recursive: true });
fs.cpSync(path.join(ROOT, 'js'), path.join(OUT, 'js'), { recursive: true });
fs.copyFileSync(
  path.join(__dirname, '..', 'android-download-bridge.js'),
  path.join(OUT, 'js', 'android-download-bridge.js')
);

// Android's packager unpacks .gz files and drops the ending, so ship the OCR data unpacked (js/tools/optimize/ocr.js asks for it that way)
const ocr = path.join(OUT, 'js', 'vendor', 'tesseract', 'eng.traineddata');
fs.writeFileSync(ocr, require('node:zlib').gunzipSync(fs.readFileSync(ocr + '.gz')));
fs.rmSync(ocr + '.gz');

let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
// Inject native Android blob-download bridge only into mobile/www/index.html
const tag = '<script src="js/android-download-bridge.js"></script>\n</body>';
if (html.includes('</body>')) html = html.replace('</body>', tag);
fs.writeFileSync(path.join(OUT, 'index.html'), html, 'utf8');
console.log('Synced web bundle + Android download bridge into mobile/www/');
