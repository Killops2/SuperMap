// Minimal Electron app - use require only for built-in electron module
const { app, BrowserWindow } = require('electron');

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 800, height: 600 });
  win.loadURL('data:text/html,<h1>Electron is working!</h1>');
});

app.on('window-all-closed', () => app.quit());
