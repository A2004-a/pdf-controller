#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { launchBrowser } = require('../mcp/cdp');

const OUT_DIR = path.resolve(__dirname, '..', 'build', 'assets');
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
      function draw(size, maskable) {
        const c = document.createElement('canvas');
        c.width = size; c.height = size;
        const g = c.getContext('2d');
        const r = maskable ? 0 : size * 0.22;
        const pad = maskable ? 0 : size * 0.04;
        const w = size - pad * 2;
        // Rounded gradient background matching PDF Controller brand mark
        g.save();
        g.beginPath();
        g.moveTo(pad + r, pad);
        g.arcTo(pad + w, pad, pad + w, pad + w, r);
        g.arcTo(pad + w, pad + w, pad, pad + w, r);
        g.arcTo(pad, pad + w, pad, pad, r);
        g.arcTo(pad, pad, pad + w, pad, r);
        g.closePath();
        g.clip();
        const grad = g.createLinearGradient(0, 0, size, size);
        grad.addColorStop(0, '#0b7a75');
        grad.addColorStop(1, '#2a5db0');
        g.fillStyle = grad;
        g.fillRect(0, 0, size, size);
        // Subtle inner highlight
        const hi = g.createRadialGradient(size * 0.25, size * 0.2, 0, size * 0.25, size * 0.2, size * 0.7);
        hi.addColorStop(0, 'rgba(255,255,255,0.22)');
        hi.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = hi;
        g.fillRect(0, 0, size, size);
        g.restore();

        // White folded document glyph
        const sc = maskable ? 0.82 : 1.0;
        const ox = size * 0.5, oy = size * 0.5;
        g.save();
        g.translate(ox, oy);
        g.scale(sc, sc);
        g.translate(-size * 0.5, -size * 0.5);

        const dx = size * 0.28, dy = size * 0.20, dw = size * 0.44, dh = size * 0.60, fold = size * 0.15, rr = size * 0.04;
        g.fillStyle = '#ffffff';
        g.shadowColor = 'rgba(0,0,0,0.18)';
        g.shadowBlur = size * 0.04;
        g.shadowOffsetY = size * 0.015;
        g.beginPath();
        g.moveTo(dx + rr, dy);
        g.lineTo(dx + dw - fold, dy);
        g.lineTo(dx + dw, dy + fold);
        g.lineTo(dx + dw, dy + dh - rr);
        g.quadraticCurveTo(dx + dw, dy + dh, dx + dw - rr, dy + dh);
        g.lineTo(dx + rr, dy + dh);
        g.quadraticCurveTo(dx, dy + dh, dx, dy + dh - rr);
        g.lineTo(dx, dy + rr);
        g.quadraticCurveTo(dx, dy, dx + rr, dy);
        g.closePath();
        g.fill();

        // Folded corner tint
        g.shadowColor = 'transparent';
        g.fillStyle = '#d8efec';
        g.beginPath();
        g.moveTo(dx + dw - fold, dy);
        g.lineTo(dx + dw - fold, dy + fold);
        g.lineTo(dx + dw, dy + fold);
        g.closePath();
        g.fill();

        // Clean teal document lines
        g.fillStyle = '#0b7a75';
        const lx = dx + size * 0.08, lh = Math.max(2, size * 0.042), lrad = lh / 2;
        const bars = [
          [dy + dh * 0.46, dw * 0.64],
          [dy + dh * 0.60, dw * 0.64],
          [dy + dh * 0.74, dw * 0.42]
        ];
        for (const [by, bw] of bars) {
          g.beginPath();
          g.moveTo(lx + lrad, by);
          g.arcTo(lx + bw, by, lx + bw, by + lh, lrad);
          g.arcTo(lx + bw, by + lh, lx, by + lh, lrad);
          g.arcTo(lx, by + lh, lx, by, lrad);
          g.arcTo(lx, by, lx + bw, by, lrad);
          g.closePath();
          g.fill();
        }
        g.restore();
        return c.toDataURL('image/png').split(',')[1];
      }
      const out = { sizes: {}, androidBg: draw(512, true) };
      for (const s of ${JSON.stringify(SIZES)}) out.sizes[s] = draw(s, false);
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
  console.log('Generated icons in build/assets/:', fs.readdirSync(OUT_DIR).join(', '));
})();
