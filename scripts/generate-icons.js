#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { launchBrowser } = require('../mcp/cdp');

const OUT_DIR = path.resolve(__dirname, '..', 'build', 'assets');
const LOGO = fs.readFileSync(path.resolve(__dirname, '..', 'js', 'core', 'logo.js'), 'utf8');
const SIZES = [16, 32, 48, 64, 128, 180, 192, 256, 512, 1024];
const ICO_SIZES = [16, 32, 48, 64, 128, 256];

function buildIco(entries) {
  // Multi-resolution ICO with PNG-compressed images (supported by Vista+, Electron, Windows 10/11)
  const count = entries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: ICO
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;
  for (const { size, png } of entries) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0); // width (0 means 256)
    e.writeUInt8(size >= 256 ? 0 : size, 1); // height
    e.writeUInt8(0, 2); // palette count
    e.writeUInt8(0, 3); // reserved
    e.writeUInt16LE(1, 4); // color planes
    e.writeUInt16LE(32, 6); // bits per pixel
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    dirEntries.push(e);
    offset += png.length;
  }
  return Buffer.concat([header, ...dirEntries, ...entries.map(x => x.png)]);
}

async function renderIconPngs() {
  const session = await launchBrowser({ headless: true });
  try {
    const results = await session.eval(`(async () => {
      ${LOGO}
      const png = c => c.toDataURL('image/png').split(',')[1], out = { sizes: {}, androidBg: png(AppLogo.draw(512, 0, true)) };
      // macOS expects an empty edge around the 1024 px icon; the others use the space
      for (const s of ${JSON.stringify(SIZES)}) out.sizes[s] = png(AppLogo.draw(s, s === 1024 ? 100 / 1024 : s <= 32 ? 0 : 0.03));
      return out;
    })()`);
    return results;
  } finally {
    await session.close();
  }
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const data = await renderIconPngs();
  const icoEntries = [];
  for (const s of SIZES) {
    const buf = Buffer.from(data.sizes[s], 'base64');
    const fname = s === 1024 ? 'icon.png' : `icon-${s}.png`;
    fs.writeFileSync(path.join(OUT_DIR, fname), buf);
    if (ICO_SIZES.includes(s)) icoEntries.push({ size: s, png: buf });
  }
  fs.writeFileSync(path.join(OUT_DIR, 'icon.ico'), buildIco(icoEntries));
  fs.writeFileSync(path.join(OUT_DIR, 'icon-android-512.png'), Buffer.from(data.androidBg, 'base64'));
  fs.writeFileSync(path.join(OUT_DIR, 'logo.svg'), require('../js/core/logo.js').svg());
  console.log('Generated icons in build/assets/:', fs.readdirSync(OUT_DIR).join(', '));
})();
