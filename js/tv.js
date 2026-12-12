import { getLang } from "./i18n.js";
import { tvContinueHtml } from "./videos.js";

// Mode télé (Android TV) : navigation à la télécommande (flèches + OK), focus bien visible, texte plus grand.
// Activé quand l'appli tourne sur une télé (l'APK ajoute « SplunkTV/1 » à son user-agent),
// ou sur le site avec ?tv=1 dans l'adresse (pour essayer au clavier sur un PC).
export const isTV = /SplunkTV\//.test(navigator.userAgent) || /[?&]tv=1\b/.test(location.search);

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

function shown(el) {
  if (el.closest("[hidden], [aria-hidden=true]")) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const s = getComputedStyle(el);
  return s.visibility !== "hidden" && s.display !== "none" && +s.opacity !== 0;
}

/** Élément le plus proche dans la direction demandée (null s'il n'y en a pas d'assez proche). */
function nearest(from, [dx, dy], scope) {
  const a = from.getBoundingClientRect(), H = innerHeight;
  let best = null, bestScore = Infinity;
  for (const el of scope.querySelectorAll(FOCUSABLE)) {
    if (el === from || !shown(el)) continue;
    const r = el.getBoundingClientRect();
    // distance dans l'axe du déplacement (bord à bord), et décalage sur l'autre axe
    let main, side;
    if (dy) {
      main = dy > 0 ? r.top - a.bottom : a.top - r.bottom;
      if (main < -Math.min(a.height, r.height) / 2) continue;
      side = Math.max(0, Math.max(a.left, r.left) - Math.min(a.right, r.right));
    } else {
      main = dx > 0 ? r.left - a.right : a.left - r.right;
      if (main < -Math.min(a.width, r.width) / 2) continue;
      const overlap = Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top);
      if (overlap < Math.min(a.height, r.height) * 0.3) continue;     // gauche / droite : même ligne seulement
      side = Math.abs((r.top + r.bottom) / 2 - (a.top + a.bottom) / 2);
    }
    if (dy && main > H * 0.8) continue;                                  // trop loin : on fait défiler la page à la place
    const score = Math.max(0, main) + side * 2;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  return best;
}

function focusEl(el) {
  el.focus({ preventScroll: true });
  const r = el.getBoundingClientRect();
  if (r.top < 70 || r.bottom > innerHeight - 90) el.scrollIntoView({ block: "center", behavior: "smooth" });
}

export function initTV() {
  if (!isTV) return;
  document.documentElement.classList.add("tv");
  addEventListener("keydown", e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const a = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    // OK de la télécommande : le bouton ou le lien sélectionné s'active normalement (pas de raccourci du quiz).
    if (e.key === "Enter") { if (a) e.stopImmediatePropagation(); return; }
    const dir = DIRS[e.key];
    if (!dir) return;
    if (a && dir[0] && a.matches('input[type=range], input[type=text], input[type=email], input[type=password], input:not([type]), textarea')) return;
    if (a && a.matches("select") && dir[1]) return;                  // liste déroulante ouverte : laisse faire
    e.preventDefault(); e.stopImmediatePropagation();
    const scope = document.querySelector(".bk-modal-ov") || document.querySelector(".cast-ov") || document;  // fenêtre ouverte (confirmation, lecteur télé) : on y reste
    if (!a || !shown(a) || !scope.contains(a)) {
      const first = [...scope.querySelectorAll(FOCUSABLE)].find(el => { if (!shown(el)) return false; const r = el.getBoundingClientRect(); return r.bottom > 60 && r.top < innerHeight; });
      if (first) return focusEl(first);
    } else {
      const next = nearest(a, dir, scope);
      if (next) return focusEl(next);
      // Livre ouvert : gauche / droite sans bouton dans cette direction = page précédente / suivante
      if (dir[0] && scope === document && window.__bkPage && window.__bkPage(dir[0])) return;
    }
    // Rien dans cette direction : on fait défiler le texte (lecture d'un long chapitre)
    if (dir[1]) scrollBy({ top: dir[1] * innerHeight * 0.6, behavior: "smooth" });
  }, true);
}

/* ---------------- télé autonome : connexion directe + accueil télé ---------------- */

export const TV_MAIL = "mycertif-tv-email";   // dernier email utilisé sur la télé (pré-rempli)
const TX = {
  fr: { loginIntro: "Connecte-toi une fois avec la télécommande : OK ouvre le clavier de la télé.", show: "Afficher", hide: "Masquer",
    keep: "Tu restes connecté sur cette télé : au moins 30 jours sans rien retaper, même si Internet coupe.",
    phone: "Recevoir depuis le téléphone, sans compte", phoneAuto: "Télé associée : ouvre MyCertif sur le téléphone connecté, il connecte la télé tout seul (ou menu 📺 › Connecter la télé à mon compte).", k: "mode télé", h: "Que veux-tu faire ?",
    sub: "Flèches pour choisir, OK pour ouvrir, Retour pour revenir.",
    suivi: "Suivre le cours", suiviS: "Ta prochaine séance du planning", res: "Résumés", resS: "Lire ou écouter les chapitres",
    vid: "Vidéos", vidS: "Toutes tes vidéos et playlists", books: "Livres", booksS: "Lecture et écoute", qcm: "Entraînement", qcmS: "QCM et examens blancs",
    cont: "Continuer à regarder", home: "Accueil", videos: "Vidéos" },
  en: { loginIntro: "Sign in once with the remote: OK opens the TV keyboard.", show: "Show", hide: "Hide",
    keep: "You stay signed in on this TV: at least 30 days without typing anything again, even if the Internet drops.",
    phone: "Receive from the phone, no account", phoneAuto: "Paired TV: open MyCertif on the signed-in phone, it signs the TV in by itself (or 📺 menu › Sign the TV in to my account).", k: "TV mode", h: "What do you want to do?",
    sub: "Arrows to choose, OK to open, Back to return.",
    suivi: "Follow the course", suiviS: "Your next planned session", res: "Summaries", resS: "Read or listen to the chapters",
    vid: "Videos", vidS: "All your videos and playlists", books: "Books", booksS: "Reading and listening", qcm: "Practice", qcmS: "Quizzes and mock exams",
    cont: "Continue watching", home: "Home", videos: "Videos" },
};
export const tvT = k => TX[getLang() === "en" ? "en" : "fr"][k] || k;
const escH = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Suivi ouvert depuis l'accueil télé : on saute à la prochaine séance et on la sélectionne. */
function goNextSession() {
  let n = 0;
  const tick = () => {
    const b = document.querySelector("#aw-goto, #sv-goto");
    if (!b) { if (++n < 40) setTimeout(tick, 100); return; }
    b.click();
    setTimeout(() => {
      const row = document.querySelector(".flash");
      const f = row && [...row.querySelectorAll(FOCUSABLE)].find(shown);
      (f || b).focus({ preventScroll: true });
    }, 350);
  };
  setTimeout(tick, 150);
}

/** Accueil de la télé : grandes tuiles (Suivi, Résumés, Vidéos, Livres, Entraînement) + vidéos en cours. */
export function renderTvHub(el) {
  const tile = (h, ico, k, extra = "") => `<a class="tv-tile" href="${h}"${extra}><span class="tv-ico" aria-hidden="true">${ico}</span><strong>${escH(tvT(k))}</strong><span class="muted">${escH(tvT(k + "S"))}</span></a>`;
  const cont = tvContinueHtml(6);
  el.innerHTML = `<section class="tv-hub">
    <p class="mono kicker">&gt; ${escH(tvT("k"))}</p>
    <h1>${escH(tvT("h"))}</h1>
    <p class="muted">${escH(tvT("sub"))}</p>
    <div class="tv-tiles">
      ${tile("#/suivi", "📅", "suivi", ' data-tv-next="1"')}${tile("#/resumes", "📝", "res")}${tile("#/videos", "🎬", "vid")}${tile("#/books", "📚", "books")}${tile("#/qcm", "✅", "qcm")}
    </div>
    ${cont ? `<h2 class="tv-h2">▶ ${escH(tvT("cont"))}</h2><div class="tv-row">${cont}</div>` : ""}
  </section>`;
  const nx = el.querySelector("[data-tv-next]"); if (nx) nx.addEventListener("click", goNextSession);
  setTimeout(() => { const f = el.querySelector(".tv-row .tv-vd, .tv-tile"); if (f && (!document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected)) f.focus({ preventScroll: true }); }, 60);
}

/** Barre principale sur la télé : « Accueil » (tuiles) en premier et « Vidéos » ; Entraînement passe sur #/qcm. */
export function tvNav() {
  if (!isTV) return;
  const nav = document.getElementById("main-nav"); if (!nav || nav.querySelector('[data-main="tv"]')) return;
  const home = nav.querySelector('[data-main="home"]'); if (home) home.setAttribute("href", "#/qcm");
  const mk = (h, k, svg) => { const a = document.createElement("a"); a.href = h; a.dataset.main = k; a.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${svg}</svg><span></span>`; return a; };
  nav.insertBefore(mk("#/", "tv", '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'), nav.firstChild);
  const v = mk("#/videos", "videos", '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>');
  const s = nav.querySelector('[data-main="suivi"]'); nav.insertBefore(v, s ? s.nextSibling : null);
}
/** Après la synchro du compte : la rangée « Continuer à regarder » est mise à jour si elle a changé. */
export function tvHubRefresh(el) {
  const hub = el.querySelector(".tv-hub"); if (!hub) return;
  const sig = root => [...root.querySelectorAll(".tv-vd")].map(x => (x.dataset.vdPlay || x.dataset.vdPlitem) + x.querySelector("i").style.width).join(",");
  const tmp = document.createElement("div"); tmp.innerHTML = tvContinueHtml(6);
  if (sig(hub) === sig(tmp)) return;
  const a = document.activeElement, inTiles = a && a.closest && a.closest(".tv-tiles") ? [...hub.querySelectorAll(".tv-tile")].indexOf(a) : -1;
  renderTvHub(el);
  if (inTiles >= 0) { const t = el.querySelectorAll(".tv-tile")[inTiles]; if (t) t.focus({ preventScroll: true }); }
}
