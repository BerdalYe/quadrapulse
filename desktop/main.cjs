// Electron entry: loads the static web build (copied into ./app by electron-builder, or ../dist in dev).
const { app, BrowserWindow, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 640, minHeight: 360, backgroundColor: '#0a0626', title: 'QuadraPulse',
    autoHideMenuBar: true, webPreferences: { contextIsolation: true, backgroundThrottling: false }
  });
  Menu.setApplicationMenu(null);
  const packaged = path.join(__dirname, 'app', 'index.html');
  const dev = path.join(__dirname, '..', 'dist', 'index.html');
  win.loadFile(fs.existsSync(packaged) ? packaged : dev);
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
