const { app, BrowserWindow, shell, ipcMain, dialog } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const DEV_URL = process.env.AVENQUIS_DEV_URL || 'http://localhost:3000';
const EXTERNAL_HOSTS = [
  'accounts.google.com',
  'mail.google.com',
  'myaccount.google.com',
  'bracbank.com',
  'facebook.com',
];

const CHROME_CANDIDATES = [
  process.env.AVENQUIS_CHROME_PATH,
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);

function isExternalHost(url) {
  try {
    const { hostname } = new URL(url);
    return EXTERNAL_HOSTS.some((h) => hostname === h || hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

function openInSystemChrome(url) {
  const parsed = new URL(url);
  if (!['http:', 'https:'].includes(parsed.protocol)) return false;

  const chromePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
  if (chromePath) {
    execFile(chromePath, [parsed.toString()], { windowsHide: false }, (err) => {
      if (err) shell.openExternal(parsed.toString());
    });
    return true;
  }
  shell.openExternal(parsed.toString());
  return true;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      partition: 'persist:avenquis-workspace',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternalHost(url)) {
      openInSystemChrome(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  win.webContents.on(
    'will-attach-webview',
    (_event, preferences) => {
      delete preferences.preload;
      preferences.nodeIntegration = false;
      preferences.contextIsolation = true;
      preferences.sandbox = true;
    }
  );

  win.webContents.on(
    'did-attach-webview',
    (_event, guest) => {
      guest.setWindowOpenHandler(({ url }) => {
        try {
          const target = new URL(url);

          if (!['http:', 'https:'].includes(target.protocol)) {
            return { action: 'deny' };
          }

          // Allow legitimate authentication popups.
          if (
            target.hostname === 'accounts.google.com' ||
            target.hostname.endsWith('.firebaseapp.com')
          ) {
            return {
              action: 'allow',
              overrideBrowserWindowOptions: {
                webPreferences: {
                  nodeIntegration: false,
                  contextIsolation: true,
                  sandbox: true
                }
              }
            };
          }

          if (!win.isDestroyed()) {
            win.webContents.send(
              'open-in-app-tab',
              target.href
            );
          }

          return { action: 'deny' };

        } catch {
          return { action: 'deny' };
        }
      });
    }
  );

  win.webContents.once('did-finish-load', () => {
    win.webContents.setZoomFactor(1);
  });

  win.loadURL(DEV_URL);
}

ipcMain.handle('open-external', async (_event, url) => {
  try {
    return openInSystemChrome(url);
  } catch {
    return false;
  }
});

ipcMain.handle('save-converted-file', async (event, url) => {
  try {
    if (!event.senderFrame ||
        event.senderFrame !== event.sender.mainFrame ||
        new URL(event.senderFrame.url).origin !== new URL(DEV_URL).origin) {
      throw new Error('Unauthorized request');
    }

    const u = new URL(url, DEV_URL);
    if (u.origin !== new URL(DEV_URL).origin ||
        u.pathname !== '/api/workspace/convert') {
      throw new Error('Invalid converter URL');
    }

    const id = u.searchParams.get('id') || '';
    const name = u.searchParams.get('file') || '';

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ||
        !['converted.docx', 'converted.xlsx', 'converted.pdf'].includes(name)) {
      throw new Error('Invalid file');
    }

    const base = fs.realpathSync(
      path.join(app.getPath('appData'), '..', 'Local',
        'AVENQUIS', 'Local-Converter')
    );

    const source = fs.realpathSync(path.join(base, id, name));

    const relative = path.relative(base, source);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new Error('Invalid file location');
    }

    const result = await dialog.showSaveDialog({
      defaultPath: path.join(app.getPath('downloads'), name),
      filters: [{
        name: 'Converted document',
        extensions: [path.extname(name).slice(1)]
      }]
    });

    if (result.canceled || !result.filePath) {
      return { ok: false, cancelled: true };
    }

    fs.copyFileSync(source, result.filePath);
    return { ok: true, path: result.filePath };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

