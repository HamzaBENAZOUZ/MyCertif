import { certLogo as certLogoHtml } from "./cert-logos.js";
import { VIDEO_APPS, videoApp, setVideoApp, canPickApp, appInstalled, detectedApps, videoTap, setVideoTap, lastOpen, canNative, ghSettingsHtml, ghSettingsBind } from "./videos.js";
// Onglet « Paramètres » : voix (téléphone ou voix naturelle téléchargée), lecture à voix haute, mode express,
// affichage et application. Les réglages de lecture sont ceux de l'onglet Books (mêmes préférences).
// Voix naturelles : pont AndroidVoice de l'appli (NeuralVoice.java), fichiers sur la branche « voix » du dépôt.

const XP_KEY = "mycertif-express";
/** Réglages du mode express : délai pour répondre et attente avant la question suivante (secondes). */
export function xpSettings() {
  let o = {};
  try { o = JSON.parse(localStorage.getItem(XP_KEY)) || {}; } catch { o = {}; }
  const wait = [15, 30, 45, 60].includes(+o.wait) ? +o.wait : 30;
  const next = [2, 4, 6, 8].includes(+o.next) ? +o.next : 4;
  return { wait, next };
}
function setXp(k, v) {
  const o = xpSettings(); o[k] = v;
  try { localStorage.setItem(XP_KEY, JSON.stringify(o)); } catch { /* */ }
}

const FONT_KEY = "mycertif-font";
export const FONT_SIZES = [0.9, 1, 1.15, 1.3, 1.5];
/** Taille du texte de toute l'appli (1 = normale), appliquée par la variable CSS --ui-font. */
export function fontScale() {
  let v = 1;
  try { v = parseFloat(localStorage.getItem(FONT_KEY)) || 1; } catch { v = 1; }
  return FONT_SIZES.includes(v) ? v : 1;
}
export function setFontScale(v) {
  v = FONT_SIZES.includes(+v) ? +v : 1;
  try { if (v === 1) localStorage.removeItem(FONT_KEY); else localStorage.setItem(FONT_KEY, String(v)); } catch { /* */ }
  if (v === 1) document.documentElement.style.removeProperty("--ui-font");
  else document.documentElement.style.setProperty("--ui-font", v);
  document.documentElement.classList.toggle("fs-big", v >= 1.3);   // très grand texte : une seule colonne sur téléphone
}

const TX = {
  fr: {
    title: "Paramètres", sub: "Voix, lecture à voix haute, mode express et affichage.",
    voice: "// VOIX", voiceDesc: "Choisis pour chaque langue la voix du téléphone ou une voix naturelle hors ligne. Le choix vaut pour les livres, les QCM, le mode express et Android Auto.",
    fr: "Français", en: "Anglais", native: "Voix du téléphone", neural: "Voix naturelle", nameFr: "Siwis (féminine, France)", nameEn: "Kristin (féminine, États-Unis)",
    dl: "Télécharger ({mb} Mo)", dling: "Téléchargement… {p} %", cancel: "Annuler", rm: "Supprimer", rmConfirm: "Supprimer la voix naturelle {l} ? Elle pourra être téléchargée de nouveau.",
    installed: "Installée sur le téléphone ({mb} Mo)", notInst: "Pas encore téléchargée", tryV: "🔊 Essayer",
    phoneVoice: "Voix du téléphone utilisée", auto: "Automatique (la meilleure)", noApp: "Les voix naturelles hors ligne sont disponibles dans l'application Android MyCertif.",
    oldApp: "Mets à jour l'application pour utiliser les voix naturelles.", noAbi: "Ce téléphone n'est pas compatible avec les voix naturelles (processeur).",
    err: "Échec du téléchargement : {e}. Vérifie la connexion puis réessaie.", errLoad: "La voix naturelle n'a pas pu démarrer ({e}) : la voix du téléphone est utilisée.",
    lic: "Voix libres : Supertonic 3 (code MIT, modèle OpenRAIL), Piper Siwis (CC BY 4.0), Tom (AGPL 3.0), Jessica et Pierre (CC BY-SA 4.0), Kristin, John et Cori (domaine public), Joe (CC0), Northern (CC BY-SA 4.0). Moteur sherpa-onnx (Apache 2.0) et espeak-ng (GPL 3.0).",
    stTitle: "Supertonic 3", stDesc: "10 voix très naturelles, en français et en anglais. Un seul téléchargement pour les 10.", piTitle: "Voix Piper", piDesc: "Une voix par téléchargement.",
    female: "femme", male: "homme", accFR: "France", accUS: "États-Unis", accGB: "Royaume-Uni", hear: "▶ Extrait", hearStop: "■ Stop", hearTip: "Écouter un extrait (sans rien télécharger)",
    use: "Utiliser", chosen: "✓ Choisie", tryInst: "🔊", tryInstTip: "Essayer avec le moteur du téléphone", dlV: "📥 {mb} Mo", withPair: "téléchargée avec {n}",
    rmModel: "Supprimer {n} du téléphone ? Les voix de ce téléchargement disparaissent ; elles pourront être téléchargées de nouveau.",
    busyDl: "Téléchargement de {n}… {p} %", stepEngine: "moteur", stepData: "prononciation", engineNew: "Les voix naturelles passent à un nouveau moteur (sherpa-onnx 1.13, nécessaire pour Supertonic). Télécharge-le une fois ({mb} Mo) pour retrouver ta voix naturelle ; en attendant, la voix du téléphone lit.", engineBtn: "📥 Nouveau moteur ({mb} Mo)",
    engineFirst: "Le premier téléchargement ajoute le moteur ({mb} Mo).", steps: "Qualité Supertonic", stepsDesc: "Plus de calcul = prononciation plus sûre, mais démarrage de chaque phrase plus lent sur un vieux téléphone.", st5: "Rapide", st8: "Équilibrée", st12: "Maximale",
    chosenV: "Voix naturelle : {n}",
    sample: "Bonjour ! Voici la voix qui lira tes livres et tes questions. Le D N S de Route 53 traduit les noms de domaine.",
    sampleEn: "Hello! This is the voice that will read your books and questions. Amazon Route 53 is a highly available DNS service.",
    read: "// LECTURE À VOIX HAUTE", speed: "Vitesse de la voix", gap: "Pause entre les phrases", none: "aucune",
    chain: "Enchaîner automatiquement le chapitre suivant", awake: "Garder l'écran allumé pendant l'écoute",
    carAuto: "Android Auto : préparer tous les livres et cours automatiquement", carFr: "Android Auto : lire en français les chapitres en anglais", carFrDesc: "La voiture traduit le chapitre pendant l'écoute (traducteur du téléphone si Android en a un, sinon Google en ligne : le texte du chapitre lui est envoyé). Une fois traduit, le chapitre est gardé et se relit sans réseau.",
    carAutoDesc: "Dans la voiture : Livres (chaque livre et ses chapitres) et Certifications (chaque chapitre en quiz audio). Mis à jour à chaque ouverture de l'appli.",
    xp: "// MODE EXPRESS", xpWait: "Temps pour répondre", xpNext: "Attente avant la question suivante",
    disp: "// AFFICHAGE", lang: "Langue de l'interface", theme: "Thème", dark: "Sombre", light: "Clair",
    font: "Taille du texte", fontDesc: "Agrandit ou réduit tout le texte de l'application (sur ce téléphone, cette tablette ou cette télé).",
    fonts: ["Petite", "Normale", "Grande", "Très grande", "Énorme"], fontPrev: "Aperçu : voici la taille des questions et des livres.",
    bfont: "Taille du texte des livres", bfontDesc: "Agrandit seulement le texte des livres, pas l'appli. Aussi réglable dans le livre (A− / A+, ⚙ ou Aa) ou en pinçant l'écran.",
    sumArch: "Résumés archivés", sumArchDesc: "Les cours archivés depuis l'onglet Résumé sont masqués de cet onglet (rien n'est supprimé, la progression est gardée).", sumRestore: "Désarchiver", archT: "Archives", archDesc: "Archiver masque une certification de l'Entraînement, un parcours du Suivi ou un cours du Résumé. Rien n'est supprimé : la progression est gardée et tu peux désarchiver à tout moment.", archCerts: "Certifications (Entraînement)", archCursus: "Parcours (Suivi)", archSum: "Cours (Résumé)", archBtn: "Archiver", archLast: "Garde au moins une certification visible.", archOk: "« {c} » archivé.", archCnt: "{v} visible(s) · {a} archivé(s)", archStC: "Masquée de l'Entraînement", archStP: "Masqué du Suivi", archStS: "Masqué du Résumé", archOnS: "VISIBLE", archOffS: "ARCHIVÉ", archSwLbl: "Afficher « {c} »", foldAll: "Tout replier", unfoldAll: "Tout déplier", archBack: "« {c} » est désarchivé.", sumNone: "Aucun cours archivé.", sumRestored: "« {c} » est de retour dans l'onglet Résumé.",
    app: "// APPLICATION", ver: "Version", check: "Vérifier les mises à jour", upToDate: "L'application est à jour.", site: "site web",
  },
  en: {
    title: "Settings", sub: "Voices, reading aloud, express mode and display.",
    voice: "// VOICES", voiceDesc: "For each language, choose the phone's voice or an offline natural voice. The choice applies to books, quizzes, express mode and Android Auto.",
    fr: "French", en: "English", native: "Phone voice", neural: "Natural voice", nameFr: "Siwis (female, France)", nameEn: "Kristin (female, United States)",
    dl: "Download ({mb} MB)", dling: "Downloading… {p}%", cancel: "Cancel", rm: "Delete", rmConfirm: "Delete the {l} natural voice? You can download it again later.",
    installed: "Installed on the phone ({mb} MB)", notInst: "Not downloaded yet", tryV: "🔊 Try",
    phoneVoice: "Phone voice used", auto: "Automatic (best one)", noApp: "Offline natural voices are available in the MyCertif Android app.",
    oldApp: "Update the app to use natural voices.", noAbi: "This phone is not compatible with natural voices (processor).",
    err: "Download failed: {e}. Check the connection and try again.", errLoad: "The natural voice could not start ({e}): the phone's voice is used.",
    lic: "Free voices: Supertonic 3 (MIT code, OpenRAIL model), Piper Siwis (CC BY 4.0), Tom (AGPL 3.0), Jessica and Pierre (CC BY-SA 4.0), Kristin, John and Cori (public domain), Joe (CC0), Northern (CC BY-SA 4.0). sherpa-onnx engine (Apache 2.0) and espeak-ng (GPL 3.0).",
    stTitle: "Supertonic 3", stDesc: "10 very natural voices, in French and English. One download for all 10.", piTitle: "Piper voices", piDesc: "One voice per download.",
    female: "female", male: "male", accFR: "France", accUS: "United States", accGB: "United Kingdom", hear: "▶ Sample", hearStop: "■ Stop", hearTip: "Listen to a sample (nothing is downloaded)",
    use: "Use", chosen: "✓ Chosen", tryInst: "🔊", tryInstTip: "Try it with the phone's engine", dlV: "📥 {mb} MB", withPair: "downloaded with {n}",
    rmModel: "Delete {n} from the phone? The voices of this download are removed; you can download them again later.",
    busyDl: "Downloading {n}… {p}%", stepEngine: "engine", stepData: "pronunciation", engineNew: "Natural voices move to a new engine (sherpa-onnx 1.13, needed for Supertonic). Download it once ({mb} MB) to get your natural voice back; until then the phone's voice reads.", engineBtn: "📥 New engine ({mb} MB)",
    engineFirst: "The first download adds the engine ({mb} MB).", steps: "Supertonic quality", stepsDesc: "More computing = safer pronunciation, but each sentence starts more slowly on an old phone.", st5: "Fast", st8: "Balanced", st12: "Best",
    chosenV: "Natural voice: {n}",
    sample: "Bonjour ! Voici la voix qui lira tes livres et tes questions. Le D N S de Route 53 traduit les noms de domaine.",
    sampleEn: "Hello! This is the voice that will read your books and questions. Amazon Route 53 is a highly available DNS service.",
    read: "// READING ALOUD", speed: "Voice speed", gap: "Pause between sentences", none: "none",
    chain: "Automatically continue with the next chapter", awake: "Keep the screen on while listening",
    carAuto: "Android Auto: prepare all books and courses automatically", carFr: "Android Auto: read English chapters in French", carFrDesc: "The car translates the chapter while you listen (the phone's translator if Android has one, otherwise Google online: the chapter's text is sent to it). Once translated, the chapter is kept and plays again without network.",
    carAutoDesc: "In the car: Books (each book and its chapters) and Certifications (each chapter as an audio quiz). Updated every time the app opens.",
    xp: "// EXPRESS MODE", xpWait: "Time to answer", xpNext: "Wait before the next question",
    disp: "// DISPLAY", lang: "Interface language", theme: "Theme", dark: "Dark", light: "Light",
    font: "Text size", fontDesc: "Makes all the text in the app bigger or smaller (on this phone, tablet or TV).",
    fonts: ["Small", "Normal", "Large", "Extra large", "Huge"], fontPrev: "Preview: this is the size of questions and books.",
    bfont: "Book text size", bfontDesc: "Makes only the books' text bigger, not the app. Also adjustable inside a book (A− / A+, ⚙ or Aa) or by pinching the screen.",
    sumArch: "Archived summaries", sumArchDesc: "Courses archived from the Summaries tab are hidden there (nothing is deleted, progress is kept).", sumRestore: "Unarchive", archT: "Archives", archDesc: "Archiving hides a certification from Practice, a path from the Tracker or a course from Summaries. Nothing is deleted: progress is kept and you can unarchive at any time.", archCerts: "Certifications (Practice)", archCursus: "Paths (Tracker)", archSum: "Courses (Summaries)", archBtn: "Archive", archLast: "Keep at least one certification visible.", archOk: "“{c}” archived.", archCnt: "{v} visible · {a} archived", archStC: "Hidden from Practice", archStP: "Hidden from the Tracker", archStS: "Hidden from Summaries", archOnS: "VISIBLE", archOffS: "ARCHIVED", archSwLbl: "Show “{c}”", foldAll: "Collapse all", unfoldAll: "Expand all", archBack: "“{c}” unarchived.", sumNone: "No archived course.", sumRestored: "“{c}” is back in the Summaries tab.",
    app: "// APPLICATION", ver: "Version", check: "Check for updates", upToDate: "The app is up to date.", site: "website",
  },
};
/**
 * Questions collées dans Paramètres > Mes certifications. Deux formats :
 *  - JSON : [{ "question": "…", "options": ["…", "…"], "correct": ["B"], "explanation": "…" }]
 *  - texte : un bloc par question, séparés par une ligne vide :
 *      Question…            (une ou plusieurs lignes)
 *      A. option            (A) A: A- marchent aussi, jusqu'à H)
 *      B. option
 *      Réponse : B          (ou « Answer: A, C » pour plusieurs réponses)
 *      Explication : …      (facultatif, ou « Explanation: »)
 * Renvoie { ok: [...], bad: [numéros des blocs ignorés] }.
 */
export function parseQuestions(text) {
  const src = String(text || "").trim(), ok = [], bad = [];
  if (!src) return { ok, bad };
  if (/^[[{]/.test(src)) {
    let arr; try { arr = JSON.parse(src); } catch { return { ok, bad: [1], json: true }; }
    if (!Array.isArray(arr)) arr = [arr];
    arr.forEach((q, i) => {
      const opts = Array.isArray(q.options) ? q.options.map(x => String(x).trim()).filter(Boolean) : [];
      let cor = [].concat(q.correct ?? q.answer ?? []).map(x => (typeof x === "number" ? String.fromCharCode(65 + x) : String(x).trim().toUpperCase().slice(0, 1)));
      cor = [...new Set(cor)].filter(L => L.charCodeAt(0) - 65 < opts.length && L >= "A").sort();
      if (!String(q.question || "").trim() || opts.length < 2 || !cor.length) bad.push(i + 1);
      else ok.push({ question: String(q.question).trim(), options: opts, correct: cor, explanation: String(q.explanation || "").trim() });
    });
    return { ok, bad };
  }
  // blocs séparés par une ligne vide ; une ligne vide à l'intérieur d'une explication est rattachée au bloc précédent
  const blocks = [];
  for (const b of src.split(/\n\s*\n/)) {
    const hasOpt = /^\s*[A-Ha-h]\s*[).:\-]\s+\S/m.test(b);
    if (!hasOpt && blocks.length && !/^\s*(réponse|reponse|answer|correct)/im.test(b)) blocks[blocks.length - 1] += "\n\n" + b;
    else blocks.push(b);
  }
  blocks.forEach((b, i) => {
    const lines = b.split("\n"), qL = [], opts = [], exp = [];
    let cor = [], where = "q";
    for (let raw of lines) {
      const l = raw.trim();
      let m;
      if (where !== "exp" && (m = l.match(/^(?:bonnes? réponses?|réponses?|reponses?|answers?|correct(?: answers?)?)\s*[:：=-]\s*(.+)$/i))) {
        const lead = (m[1].match(/^[A-Ha-h](?:\s*(?:,|;|\/|&|\bet\b|\band\b)?\s*[A-Ha-h](?![\w']))*(?![\w'])/) || [""])[0];
        cor = lead.toUpperCase().match(/[A-H]/g) || []; where = "ans"; continue;
      }
      if ((m = l.match(/^(?:explications?|explanations?|justification)\s*[:：-]\s*(.*)$/i))) { where = "exp"; if (m[1]) exp.push(m[1]); continue; }
      if (where === "exp") { exp.push(raw); continue; }
      if ((m = l.match(/^([A-Ha-h])\s*[).:\-]\s+(.+)$/)) && (opts.length || qL.length) && m[1].toUpperCase().charCodeAt(0) - 65 === opts.length) { opts.push(m[2].trim()); where = "o"; continue; }
      if (where === "o" && l && opts.length) { opts[opts.length - 1] += " " + l; continue; }
      if (where === "q") qL.push(raw);
    }
    const question = qL.join("\n").replace(/^\s*(?:q(?:uestion)?\s*)?\d+\s*[).:-]\s*/i, "").trim();
    cor = [...new Set(cor)].filter(L => L.charCodeAt(0) - 65 < opts.length).sort();
    if (!question || opts.length < 2 || !cor.length) bad.push(i + 1);
    else ok.push({ question, options: opts, correct: cor, explanation: exp.join("\n").trim() });
  });
  return { ok, bad };
}

/**
 * Logo choisi pour une certification : marges blanches retirées (le blanc qui touche les bords devient transparent),
 * puis réduit à 256 px de haut au plus, en WebP (PNG si le navigateur ne sait pas l'écrire). Renvoie une adresse data:.
 */
async function logoDataUrl(file) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("image")); i.src = URL.createObjectURL(file); });
  const W = img.naturalWidth, H = img.naturalHeight;
  if (!W || !H) throw new Error("image");
  const k0 = Math.min(1, 800 / Math.max(W, H)), w = Math.max(1, Math.round(W * k0)), h = Math.max(1, Math.round(H * k0));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); g.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(img.src);
  const d = g.getImageData(0, 0, w, h), p = d.data;
  const white = i => p[i * 4 + 3] > 0 && p[i * 4] > 235 && p[i * 4 + 1] > 235 && p[i * 4 + 2] > 235;
  const seen = new Uint8Array(w * h), st = [];
  const push = i => { if (!seen[i] && white(i)) { seen[i] = 1; st.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (st.length) { const i = st.pop(), x = i % w; p[i * 4 + 3] = 0;
    if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < w * (h - 1)) push(i + w); }
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (p[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) throw new Error(navigator.language.startsWith("fr") ? "image vide" : "empty image");
  g.putImageData(d, 0, 0);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, k = Math.min(1, 256 / Math.max(cw, ch));
  const o = document.createElement("canvas"); o.width = Math.round(cw * k); o.height = Math.round(ch * k);
  const og = o.getContext("2d"); og.imageSmoothingQuality = "high"; og.drawImage(c, x0, y0, cw, ch, 0, 0, o.width, o.height);
  let url = o.toDataURL("image/webp", 0.9);
  if (!url.startsWith("data:image/webp")) url = o.toDataURL("image/png");
  return url;
}

const DL_MB = 58;   // taille d'une voix (le moteur, 8 Mo, est téléchargé avec la première)

/**
 * ctx : { app, esc, getLang, setLang, theme(), setTheme(th), books(), tts, version, checkUpdate(), toast, rerender() }
 */
export function renderSettings(ctx) {
  const { app, esc } = ctx;
  const L = ctx.getLang() === "fr" ? "fr" : "en";
  const fr = () => L === "fr";
  const T = (k, v = {}) => String(TX[L][k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? "");
  const AV = window.AndroidVoice && typeof window.AndroidVoice.status === "function" ? window.AndroidVoice : null;
  const inApp = /SplunkAppVersion\//.test(navigator.userAgent);
  const B = ctx.books(), P = B.prefs();
  const seg = (name, items, cur) => `<div class="seg" role="group">${items.map(([v, lab]) =>
    `<button class="seg-btn mono" data-${name}="${v}" aria-pressed="${String(v) === String(cur)}">${esc(lab)}</button>`).join("")}</div>`;

  // Mes certifications : état de l'écran (fiche ouverte, formulaire affiché, thème en cours d'ajout de questions)
  const CS = renderSettings.cs || (renderSettings.cs = { form: false, edit: 0, open: 0, addQ: 0, seeQ: 0, busy: false });
  const certsHtml = () => {
    if (!ctx.certs) return "";
    const list = ctx.certs.list();
    const form = (c = {}) => `<form class="cc-form" id="cc-form" data-id="${c.id || ""}">
      <label><span>${esc(fr() ? "Nom de la certification *" : "Certification name *")}</span><input type="text" name="name" required maxlength="160" value="${esc(c.name || "")}" placeholder="AWS Certified Solutions Architect – Professional"></label>
      <div class="cc-grid">
        <label><span>${esc(fr() ? "Code de l'examen" : "Exam code")}</span><input type="text" name="code" maxlength="40" value="${esc(c.code || "")}" placeholder="SAP-C02"></label>
        <label><span>${esc(fr() ? "Éditeur" : "Vendor")}</span><input type="text" name="vendor" maxlength="80" value="${esc(c.vendor || "")}" placeholder="AWS"></label>
        <label><span>${esc(fr() ? "Questions à l'examen" : "Exam questions")}</span><input type="number" name="exam_q" min="1" max="500" value="${c.exam_q || 60}"></label>
        <label><span>${esc(fr() ? "Durée (minutes)" : "Duration (minutes)")}</span><input type="number" name="exam_min" min="1" max="1000" value="${c.exam_min || 90}"></label>
        <label><span>${esc(fr() ? "Réussite (%)" : "Pass mark (%)")}</span><input type="number" name="pass_pct" min="1" max="100" value="${c.pass_pct || 70}"></label>
      </div>
      ${c.id ? "" : `<label><span>${esc(fr() ? "Thèmes (un par ligne, facultatif)" : "Topics (one per line, optional)")}</span><textarea name="themes" rows="4" placeholder="${esc(fr() ? "Domaine 1 : …\nDomaine 2 : …" : "Domain 1: …\nDomain 2: …")}"></textarea></label>`}
      <div class="row"><button class="btn btn-primary btn-sm" type="submit" ${CS.busy ? "disabled" : ""}>${c.id ? "💾 " + esc(fr() ? "Enregistrer" : "Save") : "➕ " + esc(fr() ? "Créer la certification" : "Create the certification")}</button>
      <button class="btn btn-ghost btn-sm" type="button" data-cc-cancel>${esc(T("cancel"))}</button></div>
    </form>`;
    const qHelp = fr()
      ? "Une question par bloc, séparées par une ligne vide :\nQuelle est la question ?\nA. Première proposition\nB. Deuxième proposition\nC. Troisième proposition\nD. Quatrième proposition\nRéponse : B\nExplication : pourquoi B est la bonne réponse.\n\nPlusieurs bonnes réponses : « Réponse : A, C ». Le format JSON [{\"question\", \"options\", \"correct\", \"explanation\"}] marche aussi."
      : "One question per block, separated by an empty line:\nWhat is the question?\nA. First option\nB. Second option\nC. Third option\nD. Fourth option\nAnswer: B\nExplanation: why B is right.\n\nSeveral right answers: “Answer: A, C”. JSON [{\"question\", \"options\", \"correct\", \"explanation\"}] works too.";
    const theme = (c, th) => `<li class="cc-theme">
      <div class="cc-th-row"><span class="mono">${esc(th.title)}</span><span class="muted small mono">${th.n} Q</span>
        <span class="row">
          <button class="btn btn-ghost btn-xs" data-cc-addq="${th.id}">➕ ${esc(fr() ? "Questions" : "Questions")}</button>
          ${th.n ? `<button class="btn btn-ghost btn-xs" data-cc-seeq="${th.id}">👁 ${esc(fr() ? "Voir" : "View")}</button>` : ""}
          <button class="btn btn-ghost btn-xs" data-cc-ren="${th.id}" data-title="${esc(th.title)}">✏️</button>
        </span></div>
      ${CS.addQ === th.id ? `<div class="cc-addq">
        <textarea id="cc-qtext" rows="10" placeholder="${esc(qHelp)}"></textarea>
        <p class="muted small" id="cc-qprev">${esc(fr() ? "Colle ou écris tes questions, l'aperçu compte celles qui sont reconnues." : "Paste or type your questions, the preview counts the ones recognized.")}</p>
        <div class="row"><button class="btn btn-primary btn-sm" data-cc-qsave="${th.id}" ${CS.busy ? "disabled" : ""}>💾 ${esc(fr() ? "Ajouter au thème" : "Add to the topic")}</button>
        <button class="btn btn-ghost btn-sm" data-cc-qcancel>${esc(T("cancel"))}</button></div>
      </div>` : ""}
      ${CS.seeQ === th.id ? `<ol class="cc-qlist">${ctx.certs.questions(th.id).map(q => `<li><span>${esc(q.question.length > 160 ? q.question.slice(0, 160) + "…" : q.question)} <span class="muted mono small">→ ${esc([].concat(q.correct).join(", "))}</span></span>
        <button class="btn btn-ghost btn-xs" data-cc-qdel="${q.id}" title="${esc(fr() ? "Supprimer la question" : "Delete the question")}">🗑</button></li>`).join("")}</ol>` : ""}
    </li>`;
    return `<section class="panel set-sec" id="set-certs">
      <h3 class="mono">🎓 ${esc(fr() ? "// MES CERTIFICATIONS" : "// MY CERTIFICATIONS")}</h3>
      <p class="muted">${esc(fr() ? "Ajoute une nouvelle certification : elle apparaît dans l'Entraînement avec son badge, ses thèmes, ses questions et un examen blanc chronométré. Tout est gardé dans ton compte, sur tous tes appareils." : "Add a new certification: it shows up in Practice with its badge, topics, questions and a timed practice exam. Everything is kept in your account, on all your devices.")}</p>
      ${list.length ? `<ul class="cc-list">${list.map(c => `<li class="cc-item${CS.open === c.id ? " open" : ""}">
        <div class="cc-head">${certLogoHtml(c.k)}<div class="cc-title"><strong>${esc(c.name)}</strong>
          <span class="muted small mono">${esc([c.code, c.vendor].filter(Boolean).join(" · "))}${c.code || c.vendor ? " · " : ""}${c.exam_q} Q · ${c.exam_min} min · ${esc(fr() ? "réussite" : "pass")} ${c.pass_pct} %${c.archived ? " · 🗄️" : ""}</span>
          <span class="muted small">${esc(fr() ? `${c.themes.length} thème(s), ${c.themes.reduce((n, x) => n + x.n, 0)} question(s)` : `${c.themes.length} topic(s), ${c.themes.reduce((n, x) => n + x.n, 0)} question(s)`)}</span></div></div>
        <div class="row">
          <button class="btn btn-primary btn-sm" data-cc-go="${c.k}">▶ ${esc(fr() ? "S'entraîner" : "Practice")}</button>
          <button class="btn btn-ghost btn-sm" data-cc-open="${c.id}">${CS.open === c.id ? "▴" : "▾"} ${esc(fr() ? "Thèmes et questions" : "Topics and questions")}</button>
          <button class="btn btn-ghost btn-sm" data-cc-edit="${c.id}">✏️ ${esc(fr() ? "Modifier" : "Edit")}</button>
          <label class="btn btn-ghost btn-sm cc-logo-btn">🖼 ${esc(fr() ? "Logo" : "Logo")}<input type="file" accept="image/*" data-cc-logo="${c.id}" hidden></label>
          ${c.logo ? `<button class="btn btn-ghost btn-sm" data-cc-nologo="${c.id}" title="${esc(fr() ? "Revenir à la médaille" : "Back to the medal")}">✕ ${esc(fr() ? "Logo" : "Logo")}</button>` : ""}
          <button class="btn btn-ghost btn-sm" data-cc-del="${c.id}">🗑 ${esc(T("rm"))}</button>
        </div>
        ${CS.edit === c.id ? form(c) : ""}
        ${CS.open === c.id ? `<ul class="cc-themes">${c.themes.map(th => theme(c, th)).join("")}</ul>
          <div class="row cc-newth"><input type="text" id="cc-newth" maxlength="160" placeholder="${esc(fr() ? "Nouveau thème (ex. Domaine 3 : …)" : "New topic (e.g. Domain 3: …)")}"><button class="btn btn-ghost btn-sm" data-cc-thadd="${c.id}">➕ ${esc(fr() ? "Ajouter le thème" : "Add topic")}</button></div>` : ""}
      </li>`).join("")}</ul>` : ""}
      ${CS.form ? form() : `<button class="btn btn-primary btn-sm" id="cc-new">➕ ${esc(fr() ? "Ajouter une certification" : "Add a certification")}</button>`}
    </section>`;
  };

  let st = {};
  const readSt = () => { try { st = AV ? JSON.parse(AV.status() || "{}") : {}; } catch { st = {}; } };
  readSt();

  const voiceCard = lang => (st.v === 2 ? voiceCard2(lang) : voiceCard1(lang));
  const phoneSel = (lang, withTry) => {
    const phoneVs = (ctx.tts.voices ? ctx.tts.voices(lang) : []);
    const curPhone = (P.vname || {})[lang] || "";
    return phoneVs.length ? `<label class="set-row"><span class="muted small">${esc(T("phoneVoice"))}</span>
        <select data-pvoice="${lang}"><option value="">${esc(T("auto"))}</option>${phoneVs.map(x => `<option value="${esc(x.id)}" ${x.id === curPhone ? "selected" : ""}>${esc(x.label)}</option>`).join("")}</select>
        ${withTry ? `<button class="btn btn-ghost btn-sm" data-vtry="${lang}">${esc(T("tryV"))}</button>` : ""}</label>` : "";
  };
  /** Ancienne appli (une voix par langue). */
  const voiceCard1 = lang => {
    const v = st[lang] || {}, busy = st.busy === lang, other = st.busy && st.busy !== lang;
    const name = lang === "fr" ? T("nameFr") : T("nameEn");
    return `<div class="set-voice" data-vl="${lang}">
      <h4 class="mono">${esc(T(lang))}</h4>
      ${AV ? `<div class="set-row">${seg("eng-" + lang, [["native", T("native")], ["neural", T("neural") + " · " + name]], v.installed && v.use === "neural" ? "neural" : "native")}</div>
      <p class="muted small mono">${busy ? esc(T("dling", { p: st.pct || 0 })) : v.installed ? esc(T("installed", { mb: v.mb || DL_MB })) : esc(T("notInst"))}</p>
      ${busy ? `<div class="set-bar"><span style="width:${st.pct || 0}%"></span></div>` : ""}
      <div class="row">
        ${busy ? `<button class="btn btn-ghost btn-sm" data-vcancel>${esc(T("cancel"))}</button>`
          : v.installed ? `<button class="btn btn-ghost btn-sm" data-vtry="${lang}">${esc(T("tryV"))}</button><button class="btn btn-ghost btn-sm" data-vrm="${lang}">🗑 ${esc(T("rm"))}</button>`
          : `<button class="btn btn-primary btn-sm" data-vdl="${lang}" ${other || !st.abi ? "disabled" : ""}>📥 ${esc(T("dl", { mb: st.engine ? DL_MB : DL_MB + 8 }))}</button>`}
      </div>` : ""}
      ${phoneSel(lang, !AV)}
    </div>`;
  };
  /** Nom affiché d'une voix du catalogue (Supertonic : prénom selon la langue). */
  const vName = (x, lang) => (lang === "fr" ? x.fr : x.en) || x.id;
  const vInfo = x => [x.g === "f" ? T("female") : T("male"), x.acc ? T("acc" + x.acc) : ""].filter(Boolean).join(" · ");
  const modelName = (m, lang) => {
    if (m === "supertonic") return T("stTitle");
    const vs = (st.voices || []).filter(x => x.model === m);
    return vs.map(x => vName(x, lang)).join(" + ");
  };
  /** Plusieurs voix par langue : Supertonic 3 (10 voix, un téléchargement) et voix Piper. */
  const voiceCard2 = lang => {
    const v = st[lang] || {}, ms = st.models || {}, all = (st.voices || []).filter(x => x.lang === lang || x.lang === "*");
    const sel = all.find(x => x.id === v.voice) || all[0] || {};
    const busyAny = !!st.busy, eng = st.engine ? 0 : (st.engineMb || 44);
    const row = x => {
      const m = ms[x.model] || {}, inst = !!m.installed && (st.engine || false) && (m.kind !== "piper" || st.data);
      const me = st.busyVoice === x.id || (st.busy === x.model && !st.busyVoice);
      const isSel = x.id === sel.id && v.use === "neural" && v.installed;
      const pair = x.model !== "supertonic" && (st.voices || []).filter(y => y.model === x.model && y.id !== x.id);
      let act;
      if (inst) act = (isSel ? `<button class="btn btn-primary btn-xs" disabled>${esc(T("chosen"))}</button>` : `<button class="btn btn-ghost btn-xs" data-vuse="${x.id}" data-vlang="${lang}">${esc(T("use"))}</button>`)
        + `<button class="btn btn-ghost btn-xs" data-vtryv="${x.id}" data-vlang="${lang}" title="${esc(T("tryInstTip"))}">${esc(T("tryInst"))}</button>`;
      else if (m.installed && !st.engine) act = "";
      else act = x.model === "supertonic" ? `<button class="btn btn-ghost btn-xs" data-vget="${x.id}" data-vlang="${lang}" ${busyAny || !st.abi ? "disabled" : ""}>📥</button>`
        : `<button class="btn btn-ghost btn-xs" data-vget="${x.id}" data-vlang="${lang}" ${busyAny || !st.abi ? "disabled" : ""}>${esc(T("dlV", { mb: (m.mb || 64) + eng }))}</button>`;
      return `<li class="set-vrow${isSel ? " sel" : ""}${me ? " busy" : ""}" data-vid="${x.id}">
        <span class="set-vname"><strong>${esc(vName(x, lang))}</strong> <span class="muted small">${esc(vInfo(x))}${pair && pair.length ? " · " + esc(T("withPair", { n: pair.map(y => vName(y, lang)).join(", ") })) : ""}</span></span>
        <span class="row set-vact"><button class="btn btn-ghost btn-xs" data-vhear="${x.id}" data-vlang="${lang}" title="${esc(T("hearTip"))}">${esc(T("hear"))}</button>${act}
        ${inst && x.model !== "supertonic" ? `<button class="btn btn-ghost btn-xs" data-vrmm="${x.model}" data-vlang="${lang}" title="${esc(T("rm"))}">🗑</button>` : ""}</span>
      </li>`;
    };
    const stv = all.filter(x => x.model === "supertonic"), piv = all.filter(x => x.model !== "supertonic"), sm = ms.supertonic || {};
    const stInst = !!sm.installed;
    return `<div class="set-voice" data-vl="${lang}">
      <h4 class="mono">${esc(T(lang))}</h4>
      <div class="set-row">${seg("eng-" + lang, [["native", T("native")], ["neural", T("neural") + (sel.id ? " · " + vName(sel, lang) : "")]], v.installed && v.use === "neural" ? "neural" : "native")}</div>
      <p class="muted small mono">${esc(v.installed && v.use === "neural" ? T("chosenV", { n: vName(sel, lang) }) : T("native"))}</p>
      <div class="set-vgroup">
        <div class="set-vhead"><span><strong>${esc(T("stTitle"))}</strong> <span class="muted small">${esc(T("stDesc"))}</span></span>
          ${stInst ? `<span class="row"><span class="muted small mono">${sm.mb} ${fr() ? "Mo" : "MB"}</span><button class="btn btn-ghost btn-xs" data-vrmm="supertonic" title="${esc(T("rm"))}">🗑</button></span>`
            : `<button class="btn btn-primary btn-xs" data-vget="${(stv.find(x => x.id === sel.id) || stv[0] || {}).id || ""}" data-vlang="${lang}" ${busyAny || !st.abi ? "disabled" : ""}>${esc(T("dlV", { mb: (sm.mb || 123) + eng }))}</button>`}</div>
        <ul class="set-vlist">${stv.map(row).join("")}</ul>
      </div>
      <div class="set-vgroup">
        <div class="set-vhead"><span><strong>${esc(T("piTitle"))}</strong> <span class="muted small">${esc(T("piDesc"))}</span></span></div>
        <ul class="set-vlist">${piv.map(row).join("")}</ul>
      </div>
      ${phoneSel(lang, false)}
    </div>`;
  };

  const paint = () => {
    readSt();
    const xp = xpSettings();
    app.innerHTML = `<section class="settings">
      <header class="bk-head"><div><p class="kicker mono">// settings</p><h1>${esc(T("title"))}</h1><p class="muted">${esc(T("sub"))}</p></div>
        <button class="btn btn-ghost btn-sm set-foldall" id="set-foldall"></button></header>

      ${ctx.offline ? `<section class="panel set-sec" id="set-off">
        <h3 class="mono">✈️ ${esc(fr() ? "// HORS LIGNE" : "// OFFLINE")}</h3>
        <p class="muted" id="set-off-st">…</p>
        <div class="auto-row">
          <button class="switch${ctx.offline.auto() ? " on" : ""}" id="set-off-auto" role="switch" aria-checked="${ctx.offline.auto()}"><span class="knob"></span><span class="mono">${ctx.offline.auto() ? "ON" : "OFF"}</span></button>
          <span><strong>${esc(fr() ? "Mode hors ligne complet" : "Full offline mode")}</strong> <span class="muted">${esc(ctx.offline.auto()
            ? (fr() ? "Activé : tout le site tourne sur la copie de l'appareil, sans Internet ni connexion au compte. Ce que vous faites est envoyé quand vous le désactivez." : "On: the whole site runs on this device's copy, without Internet or sign-in. Your work is sent when you turn it off.")
            : (fr() ? "Télécharge tout (questions, progression, suivi, résumés, livres, fichiers du site), puis l'application n'utilise plus Internet et ne demande jamais la connexion." : "Downloads everything (questions, progress, plan, summaries, books, site files), then the app no longer uses the Internet and never asks you to sign in."))}</span></span>
        </div>
        <div class="row">
          ${ctx.offline.expired && ctx.offline.expired() ? `<button class="btn btn-primary btn-sm" id="set-off-rc">🔑 ${esc(fr() ? "Se reconnecter pour synchroniser" : "Sign in again to sync")}</button>` : ""}
          <button class="btn ${ctx.offline.enabled && !ctx.offline.enabled() ? "btn-primary" : "btn-ghost"} btn-sm" id="set-off-dl" ${ctx.offline.offline() ? "disabled" : ""}>📥 ${esc(ctx.offline.enabled && !ctx.offline.enabled() ? (fr() ? "Télécharger pour le hors ligne" : "Download for offline") : (fr() ? "Mettre à jour la copie" : "Update the copy"))}</button>
          ${ctx.offline.enabled && ctx.offline.enabled() && ctx.offline.remove ? `<button class="btn btn-ghost btn-sm" id="set-off-rm" ${ctx.offline.offline() ? "disabled" : ""}>🗑 ${esc(fr() ? "Supprimer de l'appareil" : "Remove from this device")}</button>` : ""}
        </div>
        <p class="muted small" id="set-off-sto"></p>
        ${inApp ? "" : `<p class="muted small">${esc(fr() ? "Vidéos : sur PC, enregistrez-les dans un dossier (bouton 💾 des vidéos) pour les lire sans Internet." : "Videos: on PC, save them to a folder (💾 button on videos) to play them without Internet.")}</p>`}
      </section>` : ""}

      ${certsHtml()}

      <section class="panel set-sec" id="set-voice">
        <h3 class="mono">${esc(T("voice"))}</h3>
        <p class="muted">${esc(T("voiceDesc"))}</p>
        ${!AV ? `<p class="hint mono">${esc(inApp ? T("oldApp") : T("noApp"))}</p>` : !st.abi ? `<p class="hint mono">${esc(T("noAbi"))}</p>` : ""}
        ${st.error && st.error !== "cancel" ? `<p class="hint mono set-err">${esc((st.busy ? T("err") : (st.fr && st.fr.installed) || (st.en && st.en.installed) ? T("errLoad") : T("err")).replace("{e}", st.error))}</p>` : ""}
        ${AV && st.v === 2 && st.oldEngine && !st.busy ? `<div class="hint set-eng"><p>${esc(T("engineNew", { mb: st.engineMb || 44 }))}</p><button class="btn btn-primary btn-sm" data-vengine>${esc(T("engineBtn", { mb: st.engineMb || 44 }))}</button></div>` : ""}
        ${AV && st.v === 2 && st.busy ? `<div class="set-busy"><p class="muted small mono">${esc(T("busyDl", { n: st.busy === "engine2" ? T("stepEngine") : modelName(st.busy, L), p: st.pct || 0 }))}${st.step && st.step !== st.busy ? " · " + esc(st.step === "engine2" ? T("stepEngine") : st.step === "data" ? T("stepData") : "") : ""}</p>
          <div class="set-bar"><span style="width:${st.pct || 0}%"></span></div><button class="btn btn-ghost btn-sm" data-vcancel>${esc(T("cancel"))}</button></div>` : ""}
        ${AV && st.v === 2 && !st.engine && !st.oldEngine && !st.busy ? `<p class="muted small">${esc(T("engineFirst", { mb: st.engineMb || 44 }))}</p>` : ""}
        <div class="set-voices">${voiceCard("fr")}${voiceCard("en")}</div>
        ${AV && st.v === 2 && st.models && st.models.supertonic && st.models.supertonic.installed ? `<div class="set-row"><span>${esc(T("steps"))}</span>${seg("vsteps", [[5, T("st5")], [8, T("st8")], [12, T("st12")]], st.steps || 8)}</div><p class="muted small">${esc(T("stepsDesc"))}</p>` : ""}
        ${AV ? `<p class="muted small">${esc(T("lic"))}</p>` : ""}
      </section>

      <section class="panel set-sec" id="set-read">
        <h3 class="mono">${esc(T("read"))}</h3>
        <div class="set-row"><span>${esc(T("speed"))}</span>${seg("rate", B.RATES.map(x => [x, x + "×"]), P.rate)}</div>
        <div class="set-row"><span>${esc(T("gap"))}</span>${seg("gap", B.GAPS.map(x => [x, x ? String(x).replace(".", L === "fr" ? "," : ".") + " s" : T("none")]), P.gap)}</div>
        <label class="set-row set-check"><input type="checkbox" id="set-chain" ${P.chain ? "checked" : ""}> <span>${esc(T("chain"))}</span></label>
        <label class="set-row set-check"><input type="checkbox" id="set-awake" ${P.awake ? "checked" : ""}> <span>${esc(T("awake"))}</span></label>
        ${window.AndroidCar ? `<label class="set-row set-check"><input type="checkbox" id="set-car" ${P.carAuto !== false ? "checked" : ""}> <span>${esc(T("carAuto"))}</span></label>
        <p class="muted">${esc(T("carAutoDesc"))}</p>
        <label class="set-row set-check"><input type="checkbox" id="set-carfr" ${P.carFr !== false ? "checked" : ""}> <span>${esc(T("carFr"))}</span></label>
        <p class="muted">${esc(T("carFrDesc"))}</p>` : ""}
      </section>

      <section class="panel set-sec" id="set-xp">
        <h3 class="mono">${esc(T("xp"))}</h3>
        <div class="set-row"><span>${esc(T("xpWait"))}</span>${seg("xpwait", [15, 30, 45, 60].map(x => [x, x + " s"]), xp.wait)}</div>
        <div class="set-row"><span>${esc(T("xpNext"))}</span>${seg("xpnext", [2, 4, 6, 8].map(x => [x, x + " s"]), xp.next)}</div>
      </section>

      <section class="panel set-sec" id="set-disp">
        <h3 class="mono">${esc(T("disp"))}</h3>
        <div class="set-row"><span>${esc(T("lang"))}</span>${seg("ulang", [["fr", "Français"], ["en", "English"]], L)}</div>
        <div class="set-row"><span>${esc(T("theme"))}</span>${seg("theme", [["dark", T("dark")], ["light", T("light")]], ctx.theme())}</div>
        <div class="set-row set-font"><span>${esc(T("font"))}</span>${seg("ufont", FONT_SIZES.map((x, i) => [x, TX[L].fonts[i]]), fontScale())}</div>
        <p class="muted small">${esc(T("fontDesc"))}</p>
        <p class="set-font-prev">${esc(T("fontPrev"))}</p>
        <div class="set-row set-font"><span>${esc(T("bfont"))}</span>${seg("bfont", B.BF_PRE.map(x => [x, Math.round(x * 100) + " %"]), P.font)}</div>
        <p class="muted small">${esc(T("bfontDesc"))}</p>
      </section>

      <section class="panel set-sec" id="set-vid">
        <h3 class="mono">🎬 ${esc(fr() ? "VIDÉOS" : "VIDEOS")}</h3>
        <p class="muted">${esc(fr() ? "Les vidéos YouTube que tu as référencées dans les résumés, le Suivi et les projets (bouton 🎬)." : "The YouTube videos you referenced in summaries, Suivi and projects (🎬 button).")}</p>
        <a class="btn btn-ghost btn-sm" href="#/videos">🎬 ${esc(fr() ? "Mes vidéos" : "My videos")}</a>
        ${(() => { const cur = videoApp(), known = VIDEO_APPS.some(o => o.k === cur), lt = appInstalled("com.github.libretube") || appInstalled("com.github.libretube.debug");
          return `<div class="set-row"><span>${esc(fr() ? "Ouvrir les vidéos dans" : "Open videos in")}</span>${seg("vapp", [...VIDEO_APPS.map(o => [o.k, fr() ? o.fr : o.en]), ["other", fr() ? "Autre appli" : "Other app"]], known ? cur : "other")}</div>
          ${(() => { const dl = detectedApps(); if (!dl) return "";
            return `<div class="set-row"><span>${esc(fr() ? "Applis trouvées sur cet appareil" : "Apps found on this device")}</span>${dl.length
              ? `<div class="seg" role="group">${dl.map(o => `<button class="seg-btn mono" data-vpk="${esc(o.p)}" aria-pressed="${o.p === cur || (cur === "libretube" && /^com\.github\.libretube/.test(o.p)) || (cur === "youtube" && o.p === "com.google.android.youtube")}" title="${esc(o.p)}">${esc(o.l)}</button>`).join("")}</div>`
              : `<span class="muted small">${esc(fr() ? "aucune" : "none")}</span>`}</div>`; })()}
          <div class="set-row"><span>${esc(fr() ? "Quand je touche une vidéo" : "When I tap a video")}</span>${seg("vtap", [...(canNative() ? [["native", fr() ? "Lecteur LibreTube intégré" : "Built-in LibreTube player"]] : []), ["inapp", fr() ? "Lecteur YouTube intégré" : "Built-in YouTube player"], ["app", fr() ? "Ouvrir dans l'appli choisie" : "Open in the chosen app"]], videoTap())}</div>
          ${(() => { const lo = lastOpen(); return lo ? `<p class="muted small mono">${esc((fr() ? "Dernière ouverture : " : "Last open: ") + (lo.how === "chooser" ? (fr() ? "appli introuvable (" + lo.pk + "), choix d'Android" : "app not found (" + lo.pk + "), Android chooser") : lo.pk + (lo.how === "send" ? (fr() ? " (lien partagé)" : " (shared link)") : "")))}</p>` : ""; })()}
          <div class="set-row" id="set-vapp-other" ${known ? "hidden" : ""}><span>${esc(fr() ? "Identifiant de l'appli Android" : "Android app id")}</span><input type="text" id="set-vapp-pk" class="vd-q" style="max-width:280px" placeholder="com.exemple.video" value="${known ? "" : esc(cur)}"></div>
          <p class="muted small">${esc(!inApp ? (fr() ? "Ce réglage sert dans l'appli Android." : "This setting is used in the Android app.")
            : !canPickApp() ? (fr() ? "Mets l'appli à jour (3.62 ou plus) pour ouvrir directement l'appli choisie." : "Update the app (3.62 or later) to open the chosen app directly.")
            : (lt ? (fr() ? "LibreTube est installé sur cet appareil. " : "LibreTube is installed on this device. ") : (fr() ? "LibreTube n'est pas détecté sur cet appareil. " : "LibreTube is not detected on this device. "))
              + (fr() ? "Si l'appli choisie n'est pas installée, Android propose les applis possibles. Réglage propre à cet appareil." : "If the chosen app is not installed, Android lists the possible apps. Setting kept on this device."))}</p>`; })()}
        ${ghSettingsHtml()}
      </section>

      <section class="panel set-sec" id="set-arch">
        <h3 class="mono">🗄️ ${esc(T("archT"))}</h3>
        <p class="muted">${esc(T("archDesc"))}</p>
        ${[["certs", T("archCerts"), ctx.arch && ctx.arch.certs()], ["cursus", T("archCursus"), ctx.arch && ctx.arch.cursus()], ["sum", T("archSum"), B.sumAll && B.sumAll()]]
          .filter(g => g[2] && g[2].length).map(([g, title, list]) => { const nOff = list.filter(x => x.on).length; return `<div class="arch-grp">
          <h4 class="mono arch-h"><span>${esc(title)}</span><span class="arch-cnt">${esc(T("archCnt", { v: list.length - nOff, a: nOff }))}</span></h4>
          <ul class="arch-list">${list.map(x => { const lg = certLogoHtml(x.k, 30); return `<li class="arch-row${x.on ? " is-arch" : ""}">
            <span class="arch-ic">${lg || "🎓"}</span>
            <span class="arch-txt"><strong>${esc(x.name)}</strong>${x.on ? `<small class="muted">${esc(T(g === "certs" ? "archStC" : g === "cursus" ? "archStP" : "archStS"))}</small>` : ""}</span>
            <button class="switch arch-sw${x.on ? "" : " on"}" role="switch" aria-checked="${!x.on}" aria-label="${esc(T("archSwLbl", { c: x.name }))}" data-arch-g="${g}" data-arch-k="${esc(x.k)}" data-arch-n="${esc(x.name)}" data-arch-on="${x.on ? 0 : 1}"><span class="knob"></span><span class="mono">${esc(x.on ? T("archOffS") : T("archOnS"))}</span></button></li>`; }).join("")}</ul></div>`; }).join("")}
      </section>

      <section class="panel set-sec" id="set-app">
        <h3 class="mono">${esc(T("app"))}</h3>
        <div class="set-row"><span>${esc(T("ver"))}</span><span class="mono">${esc(ctx.version || T("site"))}</span></div>
        ${inApp ? `<button class="btn btn-ghost btn-sm" id="set-upd">🔄 ${esc(T("check"))}</button>` : ""}
      </section>
    </section>`;
    bind();
    bindCerts();
    foldify();
  };

  // Sections pliables : chaque section se replie en touchant son titre ; état gardé sur l'appareil (repliées par défaut)
  const FOLD_KEY = "mycertif-set-open";
  const openGet = () => { try { const o = JSON.parse(localStorage.getItem(FOLD_KEY) || "{}"); return o && typeof o === "object" ? o : {}; } catch { return {}; } };
  const openSet = (id, on) => { const o = openGet(); if (on) o[id] = 1; else delete o[id]; try { localStorage.setItem(FOLD_KEY, JSON.stringify(o)); } catch { /* */ } };
  const secs = () => [...app.querySelectorAll(".settings > .set-sec[id]")];
  const foldAllLbl = () => { const b = app.querySelector("#set-foldall"); if (b) { const any = secs().some(x => !x.classList.contains("folded")); b.textContent = (any ? "⊟ " : "⊞ ") + T(any ? "foldAll" : "unfoldAll"); b.dataset.open = any ? "1" : ""; } };
  const setOpen = (sec, on, save = true) => {
    sec.classList.toggle("folded", !on);
    const h = sec.querySelector(".set-fold-h"); if (h) h.setAttribute("aria-expanded", String(on));
    if (save) openSet(sec.id, on);
  };
  const foldify = () => {
    const o = openGet();
    secs().forEach(sec => {
      const h = sec.querySelector("h3"); if (!h) return;
      h.classList.add("set-fold-h"); h.setAttribute("role", "button"); h.tabIndex = 0;
      setOpen(sec, !!o[sec.id], false);
      const tog = () => { setOpen(sec, sec.classList.contains("folded")); foldAllLbl(); };
      h.onclick = tog;
      h.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tog(); } };
    });
    const b = app.querySelector("#set-foldall");
    if (b) b.onclick = () => { const close = b.dataset.open === "1"; secs().forEach(sec => setOpen(sec, !close)); foldAllLbl(); };
    foldAllLbl();
  };
  renderSettings.openSec = id => { const sec = app.querySelector("#" + id); if (sec) setOpen(sec, true); foldAllLbl(); };

  const bindCerts = () => {
    if (!ctx.certs) return;
    const $ = q => app.querySelector(q), all = (q, f) => app.querySelectorAll(q).forEach(f);
    const run = async (fn, okMsg) => {
      CS.busy = true;
      try { const r = await fn(); CS.busy = false; if (okMsg) ctx.toast(typeof okMsg === "function" ? okMsg(r) : okMsg, "ok"); paint(); return r; }
      catch (e) { CS.busy = false; console.error(e); ctx.toast((fr() ? "Échec : " : "Failed: ") + (e.message || e), "err"); paint(); }
    };
    const nb = $("#cc-new"); if (nb) nb.onclick = () => { CS.form = true; CS.edit = 0; paint(); $("#cc-form input[name=name]").focus(); };
    all("[data-cc-cancel]", b => b.onclick = () => { CS.form = false; CS.edit = 0; paint(); });
    const f = $("#cc-form");
    if (f) f.onsubmit = e => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(f));
      const num = (x, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(+x) || d));
      const c = { name: String(v.name || "").trim(), code: String(v.code || "").trim() || null, vendor: String(v.vendor || "").trim() || null,
        exam_q: num(v.exam_q, 1, 500, 60), exam_min: num(v.exam_min, 1, 1000, 90), pass_pct: num(v.pass_pct, 1, 100, 70) };
      if (!c.name) return;
      const id = +f.dataset.id;
      if (id) run(() => ctx.certs.update(id, c).then(() => { CS.edit = 0; }), fr() ? "Certification enregistrée." : "Certification saved.");
      else {
        const themes = String(v.themes || "").split("\n").map(x => x.trim()).filter(Boolean);
        run(() => ctx.certs.create(c, themes).then(k => { CS.form = false; CS.open = +k.slice(1); }),
          fr() ? `« ${c.name} » est ajoutée. Ajoute maintenant ses questions dans chaque thème.` : `“${c.name}” added. Now add its questions in each topic.`);
      }
    };
    all("[data-cc-go]", b => b.onclick = () => ctx.certs.open(b.dataset.ccGo));
    all("[data-cc-open]", b => b.onclick = () => { CS.open = CS.open === +b.dataset.ccOpen ? 0 : +b.dataset.ccOpen; CS.addQ = CS.seeQ = 0; paint(); });
    all("[data-cc-edit]", b => b.onclick = () => { CS.edit = CS.edit === +b.dataset.ccEdit ? 0 : +b.dataset.ccEdit; CS.form = false; paint(); });
    all("[data-cc-logo]", inp => inp.onchange = async () => {
      const file = inp.files && inp.files[0]; if (!file) return;
      try {
        const url = await logoDataUrl(file);
        run(() => ctx.certs.update(+inp.dataset.ccLogo, { logo: url }), fr() ? "Logo enregistré." : "Logo saved.");
      } catch (e) { ctx.toast((fr() ? "Image illisible : " : "Unreadable image: ") + (e.message || e), "err"); }
    });
    all("[data-cc-nologo]", b => b.onclick = () => run(() => ctx.certs.update(+b.dataset.ccNologo, { logo: null })));
    all("[data-cc-del]", b => b.onclick = () => {
      const c = ctx.certs.list().find(x => x.id === +b.dataset.ccDel); if (!c) return;
      if (!confirm(fr() ? `Supprimer « ${c.name} », ses thèmes, ses questions et les séances faites dessus ? C'est définitif (pour la masquer seulement, utilise Archives).` : `Delete “${c.name}”, its topics, questions and the sessions done on it? This is permanent (to only hide it, use Archives).`)) return;
      run(() => ctx.certs.remove(c.id), fr() ? "Certification supprimée." : "Certification deleted.");
    });
    all("[data-cc-thadd]", b => b.onclick = () => {
      const t = ($("#cc-newth").value || "").trim(); if (!t) return;
      run(() => ctx.certs.addTheme(+b.dataset.ccThadd, t), fr() ? "Thème ajouté." : "Topic added.");
    });
    all("[data-cc-ren]", b => b.onclick = () => {
      const t = (prompt(fr() ? "Nom du thème" : "Topic name", b.dataset.title) || "").trim();
      if (t && t !== b.dataset.title) run(() => ctx.certs.renameTheme(+b.dataset.ccRen, t));
    });
    all("[data-cc-addq]", b => b.onclick = () => { CS.addQ = CS.addQ === +b.dataset.ccAddq ? 0 : +b.dataset.ccAddq; CS.seeQ = 0; paint(); const ta = $("#cc-qtext"); if (ta) ta.focus(); });
    all("[data-cc-seeq]", b => b.onclick = () => { CS.seeQ = CS.seeQ === +b.dataset.ccSeeq ? 0 : +b.dataset.ccSeeq; CS.addQ = 0; paint(); });
    all("[data-cc-qcancel]", b => b.onclick = () => { CS.addQ = 0; paint(); });
    const ta = $("#cc-qtext"), pv = $("#cc-qprev");
    if (ta && pv) ta.oninput = () => {
      const r = parseQuestions(ta.value);
      pv.textContent = !ta.value.trim() ? "" : (fr() ? `${r.ok.length} question(s) reconnue(s)` : `${r.ok.length} question(s) recognized`)
        + (r.bad.length ? (fr() ? ` · bloc(s) ignoré(s) : ${r.bad.join(", ")} (question, 2 propositions et « Réponse : » nécessaires)` : ` · block(s) skipped: ${r.bad.join(", ")} (question, 2 options and “Answer:” needed)`) : "");
    };
    all("[data-cc-qsave]", b => b.onclick = () => {
      const r = parseQuestions(ta ? ta.value : "");
      if (!r.ok.length) { ctx.toast(fr() ? "Aucune question reconnue : vérifie le format (exemple dans la zone de texte)." : "No question recognized: check the format (example in the text box).", "err"); return; }
      if (r.bad.length && !confirm(fr() ? `${r.bad.length} bloc(s) ne sont pas reconnus et seront ignorés. Continuer ?` : `${r.bad.length} block(s) are not recognized and will be skipped. Continue?`)) return;
      run(() => ctx.certs.addQuestions(+b.dataset.ccQsave, r.ok).then(n => { CS.addQ = 0; return n; }), n => (fr() ? `${n} question(s) ajoutée(s).` : `${n} question(s) added.`));
    });
    all("[data-cc-qdel]", b => b.onclick = () => {
      if (confirm(fr() ? "Supprimer cette question ?" : "Delete this question?")) run(() => ctx.certs.deleteQuestion(+b.dataset.ccQdel));
    });
  };

  const sample = lang => (lang === "fr" ? TX[L].sample : TX[L].sampleEn);
  const bind = () => {
    app.querySelectorAll("[data-vapp]").forEach(bt => (bt.onclick = () => {
      const v = bt.dataset.vapp;
      if (v === "other") { app.querySelector("#set-vapp-other").hidden = false; app.querySelectorAll("[data-vapp]").forEach(x => x.setAttribute("aria-pressed", String(x === bt))); app.querySelector("#set-vapp-pk").focus(); return; }
      setVideoApp(v); paint();
    }));
    app.querySelectorAll("[data-vtap]").forEach(bt => (bt.onclick = () => { setVideoTap(bt.dataset.vtap); paint(); }));
    app.querySelectorAll("[data-vpk]").forEach(bt => (bt.onclick = () => { setVideoApp(bt.dataset.vpk); paint(); }));
    const vpk = app.querySelector("#set-vapp-pk");
    ghSettingsBind(app);
    if (vpk) vpk.onchange = () => { const v = vpk.value.trim(); if (/^[a-zA-Z][\w]*(\.[\w]+)+$/.test(v)) { setVideoApp(v); ctx.toast(fr() ? "Appli vidéo enregistrée." : "Video app saved.", "ok"); } else if (v) ctx.toast(fr() ? "Identifiant non valide (ex. com.github.libretube)." : "Invalid id (e.g. com.github.libretube).", "err"); };
    if (ctx.offline) {
      ctx.offline.info().then(x => { const el = app.querySelector("#set-off-st"); if (el) el.textContent = x; }).catch(() => {});
      const ob = app.querySelector("#set-off-dl");
      if (ob) ob.onclick = () => ctx.offline.run(ob);
      const au = app.querySelector("#set-off-auto");
      if (au) au.onclick = () => ctx.offline.toggleAuto(au);
      if (ctx.offline.storage && !inApp) ctx.offline.storage().then(x => {
        const el = app.querySelector("#set-off-sto"); if (!el) return;
        const mb = v => Math.round(v / 1048576) + " Mo";
        el.textContent = (x.persisted ? (fr() ? "🔒 Stockage protégé : le navigateur ne l'efface pas pour faire de la place." : "🔒 Protected storage: the browser won't evict it.")
          : (fr() ? "⚠️ Stockage non protégé : le navigateur peut l'effacer." : "⚠️ Storage not protected: the browser may clear it."))
          + (x.usage ? ` ${mb(x.usage)}${fr() ? " utilisés." : " used."}` : "")
          + (fr() ? " Si Edge efface les données à la fermeture, ajoutez ce site à « Ne pas effacer » (edge://settings/clearBrowsingDataOnClose), sinon la session et la copie disparaissent." : " If Edge clears data on close, add this site to \"Don't clear\" (edge://settings/clearBrowsingDataOnClose), or the session and the copy are lost.");
      }).catch(() => {});
      const rm = app.querySelector("#set-off-rm");
      if (rm) rm.onclick = () => ctx.offline.remove();
      const rc = app.querySelector("#set-off-rc");
      if (rc) rc.onclick = () => ctx.offline.reconnect();
    }
    app.querySelectorAll("[data-vdl]").forEach(b => b.onclick = () => { AV.download(b.dataset.vdl); });
    app.querySelectorAll("[data-vcancel]").forEach(b => b.onclick = () => AV.cancel());
    app.querySelectorAll("[data-arch-g]").forEach(b => b.onclick = () => {
      const g = b.dataset.archG, k = b.dataset.archK, on = b.dataset.archOn === "1";
      const name = b.dataset.archN || "";
      const ok = g === "certs" ? ctx.arch.setCert(k, on) : g === "cursus" ? ctx.arch.setCursus(k, on) : (B.sumSet(k, on), true);
      if (!ok) { if (ctx.toast) ctx.toast(T("archLast"), "err"); return; }
      if (ctx.toast) ctx.toast(on ? T("archOk", { c: name }) : T("archBack", { c: name }), "ok"); paint();
    });
    app.querySelectorAll("[data-vrm]").forEach(b => b.onclick = () => {
      if (confirm(T("rmConfirm", { l: T(b.dataset.vrm).toLowerCase() }))) AV.remove(b.dataset.vrm);
    });
    app.querySelectorAll("[data-vtry]").forEach(b => b.onclick = () => {
      const l = b.dataset.vtry; ctx.tts.stop(); ctx.tts.speak(sample(l), l, P.rate, () => {}, (P.vname || {})[l] || "");
    });
    for (const l of ["fr", "en"]) app.querySelectorAll(`[data-eng-${l}]`).forEach(b => b.onclick = () => {
      const want = b.getAttribute(`data-eng-${l}`);
      if (want === "neural" && !(st[l] && st[l].installed)) {
        if (st.v === 2) { if (st.oldEngine && st.abi && !st.busy) AV.dlVoice("", l); else { const c = app.querySelector(`.set-voice[data-vl="${l}"] .set-vgroup`); if (c) c.scrollIntoView({ behavior: "smooth", block: "center" }); } }
        else if (st.abi && !st.busy) AV.download(l);
        return;
      }
      AV.setEngine(l, want); paint();
    });
    // plusieurs voix par langue (appli 4.14 et plus)
    const hearStop = () => { const h = renderSettings.hear; if (h) { h.a.pause(); h.b.textContent = T("hear"); renderSettings.hear = null; } };
    app.querySelectorAll("[data-vhear]").forEach(b => b.onclick = () => {
      const prev = renderSettings.hear && renderSettings.hear.b;
      hearStop(); ctx.tts.stop(); if (AV && AV.stopTry) AV.stopTry();
      if (prev === b) return;
      const id = b.dataset.vhear, lang = b.dataset.vlang;
      const a = new Audio(`assets/voices/${id.startsWith("st-") ? id + "-" + lang : id}.mp3`);
      renderSettings.hear = { a, b, id, lang }; b.textContent = T("hearStop");
      a.onended = a.onerror = () => { if (renderSettings.hear && renderSettings.hear.a === a) hearStop(); };
      a.play().catch(() => hearStop());
    });
    if (renderSettings.hear) {          // extrait en cours pendant un nouvel affichage (progression du téléchargement)
      const h = renderSettings.hear, nb = app.querySelector(`[data-vhear="${h.id}"][data-vlang="${h.lang}"]`);
      if (nb) { h.b = nb; nb.textContent = T("hearStop"); }
    }
    app.querySelectorAll("[data-vget]").forEach(b => b.onclick = () => { if (b.dataset.vget) { hearStop(); AV.dlVoice(b.dataset.vget, b.dataset.vlang || "fr"); } });
    app.querySelectorAll("[data-vengine]").forEach(b => b.onclick = () => AV.dlVoice("", "fr"));
    app.querySelectorAll("[data-vuse]").forEach(b => b.onclick = () => { AV.select(b.dataset.vlang, b.dataset.vuse); paint(); });
    app.querySelectorAll("[data-vtryv]").forEach(b => b.onclick = () => {
      hearStop(); ctx.tts.stop();
      AV.tryVoice(b.dataset.vtryv, b.dataset.vlang, sample(b.dataset.vlang));
    });
    app.querySelectorAll("[data-vrmm]").forEach(b => b.onclick = () => {
      if (confirm(T("rmModel", { n: modelName(b.dataset.vrmm, b.dataset.vlang || L) }))) AV.removeModel(b.dataset.vrmm);
    });
    app.querySelectorAll("[data-vsteps]").forEach(b => b.onclick = () => { AV.setSteps(+b.dataset.vsteps); paint(); });
    app.querySelectorAll("[data-pvoice]").forEach(s => s.onchange = () => { B.setVoice(s.dataset.pvoice, s.value); });
    app.querySelectorAll("[data-rate]").forEach(b => b.onclick = () => { B.setPref("rate", +b.dataset.rate); paint(); });
    app.querySelectorAll("[data-gap]").forEach(b => b.onclick = () => { B.setPref("gap", +b.dataset.gap); paint(); });
    const ch = app.querySelector("#set-chain"); ch.onchange = () => B.setPref("chain", ch.checked);
    const aw = app.querySelector("#set-awake"); aw.onchange = () => B.setPref("awake", aw.checked);
    const cf = app.querySelector("#set-carfr"); if (cf) cf.onchange = () => B.setPref("carFr", cf.checked);
    const ca = app.querySelector("#set-car"); if (ca) ca.onchange = () => { B.setPref("carAuto", ca.checked); if (ca.checked) B.carSyncAll(); };
    app.querySelectorAll("[data-xpwait]").forEach(b => b.onclick = () => { setXp("wait", +b.dataset.xpwait); paint(); });
    app.querySelectorAll("[data-xpnext]").forEach(b => b.onclick = () => { setXp("next", +b.dataset.xpnext); paint(); });
    app.querySelectorAll("[data-ulang]").forEach(b => b.onclick = () => { ctx.setLang(b.dataset.ulang); });
    app.querySelectorAll("[data-theme]").forEach(b => b.onclick = () => { ctx.setTheme(b.dataset.theme); paint(); });
    app.querySelectorAll("[data-bfont]").forEach(b => b.onclick = () => { B.setPref("font", +b.dataset.bfont); paint(); });
    app.querySelectorAll("[data-ufont]").forEach(b => b.onclick = () => {
      const y = b.getBoundingClientRect().top;          // garde le bouton sous le doigt après le changement de taille
      setFontScale(+b.dataset.ufont); paint();
      const nb = app.querySelector(`[data-ufont="${b.dataset.ufont}"]`);
      if (nb) { window.scrollBy(0, nb.getBoundingClientRect().top - y); nb.focus({ preventScroll: true }); }
    });
    const up = app.querySelector("#set-upd");
    if (up) up.onclick = async () => { up.disabled = true; const newer = await ctx.checkUpdate(); up.disabled = false; if (!newer) ctx.toast(T("upToDate"), "ok"); };
  };

  // progression du téléchargement envoyée par l'appli
  window.__voiceState = () => { if (document.querySelector(".settings")) paint(); };
  paint();
  if (ctx.anchor) { const el = app.querySelector("#set-" + ctx.anchor); if (el) { renderSettings.openSec(el.id); el.scrollIntoView({ block: "start" }); } }
}
