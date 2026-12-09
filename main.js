const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require("electron");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { PDFDocument } = require("pdf-lib");
const { buildDocx } = require("./lib/docx-build");

const FS_PROJECT = "dq-platform-bdaf3";
const FS_KEY = "AIzaSyA6mD_qCRIcc8gIEsZB1EiEbUozZeMmd34";

let win = null;
const dataDir = () => path.join(app.getPath("userData"), "data");
const safeName = (n) => String(n || "").replace(/[^a-z0-9_-]/gi, "_").slice(0, 60) || "x";

/* ---------- pəncərə ---------- */
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1000, minHeight: 640, backgroundColor: "#0b1220", title: "KitabPro",
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: false, plugins: true }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, "renderer", "index.html"));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: "deny" }; });
}
app.whenReady().then(() => {
  fs.mkdirSync(dataDir(), { recursive: true });
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });

/* ---------- yaddaş (JSON fayllar, təhlükəsiz yazma + ehtiyat nüsxə) ---------- */
ipcMain.handle("store:load", (e, name) => {
  const f = path.join(dataDir(), safeName(name) + ".json");
  for (const p of [f, f + ".bak"]) {
    try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch (err) { /* növbəti */ }
  }
  return null;
});
ipcMain.handle("store:save", (e, name, obj) => {
  fs.mkdirSync(dataDir(), { recursive: true });
  const f = path.join(dataDir(), safeName(name) + ".json"), tmp = f + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(obj));
  try { if (fs.existsSync(f)) fs.copyFileSync(f, f + ".bak"); } catch (err) { /* */ }
  fs.renameSync(tmp, f);
  return true;
});
ipcMain.handle("app:dataDir", () => dataDir());
ipcMain.handle("app:openDataDir", () => shell.openPath(dataDir()));

/* ---------- fayl dialoqları ---------- */
ipcMain.handle("dlg:openJson", async () => {
  const r = await dialog.showOpenDialog(win, { properties: ["openFile"], filters: [{ name: "JSON", extensions: ["json"] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  try { return { name: path.basename(r.filePaths[0]), data: JSON.parse(fs.readFileSync(r.filePaths[0], "utf8")) }; }
  catch (err) { return { error: "Fayl oxunmadı: " + err.message }; }
});
ipcMain.handle("dlg:saveJson", async (e, { name, data }) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: (name || "export") + ".json", filters: [{ name: "JSON", extensions: ["json"] }] });
  if (r.canceled || !r.filePath) return { canceled: true };
  fs.writeFileSync(r.filePath, JSON.stringify(data, null, 2));
  return { ok: true, path: r.filePath };
});
ipcMain.handle("dlg:openImage", async () => {
  const r = await dialog.showOpenDialog(win, { properties: ["openFile"], filters: [{ name: "Şəkil", extensions: ["png", "jpg", "jpeg", "webp", "gif", "bmp"] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const ext = path.extname(r.filePaths[0]).slice(1).toLowerCase();
  const mime = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", bmp: "image/bmp" }[ext] || "image/png";
  return "data:" + mime + ";base64," + fs.readFileSync(r.filePaths[0]).toString("base64");
});

/* ---------- PDF ---------- */
async function htmlToPdf(html, opts) {
  const tmp = path.join(os.tmpdir(), "kitabpro_" + Date.now() + "_" + Math.random().toString(36).slice(2) + ".html");
  fs.writeFileSync(tmp, html, "utf8");
  const w = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { sandbox: true, offscreen: false } });
  try {
    await w.loadFile(tmp);
    await w.webContents.executeJavaScript(
      "Promise.all([document.fonts&&document.fonts.ready,...Array.from(document.images).map(i=>i.decode&&i.decode().catch(()=>0))]).then(()=>1)"
    );
    const o = { pageSize: "A4", printBackground: true, preferCSSPageSize: true, displayHeaderFooter: !!opts.footer };
    if (opts.footer) {
      o.headerTemplate = opts.header || "<span></span>";
      o.footerTemplate = opts.footer;
    }
    return await w.webContents.printToPDF(o);
  } finally {
    try { w.destroy(); } catch (e) { /* */ }
    try { fs.unlinkSync(tmp); } catch (e) { /* */ }
  }
}
async function buildPdf(parts) {          /* parts: [{html, footer?, header?}] — üz qabıqları altbilgisiz ayrıca çap olunur */
  const out = await PDFDocument.create();
  for (const p of parts) {
    if (!p || !p.html) continue;
    const buf = await htmlToPdf(p.html, p);
    const src = await PDFDocument.load(buf);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((pg) => out.addPage(pg));
  }
  return Buffer.from(await out.save());
}
ipcMain.handle("export:pdf", async (e, { parts, name }) => {
  try {
    const buf = await buildPdf(parts);
    const r = await dialog.showSaveDialog(win, { defaultPath: (name || "kitab") + ".pdf", filters: [{ name: "PDF", extensions: ["pdf"] }] });
    if (r.canceled || !r.filePath) return { canceled: true };
    fs.writeFileSync(r.filePath, buf);
    shell.showItemInFolder(r.filePath);
    return { ok: true, path: r.filePath };
  } catch (err) { return { error: String(err && err.message || err) }; }
});
ipcMain.handle("export:preview", async (e, { parts }) => {
  try {
    const buf = await buildPdf(parts);
    const f = path.join(os.tmpdir(), "kitabpro_preview.pdf");
    fs.writeFileSync(f, buf);
    return { ok: true, url: "file:///" + f.replace(/\\/g, "/") };
  } catch (err) { return { error: String(err && err.message || err) }; }
});

/* ---------- Word ---------- */
ipcMain.handle("export:docx", async (e, { model, name }) => {
  try {
    const buf = await buildDocx(model);
    const r = await dialog.showSaveDialog(win, { defaultPath: (name || "kitab") + ".docx", filters: [{ name: "Word", extensions: ["docx"] }] });
    if (r.canceled || !r.filePath) return { canceled: true };
    fs.writeFileSync(r.filePath, buf);
    shell.showItemInFolder(r.filePath);
    return { ok: true, path: r.filePath };
  } catch (err) { return { error: String(err && err.message || err) }; }
});

/* ---------- Firebase (DQ Platform) — sual idxalı: exam_questions oxunur ---------- */
function fsDec(v) {
  if (!v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("mapValue" in v) { const o = {}, f = v.mapValue.fields || {}; for (const k in f) o[k] = fsDec(f[k]); return o; }
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(fsDec);
  return null;
}
async function fsRun(value) {
  const url = "https://firestore.googleapis.com/v1/projects/" + FS_PROJECT + "/databases/(default)/documents:runQuery?key=" + FS_KEY;
  const body = { structuredQuery: { from: [{ collectionId: "exam_questions" }], where: { fieldFilter: { field: { fieldPath: "exam_id" }, op: "EQUAL", value } } } };
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error("Firebase HTTP " + r.status);
  const arr = await r.json(), out = [];
  arr.forEach((x) => { if (x.document) { const f = x.document.fields || {}, o = {}; for (const k in f) o[k] = fsDec(f[k]); if (o.id === undefined) o.id = x.document.name.split("/").pop(); out.push(o); } });
  return out;
}
ipcMain.handle("fb:questions", async (e, { exam }) => {
  try {
    const n = Number(exam), seen = {}, rows = [];
    const vals = [{ stringValue: String(exam) }]; if (!isNaN(n)) vals.push({ integerValue: String(n) });
    for (const v of vals) (await fsRun(v)).forEach((r) => { if (!seen[r.id]) { seen[r.id] = 1; rows.push(r); } });
    return { ok: true, rows };
  } catch (err) { return { error: String(err && err.message || err) }; }
});
