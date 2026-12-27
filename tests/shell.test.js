'use strict';
// Home, navigation, search and every tool page: wide, phone width and dark.
const { test, before, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { R } = require('./helpers'), { openApp } = require(R + '/mcp/app-session.js');
let s; const ev = x => s.eval(x, 30000), wait = ms => new Promise(r => setTimeout(r, ms));
const EMOJI = '/[\\u{1F000}-\\u{1FAFF}]/u';
before(async () => { s = await openApp({ hookSource: fs.readFileSync(R + '/mcp/page-hook.js', 'utf8') }); for (let i = 0; i < 60 && !(await ev("!!document.querySelector('.pcs-start')")); i++) await wait(50); });
after(() => s && s.close());
test('Home has one clear start action, no emoji and no sideways scroll', async () => {
  assert.equal(await ev("document.querySelectorAll('.pcs-open').length"), 1); assert.equal(await ev(EMOJI + ".test(document.getElementById('pk-shell')?.innerText||document.querySelector('.pcs-start').parentNode.parentNode.innerText)"), false); assert.equal(await ev('document.documentElement.scrollWidth<=innerWidth'), true);
});
test('sidebar pages open and mark the current one', async () => {
  for (const t of ['Files', 'Tools', 'Settings', 'Home']) { await ev(`[...document.querySelectorAll('#pk-nav button')].find(b=>b.textContent.trim()==='${t}').click()`); await wait(40); assert.equal(await ev("document.querySelector('#pk-nav button.on').textContent.trim()"), t); }
});
test('the tools list shows all 55 tools, also past the first 15 results', async () => {
  await ev("[...document.querySelectorAll('#pk-nav button')].find(b=>b.textContent.trim()==='Tools').click()"); await wait(60); assert.equal(await ev("[...document.querySelectorAll('.pk-tile')].filter(x=>x.offsetWidth).length"), 55);
  await ev("(()=>{const i=[...document.querySelectorAll('input')].find(x=>x.offsetWidth&&/search/i.test(x.placeholder));i.value='pdf';i.dispatchEvent(new Event('input',{bubbles:true}))})()"); await wait(200); const [all, seen] = await ev("(()=>{const t=[...document.querySelectorAll('.pk-tile')];return [t.length,t.filter(x=>x.offsetWidth).length]})()"); assert.equal(all, 55); assert.ok(seen > 15 && seen < 55, String(seen));
});
for (const [name, w, h] of [['wide', 1280, 820], ['phone', 390, 844]]) test('every tool page fits: ' + name, async () => {
  await s.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await wait(150); const ids = await ev("window.__pdfcMcp.listTools().filter(t=>!t.hidden).map(t=>t.id)"); assert.equal(ids.length, 55); const bad = [];
  for (const id of ids) { await ev(`window.__pdfcMcp.openTool('${id}')`); await wait(25); const o = await ev(`(()=>{const p=document.getElementById('${id}'),o=[];if(document.documentElement.scrollWidth>innerWidth)o.push('scrolls sideways');if(!p.offsetHeight)o.push('empty');if(${EMOJI}.test(p.innerText))o.push('emoji');p.querySelectorAll('button,select,input:not([type=file])').forEach(e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height||e.closest('[style*="overflow"]'))return;if(r.right>innerWidth+1||r.left<-1)o.push('outside: '+(e.id||e.textContent.trim()));else if(e.tagName==='SELECT'&&e.selectedOptions[0]&&innerWidth>900){const c=getComputedStyle(e),x=document.createElement('canvas').getContext('2d');x.font=c.fontWeight+' '+c.fontSize+' '+c.fontFamily;if(x.measureText(e.selectedOptions[0].text).width>e.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight)+1)o.push('menu text cut off: '+e.id)}else if(e.tagName==='BUTTON'&&e.scrollWidth>e.clientWidth+2)o.push('cut off: '+(e.id||e.textContent.trim()))});return o})()`); if (o.length) bad.push(id + ': ' + o.slice(0, 4).join(', ')); }
  assert.deepEqual(bad, []);
});
test('text is readable in light and dark (contrast 4.5 or more)', async () => {
  await s.send('Emulation.clearDeviceMetricsOverride'); const bad = [];
  for (const m of ['light', 'dark']) { await ev(`window.__pdfcMcp.setTheme('${m}')`); await wait(300); for (const id of ['merge', 'protect', 'pagenum', 'compare', 'crop', 'workflow', 'askpdf', 'editpdf']) { await ev(`window.__pdfcMcp.openTool('${id}')`); await wait(200); bad.push(...await ev(`(()=>{const P=c=>{const m=c.match(/[\\d.]+/g).map(Number);if(/^color\\(/.test(c))for(let i=0;i<3;i++)m[i]*=255;return m.length<4?[...m,1]:m},L=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])},o=[];document.getElementById('${id}').querySelectorAll('h2,p,label,button,.hint,.ux-why,select').forEach(e=>{if(!e.offsetWidth||e.disabled||!e.textContent.trim()||e.closest(':disabled'))return;let b=[255,255,255,0],n=e,op=1;for(let k=e;k;k=k.parentElement)op*=+getComputedStyle(k).opacity;if(op<.99)return;const st=[];while(n){const c=P(getComputedStyle(n).backgroundColor);if(getComputedStyle(n).backgroundImage.includes('gradient'))return;st.push(c);if(c[3]===1)break;n=n.parentElement}b=st.pop()||[255,255,255,1];while(st.length){const c=st.pop();b=b.map((v,i)=>i<3?c[i]*c[3]+v*(1-c[3]):1)}const f=P(getComputedStyle(e).color),x=L(f),y=L(b),r=(Math.max(x,y)+.05)/(Math.min(x,y)+.05);if(r<4.5)o.push('${m} ${id} '+(e.id||e.className||e.tagName)+' '+r.toFixed(1))});return o})()`)); } }
  await ev("window.__pdfcMcp.setTheme('light')"); assert.deepEqual([...new Set(bad)], []);
});
test('every tool has its own icon, readable in light and dark', async () => {
  const r = await ev("window.__pdfcMcp.listTools().filter(t=>!t.hidden).map(t=>[t.id,ToolIcons.has(t.id),ToolIcons.markup(t.id)])"); assert.equal(r.length, 55); assert.deepEqual(r.filter(x => !x[1]).map(x => x[0]), []); assert.equal(new Set(r.map(x => x[2])).size, 55, 'no two tools share an icon');
  for (const m of ['light', 'dark']) { await ev(`window.__pdfcMcp.setTheme('${m}')`); await wait(60); const low = await ev("(()=>{const L=h=>{const n=parseInt(h.slice(1),16);return [n>>16,n>>8&255,n&255].map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0)};return ['convert','organize','optimize','edit','security','workflows','review','intel'].filter(c=>{const e=document.createElement('i');e.className='ti ti-'+c;document.body.append(e);const g=getComputedStyle(e),a=L(g.getPropertyValue('--tc').trim()),b=L(g.getPropertyValue('--tb').trim());e.remove();return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)<4.5})})()"); assert.deepEqual(low, [], m); }
  await ev("window.__pdfcMcp.setTheme('light')");
});
test('sidebar shortcuts, path and related tools', async () => {
  await s.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 820, deviceScaleFactor: 1, mobile: false }); await wait(100); await ev("document.body.classList.contains('sw')||document.getElementById('pk-sidetoggle').click()");
  await ev("window.__pdfcMcp.openTool('merge')"); await wait(60); assert.equal(await ev("document.querySelectorAll('#pk-rel .pk-tile').length"), 4); assert.equal(await ev("document.querySelector('#pk-quick .cur').textContent.trim()"), 'Merge'); assert.equal(await ev("document.querySelectorAll('#merge h2 .ti').length"), 1);
  await ev("document.querySelector('#pk-rel .pk-tile').click()"); await wait(60); assert.equal(await ev("document.querySelector('#tabs [aria-selected=true]').dataset.panel"), 'organize'); await ev("document.querySelector('.pk-up').click()"); await wait(60); assert.equal(await ev("document.body.classList.contains('in-tool')"), false); assert.equal(await ev("document.querySelector('.pk-title').textContent"), 'Tools');
});
test('no script errors while visiting everything', async () => { assert.deepEqual(await ev("window.__pdfcMcp.getLogs().filter(l=>['pageerror','unhandledrejection','error'].includes(l.level))"), []); });

// the hidden app must never outlive its assistant or show an error window
const { spawn } = require('node:child_process'), os = require('node:os'), path = require('node:path'), { findApp } = require(R + '/mcp/app-session.js');
const alive = pid => { try { process.kill(pid, 0); return true; } catch (_) { return false; } }, gone = async (pid, ms) => { const t = Date.now(); while (alive(pid) && Date.now() - t < ms) await wait(50); const ok = !alive(pid); if (!ok) process.kill(pid, 'SIGKILL'); return ok; };
const hidden = parent => { const a = findApp(), d = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfc-')); return [a.exe, [...a.args, '--mcp-headless', '--mcp-parent=' + parent, '--mcp-socket=' + d + '/s', '--user-data-dir=' + d]]; };
test('the hidden app leaves quietly when nobody reads its messages any more', async () => {
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; const [exe, args] = hidden(process.pid), p = spawn(exe, args, { stdio: ['ignore', 'pipe', 'ignore'], env }); const code = new Promise(r => p.once('exit', r)); p.stdout.destroy();
  assert.equal(await gone(p.pid, 8000), true, 'still running'); assert.equal(await code, 0);
});
test('the hidden app leaves when its assistant is killed before connecting', async () => {
  const helper = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' }), env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; const [exe, args] = hidden(helper.pid), p = spawn(exe, args, { stdio: ['ignore', 'pipe', 'ignore'], env });
  await new Promise(r => p.stdout.on('data', d => /READY/.test(d) && r())); await wait(300); assert.equal(alive(p.pid), true, 'waits for a living assistant'); const dead = new Promise(r => helper.once('exit', r)); helper.kill('SIGKILL'); await dead; assert.equal(await gone(p.pid, 8000), true, 'still running');
});
