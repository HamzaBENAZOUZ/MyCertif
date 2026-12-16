// Pont minimal pour le site MyCertif : chemin complet du dossier « Sur ce PC » (le navigateur ne donne que son nom).
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("MyCertifDesk", {
  dirPath: name => ipcRenderer.invoke("mc-dir-path", String(name || "")),
  openDir: name => ipcRenderer.invoke("mc-open-dir", String(name || "")),
});
