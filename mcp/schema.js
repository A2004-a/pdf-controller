'use strict';
// Shared rules for every MCP tool: argument checks, safety hints, plain option names and output paths.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const READ = new Set(['app_status', 'app_list_tools', 'app_search_tools', 'app_get_preferences', 'app_get_history', 'app_run_self_test', 'app_get_console_logs', 'ui_inspect_tool', 'ui_wait_for_job', 'downloads_list']);
const LOSES = new Set(['doc_save', 'doc_close', 'doc_run_tool', 'doc_export_images', 'app_close', 'app_launch', 'app_clear_history', 'app_eval_js', 'app_screenshot', 'ui_click', 'ui_press_key', 'downloads_save', 'downloads_clear']);
const ONLINE = new Set(['pdf_run_tool', 'pdf_ocr', 'doc_run_tool', 'app_eval_js', 'ui_click', 'ui_press_key']);
const NAMES = { ui: 'Interface', app: 'App', doc: 'Document', downloads: 'Outputs', pdf: 'PDF' };
// hints Claude Code understands; other clients ignore them
const META = { doc_open: { 'anthropic/alwaysLoad': true }, doc_batch: { 'anthropic/alwaysLoad': true, 'anthropic/maxResultSizeChars': 200000 }, doc_read_text: { 'anthropic/maxResultSizeChars': 200000 } };
function describeTool(t) {
  const [g, ...r] = t.name.split('_'), ro = t.annotations ? t.annotations.readOnlyHint : READ.has(t.name);
  return { ...t, ...(META[t.name] ? { _meta: META[t.name] } : {}), title: NAMES[g] + ': ' + r.join(' '), inputSchema: { ...t.inputSchema, additionalProperties: false }, annotations: { readOnlyHint: ro, destructiveHint: !ro && (LOSES.has(t.name) || g === 'pdf'), openWorldHint: ONLINE.has(t.name) } };
}

function near(k, list) {
  const d = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; };
  const low = k.toLowerCase(), best = list.map(x => [x.toLowerCase().includes(low) || low.includes(x.toLowerCase()) ? 1 : d(low, x.toLowerCase()), x]).sort((a, b) => a[0] - b[0])[0];
  return best && best[0] <= Math.max(2, k.length / 3) ? best[1] : null;
}
const kind = v => v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
/* returns a cleaned copy, or throws one clear sentence. "4" is accepted for a number and "true" for a boolean. */
function check(schema, v, at) {
  if (!schema || (!schema.type && !schema.enum)) return v;
  const say = m => { throw new Error((at ? '"' + at + '" ' : '') + m); };
  const t = schema.type;
  if (v === null && t === 'string') return v; // null means "none" for colors
  if (t === 'number') { if (typeof v === 'string' && v.trim() && isFinite(v)) v = Number(v); if (typeof v !== 'number' || !isFinite(v)) say('must be a number.'); }
  else if (t === 'boolean') { if (v === 'true') v = true; if (v === 'false') v = false; if (typeof v !== 'boolean') say('must be true or false.'); }
  else if (t === 'string') { if (typeof v === 'number') v = String(v); if (/(^|\.)(pages|range)$/.test(at) && Array.isArray(v) && v.length && v.every(x => /^\s*\d+\s*(-\s*\d+\s*)?$/.test(x))) v = v.join(','); if (typeof v !== 'string') say('must be text, not ' + kind(v) + '.'); }
  else if (t === 'array') {
    if (!Array.isArray(v)) { if (schema.items && schema.items.type === kind(v)) v = [v]; else say('must be a list.'); }
    if (schema.minItems && v.length < schema.minItems) say('needs at least ' + schema.minItems + ' entries.');
    v = v.map((x, i) => check(schema.items, x, (at || 'list') + '[' + i + ']'));
  } else if (t === 'object') {
    if (typeof v === 'string' && schema.text) v = { [schema.text]: v };
    if (kind(v) !== 'object') say('must be an object.');
    const P = schema.properties;
    if (P) {
      const out = {}, keys = Object.keys(P), pre = at ? at + '.' : '';
      for (const [k, x] of Object.entries(v)) {
        if (x === undefined) continue;
        if (!Object.prototype.hasOwnProperty.call(P, k)) { const n = near(k, keys); throw new Error('Unknown option "' + pre + k + '".' + (n ? ' Did you mean "' + n + '"?' : '') + (keys.length ? ' Options: ' + keys.join(', ') + '.' : ' This tool takes no options.')); }
        out[k] = check(P[k], x, pre + k);
      }
      for (const k of schema.required || []) if (out[k] === undefined) throw new Error('"' + pre + k + '" is required.');
      v = out;
    }
  }
  if (schema.enum && !schema.enum.includes(v)) say('must be one of: ' + schema.enum.map(x => x === '' ? '""' : x).join(', ') + '.');
  return v;
}

const resolve = p => path.resolve(/^~(?=$|[\\/])/.test(p) ? os.homedir() + p.slice(1) : p);
function target(p, overwrite) {
  const a = resolve(p);
  if (fs.existsSync(a)) {
    if (fs.statSync(a).isDirectory()) throw new Error('"' + a + '" is a folder. Give a file name, or use outputDir.');
    if (!overwrite) throw new Error('"' + a + '" already exists. Pass overwrite: true to replace it, or choose another path.');
  }
  return a;
}

/* plain option names -> the control ids inside each tool */
const s = d => ({ type: 'string', description: d }), n = d => ({ type: 'number', description: d }), b = d => ({ type: 'boolean', description: d });
const side = d => ({ type: 'object', text: 'center', properties: { left: { type: 'string' }, center: { type: 'string' }, right: { type: 'string' } }, description: d });
const ranged = op => v => ({ [op + '-scope']: 'range', [op + '-range']: v });
const PERMS = { print: ['print', 'printHi'], copy: ['copy'], edit: ['edit'], assemble: ['assemble'], annotate: ['annotate'], fill_forms: ['forms'], accessibility: ['access'] };
const zones = p => v => Object.fromEntries(['left', 'center', 'right'].filter(k => v[k] !== undefined).map(k => ['hf-' + p + k[0], v[k]]));
const EASY = {
  pdf_edit_pages: {
    props: {
      pages: s('Pages such as "1-3,5". Omit for all pages. Required for rmpages (pages to remove) and expages (pages to keep).'), degrees: { type: 'number', enum: [90, 180, 270], description: 'rotate: clockwise.' },
      margins: { type: 'object', properties: { top: { type: 'number' }, right: { type: 'number' }, bottom: { type: 'number' }, left: { type: 'number' } }, description: 'crop: percent to trim from each side.' },
      perSheet: { type: 'number', enum: [2, 4, 6, 9, 16], description: 'nup: pages on one sheet.' }, booklet: b('nup: make a folded booklet.'), pageSize: s('nup and resize: a3, a4, a5, letter or legal.')
    },
    map: {
      rotate: { degrees: v => ({ 'rotate-angle': String(v) }), pages: ranged('rotate') }, rmpages: { pages: v => ({ 'rmpages-range': v }) }, expages: { pages: v => ({ 'expages-range': v }) },
      crop: { margins: v => Object.fromEntries(Object.entries(v).map(([k, x]) => ['crop-' + k[0], x])), pages: ranged('crop') },
      nup: { perSheet: v => ({ 'nup-n': String(v) }), booklet: v => ({ 'nup-mode': v ? 'booklet' : 'nup' }), pageSize: v => ({ 'nup-size': v.toLowerCase() }), pages: v => ({ 'nup-range': v }) },
      resize: { pageSize: v => ({ 'resize-size': v.toLowerCase() }), pages: v => ({ 'resize-range': v }) }
    }
  },
  pdf_stamp_annotate: {
    props: {
      text: s('watermark, stamp: the words to put on the page.'), opacity: n('watermark, stamp, bgov: 0 to 1.'), size: n('watermark, pagenum, hf: font size. stamp: percent of the page width.'), angle: n('watermark, stamp: degrees.'), color: s('watermark, hf: hex color.'), tile: b('watermark: repeat across the page.'), pages: s('Pages such as "1-3,5". Omit for all pages.'),
      format: { type: 'string', enum: ['n', 'page-n', 'n-of-total', 'dash', 'roman'], description: 'pagenum: number style.' }, position: { type: 'string', enum: ['bottom-center', 'bottom-right', 'bottom-left', 'top-center', 'top-right', 'top-left'], description: 'pagenum, stamp: place on the page.' }, start: n('pagenum: first number.'),
      header: side('hf: header text, as { left, center, right } or plain text for the center. {page}, {total}, {date}, {file} and {bates} are filled in.'), footer: side('hf: footer text, same fields as header.'), title: s('metadata'), author: s('metadata'), subject: s('metadata'), keywords: s('metadata'),
      bookmarks: { type: 'array', items: { type: 'object', properties: { title: s('Name shown in the list.'), page: n('Page it opens.'), level: n('1 is the top level, 2 is nested under it.') }, required: ['title', 'page'] }, description: 'bookmarks: the full list. It replaces bookmarks already in the file.' },
      background: s('bgov: hex color, or the path of a picture or PDF to put behind the pages.'), onTop: b('bgov: put it over the page instead of behind it.')
    },
    map: {
      watermark: { text: v => ({ 'watermark-text': v }), opacity: v => ({ 'watermark-opacity': v }), size: v => ({ 'watermark-size': v }), angle: v => ({ 'watermark-angle': v }), color: v => ({ 'watermark-color': v }), tile: v => ({ 'watermark-tile': v }), pages: v => ({ 'watermark-pages': v }) },
      pagenum: { format: v => ({ 'pagenum-format': v }), position: v => ({ 'pagenum-position': v }), start: v => ({ 'pagenum-start': v }), size: v => ({ 'pagenum-size': v }), pages: ranged('pagenum') },
      hf: { header: zones('h'), footer: zones('f'), size: v => ({ 'hf-size': v }), color: v => ({ 'hf-color': v }), pages: ranged('hf') },
      stamp: { text: v => ({ 'stp-kind': '__custom', 'stp-custom': v }), size: v => ({ 'stp-size': v }), angle: v => ({ 'stp-rot': v }), opacity: v => ({ 'stp-op': v <= 1 ? Math.round(v * 100) : v }), position: v => ({ 'stp-pos': v.split('-').map(x => x[0]).join('') }), pages: v => ({ 'stp-pages': 'range', 'stp-range': v }) },
      bookmarks: { bookmarks: v => ({ 'bm-ta': v.map(x => '  '.repeat(Math.max(0, (x.level || 1) - 1)) + x.title.replace(/\s+/g, ' ').replace(/^[ –-]+/, '').trim() + ', ' + x.page).join('\n') }) },
      bgov: { background: v => /^#[0-9a-f]{6}$/i.test(v) ? { 'bgov-mode': 'color', 'bgov-color': v } : { 'bgov-mode': /\.pdf$/i.test(v) ? 'pdf' : 'image' }, onTop: v => ({ 'bgov-pos': v ? 'over' : 'under' }), opacity: v => ({ 'bgov-op': v <= 1 ? Math.round(v * 100) : v }), pages: v => ({ 'bgov-range': v }) },
      metadata: Object.fromEntries(['title', 'author', 'subject', 'keywords'].map(k => [k, v => ({ ['meta-' + k]: v })]))
    }
  },
  pdf_protect_unlock: {
    props: {
      password: s('protect: password needed to open the file. unlock: its current password.'), ownerPassword: s('protect: password needed to change the limits.'), allow: { type: 'array', items: { type: 'string', enum: Object.keys(PERMS) }, description: 'protect: what readers may do. Everything not listed is blocked. Needs ownerPassword.' },
      flatten: b('clean: turn form fields into plain content.'), removeMetadata: b('clean'), removeAnnotations: b('clean'), removeScripts: b('clean: remove scripts and attachments.'), grayscale: b('clean: turn pages into gray images.')
    },
    map: {
      protect: { password: v => ({ 'protect-pw-on': true, 'protect-pw': v, 'protect-pw2': v }), allow: v => Object.assign({ 'protect-perm-on': true }, ...Object.entries(PERMS).map(([k, l]) => Object.fromEntries(l.map(x => ['protect-perm-' + x, v.includes(k)])))), ownerPassword: v => ({ 'protect-owner': v }) },
      unlock: { password: v => ({ 'ul-pw': v }) },
      clean: { flatten: v => ({ 'cl-flat': v }), removeMetadata: v => ({ 'cl-meta': v }), removeAnnotations: v => ({ 'cl-annots': v }), removeScripts: v => ({ 'cl-js': v }), grayscale: v => ({ 'cl-gray': v }) }
    }
  },
  pdf_extract: {
    props: { format: s('pdf2png: png, jpeg or webp. pdf2office: xlsx, csv or pptx.'), scale: n('pdf2png: size factor, 2 is high quality.'), pages: s('pdf2office: pages such as "1-3,5".') },
    map: { pdf2png: { format: v => ({ 'pdf2png-format': v }), scale: v => ({ 'pdf2png-scale': String(v) }) }, pdf2office: { format: v => ({ 'po-fmt': v }), pages: v => ({ 'po-range': v }) } }
  }
};
/* what an operation cannot do without, so an empty request is not reported as done */
const NEEDS = { rmpages: ['pages'], expages: ['pages'], crop: ['margins'], metadata: ['title', 'author', 'subject', 'keywords'], bookmarks: ['bookmarks'], unlock: ['password'] };
function easyControls(tool, a) {
  const e = EASY[tool]; if (!e) return a.controls || {};
  const m = e.map[a.operation] || {}, out = {}, want = NEEDS[a.operation];
  for (const k of Object.keys(e.props)) if (a[k] !== undefined) {
    if (!m[k]) throw new Error('"' + k + '" does not apply to operation "' + a.operation + '".' + (Object.keys(m).length ? ' It takes: ' + Object.keys(m).join(', ') + '.' : ' Use "controls".'));
    Object.assign(out, m[k](a[k]));
  }
  if (want && !want.some(k => a[k] !== undefined) && !Object.keys(a.controls || {}).length && !(a.preActions || []).length) throw new Error('operation "' + a.operation + '" needs ' + want.map(k => '"' + k + '"').join(' or ') + '.');
  if (tool === 'pdf_protect_unlock' && a.operation === 'protect' && a.allow && !a.ownerPassword && !(a.controls || {})['protect-owner']) throw new Error('"allow" needs "ownerPassword", otherwise anyone could lift the limits.');
  return Object.assign(out, a.controls || {});
}
module.exports = { describeTool, check, resolve, target, EASY, easyControls };
