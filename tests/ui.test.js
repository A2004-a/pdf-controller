'use strict';
// Drives the real editor window with real mouse and keyboard events. Run: node --test tests/ui.test.js
// SHOTS=<folder> also writes screenshots.
const { test, before, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { R, PDFLib, textOf } = require('./helpers');
const { openApp } = require(R + '/mcp/app-session.js');
const SHOTS = process.env.SHOTS, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfc-ui-')), file = path.join(dir, 'sample.pdf');
let s;
const ev = x => s.eval(x, 60000), wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (x, m) => { const t = Date.now(); for (;;) { const v = await ev(x); if (v) return v; if (Date.now() - t > 2500) throw new Error('Timed out: ' + (m || x)); await wait(25); } };
const shot = async n => { if (SHOTS) { await wait(250); fs.writeFileSync(path.join(SHOTS, n + '.png'), Buffer.from(await s.screenshot(), 'base64')); } };
const api = async (f, ...a) => { const r = await ev(`Studio.apiCall(${JSON.stringify(f)},${JSON.stringify(a)})`); if (!r.ok) throw new Error(f + ': ' + r.error); return r.result; };
const mouse = (type, x, y, o) => s.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
const click = async (x, y, n = 1) => { for (let i = 1; i <= n; i++) { await mouse('mousePressed', x, y, { clickCount: i }); await mouse('mouseReleased', x, y, { clickCount: i }); } };
const drag = async (a, b) => { await mouse('mousePressed', ...a); for (let i = 1; i <= 6; i++) await mouse('mouseMoved', a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6); await mouse('mouseReleased', ...b); };
const key = async (k, mod = 0, code) => { const p = { key: k, code: code || (k.length === 1 ? 'Key' + k.toUpperCase() : k), modifiers: mod, windowsVirtualKeyCode: { Enter: 13, Escape: 27, Backspace: 8, Delete: 46 }[k] || k.toUpperCase().charCodeAt(0) }; await s.send('Input.dispatchKeyEvent', { type: 'keyDown', ...p }); await s.send('Input.dispatchKeyEvent', { type: 'keyUp', ...p }); };
const type = t => s.send('Input.insertText', { text: t });
/* page point (points from the top left of page 1) to screen */
const at = (x, y) => ev(`(()=>{const l=[...Studio.view.live.values()].find(l=>l.i===0),r=l.el.getBoundingClientRect();return [r.left+${x}*Studio.view.zoom,r.top+${y}*Studio.view.zoom]})()`);
const btn = sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}),r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
const tool = async t => { await click(...await btn('#studio [data-t="' + t + '"]')); await until(`Studio.tool==='${t}'`); };
const objs = () => ev('Studio.objs(Studio.active.state.pages[0].id).map(o=>({type:o.type,id:o.id,text:o.text}))');
const META = process.platform === 'darwin' ? 4 : 2;

before(async () => {
  const d = await PDFLib.PDFDocument.create(), f = await d.embedFont('Helvetica');
  for (let i = 1; i <= 5; i++) { const p = d.addPage([612, 792]); p.drawText('Page ' + i + ' heading', { x: 60, y: 700, size: 24, font: f }); p.drawText('The invoice total is 250 dollars for client Alpha.', { x: 60, y: 660, size: 12, font: f }); }
  const F = d.getForm(), t = F.createTextField('name'); t.addToPage(d.getPage(0), { x: 60, y: 560, width: 200, height: 22 }); const c = F.createCheckBox('agree'); c.addToPage(d.getPage(0), { x: 60, y: 520, width: 16, height: 16 });
  fs.writeFileSync(file, await d.save());
  s = await openApp({ hookSource: fs.readFileSync(R + '/mcp/page-hook.js', 'utf8') });
  await s.send('Host.approve', { path: file }); await api('open', { path: file });
  await until('[...Studio.view.live.values()].some(l=>l.i===0&&l.cv&&l.cv.width>300)', 'first page to draw');
});
after(async () => { if (s) await s.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('layout: page, top bar, sidebar and inspector are visible and do not overlap', async () => {
  await shot('ui-open');
  const r = await ev(`Object.fromEntries(['.st-top','.st-tools','.st-left','.st-main','.st-right'].map(q=>{const b=document.querySelector('#studio '+q).getBoundingClientRect();return [q,[b.left,b.top,b.right,b.bottom]]}))`);
  assert.ok(r['.st-top'][3] - r['.st-top'][1] > 30); assert.ok(r['.st-main'][2] - r['.st-main'][0] > 500);
  assert.ok(r['.st-left'][2] <= r['.st-main'][0] + 1 && r['.st-main'][2] <= r['.st-right'][0] + 1);
  assert.ok(await ev(`(()=>{const r=document.querySelector('#studio .st-main').getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+200).closest('#studio')!=null})()`));
});
test('edit existing text by clicking it', async () => {
  await tool('edittext'); await until("document.querySelectorAll('#studio .ln').length>0"); await shot('ui-edittext');
  await click(...await at(100, 85)); await until("document.activeElement.classList.contains('ted')"); await key('a', META); await s.eval('document.execCommand("selectAll")'); await type('New heading'); await shot('ui-typing'); await key('Enter', META);
  await until("Studio.objs(Studio.active.state.pages[0].id).some(o=>o.type==='textedit'&&o.text==='New heading')");
});
test('add text, shape, arrow and drawing with the mouse', async () => {
  await tool('text'); await click(...await at(320, 300)); await until("document.activeElement.classList.contains('ted')"); await type('Typed note'); await key('Enter', META); await until("Studio.tool==='select'");
  await tool('rect'); await drag(await at(320, 350), await at(420, 400)); await until("Studio.tool==='select'");
  await tool('arrow'); await drag(await at(440, 350), await at(540, 400)); await until("Studio.tool==='select'");
  await tool('ink'); await drag(await at(320, 420), await at(420, 460)); await tool('select');
  assert.deepEqual((await objs()).map(o => o.type).sort(), ['arrow', 'ink', 'rect', 'text', 'textedit']);
});
test('select, move, resize, nudge, delete, undo and redo', async () => {
  await click(...await at(350, 351)); let id = await until('Studio.sel[0]'); const b0 = (await api('items')).items ? (await api('items')).items.find(o => o.id === id) : (await api('items')).find(o => o.id === id);
  await drag(await at(350, 351), await at(380, 371)); const list = async () => { const r = await api('items'); return (r.items || r).find(o => o.id === id); };
  const b1 = await list(); assert.ok(Math.abs(b1.x - b0.x - 30) < 1.5 && Math.abs(b1.y - b0.y - 20) < 1.5, JSON.stringify([b0, b1]));
  await drag(await at(b1.x + b1.width, b1.y + b1.height), await at(b1.x + b1.width + 40, b1.y + b1.height + 30)); const b2 = await list(); assert.ok(b2.width > b1.width + 30, JSON.stringify([b1, b2]));
  const w = await btn('#studio .hd.hw'); await drag(w, [w[0] - 20, w[1]]); const b3 = await list(); assert.ok(b3.x < b2.x - 10 && b3.width > b2.width + 10, 'left handle');
  await shot('ui-selected'); await key('Delete'); await until(`!Studio.find(${JSON.stringify(id)})`);
  await key('z', META); await until(`Studio.find(${JSON.stringify(id)})`); await key('z', META | 8); await until(`!Studio.find(${JSON.stringify(id)})`); await key('z', META); await until(`Studio.find(${JSON.stringify(id)})`);
});
test('highlight by dragging over text; note opens in the inspector', async () => {
  await tool('highlight'); await drag(await at(62, 128), await at(200, 128)); await until("Studio.objs(Studio.active.state.pages[0].id).some(o=>o.type==='highlight')");
  await tool('note'); await click(...await at(500, 90)); await until("document.activeElement&&document.activeElement.tagName==='TEXTAREA'"); await type('Please check'); await key('Escape'); await until("Studio.objs(Studio.active.state.pages[0].id).some(o=>o.type==='note')"); await shot('ui-note');
});
test('form fields fill on the page', async () => {
  await tool('select'); await click(...await at(120, 220)); await type('Ada'); await click(...await at(68, 264)); await wait(100);
  const f = await api('formGet'), l = f.fields || f; assert.equal(l.find(x => x.name === 'name').value, 'Ada'); assert.equal(l.find(x => x.name === 'agree').value, true);
});
test('signature dialog places a signature', async () => {
  await click(...await btn('#studio [data-t="sign"]')); await until("document.querySelector('#studio .st-dlg')"); await shot('ui-sign');
  const c = await btn('#studio .st-dlg canvas'); await drag([c[0] - 100, c[1]], [c[0] + 60, c[1] + 25]); await drag([c[0] - 60, c[1] + 30], [c[0] + 100, c[1] - 20]);
  await click(...await btn('#studio .st-foot .go2')); await until("Studio.tool==='sign'"); await click(...await at(420, 480)); await until("Studio.objs(Studio.active.state.pages[0].id).some(o=>o.type==='image')");
});
test('find, page actions, palette, dark mode', async () => {
  await key('f', META); await until("document.activeElement.type==='search'"); await type('invoice'); await until("/5/.test(document.querySelector('#studio .st-left').innerText)", 'five matches'); await shot('ui-find');
  await key('k', META); await until("document.querySelector('#studio .palette')"); await type('dupl'); await shot('ui-palette'); await key('Escape'); await until("!document.querySelector('#studio .palette')");
  await api('pages', { action: 'delete', pages: '5' }); await api('pages', { action: 'move', pages: '4', to: 2 }); await api('pages', { action: 'rotate', pages: '3', degrees: 90 }); assert.equal((await api('info')).pageCount, 4);
  await ev("document.getElementById('theme-toggle').click()"); await shot('ui-dark'); await ev("document.getElementById('theme-toggle').click()");
});
test('Save button writes the file and the result has every change', async () => {
  await ev("Studio.panel('pages')"); await wait(400); await shot('ui-pages'); const before = fs.statSync(file).size;
  await click(...await btn('#studio .sv')); await until('!Studio.dirty(Studio.active)', 'save'); assert.notEqual(fs.statSync(file).size, before);
  const t = await textOf(fs.readFileSync(file)); assert.equal(t.length, 4); assert.match(t[0], /New heading/); assert.doesNotMatch(t[0], /Page 1 heading/); assert.match(t[1], /Page 4/);
  assert.ok(!fs.readdirSync(dir).some(f => /tmp/.test(f)));
});
test('narrow window: panels step aside and never cover the toolbar', async () => {
  for (const [w, open] of [[720, '.st-right'], [560, '.st-left']]) {
    await s.send('Emulation.setDeviceMetricsOverride', { width: w, height: 600, deviceScaleFactor: 1, mobile: false }); await until(`getComputedStyle(document.querySelector('#studio ${open}')).display==='none'`); await shot('ui-narrow-' + w);
    await ev(`Studio.cmd.${open === '.st-right' ? 'inspector' : 'sidebar'}()`); assert.ok(await ev(`document.querySelector('#studio ${open}').getBoundingClientRect().top>=document.querySelector('#studio .st-tools').getBoundingClientRect().bottom-1`)); await ev(`Studio.cmd.${open === '.st-right' ? 'inspector' : 'sidebar'}()`);
  }
  await s.send('Emulation.clearDeviceMetricsOverride');
});
test('no errors in the console', async () => { const l = await ev('window.__pdfcMcp.getLogs("error",null)'); assert.deepEqual(l.map(x => x.text), []); });
