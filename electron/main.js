const { app, BrowserWindow, shell, ipcMain } = require('electron');
const path = require('path');

const DEV_URL = process.env.AVENQUIS_DEV_URL || 'http://localhost:3000';
const EXTERNAL_HOSTS = [
  'accounts.google.com',
  'mail.google.com',
  'myaccount.google.com',
  'bracbank.com',
  'facebook.com',
];

function isExternalHost(url) {
  try {
    const { hostname } = new URL(url);
    return EXTERNAL_HOSTS.some((h) => hostname === h || hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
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
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternalHost(url)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  win.loadURL(DEV_URL);
}

ipcMain.handle('open-external', async (_event, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    await shell.openExternal(url);
    return true;
  }
  return false;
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
