#!/usr/bin/env node
'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert');

const SERVER = path.join(__dirname, 'server.js');
const TMP_OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfc-mcp-test-'));

class McpClient {
  constructor() {
    this.proc = spawn(process.execPath, [SERVER], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, PDFC_HEADLESS: '1', PDFC_OUTPUT_DIR: TMP_OUT }
    });
    this.buf = '';
    this.nextId = 1;
    this.pending = new Map();
    this.stderr = '';
    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', chunk => {
      this.buf += chunk;
      let nl;
      while ((nl = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, nl).trim();
        this.buf = this.buf.slice(nl + 1);
        if (!line) continue;
        let msg;
        try { msg = JSON.parse(line); }
        catch (e) { console.error('BAD STDOUT LINE:', line); continue; }
        if (msg.id && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(`RPC ${p.method} error: ${msg.error.message}`));
          else p.resolve(msg.result);
        }
      }
    });
    this.proc.stderr.on('data', c => { this.stderr += c.toString('utf8'); });
  }
  send(method, params = {}, timeoutMs = 120000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(`Timeout waiting for ${method}`)); }
      }, timeoutMs);
      this.pending.set(id, {
        method,
        resolve: r => { clearTimeout(t); resolve(r); },
        reject: e => { clearTimeout(t); reject(e); }
      });
      this.proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }
  sendRaw(line) {
    this.proc.stdin.write(line + '\n');
  }
  async waitForRawError(timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Timed out waiting for parse error')), timeoutMs);
      const onData = chunk => {
        const lines = chunk.toString('utf8').split('\n').map(s => s.trim()).filter(Boolean);
        for (const line of lines) {
          try {
            const msg = JSON.parse(line);
            if (msg.id === null && msg.error) {
              clearTimeout(t);
              this.proc.stdout.off('data', onData);
              resolve(msg);
              return;
            }
          } catch (_) {}
        }
      };
      this.proc.stdout.on('data', onData);
    });
  }
  notify(method, params = {}) {
    this.proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
  }
  async tool(name, args = {}, timeoutMs = 120000) {
    const res = await this.send('tools/call', { name, arguments: args }, timeoutMs);
    const txt = res.content && res.content.find(c => c.type === 'text');
    let parsed = null;
    if (txt) { try { parsed = JSON.parse(txt.text); } catch (_) { parsed = txt.text; } }
    return { raw: res, isError: Boolean(res.isError), data: parsed };
  }
  async close() {
    try { await this.tool('app_close', {}, 10000); } catch (_) {}
    try { this.proc.stdin.end(); } catch (_) {}
    await new Promise(r => {
      if (this.proc.exitCode !== null) return r();
      const t = setTimeout(() => { try { this.proc.kill(); } catch (_) {} r(); }, 3000);
      this.proc.once('exit', () => { clearTimeout(t); r(); });
    });
  }
}

let passed = 0, failed = 0, skipped = 0;
// PDFC_SHARD="1/4" runs the setup checks plus every 4th remaining check, so shards can run in parallel (see mcp/test-all.js)
const [SHARD, SHARDS] = (process.env.PDFC_SHARD || '1/1').split('/').map(Number);
const SETUP = /^(protocol: initialize|app_launch|pdf_create \((txt2pdf|html2pdf)\)|pdf_merge$|zero console)/;
let checkNo = 0;
async function check(name, fn) {
  if (!SETUP.test(name) && (checkNo++ % SHARDS) + 1 !== SHARD) return;
  const t0 = Date.now();
  const tag = () => (process.env.PDFC_SHARD ? `@@${name}@@${Date.now() - t0}` : '');
  try {
    const note = await fn();
    console.log(`PASS: ${name}${note ? ' (' + note + ')' : ''}${tag()}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name} -> ${String(err.message).replace(/\n/g, ' ')}${tag()}`);
    failed++;
  }
}

(async () => {
  const client = new McpClient();
  let samplePdf = null;
  let samplePdf2 = null;
  let protectedPdf = null;
  try {
    await check('protocol: initialize', async () => {
      const r = await client.send('initialize', {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'test-client', version: '1.0' }
      });
      assert.strictEqual(r.protocolVersion, '2025-03-26');
      assert.strictEqual(r.serverInfo.name, 'pdf-controller-mcp');
      client.notify('notifications/initialized');
      return r.serverInfo.name;
    });

    await check('protocol: tools/list', async () => {
      const r = await client.send('tools/list');
      assert.ok(r.tools.length >= 38, `Expected >=38 tools, got ${r.tools.length}`);
      return `${r.tools.length} tools`;
    });

    await check('protocol: resources & prompts', async () => {
      const res = await client.send('resources/list');
      assert.ok(res.resources.length >= 3);
      const tmpl = await client.send('resources/templates/list');
      assert.ok(tmpl.resourceTemplates.some(x => x.uriTemplate === 'pdf://tool/{id}'));
      const t = await client.send('resources/read', { uri: 'pdf://tools' });
      const arr = JSON.parse(t.contents[0].text);
      assert.strictEqual(arr.length, 59);
      const cats = new Set(arr.map(x => x.category));
      assert.ok(cats.size >= 7, `Expected >=7 real categories, got: ${[...cats].join(', ')}`);
      const cmp = arr.find(x => x.id === 'compare');
      assert.strictEqual(cmp.primaryAction, 'compare-go');
      const mt = await client.send('resources/read', { uri: 'pdf://tool/merge' });
      assert.strictEqual(JSON.parse(mt.contents[0].text).id, 'merge');
      const pr = await client.send('prompts/list');
      assert.ok(pr.prompts.length >= 3);
      const pg = await client.send('prompts/get', { name: 'verify_all_app_tools', arguments: {} });
      assert.ok(pg.messages.length === 1);
      return `59 tools, ${cats.size} categories, ${pr.prompts.length} prompts`;
    });

    await check('protocol: JSON-RPC edge cases (ping, -32700, -32601, unknown tool)', async () => {
      const ping = await client.send('ping');
      assert.deepStrictEqual(ping, {});
      let unknownMethodErr = null;
      try { await client.send('no_such_method'); } catch (e) { unknownMethodErr = e.message; }
      assert.match(unknownMethodErr || '', /Method not found/i);
      const badTool = await client.tool('nonexistent_tool');
      assert.strictEqual(badTool.isError, true);
      const parseWait = client.waitForRawError();
      client.sendRaw('{not json');
      const pe = await parseWait;
      assert.strictEqual(pe.error.code, -32700);
      return 'ping + -32700 + -32601 + isError OK';
    });

    await check('app_status (cold)', async () => {
      const r = await client.tool('app_status');
      assert.ok(!r.isError);
      assert.strictEqual(r.data.running, false);
      assert.strictEqual(r.data.catalogCount, 59);
      assert.strictEqual(r.data.activeToolCount, 55);
      assert.ok(r.data.browserFound, 'Chrome/Edge must be found');
      return path.basename(r.data.browserFound);
    });

    await check('app_launch (headless browser)', async () => {
      const r = await client.tool('app_launch', { headless: true }, 60000);
      assert.ok(!r.isError, JSON.stringify(r.data));
      assert.strictEqual(r.data.launched, true);
      assert.strictEqual(r.data.toolCount, 55);
      return `libs: PDFLib=${r.data.libs.PDFLib} pdfjs=${r.data.libs.pdfjsLib} JSZip=${r.data.libs.JSZip}`;
    });

    const st0 = (await client.tool('app_status')).data;
    const hasLibs = st0.libs && st0.libs.PDFLib && st0.libs.pdfjsLib && st0.libs.JSZip;

    await check('app_run_self_test', async () => {
      const r = await client.tool('app_run_self_test', {}, 30000);
      if (!hasLibs) {
        return `SKIP libs offline (${r.data.failed} failed due to missing CDN libs)`;
      }
      assert.ok(!r.isError && r.data.ok, JSON.stringify(r.data));
      return `${r.data.total} checks passed`;
    });

    await check('app UI controls: theme, layout, prefs, fav, history', async () => {
      const t1 = await client.tool('app_set_theme', { mode: 'dark' });
      assert.strictEqual(t1.data.theme, 'dark');
      const t2 = await client.tool('app_set_theme', { mode: 'light' });
      assert.strictEqual(t2.data.theme, 'light');
      const l1 = await client.tool('app_set_layout', { mode: 'classic' });
      assert.strictEqual(l1.data.layout, 'classic');
      const l2 = await client.tool('app_set_layout', { mode: 'app' });
      assert.strictEqual(l2.data.layout, 'app');
      const p1 = await client.tool('app_set_preferences', { prefix: 'MCP_', date: true });
      assert.strictEqual(p1.data.preferences.prefix, 'MCP_');
      await client.tool('app_set_preferences', { prefix: '', date: false });
      const fv = await client.tool('app_toggle_favorite', { tool: 'merge' });
      assert.strictEqual(fv.data.favorite, true);
      const fv2 = await client.tool('app_toggle_favorite', { tool: 'merge' });
      assert.strictEqual(fv2.data.favorite, false);
      return 'all toggled cleanly';
    });

    await check('app_screenshot', async () => {
      const shotPath = path.join(TMP_OUT, 'home.png');
      const r = await client.tool('app_screenshot', { savePath: shotPath });
      assert.ok(!r.isError);
      const img = r.raw.content.find(c => c.type === 'image');
      assert.ok(img && img.data && img.data.length > 1000);
      assert.ok(fs.existsSync(shotPath));
      return `${Math.round(fs.statSync(shotPath).size / 1024)} KB PNG`;
    });

    await check('ui_inspect_tool (all 55 active tools accessible)', async () => {
      const list = (await client.tool('app_list_tools', { includeHidden: false })).data.tools;
      const broken = [];
      for (const t of list) {
        const op = await client.tool('app_open_tool', { tool: t.id });
        const insp = await client.tool('ui_inspect_tool', { tool: t.id });
        if (op.isError || insp.isError || !insp.data.ok) broken.push(t.id);
      }
      assert.strictEqual(broken.length, 0, `Broken tools: ${broken.join(', ')}`);
      return `all ${list.length}/55 panels opened & inspected`;
    });

    await check('app_open_tool rejects hidden tool cleanly', async () => {
      const r = await client.tool('app_open_tool', { tool: 'certsign' });
      assert.strictEqual(r.isError, true);
      assert.match(r.data.error, /hidden/i);
      return 'rejected as expected';
    });

    await check('app_search_tools (aliases + fuzzy matching)', async () => {
      const pw = await client.tool('app_search_tools', { query: 'password' });
      assert.ok(pw.data.some(t => t.id === 'protect') && pw.data.some(t => t.id === 'unlock'), JSON.stringify(pw.data));
      const sh = await client.tool('app_search_tools', { query: 'shrink' });
      assert.ok(sh.data.some(t => t.id === 'compress'), JSON.stringify(sh.data));
      const fz = await client.tool('app_search_tools', { query: 'comprs' });
      assert.ok(fz.data.some(t => t.id === 'compress'), JSON.stringify(fz.data));
      return 'alias & fuzzy search OK';
    });

    await check('ui_press_key (Ctrl+K opens palette, Escape closes it)', async () => {
      await client.tool('ui_press_key', { key: 'k', modifiers: ['ctrl'] });
      await new Promise(r => setTimeout(r, 150));
      const s1 = await client.tool('app_screenshot');
      assert.ok(!s1.isError);
      await client.tool('ui_press_key', { key: 'Escape' });
      await new Promise(r => setTimeout(r, 120));
      return 'Ctrl+K & Escape dispatched';
    });

    if (!hasLibs) {
      console.log('SKIP: PDF generation/manipulation workflow tests (CDN libraries PDFLib/pdf.js/JSZip did not load in offline environment).');
      skipped++;
    } else {
      await check('pdf_create (txt2pdf)', async () => {
        const r = await client.tool('pdf_create', {
          operation: 'txt2pdf',
          text: '# MCP Test Document\n\nHello from **PDF Controller MCP**!\n\n- Item 1\n- Item 2\n\nSecond paragraph with searchable keyword: QUOKKA42.',
          outputPath: path.join(TMP_OUT, 'sample1.pdf')
        });
        assert.ok(!r.isError && r.data.ok, JSON.stringify(r.data));
        assert.strictEqual(r.data.savedFiles.length, 1);
        samplePdf = r.data.savedFiles[0].savedTo;
        assert.ok(fs.statSync(samplePdf).size > 500);
        return `${fs.statSync(samplePdf).size} bytes`;
      });

      await check('pdf_create (html2pdf)', async () => {
        const r = await client.tool('pdf_create', {
          operation: 'html2pdf',
          text: '<h1>Second PDF</h1><p>This is page content for merge and compare testing.</p>',
          outputPath: path.join(TMP_OUT, 'sample2.pdf')
        });
        assert.ok(!r.isError && r.data.ok, JSON.stringify(r.data));
        samplePdf2 = r.data.savedFiles[0].savedTo;
        return `${fs.statSync(samplePdf2).size} bytes`;
      });

      await check('pdf_merge', async () => {
        const r = await client.tool('pdf_merge', {
          files: [samplePdf, samplePdf2],
          bookmarks: true,
          outputPath: path.join(TMP_OUT, 'merged.pdf')
        });
        assert.ok(!r.isError && r.data.ok, JSON.stringify(r.data));
        assert.match(r.data.status, /2 files, 2 pages/i);
        return r.data.status.slice(0, 70);
      });

      await check('pdf_split (range)', async () => {
        const r = await client.tool('pdf_split', {
          file: path.join(TMP_OUT, 'merged.pdf'),
          mode: 'range',
          range: '1',
          outputPath: path.join(TMP_OUT, 'split-p1.pdf')
        });
        assert.ok(!r.isError && r.data.ok, JSON.stringify(r.data));
        return r.data.status.slice(0, 60);
      });

      await check('pdf_edit_pages (rotate, rmpages, expages, nup, resize, crop)', async () => {
        const merged = path.join(TMP_OUT, 'merged.pdf');
        const rot = await client.tool('pdf_edit_pages', {
          operation: 'rotate', file: samplePdf, controls: { 'rotate-angle': '90' }, outputPath: path.join(TMP_OUT, 'rotated.pdf')
        });
        assert.ok(!rot.isError && rot.data.ok, JSON.stringify(rot.data));
        const rm = await client.tool('pdf_edit_pages', {
          operation: 'rmpages', file: merged, controls: { 'rmpages-range': '2' }, outputPath: path.join(TMP_OUT, 'rmp.pdf')
        });
        assert.ok(!rm.isError && rm.data.ok, JSON.stringify(rm.data));
        const ex = await client.tool('pdf_edit_pages', {
          operation: 'expages', file: merged, controls: { 'expages-range': '1' }, outputPath: path.join(TMP_OUT, 'exp.pdf')
        });
        assert.ok(!ex.isError && ex.data.ok, JSON.stringify(ex.data));
        const nup = await client.tool('pdf_edit_pages', {
          operation: 'nup', file: merged, controls: { 'nup-n': '2' }, outputPath: path.join(TMP_OUT, 'nup.pdf')
        });
        assert.ok(!nup.isError && nup.data.ok, JSON.stringify(nup.data));
        const rsz = await client.tool('pdf_edit_pages', {
          operation: 'resize', file: samplePdf, controls: { 'resize-size': 'Letter' }, outputPath: path.join(TMP_OUT, 'resized.pdf')
        });
        assert.ok(!rsz.isError && rsz.data.ok, JSON.stringify(rsz.data));
        const crp = await client.tool('pdf_edit_pages', {
          operation: 'crop', file: samplePdf, controls: { 'crop-t': 10, 'crop-b': 10 }, outputPath: path.join(TMP_OUT, 'cropped.pdf')
        });
        assert.ok(!crp.isError && crp.data.ok, JSON.stringify(crp.data));
        return '6/6 page ops OK';
      });

      await check('pdf_split (every N pages)', async () => {
        const r = await client.tool('pdf_split', {
          file: path.join(TMP_OUT, 'merged.pdf'),
          mode: 'every',
          every: 1,
          outputDir: TMP_OUT
        });
        assert.ok(!r.isError && r.data.ok, JSON.stringify(r.data));
        assert.ok(r.data.savedFiles.length >= 1);
        return `${r.data.savedFiles.length} output(s)`;
      });

      await check('pdf_stamp_annotate (watermark, pagenum, hf, metadata, bookmarks)', async () => {
        const merged = path.join(TMP_OUT, 'merged.pdf');
        const wm = await client.tool('pdf_stamp_annotate', {
          operation: 'watermark', file: samplePdf, controls: { 'watermark-text': 'MCP CHECK', 'watermark-size': 36 }, outputPath: path.join(TMP_OUT, 'watermarked.pdf')
        });
        assert.ok(!wm.isError && wm.data.ok, JSON.stringify(wm.data));
        const pn = await client.tool('pdf_stamp_annotate', {
          operation: 'pagenum', file: merged, controls: { 'pagenum-format': 'n-of-total' }, outputPath: path.join(TMP_OUT, 'numbered.pdf')
        });
        assert.ok(!pn.isError && pn.data.ok, JSON.stringify(pn.data));
        const hf = await client.tool('pdf_stamp_annotate', {
          operation: 'hf', file: merged, controls: { 'hf-hl': 'MCP Header', 'hf-fr': 'MCP Footer' }, outputPath: path.join(TMP_OUT, 'hf.pdf')
        });
        assert.ok(!hf.isError && hf.data.ok, JSON.stringify(hf.data));
        const md = await client.tool('pdf_stamp_annotate', {
          operation: 'metadata', file: samplePdf, controls: { 'meta-title': 'MCP Verified', 'meta-author': 'Tester' }, outputPath: path.join(TMP_OUT, 'meta.pdf')
        });
        assert.ok(!md.isError && md.data.ok, JSON.stringify(md.data));
        const bm = await client.tool('pdf_stamp_annotate', {
          operation: 'bookmarks', file: merged, preActions: ['bm-perpage'], outputPath: path.join(TMP_OUT, 'bm.pdf')
        });
        assert.ok(!bm.isError && bm.data.ok, JSON.stringify(bm.data));
        return '5/5 stamp/annotate ops OK';
      });

      await check('pdf_extract (extract-text)', async () => {
        const r = await client.tool('pdf_extract', {
          operation: 'extract-text',
          file: samplePdf,
          outputPath: path.join(TMP_OUT, 'out.txt')
        });
        assert.ok(!r.isError && r.data.ok, JSON.stringify(r.data));
        const txt = fs.readFileSync(path.join(TMP_OUT, 'out.txt'), 'utf8');
        assert.ok(txt.includes('QUOKKA42'), `Expected QUOKKA42 in extracted text: ${txt.slice(0, 200)}`);
        return 'verified QUOKKA42 extracted';
      });

      await check('pdf_extract (pdf2md)', async () => {
        const r = await client.tool('pdf_extract', {
          operation: 'pdf2md',
          file: samplePdf,
          outputPath: path.join(TMP_OUT, 'out.md')
        });
        assert.ok(!r.isError && r.data.ok, JSON.stringify(r.data));
        const md = fs.readFileSync(path.join(TMP_OUT, 'out.md'), 'utf8');
        assert.ok(md.includes('QUOKKA42'));
        return `${md.length} chars`;
      });

      await check('pdf_compress', async () => {
        const r = await client.tool('pdf_compress', {
          files: [path.join(TMP_OUT, 'merged.pdf')],
          level: 'medium',
          outputPath: path.join(TMP_OUT, 'compressed.pdf')
        });
        assert.ok(!r.isError && r.data.ok, JSON.stringify(r.data));
        return r.data.status.slice(0, 70);
      });

      await check('pdf_extract (pdf2png) -> pdf_create (png2pdf)', async () => {
        const p2i = await client.tool('pdf_extract', {
          operation: 'pdf2png',
          file: samplePdf,
          outputPath: path.join(TMP_OUT, 'page1.png')
        });
        assert.ok(!p2i.isError && p2i.data.ok && p2i.data.savedFiles.length === 1, JSON.stringify(p2i.data));
        const pngFile = p2i.data.savedFiles[0].savedTo;
        const i2p = await client.tool('pdf_create', {
          operation: 'png2pdf',
          files: [pngFile],
          outputPath: path.join(TMP_OUT, 'from-png.pdf')
        });
        assert.ok(!i2p.isError && i2p.data.ok && i2p.data.savedFiles.length === 1, JSON.stringify(i2p.data));
        return `${fs.statSync(pngFile).size}B PNG -> ${i2p.data.savedFiles[0].size}B PDF`;
      });

      await check('pdf_protect_unlock (protect, unlock, clean, repair)', async () => {
        const p = await client.tool('pdf_protect_unlock', {
          operation: 'protect',
          file: samplePdf,
          controls: { 'protect-pw-on': true, 'protect-pw': 'TestPass#99', 'protect-pw2': 'TestPass#99', 'protect-banner': 'none' },
          outputPath: path.join(TMP_OUT, 'protected.pdf')
        });
        assert.ok(!p.isError && p.data.ok, JSON.stringify(p.data));
        protectedPdf = p.data.savedFiles[0].savedTo;

        const u = await client.tool('pdf_protect_unlock', {
          operation: 'unlock',
          file: protectedPdf,
          controls: { 'ul-pw': 'TestPass#99' },
          outputPath: path.join(TMP_OUT, 'unlocked.pdf')
        });
        assert.ok(!u.isError && u.data.ok, JSON.stringify(u.data));

        const cl = await client.tool('pdf_protect_unlock', {
          operation: 'clean',
          file: samplePdf,
          controls: { 'cl-meta': true },
          outputPath: path.join(TMP_OUT, 'cleaned.pdf')
        });
        assert.ok(!cl.isError && cl.data.ok, JSON.stringify(cl.data));

        const rp = await client.tool('pdf_protect_unlock', {
          operation: 'repair',
          file: samplePdf,
          outputPath: path.join(TMP_OUT, 'repaired.pdf')
        });
        assert.ok(!rp.isError && rp.data.ok, JSON.stringify(rp.data));
        return 'protect/unlock/clean/repair OK';
      });

      await check('pdf_inspect_verify (access, pdfa, pdfstd, comments, searchidx)', async () => {
        const ax = await client.tool('pdf_inspect_verify', {
          operation: 'access', files: [samplePdf], expectDownload: true, action: 'ax-report'
        });
        assert.ok(!ax.isError && ax.data.ok, JSON.stringify(ax.data));
        const pa = await client.tool('pdf_inspect_verify', {
          operation: 'pdfa', files: [samplePdf], action: 'pdfa-check', expectDownload: false
        });
        assert.ok(!pa.isError && pa.data.ok, JSON.stringify(pa.data));
        const st = await client.tool('pdf_inspect_verify', {
          operation: 'pdfstd', files: [samplePdf], action: 'std-check', expectDownload: false
        });
        assert.ok(!st.isError && st.data.ok && st.data.reports.length > 0, JSON.stringify(st.data));
        const cm = await client.tool('pdf_inspect_verify', {
          operation: 'comments', files: [samplePdf], action: 'cm-list', expectDownload: false
        });
        assert.ok(!cm.isError && cm.data.ok, JSON.stringify(cm.data));
        const ix = await client.tool('pdf_inspect_verify', {
          operation: 'searchidx', files: [samplePdf], controls: { 'ix-q': 'QUOKKA42' }, action: 'ix-search', expectDownload: false
        });
        assert.ok(!ix.isError && ix.data.ok, JSON.stringify(ix.data));
        return '5/5 inspect tools OK';
      });

      await check('pdf_run_tool (prodprep pp-check & summ)', async () => {
        const pp = await client.tool('pdf_run_tool', {
          tool: 'prodprep', files: [samplePdf], action: 'pp-check', expectDownload: false
        });
        assert.ok(!pp.isError && pp.data.ok, JSON.stringify(pp.data));
        const sm = await client.tool('pdf_run_tool', {
          tool: 'summ', files: [samplePdf], expectDownload: false
        });
        assert.ok(!sm.isError && sm.data.ok, JSON.stringify(sm.data));
        return 'prodprep & summ OK';
      });

      await check('ui_canvas_action (redact drag box + apply)', async () => {
        await client.tool('ui_upload_files', { tool: 'redact', files: [samplePdf] });
        const drag = await client.tool('ui_canvas_action', {
          tool: 'redact',
          selector: 'redact-overlay',
          action: 'drag',
          points: [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.2 }]
        });
        assert.ok(!drag.isError && drag.data.ok, JSON.stringify(drag.data));
        await new Promise(r => setTimeout(r, 150));
        const dlBefore = (await client.tool('downloads_list')).data.length;
        const clk = await client.tool('ui_click', { tool: 'redact', target: 'redact-go' });
        assert.ok(!clk.isError && clk.data.ok, JSON.stringify(clk.data));
        const wait = await client.tool('ui_wait_for_job', {
          tool: 'redact', expectDownload: true, afterDownloadCount: dlBefore, timeoutMs: 45000
        });
        assert.ok(!wait.isError && wait.data.done && wait.data.newDownloads.length >= 1, JSON.stringify(wait.data));
        return 'canvas drag -> redacted PDF OK';
      });

      await check('pdf_inspect_verify (compare validation + real diff)', async () => {
        const bad = await client.tool('pdf_inspect_verify', { operation: 'compare', files: [samplePdf] });
        assert.strictEqual(bad.isError, true);
        const cmp = await client.tool('pdf_inspect_verify', {
          operation: 'compare',
          files: [samplePdf],
          compareWith: samplePdf2,
          expectDownload: false
        });
        assert.ok(!cmp.isError && cmp.data.ok, JSON.stringify(cmp.data));
        return cmp.data.status.slice(0, 60);
      });

      await check('downloads_use_in_tool (default + custom selector) & save/clear/history', async () => {
        const dls = (await client.tool('downloads_list')).data;
        assert.ok(dls.length >= 5, `Expected >=5 downloads, got ${dls.length}`);
        const pdfs = dls.filter(d => /\.pdf$/i.test(d.name));
        const pipe = await client.tool('downloads_use_in_tool', { id: pdfs[0].id, tool: 'metadata' });
        assert.ok(!pipe.isError && pipe.data.ok, JSON.stringify(pipe.data));
        const pipe2 = await client.tool('downloads_use_in_tool', { id: pdfs[1].id, tool: 'compare', selector: 'compare-input-b' });
        assert.ok(!pipe2.isError && pipe2.data.ok && pipe2.data.via === 'DataTransfer', JSON.stringify(pipe2.data));
        const saved = await client.tool('downloads_save', { id: pdfs[0].id, outputPath: path.join(TMP_OUT, 'resaved.pdf') });
        assert.ok(!saved.isError && fs.existsSync(saved.data.savedTo));
        const hist = await client.tool('app_get_history');
        assert.ok(Array.isArray(hist.data) && hist.data.length >= 1);
        await client.tool('app_clear_history');
        await client.tool('downloads_clear');
        const after = (await client.tool('downloads_list')).data;
        assert.strictEqual(after.length, 0);
        return `chained ${pdfs[0].name} -> metadata & compare-input-b, cleared cleanly`;
      });

      await check('zero console/page errors across all runs', async () => {
        const errs = await client.tool('app_get_console_logs', { level: 'pageerror' });
        const rej = await client.tool('app_get_console_logs', { level: 'unhandledrejection' });
        assert.strictEqual(errs.data.count, 0, JSON.stringify(errs.data.logs));
        assert.strictEqual(rej.data.count, 0, JSON.stringify(rej.data.logs));
        return '0 pageerrors, 0 unhandledrejections';
      });
    }
  } finally {
    await client.close();
    try { fs.rmSync(TMP_OUT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\nMCP TEST SUMMARY: ${passed} passed, ${failed} failed, ${skipped} skipped`);
  if (failed > 0) process.exit(1);
})();
