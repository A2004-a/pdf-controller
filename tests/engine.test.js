'use strict';
const test = require('node:test'), assert = require('node:assert');
const { PDFLib, fontkit, FONTS, engine, textOf, allBytes, input, fs, R } = require('./helpers');
const { PDFDocument, StandardFonts, degrees, rgb } = PDFLib;
async function sample({ embed, rot } = {}) {
  const d = await PDFDocument.create(); d.registerFontkit(fontkit);
  const f = embed ? await d.embedFont(Buffer.from(FONTS.serifr.b, 'base64'), { subset: true }) : await d.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < 3; i++) {
    const p = d.addPage([400, 500]); if (rot) p.setRotation(degrees(rot));
    p.drawText(`Page ${i + 1} title`, { x: 40, y: 440, size: 20, font: f });
    p.drawText('Invoice total is 4821 dollars', { x: 40, y: 400, size: 12, font: f, color: rgb(.8, 0, 0) });
    p.drawText('Keep this line', { x: 40, y: 380, size: 12, font: f });
  }
  return d.save();
}
const edit = async (bytes, find, text, more) => {
  engine.forget(); const inp = input(bytes, 3); const ls = await engine.analyze(inp, 'm', 0); const l = ls.find(x => x.text.includes(find)); assert.ok(l, 'line found: ' + ls.map(x => x.text).join('|'));
  inp.objects = { p0: [{ id: 'e1', type: 'textedit', ids: l.ids, fontAt: l.fontAt, text, x: l.x, y: l.y, size0: l.size, size: l.size, color: l.color, font: l.family, bold: l.bold, italic: l.italic, ...more }] };
  return { l, r: await engine.build(inp) };
};
for (const embed of [false, true]) {
  test(`edit existing text (${embed ? 'embedded subset' : 'standard'} font)`, async () => {
    const { l, r } = await edit(await sample({ embed }), 'Invoice', 'Invoice total is 1284 dollars');
    assert.strictEqual(l.text, 'Invoice total is 4821 dollars'); assert.strictEqual(l.color, '#cc0000'); assert.ok(Math.abs(l.size - 12) < .01);
    const t = await textOf(r.bytes, 0); assert.match(t, /1284 dollars/); assert.doesNotMatch(t, /4821/); assert.match(t, /Keep this line/);
    assert.strictEqual(r.report.substituted, false, 'keeps the original font');
  });
}
test('edit falls back when the font lacks a character', async () => {
  const { r } = await edit(await sample({ embed: true }), 'Invoice', 'ZQXJ brand new'); assert.strictEqual(r.report.substituted, true); assert.match(await textOf(r.bytes, 0), /ZQXJ brand new/);
});
test('edit asks for an image when no bundled font has the script', async () => {
  const { r } = await edit(await sample(), 'Invoice', 'আমার'); assert.strictEqual(r.bytes, null); assert.deepStrictEqual(r.needs.textImages, ['e1:0']);
});
test('vector redaction removes text from the file itself', async () => {
  const b = await sample({ embed: true }); engine.forget(); const inp = input(b, 3); const l = (await engine.analyze(inp, 'm', 0)).find(x => /4821/.test(x.text));
  inp.objects = { p0: [{ id: 'r', type: 'redact', quads: [[l.r[0] + 80, l.r[1], l.r[2] + 2, l.r[3]]] }] };
  const r = await engine.build(inp); const t = await textOf(r.bytes, 0);
  assert.doesNotMatch(t, /4821/); assert.match(t, /Keep this line/); assert.match(t, /Page 1 title/); assert.match(t, /Invoice/); assert.strictEqual(r.report.redacted, 1); assert.ok(r.report.cleaned > 0);
});
test('redaction inside a form XObject; original stream not left behind', async () => {
  const src = await PDFDocument.create(), f = await src.embedFont('Helvetica'); const sp = src.addPage([400, 500]); sp.drawText('SECRET-77 public', { x: 40, y: 400, size: 12, font: f });
  const d = await PDFDocument.create(); const [e] = await d.embedPdf(await src.save()); d.addPage([400, 500]).drawPage(e); const b = await d.save();
  engine.forget(); const inp = input(b, 1); const l = (await engine.analyze(inp, 'm', 0))[0]; assert.strictEqual(l.text, 'SECRET-77 public');
  inp.objects = { p0: [{ id: 'r', type: 'redact', quads: [[39, 396, 104, 412]] }] }; const r = await engine.build(inp);
  const t = await textOf(r.bytes, 0); assert.doesNotMatch(t, /SECRET/); assert.match(t, /public/);
  const hex = Buffer.from('SECRET').toString('hex').toUpperCase(); assert.ok(!(await allBytes(r.bytes)).toUpperCase().includes(hex));
});
test('redaction over an image asks for a raster page', async () => {
  const d = await PDFDocument.create(); const im = await d.embedPng(fs.readFileSync(R + '/build/assets/icon-64.png')); d.addPage([300, 300]).drawImage(im, { x: 50, y: 50, width: 100, height: 100 }); engine.forget();
  const inp = input(await d.save(), 1, { objects: { p0: [{ id: 'r', type: 'redact', quads: [[60, 60, 90, 90]] }] } }); const r = await engine.build(inp); assert.deepStrictEqual(r.needs.rasters, ['p0']);
  const r2 = await engine.build({ ...inp, rasters: { p0: fs.readFileSync(R + '/build/assets/icon-32.png') } }); assert.deepStrictEqual(r2.report.rasterized, [1]);
});
test('all annotation types save and read back as editable objects', async () => {
  const img = fs.readFileSync(R + '/build/assets/icon-32.png');
  const objs = [{ id: '1', type: 'highlight', quads: [[40, 398, 200, 412]], color: '#ffe600', opacity: .5 }, { id: '2', type: 'underline', quads: [[40, 378, 100, 392]], color: '#ff0000' }, { id: '3', type: 'strike', quads: [[40, 378, 100, 392]], color: '#ff0000' }, { id: '4', type: 'squiggly', quads: [[40, 378, 100, 392]], color: '#ff0000' }, { id: '5', type: 'ink', paths: [[10, 10, 20, 30, 40, 20, 60, 60]], color: '#0000ff', width: 3 }, { id: '6', type: 'rect', r: [100, 100, 200, 150], stroke: '#00aa00', fill: null, width: 2 }, { id: '7', type: 'ellipse', r: [100, 200, 200, 250], stroke: '#00aa00', fill: '#eeffee', width: 2 }, { id: '8', type: 'arrow', p: [10, 200, 90, 260], color: '#aa00aa', width: 2 }, { id: '9', type: 'line', p: [10, 210, 90, 270], color: '#aa00aa', width: 2 }, { id: '10', type: 'text', r: [200, 300, 380, 340], text: 'Added héllo', size: 14, color: '#112233', font: 'sans', bold: true, rot: 0 }, { id: '11', type: 'note', p: [300, 480], text: 'Remember', color: '#ffd60a' }, { id: '12', type: 'image', r: [250, 50, 300, 100], img: 'A', rot: 0 }];
  engine.forget(); const r = await engine.build(input(await sample(), 3, { objects: { p0: objs }, images: { A: { bytes: img } } })); engine.forget();
  const i = await engine.info({ sources: { x: r.bytes } }, 'x'); assert.deepStrictEqual(i.annots[0].map(o => o.type).sort(), objs.map(o => o.type).sort());
  const back = i.annots[0].find(o => o.type === 'image'); assert.ok(Buffer.from(i.images[back.img].bytes).equals(img));
  const again = await engine.build({ ...input(r.bytes, 3, { objects: { p0: i.annots[0] }, images: i.images, removed: i.annots[0].map(o => o.ref) }) }); engine.forget();
  assert.strictEqual((await engine.info({ sources: { y: again.bytes } }, 'y')).annots[0].length, 12, 're-saving does not duplicate');
  const flat = await engine.build({ ...input(await sample(), 3, { objects: { p0: objs }, images: { A: { bytes: img } }, flatten: true }) }); assert.match(await textOf(flat.bytes, 0), /Added héllo/);
});
test('page operations: reorder, delete, duplicate, blank, rotate, insert from another file', async () => {
  const b = await sample(), other = await PDFDocument.create(); const of = await other.embedFont('Helvetica'); other.addPage([200, 200]).drawText('FROM OTHER', { x: 10, y: 100, size: 12, font: of }); engine.forget();
  const r = await engine.build({ sources: { m: b, o: await other.save() }, main: 'm', objects: {}, pages: [{ id: 'a', src: 'm', index: 2, rot: 90 }, { id: 'b', src: 'm', index: 0, rot: 0 }, { id: 'c', src: 'm', index: 0, rot: 0 }, { id: 'd', src: null, w: 300, h: 400, rot: 0 }, { id: 'e', src: 'o', index: 0, rot: 0 }] });
  const t = await textOf(r.bytes); assert.strictEqual(t.length, 5); assert.match(t[0], /Page 3/); assert.match(t[1], /Page 1/); assert.match(t[2], /Page 1/); assert.strictEqual(t[3], ''); assert.match(t[4], /FROM OTHER/);
  const d = await PDFDocument.load(r.bytes); assert.strictEqual(d.getPage(0).getRotation().angle, 90); assert.ok(!(await allBytes(r.bytes)).includes(Buffer.from('Page 2 title').toString('hex').toUpperCase()), 'deleted page content is gone');
});
test('form fill keeps fields and values', async () => {
  const d = await PDFDocument.create(), p = d.addPage([300, 300]), f = d.getForm(); f.createTextField('name').addToPage(p, { x: 20, y: 200, width: 150, height: 20 }); f.createCheckBox('ok').addToPage(p, { x: 20, y: 150 }); const dd = f.createDropdown('pick'); dd.addOptions(['A', 'B']); dd.addToPage(p, { x: 20, y: 100, width: 80, height: 20 }); engine.forget();
  const r = await engine.build(input(await d.save(), 1, { form: { name: 'Amiyo', ok: true, pick: 'B' } })); const g = (await PDFDocument.load(r.bytes)).getForm(); assert.strictEqual(g.getTextField('name').getText(), 'Amiyo'); assert.ok(g.getCheckBox('ok').isChecked()); assert.deepStrictEqual(g.getDropdown('pick').getSelected(), ['B']);
});
for (const rot of [90, 180, 270]) test(`text box on a page rotated ${rot}`, async () => {
  engine.forget(); const r = await engine.build(input(await sample({ rot }), 3, { flatten: true, objects: { p0: [{ id: 't', type: 'text', r: [100, 100, 200, 220], rot, text: 'Upright text', size: 12, color: '#000000', font: 'sans' }] } })); assert.match(await textOf(r.bytes, 0), /Upright text/);
});
for (const [name, file] of [['Chrome/Skia', process.env.FIX_SKIA], ['macOS Quartz', process.env.FIX_QUARTZ]]) test(`real-world file: ${name}`, { skip: !file || !fs.existsSync(file) }, async () => {
  const b = new Uint8Array(fs.readFileSync(file)); engine.forget(); const inp = input(b, 1); const ls = await engine.analyze(inp, 'm', 0); const l = ls.find(x => /Quarterly/.test(x.text)); assert.ok(l, ls.map(x => x.text).join(' | '));
  inp.pages = Array.from({ length: (await PDFDocument.load(b)).getPageCount() }, (_, i) => ({ id: 'p' + i, src: 'm', index: i, rot: 0 }));
  inp.objects = { p0: [{ id: 'e1', type: 'textedit', ids: l.ids, fontAt: l.fontAt, text: l.text.replace('Quarterly', 'Yearly'), x: l.x, y: l.y, size0: l.size, size: l.size, color: l.color, font: l.family }] };
  const r = await engine.build(inp), t = await textOf(r.bytes, 0); assert.match(t, /Yearly/); assert.doesNotMatch(t, /Quarterly/);
});
test('redaction over edited text drawn in another font', async () => {
  engine.forget(); const d = await PDFLib.PDFDocument.create(), f = await d.embedFont('Helvetica'); d.addPage([612, 792]).drawText('Alpha one a@b.com end', { x: 40, y: 600, size: 12, font: f });
  const inp = input(await d.save(), 1), l = (await engine.analyze(inp, 'm', 0, true))[0], e = { id: 'e', type: 'textedit', ids: l.ids, fontAt: l.fontAt, text: 'Beta one a@b.com end', orig: l.text, x: l.x, y: l.y, angle: 0, size0: l.size, size: l.size, color: '#000000', font: 'mono', keepFont: false, r: l.r };
  inp.objects = { p0: [{ id: 'r', type: 'redact', quads: [[l.x + 9 * 7.2, 597, l.x + 16 * 7.2, 612]] }, e] }; const r = await engine.build(inp), t = (await textOf(r.bytes)).join(''); assert.deepStrictEqual(r.needs.rasters, []); assert.match(t, /Beta one/); assert.match(t, /end/); assert.doesNotMatch(t, /@/);
});
