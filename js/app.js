import { SupabaseStore, LocalStore, latestByQuestion } from "./store.js";
import { t, getLang, setLang, locale, addTexts } from "./i18n.js";
import { offlineEnabled, registerSW, unregisterSW, autonomous, setAutonomous, precacheSite, storageInfo } from "./offline.js";
import { createSuivi } from "./suivi.js";
import { createAwsPlan } from "./aws-plan.js";
import { createDbxPlan } from "./dbx-plan.js";
import { createBooks } from "./books.js";
import { initTV, isTV, TV_MAIL, tvT, renderTvHub, tvHubRefresh, tvNav } from "./tv.js";
import { initCast, isCastTv, renderTvHome, tvSignInAuto, tvSignedIn, tvCheckLogin, canCast } from "./cast.js";
import { forEar } from "./speech.js";
import { renderSettings, xpSettings } from "./settings.js";
import { renderExams, examQuick } from "./exams.js";
import { certLogo, setCustomLogo } from "./cert-logos.js";
import { fillExamImages, richHtml, richPlain, isRich } from "./exam-content.js";
import { createCyber } from "./cyber.js";
import { initVideos, renderVideos, videosRefresh } from "./videos.js";

/** Vrai dans l'application Android (pont vocal AndroidTTS fourni par l'APK). */
const IN_APP = !!window.AndroidTTS;

const CFG = window.SPLUNK_CONFIG || {};
const PASS = CFG.PASS_MARK || 70;
let DOMAIN_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 31, 32, 36, 37, 21, 22, 23, 24, 25, 26, 27, 33, 34, 35, 38, 39, 40];  // 21-27 : AWS SCS-C03, cours vidéo STHITHAPRAGNA (domaines 1 à 6 + synthèse)  // 1-8 : SPLK-1001, 11-20 : SPLK-1002, 31-32 : AWS SAA-C03 (parties I et II du livre), 36-37 : AWS questions extraites des livres (Clinton, Neal Davis), 33-35 : CEH (parties I à III), 38-40 : Databricks DEA (parties I à III)
const dNum = d => (d >= 1000 ? "QCM" : d === 36 || d === 37 ? "Q" + (d - 35) : d >= 21 && d <= 27 ? (d === 27 ? "S" : "D" + (d - 20)) : d >= 38 ? d - 37 : d > 32 ? d - 32 : d > 30 ? d - 30 : d > 10 ? d - 10 : d);   // numéro de thème affiché
/** Secondes par question à l'examen : SPLK = 60 questions en 60 minutes ; AWS SAA-C03 = 65 questions en 130 minutes ; CEH = 125 questions en 4 heures. */
const secPerQ = sec => (customCert(sec) ? Math.max(20, Math.round(customCert(sec).exam_min * 60 / customCert(sec).exam_q)) : sec === "ceh" ? 115 : sec === "scs" ? 155 : sec === "aws" || sec === "dbx" ? 120 : 60);   // Databricks DEA : 45 questions en 90 minutes
const BUILTIN_SECS = ["guide", "practice", "aws", "scs", "ceh", "dbx"];   // scs : AWS SCS-C03 (65 questions en 170 minutes)
let SECTIONS = [...BUILTIN_SECS];   // + certifications ajoutées dans Paramètres (clés c<id>)
const BUILTIN_DOMAINS = [];
/** Certification ajoutée dans Paramètres (section « c<id> »), ou null. */
const customCert = k => (/^c\d+$/.test(k) && state.certs ? state.certs.find(c => "c" + c.id === k) || null : null);

const app = document.getElementById("app");
const state = {
  store: null, session: null,
  chapters: [], questions: [], byId: new Map(),
  attempts: [], latest: new Map(),
  quiz: null, timer: null, lastResult: null,
  view: "boot", authMode: "login",
  section: (() => { try { const v = localStorage.getItem("splunk-section"); return SECTIONS.includes(v) || /^c\d+$/.test(v) ? v : "guide"; } catch { return "guide"; } })(),
  certs: [],
};

// ------------------------------------------------------------------ utils
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const letter = i => String.fromCharCode(65 + i);
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const fmtTime = s => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
const fmtDate = d => new Date(d).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" });
function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
const sameSet = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

/* Mise en forme des listes collées dans le texte du livre (« 1. … 2. … 3. … », « I. … II. … III. … ») :
   on passe à la ligne avant chaque élément, seulement si au moins 3 éléments se suivent dans l'ordre
   (évite les faux positifs comme « Type I. » isolé). Affichage via CSS white-space: pre-line. */
const SEQS = [
  ["1.", "2.", "3.", "4.", "5.", "6.", "7.", "8.", "9."],
  ["I.", "II.", "III.", "IV.", "V.", "VI.", "VII.", "VIII."],
];
function breakSeq(t, labels) {
  const at = []; let pos = 0;
  for (const lab of labels) {
    const i = t.indexOf(" " + lab + " ", pos);
    if (i < 0) break;
    at.push(i); pos = i + lab.length + 1;
  }
  if (at.length < 3) return t;
  let out = t;
  for (const i of at.reverse()) out = out.slice(0, i) + "\n" + out.slice(i + 1);
  return out;
}
function listBreaks(t) {
  if (!t) return t;
  for (const s of SEQS) t = breakSeq(t, s);
  return t;
}

/** Texte d'une question dans la langue voulue (repli sur l'anglais si pas de traduction). */
const noKey = s => (typeof s === "string" && s.startsWith("mcx:") ? null : s);   // clé des examens blancs chiffrés, jamais affichée
function qText(q, lang = getLang(), plain = false) {
  // plain : sans balises des examens blancs (images, code, gras), pour la voix et les aperçus
  const pl = x => (plain ? richPlain(x, lang) : x);
  const f = o => ({ ...o, question: pl(listBreaks(o.question)), explanation: pl(listBreaks(o.explanation)), options: plain && o.options ? o.options.map(pl) : o.options });
  if (lang === "fr" && q.question_fr) {
    return f({ question: q.question_fr, options: q.options_fr || q.options, explanation: q.explanation_fr || q.explanation,
      scenario: noKey(q.scenario_fr || q.scenario), lang: "fr" });
  }
  return f({ question: q.question, options: q.options, explanation: q.explanation, scenario: noKey(q.scenario), lang: "en" });
}
const hasFr = q => !!q.question_fr;
const canPeekQ = q => hasFr(q) && q.question_fr !== q.question;   // les examens MAAREK n'existent qu'en français
/** Énoncé, proposition ou explication : texte simple échappé, ou texte enrichi (images, code source à part, gras). */
const richOr = (text, lang, tag = "p", cls = "") => isRich(text) ? `<div class="rich ${cls}">${richHtml(text, lang)}</div>` : `<${tag}${cls ? ` class="${cls}"` : ""}>${esc(text)}</${tag}>`;
const qSource = q => (getLang() === "fr" ? q.source_fr || q.source : q.source || q.source_fr) || "";

/* Lecture à voix haute (anglais, et français quand la question est affichée en français) via l'API Web Speech. */
// Dans l'application Android, la WebView ne parle pas : on passe par le moteur vocal du téléphone (pont AndroidTTS).
const nativeTTS = window.AndroidTTS || null;
const canSpeak = !!nativeTTS || ("speechSynthesis" in window && "SpeechSynthesisUtterance" in window);
let speakingId = null;
function stopSpeak() { qReadTok++; if (nativeTTS) nativeTTS.stop(); else if (canSpeak) speechSynthesis.cancel(); speakingId = null; qHL(null); document.querySelectorAll(".btn-speak.on").forEach(b => b.classList.remove("on")); }
/* ---------- Phrase lue surlignée (« Lire tout », « Lire la réponse », mode express) ----------
 * La question est lue phrase par phrase ; la phrase en cours est surlignée à l'écran (Custom Highlight API,
 * le texte n'est pas modifié) et son bloc (énoncé, proposition, explication) est marqué et gardé visible.
 * Une phrase garde le sélecteur de son bloc (pas l'élément) : l'écran peut être redessiné pendant la lecture. */
let qReadTok = 0;
const canHLq = () => !!(window.CSS && CSS.highlights && window.Highlight);
/** Découpe un texte en phrases (les très courtes collées à leur voisine). */
function sentSplit(s, lang) {
  s = String(s || "").replace(/\s+/g, " ").trim(); if (!s) return [];
  let out = [];
  if (window.Intl && Intl.Segmenter) for (const x of new Intl.Segmenter(lang, { granularity: "sentence" }).segment(s)) out.push(x.segment);
  else out = s.match(/[^.!?…]+(?:[.!?…]+["»”)\]]*\s*|$)/g) || [s];
  const res = [];
  for (const x of out.map(y => y.trim()).filter(Boolean)) {
    const k = res.length - 1;
    if (k >= 0 && (x.length < 14 || res[k].length < 14)) res[k] += " " + x; else res.push(x);
  }
  return res;
}
/** Position [a, z[ d'une phrase dans le texte d'un élément (espaces ignorés), à partir de from ; null si introuvable. */
function sentFind(el, sent, from = 0) {
  const raw = el.textContent || "", map = []; let norm = "";
  for (let i = 0; i < raw.length; i++) {
    const c = /\s/.test(raw[i]) ? " " : raw[i];
    if (c === " " && (!norm || norm.endsWith(" "))) continue;
    norm += c; map.push(i);
  }
  const key = sent.replace(/\s+/g, " ").trim();
  let f = map.findIndex(i => i >= from); if (f < 0) f = norm.length;
  for (const k of [key, key.slice(0, 40), key.slice(0, 18)]) {
    if (k.length < 6) continue;
    const i = norm.indexOf(k, f);
    if (i >= 0) { const e = Math.min(norm.length, i + key.length) - 1; return [map[i], map[e] + 1]; }
  }
  return null;
}
/** Plage DOM couvrant les caractères [a, b[ du texte d'un élément. */
function textRangeQ(el, a, b) {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const r = document.createRange(); let pos = 0, n, okA = false;
  while ((n = w.nextNode())) {
    const L = n.nodeValue.length;
    if (!okA && a < pos + L) { r.setStart(n, Math.max(0, a - pos)); okA = true; }
    if (okA && b <= pos + L) { r.setEnd(n, Math.max(0, b - pos)); return r; }
    pos += L;
  }
  return okA ? (r.setEndAfter(el.lastChild || el), r) : null;
}
/** Où se trouvent l'énoncé, les propositions et l'explication : écran de question ou correction (résultats). */
const Q_SEL = {
  quiz: { scen: ".scenario p:last-child", q: ".q-text", opt: ".opts .opt", exp: ".explain > :not(.verdict-row)" },
  review: { scen: "p.muted.small", q: ".q-text-sm", opt: ".opts > li", exp: ".rich.muted, p.muted:not(.small)" },
};
/**
 * Morceaux lus pour une question : [{ txt, sel, idx, a, z }] (sel/idx = bloc à surligner dans root, a/z = phrase dans ce bloc).
 * parts : "intro:…" (texte seul), "scen", "q", "opts", "head", "correct", "exp".
 */
function qSayItems(root, q, lang, parts, kind = "quiz") {
  const x = qText(q, lang, true), fr = lang === "fr", S = Q_SEL[kind] || Q_SEL.quiz, out = [];
  const block = (txt, sel, idx = 0, prefix = "") => {
    const el = root && sel ? root.querySelectorAll(sel)[idx] : null;
    let from = 0;
    sentSplit(txt, lang).forEach((sn, k) => {
      const at = el ? sentFind(el, sn, from) : null;
      if (at) from = at[1];
      out.push({ txt: (k ? "" : prefix) + sn, root, sel: el ? sel : null, idx, a: at ? at[0] : null, z: at ? at[1] : null });
    });
  };
  const opt = k => block(x.options[k] || "", S.opt, k, `${letter(k)}${fr ? " :" : ":"} `);
  for (const p of parts) {
    if (p.startsWith("intro:")) { if (p.length > 6) out.push({ txt: p.slice(6) }); }
    else if (p === "scen") { if (x.scenario) block(x.scenario, S.scen); }
    else if (p === "q") block(x.question, S.q);
    else if (p === "opts") x.options.forEach((_, k) => opt(k));
    else if (p === "head") out.push({ txt: fr ? (q.correct.length > 1 ? "Bonnes réponses." : "Bonne réponse.") : `Correct answer${q.correct.length > 1 ? "s" : ""}.` });
    else if (p === "correct") q.correct.forEach(L => opt(L.charCodeAt(0) - 65));
    else if (p === "exp") { if (x.explanation) block(x.explanation, S.exp); }
  }
  return out;
}
/** Surligne la phrase lue (it = morceau de qSayItems, null = rien). */
function qHL(it) {
  document.querySelectorAll(".q-say").forEach(e => e.classList.remove("q-say"));
  if (canHLq()) CSS.highlights.delete("q-sent");
  if (!it || !it.sel || !it.root) return;
  let root = it.root;
  if (!root.isConnected) root = document.getElementById("app") || document.body;   // écran redessiné : même place
  const el = root.querySelectorAll(it.sel)[it.idx]; if (!el) return;
  el.classList.add("q-say");
  if (canHLq() && it.a != null) { const r = textRangeQ(el, it.a, it.z); if (r) CSS.highlights.set("q-sent", new Highlight(r)); }
  const rc = el.getBoundingClientRect();
  if (rc.top < 70 || rc.bottom > innerHeight - 20) el.scrollIntoView({ block: "center", behavior: "smooth" });
}
/** Lit les morceaux un par un en surlignant chacun ; say(texte, fin) parle, done() à la fin (pas après un arrêt). */
function qRead(items, say, done) {
  const tok = ++qReadTok; let k = 0;
  const next = () => {
    if (tok !== qReadTok) return;
    if (k >= items.length) { qHL(null); return done(); }
    const it = items[k++]; qHL(it);
    say(it.txt, () => { if (tok === qReadTok) setTimeout(next, 250); });
  };
  next();
}
/**
 * Texte lu à voix haute.
 *  - mode "answer"   : la bonne réponse puis l'explication ;
 *  - mode "question" : la question et ses propositions (avant validation : rien n'est dévoilé) ;
 *  - mode "all"      : la question, ses propositions, la bonne réponse et l'explication.
 */
/** Assemble des morceaux de texte avec un point entre eux, sauf s'ils finissent déjà par une ponctuation. */
const joinSpeech = parts => parts.filter(Boolean).map(x => String(x).trim()).filter(Boolean)
  .map(x => /[.?!:;…]$/.test(x) ? x : x + ".").join(" ");
function answerSpeech(q, lang = "en", mode = "all") {
  const x = qText(q, lang, true), fr = lang === "fr";
  const opt = L => `${L}${fr ? " :" : ":"} ${x.options[L.charCodeAt(0) - 65] || ""}`;
  const letters = x.options.map((_, i) => String.fromCharCode(65 + i));
  const question = joinSpeech(["Question", x.scenario, x.question, ...letters.map(opt)]);
  const head = fr ? (q.correct.length > 1 ? "Bonnes réponses" : "Bonne réponse") : `Correct answer${q.correct.length > 1 ? "s" : ""}`;
  const answer = joinSpeech([head, ...q.correct.map(opt), x.explanation]);
  if (mode === "question") return question;
  if (mode === "answer") return answer;
  return `${question} ${answer}`;
}
/* Voix française : de préférence « Microsoft Denise Online (Natural) - French (France) » sur Edge,
   sinon une autre voix neuronale fr-FR, puis toute voix fr-FR, puis toute voix française. */
function pickVoiceFr() {
  const vs = speechSynthesis.getVoices();
  const fr = vs.filter(v => /^fr[-_]FR$/i.test(v.lang));
  return fr.find(v => /\bDenise\b/i.test(v.name) && /Natural/i.test(v.name))
    || fr.find(v => /Natural|Online/i.test(v.name))
    || fr[0] || vs.find(v => /^fr/i.test(v.lang)) || null;
}
/* Voix préférée : « Microsoft Aria Online (Natural) - English (United States) » (voix neuronale native d'Edge),
   sinon n'importe quelle voix Aria en-US, puis une voix « Natural » en-US, puis toute voix en-US, puis anglais. */
function pickVoice() {
  const vs = speechSynthesis.getVoices();
  const us = vs.filter(v => /^en[-_]US$/i.test(v.lang));
  return us.find(v => /\bAria\b/i.test(v.name) && /Natural/i.test(v.name))
    || us.find(v => /\bAria\b/i.test(v.name))
    || us.find(v => /Natural|Online/i.test(v.name))
    || us[0] || vs.find(v => /^en/i.test(v.lang)) || null;
}
if (canSpeak && !nativeTTS) speechSynthesis.getVoices(); // précharge la liste des voix (chargée en asynchrone par Edge/Chrome)
// Lecture en français : navigateur, ou application Android 2.3+ (pont speakLang).
const canSpeakFr = canSpeak && (!nativeTTS || typeof nativeTTS.speakLang === "function");
function speakAnswer(q, btn, lang = "en", mode = "all") {
  if (!canSpeak) return;
  const key = q.id + ":" + lang + ":" + mode;
  if (speakingId === key) { stopSpeak(); return; }
  stopSpeak();
  const done = () => { if (speakingId === key) { speakingId = null; btn.classList.remove("on"); } };
  speakingId = key; btn.classList.add("on");
  const review = btn.closest("details.review"), root = review || btn.closest(".question-panel") || app;
  const parts = mode === "question" ? ["intro:Question.", "scen", "q", "opts"] : mode === "answer" ? ["head", "correct", "exp"]
    : ["intro:Question.", "scen", "q", "opts", "head", "correct", "exp"];
  const say = (txt, fin) => {
    const text = forEar(txt, lang);
    if (!text) return fin();
    if (nativeTTS) { window.__ttsDone = fin; if (lang === "fr") nativeTTS.speakLang(text, "fr-FR"); else nativeTTS.speak(text); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "fr" ? "fr-FR" : "en-US"; u.rate = 1;
    const v = lang === "fr" ? pickVoiceFr() : pickVoice();
    if (v) u.voice = v;
    u.onend = () => fin();
    u.onerror = e => { if (e.error !== "interrupted" && e.error !== "canceled") fin(); };
    speechSynthesis.speak(u);
  };
  qRead(qSayItems(root, q, lang, parts, review ? "review" : "quiz"), say, done);
}
/**
 * Voix disponibles pour une langue (onglet Books) : [{ id, label }].
 * Navigateur : voix de speechSynthesis ; appli Android : voix du moteur vocal du téléphone (pont AndroidTTS.voices).
 */
function listVoices(lang = "en") {
  if (!canSpeak) return [];
  if (nativeTTS) {
    if (typeof nativeTTS.voices !== "function") return [];
    try {
      return JSON.parse(nativeTTS.voices() || "[]").filter(v => v.lang.toLowerCase().startsWith(lang)).map(v => {
        const short = v.name.replace(/^[a-z]{2,3}-[a-z]{2,3}-x-/i, "").replace(/-(local|network)$/i, "");
        return { id: v.name, label: `${v.lang} · ${short}${v.net ? (lang === "fr" ? " · en ligne" : " · online") : ""}${v.q >= 400 ? " ★" : ""}` };
      });
    } catch { return []; }
  }
  return speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().replace("_", "-").startsWith(lang))
    .map(v => ({ id: v.name, label: `${v.name.replace(/^Microsoft |^Google /, "")} (${v.lang})` }));
}
/** Lecture d'un texte libre (onglet Books) : langue, vitesse, voix choisie (id de listVoices, vide = automatique), rappel à la fin. */
function speakText(text, lang = "en", rate = 1, done = () => {}, voiceId = "") {
  if (!canSpeak) return done();
  text = forEar(text, lang);                     // adaptateur audio : ni ponctuation ni symboles prononcés
  if (!text) return done();
  if (nativeTTS) {
    window.__ttsDone = done;
    if (typeof nativeTTS.setRate === "function") nativeTTS.setRate(rate);
    if (typeof nativeTTS.setVoice === "function") nativeTTS.setVoice(lang === "fr" ? "fr" : "en", voiceId || "");
    if (lang === "fr" && canSpeakFr) nativeTTS.speakLang(text, "fr-FR"); else nativeTTS.speak(text);
    return;
  }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === "fr" ? "fr-FR" : "en-US"; u.rate = rate;
  const v = (voiceId && speechSynthesis.getVoices().find(x => x.name === voiceId)) || (lang === "fr" ? pickVoiceFr() : pickVoice());
  if (v) u.voice = v;
  u.onend = () => done();
  u.onerror = e => { if (e.error !== "interrupted" && e.error !== "canceled") done(); };
  speechSynthesis.speak(u);
}
// L'appli signale une voix du téléphone en panne (moteur absent, voix non installée…) : message au lieu d'un silence.
let ttsErrAt = 0;
window.__ttsErr = msg => { if (Date.now() - ttsErrAt < 6000) return; ttsErrAt = Date.now(); toast("🔇 " + msg, "err"); };
// pause avant la prochaine phrase faite par l'appli : continue écran verrouillé (les minuteries de la page y sont très ralenties)
const ttsGap = ms => { try { return !!(nativeTTS && typeof nativeTTS.setGap === "function" && nativeTTS.setGap(Math.round(ms))); } catch { return false; } };
const TTS = { can: canSpeak, canFr: canSpeakFr, speak: speakText, voices: listVoices, gap: ttsGap,
  onVoices: fn => { if (canSpeak && !nativeTTS && speechSynthesis.addEventListener) speechSynthesis.addEventListener("voiceschanged", fn); }, stop: () => { if (nativeTTS) nativeTTS.stop(); else if (canSpeak) speechSynthesis.cancel(); } };
/**
 * Bouton de lecture, dans la langue affichée (français : « Lire… », anglais : « Listen… »).
 *  kind "all"    : « Lire tout » à côté de la question (question + propositions, puis réponse et explication
 *                  une fois la réponse validée : revealed = true) ;
 *  kind "answer" : « Lire la réponse » à côté de l'explication.
 */
const SPEAK_LABEL = {
  fr: { all: ["Lire tout", "Lire la question, les propositions, puis la bonne réponse et l'explication une fois la réponse validée"],
        answer: ["Lire la réponse", "Lire la bonne réponse et l'explication"] },
  en: { all: ["Listen all", "Read the question and options, then the correct answer and explanation once answered"],
        answer: ["Listen to answer", "Read the correct answer and the explanation"] },
};
const speakBtn = (q, shown = "en", kind = "answer", revealed = true) => {
  if (!canSpeak) return "";
  const lang = shown === "fr" && hasFr(q) && canSpeakFr ? "fr" : "en";
  const mode = kind === "all" ? (revealed ? "all" : "question") : "answer";
  const [label, title] = SPEAK_LABEL[lang][kind];
  return `<button class="btn btn-ghost btn-xs btn-speak" data-speak="${q.id}" data-speaklang="${lang}" data-speakmode="${mode}" lang="${lang}"
    title="${esc(title)} (${lang === "fr" ? "cliquer à nouveau pour arrêter" : "click again to stop"})">🔊 ${esc(label)}</button>`;
};
function bindSpeak(list) {
  app.querySelectorAll("[data-speak]").forEach(b => b.onclick = e => {
    e.preventDefault(); e.stopPropagation();
    const q = list.find(x => String(x.id) === b.dataset.speak);
    if (q) speakAnswer(q, b, b.dataset.speaklang || "en", b.dataset.speakmode || "answer");
  });
}
const chTitle = c => (c ? (getLang() === "fr" && c.title_fr ? c.title_fr : c.title) : "");
const chById = id => state.chapters.find(c => c.id === id);

// ---- Sections : « guide » = SPLK-1001 (modules Packt 1-9 + questions originales 11-18), « practice » = SPLK-1002 (101-110),
//      « aws » = AWS Certified Solutions Architect – Associate (200 = test d'évaluation, 201-213 = chapitres 1 à 13),
//      « ceh » = EC-Council Certified Ethical Hacker (300 = examen blanc du guide, 301-314 = chapitres 1 à 14),
//      « dbx » = Databricks Certified Data Engineer Associate (400 = examen blanc, 401-409 = chapitres du livre d'Alhussein)
/** Examen blanc chargé dans une certification ajoutée : n = 51-59 Maarek, 61-69 Bonso, 71-79 Neal Davis (même découpage que SAA-C03 251-279). */
const isCustomTest = id => id >= 10000 && (id - 10000) % 100 > 50;
const CUSTOM_SRC = [[51, 59, "MAAREK"], [61, 69, "BONSO"], [71, 79, "NEAL"]];
const customTestSrc = id => { const n = (id - 10000) % 100, s = CUSTOM_SRC.find(([a, b]) => n >= a && n <= b); return s ? { src: s[2], k: n - s[0] + 1 } : null; };
const secOf = chId => (chId >= 10000 ? "c" + Math.floor((chId - 10000) / 100) : chId >= 500 ? "scs" : chId >= 400 ? "dbx" : chId >= 300 ? "ceh" : chId >= 200 ? "aws" : chId > 100 ? "practice" : "guide");
/**
 * Certifications ajoutées dans Paramètres : onglet de l'Entraînement, textes, badge, thèmes (domaine 1000 + id).
 * Les thèmes et questions d'une certification d'un autre compte (lecture publique des tables) sont ignorés.
 */
function applyCerts(certs, chapters, questions) {
  state.certs = (certs || []).slice().sort((a, b) => a.id - b.id);
  const ids = new Set(state.certs.map(c => c.id));
  const keepCh = c => c.id < 10000 || ids.has(Math.floor((c.id - 10000) / 100));
  chapters = chapters.filter(keepCh);
  const okCh = new Set(chapters.map(c => c.id));
  questions = questions.filter(q => q.chapter_id < 10000 || okCh.has(q.chapter_id));
  if (!BUILTIN_DOMAINS.length) BUILTIN_DOMAINS.push(...DOMAIN_IDS);
  DOMAIN_IDS = [...BUILTIN_DOMAINS];
  SECTIONS = [...BUILTIN_SECS];
  for (const c of state.certs) {
    const k = "c" + c.id, d = 1000 + c.id, short = c.code || c.name;
    SECTIONS.push(k); DOMAIN_IDS.push(d);
    addTexts("sec." + k, short);
    addTexts("domain." + d, c.name);
    setCustomLogo(k, short, c.name, c.logo);
    // n = 1 à 50 : thèmes saisis dans Paramètres ; n = 51 à 99 : examens blancs chargés (sans domaine, comme les blocs EXAM)
    for (const ch of chapters) if (ch.cert_id === c.id || Math.floor((ch.id - 10000) / 100) === c.id) ch.domain = isCustomTest(ch.id) ? null : d;
  }
  return { chapters, questions };
}
/** Recharge l'appli après un changement fait dans Paramètres > Mes certifications. */
function setContent(certs, chapters, questions) {
  const v = applyCerts(certs, chapters, questions);
  state.chapters = v.chapters; state.questions = v.questions;
  state.byId = new Map(state.questions.map(q => [q.id, q]));
  if (offlineEnabled() && state.store.downloadOffline) state.store.downloadOffline({ chapters: state.chapters, questions: state.questions, certs: state.certs }).catch(() => {});
}
const secChapters = () => state.chapters.filter(c => secOf(c.id) === state.section);
const secQuestions = () => state.questions.filter(q => secOf(q.chapter_id) === state.section);
const hasSec = k => state.chapters.some(c => secOf(c.id) === k);
// ---- Certifications archivées : masquées du sélecteur, progression conservée (rien n'est supprimé).
const ARCH_KEY = "mc-archived";
const archivedSecs = () => { try { const a = JSON.parse(localStorage.getItem(ARCH_KEY) || "[]"); return Array.isArray(a) ? a.filter(k => SECTIONS.includes(k)) : []; } catch { return []; } };
const isArchived = k => archivedSecs().includes(k);
const visibleSecs = () => SECTIONS.filter(k => hasSec(k) && !isArchived(k));
function setArchived(k, on) {
  const a = new Set(archivedSecs());
  if (on) a.add(k); else a.delete(k);
  try { localStorage.setItem(ARCH_KEY, JSON.stringify([...a])); } catch { /* ignore */ }
  archPush();
}
// ---- Langue de l'interface gardée dans le compte (clé « lang » de la ligne du Suivi) : choisie sur un appareil, appliquée sur les autres
function langPush() { if (state.session) suivi().setExt("lang", getLang()); }
function langApply() {
  const l = suivi().getExt("lang");
  if ((l === "fr" || l === "en") && l !== getLang()) { setLang(l); applyStaticTexts(); rerender(); renderUpdate(); paintNav(); }
}
// ---- Archives de toute l'appli (certifications, parcours du Suivi, cours de Résumé, livres de Books) gardées dans le compte :
// même ligne Supabase que le Suivi (clé « arch »), donc synchronisées entre le téléphone, la tablette et le site.
const ARCH_SYNCED = "mycertif-arch-synced";
const srt = a => [...new Set(Array.isArray(a) ? a : [])].sort();
function archLocal() {
  const b = state.books || state.session ? books().archGet() : { books: [], sum: [] };
  return { certs: srt(archivedSecs()), cursus: srt(cursusArch()), sum: srt(b.sum), books: srt(b.books) };
}
let archApplying = false;
// Android Auto : après un archivage ou un désarchivage, la voiture retire ou remet les cours et les livres
let carArchT = null;
function carArchSoon() {
  if (!window.AndroidCar) return;
  clearTimeout(carArchT);
  carArchT = setTimeout(() => { try { carCourses(); books().carSyncAll(); } catch (e) { console.warn("voiture archives", e); } }, 1500);
}
function archPush() {
  carArchSoon();
  if (archApplying) return;
  suivi().setExt("arch", { ...archLocal(), at: Date.now() });
  try { localStorage.setItem(ARCH_SYNCED, "1"); } catch { /* */ }
}
/** Archives reçues du compte : appliquées sur cet appareil. Premier passage sur un appareil : on garde aussi ses archives à lui. */
function archApply() {
  const r = suivi().getExt("arch"), l = archLocal();
  let first = false; try { first = localStorage.getItem(ARCH_SYNCED) !== "1"; } catch { /* */ }
  if (!r) { if (l.certs.length || l.cursus.length || l.sum.length || l.books.length) archPush(); else try { localStorage.setItem(ARCH_SYNCED, "1"); } catch { /* */ } return; }
  const want = { certs: srt(r.certs), cursus: srt(r.cursus), sum: srt(r.sum), books: srt(r.books) };
  if (first) for (const k in want) want[k] = srt([...want[k], ...l[k]]);
  if (JSON.stringify(want) === JSON.stringify(l)) { if (first) try { localStorage.setItem(ARCH_SYNCED, "1"); } catch { /* */ } return; }
  archApplying = true;
  try {
    localStorage.setItem(ARCH_KEY, JSON.stringify(want.certs.filter(k => SECTIONS.includes(k))));
    localStorage.setItem(CURSUS_ARCH, JSON.stringify(want.cursus));
  } catch { /* */ }
  books().archSet({ books: want.books, sum: want.sum });
  archApplying = false;
  carArchSoon();
  if (first) archPush();
  // écran affiché mis à jour s'il montre des archives (jamais pendant un quiz ou dans le lecteur)
  const h = location.hash.replace(/^#\/?/, "");
  if (["home", "history"].includes(state.view) || (state.view === "suivi" && JSON.stringify(want.cursus) !== JSON.stringify(l.cursus))
    || (state.view === "resumes" && h === "resumes") || (state.view === "books" && h === "books") || state.view === "exams") rerenderArch();
}
// ---- Reprise de l'écoute et de la lecture sur tous les appareils (même ligne Supabase, clé « pos ») :
// le site reprend là où le téléphone s'est arrêté, et inversement, chaque cours (chapitre) avec sa propre position.
let posT = null, posLast = 0, posApplying = false;
function posPush(now = false) {
  if (posApplying || !state.books) return;
  if (posT && !now) return;                      // envoi déjà prévu : on n'écrit pas le compte à chaque phrase
  clearTimeout(posT);
  const go = () => { posT = null; posLast = Date.now(); suivi().setExt("pos", { ...books().posGet(), at: Date.now() }); };
  if (now) return go();
  posT = setTimeout(go, Math.max(3000, 30000 - (Date.now() - posLast)));
}
/** Une entrée de cet appareil manque au compte ou y est plus ancienne : il faut renvoyer. */
function posAhead(l, r) {
  r = r || {};
  for (const sec of ["pos", "spot", "last", "open", "hide"]) {
    const a = l[sec] || {}, b = r[sec] || {};
    for (const k in a) { const x = a[k], y = b[k]; const ax = +(x && x.at != null ? x.at : x) || 0, ay = +(y && y.at != null ? y.at : y) || 0; if (ax > ay) return true; }
  }
  return false;
}
function posApply() {
  const r = suivi().getExt("pos"), b = books();
  posApplying = true; let ch = false;
  try { ch = b.posSet(r); } finally { posApplying = false; }
  if (posAhead(b.posGet(), r)) posPush(true);
  if (!ch) return;
  const h = location.hash.replace(/^#\/?/, "");
  if ((state.view === "resumes" && h === "resumes") || (state.view === "books" && h === "books")) rerender();
}
function rerenderArch() { if (state.view === "suivi") renderSuiviView(); else if (state.view === "exams") renderExamsView(); else rerender(); }
/** Étiquette courte : MOD_07 (module Packt), PLUS_T3 (questions originales SPLK-1001, thème 3), T03 (SPLK-1002, thème 3). */
/** Examens blancs complets regroupés par source (une ligne par auteur pour AWS SAA-C03). */
const TEST_SRC = [[251, 259, "Stéphane Maarek"], [261, 269, "Jon Bonso (Tutorials Dojo)"], [271, 279, "Neal Davis (Digital Cloud Training)"],
  [501, 509, "STHITHAPRAGNA"], [551, 559, "Stéphane Maarek & Neal Singh"], [561, 569, "Neal Davis (Digital Cloud Training)"]];  // 55x / 56x : examens blancs AWS SCS-C03 traduits
function testGroups(tests) {
  const key = id => (isCustomTest(id) ? 200 + (id - 10000) % 100 : id);   // certification ajoutée : 51-79 rangés comme 251-279
  const out = TEST_SRC.map(([a, b, name]) => ({ name, list: tests.filter(c => key(c.id) >= a && key(c.id) <= b) })).filter(g => g.list.length);
  const rest = tests.filter(c => !TEST_SRC.some(([a, b]) => key(c.id) >= a && key(c.id) <= b));
  if (rest.length) out.unshift({ name: out.length ? (getLang() === "fr" ? "Autres examens" : "Other exams") : "", list: rest });
  return out;
}
function chLabel(id) {
  if (id >= 10000) { const c = customCert(secOf(id)), x = customTestSrc(id);
    if (x) return `${String((c && c.code) || "CERT").replace(/-C\d+$/i, "").replace(/[^\w-]+/g, "_").toUpperCase()}_${x.src}_PT${x.k}`; return `${String((c && (c.code || c.name)) || "CERT").replace(/[^\w-]+/g, "_").toUpperCase()}_T${pad((id - 10000) % 100)}`; }
  if (id > 550 && id < 554) return `SCS_MAAREK_PT${id - 550}`;   // examens blancs SCS-C03 Maarek & Singh, traduits
  if (id === 554) return "SCS_MAAREK_MINI";
  if (id > 560 && id < 570) return `SCS_NEAL_PT${id - 560}`;    // Practice Tests SCS-C03 Neal Davis, traduits
  if (id > 510 && id < 550) return `STH_M${pad(id - 510)}`;
  if (id > 500 && id < 510) return `STH_EB${id - 500}`;
  if (id === 400) return "DBX_TEST";
  if (id > 400) return `DBX_CH${pad(id - 400)}`;
  if (id === 300) return "CEH_TEST";
  if (id > 300) return `CEH_CH${pad(id - 300)}`;
  if (id === 200) return "AWS_TEST";
  if (id > 250 && id < 260) return `MAAREK_EB${id - 250}`;   // examens blancs Maarek & Singh (Udemy), en français
  if (id > 260 && id < 270) return `BONSO_PT${id - 260}`;    // Practice Tests Jon Bonso (Tutorials Dojo), traduits
  if (id > 270 && id < 280) return `NEAL_PT${id - 270}`;    // Practice Tests Neal Davis (Digital Cloud Training), traduits
  if (id > 240 && id < 300) return `NEAL_${pad(id - 240)}`;
  if (id > 220 && id < 300) return `CLINTON_CH${pad(id - 220)}`;
  if (id > 200) return `AWS_CH${pad(id - 200)}`;
  if (id <= 9) return `MOD_${pad(id)}`;
  if (id <= 100) return `PLUS_T${id - 10}`;
  return `T${pad(id - 100)}`;
}
function setSection(sec) {
  state.section = sec;
  try { localStorage.setItem("splunk-section", sec); } catch { /* ignore */ }
  renderHome();
}

function toast(msg, kind = "info") {
  const el = document.createElement("div");
  el.className = `toast toast-${kind}`;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add("show"), 10);
  // un long message (marche à suivre) reste le temps de le lire
  setTimeout(() => { el.classList.remove("show"); setTimeout(() => el.remove(), 300); }, Math.min(15000, Math.max(3800, String(msg).length * 55)));
}
function stopTimer() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }
function errorPanel(title, msg, hint) {
  app.innerHTML = `<section class="panel error-panel"><h2 class="mono">${esc(title)}</h2><p>${esc(msg)}</p>
    ${hint ? `<p class="muted">${esc(hint)}</p>` : ""}</section>`;
}

// ------------------------------------------------------------------ theme & language
function currentTheme() { return document.documentElement.dataset.theme === "light" ? "light" : "dark"; }
function setTheme(th) {
  document.documentElement.dataset.theme = th;
  try { localStorage.setItem("splunk-theme", th); } catch { /* ignore */ }
  const b = document.getElementById("btn-theme");
  if (b) b.setAttribute("aria-pressed", th === "light");
}
function applyStaticTexts() {
  document.getElementById("btn-logout").textContent = t("top.logout");
  document.getElementById("btn-theme").title = t("top.theme");
  document.getElementById("btn-theme").setAttribute("aria-label", t("top.theme"));
  document.getElementById("footer-src").textContent = t("footer.src");
  document.getElementById("footer-keys").textContent = t("footer.keys");
  document.querySelectorAll("[data-lang]").forEach(b => b.setAttribute("aria-pressed", b.dataset.lang === getLang()));
  const badge = document.getElementById("mode-badge");
  if (state.store) badge.textContent = state.store.kind !== "supabase" ? t("top.local") : state.store.offline ? t("off.badge") : "SUPABASE";
  if (state.store && state.store.autonomous) badge.textContent = t("auto.badge");
  badge.classList.toggle("badge-off", !!(state.store && state.store.offline));
}
function rerender() {
  applyStaticTexts();
  if (state.view === "login") return renderLogin(state.authMode);
  if (state.view === "quiz" && state.quiz) return renderQuiz();
  if (state.view === "results" && state.lastResult) return renderResults();
  if (state.view === "history") return renderHistory();
  if (state.view === "suivi") return renderSuiviView();
  if (state.view === "books") return renderBooksView();
  if (state.view === "resumes") return renderResumesView();
  if (state.view === "projets") return cyber().render(app, location.hash);
  if (state.view === "videos") return renderVideos(app);
  if (state.view === "tvhub") return renderTvHubView();
  if (state.view === "home") return renderHome();
}
// Google TV : accueil à grandes tuiles (Suivi, Résumés, Vidéos…) à la place de l'Entraînement sur #/
function renderTvHubView() { stopTimer(); state.view = "tvhub"; renderTvHub(app); scrollTo(0, 0); }

// ------------------------------------------------------------------ onglet Suivi (planning de formation)
function suivi() {
  if (!state.suivi) state.suivi = createSuivi({ store: state.store, getLang, esc, toast, userId: () => state.session?.user?.id,
    onPulled: () => { if (state.aws) { state.aws.reload(); } if (state.dbx) state.dbx.reload(); if (state.cyber && state.view === "projets") state.cyber.reload(); archApply(); videosRefresh(); if (state.view === "tvhub") tvHubRefresh(app); posApply(); langApply(); } });
  return state.suivi;
}
// Cursus AWS (SAA-C03 puis SCS-C03) : planning calculé, données dans la même ligne Supabase que le suivi Splunk
function awsPlan() {
  if (!state.aws) state.aws = createAwsPlan({ getLang, esc, toast,
    getData: () => suivi().getExt("aws"), setData: v => suivi().setExt("aws", v), statusOf: () => suivi().statusOf(),
    heardAt: (id, n) => books().heardAt(id, n),
    chapterBest: id => (state.questions.some(q => q.chapter_id === id) ? chapterStats(id).best : -1),
    startChapter: id => {
      const qs = state.questions.filter(q => q.chapter_id === id);
      if (!qs.length) return toast(getLang() === "fr" ? "Chapitre introuvable (onglet AWS archivé ou pas encore chargé ?)" : "Chapter not found (AWS tab archived or not loaded yet?)", "warn");
      if (id === 200) startQuiz({ mode: "exam", chapter_id: id, lab: { k: "test", id }, questions: qs, feedback: false, timed: qs.length * secPerQ("aws") });
      else startQuiz({ mode: "chapter", chapter_id: id, lab: { k: "chapter", id }, questions: shuffle(qs), feedback: true });
    } });
  return state.aws;
}
// Cursus Databricks Data Engineer Associate : même principe, clé « dbx » de la ligne Supabase
function dbxPlan() {
  if (!state.dbx) state.dbx = createDbxPlan({ getLang, esc, toast,
    getData: () => suivi().getExt("dbx"), setData: v => suivi().setExt("dbx", v), statusOf: () => suivi().statusOf(),
    heardAt: (id, n) => books().heardAt(id, n),
    chapterBest: id => (state.questions.some(q => q.chapter_id === id) ? chapterStats(id).best : -1),
    startChapter: id => {
      const qs = state.questions.filter(q => q.chapter_id === id);
      if (!qs.length) return toast(getLang() === "fr" ? "Chapitre introuvable (onglet Databricks archivé ou pas encore chargé ?)" : "Chapter not found (Databricks tab archived or not loaded yet?)", "warn");
      if (id === 400) startQuiz({ mode: "exam", chapter_id: id, lab: { k: "test", id }, questions: qs, feedback: false, timed: qs.length * secPerQ("dbx") });
      else startQuiz({ mode: "chapter", chapter_id: id, lab: { k: "chapter", id }, questions: shuffle(qs), feedback: true });
    } });
  return state.dbx;
}
const CURSUS_KEY = "mycertif-cursus", CURSUS_ARCH = "mycertif-cursus-arch";
const CURSUS = { aws: "AWS · SAA → SCS", dbx: "Databricks · DEA", splunk: "Splunk · 1001 → 1003" };
// parcours archivés (sur cet appareil) : masqués du Suivi, rien n'est supprimé ; archivage et désarchivage dans Paramètres > Archives
const cursusArch = () => { try { const a = JSON.parse(localStorage.getItem(CURSUS_ARCH) || "[]"); return Array.isArray(a) ? a.filter(k => k in CURSUS) : []; } catch { return []; } };
const setCursusArch = (k, on) => { const a = new Set(cursusArch()); if (on) a.add(k); else a.delete(k); try { localStorage.setItem(CURSUS_ARCH, JSON.stringify([...a])); } catch { /* */ } archPush(); };
const curCursus = () => {
  let c = "aws"; try { const k = localStorage.getItem(CURSUS_KEY); c = k in CURSUS ? k : "aws"; } catch { /* */ }
  const vis = Object.keys(CURSUS).filter(k => !cursusArch().includes(k));
  return vis.includes(c) ? c : vis[0] || null;
};
function renderSuiviView() {
  stopTimer();
  state.view = "suivi";
  const cur = curCursus(), fr = getLang() === "fr", arch = cursusArch();
  const vis = Object.keys(CURSUS).filter(k => !arch.includes(k));
  app.innerHTML = `${vis.length ? `<div class="cursus-bar"><div class="seg cursus-switch" role="tablist" aria-label="${fr ? "Cursus" : "Path"}">
      ${vis.map(k => `<button class="seg-btn" data-cursus="${k}" aria-pressed="${cur === k}">${CURSUS[k]}</button>`).join("")}
    </div></div>`
      : `<section class="panel"><p class="muted">${fr ? "Tous les parcours sont archivés. Pour en retrouver un : Paramètres > Archives." : "Every path is archived. To get one back: Settings > Archives."}</p></section>`}
    <div id="cursus-body"></div>
`;
  app.querySelectorAll("[data-cursus]").forEach(b => (b.onclick = () => { try { localStorage.setItem(CURSUS_KEY, b.dataset.cursus); } catch {} renderSuiviView(); }));
  const body = app.querySelector("#cursus-body");
  suivi().detach(); if (state.aws) state.aws.detach(); if (state.dbx) state.dbx.detach();
  if (cur === "aws") awsPlan().render(body);
  else if (cur === "dbx") dbxPlan().render(body);
  else if (cur === "splunk") suivi().render(body);
}
// ------------------------------------------------------------------ onglet Projets (mini projets cyber, js/cyber.js)
// état (statut des étapes, notes, livrables portfolio, projets ajoutés) dans la même ligne Supabase que le Suivi (clé « cyber »)
function cyber() {
  if (!state.cyber) state.cyber = createCyber({ esc, toast, getData: () => suivi().getExt("cyber"), setData: v => suivi().setExt("cyber", v) });
  return state.cyber;
}
// ------------------------------------------------------------------ vidéos de formation (haut de l'onglet Projets, js/videos.js)
// Chaque vidéo ou playlist ajoutée est rangée dans une formation ; une formation est archivée si sa certification
// (Entraînement) ou son parcours (Suivi) l'est : ses vidéos sont alors archivées aussi (masquées, rien n'est supprimé).
const FORMATIONS = [
  { k: "splk1001", s: "SPLK-1001", l: "SPLK-1001 · Splunk Core Certified User", sec: "guide", cur: "splunk" },
  { k: "splk1002", s: "SPLK-1002", l: "SPLK-1002 · Splunk Core Certified Power User", sec: "practice", cur: "splunk" },
  { k: "splk1003", s: "SPLK-1003", l: "SPLK-1003 · Splunk Enterprise Certified Admin", cur: "splunk" },
  { k: "saa", s: "AWS SAA", l: "AWS SAA-C03 · Solutions Architect – Associate", sec: "aws", logo: "saa" },
  { k: "scs", s: "AWS SCS", l: "AWS SCS-C03 · Security – Specialty", sec: "scs", cur: "aws", logo: "scs" },
  { k: "ceh", s: "CEH", l: "CEH · Certified Ethical Hacker", sec: "ceh" },
  { k: "dbx", s: "Databricks", l: "Databricks · Data Engineer Associate", sec: "dbx", cur: "dbx", logo: "dbx" },
  { k: "cyber", s: "Cyber / autre", l: "Projets cyber et autres" },
];
function formations() {
  const ca = cursusArch();
  // certifications ajoutées dans Paramètres : une formation chacune (clé c<id>, comme l'onglet de l'Entraînement)
  const custom = (state.certs || []).map(c => ({ k: "c" + c.id, s: c.code || c.name, l: (c.code ? c.code + " · " : "") + c.name, sec: "c" + c.id, logo: "c" + c.id }));
  const list = [...FORMATIONS.filter(f => f.k !== "cyber"), ...custom, ...FORMATIONS.filter(f => f.k === "cyber")];
  return list.map(f => ({ k: f.k, s: f.s, l: f.l, logo: f.logo ? certLogo(f.logo, 20, "vd-flogo") : "",
    arch: (!!f.sec && isArchived(f.sec)) || (!!f.cur && ca.includes(f.cur)) }));
}
// ------------------------------------------------------------------ vidéos référencées (js/videos.js) : page « Mes vidéos » (#/videos)
function renderVideosView() {
  stopTimer();
  state.view = "videos";
  renderVideos(app);
  scrollTo(0, 0);
}
function renderProjetsView() {
  stopTimer();
  state.view = "projets";
  cyber().render(app, location.hash);
  scrollTo(0, 0);
}
// ------------------------------------------------------------------ onglet Books (livres : lecture, audio, quiz)
function books() {
  if (!state.books) state.books = createBooks({ store: state.store, getLang, esc, toast, userId: () => state.session?.user?.id, tts: TTS, onArch: archPush, onPos: posPush });
  return state.books;
}
// ------------------------------------------------------------------ Android Auto : les certifications en quiz audio
// Chaque certification devient un dossier dans la voiture (« cert-<section> »), chaque chapitre un quiz écouté :
// la question et ses propositions, un temps pour réfléchir, puis la bonne réponse et l'explication.
const CAR_CERT = {
  guide: { fr: "Splunk Core Certified User (SPLK-1001)", en: "Splunk Core Certified User (SPLK-1001)" },
  practice: { fr: "Splunk Core Power User (SPLK-1002)", en: "Splunk Core Power User (SPLK-1002)" },
  aws: { fr: "AWS Solutions Architect Associate (SAA-C03)", en: "AWS Solutions Architect Associate (SAA-C03)" },
  scs: { fr: "AWS Security Specialty (SCS-C03)", en: "AWS Security Specialty (SCS-C03)" },
  ceh: { fr: "Certified Ethical Hacker (CEH)", en: "Certified Ethical Hacker (CEH)" },
  dbx: { fr: "Databricks Data Engineer Associate", en: "Databricks Data Engineer Associate" },
};
const CAR_PAUSE = "@pause:5000";        // temps pour réfléchir avant la réponse (lu par AutoService)
/** Nom parlé d'un chapitre : « Chapitre 3 », « Module 7 », « Thème 2 », « Examen blanc ». */
function carChLabel(id, fr) {
  if (id >= 10000) { const x = customTestSrc(id); if (x) return (x.src === "NEAL" ? "Neal Davis" : x.src === "BONSO" ? "Bonso" : "Maarek") + ", " + (fr ? "examen blanc " : "practice exam ") + x.k; return (fr ? "Thème " : "Topic ") + ((id - 10000) % 100); }
  const eb = fr ? "examen blanc " : "practice exam ";
  if (id > 550 && id < 554) return "Maarek, " + eb + (id - 550);
  if (id === 554) return "Maarek, " + (fr ? "mini examen blanc" : "mini practice exam");
  if (id > 560 && id < 570) return "Neal Davis, " + eb + (id - 560);
  if (id > 250 && id < 260) return "Maarek, " + eb + (id - 250);
  if (id > 260 && id < 270) return "Bonso, " + eb + (id - 260);
  if (id > 270 && id < 280) return "Neal Davis, " + eb + (id - 270);
  if (id > 510 && id < 550) return "STHITHAPRAGNA, module " + (id - 510);
  if (id > 500 && id < 510) return "STHITHAPRAGNA, " + (fr ? "examen blanc " : "practice exam ") + (id - 500);
  if (id === 400 || id === 300 || id === 200) return fr ? "Examen blanc" : "Practice exam";
  if (id > 400) return (fr ? "Chapitre " : "Chapter ") + (id - 400);
  if (id > 300) return (fr ? "Chapitre " : "Chapter ") + (id - 300);
  if (id > 240 && id < 300) return "Neal Davis, " + (fr ? "chapitre " : "chapter ") + (id - 240);
  if (id > 220 && id < 300) return "Clinton, " + (fr ? "chapitre " : "chapter ") + (id - 220);
  if (id > 200) return (fr ? "Chapitre " : "Chapter ") + (id - 200);
  if (id > 100) return (fr ? "Thème " : "Topic ") + (id - 100);
  if (id > 10) return (fr ? "Thème " : "Topic ") + (id - 10);
  return "Module " + id;
}
function carHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
function carCourses() {
  const c = window.AndroidCar; if (!c || !state.questions.length || books().prefs().carAuto === false) return;
  const ui = getLang() === "fr" ? "fr" : "en";
  for (const sec of SECTIONS) {
    const id = "cert-" + sec;
    const chs = state.chapters.filter(ch => secOf(ch.id) === sec).sort((a, b) => a.id - b.id);
    if (!chs.length || isArchived(sec)) { try { if (c.bookVersion(id)) c.removeBook(id); } catch { /* */ } continue; }
    const cc = customCert(sec), title = cc ? cc.name + (cc.code ? ` (${cc.code})` : "") : CAR_CERT[sec][ui], out = [];
    for (const ch of chs) {
      const qs = state.questions.filter(q => q.chapter_id === ch.id).sort((a, b) => a.id - b.id);
      if (!qs.length) continue;
      const lang = ui === "fr" && qs.some(hasFr) ? "fr" : "en", fr = lang === "fr";
      const ear = x => forEar(String(x || "").replace(/\s+/g, " ").trim(), lang);
      const label = carChLabel(ch.id, ui === "fr"), name = chTitle(ch) || label, nq = `${qs.length} question${qs.length > 1 ? "s" : ""}`;
      const segs = [ear(`${title}. ${carChLabel(ch.id, fr)} : ${name}. ${nq}.`)];
      qs.forEach((q, k) => {
        const x = qText(q, lang, true);
        segs.push(ear(`Question ${k + 1} ${fr ? "sur" : "of"} ${qs.length}.`));
        if (x.scenario) segs.push(ear(x.scenario));
        segs.push(ear(x.question));
        x.options.forEach((o, j) => segs.push(ear(`${letter(j)}${fr ? " :" : ":"} ${o}`)));
        segs.push(CAR_PAUSE);
        const ok = [].concat(q.correct).map(L => `${L}${fr ? " :" : ":"} ${x.options[String(L).charCodeAt(0) - 65] || ""}`);
        segs.push(ear(`${fr ? (ok.length > 1 ? "Bonnes réponses" : "Bonne réponse") : (ok.length > 1 ? "Correct answers" : "Correct answer")}. ${ok.join(". ")}.`));
        if (x.explanation) segs.push(ear(x.explanation));
      });
      const words = segs.reduce((n, s) => n + (s.startsWith("@") ? 0 : (s.match(/\S+/g) || []).length), 0);
      out.push({ n: ch.id, title: name, sub: `${label} · ${nq}`, label, lang, segs, words });
    }
    if (!out.length) continue;
    const ver = carHash(JSON.stringify(out.map(x => [x.n, x.title, x.segs]))) + "~" + ui;
    try {
      if (c.bookVersion(id) === ver) continue;
      for (const x of out) if (!c.saveChapter(id, x.n, JSON.stringify({ n: x.n, title: x.title, lang: x.lang, segs: x.segs }))) throw new Error("car");
      c.saveBook(JSON.stringify({ id, kind: "cert", title, author: "MyCertif", version: ver, cover: "",
        chapters: out.map(x => ({ n: x.n, title: x.title, sub: x.sub, label: x.label, words: x.words })) }));
    } catch (e) { console.warn("voiture", sec, e); }
  }
}

function renderSettingsView() {
  stopTimer();
  state.view = "settings";
  renderSettings({ app, esc, getLang, tts: TTS, books, toast, version: APP_VC ? APP_VN : "",
    offline: state.store && state.store.kind === "supabase" ? {
      info: async () => { const on = offlineEnabled(), i = on ? await state.store.offlineInfo() : null, b = on ? books().offlineBooks() : null;
        return on ? t("off.status", { n: i.n, d: i.at ? fmtDate(i.at) : "?" }) + (b ? " " + t("off.booksSt", { b: b.books, n: b.total }) : " " + t("off.booksNo")) : t("off.desc"); },
      offline: () => !!state.store.offline,
      expired: () => !!state.store.expired,
      auto: () => autonomous(),
      toggleAuto: btn => toggleAutonomous(btn),
      storage: storageInfo,
      reconnect: () => { state.reconnect = true; renderLogin("login"); },
      run: async btn => { await downloadAll(btn); renderSettingsView(); } } : null,
    setLang: l => { setLang(l); langPush(); applyStaticTexts(); renderSettingsView(); renderUpdate(); paintNav(); },
    arch: {
      certs: () => SECTIONS.filter(hasSec).map(k => ({ k, name: t("sec." + k), on: isArchived(k) })),
      setCert: (k, on) => { if (on && visibleSecs().filter(x => x !== k).length < 1) return false; setArchived(k, on); return true; },
      cursus: () => Object.keys(CURSUS).map(k => ({ k, name: CURSUS[k], on: cursusArch().includes(k) })),
      setCursus: (k, on) => { setCursusArch(k, on); return true; } },
    certs: state.store && state.store.createCert ? certsApi() : null,
    anchor: (location.hash.match(/^#\/?settings\/(\w+)/) || [])[1] || "",
    theme: currentTheme, setTheme, checkUpdate: async () => { try { localStorage.removeItem(UPD_KEY); } catch {} await checkUpdate(); return !!(updInfo && updInfo.versionCode > APP_VC); } });
}
/** Paramètres > Mes certifications : créer, modifier, supprimer une certification, ses thèmes et ses questions. */
function certsApi() {
  const st = state.store;
  const chOf = id => state.chapters.filter(c => c.id >= 10000 && Math.floor((c.id - 10000) / 100) === id).sort((a, b) => a.id - b.id);
  const reload = (certs, chapters, questions) => { setContent(certs, chapters, questions); if (window.AndroidCar) setTimeout(carCourses, 500); };
  return {
    list: () => state.certs.map(c => ({ ...c, k: "c" + c.id, archived: isArchived("c" + c.id),
      themes: chOf(c.id).filter(ch => !isCustomTest(ch.id)).map(ch => ({ id: ch.id, title: ch.title, n: state.questions.filter(q => q.chapter_id === ch.id).length })) })),
    questions: chId => state.questions.filter(q => q.chapter_id === chId).sort((a, b) => a.number - b.number),
    async create(c, themes) {
      const r = await st.createCert(c, themes);
      reload([...state.certs, r.cert], [...state.chapters, ...r.chapters], state.questions);
      return "c" + r.cert.id;
    },
    async update(id, patch) {
      const c = await st.updateCert(id, patch);
      reload(state.certs.map(x => (x.id === id ? c : x)), state.chapters, state.questions);
    },
    async addTheme(id, title) {
      const used = new Set(chOf(id).map(c => (c.id - 10000) % 100));
      let n = 1; while (used.has(n) && n <= 50) n++;
      if (n > 50) throw new Error(getLang() === "fr" ? "50 thèmes au maximum." : "50 topics at most.");
      const ch = await st.addCertChapter(id, n, title);
      reload(state.certs, [...state.chapters, ch], state.questions);
    },
    async renameTheme(chId, title) {
      await st.renameCertChapter(chId, title);
      reload(state.certs, state.chapters.map(c => (c.id === chId ? { ...c, title, title_fr: title } : c)), state.questions);
    },
    /** qs : [{ question, options[], correct[], explanation }] ajoutées à la suite du thème. */
    async addQuestions(chId, qs) {
      const id = Math.floor((chId - 10000) / 100);
      const mine = state.questions.filter(q => q.id >= 10000000 + id * 10000 && q.id < 10000000 + (id + 1) * 10000);
      let next = mine.reduce((m, q) => Math.max(m, q.id), 10000000 + id * 10000);
      let num = state.questions.filter(q => q.chapter_id === chId).reduce((m, q) => Math.max(m, q.number), 0);
      if (next + qs.length >= 10000000 + (id + 1) * 10000) throw new Error(getLang() === "fr" ? "9 999 questions au maximum par certification." : "9,999 questions at most per certification.");
      const rows = qs.map(q => ({ id: ++next, chapter_id: chId, number: ++num, question: q.question, options: q.options, correct: q.correct,
        explanation: q.explanation || "", multi: q.correct.length > 1, question_fr: null, options_fr: null, explanation_fr: null, scenario: null, scenario_fr: null }));
      const saved = await st.addCertQuestions(rows);
      reload(state.certs, state.chapters, [...state.questions, ...saved]);
      return saved.length;
    },
    async deleteQuestion(qid) {
      await st.deleteCertQuestion(qid);
      reload(state.certs, state.chapters, state.questions.filter(q => q.id !== qid));
    },
    async remove(id) {
      const chs = chOf(id).map(c => c.id);
      const att = [...(state.attSec || new Map())].filter(([, s]) => s === "c" + id).map(([a]) => a);
      await st.deleteCert(id, chs, att);
      const qids = new Set(state.questions.filter(q => chs.includes(q.chapter_id)).map(q => q.id));
      reload(state.certs.filter(c => c.id !== id), state.chapters.filter(c => !chs.includes(c.id)), state.questions.filter(q => !qids.has(q.id)));
      if (state.section === "c" + id) state.section = "guide";
      await refreshProgress().catch(() => {});
    },
    open: k => { state.section = k; try { localStorage.setItem("splunk-section", k); } catch { /* */ } go(""); },
  };
}
/** Fiches d'examen des certifications ajoutées (onglet Examens), d'après leurs réglages dans Paramètres. */
function customExams() {
  const fr = getLang() === "fr";
  return state.certs.map(c => {
    const k = "c" + c.id, th = state.chapters.filter(ch => secOf(ch.id) === k).sort((a, b) => a.id - b.id);
    const nq = state.questions.filter(q => secOf(q.chapter_id) === k).length;
    const rows = l => [[l ? "Éditeur" : "Vendor", c.vendor || "—"], [l ? "Questions à l'examen" : "Exam questions", String(c.exam_q)], [l ? "Durée" : "Duration", c.exam_min + " min"],
      [l ? "Réussite" : "Pass mark", c.pass_pct + " %"], ...(th.length ? [[l ? "Thèmes" : "Topics", th.map(chTitle).join(" · ")]] : []), [l ? "Dans MyCertif" : "In MyCertif", l ? `${nq} question(s), ${th.length} thème(s)` : `${nq} question(s), ${th.length} topic(s)`]];
    const lead = l => (l ? "Certification ajoutée dans Paramètres > Mes certifications. Ces informations sont celles que tu as saisies : vérifie-les sur le site officiel de l'éditeur."
      : "Certification added in Settings > My certifications. This information is what you entered: check it on the vendor's official site.");
    const topics = null;   // pas de pondération officielle saisie : les thèmes sont listés dans le tableau
    return { id: k, code: c.code || c.name, name: c.name, quick: { min: c.exam_min, q: c.exam_q, price: "—", pass: c.pass_pct + " %" },
      fr: { lead: lead(true), rows: rows(true), topics }, en: { lead: lead(false), rows: rows(false), topics } };
  });
}
function renderExamsView() {
  stopTimer();
  state.view = "exams";
  renderExams({ app, esc, getLang, hash: location.hash, hasSec, isArchived, custom: customExams });
}
/** Encadré d'accueil : résumé de l'examen officiel de la certification affichée, lien vers sa fiche. */
function customSub(c, n, nc) {
  const fr = getLang() === "fr";
  return fr ? `${c.name}${c.vendor ? " (" + c.vendor + ")" : ""} : ${n} question${n > 1 ? "s" : ""} dans ${nc} thème${nc > 1 ? "s" : ""}. Certification ajoutée dans Paramètres, où tu ajoutes ses thèmes et ses questions.`
    : `${c.name}${c.vendor ? " (" + c.vendor + ")" : ""}: ${n} question${n > 1 ? "s" : ""} in ${nc} topic${nc > 1 ? "s" : ""}. Certification added in Settings, where you add its topics and questions.`;
}
/** Certification ajoutée dans Paramètres : examen (nombre de questions, durée, réussite) et examen blanc tiré au hasard. */
function customExamPanel(c, sec) {
  const fr = getLang() === "fr", n = state.questions.filter(q => secOf(q.chapter_id) === sec).length, k = Math.min(n, c.exam_q);
  return `<section class="panel exam-panel">
    <div class="cert-head">${certLogo(sec, 52)}<div><h3 class="mono">📋 ${esc(fr ? "L'examen" : "The exam")}${c.code ? " · " + esc(c.code) : ""}</h3>
    <p class="muted mono small">${esc(`${c.exam_q} questions · ${c.exam_min} min · ${fr ? "réussite" : "pass"} ${c.pass_pct} %`)}</p></div></div>
    <div class="row">
      ${n ? `<button class="btn btn-primary btn-sm" id="btn-cexam">🎯 ${esc(fr ? `Examen blanc (${k} Q, ${Math.round(k * secPerQ(sec) / 60)} min)` : `Practice exam (${k} Q, ${Math.round(k * secPerQ(sec) / 60)} min)`)}</button>` : `<p class="muted small">${esc(fr ? "Pas encore de questions." : "No questions yet.")}</p>`}
      <a class="btn btn-ghost btn-sm" href="#/exams/${sec}">${esc(fr ? "Voir la fiche" : "See the sheet")}</a>
      <a class="btn btn-ghost btn-sm" href="#/settings/certs">⚙️ ${esc(fr ? "Thèmes et questions" : "Topics and questions")}</a>
    </div>
  </section>`;
}
function examPanel(sec) {
  if (customCert(sec)) return customExamPanel(customCert(sec), sec);
  const x = examQuick(sec, getLang()); if (!x) return "";
  const fr = getLang() === "fr";
  return `<section class="panel exam-panel">
    <div class="cert-head">${certLogo(sec, 52)}<div><h3 class="mono">📋 ${esc(fr ? "L'examen officiel" : "The official exam")} · ${esc(x.code)}</h3>
    <p class="muted mono small">${esc(x.line)}</p></div></div>
    <a class="btn btn-ghost btn-sm" href="#/exams/${sec}">${esc(fr ? "Voir la fiche (lieu, inscription, règles)" : "See the exam sheet (where, registration, rules)")}</a>
  </section>`;
}
function renderBooksView() {
  stopTimer();
  state.view = "books";
  books().render(app, location.hash);
}
/** Onglet « Résumé » (premier onglet) : résumés des chapitres par certification, boutons Lire et Écouter. */
function renderResumesView() {
  stopTimer();
  state.view = "resumes";
  // un résumé ouvert depuis l'onglet Résumé reste dans cet onglet (#/resumes/<livre>/<chapitre>)
  if (/^#\/?resumes\/./.test(location.hash)) return books().render(app, location.hash);
  books().summaries(app);
}
/** Barre de navigation principale (Entraînement / Suivi / Historique) : onglet actif, masquée pendant un quiz. */
function paintNav() {
  const nav = document.getElementById("main-nav"); if (!nav) return;
  const logged = !!state.session && state.chapters.length > 0 && state.view !== "login";
  nav.hidden = !logged;
  document.body.classList.toggle("has-nav", logged && state.view !== "quiz");
  document.body.classList.toggle("in-quiz", state.view === "quiz");
  const cur = ["resumes", "suivi", "projets", "history", "books", "settings", "videos"].includes(state.view) ? state.view : state.view === "tvhub" ? "tv" : "home";
  nav.querySelectorAll("[data-main]").forEach(a => {
    a.setAttribute("aria-current", a.dataset.main === cur ? "page" : "false");
    const k = { resumes: "nav.sum", home: "nav.train", suivi: "nav.suivi", projets: "nav.proj", history: "nav.history", books: "nav.books", settings: "nav.settings" }[a.dataset.main];
    if (a.dataset.main === "tv" || a.dataset.main === "videos") { a.querySelector("span").textContent = tvT(a.dataset.main === "tv" ? "home" : "videos"); return; }
    const lab = a.querySelector("span"); if (lab) lab.textContent = getLang() === "fr" ? { "nav.sum": "Résumé", "nav.train": "Entraînement", "nav.suivi": "Suivi", "nav.history": "Historique", "nav.books": "Books", "nav.settings": "Paramètres", "nav.proj": "Projets" }[k] : { "nav.sum": "Summary", "nav.train": "Practice", "nav.suivi": "Tracker", "nav.history": "History", "nav.books": "Books", "nav.settings": "Settings", "nav.proj": "Projects" }[k];
  });
}

// ------------------------------------------------------------------ boot
// ------------------------------------------------------------------ appli Android : nouvelle version
// L'APK ajoute « SplunkAppVersion/<versionCode> (<versionName>) » à son user-agent. On compare avec
// app/version.json publié sur GitHub Pages ; si une version plus récente existe, un bandeau propose l'APK.
const APP_VC = +((navigator.userAgent.match(/SplunkAppVersion\/(\d+)/) || [])[1] || 0);
const APP_VN = (navigator.userAgent.match(/SplunkAppVersion\/\d+ \(([^)]+)\)/) || [])[1] || String(APP_VC);
const UPD_KEY = "splunk-upd-dismissed";
// Adresse fixe de l'APK (toujours la dernière version) : GitHub, puis GitHub Pages en secours
const APK_URLS = ["https://github.com/HamzaBENAZOUZ/MyCertif/raw/main/app/MyCertif.apk",
  "https://hamzabenazouz.github.io/MyCertif/app/MyCertif.apk",
  "https://github.com/HamzaBENAZOUZ/splunk-qcm/raw/main/app/mes-certifications.apk"];
// version.json : adresse relative, puis le site MyCertif (nouvelle adresse depuis la 3.9)
const VERSION_URLS = ["app/version.json", "https://hamzabenazouz.github.io/MyCertif/app/version.json"];
const updater = () => (window.AndroidUpdate && typeof window.AndroidUpdate.install === "function" ? window.AndroidUpdate : null);
let updStep = null;   // appli 3.2+ : { step, pct, err } pendant la mise à jour dans l'appli
window.__updState = (step, pct, err) => { updStep = { step, pct, err }; renderUpdate(); };
let updInfo = null;
function renderUpdate() {
  let box = document.getElementById("upd-banner");
  let dis = 0; try { dis = +localStorage.getItem(UPD_KEY) || 0; } catch {}
  if (!updInfo || updInfo.versionCode <= APP_VC || updInfo.versionCode <= dis) { if (box) box.remove(); return; }
  const fr = getLang() === "fr";
  if (!box) { box = document.createElement("div"); box.id = "upd-banner"; box.className = "upd-banner"; box.setAttribute("role", "status"); document.body.appendChild(box); }
  const notes = updInfo.notes && updInfo.notes[fr ? "fr" : "en"];
  box.innerHTML = `<div class="upd-txt"><strong class="mono">⬆ ${esc((fr ? "Nouvelle version de l'appli : " : "New app version: ") + updInfo.versionName)}</strong>
${notes ? `<small>${esc(notes)}</small>` : ""}<small>${esc(updater()
    ? (fr ? `Installée : ${APP_VN}. « Mettre à jour » télécharge la nouvelle version puis ouvre l'installation d'Android : il suffit de confirmer, ta progression est conservée.` : `Installed: ${APP_VN}. “Update” downloads the new version then opens Android's installer: just confirm, your progress is kept.`)
    : (fr ? `Installée : ${APP_VN}. Ouvre le fichier téléchargé pour mettre à jour, ta progression est conservée.` : `Installed: ${APP_VN}. Open the downloaded file to update, your progress is kept.`))}</small>
${updStep ? `<small class="mono upd-step">${esc(updText(updStep, fr))}</small>` : ""}</div>
<div class="upd-acts">${updater()
    ? `<button type="button" class="btn btn-primary btn-sm" id="upd-go" ${updStep && /^(download|installing|permission)$/.test(updStep.step) ? "disabled" : ""}>${fr ? "Mettre à jour" : "Update"}</button>`
    : `<a class="btn btn-primary btn-sm" href="${esc(updInfo.apk)}">${fr ? "Télécharger" : "Download"}</a>`}<button type="button" class="btn btn-ghost btn-sm" id="upd-later">${fr ? "Plus tard" : "Later"}</button></div>`;
  box.querySelector("#upd-later").addEventListener("click", () => { try { localStorage.setItem(UPD_KEY, String(updInfo.versionCode)); } catch {} renderUpdate(); });
  const go = box.querySelector("#upd-go");
  if (go) go.addEventListener("click", () => {
    updStep = { step: "download", pct: 0 }; renderUpdate();
    const urls = [...new Set([updInfo.apk, ...APK_URLS])];
    try { updater().install(JSON.stringify(urls), updInfo.versionCode); } catch (e) { updStep = { step: "error", err: String(e) }; renderUpdate(); }
  });
}
function updText(s, fr) {
  const m = {
    download: fr ? `Téléchargement… ${s.pct >= 0 ? s.pct + " %" : ""}` : `Downloading… ${s.pct >= 0 ? s.pct + "%" : ""}`,
    permission: fr ? "Autorise « Installer des applis inconnues » pour MyCertif, puis reviens : l'installation se lance." : "Allow “Install unknown apps” for MyCertif, then come back: the install starts.",
    "permission-denied": fr ? "Autorisation non donnée : appuie à nouveau sur « Mettre à jour »." : "Permission not granted: tap “Update” again.",
    installing: fr ? "Installation : confirme dans la fenêtre d'Android." : "Installing: confirm in Android's window.",
    cancel: fr ? "Installation annulée." : "Install cancelled.",
    error: (fr ? "Échec : " : "Failed: ") + (s.err === "old" ? (fr ? "le fichier en ligne n'est pas encore à jour, réessaie dans quelques minutes." : "the online file is not updated yet, try again in a few minutes.") : s.err || "?"),
  };
  return m[s.step] || s.step;
}
async function checkUpdate() {
  if (!APP_VC || navigator.onLine === false) return null;
  try {
    let r = null;
    for (const u of VERSION_URLS) {
      try { r = await fetch(u + "?t=" + Date.now(), { cache: "no-store" }); } catch { r = null; }
      if (r && r.ok) break;
    }
    if (!r || !r.ok) return null;
    const j = await r.json();
    if (j && Number.isInteger(j.versionCode) && typeof j.apk === "string") {
      updInfo = { ...j, apk: new URL(j.apk, location.href).href, versionName: String(j.versionName || j.versionCode) };
      renderUpdate();
      return true;
    }
  } catch {}
  return null;
}
/** Appli Android : un appui sur le numéro de version cherche une nouvelle version et propose de l'installer. */
let checkingApp = false;
async function checkAppNow() {
  if (checkingApp) return;
  const fr = getLang() === "fr";
  if (navigator.onLine === false) return toast(fr ? "Hors ligne : impossible de chercher une nouvelle version." : "Offline: can't look for a new version.", "info");
  checkingApp = true;
  const el = document.getElementById("app-ver"), before = el ? el.textContent : "";
  if (el) { el.textContent = "↻ …"; el.setAttribute("aria-busy", "true"); }
  try { localStorage.removeItem(UPD_KEY); } catch {}   // le bandeau « Plus tard » réapparaît
  const ok = await checkUpdate();
  if (el) { el.textContent = before; el.removeAttribute("aria-busy"); }
  checkingApp = false;
  if (!ok) return toast(fr ? "Impossible de vérifier la version : réessaie plus tard." : "Can't check the version: try again later.", "err");
  if (updInfo.versionCode > APP_VC) {
    toast(fr ? `Nouvelle version ${updInfo.versionName} disponible.` : `New version ${updInfo.versionName} available.`, "ok");
    const b = document.getElementById("upd-banner"); if (b) { const go = b.querySelector("#upd-go, a.btn-primary"); if (go) go.focus({ preventScroll: true }); }
  } else toast(fr ? `L'appli est à jour (${APP_VN}).` : `The app is up to date (${APP_VN}).`, "ok");
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkUpdate(); });

/** Numéro de version à côté du logo : version installée dans l'appli Android, sinon version publiée du site (app/version.json). */
async function showVersion() {
  const el = document.getElementById("app-ver"); if (!el) return;
  const put = (vn, app) => {
    el.textContent = "v" + vn; el.hidden = false;
    el.title = getLang() === "fr" ? (app ? `Version de l'appli : ${vn}. Touche pour chercher une nouvelle version.` : `Version du site : ${vn}`) : (app ? `App version: ${vn}. Tap to look for a new version.` : `Site version: ${vn}`);
  };
  el.classList.add("brand-ver-btn"); el.setAttribute("role", "button"); el.tabIndex = 0;
  el.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.click(); } };
  if (APP_VC) { el.onclick = e => { e.preventDefault(); e.stopPropagation(); checkAppNow(); }; return put(APP_VN, true); }   // appli : cherche une nouvelle version
  el.onclick = e => { e.preventDefault(); e.stopPropagation(); refreshSite(); };   // site : un clic revérifie la version publiée et recharge le site à jour
  try { const last = localStorage.getItem("mycertif-site-ver"); if (last) put(last, false); } catch {}
  try {
    let r = null;
    try { r = await fetch("app/version.json", { cache: "no-store" }); } catch { r = null; }
    if (!r || !r.ok) return null;
    const j = await r.json();
    if (j && j.versionName) {
      put(String(j.versionName), false);
      try { localStorage.setItem("mycertif-site-ver", String(j.versionName)); } catch {}
      return String(j.versionName);
    }
  } catch {}
  return null;
}
/** Clic sur le numéro de version (site, navigateur ou appli Edge) : vérifie la version publiée, met à jour le
 *  service worker et recharge la page sans passer par le cache. Hors ligne, on garde la copie de l'appareil. */
let refreshing = false;
async function refreshSite() {
  if (refreshing) return;
  const fr = getLang() === "fr";
  if (navigator.onLine === false) return toast(fr ? "Hors ligne : la version enregistrée sur l'appareil reste utilisée." : "Offline: the copy saved on this device stays in use.", "info");
  refreshing = true;
  const el = document.getElementById("app-ver"), before = el ? el.textContent : "";
  if (el) el.textContent = "↻ …";
  const vn = await showVersion();
  if (!vn) { refreshing = false; if (el) el.textContent = before; return toast(fr ? "Impossible de joindre le site : réessayez plus tard." : "Can't reach the site: try again later.", "err"); }
  toast(fr ? `Version ${vn} : actualisation…` : `Version ${vn}: refreshing…`, "ok");
  try { flushSave(); } catch {}
  try {
    if ("serviceWorker" in navigator) for (const reg of await navigator.serviceWorker.getRegistrations()) await withTimeoutMs(reg.update(), 5000);
  } catch {}
  setTimeout(() => location.reload(), 600);
}
const withTimeoutMs = (p, ms) => Promise.race([p, new Promise(res => setTimeout(res, ms))]);

async function boot() {
  initTV(); tvNav();
  initCast({ getLang, esc, toast, tts: TTS,
    // téléphone : jeton à usage unique pour connecter la télé associée au même compte (fonction Supabase tv-login)
    mintTv: async () => {
      const st = state.store;
      if (!st || st.kind !== "supabase" || st.offline || !state.session) throw new Error(getLang() === "en" ? "sign in on the phone first" : "connecte d'abord le téléphone");
      const { data, error } = await st.sb.functions.invoke("tv-login", { body: {} });
      if (error) throw error;
      if (!data || !data.th) throw new Error("tv-login");
      return { th: data.th, uid: data.uid || "", email: data.email || "" };
    },
    uid: () => state.session?.user?.id || "",
    ready: () => !!(state.store && state.store.kind === "supabase" && state.view && state.view !== "boot"),
    // télé : échange du jeton contre la session de la télé ; onAuth lance l'appli
    tvLogin: async th => { const { error } = await state.store.sb.auth.verifyOtp({ token_hash: th, type: "magiclink" }); if (error) throw error; },
    signedIn: () => !!state.session && !(state.store && state.store.offline && state.store.expired) });     // Google TV : téléphone ↔ télé associée (appli Android seulement)
  // vidéos référencées : même ligne Supabase que le Suivi (clé « videos »)
  initVideos({ toast, getLang, formations, getGh: () => (state.store ? suivi().getExt("gh") : null), setGh: v => { if (state.store) suivi().setExt("gh", v); }, ghReady: () => !!(state.store && suivi().synced()), relay: (body, tok) => (state.store && state.store.sb && !state.store.offline ? state.store.sb.functions.invoke("gh-asset", { body, headers: { "x-gh-token": tok } }) : Promise.resolve({ error: new Error(getLang() === "en" ? "offline" : "hors ligne") })), pull: () => pullSuivi(60000), pushNow: () => (state.store && state.store.kind === "supabase" && !state.store.offline ? suivi().pushNow() : null), getData: () => (state.store ? suivi().getExt("videos") : null), setData: v => suivi().setExt("videos", v) });
  checkUpdate();
  showVersion();
  setTheme(currentTheme());
  document.getElementById("btn-theme").addEventListener("click", () => setTheme(currentTheme() === "light" ? "dark" : "light"));
  document.querySelectorAll("[data-lang]").forEach(b => b.addEventListener("click", () => { setLang(b.dataset.lang); langPush(); rerender(); renderUpdate(); paintNav(); }));
  applyStaticTexts();

  const configured = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
  if (configured && !window.supabase) return errorPanel(t("err.title"), t("err.cdn"), t("err.cdnHint"));
  if (!configured && location.hostname.endsWith("github.io")) return errorPanel(t("err.cfgTitle"), t("err.cfg"), t("err.cfgHint"));

  state.store = configured ? new SupabaseStore(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY) : new LocalStore(CFG.LOCAL_DATA);
  const badge = document.getElementById("mode-badge");
  badge.classList.add(configured ? "badge-ok" : "badge-warn");
  applyStaticTexts();

  document.getElementById("btn-logout").addEventListener("click", async () => {
    stopTimer(); await state.store.signOut(); if (state.books) state.books.offlineForget(); unregisterSW(); state.session = null; state.chapters = [];
    if (state.suivi) { state.suivi.forget(); state.suivi = null; }
    state.aws = null; state.dbx = null;   // le suivi d'un compte ne reste pas sur l'appareil
    if (state.books) { state.books.forget(); state.books = null; }
    tvSignedIn(false); renderLogin(); paintNav();
  });
  window.addEventListener("hashchange", route);
  window.addEventListener("hashchange", () => setTimeout(paintNav, 0));
  window.addEventListener("online", () => setTimeout(backOnline, 1500));
  // Dans l'application Android, le code du site est embarqué dans l'APK : pas besoin de service worker.
  // Sur le site, le service worker est toujours actif : l'application s'ouvre même sans Internet.
  if (IN_APP) unregisterSW();
  else if (configured) registerSW();
  window.addEventListener("pagehide", flushSave);
  window.__flushSave = flushSave;  // appelé par l'application Android quand elle passe en arrière-plan
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushSave(); });
  document.addEventListener("keydown", onKey);

  if (configured && /type=recovery/.test(location.hash)) {
    state.store.onAuth(s => { if (s) { state.session = s; renderNewPassword(); } });
    return;
  }
  state.session = await state.store.session();
  state.store.onAuth(s => {
    if (s && state.store.offline && !state.reconnect) backOnline();   // jeton renouvelé : la connexion est revenue
    const was = !!state.session; state.session = s;
    if (s && !was) start();
  });
  if (!state.session) return renderLogin();
  start();
}

async function start() {
  document.getElementById("user-label").textContent = state.session?.user?.email || "";
  document.getElementById("btn-logout").hidden = state.store.kind === "local";
  state.view = "boot";
  app.innerHTML = `<div class="boot"><p class="mono">&gt; ${esc(t("boot.load"))}<span class="cursor">_</span></p></div>`;
  try {
    const raw = await state.store.loadContent();
    const { chapters, questions } = applyCerts(raw.certs, raw.chapters, raw.questions);
    state.chapters = chapters;
    state.questions = questions;
    state.byId = new Map(questions.map(q => [q.id, q]));
    if (!questions.length) throw new Error(t("err.noQuestions"));
    if (state.store.syncOutbox && !state.store.offline) {   // envoie ce qui a été fait hors ligne la dernière fois
      const n = await state.store.syncOutbox().catch(() => 0);
      if (n) toast(t("off.synced", { n }), "ok");
    }
    await refreshProgress();
    suivi().sync(true).then(() => { archApply(); posApply(); }).catch(e => console.warn("archives", e));
    books().sync();
    if (window.AndroidCar) setTimeout(() => { carCourses(); books().carSyncAll(); }, 2500);   // Android Auto : cours et livres prêts dans la voiture
    applyStaticTexts();
    // Appli Android et site : tout est téléchargé automatiquement pour pouvoir réviser hors ligne
    // (et rouvrir l'application sans connexion ni nouvelle authentification).
    if (state.store.kind === "supabase" && !state.store.offline && !offlineEnabled()) {
      state.store.downloadOffline({ chapters, questions, certs: state.certs })
        .then(() => offlineBooks(null, true))
        .then(() => { toast(t("off.done", { n: questions.length }), "ok"); if (state.view === "home") renderHome(); })
        .catch(e => { console.error(e); toast(t("off.fail") + (e.message || e), "err"); });
    } else if (state.store.kind === "supabase" && !state.store.offline && offlineEnabled()) {
      // copie hors ligne déjà faite : les résumés et livres modifiés depuis sont mis à jour en arrière-plan
      setTimeout(() => offlineBooks(null, true).catch(e => console.warn("hors ligne : livres", e)), 8000);
    }
    route();
    paintNav();
    if (state.store.expired) toast(t("off.expired"), "info");
    // Google TV : la télé annonce son compte ; le téléphone connecte la télé associée si elle ne l'est pas
    if (state.store.kind === "supabase") {
      tvSignedIn(!state.store.expired, state.session?.user?.id);
      if (canCast() && !state.store.offline) setTimeout(tvSignInAuto, 5000);
    }
  } catch (e) {
    console.error(e);
    errorPanel(t("err.title"), e.message || String(e), t("err.seeReadme"));
  }
}

/** La connexion est revenue : envoie ce qui a été fait hors ligne, puis recharge la progression. */
let goingOnline = false;
async function backOnline() {
  if (goingOnline || !state.store || !state.store.offline) return;
  goingOnline = true;
  try {
    const pending = (await state.store.offlineInfo()).pending;
    if (await state.store.goOnline()) {
      await refreshProgress();
      applyStaticTexts();
      if (state.view === "home" || state.view === "history") rerender();
      toast(pending ? t("off.synced", { n: pending }) : t("off.online"), "ok");
    }
  } catch (e) { console.error(e); }
  finally { goingOnline = false; }
}

/** Livres et résumés gardés sur l'appareil (mode hors ligne complet). auto : mise à jour discrète au démarrage. */
async function offlineBooks(btn, auto = false) {
  const fr = getLang() === "fr";
  return books().offlineAll((i, n, title) => { if (btn && btn.isConnected) btn.textContent = `${fr ? "Livres" : "Books"} ${i}/${n} : ${title}`; }, auto);
}
async function downloadOffline(btn) { await downloadAll(btn); renderHome(); }
/** Tout télécharger sur l'appareil : questions, progression, résumés et livres (accueil et Paramètres). */
async function downloadAll(btn) {
  btn.disabled = true; btn.textContent = t("off.downloading");
  try {
    await state.store.downloadOffline({ chapters: state.chapters, questions: state.questions, certs: state.certs });
    const sw = IN_APP || await registerSW();
    const bi = await offlineBooks(btn);
    toast((sw ? t("off.done", { n: state.questions.length }) : t("off.doneNoSW")) + (bi ? " " + t("off.books", { b: bi.books, c: bi.ch }) : ""), "ok");
  } catch (e) { console.error(e); toast(t("off.fail") + (e.message || e), "err"); }
}

/** Interrupteur du mode autonome : ON = l'appli n'utilise plus Internet ni l'authentification. */
async function toggleAutonomous(btn) {
  if (autonomous()) {
    const pending = (await state.store.offlineInfo()).pending;
    if (!confirm(t("auto.offConfirm", { n: pending }))) return;
    setAutonomous(false);
    location.reload();   // redémarre en mode normal : connexion, puis envoi de ce qui a été fait hors ligne
    return;
  }
  if (!confirm(t("auto.onConfirm"))) return;
  btn.disabled = true;
  try {
    if (!state.store.offline) {   // copie fraîche avant de partir : questions, progression, livres et résumés, fichiers du site
      await state.store.downloadOffline({ chapters: state.chapters, questions: state.questions, certs: state.certs });
      await offlineBooks(btn);
      if (!IN_APP) { btn.textContent = getLang() === "fr" ? "Copie du site…" : "Copying the site…"; await registerSW(); await precacheSite(); }
      try { await suivi().sync(true); } catch { /* */ }
    } else if (!offlineEnabled()) throw new Error(t("auto.needDownload"));
    setAutonomous(true);
    location.reload();
  } catch (e) { console.error(e); toast(t("off.fail") + (e.message || e), "err"); btn.disabled = false; }
}

async function offlinePanel() {
  if (state.store.kind !== "supabase") return "";
  const on = offlineEnabled(), info = on ? await state.store.offlineInfo() : null;
  const bi = on ? books().offlineBooks() : null;
  const status = !on ? t("off.desc")
    : t("off.status", { n: info.n, d: info.at ? fmtDate(info.at) : "?" }) + (bi ? " " + t("off.booksSt", { b: bi.books, n: bi.total }) : " " + t("off.booksNo"))
      + (info.pending ? " " + t("off.pending", { n: info.pending }) : "");
  const auto = autonomous();
  return `<section class="panel offline-panel">
    <div><h3 class="mono">📥 ${esc(t("off.title"))}</h3><p class="muted">${esc(status)}</p>
      <div class="auto-row">
        <button class="switch${auto ? " on" : ""}" id="btn-auto" role="switch" aria-checked="${auto}"><span class="knob"></span><span class="mono">${auto ? "ON" : "OFF"}</span></button>
        <span><strong>✈️ ${esc(t("auto.title"))}</strong> <span class="muted">${esc(auto ? t("auto.onDesc") : t("auto.offDesc"))}</span></span>
      </div></div>
    <div class="row">${state.store.expired ? `<button class="btn btn-primary btn-sm" id="btn-reconnect">🔑 ${esc(t("off.reconnect"))}</button>` : ""}${on
      ? `<button class="btn btn-ghost btn-sm" id="btn-off-dl" ${state.store.offline ? "disabled" : ""}>${esc(t("off.update"))}</button>
         <button class="btn btn-ghost btn-sm" id="btn-off-rm" ${state.store.offline ? "disabled" : ""}>${esc(t("off.remove"))}</button>`
      : `<button class="btn btn-primary btn-sm" id="btn-off-dl">${esc(t("off.download"))}</button>`}</div>
  </section>`;
}

async function refreshProgress() {
  const [attempts, answers] = await Promise.all([state.store.attempts(), state.store.answers()]);
  state.attempts = attempts;
  state.latest = latestByQuestion(answers);
  // certification de chaque session (pour masquer celles des certifications archivées dans l'historique)
  state.attSec = new Map();
  for (const a of answers) if (a.attempt_id && !state.attSec.has(a.attempt_id)) { const q = state.byId && state.byId.get(a.question_id); if (q) state.attSec.set(a.attempt_id, secOf(q.chapter_id)); }
  try { state.flags = new Set(await state.store.flags()); }
  catch (e) { console.warn("flags", e); state.flags = state.flags || new Set(); }
  await refreshSaved();
}

function route() {
  xpStop();
  if (speakingId) stopSpeak();                 // seulement la lecture d'une question : l'écoute d'un livre continue
  if (state.books) (state.books.leave || state.books.stop)();
  setTimeout(paintNav, 0);
  if (!state.session || !state.chapters.length) return;
  const h = location.hash.replace(/^#\/?/, "");
  if (state.quiz && h !== "quiz") {
    if (state.quiz.saveId) { saveQuiz(true); flushSave(); }  // quiz déjà sauvegardé : on enregistre tout de suite, pas besoin de confirmer
    else if (!confirm(t("quiz.leave"))) { history.replaceState(null, "", "#/quiz"); return; }
    stopTimer(); state.quiz = null;
  }
  if (h === "quiz" && state.quiz) return renderQuiz();
  if (h === "results" && state.lastResult) return renderResults();
  if (h === "history") return renderHistory();
  if (h === "settings" || h.startsWith("settings/")) return renderSettingsView();
  if (h === "exams" || h.startsWith("exams/")) return renderExamsView();
  if (h === "suivi") return renderSuiviView();
  if (h === "books" || h.startsWith("books/")) return renderBooksView();
  if (h === "resumes" || h.startsWith("resumes/")) return renderResumesView();
  if (h === "projets" || h.startsWith("projets/")) return renderProjetsView();
  if (h === "videos") return renderVideosView();
  if (isTV && h === "") return renderTvHubView();
  renderHome();
}
const go = h => { if (location.hash === `#/${h}`) route(); else location.hash = `#/${h}`; };

// ------------------------------------------------------------------ auth views
function renderLogin(mode = "login") {
  state.view = "login"; state.authMode = mode;
  document.getElementById("user-label").textContent = "";
  document.getElementById("btn-logout").hidden = true;
  // Google TV : connexion directe sur la télé (clavier de la télécommande). « Recevoir depuis le téléphone »
  // reste possible sans compte (livres et vidéos envoyés par le téléphone associé).
  if (mode === "login" && isCastTv() && state.tvPhone) return renderTvHome(app, () => { state.tvPhone = false; renderLogin(); });
  const signup = mode === "signup", onTv = isTV && !signup;
  const tvMail = (() => { try { return localStorage.getItem(TV_MAIL) || ""; } catch { return ""; } })();
  app.innerHTML = `
  <section class="auth panel">
    <p class="mono kicker">&gt; ${esc(t("auth.required"))}</p>
    <h1 class="glitch" data-text="ACCESS CONTROL">ACCESS CONTROL</h1>
    <p class="muted">${esc(signup ? t("auth.introSignup") : onTv ? tvT("loginIntro") : t("auth.introLogin"))}</p>
    <form id="auth-form" class="form">
      <label>${esc(t("auth.email"))}<input type="email" name="email" autocomplete="email" required value="${esc(onTv ? tvMail : "")}"></label>
      <label>${esc(t("auth.password"))}<span class="auth-pw"><input type="password" name="password" minlength="8" autocomplete="${signup ? "new-password" : "current-password"}" required>${onTv ? `<button type="button" class="btn btn-ghost btn-sm" id="auth-eye" aria-pressed="false">👁 ${esc(tvT("show"))}</button>` : ""}</span></label>
      <button class="btn btn-primary" type="submit">${esc(signup ? t("auth.create") : t("auth.login"))}</button>
    </form>
    ${onTv ? `<p class="muted small auth-tv-keep">🔒 ${esc(tvT("keep"))}</p>` : ""}
    ${onTv && isCastTv() ? `<p class="muted small">📱 ${esc(tvT("phoneAuto"))}</p>` : ""}
    ${onTv && isCastTv() ? `<p class="auth-tv-alt"><button type="button" class="btn btn-ghost btn-sm" id="auth-phone">📱 ${esc(tvT("phone"))}</button></p>` : ""}
    <div class="auth-links">
      <a href="#" id="auth-toggle">${esc(signup ? t("auth.haveAccount") : t("auth.createAccount"))}</a>
      ${signup ? "" : `<a href="#" id="auth-reset">${esc(t("auth.forgot"))}</a>`}
    </div>
  </section>`;
  document.getElementById("auth-toggle").onclick = e => { e.preventDefault(); renderLogin(signup ? "login" : "signup"); };
  if (onTv) {
    tvSignedIn(false); tvCheckLogin();
    const eye = document.getElementById("auth-eye"), pw = app.querySelector("input[name=password]");
    if (eye) eye.onclick = () => { const on = pw.type === "password"; pw.type = on ? "text" : "password"; eye.setAttribute("aria-pressed", on); eye.textContent = "👁 " + tvT(on ? "hide" : "show"); };
    const ph = document.getElementById("auth-phone"); if (ph) ph.onclick = () => { state.tvPhone = true; renderLogin(); };
    // la télécommande arrive directement sur le bon champ
    setTimeout(() => { const f = app.querySelector(tvMail ? "input[name=password]" : "input[name=email]"); if (f) f.focus({ preventScroll: true }); }, 60);
  }
  const r = document.getElementById("auth-reset");
  if (r) r.onclick = async e => {
    e.preventDefault();
    const email = app.querySelector("input[name=email]").value.trim();
    if (!email) return toast(t("auth.emailFirst"), "warn");
    try { await state.store.resetPassword(email); toast(t("auth.resetSent"), "ok"); } catch (err) { toast(err.message, "err"); }
  };
  document.getElementById("auth-form").onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const btn = e.target.querySelector("button"); btn.disabled = true;
    try {
      if (signup) {
        const res = await state.store.signUp(fd.get("email"), fd.get("password"));
        if (res === "check-email") { toast(t("auth.checkEmail"), "ok"); renderLogin("login"); }
      } else {
        await state.store.signIn(fd.get("email"), fd.get("password"));
        if (isTV) try { localStorage.setItem(TV_MAIL, String(fd.get("email")).trim()); } catch { /* */ }
        if (state.reconnect) location.reload();   // reconnexion depuis le mode hors ligne : redémarre et envoie la file d'attente
      }
    } catch (err) { toast(err.message, "err"); btn.disabled = false; }
  };
}

function renderNewPassword() {
  state.view = "newpw";
  app.innerHTML = `<section class="auth panel"><h1 class="mono">${esc(t("auth.newPassword"))}</h1>
    <form id="np" class="form"><label>${esc(t("auth.password"))}<input type="password" name="p" minlength="8" required autocomplete="new-password"></label>
    <button class="btn btn-primary">${esc(t("auth.save"))}</button></form></section>`;
  document.getElementById("np").onsubmit = async e => {
    e.preventDefault();
    try { await state.store.updatePassword(new FormData(e.target).get("p")); toast(t("auth.pwUpdated"), "ok"); history.replaceState(null, "", location.pathname); start(); }
    catch (err) { toast(err.message, "err"); }
  };
}

// ------------------------------------------------------------------ stats helpers
function chapterStats(chId) {
  const qs = state.questions.filter(q => q.chapter_id === chId);
  let seen = 0, ok = 0;
  for (const q of qs) { const a = state.latest.get(q.id); if (a) { seen++; if (a.is_correct) ok++; } }
  const atts = state.attempts.filter(a => (a.mode === "chapter" || a.mode === "exam") && a.chapter_id === chId);
  const best = atts.reduce((m, a) => Math.max(m, pct(a.correct, a.total)), -1);
  return { total: qs.length, seen, ok, attempts: atts.length, best };
}
// ---- Questions marquées « à réviser » (bouton 🔖, même bouton pour démarquer)
const isFlagged = q => !!(state.flags && state.flags.has(q.id));
const flagged = (filter = () => true) => state.questions.filter(q => filter(q) && isFlagged(q));
const flagBtn = q => `<button class="btn btn-ghost btn-xs btn-flag${isFlagged(q) ? " on" : ""}" data-flag="${q.id}" aria-pressed="${isFlagged(q)}"
  title="${esc(t("flag.title"))}">🔖 ${esc(isFlagged(q) ? t("flag.on") : t("flag.off"))}</button>`;
async function toggleFlag(qid) {
  const q = state.byId.get(qid); if (!q) return;
  state.flags = state.flags || new Set();
  const on = !state.flags.has(qid);
  on ? state.flags.add(qid) : state.flags.delete(qid);
  paintFlags(qid);
  try { await state.store.setFlag(qid, on); toast(on ? t("flag.added") : t("flag.removed"), "info"); }
  catch (e) {
    console.error(e);
    on ? state.flags.delete(qid) : state.flags.add(qid); paintFlags(qid);
    toast(t("flag.fail"), "err");
  }
}
function paintFlags(qid) {
  const q = state.byId.get(qid);
  app.querySelectorAll(`[data-flag="${qid}"]`).forEach(b => { b.outerHTML = flagBtn(q); });
  bindFlags();
}
function bindFlags() {
  app.querySelectorAll("[data-flag]").forEach(b => b.onclick = e => {
    e.preventDefault(); e.stopPropagation(); toggleFlag(Number(b.dataset.flag));
  });
}

function mistakes(filter = () => true) {
  return state.questions.filter(q => filter(q) && state.latest.has(q.id) && !state.latest.get(q.id).is_correct);
}

// ------------------------------------------------------------------ home
function bindSaved() {
  app.querySelectorAll("[data-resume]").forEach(b => b.onclick = () => resumeQuiz(b.dataset.resume));
  app.querySelectorAll("[data-drop]").forEach(b => b.onclick = () => {
    if (confirm(t("save.dropConfirm"))) { dropSaved(b.dataset.drop); renderHome(); }
  });
}
/** Relit les quiz sauvegardés (ex. sauvegardés sur un autre appareil) et met à jour le bloc de l'accueil. */
async function refreshSavedSlot() {
  const before = JSON.stringify(loadSaved());
  await refreshSaved();
  const slot = document.getElementById("saved-slot");
  if (!slot || state.view !== "home" || JSON.stringify(loadSaved()) === before) return;
  slot.innerHTML = savedPanel(); bindSaved();
}
// Application Android revenue au premier plan : on relit les sauvegardes faites ailleurs.
// Compte relu au retour dans l'appli et toutes les 3 min : l'historique des vidéos (et le suivi) faits sur un autre
// appareil arrivent sans redémarrer (la télé reste souvent ouverte des jours ; la WebView ne signale pas toujours le retour).
var lastPull = 0;
function pullSuivi(min = 20000) {
  if (!state.session || !state.store || state.store.kind !== "supabase" || state.store.offline || Date.now() - lastPull < min) return Promise.resolve();
  lastPull = Date.now();
  return suivi().sync(true).catch(() => {});
}
setInterval(() => pullSuivi(170000), 180000);
window.__appResume = () => { if (state.view === "home" && state.session) refreshSavedSlot(); pullSuivi(); };
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") window.__appResume(); });

function savedPanel() {
  const list = loadSaved();
  if (!list.length) return "";
  return `<section class="panel saved-panel">
    <h3 class="mono">💾 ${esc(t("save.title2"))}</h3>
    <ul class="saved-list">${list.map(e => {
      const done = e.feedback ? e.checked.filter(Boolean).length : e.picks.filter(p => p && p.length).length;
      return `<li class="saved-item">
        <div><strong>${esc(labelOf(e.lab))}</strong>
          <span class="muted mono">${esc(t("save.meta", { a: done, n: e.qids.length, q: e.i + 1, d: fmtDate(e.savedAt) }))}</span></div>
        <div class="row"><button class="btn btn-primary btn-sm" data-resume="${esc(e.id)}">${esc(t("save.resume"))}</button>
          <button class="btn btn-ghost btn-sm" data-drop="${esc(e.id)}">${esc(t("save.drop"))}</button></div>
      </li>`;
    }).join("")}</ul></section>`;
}

function renderHome() {
  stopTimer();
  state.view = "home";
  if (!hasSec(state.section) || isArchived(state.section)) state.section = visibleSecs()[0] || "guide";
  const sec = state.section;
  const inSec = q => secOf(q.chapter_id) === sec;
  const SQ = secQuestions(), SC = secChapters();
  const total = SQ.length;
  let seen = 0, ok = 0;
  for (const q of SQ) { const a = state.latest.get(q.id); if (a) { seen++; if (a.is_correct) ok++; } }
  const mistakeCount = mistakes(inSec).length;
  const flagCount = flagged(inSec).length;
  const mastered = SC.filter(c => chapterStats(c.id).best >= PASS).length;

  const card = c => {
      const s = chapterStats(c.id);
      const best = s.best < 0 ? null : s.best;
      const cls = best === null ? "" : best >= PASS ? "is-pass" : "is-fail";
      const nErr = mistakes(q => q.chapter_id === c.id).length;
      return `
      <article class="chapter-card ${cls}">
        <button class="chapter-main" data-start-chapter="${c.id}" aria-label="${esc(t("home.launchChapter", { n: chLabel(c.id) }))}">
          <span class="ch-num mono">${chLabel(c.id)}</span>
          <span class="ch-title">${esc(chTitle(c))}</span>
          <span class="ch-meta mono">${s.total} Q · ${esc(t("home.attempts", { n: s.attempts }))} · ${esc(best === null ? t("home.never") : t("home.best", { p: best }))}</span>
          <span class="bar"><span style="width:${best ?? 0}%"></span></span>
        </button>
        <div class="ch-actions">
          ${c.domain ? "" : `<button class="btn btn-ghost btn-xs" data-exam-chapter="${c.id}">${esc(t("home.examMode"))}</button>`}
          <button class="btn btn-ghost btn-xs" data-start-chapter="${c.id}" data-shuffle="1" title="${esc(t("home.shuffleTitle"))}">${esc(t("home.shuffle"))}</button>
          ${nErr ? `<button class="btn btn-ghost btn-xs" data-mistakes-chapter="${c.id}">${esc(t("home.errors", { n: nErr }))}</button>` : ""}
        </div>
      </article>`;
  };
  const domainBlocks = DOMAIN_IDS.map(d => {
    const chs = SC.filter(c => c.domain === d);
    if (!chs.length) return "";
    const cards = chs.map(card).join("");
    const dq = state.questions.filter(q => chs.some(c => c.id === q.chapter_id)).length;
    const extractHead = d === 36 ? `<h2 class="extract-head mono">${esc(t("home.extracted"))}</h2><p class="muted small">${esc(t("home.extractedDesc"))}</p>` : "";
    return `${extractHead}
    <section class="domain">
      <div class="domain-head">
        <h2><span class="mono accent">${typeof dNum(d) === "string" ? dNum(d) : "T" + dNum(d)}</span> ${esc(t("domain." + d))}</h2>
        <button class="btn btn-ghost btn-sm" data-start-domain="${d}">${esc(t("home.domainQuiz", { n: Math.min(dq, 30) }))}</button>
      </div>
      <div class="chapter-grid">${cards}</div>
    </section>`;
  }).join("");
  const tests = SC.filter(c => !c.domain);
  const testsBlock = tests.length ? `
    <section class="domain">
      <div class="domain-head"><h2><span class="mono accent">EXAM</span> ${esc(t("home.tests"))}</h2></div>
      <p class="muted small">${esc(t(sec === "scs" ? "home.testsDescScs" : sec === "dbx" ? "home.testsDescDbx" : sec === "ceh" ? "home.testsDescCeh" : sec === "aws" ? "home.testsDescAws" : customCert(sec) ? "home.testsDescCustom" : "home.testsDesc", customCert(sec) ? { q: customCert(sec).exam_q, m: customCert(sec).exam_min } : undefined))}</p>
      ${testGroups(tests).map(g => `${g.name ? `<h3 class="mono tests-src">${esc(g.name)}</h3>` : ""}<div class="chapter-grid">${g.list.map(card).join("")}</div>`).join("")}
    </section>` : "";
  const secs = visibleSecs();
  const tabs = secs.length > 1 ? `
    <div class="seg sec-tabs" role="group" aria-label="${esc(t("sec.label"))}">
      ${secs.map(k => `<button class="seg-btn" data-section="${k}" aria-pressed="${k === sec}">${certLogo(k, 26)}${esc(t("sec." + k))}
        <small class="mono">${state.questions.filter(q => secOf(q.chapter_id) === k).length}</small></button>`).join("")}
    </div>` : "";

  const SEC_PER_Q = secPerQ(sec);
  const heroT = "MES CERTIFICATIONS";
  const kicker = `&gt; mes-certifications:~$ start --exam ${esc(t("sec." + sec)).replace(/ /g, "-")} --lang ${getLang()}`;
  app.innerHTML = `
  <section class="hero">
    <p class="mono kicker">${kicker}</p>
    <h1 class="glitch" data-text="${heroT}">${heroT}</h1>
    ${tabs}
    ${customCert(sec) ? `<div class="hero-logos">${certLogo(sec, 72, "", false)}</div>` : sec === "aws" ? `<div class="hero-logos">${certLogo("saa", 72, "", false)}</div>` : sec === "scs" ? `<div class="hero-logos">${certLogo("scs", 72, "", false)}</div>` : sec === "dbx" ? `<div class="hero-logos">${certLogo("dbx", 72, "", false)}</div>` : ""}
    <p class="muted">${esc(customCert(sec) ? customSub(customCert(sec), total, SC.length) : sec === "scs" ? t("home.subScs", { n: total, c: SC.filter(c => c.domain).length }) : sec === "dbx" ? t("home.subDbx", { n: total, c: SC.length }) : sec === "ceh" ? t("home.subCeh", { n: total, c: SC.length }) : sec === "aws" ? t("home.subAws", { n: total, c: SC.length }) : sec === "practice" ? t("home.subPractice", { n: total }) : t("home.sub", { n: total, c: SC.length }))}</p>
    <div class="stats">
      <div class="stat"><span class="stat-val mono">${seen}<small>/${total}</small></span><span class="stat-lbl">${esc(t("home.seen"))}</span></div>
      <div class="stat"><span class="stat-val mono">${seen ? pct(ok, seen) : 0}<small>%</small></span><span class="stat-lbl">${esc(t("home.rate"))}</span></div>
      <div class="stat"><span class="stat-val mono">${mastered}<small>/${SC.length}</small></span><span class="stat-lbl">${esc(t("home.mastered", { p: PASS }))}</span></div>
      <div class="stat"><span class="stat-val mono">${state.attempts.length}</span><span class="stat-lbl">${esc(t("home.sessions"))}</span></div>
    </div>
  </section>

  ${examPanel(sec)}
  ${testsBlock}
  <div id="offline-slot"></div>
  <div id="saved-slot">${savedPanel()}</div>
  ${domainBlocks}
  <section class="panel actions-panel">
    ${canSpeak ? `<div class="action">
      <h3 class="mono">${esc(t("xp.title"))}</h3>
      <p class="muted">${esc(t("xp.desc"))}</p>
      <div class="row">
        <select id="xp-size" aria-label="${esc(t("home.nQuestions", { n: "" }))}">
          ${[10, 20, 40, 65].map(n => `<option value="${n}" ${n === 20 ? "selected" : ""}>${esc(t("home.nQuestions", { n }))}</option>`).join("")}
        </select>
        <button class="btn btn-primary" id="btn-xp">⚡ ${esc(t("xp.start"))}</button>
      </div>
    </div>` : ""}
    <div class="action">
      <h3 class="mono">${esc(t("home.mistakes"))}</h3>
      <p class="muted">${esc(t("home.mistakesDesc"))}</p>
      <button class="btn ${mistakeCount ? "btn-danger" : "btn-ghost"}" id="btn-mistakes" ${mistakeCount ? "" : "disabled"}>${esc(t("home.toReview", { n: mistakeCount }))}</button>
    </div>
    <div class="action">
      <h3 class="mono">${esc(t("home.flagged"))}</h3>
      <p class="muted">${esc(t("home.flaggedDesc"))}</p>
      <button class="btn ${flagCount ? "btn-flagged" : "btn-ghost"}" id="btn-flagged" ${flagCount ? "" : "disabled"}>🔖 ${esc(t("home.flaggedN", { n: flagCount }))}</button>
    </div>
    <div class="action">
      <h3 class="mono">${esc(t("home.history"))}</h3>
      <p class="muted">${esc(t("home.historyDesc"))}</p>
      <button class="btn btn-ghost" id="btn-history">${esc(t("home.seeHistory"))}</button>
    </div>
  </section>`;

  app.querySelectorAll("[data-section]").forEach(b => b.onclick = () => setSection(b.dataset.section));
  const cx = document.getElementById("btn-cexam");
  if (cx) cx.onclick = () => {
    const c = customCert(sec), qs = shuffle(SQ).slice(0, c.exam_q);
    startQuiz({ mode: "exam", chapter_id: null, lab: { k: "exam", n: qs.length }, questions: qs, feedback: false, timed: qs.length * SEC_PER_Q });
  };
  app.querySelectorAll("[data-exam-chapter]").forEach(b => b.onclick = () => {
    const id = +b.dataset.examChapter;
    const qs = state.questions.filter(q => q.chapter_id === id);
    startQuiz({ mode: "exam", chapter_id: id, lab: { k: "test", id }, questions: qs, feedback: false, timed: qs.length * SEC_PER_Q });
  });

  app.querySelectorAll("[data-start-chapter]").forEach(b => b.onclick = () => {
    const id = +b.dataset.startChapter;
    const qs = state.questions.filter(q => q.chapter_id === id);
    startQuiz({ mode: "chapter", chapter_id: id, lab: { k: "chapter", id }, questions: b.dataset.shuffle ? shuffle(qs) : qs, feedback: true });
  });
  app.querySelectorAll("[data-mistakes-chapter]").forEach(b => b.onclick = () => {
    const id = +b.dataset.mistakesChapter;
    startQuiz({ mode: "mistakes", chapter_id: id, lab: { k: "mistakesCh", id }, questions: shuffle(mistakes(q => q.chapter_id === id)), feedback: true });
  });
  app.querySelectorAll("[data-start-domain]").forEach(b => b.onclick = () => {
    const d = +b.dataset.startDomain;
    const ids = SC.filter(c => c.domain === d).map(c => c.id);
    const qs = shuffle(state.questions.filter(q => ids.includes(q.chapter_id))).slice(0, 30);
    startQuiz({ mode: "domain", chapter_id: null, lab: { k: "domain", d }, questions: qs, feedback: true });
  });
  bindSaved();
  refreshSavedSlot();
  const bx = document.getElementById("btn-xp");
  if (bx) bx.onclick = () => {
    const qs = shuffle(SQ).slice(0, +document.getElementById("xp-size").value);
    startQuiz({ mode: "domain", chapter_id: null, lab: { k: "express", n: qs.length }, questions: qs, feedback: true, express: true });
  };
  document.getElementById("btn-mistakes").onclick = () => {
    startQuiz({ mode: "mistakes", chapter_id: null, lab: { k: "mistakes" }, questions: shuffle(mistakes(inSec)), feedback: true });
  };
  document.getElementById("btn-flagged").onclick = () => {
    startQuiz({ mode: "mistakes", chapter_id: null, lab: { k: "flagged" }, questions: shuffle(flagged(inSec)), feedback: true });
  };
  document.getElementById("btn-history").onclick = () => go("history");
  offlinePanel().then(html => {
    const slot = document.getElementById("offline-slot");
    if (!slot || !html) return;
    slot.innerHTML = html;
    const dl = document.getElementById("btn-off-dl"), rm = document.getElementById("btn-off-rm");
    if (dl) dl.onclick = () => downloadOffline(dl);
    const rc = document.getElementById("btn-reconnect");
    if (rc) rc.onclick = () => { state.reconnect = true; renderLogin("login"); };
    const au = document.getElementById("btn-auto");
    if (au) au.onclick = () => toggleAutonomous(au);
    if (rm) rm.onclick = async () => {
      if (!confirm(t("off.removeConfirm"))) return;
      await state.store.clearOffline(); books().offlineForget(); await unregisterSW(); toast(t("off.removed"), "info"); renderHome();
    };
  });
}

// ------------------------------------------------------------------ quiz
/* Libellé d'un quiz, reconstruit à partir d'une description sérialisable (pour pouvoir le sauvegarder). */
function labelOf(lab) {
  if (!lab) return "";
  switch (lab.k) {
    case "test": return t("mode.test", { name: chTitle(chById(lab.id)) });
    case "chapter": return `${chLabel(lab.id)} · ${chTitle(chById(lab.id))}`;
    case "mistakesCh": return t("mode.mistakesCh", { n: chLabel(lab.id) });
    case "domain": return lab.d >= 1000 ? `${t("domain." + lab.d)} · ${getLang() === "fr" ? "tous les thèmes" : "all topics"}` : t("mode.domain", { d: dNum(lab.d), name: t("domain." + lab.d) });
    case "exam": return t("mode.exam", { n: lab.n });
    case "express": return t("mode.express", { n: lab.n });
    case "mistakes": return t("mode.mistakes");
    case "flagged": return t("mode.flagged");
    case "errorsOf": return t("mode.errorsOf", { label: labelOf(lab.of) });
    default: return "";
  }
}

// ---- Quiz sauvegardés (reprise plus tard) : dans Supabase (table saved_quizzes), donc sur tous les
// appareils du compte ; en mode local, dans le navigateur. state.saved en garde une copie en mémoire.
const SAVE_MAX = 10;
const loadSaved = () => state.saved || [];
async function refreshSaved() {
  try { state.saved = (await state.store.listSaved()).slice(0, 20); state.savedErr = null; }
  catch (e) { console.error(e); state.saved = []; state.savedErr = e; }
}
function dropSaved(id) {
  if (!id) return Promise.resolve();
  state.saved = loadSaved().filter(x => x.id !== id);
  return state.store.deleteSaved(id).catch(e => console.error(e));
}
let saveTimer = null, savePending = null;
async function pushSaved(entry) {
  savePending = null;
  try {
    await state.store.putSaved(entry);
    // Au-delà de SAVE_MAX, on supprime les plus anciennes.
    loadSaved().slice(SAVE_MAX).forEach(x => dropSaved(x.id));
    return true;
  } catch (e) { console.error(e); return false; }
}
function flushSave() { clearTimeout(saveTimer); if (savePending) pushSaved(savePending); }
async function saveQuiz(silent = false) {
  const z = state.quiz; if (!z) return;
  if (!z.saveId) z.saveId = "q" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const entry = {
    id: z.saveId, savedAt: Date.now(), mode: z.mode, chapter_id: z.chapter_id, lab: z.lab, feedback: !!z.feedback,
    timed: z.timed || 0, elapsed: quizElapsed(z), i: z.i,
    qids: z.questions.map(q => q.id), picks: z.picks, checked: z.checked,
    section: secOf(z.questions[0].chapter_id),
  };
  state.saved = [entry, ...loadSaved().filter(x => x.id !== entry.id)];
  if (silent) {  // sauvegarde automatique : regroupée (au plus une écriture toutes les 1,5 s)
    savePending = entry; clearTimeout(saveTimer); saveTimer = setTimeout(flushSave, 1500);
    return;
  }
  clearTimeout(saveTimer);
  const ok = await pushSaved(entry);
  toast(ok ? t("save.done") : t("save.fail"), ok ? "info" : "err");
}
// Après une première sauvegarde manuelle, chaque réponse met à jour la sauvegarde automatiquement.
const autoSave = () => { if (state.quiz && state.quiz.saveId) saveQuiz(true); };
function resumeQuiz(id) {
  const e = loadSaved().find(x => x.id === id); if (!e) return;
  const byId = new Map(state.questions.map(q => [q.id, q]));
  const keep = e.qids.map((qid, k) => [byId.get(qid), k]).filter(([q]) => q);
  if (!keep.length) { dropSaved(id); return toast(t("quiz.none"), "warn"); }
  startQuiz({ mode: e.mode, chapter_id: e.chapter_id, lab: e.lab, feedback: e.feedback, timed: e.timed || undefined,
    questions: keep.map(([q]) => q) }, {
    saveId: e.id, i: Math.min(e.i, keep.length - 1), elapsed: e.elapsed || 0,
    picks: keep.map(([, k]) => e.picks[k] || []), checked: keep.map(([, k]) => !!e.checked[k]),
  });
}

function startQuiz(opts, resume = null) {
  if (!opts.questions.length) return toast(t("quiz.none"), "warn");
  const lab = opts.lab;
  state.quiz = { ...opts, saveId: undefined, label: () => labelOf(lab), i: 0, peek: false, picks: opts.questions.map(() => []), checked: opts.questions.map(() => false), startedAt: Date.now(), elapsed: 0 };
  if (resume) Object.assign(state.quiz, resume, { startedAt: Date.now() - (resume.elapsed || 0) * 1000 });
  stopTimer();
  state.timer = setInterval(() => {
    const q = state.quiz; if (!q) return stopTimer();
    if (q.pausedAt) return;                       // chrono en pause : le temps ne passe plus
    q.elapsed = quizElapsed(q);
    const el = document.getElementById("timer");
    if (!el) return;
    if (q.timed) {
      const left = Math.max(0, q.timed - q.elapsed);
      el.textContent = fmtTime(left);
      el.classList.toggle("danger", left < 300);
      if (left === 0) { toast(t("quiz.timeUp"), "warn"); finishQuiz(); }
    } else el.textContent = fmtTime(q.elapsed);
  }, 1000);
  go("quiz");
}

/** Temps passé sur la série, sans les pauses. */
const quizElapsed = z => Math.floor(((z.pausedAt || Date.now()) - z.startedAt) / 1000);
/** Met le chrono en pause (on = true) ou le relance ; met à jour son affichage. */
function quizPause(on) {
  const z = state.quiz; if (!z) return;
  if (on && !z.pausedAt) z.pausedAt = Date.now();
  else if (!on && z.pausedAt) { z.startedAt += Date.now() - z.pausedAt; z.pausedAt = null; }
  z.elapsed = quizElapsed(z);
  const el = document.getElementById("timer");
  if (el) {
    el.classList.toggle("paused", !!z.pausedAt);
    el.textContent = (z.pausedAt ? "⏸ " : "") + (z.timed ? fmtTime(Math.max(0, z.timed - z.elapsed)) : fmtTime(z.elapsed));
    el.title = t(z.pausedAt ? "quiz.timerResume" : "quiz.timerPause");
  }
}

function renderQuiz() {
  if (!state.quiz || !state.quiz.express) stopSpeak();   // en express, la voix continue d'une mise à jour de l'écran à l'autre
  state.view = "quiz";
  const z = state.quiz;
  const q = z.questions[z.i];
  // "peek" = afficher temporairement l'autre langue pour cette question
  const showLang = z.peek ? (getLang() === "fr" ? "en" : "fr") : getLang();
  const txt = qText(q, showLang);
  const picks = z.picks[z.i];
  const checked = z.checked[z.i];
  const answered = z.picks.filter(p => p.length).length;
  const isOk = checked && sameSet(picks, q.correct);
  const canPeek = canPeekQ(q);
  const peekLabel = showLang === "fr" ? t("quiz.original") : t("quiz.translated");

  const opts = txt.options.map((o, idx) => {
    const L = letter(idx);
    const sel = picks.includes(L);
    let cls = sel ? "selected" : "";
    if (checked) {
      if (q.correct.includes(L)) cls += " correct";
      else if (sel) cls += " wrong";
    }
    return `<li><button class="opt ${cls}" data-letter="${L}" ${checked ? "disabled" : ""} role="${q.multi ? "checkbox" : "radio"}" aria-checked="${sel}">
      <span class="opt-key mono">${L}</span><span class="opt-txt">${isRich(o) ? richHtml(o, txt.lang) : esc(o)}</span>
      <span class="opt-mark mono">${checked ? (q.correct.includes(L) ? "✓" : sel ? "✗" : "") : ""}</span></button></li>`;
  }).join("");

  const isLast = z.i === z.questions.length - 1;
  let mainBtn;
  if (z.feedback && !checked) mainBtn = `<button class="btn btn-primary" id="btn-check" ${picks.length ? "" : "disabled"}>${esc(t("quiz.check"))}</button>`;
  else if (isLast) mainBtn = `<button class="btn btn-primary" id="btn-finish">${esc(t("quiz.finish"))}</button>`;
  else mainBtn = `<button class="btn btn-primary" id="btn-next">${esc(t("quiz.next"))}</button>`;

  app.innerHTML = `
  <section class="quiz">
    <div class="quiz-head">
      <div>
        <p class="mono kicker">${esc(z.label())}</p>
        <p class="mono q-count">Q ${pad(z.i + 1)}<span class="muted">/${pad(z.questions.length)}</span>
          <span class="muted"> · ${chLabel(q.chapter_id)} #${q.number}</span></p>
      </div>
      <div class="quiz-head-right">
        <button type="button" id="timer" class="timer mono ${z.pausedAt ? "paused" : ""}" title="${esc(t(z.pausedAt ? "quiz.timerResume" : "quiz.timerPause"))}">${z.pausedAt ? "⏸ " : ""}${z.timed ? fmtTime(Math.max(0, z.timed - z.elapsed)) : fmtTime(z.elapsed)}</button>
        ${z.feedback && canSpeak ? `<button class="btn btn-ghost btn-sm btn-express ${z.express ? "on" : ""}" id="btn-express" title="${esc(t("xp.onTitle"))}">${esc(z.express ? t("xp.pause") : z.xpPaused ? t("xp.resume") : t("xp.on"))}</button>` : ""}
        <button class="btn btn-ghost btn-sm" id="btn-save" title="${esc(t("save.title"))}">💾 ${esc(t("save.btn"))}</button>
        <button class="btn btn-ghost btn-sm" id="btn-quit">${esc(t("quiz.quit"))}</button>
      </div>
    </div>
    <div class="progress"><span style="width:${pct(z.i + (checked ? 1 : 0), z.questions.length)}%"></span></div>

    <article class="panel question-panel" lang="${txt.lang}">
      <div class="q-top">
        <p class="q-chapter mono muted">${esc(chTitle(chById(q.chapter_id)))}${qSource(q) ? `<br><span class="q-src">📌 ${esc(qSource(q))}</span>` : ""}</p>
        <div class="q-tools">${speakBtn(q, txt.lang, "all", checked)}${flagBtn(q)}
        ${canPeek ? `<button class="btn btn-ghost btn-xs" id="btn-peek" lang="${getLang()}">${esc(peekLabel)}</button>` : ""}</div>
      </div>
      ${txt.scenario ? `<div class="scenario"><p class="mono kicker">${esc(t("quiz.scenario"))}</p><p>${esc(txt.scenario)}</p></div>` : ""}
      ${richOr(txt.question, txt.lang, "h2", "q-text")}
      ${getLang() === "fr" && !z.peek && !hasFr(q) ? `<p class="hint mono">${esc(t("quiz.untranslated"))}</p>` : ""}
      ${q.multi ? `<p class="hint mono">${esc(t("quiz.multi"))}</p>` : ""}
      <ol class="opts">${opts}</ol>
      ${checked ? `
      <div class="explain ${isOk ? "ok" : "ko"}">
        <div class="verdict-row"><p class="mono verdict">${esc(isOk ? t("quiz.granted") : t("quiz.denied", { a: q.correct.join(", ") }))}</p><div class="speak-row">${speakBtn(q, txt.lang, "answer")}</div></div>
        ${richOr(txt.explanation, txt.lang)}
      </div>` : ""}
      ${z.express ? `<div class="xp-bar ${z.xpView && z.xpView[2] ? "hurry" : ""}" id="xp-bar"><span class="xp-fill" id="xp-fill" style="width:${z.xpView && z.xpView[1] != null ? z.xpView[1] * 100 : 0}%"></span><span id="xp-txt">${esc(z.xpView ? z.xpView[0] : "")}</span></div>` : ""}
    </article>

    <div class="quiz-nav">
      <button class="btn btn-ghost" id="btn-prev" ${z.i === 0 ? "disabled" : ""}>${esc(t("quiz.prev"))}</button>
      <span class="muted mono small">${esc(t("quiz.answered", { a: answered, n: z.questions.length }))}</span>
      <div class="row">
        ${!z.feedback && !isLast ? `<button class="btn btn-ghost" id="btn-finish-early">${esc(t("quiz.finish"))}</button>` : ""}
        ${mainBtn}
      </div>
    </div>
    ${!z.feedback ? `<nav class="qmap" aria-label="${esc(t("quiz.nav"))}">${z.questions.map((_, k) =>
      `<button class="qdot ${k === z.i ? "cur" : ""} ${z.picks[k].length ? "done" : ""}" data-goto="${k}">${k + 1}</button>`).join("")}</nav>` : ""}
  </section>`;

  fillExamImages(app);
  app.querySelectorAll(".opt").forEach(b => b.onclick = () => toggle(b.dataset.letter));
  bindSpeak([q]);
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on("btn-check", check);
  on("btn-next", () => move(1));
  on("btn-prev", () => move(-1));
  on("btn-peek", () => { z.peek = !z.peek; renderQuiz(); });
  bindFlags();
  on("btn-finish", () => {
    const left = z.questions.length - answered;
    if (!z.feedback && left > 0 && !confirm(t("quiz.unanswered", { n: left }))) return;
    finishQuiz();
  });
  on("btn-finish-early", () => { if (confirm(t("quiz.finishEarly", { n: z.questions.length - answered }))) finishQuiz(); });
  on("btn-save", () => saveQuiz());
  on("btn-express", toggleExpress);
  on("timer", () => quizPause(!z.pausedAt));
  on("btn-quit", () => go(""));
  app.querySelectorAll("[data-goto]").forEach(b => b.onclick = () => { z.i = +b.dataset.goto; z.peek = false; renderQuiz(); });
  if (z.express) xpDrive();
}

function toggle(L) {
  const z = state.quiz; if (!z || z.checked[z.i]) return;
  const q = z.questions[z.i];
  if (letter(q.options.length - 1) < L) return;
  let p = z.picks[z.i];
  if (q.multi) p = p.includes(L) ? p.filter(x => x !== L) : [...p, L];
  else p = p[0] === L ? [] : [L];
  z.picks[z.i] = p;
  if (z.express && !q.multi && p.length) z.checked[z.i] = true;   // express : un choix unique vaut validation
  autoSave();
  renderQuiz();
}
function check() {
  const z = state.quiz; if (!z.picks[z.i].length) return;
  z.checked[z.i] = true; autoSave(); renderQuiz();
}
function move(d) {
  const z = state.quiz;
  z.i = Math.min(z.questions.length - 1, Math.max(0, z.i + d));
  z.peek = false;
  autoSave();
  renderQuiz();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------- Mode express ----------
 * Pour chaque question : la voix annonce le numéro, lit la question et les propositions une par une, les relit une
 * deuxième fois, puis laisse 30 secondes. Une réponse (ou la fin du délai) valide la question ; la voix dit si c'est
 * juste, lit la bonne réponse et l'explication, et la question suivante arrive 4 secondes plus tard. */
const xpWait = () => xpSettings().wait, xpNext = () => xpSettings().next;   // Paramètres > Mode express
const XP_SAY = {
  fr: { q: "Question {n}.", multi: "Plusieurs réponses sont attendues.", again: "Je relis la question.", go: "Vous avez {s} secondes.",
        timeUp: "Temps écoulé.", none: "Pas de réponse.", ok: "Exact !", ko: "Mauvaise réponse.", end: "Fin de la série." },
  en: { q: "Question {n}.", multi: "More than one answer is expected.", again: "Once again.", go: "You have {s} seconds.",
        timeUp: "Time is up.", none: "No answer.", ok: "That's right!", ko: "Incorrect.", end: "End of the set." },
};
let xpTok = 0, xpTimers = [], xpLock = null;
function xpClear() { xpTok++; xpTimers.forEach(id => { clearTimeout(id); clearInterval(id); }); xpTimers = []; }
function xpAwake(on) {   // écran allumé pendant la série (appli : AndroidMedia.screen ; navigateur : Wake Lock)
  try { if (window.AndroidMedia && window.AndroidMedia.screen) window.AndroidMedia.screen(!!on); } catch { /* */ }
  try {
    if (on && !xpLock && navigator.wakeLock) navigator.wakeLock.request("screen").then(l => { xpLock = l; }).catch(() => {});
    else if (!on && xpLock) { xpLock.release().catch(() => {}); xpLock = null; }
  } catch { /* */ }
}
function xpStop() { xpClear(); xpAwake(false); if (state.quiz) { state.quiz.xp = null; state.quiz.xpView = null; } }
const xpAlive = (z, tok) => tok === xpTok && state.quiz === z && z.express && state.view === "quiz";
function xpShow(z, msg, frac = null, hurry = false) {
  z.xpView = [msg, frac, hurry];
  const b = document.getElementById("xp-bar"), f = document.getElementById("xp-fill"), x = document.getElementById("xp-txt");
  if (x) x.textContent = msg;
  if (f) f.style.width = (frac == null ? 0 : frac * 100) + "%";
  if (b) b.classList.toggle("hurry", !!hurry);
}
/** Lit les morceaux l'un après l'autre (petite pause entre deux), phrase lue surlignée, puis appelle then.
 *  Un morceau est un texte ou une phrase de qSayItems (surlignée à l'écran). */
function xpSay(z, tok, parts, lang, then) {
  const list = parts.filter(Boolean);
  let k = 0;
  const next = () => {
    if (!xpAlive(z, tok)) return;
    if (k >= list.length) { qHL(null); return then(); }
    const p = list[k++];
    qHL(typeof p === "string" ? null : p);
    speakText(typeof p === "string" ? p : p.txt, lang, 1, () => { if (xpAlive(z, tok)) xpTimers.push(setTimeout(next, 300)); });
  };
  next();
}
function toggleExpress() {
  const z = state.quiz; if (!z) return;
  z.express = !z.express;
  // « Pause express » arrête la voix et le chrono ; « Reprendre » relance les deux
  if (!z.express) { xpStop(); stopSpeak(); z.xpPaused = true; quizPause(true); }
  else { z.xpPaused = false; quizPause(false); }
  renderQuiz();
}
function xpDrive() {
  const z = state.quiz; if (!z || !z.express) return;
  if (!canSpeak) { z.express = false; toast(t("xp.noVoice"), "warn"); return renderQuiz(); }
  const checked = z.checked[z.i];
  const running = z.xp && z.xp.i === z.i && (checked ? ["answer", "next"] : ["ask", "wait"]).includes(z.xp.phase);
  if (running) return;                      // simple mise à jour de l'écran : la séquence en cours continue
  xpClear(); stopSpeak(); xpAwake(true);
  const tok = xpTok, q = z.questions[z.i];
  const lang = (z.peek ? (getLang() === "fr" ? "en" : "fr") : getLang()) === "fr" ? "fr" : "en";
  const S = XP_SAY[lang];
  z.xp = { i: z.i, phase: checked ? "answer" : "ask" };

  if (!checked) {
    const root = app.querySelector(".question-panel") || app;
    const once = [...qSayItems(root, q, lang, ["scen", "q"]), q.multi ? S.multi : "", ...qSayItems(root, q, lang, ["opts"])];
    xpShow(z, t("xp.reading"));
    xpSay(z, tok, [S.q.replace("{n}", z.i + 1), ...once, S.again, ...once, S.go.replace("{s}", xpWait())], lang, () => {
      z.xp.phase = "wait";
      const W = xpWait(), end = Date.now() + W * 1000;
      const tick = () => {
        if (!xpAlive(z, tok)) return;
        const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
        xpShow(z, t("xp.left", { s: left }), left / W, left <= Math.min(10, W / 3));
        if (left <= 0) { xpClear(); z.checked[z.i] = true; autoSave(); renderQuiz(); }   // validation de ce qui est coché
      };
      xpTimers.push(setInterval(tick, 250)); tick();
    });
    return;
  }

  const picks = z.picks[z.i], ok = sameSet(picks, q.correct);
  const verdict = !picks.length ? `${S.timeUp} ${S.none}` : ok ? S.ok : S.ko;
  xpShow(z, t("xp.answer"));
  xpSay(z, tok, [verdict, ...qSayItems(app.querySelector(".question-panel") || app, q, lang, ["head", "correct", "exp"])], lang, () => {
    z.xp.phase = "next";
    const last = z.i === z.questions.length - 1;
    if (last) return xpSay(z, tok, [S.end], lang, () => { xpAwake(false); finishQuiz(); });
    const N = xpNext(); let n = N;
    const tick = () => {
      if (!xpAlive(z, tok)) return;
      if (n <= 0) { xpClear(); move(1); return; }
      xpShow(z, t("xp.next", { s: n }), n / N); n--;
    };
    xpTimers.push(setInterval(tick, 1000)); tick();
  });
}

async function finishQuiz() {
  const z = state.quiz; if (!z) return;
  stopTimer();
  const details = z.questions.map((q, k) => ({ q, picks: z.picks[k], ok: sameSet(z.picks[k], q.correct) }));
  const correct = details.filter(d => d.ok).length;
  const duration = quizElapsed(z);
  state.lastResult = { label: z.label, mode: z.mode, chapter_id: z.chapter_id, details, correct, total: details.length, duration, saved: false, opts: z };
  state.quiz = null;
  clearTimeout(saveTimer); savePending = null;
  await dropSaved(z.saveId);  // quiz terminé : la sauvegarde de reprise n'a plus lieu d'être
  // On n'enregistre que les questions répondues (sauf examen : toutes comptent).
  const toSave = details.filter(d => z.mode === "exam" || d.picks.length);
  try {
    await state.store.saveAttempt(
      { mode: z.mode, chapter_id: z.chapter_id, total: details.length, correct, duration_s: duration },
      toSave.map(d => ({ question_id: d.q.id, selected: d.picks, is_correct: d.ok })));
    state.lastResult.saved = true;
    await refreshProgress();
  } catch (e) { console.error(e); toast(t("quiz.notSaved") + e.message, "err"); }
  go("results");
}

// ------------------------------------------------------------------ results
function renderResults() {
  state.view = "results";
  const r = state.lastResult;
  const score = pct(r.correct, r.total);
  const cc = r.details.length ? customCert(secOf(r.details[0].q.chapter_id)) : null;   // certification ajoutée : sa note de réussite
  const pass = score >= (cc ? cc.pass_pct : PASS);
  const wrong = r.details.filter(d => !d.ok);
  const rows = r.details.map((d, k) => {
    const txt = qText(d.q);
    return `
    <details class="review ${d.ok ? "ok" : "ko"}" ${d.ok ? "" : "open"} lang="${txt.lang}">
      <summary><span class="mono">${d.ok ? "✓" : "✗"} ${pad(k + 1)}</span> <span class="muted mono">${chLabel(d.q.chapter_id)}#${d.q.number}</span> ${esc(richPlain(txt.question, txt.lang).slice(0, 110))}${richPlain(txt.question, txt.lang).length > 110 ? "…" : ""}</summary>
      ${txt.scenario ? `<p class="muted small">${esc(txt.scenario)}</p>` : ""}
      ${richOr(txt.question, txt.lang, "p", "q-text-sm")}
      <ol class="opts opts-sm">${txt.options.map((o, i) => {
        const L = letter(i); const c = d.q.correct.includes(L); const s = d.picks.includes(L);
        return `<li class="${c ? "correct" : s ? "wrong" : ""}"><span class="opt-key mono">${L}</span> ${isRich(o) ? richHtml(o, txt.lang) : esc(o)} ${s ? `<span class="mono muted">${esc(t("res.yourChoice"))}</span>` : ""}</li>`;
      }).join("")}</ol>
      ${isRich(txt.explanation) ? `${d.picks.length ? "" : `<p class="muted"><em>${esc(t("res.noAnswer"))}</em></p>`}<div class="rich muted">${richHtml(txt.explanation, txt.lang)}</div>`
        : `<p class="muted">${d.picks.length ? "" : `<em>${esc(t("res.noAnswer"))}</em> `}${esc(txt.explanation)}</p>`}
      <div class="review-tools">${speakBtn(d.q, txt.lang, "all")} ${speakBtn(d.q, txt.lang, "answer")} ${flagBtn(d.q)}</div>
    </details>`;
  }).join("");

  app.innerHTML = `
  <section class="results">
    <div class="panel score-panel ${pass ? "pass" : "fail"}">
      <p class="mono kicker">${esc(r.label())}</p>
      <h1 class="glitch" data-text="${pass ? "ACCESS GRANTED" : "ACCESS DENIED"}">${pass ? "ACCESS GRANTED" : "ACCESS DENIED"}</h1>
      <div class="ring" style="--p:${score}"><span class="mono">${score}%</span></div>
      <p class="mono">${esc(t("res.stats", { c: r.correct, t: r.total, time: fmtTime(r.duration), p: cc ? cc.pass_pct : PASS }))}</p>
      <p class="muted small mono">${esc(r.saved ? t("res.saved") : t("res.notSaved"))}</p>
      <div class="row center">
        <button class="btn btn-primary" id="btn-retry">${esc(t("res.retry"))}</button>
        ${wrong.length ? `<button class="btn btn-danger" id="btn-retry-wrong">${esc(t("res.retryWrong", { n: wrong.length }))}</button>` : ""}
        <button class="btn btn-ghost" id="btn-home">${esc(t("res.home"))}</button>
      </div>
    </div>
    <h2 class="mono section-title">${esc(t("res.detail"))}</h2>
    ${rows}
  </section>`;
  bindSpeak(r.details.map(d => d.q));
  bindFlags();
  fillExamImages(app);
  document.getElementById("btn-home").onclick = () => go("");
  document.getElementById("btn-retry").onclick = () => startQuiz({ ...r.opts, questions: r.mode === "chapter" ? r.opts.questions : shuffle(r.opts.questions) });
  const rw = document.getElementById("btn-retry-wrong");
  if (rw) rw.onclick = () => startQuiz({ mode: "mistakes", chapter_id: r.chapter_id, lab: { k: "errorsOf", of: r.opts.lab }, questions: shuffle(wrong.map(d => d.q)), feedback: true });
}

// ------------------------------------------------------------------ history
let histArch = false;   // historique : certifications archivées affichées à la demande
function renderHistory() {
  state.view = "history";
  const aSec = a => (a.chapter_id ? secOf(a.chapter_id) : (state.attSec && state.attSec.get(a.id)) || null);
  const nArch = state.attempts.filter(a => aSec(a) && isArchived(aSec(a))).length + state.chapters.filter(c => isArchived(secOf(c.id))).length;
  const keep = sec => histArch || !sec || !isArchived(sec);
  const rows = state.attempts.filter(a => keep(aSec(a))).map(a => {
    const s = pct(a.correct, a.total);
    return `<tr><td class="mono">${fmtDate(a.created_at)}</td><td>${esc(t("type." + a.mode))}${a.chapter_id ? ` · ${chLabel(a.chapter_id)}` : ""}</td>
      <td class="mono">${a.correct}/${a.total}</td><td class="mono ${s >= PASS ? "accent" : "danger"}">${s}%</td><td class="mono">${fmtTime(a.duration_s || 0)}</td></tr>`;
  }).join("");
  const chRows = state.chapters.filter(c => keep(secOf(c.id))).map(c => {
    const s = chapterStats(c.id);
    return `<tr><td class="mono">${chLabel(c.id)}</td><td>${esc(chTitle(c))}</td><td class="mono">${s.seen}/${s.total}</td>
      <td class="mono">${s.seen ? pct(s.ok, s.seen) + "%" : "–"}</td><td class="mono">${s.best >= 0 ? s.best + "%" : "–"}</td></tr>`;
  }).join("");
  app.innerHTML = `
  <section>
    <div class="row between"><h1 class="mono">${esc(t("hist.title"))}</h1><button class="btn btn-ghost" id="btn-home">${esc(t("hist.back"))}</button></div>
    <h2 class="mono section-title">${esc(t("hist.byChapter"))}</h2>
    <div class="table-wrap"><table><thead><tr><th>#</th><th>${esc(t("hist.colChapter"))}</th><th>${esc(t("hist.colSeen"))}</th><th>${esc(t("hist.colRate"))}</th><th>${esc(t("hist.colBest"))}</th></tr></thead><tbody>${chRows}</tbody></table></div>
    <h2 class="mono section-title">${esc(t("hist.sessions"))}</h2>
    ${rows ? `<div class="table-wrap"><table><thead><tr><th>${esc(t("hist.colDate"))}</th><th>${esc(t("hist.colType"))}</th><th>${esc(t("hist.colScore"))}</th><th>%</th><th>${esc(t("hist.colTime"))}</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="muted">${esc(t("hist.none"))}</p>`}
    ${nArch ? `<p><button class="btn btn-ghost btn-sm" id="btn-hist-arch">🗄️ ${esc(getLang() === "fr" ? (histArch ? "Masquer les certifications archivées" : "Afficher aussi les certifications archivées") : (histArch ? "Hide archived certifications" : "Also show archived certifications"))}</button></p>` : ""}
    <p class="reset-zone"><button class="btn btn-danger btn-sm" id="btn-reset">${esc(t("hist.reset"))}</button></p>
  </section>`;
  document.getElementById("btn-home").onclick = () => go("");
  const ha = document.getElementById("btn-hist-arch");
  if (ha) ha.onclick = () => { histArch = !histArch; renderHistory(); };
  document.getElementById("btn-reset").onclick = async () => {
    if (!confirm(t("hist.resetConfirm"))) return;
    try { await state.store.resetProgress(); await refreshProgress(); toast(t("hist.resetDone"), "ok"); renderHistory(); }
    catch (e) { toast(e.message, "err"); }
  };
}

// ------------------------------------------------------------------ keyboard
function onKey(e) {
  if (!state.quiz || location.hash !== "#/quiz") return;
  if (e.target.matches("input, select, textarea") || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toUpperCase();
  if (/^[A-K]$/.test(k)) { e.preventDefault(); toggle(k); return; }
  if (k === "M") { e.preventDefault(); toggleFlag(state.quiz.questions[state.quiz.i].id); return; }
  if (e.key === "Enter") {
    e.preventDefault();
    const btn = document.getElementById("btn-check") || document.getElementById("btn-next") || document.getElementById("btn-finish");
    if (btn && !btn.disabled) btn.click();
  }
  if (e.key === "ArrowRight") { const b = document.getElementById("btn-next"); if (b) b.click(); }
  if (e.key === "ArrowLeft") { const b = document.getElementById("btn-prev"); if (b && !b.disabled) b.click(); }
}

boot();
