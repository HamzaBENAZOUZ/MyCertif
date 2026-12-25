// Service worker du mode hors ligne : fichiers du site en cache, réseau d'abord (les mises à jour arrivent
// tout de suite quand on est connecté), cache si le réseau ne répond pas. Les données (Supabase) ne passent
// pas par ici : elles sont gardées dans IndexedDB par js/store.js.
const CACHE = "splunk-site-v140";
const FILES = [
  "./", "index.html", "manifest.webmanifest", "css/style.css", "js/app.js", "js/store.js", "js/i18n.js", "js/offline.js", "js/matrix.js",
  "js/config.js", "js/suivi.js", "js/suivi-data.js", "js/aws-plan.js", "js/dbx-plan.js", "js/books.js", "js/doc-files.js", "js/doc-import.js", "js/tv.js", "js/speech.js", "js/speech-en-fr.js", "js/cast.js", "js/settings.js", "js/exams.js", "js/cert-logos.js", "js/pdf.js", "js/md.js", "js/cyber.js", "js/cyber-data.js", "js/videos.js", "js/exam-content.js", "assets/favicon.svg", "assets/certs/aws-saa.png", "assets/certs/aws-scs.png", "assets/certs/databricks.png", "assets/certs/aws-sap.png", "assets/certs/aws-soa.png", "assets/certs/aws-aip.png", "assets/gh/mycertif-video.yml",
  "vendor/pdfjs/pdf.min.mjs", "vendor/pdfjs/pdf.worker.min.mjs", "vendor/jszip/jszip.min.js",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js",
  "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;800&family=Inter:wght@400;500;600&display=swap",
];
const CACHED_HOSTS = [self.location.host, "cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("splunk-site-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Mode hors ligne complet : la page demande de recopier tout le site dans le cache avant de couper Internet.
self.addEventListener("message", e => {
  if (!e.data || e.data.type !== "precache") return;
  const port = e.ports && e.ports[0];
  e.waitUntil(caches.open(CACHE).then(async c => {
    let ok = 0;
    for (const u of FILES) { try { await c.add(new Request(u, { cache: "reload" })); ok++; } catch { /* */ } }
    if (port) port.postMessage({ ok, n: FILES.length });
  }));
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || !CACHED_HOSTS.includes(url.host)) return;
  if (url.host === self.location.host && (url.pathname.includes("/private/") || url.pathname.includes("/app/") || url.pathname.includes("/exams-data/"))) return;   // exams-data : mis en cache par js/exam-content.js
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: url.host === self.location.host })
      || (req.mode === "navigate" ? await cache.match("index.html") : undefined);
    // fichiers du site : toujours revalidés auprès du serveur (pas de copie périmée du cache HTTP du navigateur)
    const own = url.host === self.location.host;
    const net = fetch(!own ? req : req.mode === "navigate" ? new Request(req.url, { cache: "no-cache", credentials: "same-origin" }) : new Request(req, { cache: "no-cache" })).then(res => {
      if (res.ok || res.type === "opaque") cache.put(req, res.clone()).catch(() => {});
      return res;
    });
    if (!hit) return net;
    // Réseau d'abord, mais une connexion lente ou coupée ne bloque pas l'ouverture : la copie en cache
    // répond après 4 s (le réseau continue de mettre le cache à jour en arrière-plan).
    const late = new Promise(res => setTimeout(() => res(hit), 4000));
    e.waitUntil(net.catch(() => {}));
    return Promise.race([net.catch(() => hit), late]);
  })());
});
