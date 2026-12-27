'use strict';
// The page gets a few named file actions and nothing else: no Node.js, no raw IPC.
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const call = k => (...a) => ipcRenderer.invoke('fs:' + k, ...a).catch(e => { throw new Error(String(e.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); });
const EVENTS = new Set(['open', 'cmd', 'save-all']);
contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  read: call('read'), write: call('write'), openDialog: call('openDialog'), saveAs: call('saveAs'), recent: call('recent'),
  pathOf: f => { try { const p = webUtils.getPathForFile(f); if (p) ipcRenderer.send('dropped', p); return p || null; } catch (_) { return null; } },
  state: s => ipcRenderer.send('state', { visible: !!s.visible, name: s.name || '', path: s.path || '', dirty: (s.dirty || []).map(String), cur: !!s.cur }),
  ready: () => ipcRenderer.send('ready'), closeAnswer: ok => ipcRenderer.send('close-answer', !!ok),
  on: (ch, fn) => { if (EVENTS.has(ch)) ipcRenderer.on(ch, (_, v) => fn(v)); }
});
