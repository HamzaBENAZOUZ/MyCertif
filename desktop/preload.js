// Pont minimal pour le site MyCertif : chemin complet du dossier « Sur ce PC » (le navigateur ne donne que son nom).
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("MyCertifDesk", {
  dirPath: name => ipcRenderer.invoke("mc-dir-path", String(name || "")),
  openDir: name => ipcRenderer.invoke("mc-open-dir", String(name || "")),
  // téléchargements vidéo rangés dans MyCertif-data\Vidéos
  videosDir: () => ipcRenderer.invoke("mc-videos-dir"),
  openVideos: () => ipcRenderer.invoke("mc-open-videos"),
  download: url => ipcRenderer.invoke("mc-download", String(url || "")),
  onDownload: cb => ipcRenderer.on("mc-dl", (_e, d) => { try { cb(d); } catch { /* */ } }),
});
