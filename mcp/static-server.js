'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
};

const BLOCKED_TOP = new Set(['mcp', 'scripts', 'desktop', 'mobile', 'build', '.github', '.codex', '.git', 'node_modules', '_site', '.mcp.json', 'opencode.json', 'package.json', 'package-lock.json']);

function startStaticServer(rootDir) {
  const root = path.resolve(rootDir);
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405, { 'Content-Type': 'text/plain' });
          res.end('Method Not Allowed');
          return;
        }
        const url = new URL(req.url || '/', 'http://127.0.0.1');
        let rel;
        try { rel = decodeURIComponent(url.pathname); }
        catch (_) { res.writeHead(400); res.end('Bad Request'); return; }
        if (rel === '/' || rel === '') rel = '/index.html';
        // Reject null bytes and hidden path segments
        if (rel.includes('\0') || rel.split('/').some(seg => seg.startsWith('.') && seg !== '')) {
          res.writeHead(403); res.end('Forbidden'); return;
        }
        const cleaned = rel.replace(/^\/+/, '');
        const topSeg = cleaned.split('/')[0];
        if (BLOCKED_TOP.has(topSeg)) {
          res.writeHead(403); res.end('Forbidden'); return;
        }
        const target = path.resolve(root, cleaned);
        if (target !== root && !target.startsWith(root + path.sep)) {
          res.writeHead(403); res.end('Forbidden'); return;
        }
        fs.stat(target, (err, st) => {
          if (err || !st.isFile()) {
            res.writeHead(404); res.end('Not Found'); return;
          }
          const ext = path.extname(target).toLowerCase();
          res.writeHead(200, {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            'Content-Length': st.size,
            'Cache-Control': 'no-cache',
            'X-Content-Type-Options': 'nosniff'
          });
          if (req.method === 'HEAD') { res.end(); return; }
          fs.createReadStream(target).pipe(res);
        });
      } catch (err) {
        res.writeHead(500);
        res.end('Internal Error');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        port: addr.port,
        url: `http://127.0.0.1:${addr.port}/`,
        close: () => new Promise(r => server.close(() => r()))
      });
    });
  });
}

module.exports = { startStaticServer };
