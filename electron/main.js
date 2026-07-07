const { app, BrowserWindow } = require('electron');

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 1400, height: 900 });
  win.loadURL('http://localhost:5173');
  win.webContents.openDevTools();
});

app.on('window-all-closed', () => app.quit());
