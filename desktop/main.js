// MyCertif pour Windows, version portable : une fenêtre qui ouvre le site MyCertif.
// - Le site en ligne est chargé (toujours la dernière version). Son service worker et le « Mode hors ligne complet »
//   le gardent en cache : MyCertif s'ouvre ensuite sans Internet, avec la règle des 30 jours sans connexion.
// - Toutes les données (session, copie hors ligne, IndexedDB, cache) sont rangées dans le dossier « MyCertif-data »
//   à côté du .exe : sur une clé USB, tout reste sur la clé.
const { app, BrowserWindow, session, shell, Menu, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");

const SITE = process.env.MYCERTIF_SITE || "https://hamzabenazouz.github.io/MyCertif/";   // variable : tests seulement
const ORIGIN = new URL(SITE).origin;

// Dossier des données à côté du .exe (PORTABLE_EXECUTABLE_DIR est fourni par le lanceur portable).
const exeDir = process.env.PORTABLE_EXECUTABLE_DIR || (app.isPackaged ? path.dirname(process.execPath) : __dirname);
let dataDir = path.join(exeDir, "MyCertif-data");
try { fs.mkdirSync(dataDir, { recursive: true }); fs.accessSync(dataDir, fs.constants.W_OK); }
catch { dataDir = path.join(app.getPath("appData"), "MyCertif-portable"); }   // clé en lecture seule : dossier de Windows
app.setPath("userData", dataDir);
app.setPath("sessionData", dataDir);

if (!app.requestSingleInstanceLock()) { app.quit(); }

let win;
// Dossiers choisis par le site (bouton 💾) : nom → chemin complet, gardé dans MyCertif-data/dirs.json.
const dirsFile = () => path.join(dataDir, "dirs.json");
let dirs = (() => { try { return JSON.parse(fs.readFileSync(dirsFile(), "utf8")) || {}; } catch { return {}; } })();
function noteDir(p) {
  if (!p || typeof p !== "string") return;
  const k = path.basename(p) || p;
  if (dirs[k] === p) return;
  dirs[k] = p; try { fs.writeFileSync(dirsFile(), JSON.stringify(dirs)); } catch { /* */ }
}
const stateFile = () => path.join(dataDir, "window.json");
function readState() { try { return JSON.parse(fs.readFileSync(stateFile(), "utf8")); } catch { return {}; } }
function saveState() {
  if (!win || win.isDestroyed()) return;
  try { fs.writeFileSync(stateFile(), JSON.stringify({ bounds: win.getNormalBounds(), max: win.isMaximized() })); } catch { /* */ }
}

const isSite = u => { try { const x = new URL(u); return x.origin === ORIGIN && x.pathname.startsWith("/MyCertif/"); } catch { return false; } };
const isWeb = u => /^https?:/i.test(u);

function createWindow() {
  const st = readState();
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 380, minHeight: 500,
    ...(st.bounds || {}),
    title: "MyCertif",
    backgroundColor: "#0b1020",
    autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: true, preload: path.join(__dirname, "preload.js") },
  });
  if (st.max) win.maximize();
  win.setMenuBarVisibility(false);

  // Liens externes (YouTube, GitHub, documentation…) : navigateur par défaut. Fenêtres du site : même fenêtre.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSite(url)) { win.loadURL(url); return { action: "deny" }; }
    if (isWeb(url) || /^mailto:/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (isSite(url) || url.startsWith("file:")) return;
    // la connexion Supabase ou d'autres pages d'authentification restent dans la fenêtre
    if (/supabase\.co\//i.test(url)) return;
    e.preventDefault();
    if (isWeb(url)) shell.openExternal(url);
  });

  // Sans Internet et sans copie hors ligne : page d'explication avec « Réessayer ».
  win.webContents.on("did-fail-load", (_e, code, _desc, url, isMain) => {
    if (!isMain || code === -3 || !isSite(url)) return;   // -3 = navigation annulée
    win.loadFile(path.join(__dirname, "offline.html"));
  });

  // Raccourcis : F5 / Ctrl+R recharger, Ctrl+Maj+R recharger sans cache, F11 plein écran, Ctrl+Maj+I outils,
  // Alt+← / Alt+→ précédent / suivant, Ctrl+ + / - / 0 zoom.
  win.webContents.on("before-input-event", (e, i) => {
    if (i.type !== "keyDown") return;
    const k = i.key, c = i.control || i.meta, wc = win.webContents;
    let done = true;
    if (k === "F5" || (c && !i.shift && k.toLowerCase() === "r")) wc.reload();
    else if (c && i.shift && k.toLowerCase() === "r") wc.reloadIgnoringCache();
    else if (k === "F11") win.setFullScreen(!win.isFullScreen());
    else if (k === "F12" || (c && i.shift && k.toLowerCase() === "i")) wc.toggleDevTools();
    else if (i.alt && k === "ArrowLeft") { if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); }
    else if (i.alt && k === "ArrowRight") { if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward(); }
    else if (c && (k === "+" || k === "=")) wc.setZoomLevel(wc.getZoomLevel() + 0.5);
    else if (c && k === "-") wc.setZoomLevel(wc.getZoomLevel() - 0.5);
    else if (c && k === "0") wc.setZoomLevel(0);
    else done = false;
    if (done) e.preventDefault();
  });

  // Menu clic droit : copier / coller / précédent / recharger.
  win.webContents.on("context-menu", (_e, p) => {
    const wc = win.webContents, items = [];
    if (p.misspelledWord && p.dictionarySuggestions.length) {
      for (const s of p.dictionarySuggestions.slice(0, 5)) items.push({ label: s, click: () => wc.replaceMisspelling(s) });
      items.push({ type: "separator" });
    }
    if (p.isEditable) items.push({ role: "cut", label: "Couper" }, { role: "copy", label: "Copier" }, { role: "paste", label: "Coller" }, { role: "selectAll", label: "Tout sélectionner" });
    else if (p.selectionText) items.push({ role: "copy", label: "Copier" });
    if (p.linkURL && isWeb(p.linkURL)) items.push({ label: "Ouvrir le lien dans le navigateur", click: () => shell.openExternal(p.linkURL) });
    if (items.length) items.push({ type: "separator" });
    items.push(
      { label: "Précédent", enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
      { label: "Recharger", click: () => wc.reload() },
    );
    Menu.buildFromTemplate(items).popup({ window: win });
  });

  ["resize", "move", "maximize", "unmaximize"].forEach(ev => win.on(ev, () => { clearTimeout(win._st); win._st = setTimeout(saveState, 500); }));
  win.on("close", saveState);
  win.loadURL(SITE);
}

app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  const ses = session.defaultSession;
  // Autorisations demandées par le site (dossier des vidéos « Sur ce PC », micro, notifications, presse-papiers…) :
  // accordées pour MyCertif seulement.
  const fromSite = (wc, origin) => {
    const u = origin || (wc && wc.getURL()) || "";
    return u.startsWith(ORIGIN) || u.startsWith("file:");
  };
  ses.setPermissionRequestHandler((wc, perm, cb, details) => {
    const ok = fromSite(wc, details && (details.requestingUrl || details.securityOrigin));
    if (ok && perm === "fileSystem" && details && details.isDirectory) noteDir(details.filePath);
    cb(ok);
  });
  // Chromium interdit les dossiers de son profil (ici MyCertif-data) au sélecteur du site : on autorise leurs sous-dossiers
  // (ex. MyCertif-data\Vidéos, créé au démarrage), pour que les copies 💾 puissent rester à côté du .exe.
  const inData = p => { const r = path.relative(dataDir, p || ""); return !!r && !r.startsWith("..") && !path.isAbsolute(r); };
  ses.on("file-system-access-restricted", (_e, d, cb) => {
    if (d && (d.origin || "").startsWith(ORIGIN) && inData(d.path)) { noteDir(d.path); cb("allow"); }
    else cb("tryAgain");   // dossier système : la fenêtre de choix se rouvre
  });
  try { fs.mkdirSync(path.join(dataDir, "Vidéos"), { recursive: true }); } catch { /* */ }
  // Chemin complet d'un dossier choisi (le site ne connaît que son nom) ; ouverture dans l'Explorateur.
  const known = (e, name) => (fromSite(e.sender, e.senderFrame && e.senderFrame.url) && dirs[name] && fs.existsSync(dirs[name])) ? dirs[name] : "";
  ipcMain.handle("mc-dir-path", (e, name) => known(e, name));
  // Vidéos téléchargées par le site (⬇ .mkv, fichiers séparés) : rangées dans MyCertif-data\Vidéos, à côté du .exe,
  // au lieu du dossier Téléchargements de Windows. La page est prévenue à la fin (nom, chemin, état).
  const videosDir = () => path.join(dataDir, "Vidéos");
  ses.on("will-download", (_e, item, wc) => {
    if (!wc || !fromSite(wc)) return;
    const n = path.basename(item.getFilename() || "video.mkv");
    if (!/\.(mkv|mp4|webm|m4a|opus|vtt|srt)$/i.test(n)) return;   // autres fichiers (PDF…) : comportement normal
    try { fs.mkdirSync(videosDir(), { recursive: true }); } catch { /* */ }
    const dest = path.join(videosDir(), n);
    item.setSavePath(dest);
    item.once("done", (_d, state) => { try { if (!wc.isDestroyed()) wc.send("mc-dl", { name: n, path: dest, state }); } catch { /* */ } });
  });
  const okSender = e => fromSite(e.sender, e.senderFrame && e.senderFrame.url);
  // Téléchargement demandé par le site (lien signé d'une sauvegarde GitHub) : un clic sur ce lien serait bloqué par
  // « will-navigate » et ouvert dans le navigateur ; ici il passe par will-download et finit dans MyCertif-data\Vidéos.
  const DL_HOSTS = /^(objects\.githubusercontent\.com|release-assets\.githubusercontent\.com|github\.com)$/i;
  ipcMain.handle("mc-download", (e, url) => {
    if (!okSender(e)) return false;
    let u; try { u = new URL(String(url)); } catch { return false; }
    if (!((u.protocol === "https:" && DL_HOSTS.test(u.hostname)) || u.origin === ORIGIN)) return false;
    e.sender.downloadURL(u.href); return true;
  });
  ipcMain.handle("mc-videos-dir", e => (okSender(e) ? videosDir() : ""));
  ipcMain.handle("mc-open-videos", async e => { if (!okSender(e)) return false; try { fs.mkdirSync(videosDir(), { recursive: true }); } catch { /* */ } return (await shell.openPath(videosDir())) === ""; });
  ipcMain.handle("mc-open-dir", async (e, name) => { const p = known(e, name); if (!p) return false; return (await shell.openPath(p)) === ""; });
  ses.setPermissionCheckHandler((wc, _perm, origin) => fromSite(wc, origin));
  createWindow();
});

app.on("window-all-closed", () => app.quit());
