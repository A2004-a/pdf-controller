'use strict';
// Document tools: direct, undoable control of the Studio editor. ctx = { api, session, resolvePdf, fs, path }.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), rules = require('./schema');
const str = d => ({ type: 'string', description: d }), num = d => ({ type: 'number', description: d }), bool = d => ({ type: 'boolean', description: d });
const PAGES = str('Pages such as "1-3,5". Omit for all pages.');
const ITEM = {
  type: { type: 'string', enum: ['text', 'highlight', 'underline', 'strike', 'squiggly', 'redact', 'rect', 'ellipse', 'line', 'arrow', 'ink', 'note', 'image', 'stamp'] },
  page: num('1-based page number. Not needed with "find".'), find: str('Place the mark on every match of this text instead of giving coordinates (highlight, underline, strike, squiggly, redact, rect, note).'), regex: bool('Treat "find" as a regular expression.'), matchCase: bool('Match upper and lower case.'), pages: PAGES,
  x: num('Left edge in points.'), y: num('Top edge in points, measured from the top of the page.'), width: num('Width in points.'), height: num('Height in points.'), x2: num('Line or arrow end x.'), y2: num('Line or arrow end y.'), points: { type: 'array', items: { type: 'array', items: { type: 'number' } }, description: 'Ink stroke as [[x,y], ...].' },
  text: str('Text for text boxes, notes and stamps.'), imagePath: str('PNG or JPG file for type "image".'), size: num('Font size in points.'), font: { type: 'string', enum: ['sans', 'serif', 'mono'] }, bold: { type: 'boolean' }, italic: { type: 'boolean' }, align: { type: 'string', enum: ['left', 'center', 'right'] },
  color: str('Hex or CSS color. For rect and ellipse this is the outline; use null for none.'), fill: str('Fill color for rect and ellipse.'), background: str('Background color for text boxes.'), strokeWidth: num('Line thickness in points.'), opacity: num('0.1 to 1.'), comment: str('Comment attached to the item.'), author: str('Author name.')
};
// the same fields again inside "items", without repeating every explanation
const ITEM_SHORT = Object.fromEntries(Object.entries(ITEM).map(([k, { description, ...v }]) => [k, v]));
const POSITIONS = ['top', 'bottom'].flatMap(v => ['left', 'center', 'right'].map(h => v + '-' + h));
const O = (properties, required) => ({ type: 'object', properties, ...(required ? { required } : {}) });
const T = (name, description, inputSchema, ro) => ({ name, description, inputSchema, annotations: { readOnlyHint: !!ro, destructiveHint: false, openWorldHint: false } });
const TOOLS = [
  T('doc_open', 'Open a PDF in the editor and return its page sizes, form field count and state. Start here. All doc_* tools then act on the active document. Nothing changes on disk until doc_save.', O({ path: str('Absolute path of the PDF.'), password: str('Password, if the PDF is locked.') }, ['path'])),
  T('doc_status', 'List open documents and which one is active.', O({}), true),
  T('doc_activate', 'Switch to another open document.', O({ id: str('Document id or name from doc_status.') }, ['id'])),
  T('doc_close', 'Close the active document. Refuses if there are unsaved changes unless discard is true.', O({ discard: bool('Drop unsaved changes.') })),
  T('doc_info', 'Page sizes, form field count, signature state and recent undo steps of the active document.', O({}), true),
  T('doc_read_text', 'Read the text of the active document. With positions it returns each line with x, y, width, height and font size.', O({ pages: PAGES, positions: bool('Return line positions.'), maxChars: num('Stop after about this many characters (default 60000).') }), true),
  T('doc_search', 'Find text or a regular expression. Returns page, context and exact position of each match.', O({ query: str('Text or pattern.'), regex: { type: 'boolean' }, matchCase: { type: 'boolean' }, pages: PAGES, limit: num('Most matches to return (default 100).') }, ['query']), true),
  T('doc_replace_text', 'Change existing text inside the PDF. The original text is removed from the page and redrawn in the same place, size and color, in the original font when it has the needed letters.', O({ find: str('Text to find.'), replace: str('New text. Empty deletes it.'), regex: { type: 'boolean' }, matchCase: { type: 'boolean' }, pages: PAGES }, ['find', 'replace'])),
  T('doc_add', 'Add one item or many at once ("items"): text, highlight, underline, strikeout, shapes, arrows, ink, notes, images, stamps or redaction marks. Coordinates are points from the top-left of the page as displayed.', O({ ...ITEM, items: { type: 'array', items: { type: 'object', properties: ITEM_SHORT, required: ['type'] }, description: 'Several items, each with the same fields as above, in one undo step. Faster than repeated calls.' } })),
  T('doc_redact', 'Mark content for permanent removal by text, pattern, preset or area. It is truly removed from the file when you call doc_save, not just covered.', O({ find: { type: 'array', items: { type: 'string' }, description: 'Exact texts to redact.' }, patterns: { type: 'array', items: { type: 'string' }, description: 'Regular expressions to redact.' }, presets: { type: 'array', items: { type: 'string', enum: ['email', 'phone', 'credit_card', 'us_ssn', 'iban', 'url', 'ipv4'] } }, areas: { type: 'array', items: O({ page: num('Page.'), x: num('x'), y: num('y'), width: num('width'), height: num('height') }, ['page', 'x', 'y', 'width', 'height']) }, pages: PAGES, matchCase: { type: 'boolean' } })),
  T('doc_list_items', 'List items added to the document (and annotations that were already in it) with ids and positions.', O({ pages: PAGES }), true),
  T('doc_update_item', 'Move, resize, restyle or reword one item.', O({ id: str('Item id.'), ...Object.fromEntries(['x', 'y', 'width', 'height', 'text', 'size', 'font', 'bold', 'italic', 'align', 'color', 'fill', 'background', 'strokeWidth', 'opacity', 'comment'].map(k => [k, ITEM[k]])) }, ['id'])),
  T('doc_delete_items', 'Delete items by id. Deleting an edited_text item restores the original text.', O({ ids: { type: 'array', items: { type: 'string' } } }, ['ids'])),
  T('doc_page_numbers', 'Number the pages, for example "1 / 3" or "Page 1 of 3". Placed correctly on every page size and rotation, in one undo step.', O({ format: str('Text with {page} and {total}. Default "{page} / {total}".'), position: { type: 'string', enum: POSITIONS, description: 'Default bottom-center.' }, start: num('Number of the first page (default 1).'), pages: PAGES, size: num('Font size in points (default 10).'), color: str('Hex or CSS color.'), font: ITEM.font, margin: num('Distance from the page edge in points (default 28).') })),
  T('doc_pages', 'Rotate, delete, move, duplicate or insert blank pages.', O({ action: { type: 'string', enum: ['rotate', 'delete', 'move', 'duplicate', 'insert_blank'] }, pages: PAGES, degrees: num('90, 180 or 270 clockwise, for rotate.'), to: num('Target position (1-based) for move and insert_blank.') }, ['action'])),
  T('doc_insert_pdf', 'Insert all pages of another PDF into the active document.', O({ path: str('PDF to insert.'), at: num('Position of the first inserted page (1-based). Omit to append.'), password: str('Password, if the PDF is locked.') }, ['path'])),
  T('doc_form', 'Read form fields, or fill them when "values" is given. Checkboxes take true or false.', O({ values: { type: 'object', description: 'Field name to value.' } })),
  T('doc_metadata', 'Set title, author, subject or keywords.', O({ title: str('Title'), author: str('Author'), subject: str('Subject'), keywords: str('Comma-separated keywords') })),
  T('doc_outline', 'Read the bookmarks (table of contents) and the page each one leads to.', O({}), true),
  T('doc_export_images', 'Save pages as PNG or JPEG files, with all pending changes.', O({ pages: PAGES, format: { type: 'string', enum: ['png', 'jpeg'] }, width: num('Image width in pixels (default 1600).'), outputDir: str('Folder for the images. Omit for a folder next to the PDF.'), overwrite: bool('Allow replacing images that are already there.') })),
  T('doc_run_tool', 'Run any other PDF Controller tool (compress, protect, pdf2word, pagenum, nup, ocr, bookmarks, ...) on the active document as it is now, including unsaved changes. With open: true the resulting PDF opens as the active document, so tools can be chained.', O({ tool: str('Tool id from app_search_tools.'), controls: { type: 'object', description: 'Control id to value. ui_inspect_tool lists them.' }, preActions: { type: 'array', items: { type: 'string' }, description: 'Buttons to press before the main action.' }, action: str('Button id, if not the main one.'), outputPath: str('Exact file to write.'), outputDir: str('Folder for the results.'), overwrite: bool('Allow replacing the file at outputPath.'), open: bool('Open the resulting PDF in the editor.'), timeoutMs: num('Longest wait (default 90000).') }, ['tool'])),
  T('doc_undo', 'Undo recent changes.', O({ steps: num('How many (default 1).') })), T('doc_redo', 'Redo undone changes.', O({ steps: num('How many (default 1).') })),
  T('doc_view_page', 'Get a picture of a page exactly as it will be saved, with all pending changes. Use it to check your work.', O({ page: num('Page number.'), width: num('Image width in pixels (default 1000).') }, ['page']), true),
  T('doc_goto', 'Scroll the visible editor window to a page, so the person watching can follow.', O({ page: num('Page.'), zoom: num('Zoom in percent.') }, ['page'])),
  T('doc_save', 'Write the active document to disk. By default it saves a copy next to the original named "<name>-edited.pdf". Overwriting an existing file needs overwrite: true.', O({ path: str('Where to save. Omit for a copy next to the original.'), overwrite: bool('Allow replacing an existing file, including the original.'), flatten: bool('Merge annotations and form fields into the page so they can no longer be edited.'), pages: str('Save only these pages, for example "2-4". The open document stays as it is.'), password: str('Write a separate copy locked with this password (AES-256). The open document stays as it is.') })),
  T('doc_batch', 'Run several doc_* steps in one call: open, edit, check and save together. This is the fastest way to work. Stops at the first error and reports the results so far. With undoOnError the document goes back to how it was before the batch.\n'
    + 'Common steps: doc_open {path}; doc_read_text {pages}; doc_search {query}; doc_replace_text {find, replace}; doc_redact {find, presets: ["email","phone"]}; doc_add {type: "highlight", find}; doc_form {values: {field: value}}; doc_page_numbers {format: "{page} / {total}"}; doc_pages {action: "rotate", pages, degrees}; doc_metadata {title}; doc_view_page {page}; doc_save {path, password}; doc_close {discard}.\n'
    + 'Example: {"steps":[{"tool":"doc_open","args":{"path":"/full/in.pdf"}},{"tool":"doc_replace_text","args":{"find":"Old","replace":"New"}},{"tool":"doc_view_page","args":{"page":1}},{"tool":"doc_save","args":{"path":"/full/out.pdf"}}]}', O({ undoOnError: bool('Undo the steps already done if one fails.'), steps: { type: 'array', items: O({ tool: str('A doc_* tool name.'), args: { type: 'object' } }, ['tool']) } }, ['steps']))
];
const PRESET = { email: '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}', phone: '(?<![\\w.])\\+?\\(?\\d{1,4}\\)?(?:[ .-]?\\(?\\d{2,5}\\)?){2,4}(?![\\w])', credit_card: '\\b(?:\\d[ -]?){13,19}\\b', us_ssn: '\\b\\d{3}-\\d{2}-\\d{4}\\b', iban: '\\b[A-Z]{2}\\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\\b', url: 'https?://[^\\s)>\\]]+', ipv4: '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b' };
const need = (p, ext) => { if (typeof p !== 'string' || !p.trim()) throw new Error('A file path is required.'); const a = rules.resolve(p); if (!fs.existsSync(a) || !fs.statSync(a).isFile()) throw new Error('File does not exist: ' + a); if (ext && !ext.test(a)) throw new Error('Unsupported file type: ' + a); return a; };

/* long documents: list each page size once instead of every page */
function brief(i) {
  if (!i || !i.pages || i.pageCount <= 20) return i;
  const sizes = new Map(); for (const p of i.pages) { const k = p.width + ' x ' + p.height; sizes.set(k, (sizes.get(k) || []).concat(p.page)); }
  const span = l => l.reduce((o, n) => { const e = o[o.length - 1]; if (e && e[1] === n - 1) e[1] = n; else o.push([n, n]); return o; }, []).map(([a, b]) => a === b ? a : a + '-' + b).join(',');
  const { pages, ...rest } = i; return { ...rest, pageSizes: [...sizes].map(([size, l]) => ({ size, pages: span(l) })), ...(i.pageCount > pages.length ? { note: 'Sizes are listed for the first ' + pages.length + ' pages.' } : {}) };
}
/* the active document as it is now, in a temporary file that is removed afterwards */
async function tempCopy(d, api, opts, job) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfc-')), f = path.join(tmp, path.basename(d.name).replace(/\.pdf$/i, '') + '.pdf'), N = 4 * 1024 * 1024;
  try {
    const x = await api('exportData', opts), h = fs.openSync(f, 'w'); try { for (let o = 0; o < x.size; o += N) fs.writeSync(h, Buffer.from(await api('chunk', o, N), 'base64')); } finally { fs.closeSync(h); }
    return await job(f, x);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/* api(fn, ...args) runs one Studio API call in the app and returns its result or throws */
async function run(name, a, api, getSession, host = {}) {
  const s = await getSession();
  switch (name) {
    case 'doc_open': return brief(await (async () => { const p = need(a.path); { const f = fs.openSync(p, 'r'), b = Buffer.alloc(1024), n = fs.readSync(f, b, 0, 1024, 0); fs.closeSync(f); if (!b.subarray(0, n).includes('%PDF-')) throw new Error('"' + path.basename(p) + '" is not a PDF. Convert it with pdf_create first.'); } if (s.desktop) { await s.send('Host.approve', { path: p }); return api('open', { path: p, password: a.password }); } await api('openData', fs.readFileSync(p).toString('base64'), path.basename(p), a.password); return { ...(await api('info')), path: p }; })());
    case 'doc_status': return api('status'); case 'doc_activate': return api('activate', a); case 'doc_close': return api('close', a); case 'doc_info': return brief(await api('info'));
    case 'doc_read_text': return api('text', a); case 'doc_search': return api('search', a); case 'doc_replace_text': return api('replaceText', a);
    case 'doc_add': { const items = (a.items || [a]).map(i => i.type === 'image' && i.imagePath ? { ...i, dataBase64: fs.readFileSync(need(i.imagePath, /\.(png|jpe?g|webp|gif)$/i)).toString('base64') } : i); return api('add', { items }); }
    case 'doc_redact': {
      const base = { type: 'redact', pages: a.pages, matchCase: a.matchCase }, out = [], none = [];
      const jobs = [...(a.find || []).map(f => [f, { ...base, find: f }]), ...(a.patterns || []).map(f => [f, { ...base, find: f, regex: true }]), ...(a.presets || []).map(k => { if (!PRESET[k]) throw new Error('Unknown preset: ' + k); return [k, { ...base, find: PRESET[k], regex: true }]; }), ...(a.areas || []).map(r => ['area', { type: 'redact', ...r }])];
      if (!jobs.length) throw new Error('Give at least one of: find, patterns, presets, areas.');
      const r = await api('add', { label: 'Mark for redaction', items: jobs.map(([n, j]) => ({ ...j, name: n, optional: true })) }); // one undo step
      out.push(...r.added); none.push(...(r.missing || []));
      return { marked: out.length, notFound: none, items: out.slice(0, 100), note: 'Content is removed when you call doc_save. Check with doc_view_page first.' };
    }
    case 'doc_page_numbers': return api('pageNumbers', a);
    case 'doc_list_items': return api('items', a); case 'doc_update_item': return api('update', a); case 'doc_delete_items': return api('remove', a); case 'doc_pages': return api('pages', a);
    case 'doc_insert_pdf': { const p = need(a.path); return api('insertData', fs.readFileSync(p).toString('base64'), path.basename(p), a.at == null ? null : a.at, a.password); }
    case 'doc_form': return a.values ? api('formFill', a) : api('formGet'); case 'doc_metadata': return api('meta', a); case 'doc_undo': return api('undo', a); case 'doc_redo': return api('redo', a); case 'doc_goto': { if (s.desktop) await s.send('Host.show'); return api('goto', a); }
    case 'doc_view_page': { const r = await api('render', a); return { __image: r.base64, page: a.page, width: r.width, height: r.height, pointsPerPixel: r.pointsPerPixel }; }
    case 'doc_save': {
      const st = await api('status'), d = st.open.find(x => x.active); if (!d) throw new Error('No document is open.');
      const src = d.path || (run.paths || {})[d.id]; let p = a.path ? rules.resolve(a.path) : null;
      if (!p) { if (a.overwrite && src) p = src; else { const dir = src ? path.dirname(src) : process.cwd(), b = path.basename(d.name, path.extname(d.name)); for (let i = 1; ; i++) { p = path.join(dir, b + (a.password ? '-locked' : '-edited') + (i > 1 ? '-' + i : '') + '.pdf'); if (!fs.existsSync(p)) break; } } }
      if (!/\.pdf$/i.test(p)) p += '.pdf';
      if (fs.existsSync(p) && !a.overwrite) throw new Error('"' + p + '" already exists. Pass overwrite: true to replace it, or choose another path.');
      if (a.password != null) {
        if (!a.password) throw new Error('"password" is empty.');
        if (src && fs.existsSync(p) && fs.realpathSync(p) === fs.realpathSync(src)) throw new Error('A locked copy needs its own path, so the open document is not replaced.');
        return tempCopy(d, api, { flatten: a.flatten, pages: a.pages }, async (f, x) => {
          const r = await host.runTool({ tool: 'protect', files: [f], controls: rules.easyControls('pdf_protect_unlock', { operation: 'protect', password: a.password }), preActions: [], action: '', outputPath: p, overwrite: a.overwrite });
          if (!r.ok) throw new Error('protect: ' + (r.status || r.hint || 'it did not finish.'));
          return { saved: p, bytes: fs.statSync(p).size, locked: true, redactionsApplied: x.redactions, pagesTurnedIntoImages: x.report.rasterized, warnings: x.report.warnings };
        });
      }
      const x = await api('exportData', a), N = 4 * 1024 * 1024, tmp = p + '.' + process.pid + '.tmp'; fs.mkdirSync(path.dirname(p), { recursive: true });
      try { const f = fs.openSync(tmp, 'w'); try { for (let o = 0; o < x.size; o += N) fs.writeSync(f, Buffer.from(await api('chunk', o, N), 'base64')); fs.fsyncSync(f); } finally { fs.closeSync(f); } if (fs.statSync(tmp).size !== x.size) throw new Error('The file was not written completely.'); fs.renameSync(tmp, p); } catch (e) { fs.rmSync(tmp, { force: true }); throw e; }
      if (s.desktop) await s.send('Host.approve', { path: p });
      await api('saved', { path: p, copy: !!(a.pages || a.flatten), redactions: x.redactions });
      return { saved: p, bytes: x.size, redactionsApplied: x.redactions, pagesTurnedIntoImages: x.report.rasterized, warnings: x.report.warnings };
    }
    case 'doc_outline': return api('outline');
    case 'doc_export_images': {
      const d = (await api('status')).open.find(x => x.active); if (!d) throw new Error('No document is open.');
      const info = await api('info'), b = path.basename(d.name, path.extname(d.name)), dir = a.outputDir ? rules.resolve(a.outputDir) : path.join(d.path ? path.dirname(d.path) : host.outputDir || process.cwd(), b + '-pages'), ext = a.format === 'jpeg' ? '.jpg' : '.png';
      const list = await api('pageList', a.pages), files = list.map(n => rules.target(path.join(dir, b + '-' + String(n).padStart(String(info.pageCount).length, '0') + ext), a.overwrite));
      fs.mkdirSync(dir, { recursive: true });
      for (const [i, n] of list.entries()) fs.writeFileSync(files[i], Buffer.from((await api('render', { page: n, width: a.width || 1600, format: a.format })).base64, 'base64'));
      return { folder: dir, files };
    }
    case 'doc_run_tool': {
      if (a.outputPath) rules.target(a.outputPath, a.overwrite);
      const d = (await api('status')).open.find(x => x.active); if (!d) throw new Error('No document is open.');
      return tempCopy(d, api, {}, async f => {
        const r = await host.runTool({ tool: a.tool, files: [f], controls: a.controls || {}, preActions: a.preActions || [], action: a.action || '', outputPath: a.outputPath, outputDir: a.outputDir || (d.path ? path.dirname(d.path) : ''), overwrite: a.overwrite, timeoutMs: a.timeoutMs });
        if (!r.ok) throw new Error(a.tool + ': ' + (r.status || r.hint || (r.timedOut ? 'it took too long. Raise timeoutMs.' : 'it did not finish.')));
        const out = { tool: a.tool, status: r.status, savedFiles: r.savedFiles, ...(r.reports && r.reports.length ? { reports: r.reports } : {}) }, pdf = r.savedFiles.find(v => /\.pdf$/i.test(v.savedTo));
        if (a.open) { if (!pdf) return { ...out, note: 'The result is not a PDF, so it was not opened.' }; return { ...out, opened: await run('doc_open', { path: pdf.savedTo }, api, getSession, host) }; }
        return out;
      });
    }
    case 'doc_batch': { const out = [], mark = async () => a.undoOnError && (await api('status')).open.some(x => x.active) ? api('mark') : null; let back = await mark(); for (const [i, st] of (a.steps || []).entries()) { if (!/^doc_(?!batch$)/.test(st.tool || '') || !TOOLS.some(t => t.name === st.tool)) throw new Error('Step ' + (i + 1) + ': unknown tool "' + st.tool + '".'); try { const r = await run(st.tool, rules.check({ ...TOOLS.find(t => t.name === st.tool).inputSchema }, st.args || {}, ''), api, getSession, host); out.push({ tool: st.tool, result: r }); if (['doc_open', 'doc_activate', 'doc_close'].includes(st.tool)) back = await mark(); } catch (e) { const rb = back && (await api('status')).open.some(x => x.active && x.id === back.at) ? await api('rollback') : null; return { ok: false, failedStep: i + 1, tool: st.tool, error: e.message, ...(back ? { undone: !!(rb && rb.complete) } : {}), results: out }; } } return { ok: true, results: out }; }
  }
  throw new Error('Unknown tool: ' + name);
}
module.exports = { TOOLS, run };
