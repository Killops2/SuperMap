"use strict";
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("path");
const Store = require("electron-store");
const store = new Store({ name: "settings" });
let mainWindow = null;
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 1e3,
    minWidth: 1200,
    minHeight: 800,
    title: "Strategic Map Studio",
    backgroundColor: "#0a0a0b",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    },
    show: false
  });
  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });
  {
    mainWindow.loadURL("http://localhost:5173");
    mainWindow.webContents.openDevTools();
  }
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}
ipcMain.handle("settings:get", (_event, key) => store.get(key));
ipcMain.handle("settings:set", (_event, key, value) => {
  store.set(key, value);
  return true;
});
ipcMain.handle("settings:get-all", () => store.store);
ipcMain.handle("export:png", async (_event, imageData) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: "Export PNG",
    defaultPath: `strategic-map-${(/* @__PURE__ */ new Date()).toISOString().split("T")[0]}.png`,
    filters: [{ name: "PNG Image", extensions: ["png"] }]
  });
  if (result.canceled || !result.filePath) return null;
  const base64Data = imageData.replace(/^data:image\/png;base64,/, "");
  require("fs").writeFileSync(result.filePath, base64Data, "base64");
  return result.filePath;
});
ipcMain.handle("shell:open-path", (_event, filePath) => shell.openPath(filePath));
ipcMain.handle("app:get-path", (_event, name) => app.getPath(name));
ipcMain.handle("app:get-version", () => app.getVersion());
app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
