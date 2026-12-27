'use strict';
// Drives the doc_* tools through the real MCP server, first with the hidden app, then with the live window.
const { test, before, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), net = require('node:net');
const { spawn } = require('node:child_process');
const { R, PDFLib, textOf, allBytes } = require('./helpers');
const { findApp } = require(R + '/mcp/app-session.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-')), src = path.join(dir, 'in.pdf'), two = path.join(dir, 'two.pdf');
function client(env) {
  const p = spawn(process.execPath, [R + '/mcp/server.js'], { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, ...env } }), wait = new Map(); let n = 0, buf = '';
  p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (wait.has(m.id)) { wait.get(m.id)(m.result || m.error); wait.delete(m.id); } } });
  const rpc = (method, params) => new Promise(r => { wait.set(++n, r); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); });
  return { rpc, end: () => p.stdin.end(), call: async (name, args = {}) => { const r = await rpc('tools/call', { name, arguments: args }), t = r.content.find(c => c.type === 'text'); const v = JSON.parse(t.text); if (r.isError && v.error && !v.results) throw new Error(v.error); v.$img = r.content.filter(c => c.type === 'image').length; return v; } };
}
let c;
before(async () => {
  const mk = async n => { const d = await PDFLib.PDFDocument.create(), f = await d.embedFont('Helvetica'); for (let i = 1; i <= n; i++) { const p = d.addPage([612, 792]); p.drawText('Contract ' + i + ' for Alpha Ltd', { x: 60, y: 700, size: 20, font: f }); p.drawText('Mail jane@example.com, card 4111 1111 1111 1111, SSN 123-45-6789', { x: 60, y: 660, size: 12, font: f }); } const F = d.getForm(), t = F.createTextField('name'); t.addToPage(d.getPage(0), { x: 60, y: 500, width: 200, height: 22 }); return d.save(); };
  fs.writeFileSync(src, await mk(3)); fs.writeFileSync(two, await mk(1)); c = client({ PDFC_ENGINE: 'app' });
});
after(() => { c.end(); setTimeout(() => fs.rmSync(dir, { recursive: true, force: true }), 300).unref(); });

test('open, read, search', async () => {
  const o = await c.call('doc_open', { path: src }); assert.equal(o.pageCount, 3); assert.match(JSON.stringify(await c.call('doc_read_text', { pages: '2' })), /Contract 2 for Alpha/);
  const s = await c.call('doc_search', { query: 'alpha' }); assert.equal((s.matches || s.results || s).length, 3);
});
test('replace text, add items, form, metadata, picture', async () => {
  assert.equal((await c.call('doc_replace_text', { find: 'Alpha Ltd', replace: 'Beta Inc' })).replaced, 3);
  const a = await c.call('doc_add', { items: [{ type: 'highlight', find: 'Contract 1' }, { type: 'text', page: 1, x: 60, y: 350, text: 'Reviewed', size: 14 }] }); assert.equal(a.added.length, 2);
  await c.call('doc_update_item', { id: a.added[1].id, x: 100, text: 'Reviewed twice' }); await c.call('doc_form', { values: { name: 'Ada' } }); await c.call('doc_metadata', { title: 'My title' });
  assert.equal((await c.call('doc_view_page', { page: 1, width: 500 })).$img, 1);
});
test('redaction by preset really removes the data', async () => {
  const r = await c.call('doc_redact', { presets: ['email', 'credit_card', 'us_ssn', 'iban'] }); assert.equal(r.marked, 9); assert.deepEqual(r.notFound, ['iban']);
  const s = await c.call('doc_save'); assert.equal(path.basename(s.saved), 'in-edited.pdf'); assert.equal(s.redactionsApplied, 9);
  const b = fs.readFileSync(s.saved), all = await allBytes(b), t = (await textOf(b)).join('\n'); for (const x of ['jane@', '4111', '123-45']) { assert.ok(!all.includes(x), x); assert.ok(!t.includes(x), x); }
  assert.match(t, /Contract 1 for Beta Inc/); assert.match(t, /Mail/); assert.equal((await PDFLib.PDFDocument.load(b)).getTitle(), 'My title');
});
test('batch: pages, insert, undo; stops at the first error', async () => {
  await c.call('doc_open', { path: src });
  const r = await c.call('doc_batch', { steps: [{ tool: 'doc_pages', args: { action: 'delete', pages: '3' } }, { tool: 'doc_insert_pdf', args: { path: two, at: 1 } }, { tool: 'doc_pages', args: { action: 'rotate', pages: '1', degrees: 90 } }, { tool: 'doc_info' }] }); assert.equal(r.ok, true); assert.equal(r.results[3].result.pageCount, 3); assert.equal(r.results[3].result.pages[0].width, 792);
  await c.call('doc_undo', { steps: 3 }); const i = await c.call('doc_info'); assert.equal(i.pageCount, 3); assert.equal(i.pages[0].width, 612);
  const e = await c.call('doc_batch', { steps: [{ tool: 'doc_info' }, { tool: 'doc_pages', args: { action: 'delete', pages: '99' } }, { tool: 'doc_undo' }] }); assert.equal(e.ok, false); assert.equal(e.failedStep, 2);
});
test('safety: never overwrites silently, never drops unsaved work, clear errors', async () => {
  await assert.rejects(c.call('doc_save', { path: two }), /already exists/); await assert.rejects(c.call('doc_open', { path: path.join(dir, 'none.pdf') }), /does not exist/);
  await c.call('doc_add', { type: 'text', page: 1, x: 10, y: 10, text: 'x' }); await assert.rejects(c.call('doc_close'), /unsaved/i); await c.call('doc_close', { discard: true });
  await assert.rejects(c.call('doc_batch', { steps: [{ tool: 'app_eval_js' }] }), /unknown tool/);
});
test('live window: assistant works in the running app; socket is private', { skip: process.platform === 'win32' || process.env.PDFC_SKIP_LIVE === '1' }, async () => {
  const data = path.join(dir, 'u'), sock = path.join(dir, 'l.sock'); fs.mkdirSync(data); fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ mcp: true, bounds: { width: 1200, height: 800 } }));
  const a = findApp(), env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; const p = spawn(a.exe, [...a.args, '--user-data-dir=' + data, '--mcp-socket=' + sock], { stdio: 'ignore', env });
  try {
    for (let i = 0; i < 100 && !fs.existsSync(sock); i++) await new Promise(r => setTimeout(r, 100)); assert.equal(fs.statSync(sock).mode & 0o777, 0o600);
    const l = client({ PDFC_LIVE: '1', PDFC_LIVE_SOCKET: sock }); await l.call('app_launch', { live: true }); assert.equal((await l.call('doc_open', { path: two })).pageCount, 1);
    await l.call('doc_replace_text', { find: 'Alpha', replace: 'Live' }); assert.equal((await l.call('doc_status')).open[0].unsaved, true); await l.call('doc_undo');
    l.end(); await new Promise(r => setTimeout(r, 400)); assert.equal(p.exitCode, null, 'the app stays open when the assistant leaves');
    await new Promise((res, rej) => { const s = net.connect(sock, () => { s.write('{"id":1,"method":"Target.getTargets"}\n'); }); s.once('data', d => { s.destroy(); /not available/.test(d) ? res() : rej(new Error(String(d))); }); });
  } finally { p.kill(); }
});
test('one batch: open, edit, number, look, save and lock', async () => {
  const d = await PDFLib.PDFDocument.create(), ft = await d.embedFont('Helvetica'), sizes = [[612, 792], [792, 612], [300, 400], [612, 792]]; sizes.forEach((s, i) => { const p = d.addPage(s); p.drawText('Alpha ' + i + ' a@b.com', { x: 40, y: 200, size: 12, font: ft }); if (i === 3) p.setRotation(PDFLib.degrees(90)); });
  const inp = path.join(dir, 'b.pdf'), out = path.join(dir, 'b-out.pdf'), lock = path.join(dir, 'b-lock.pdf'); fs.writeFileSync(inp, await d.save());
  const r = await c.call('doc_batch', { steps: [{ tool: 'doc_open', args: { path: inp } }, { tool: 'doc_replace_text', args: { find: 'Alpha', replace: 'Beta' } }, { tool: 'doc_redact', args: { presets: ['email'] } }, { tool: 'doc_page_numbers', args: { format: 'Page {page} of {total}', position: 'bottom-right' } }, { tool: 'doc_list_items', args: {} }, { tool: 'doc_view_page', args: { page: 4 } }, { tool: 'doc_save', args: { path: out } }, { tool: 'doc_save', args: { path: lock, password: 'k-99' } }] });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 400)); const v = r.results.map(x => x.result); assert.equal(v[3].last, 'Page 4 of 4');
  const shown = [[612, 792], [792, 612], [300, 400], [792, 612]], nums = v[4].filter(i => /^Page/.test(i.text || '')); assert.equal(nums.length, 4); nums.forEach((n, i) => { assert.ok(Math.abs(n.x + n.width - (shown[i][0] - 28)) < 3, 'right edge ' + JSON.stringify(n)); assert.ok(n.y > shown[i][1] - 60 && n.y + n.height <= shown[i][1], 'bottom ' + JSON.stringify(n)); });
  assert.equal(v[7].locked, true); assert.match(fs.readFileSync(lock, 'latin1'), /\/Encrypt/); assert.doesNotMatch(fs.readFileSync(out, 'latin1'), /\/Encrypt/);
  await assert.rejects(c.call('doc_open', { path: lock }), /locked/); await assert.rejects(c.call('doc_open', { path: lock, password: 'no' }), /did not work/); await assert.rejects(c.call('doc_insert_pdf', { path: lock }), /locked/); assert.equal((await c.call('doc_open', { path: lock, password: 'k-99' })).pageCount, 4); await c.call('doc_close', {}); await assert.rejects(c.call('doc_save', { path: lock, password: 'x' }), /already exists/); await assert.rejects(c.call('doc_save', { path: out, password: 'x', overwrite: true }), /its own path/); await assert.rejects(c.call('doc_page_numbers', { format: 'x' }), /\{page\}/);
  const t = await c.call('doc_open', { path: out }); assert.equal(t.pageCount, 4); assert.doesNotMatch(JSON.stringify(await c.call('doc_read_text', {})), /a@b\.com|Alpha/); await c.call('doc_close', { discard: true });
});
test('long documents get a short summary', async () => {
  const d = await PDFLib.PDFDocument.create(); for (let i = 0; i < 60; i++) d.addPage(i === 30 ? [300, 300] : [612, 792]); const p = path.join(dir, 'long.pdf'); fs.writeFileSync(p, await d.save()); const o = await c.call('doc_open', { path: p }); assert.deepEqual(o.pageSizes, [{ size: '612 x 792', pages: '1-30,32-60' }, { size: '300 x 300', pages: '31' }]); await c.call('doc_close', { discard: true });
});
test('redaction also removes edited text and items that were under it', async () => {
  const d = await PDFLib.PDFDocument.create(), ft = await d.embedFont('Helvetica'); d.addPage([612, 792]).drawText('Alpha one a@b.com end', { x: 40, y: 600, size: 12, font: ft }); const inp = path.join(dir, 'r.pdf'); fs.writeFileSync(inp, await d.save());
  const rep = { tool: 'doc_replace_text', args: { find: 'Alpha', replace: 'Beta' } }, odd = { tool: 'doc_replace_text', args: { find: 'Alpha', replace: 'Žluťoučký' } }, red = { tool: 'doc_redact', args: { presets: ['email'] } }, mark = { tool: 'doc_add', args: { type: 'highlight', find: 'a@b.com', comment: 'mail a@b.com' } }, box = { tool: 'doc_add', args: { type: 'text', page: 1, x: 100, y: 181, text: 'SECRETBOX', size: 9 } }, label = { tool: 'doc_add', args: { type: 'text', page: 1, x: 100, y: 181, text: 'LABEL', size: 9, color: '#ffffff' } };
  for (const [i, steps] of [[rep, red], [red, rep], [odd, red], [mark, box, red, label]].entries()) {
    const out = path.join(dir, 'r' + i + '.pdf'), r = await c.call('doc_batch', { steps: [{ tool: 'doc_open', args: { path: inp } }, ...steps, { tool: 'doc_save', args: { path: out } }, { tool: 'doc_close', args: { discard: true } }, { tool: 'doc_open', args: { path: out } }, { tool: 'doc_read_text', args: {} }, { tool: 'doc_list_items', args: {} }, { tool: 'doc_close', args: { discard: true } }] });
    assert.equal(r.ok, true, JSON.stringify(r).slice(0, 500)); const seen = JSON.stringify(r.results.slice(-3)) + (await allBytes(fs.readFileSync(out))), text = JSON.stringify(r.results.slice(-3, -2));
    assert.doesNotMatch(seen, /a@b\.com|SECRETBOX/, 'case ' + i); if (i === 2) assert.match(JSON.stringify(r.results), /"pagesTurnedIntoImages":\[1\]/); else { assert.match(text, /one/); assert.match(text, /end/); } if (i === 3) assert.match(seen, /LABEL/);
  }
});
test('a redaction stays on its words when the line changes, whatever the letter widths', async () => {
  const d = await PDFLib.PDFDocument.create(), ft = await d.embedFont('Helvetica'); d.addPage([612, 792]).drawText('WWWW illi jane@example.com tail illi', { x: 40, y: 600, size: 12, font: ft }); const inp = path.join(dir, 'w.pdf'); fs.writeFileSync(inp, await d.save());
  const red = { tool: 'doc_redact', args: { find: ['jane@example.com'] } }; let i = 0;
  for (const to of ['i', 'WWWWWWWWWWWWWW', '']) for (const steps of [[red, { tool: 'doc_replace_text', args: { find: 'WWWW', replace: to } }], [{ tool: 'doc_replace_text', args: { find: 'WWWW', replace: to } }, red]]) {
    const out = path.join(dir, 'w' + i++ + '.pdf'), r = await c.call('doc_batch', { steps: [{ tool: 'doc_open', args: { path: inp } }, ...steps, { tool: 'doc_save', args: { path: out } }, { tool: 'doc_close', args: { discard: true } }] }); assert.equal(r.ok, true, JSON.stringify(r).slice(0, 500));
    assert.equal((await textOf(fs.readFileSync(out))).join('').replace(/\s+/g, ' ').trim(), (to + ' illi tail illi').trim(), JSON.stringify(steps));
  }
  await c.call('doc_open', { path: inp }); await c.call('doc_redact', { find: ['jane@example.com'] }); await c.call('doc_replace_text', { find: 'WWWW', replace: 'i' }); await c.call('doc_undo', {}); assert.match(JSON.stringify(await c.call('doc_read_text', {})), /WWWW/); assert.equal((await c.call('doc_list_items', {})).length, 1); await c.call('doc_close', { discard: true });
});
test('batch that opens the document can undo; page lists may be arrays; search finds document tools', async () => {
  const r = await c.call('doc_batch', { undoOnError: true, steps: [{ tool: 'doc_open', args: { path: src } }, { tool: 'doc_read_text', args: { pages: [1, 2] } }, { tool: 'doc_replace_text', args: { find: 'Alpha', replace: 'X' } }, { tool: 'doc_replace_text', args: { find: 'nowhere', replace: 'X' } }] });
  assert.equal(r.failedStep, 4); assert.equal(r.undone, true); assert.equal(r.results[1].result.length, 2); assert.match(JSON.stringify(await c.call('doc_read_text', {})), /Alpha/); await assert.rejects(c.call('doc_read_text', { pages: [{}] }), /must be text/); await c.call('doc_close', { discard: true });
  const s = await c.call('app_search_tools', { query: 'redact highlight form field page numbers save password' }), names = s.map(x => x.call || x.id); for (const n of ['doc_redact', 'doc_page_numbers', 'protect']) assert.ok(names.includes(n), n + ' in ' + names);
});
