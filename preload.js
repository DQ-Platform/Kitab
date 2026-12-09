const { contextBridge, ipcRenderer } = require("electron");
const call = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld("api", {
  load: call("store:load"),
  save: call("store:save"),
  openJson: call("dlg:openJson"),
  saveJson: call("dlg:saveJson"),
  openImage: call("dlg:openImage"),
  exportPdf: call("export:pdf"),
  previewPdf: call("export:preview"),
  exportDocx: call("export:docx"),
  fbQuestions: call("fb:questions"),
  dataDir: call("app:dataDir"),
  openDataDir: call("app:openDataDir")
});
