const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("projectStudio", {
  loadData: () => ipcRenderer.invoke("data:load"),
  saveData: (data) => ipcRenderer.invoke("data:save", data),
  exportData: (payload) => ipcRenderer.invoke("data:export", payload),
  openDataDir: () => ipcRenderer.invoke("data:openDir"),
  clearData: () => ipcRenderer.invoke("data:clear")
});
