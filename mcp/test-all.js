#!/usr/bin/env node
'use strict';
// Runs test-mcp.js as parallel shards, each with its own server, browser profile and output folder.
const { spawn } = require('node:child_process');
const path = require('node:path');
const N = Math.max(1, Number(process.env.PDFC_TEST_JOBS) || 4);
const results = new Map();
const t0 = Date.now();
const run = i => new Promise(res => {
  const p = spawn(process.execPath, [path.join(__dirname, 'test-mcp.js')], { env: { ...process.env, PDFC_SHARD: `${i}/${N}` } });
  let out = '';
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.on('exit', code => {
    for (const ln of out.split('\n')) {
      const m = ln.match(/^(PASS|FAIL): ([^]*?)@@(.*)@@(\d+)$/);
      if (m && results.get(m[3])?.s !== 'FAIL') results.set(m[3], { s: m[1], ln: `${m[1]}: ${m[2].slice(0, 260)} [${(m[4] / 1000).toFixed(1)}s]` });
    }
    if (code && !/FAIL:/.test(out)) results.set(`shard ${i}`, { s: 'FAIL', ln: `FAIL: shard ${i} exited ${code}: ${out.slice(-400)}` });
    res();
  });
});
Promise.all(Array.from({ length: N }, (_, i) => run(i + 1))).then(() => {
  const all = [...results.values()];
  all.forEach(r => console.log(r.ln));
  const c = s => all.filter(r => r.s === s).length;
  console.log(`\nMCP TEST SUMMARY: ${c('PASS')} passed, ${c('FAIL')} failed, ${c('SKIP')} skipped in ${((Date.now() - t0) / 1000).toFixed(1)}s (${N} shards)`);
  process.exit(c('FAIL') ? 1 : 0);
});
