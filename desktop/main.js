'use strict';

const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const path = require('node:path');

const INDEX_HTML = path.join(__dirname, 'www', 'index.html');
const ICON_PATH = path.join(__dirname, 'www', 'icon.png');
const REPO_URL = 'https://github.com/A2004-a/pdf-controller';

function isAllowedExternal(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch (_) {
    return false;
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 380,
    minHeight: 520,
    title: 'PDF Controller',
    icon: ICON_PATH,
    backgroundColor: '#f4f7f6',
    autoHideMenuBar: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  // Open external links safely in the OS default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternal(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://') && isAllowedExternal(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // Let users save generated PDFs/ZIPs cleanly via native Save dialog
  win.webContents.session.on('will-download', (event, item) => {
    const filename = item.getFilename() || 'output.pdf';
    item.setSaveDialogOptions({
      title: 'Save file',
      defaultPath: path.join(app.getPath('downloads'), filename)
    });
  });

  win.loadFile(INDEX_HTML);
  return win;
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'New Window', accelerator: 'CmdOrCtrl+Shift+N', click: () => createWindow() },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' }
      ]
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' }
      ]
    },
    {
      label: 'Help',
      submenu: [
        { label: 'GitHub Repository', click: () => shell.openExternal(REPO_URL) },
        { label: 'Report an Issue', click: () => shell.openExternal(REPO_URL + '/issues') },
        { type: 'separator' },
        {
          label: 'About PDF Controller',
          click: () => {
            dialog.showMessageBox({
              type: 'info',
              title: 'About PDF Controller',
              message: `PDF Controller v${app.getVersion()}`,
              detail: '100% client-side PDF toolkit — 55 active tools, zero uploads.'
            });
          }
        }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  app.setName('PDF Controller');
  buildMenu();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
