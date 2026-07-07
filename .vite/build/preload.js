"use strict";
const electron = require("electron");
const electronAPI = {
  // Drawings
  drawings: {
    create: (feature) => electron.ipcRenderer.invoke("drawings:create", feature),
    update: (id, patch) => electron.ipcRenderer.invoke("drawings:update", id, patch),
    delete: (id) => electron.ipcRenderer.invoke("drawings:delete", id),
    list: (filters) => electron.ipcRenderer.invoke("drawings:list", filters),
    get: (id) => electron.ipcRenderer.invoke("drawings:get", id),
    bulkUpdate: (updates) => electron.ipcRenderer.invoke("drawings:bulk-update", updates)
  },
  // Events / History
  events: {
    list: (entityId, limit) => electron.ipcRenderer.invoke("events:list", entityId, limit),
    getStateAt: (timestamp) => electron.ipcRenderer.invoke("events:get-state-at", timestamp)
  },
  // Export/Import
  export: {
    geojson: () => electron.ipcRenderer.invoke("export:geojson"),
    png: (imageData) => electron.ipcRenderer.invoke("export:png", imageData)
  },
  import: {
    geojson: () => electron.ipcRenderer.invoke("import:geojson")
  },
  // Settings
  settings: {
    get: (key) => electron.ipcRenderer.invoke("settings:get", key),
    set: (key, value) => electron.ipcRenderer.invoke("settings:set", key, value),
    getAll: () => electron.ipcRenderer.invoke("settings:get-all")
  },
  // File dialogs
  dialog: {
    openPMTiles: () => electron.ipcRenderer.invoke("dialog:open-pmtiles")
  },
  // Shell
  shell: {
    openPath: (filePath) => electron.ipcRenderer.invoke("shell:open-path", filePath)
  },
  // App
  app: {
    getPath: (name) => electron.ipcRenderer.invoke("app:get-path", name),
    getVersion: () => electron.ipcRenderer.invoke("app:get-version")
  }
};
electron.contextBridge.exposeInMainWorld("electronAPI", electronAPI);
