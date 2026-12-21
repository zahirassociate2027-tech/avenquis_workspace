const { app, BrowserWindow, shell, ipcMain } = require('electron');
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

  win.loadURL(DEV_URL);
}

ipcMain.handle('open-external', async (_event, url) => {
  try {
    return openInSystemChrome(url);
  } catch {
    return false;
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

