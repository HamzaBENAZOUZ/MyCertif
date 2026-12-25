// Examens blancs chargés depuis des fichiers chiffrés (MAAREK, BONSO pour AWS SAA-C03).
// Supabase ne garde que le squelette des questions (chapitre, numéro, bonnes réponses) et, dans « scenario »,
// la clé de déchiffrement « mcx:<clé> », lisible seulement par un compte connecté.
// Le texte (énoncé, propositions, explication, en anglais et en français) et les images sont dans
// exams-data/ sur le site, chiffrés en AES-GCM : le dépôt public ne contient rien de lisible.
// Le texte déchiffré suit la copie hors ligne habituelle ; les fichiers chiffrés restent dans le cache du navigateur.

const SITE = "https://hamzabenazouz.github.io/MyCertif/";
const CACHE = "mycertif-exams-v1";
const KEY_PREFIX = "mcx:";
let keyP = null, keyRaw = null;
const imgUrls = new Map();

// Même adresse que le site (web, APK, Windows) ; ailleurs (tests locaux), le site en ligne.
// Site servi depuis GitHub Pages ou Cloudflare Pages (*.pages.dev) : exams-data/ est à côté
const sameSite = () => (location.origin + location.pathname).startsWith(SITE) || location.hostname.endsWith(".pages.dev");
const base = () => sameSite() ? new URL("exams-data/", document.baseURI).href : SITE + "exams-data/";

// Copie de secours : les mêmes fichiers servis directement par GitHub (utile si le site n'est pas encore déployé).
const RAW = "https://raw.githubusercontent.com/HamzaBENAZOUZ/MyCertif/main/exams-data/";

async function getBuf(path) {
  const url = base() + path;
  let cache = null;
  try { cache = await caches.open(CACHE); const hit = await cache.match(url); if (hit) return await hit.arrayBuffer(); } catch { cache = null; }
  let res = null;
  for (const u of [url, RAW + path]) {
    try { res = await fetch(u, { cache: "no-cache" }); } catch { res = null; }
    if (res && res.ok) break;
  }
  if (!res || !res.ok) throw new Error("exam-data " + path + " " + (res && res.status));
  if (cache) cache.put(url, res.clone()).catch(() => {});
  return res.arrayBuffer();
}

function setKey(raw) {
  if (raw === keyRaw && keyP) return keyP;
  keyRaw = raw;
  const bytes = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
  keyP = crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["decrypt"]);
  return keyP;
}

async function decrypt(buf) {
  const key = await keyP;
  const data = new Uint8Array(buf);
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12) }, key, data.slice(12));
}

async function gunzipText(buf) {
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(s).text();
}

/** Complète les questions dont « scenario » porte la clé : texte EN/FR, domaine, source. Sans réseau ni cache, elles restent telles quelles. */
export async function hydrateExams(questions) {
  if (!(globalThis.crypto && crypto.subtle) || typeof DecompressionStream === "undefined") return questions;
  const todo = questions.filter(q => typeof q.scenario === "string" && q.scenario.startsWith(KEY_PREFIX));
  // copie hors ligne déjà déchiffrée : la clé gardée (xk) sert encore aux images
  const k = todo.length ? todo[0].scenario.slice(KEY_PREFIX.length) : (questions.find(q => q.xk) || {}).xk;
  if (!k) return questions;
  setKey(k);
  if (!todo.length) return questions;
  const byCh = new Map();
  for (const q of todo) { if (!byCh.has(q.chapter_id)) byCh.set(q.chapter_id, []); byCh.get(q.chapter_id).push(q); }
  await Promise.all([...byCh].map(async ([ch, qs]) => {
    try {
      const data = JSON.parse(await gunzipText(await decrypt(await getBuf(`${ch}.bin`))));
      for (const q of qs) {
        const x = data[q.number];
        if (!x) continue;
        q.question = x.q; q.options = x.o; q.explanation = x.e;
        // fr: 1 → le texte d'origine est déjà en français (MAAREK) ; sinon qf/of/ef = traduction française (BONSO)
        q.question_fr = x.qf || (x.fr ? x.q : null); q.options_fr = x.of || (x.fr ? x.o : null); q.explanation_fr = x.ef || (x.fr ? x.e : null);
        q.scenario = null; q.scenario_fr = null; q.xk = k;
        q.source = x.s || null; q.source_fr = x.sf || x.s || null;
      }
    } catch (e) { console.warn("examens blancs", ch, e); }
  }));
  // fichier indisponible (site pas encore à jour, hors ligne) : la clé reste dans « scenario » pour réessayer au prochain chargement
  return questions;
}

export const isKeyScenario = s => typeof s === "string" && s.startsWith(KEY_PREFIX);

/** Remplit les <img data-mcimg="nom"> d'un bloc : image déchiffrée puis affichée (URL locale gardée en mémoire). */
export function fillExamImages(root) {
  if (!root || !keyP) return;
  root.querySelectorAll("img[data-mcimg]").forEach(async img => {
    const name = img.dataset.mcimg;
    img.removeAttribute("data-mcimg");
    try {
      if (!imgUrls.has(name)) imgUrls.set(name, getBuf(`img/${name}.bin`).then(decrypt).then(b => URL.createObjectURL(new Blob([b], { type: "image/webp" }))));
      img.src = await imgUrls.get(name);
    } catch { img.alt = "🖼 image indisponible hors ligne"; img.classList.add("rich-img-ko"); }
  });
}

/** Télécharge d'avance toutes les images (pour la révision hors ligne). */
export async function precacheExamImages(names) {
  for (const n of names) { try { await getBuf(`img/${n}.bin`); } catch { /* suivante */ } }
}

const escH = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function inline(s) {
  return escH(s)
    .replace(/\*\*([^*\n][\s\S]*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\bhttps?:\/\/[^\s<>"()]+[^\s<>"().,;:!?]/g, u => `<a href="${u}" target="_blank" rel="noopener">${u.replace(/^https?:\/\//, "")}</a>`);
}

/**
 * Texte enrichi des examens blancs → HTML : paragraphes, **gras**, liens, [[img:nom]] (image chiffrée),
 * blocs ```code``` présentés à part dans un encadré « Code source ». Un texte sans balise reste du texte simple.
 */
export function richHtml(text, lang = "fr") {
  if (text == null) return "";
  const s = String(text);
  if (!/```|\[\[img:|\*\*|\n\n/.test(s)) return `<p>${inline(s)}</p>`;
  const codeT = lang === "fr" ? "Code source" : "Source code";
  const out = [];
  const parts = s.split(/(```[a-z]*\n[\s\S]*?\n```)/);
  for (const part of parts) {
    const m = part.match(/^```([a-z]*)\n([\s\S]*?)\n```$/);
    if (m) {
      out.push(`<div class="code-box"><p class="code-box-t mono">💻 ${codeT}${m[1] ? ` · ${escH(m[1].toUpperCase())}` : ""}</p><pre><code>${escH(m[2])}</code></pre></div>`);
      continue;
    }
    for (const para of part.split(/\n{2,}/)) {
      const p = para.trim();
      if (!p) continue;
      const im = p.match(/^\[\[img:([\w-]+)\]\]$/);
      if (im) { out.push(`<figure class="rich-fig"><img data-mcimg="${escH(im[1])}" alt="" loading="lazy"></figure>`); continue; }
      out.push(`<p>${inline(p).replace(/\[\[img:([\w-]+)\]\]/g, (_, n) => `<img class="rich-inline" data-mcimg="${escH(n)}" alt="">`)}</p>`);
    }
  }
  return out.join("");
}

/** Le même texte, sans balises, pour la voix et les aperçus. */
export function richPlain(text, lang = "fr") {
  if (text == null) return text;
  return String(text)
    .replace(/```[a-z]*\n[\s\S]*?\n```/g, lang === "fr" ? " (code source affiché à l'écran) " : " (source code shown on screen) ")
    .replace(/\[\[img:[\w-]+\]\]/g, "")
    .replace(/\*\*/g, "")
    .replace(/\n{3,}/g, "\n\n").trim();
}

export const isRich = t => typeof t === "string" && /```|\[\[img:|\*\*/.test(t);
