const { app, BrowserWindow, ipcMain, shell, dialog } = require("electron");
const fs = require("fs");
const path = require("path");

const isDev = !app.isPackaged;
let mainWindow;

function dataDir() {
  return path.join(app.getPath("userData"), "data");
}

function dataPath() {
  return path.join(dataDir(), "project-studio.json");
}

function backupDir() {
  return path.join(dataDir(), "backups");
}

function ensureDataDir() {
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.mkdirSync(backupDir(), { recursive: true });
}

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function createBackup() {
  ensureDataDir();
  if (!fs.existsSync(dataPath())) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const target = path.join(backupDir(), `project-studio-${stamp}.json`);
  fs.copyFileSync(dataPath(), target);
  return target;
}

function writeData(data) {
  ensureDataDir();
  createBackup();
  fs.writeFileSync(dataPath(), JSON.stringify(data, null, 2), "utf8");
  return { ok: true, path: dataPath() };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 680,
    backgroundColor: "#FAF8F3",
    title: "Project Studio",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (isDev) {
    mainWindow.loadURL("http://127.0.0.1:5173");
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "renderer", "index.html"));
  }
}

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("data:load", () => {
  ensureDataDir();
  if (!fs.existsSync(dataPath())) return null;
  return readJsonFile(dataPath());
});

ipcMain.handle("data:save", (_event, data) => writeData(data));

ipcMain.handle("data:export", async (_event, payload) => {
  const { data, format } = payload;
  const filters = {
    json: [{ name: "JSON", extensions: ["json"] }],
    csv: [{ name: "CSV", extensions: ["csv"] }],
    markdown: [{ name: "Markdown", extensions: ["md"] }]
  };
  const extension = format === "markdown" ? "md" : format;
  const result = await dialog.showSaveDialog(mainWindow, {
    title: "导出 Project Studio 数据",
    defaultPath: `project-studio-export.${extension}`,
    filters: filters[format] || filters.json
  });
  if (result.canceled || !result.filePath) return { ok: false, canceled: true };
  fs.writeFileSync(result.filePath, data, "utf8");
  return { ok: true, path: result.filePath };
});

ipcMain.handle("data:openDir", async () => {
  ensureDataDir();
  await shell.openPath(dataDir());
  return { ok: true, path: dataDir() };
});

ipcMain.handle("data:clear", () => {
  ensureDataDir();
  createBackup();
  if (fs.existsSync(dataPath())) fs.unlinkSync(dataPath());
  return { ok: true };
});
