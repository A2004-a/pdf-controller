'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.resolve(__dirname, '..', 'www');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(OUT, 'index.html'));
fs.cpSync(path.join(ROOT, 'css'), path.join(OUT, 'css'), { recursive: true });
fs.cpSync(path.join(ROOT, 'js'), path.join(OUT, 'js'), { recursive: true });
const iconSrc = path.join(ROOT, 'build', 'assets', 'icon-256.png');
if (fs.existsSync(iconSrc)) fs.copyFileSync(iconSrc, path.join(OUT, 'icon.png'));
console.log('Synced web bundle into desktop/www/');
