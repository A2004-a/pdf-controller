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

let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
// Inject native Android blob-download bridge only into mobile/www/index.html
const tag = '<script src="js/android-download-bridge.js"></script>\n</body>';
if (html.includes('</body>')) html = html.replace('</body>', tag);
fs.writeFileSync(path.join(OUT, 'index.html'), html, 'utf8');
console.log('Synced web bundle + Android download bridge into mobile/www/');
