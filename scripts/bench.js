#!/usr/bin/env node
'use strict';
// Measures the desktop app: startup, opening a large PDF, scrolling, editing and saving. Usage: node scripts/bench.js [pages]
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), R = path.join(__dirname, '..');
const PDFLib = require(R + '/js/vendor/pdf-lib.min.js'), { openApp } = require(R + '/mcp/app-session.js');
(async () => {
  const N = Number(process.argv[2]) || 1000, f = path.join(os.tmpdir(), 'pdfc-bench-' + process.pid + '.pdf'), d = await PDFLib.PDFDocument.create(), h = await d.embedFont('Helvetica');
  for (let i = 1; i <= N; i++) { const p = d.addPage([612, 792]); for (let k = 0; k < 45; k++) p.drawText('Page ' + i + ' line ' + k + ': the quick brown fox jumps over the lazy dog and runs to the river', { x: 50, y: 750 - k * 15, size: 10, font: h }); }
  fs.writeFileSync(f, await d.save()); const out = [], row = (n, v) => { out.push([n, v]); console.log(n.padEnd(44) + v); };
  let s; try {
    let t = Date.now(); s = await openApp({}); row('App start to ready', Date.now() - t + ' ms');
    const nav = await s.eval('(()=>{const n=performance.getEntriesByType("navigation")[0];return [n.domContentLoadedEventEnd,n.loadEventEnd].map(Math.round)})()'); row('  page DOM ready / loaded', nav.join(' / ') + ' ms');
    const api = async (fn, a) => { const t0 = Date.now(), r = await s.eval(`Studio.apiCall(${JSON.stringify(fn)},${JSON.stringify([a])})`, 120000); if (r.ok === false) throw new Error(r.error); return [Date.now() - t0, r.result]; };
    await s.send('Host.approve', { path: f });
    const first = s.eval(`new Promise(r=>{const t=performance.now(),k=()=>{const v=window.Studio.view.live;if(v&&[...v.values()].some(l=>l.el.classList.contains('ready')))r(Math.round(performance.now()-t));else setTimeout(k,5)};k()})`, 60000);
    const o = await api('open', { path: f }); row(`Open ${N} pages (${(fs.statSync(f).size / 1e6).toFixed(1)} MB), first page visible`, await first + ' ms'); row('  all page sizes known', o[0] + ' ms');
    const sc = await s.eval(`(async()=>{const c=document.querySelector('.st-canvas'),fr=[];let last=performance.now();for(let i=0;i<120;i++){c.scrollTop+=260;const a=performance.now();Studio.view.sync();fr.push(performance.now()-a);await new Promise(r=>setTimeout(r,4));}fr.sort((a,b)=>a-b);return [fr[60],fr[113],fr[119]].map(x=>x.toFixed(1))})()`, 60000); row('Scroll work per step, median / 95% / worst', sc.join(' / ') + ' ms');
    row('Jump to the last page, drawn', await s.eval(`new Promise(r=>{const t=performance.now();Studio.view.goto(1e9);const k=()=>{const l=[...Studio.view.live.values()].find(l=>l.i===${N - 1});if(l&&l.el.classList.contains('ready'))r(Math.round(performance.now()-t));else setTimeout(k,5)};k()})`, 30000) + ' ms');
    row('Search all pages', (await api('search', { query: 'river', limit: 1 }))[0] + ' ms'); row('Add a highlight', (await api('add', { type: 'rect', page: 1, x: 10, y: 10, width: 50, height: 20 }))[0] + ' ms');
    row('Replace text on every page', (await api('replaceText', { find: 'line 3:', replace: 'row 3:' }))[0] + ' ms'); row('Build the file for saving', (await api('exportData', {}))[0] + ' ms');
    row('DOM elements', String(await s.eval('document.getElementsByTagName("*").length')));
  } finally { if (s) await s.close(); fs.rmSync(f, { force: true }); }
})().catch(e => { console.error(e.message); process.exit(1); });
