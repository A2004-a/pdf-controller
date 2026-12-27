#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const errors = [];

function walk(dir, filter) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '_site' || entry.name === 'dist' || entry.name === 'www' || entry.name === 'android') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, filter));
    else if (!filter || filter(full)) out.push(full);
  }
  return out;
}

function rel(p) {
  return path.relative(ROOT, p).replace(/\\/g, '/');
}

// 1. Validate index.html structure, links, duplicate IDs, and inline blocks
const htmlPath = path.join(ROOT, 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const localRefs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)]
  .map(m => m[1])
  .filter(u => !/^(https?:|data:|#|mailto:)/i.test(u));

let missingRefs = 0;
for (const ref of localRefs) {
  const clean = ref.split('?')[0].split('#')[0].replace(/^\.\//, '');
  if (!clean) continue;
  const target = path.join(ROOT, clean);
  if (!fs.existsSync(target)) {
    errors.push(`Missing local asset referenced in index.html: ${ref}`);
    missingRefs++;
  }
}

const inlineStyles = (html.match(/<style\b/gi) || []).length;
const inlineScripts = [...html.matchAll(/<script\b([^>]*)>/gi)].filter(m => !/\bsrc=/.test(m[1])).length;
if (inlineStyles > 0) errors.push(`Expected 0 inline <style> blocks in index.html, found ${inlineStyles}`);
if (inlineScripts > 0) errors.push(`Expected 0 inline <script> blocks in index.html, found ${inlineScripts}`);

const seenIds = new Map();
for (const m of html.matchAll(/\bid="([^"]+)"/g)) {
  const id = m[1];
  seenIds.set(id, (seenIds.get(id) || 0) + 1);
}
const dupIds = [...seenIds.entries()].filter(([, c]) => c > 1).map(([id]) => id);
if (dupIds.length) errors.push(`Duplicate HTML IDs: ${dupIds.join(', ')}`);

const panelCount = (html.match(/<(?:section|div)\b[^>]*\bclass="[^"]*\bpanel\b[^"]*"/g) || []).length;
const tabCount = (html.match(/<button\b[^>]*\bdata-panel="[^"]+"/g) || []).length;
if (panelCount !== tabCount) errors.push(`Panel/tab mismatch: ${panelCount} panels vs ${tabCount} tabs`);

const brokenFor = [...html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/g)].map(m => m[1]).filter(id => !seenIds.has(id));
if (brokenFor.length) errors.push(`Broken label[for] references: ${brokenFor.join(', ')}`);

const noTypeBtns = [...html.matchAll(/<button\b([^>]*)>/g)].filter(b => !/\btype=/.test(b[1])).length;
if (noTypeBtns > 0) errors.push(`${noTypeBtns} <button> element(s) in index.html are missing an explicit type attribute`);

const rootAbs = [...html.matchAll(/(?:href|src)="\/(?!\/)[^"]+"/g)].map(m => m[0]);
if (rootAbs.length) errors.push(`Root-absolute paths break GitHub Pages subpaths: ${rootAbs.join(', ')}`);

// 2. Check all JS files parse cleanly
const jsFiles = [
  ...walk(path.join(ROOT, 'js'), f => f.endsWith('.js')),
  ...walk(path.join(ROOT, 'mcp'), f => f.endsWith('.js')),
  ...walk(path.join(ROOT, 'scripts'), f => f.endsWith('.js')),
  ...walk(path.join(ROOT, 'desktop'), f => f.endsWith('.js')),
  ...walk(path.join(ROOT, 'mobile'), f => f.endsWith('.js'))
];
for (const f of jsFiles.filter(f => !rel(f).startsWith('js/vendor/'))) {
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (err) {
    errors.push(`JS syntax error in ${rel(f)}: ${err.stderr ? err.stderr.toString().trim() : err.message}`);
  }
}

// 3. Check all CSS files have balanced braces (ignoring strings and comments)
const cssFiles = walk(path.join(ROOT, 'css'), f => f.endsWith('.css'));
for (const f of cssFiles) {
  const src = fs.readFileSync(f, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
  let depth = 0;
  for (const ch of src) {
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    if (depth < 0) break;
  }
  if (depth !== 0) errors.push(`Unbalanced CSS braces in ${rel(f)} (depth=${depth})`);
}

// 4. Validate JSON configs
const jsonFiles = ['package.json', '.mcp.json', 'opencode.json', 'desktop/package.json', 'mobile/package.json', 'mobile/capacitor.config.json'];
for (const jf of jsonFiles) {
  const fp = path.join(ROOT, jf);
  if (!fs.existsSync(fp)) continue;
  try { JSON.parse(fs.readFileSync(fp, 'utf8')); }
  catch (err) { errors.push(`Invalid JSON in ${jf}: ${err.message}`); }
}

// 5. Verify no personal local paths or obvious secret tokens are committed
const textFiles = walk(ROOT, f => /\.(js|css|html|json|toml|md|yml|yaml)$/i.test(f) && rel(f) !== 'js/data/liberation-fonts.js' && !rel(f).startsWith('js/vendor/') && rel(f) !== 'scripts/validate.js');
const leakRx = /(?:c:\\Users\\|c:\/Users\/|\/Users\/[A-Za-z0-9._-]+\/|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY)/i;
for (const f of textFiles) {
  const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
  lines.forEach((ln, idx) => {
    if (leakRx.test(ln)) errors.push(`Potential local path or secret in ${rel(f)}:${idx + 1}`);
  });
}

// Guides: local links and images exist, and every version matches package.json
const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
for (const f of walk(ROOT, x => x.endsWith('.md') && !/node_modules|mcp-output|(^|\/)dist\//.test(rel(x)))) {
  const md = fs.readFileSync(f, 'utf8').replace(/```[\s\S]*?```/g, ''), slug = h => h.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/\s/g, '-');
  for (const m of md.matchAll(/\]\(([^)\s]+)\)|(?:src|srcset|href)="([^"]+)"/g)) {
    const [file, hash] = (m[1] || m[2]).split('#'); if (/^[a-z]+:/i.test(file)) continue;
    const to = file ? path.resolve(path.dirname(f), file) : f;
    if (!fs.existsSync(to)) errors.push(`Broken link in ${rel(f)}: ${file}`);
    else if (hash && to.endsWith('.md') && ![...fs.readFileSync(to, 'utf8').matchAll(/^#+ (.+)$/gm)].some(h => slug(h[1]) === hash)) errors.push(`Broken heading link in ${rel(f)}: #${hash}`);
  }
}
for (const f of ['desktop/package.json', 'desktop/package-lock.json', 'mobile/package.json']) if (JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')).version !== version) errors.push(`Version in ${f} is not ${version}`);
if (!fs.readFileSync(path.join(ROOT, 'mcp/server.js'), 'utf8').includes(`version: '${version}'`)) errors.push(`Version in mcp/server.js is not ${version}`);
// README links go to the newest published release: one version everywhere, never newer than the code
const linked = [...new Set([...fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8').matchAll(/releases\/(?:download|tag)\/v([\d.]+\d)|PDF-Controller-(?:Setup-|Portable-)?(\d[\d.]*\d)-/g)].map(m => m[1] || m[2]))];
if (linked.length > 1) errors.push(`README download links use different versions: ${linked.join(', ')}`);
if (linked.some(v => v.localeCompare(version, undefined, { numeric: true }) > 0)) errors.push(`README links to ${linked.join(', ')}, which is newer than ${version}`);

// 6. Verify MCP catalog builds cleanly
try {
  const { buildCatalog } = require(path.join(ROOT, 'mcp', 'tool-catalog.js'));
  const catalog = buildCatalog(ROOT);
  const active = catalog.filter(t => !t.hidden).length;
  if (catalog.length !== panelCount) errors.push(`Catalog count (${catalog.length}) != panel count (${panelCount})`);
  console.log(`Catalog: ${catalog.length} total, ${active} active, ${catalog.length - active} hidden`);
} catch (err) {
  errors.push(`Failed building MCP tool catalog: ${err.message}`);
}

console.log(`Linked refs: ${localRefs.length} (missing: ${missingRefs})`);
console.log(`JS checked: ${jsFiles.length} | CSS checked: ${cssFiles.length}`);
console.log(`Panels: ${panelCount} | Tabs: ${tabCount} | Dup IDs: ${dupIds.length}`);

if (errors.length) {
  console.error('\nVALIDATION FAILED:');
  errors.forEach(e => console.error(' - ' + e));
  process.exit(1);
}
console.log('VALIDATION PASSED');
