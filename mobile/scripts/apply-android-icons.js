'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ASSETS = path.resolve(__dirname, '..', '..', 'build', 'assets');
const RES = path.resolve(__dirname, '..', 'android', 'app', 'src', 'main', 'res');

if (!fs.existsSync(RES)) {
  console.log('Android res/ directory not present yet; skipping icon copy.');
  process.exit(0);
}

const mapping = [
  ['mipmap-mdpi', 'icon-48.png'],
  ['mipmap-hdpi', 'icon-64.png'],
  ['mipmap-xhdpi', 'icon-128.png'],
  ['mipmap-xxhdpi', 'icon-192.png'],
  ['mipmap-xxxhdpi', 'icon-256.png']
];

for (const [dir, srcName] of mapping) {
  const src = path.join(ASSETS, srcName);
  const dstDir = path.join(RES, dir);
  if (!fs.existsSync(src) || !fs.existsSync(dstDir)) continue;
  for (const target of ['ic_launcher.png', 'ic_launcher_round.png']) {
    fs.copyFileSync(src, path.join(dstDir, target));
  }
}

// Replace adaptive foreground if present with our full-bleed icon
const anydpi = path.join(RES, 'mipmap-anydpi-v26');
if (fs.existsSync(anydpi)) {
  for (const f of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
    const fp = path.join(anydpi, f);
    if (fs.existsSync(fp)) fs.rmSync(fp, { force: true });
  }
}

console.log('Applied PDF Controller Android launcher icons.');
