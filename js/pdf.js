// PDF imprimable d'un résumé (un chapitre ou le cours entier), onglet Résumé et lecteur.
// Le document est une page HTML autonome mise en page pour l'impression (A4, couverture, sommaire, titres numérotés,
// tableaux et schémas légendés, encadrés d'examen, quiz + corrigé, en-têtes et numéros de page). Elle est ensuite
// imprimée par le moteur du navigateur : « Enregistrer au format PDF » sur ordinateur, et dans l'appli Android le
// service d'impression du téléphone (pont AndroidPdf → PrintManager, « Enregistrer en PDF »). Texte vectoriel, sélectionnable.

const L = {
  fr: {
    chapter: "Chapitre", course: "Cours complet", toc: "Au programme", tocCourse: "Sommaire du cours", table: "Tableau", fig: "Figure",
    flow: "Schéma", words: "mots", read: "de lecture", sections: "sections", tables: "tableaux", flows: "schémas", qs: "questions",
    quiz: "Testez-vous", quizSub: "Répondez sans regarder le cours, puis vérifiez avec le corrigé à la fin du chapitre.",
    key: "Corrigé", answer: "Réponse", notes: "Notes du chapitre", made: "Édité le", exam: "À retenir pour l'examen",
    expert: "Expert", tip: "Astuce", chapters: "chapitres", page: "Page", of: "sur", brandSub: "Ton coach de certification",
  },
  en: {
    chapter: "Chapter", course: "Full course", toc: "In this chapter", tocCourse: "Course contents", table: "Table", fig: "Figure",
    flow: "Diagram", words: "words", read: "reading", sections: "sections", tables: "tables", flows: "diagrams", qs: "questions",
    quiz: "Test yourself", quizSub: "Answer without looking at the course, then check with the answer key at the end of the chapter.",
    key: "Answer key", answer: "Answer", notes: "Chapter notes", made: "Generated on", exam: "Exam takeaways",
    expert: "Expert", tip: "Tip", chapters: "chapters", page: "Page", of: "of", brandSub: "Your certification coach",
  },
};

const MEDAL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="mg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ed0080"/><stop offset=".55" stop-color="#f4513f"/><stop offset="1" stop-color="#f99d1c"/></linearGradient></defs><rect width="32" height="32" rx="8" fill="#0b0c0e"/><path d="M12.2 19.6 9.6 28l3.6-1.6 2.2 3.1 2-6.9M19.8 19.6l2.6 8.4-3.6-1.6-2.2 3.1-2-6.9" fill="url(#mg)" opacity=".9"/><circle cx="16" cy="13" r="8.6" fill="#0b0c0e" stroke="url(#mg)" stroke-width="2.8"/><path d="M12.2 13.2l2.6 2.6 5-5.2" fill="none" stroke="url(#mg)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// texte d'une règle CSS `content: "…"` (en-têtes de page)
const cssStr = s => '"' + String(s ?? "").replace(/[\\"]/g, "\\$&").replace(/[\n\r]+/g, " ").slice(0, 90) + '"';
const WPM = 220;
const ARROW = /\s*(?:→|⟶|➜|➔|->|=>)\s*/;

/** Image (logo de certification) → data: URL, pour que le document n'ait besoin de rien d'autre. */
export async function toDataUrl(url) {
  if (!url) return "";
  try {
    const r = await fetch(url); if (!r.ok) return "";
    const bl = await r.blob();
    return await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => res(""); fr.readAsDataURL(bl); });
  } catch { return ""; }
}

// grand numéro de chapitre, souligné du dégradé (texte plein : un texte en dégradé s'affiche mal dans certains lecteurs PDF)
const bigNum = (n, cls, mm) => { const w = String(n).length * 58 + 6; return `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" width="${(mm * w / 80).toFixed(1)}mm" height="${mm}mm" viewBox="0 0 ${w} 80" role="img" aria-label="${n}"><text x="0" y="66" font-family="Inter, Segoe UI, Roboto, Arial, sans-serif" font-weight="900" font-size="88" letter-spacing="-3" fill="#ed0080">${n}</text><rect x="4" y="74" width="${w - 10}" height="6" rx="3" fill="url(#pdf-g)"/></svg>`; };
const sg = (l, v) => v === 1 ? l.replace(/aux$/, "au").replace(/s$/, "") : l;   // « 1 tableau », « 1 schéma »
const wordsOf = txt => (String(txt).match(/[\p{L}\p{N}][\p{L}\p{N}'’_.-]*/gu) || []).length;
const fmtMin = (w, lang) => { const m = Math.max(1, Math.round(w / WPM)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };

/* ---------- schémas : les enchaînements « A → B → C » du texte deviennent un diagramme de flux ---------- */
function chainOf(sentence) {
  const s = sentence.trim().replace(/[.;]+$/, "");
  if (!ARROW.test(s)) return null;
  let parts = s.split(ARROW).map(x => x.trim());
  if (parts.length < 3 || parts.some(p => !p)) return null;
  // « Ordre d'évaluation : A → B → C » ou « Scénario → cycle de vie : A → B » : ce qui précède le dernier « : » est la légende
  let label = "", k = -1;
  parts.forEach((p, i) => { if (i < parts.length - 1 && / : /.test(p)) k = i; });
  if (k >= 0) {
    const p = parts[k], at = p.lastIndexOf(" : ");
    label = parts.slice(0, k).concat(p.slice(0, at)).join(" → ").trim();
    parts = [p.slice(at + 3).trim()].concat(parts.slice(k + 1));
  }
  if (parts.length < 3 || parts.length > 9 || parts.some(p => !p || p.length > 110) || parts.join("").length > 520) return null;
  return { label, nodes: parts };
}
function flowHtml(f, num, lab) {
  const nodes = f.nodes.map((n, i) => `<span class="fl-node${i === 0 ? " fl-first" : ""}${i === f.nodes.length - 1 ? " fl-last" : ""}"><b>${i + 1}</b>${esc(n)}</span>`)
    .join(`<span class="fl-arr" aria-hidden="true"><svg viewBox="0 0 24 12"><path d="M0 6h20M15 1l6 5-6 5" fill="none" stroke="url(#pdf-g)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`);
  return `<figure class="pdf-flow"><div class="fl-row${f.nodes.length > 5 ? " wrap" : ""}">${nodes}</div><figcaption><span class="cap-n">${esc(lab)} ${num}</span>${f.label ? " · " + esc(f.label) : ""}</figcaption></figure>`;
}

/** Prépare le HTML d'un chapitre : nettoyage, titres numérotés, tableaux / figures / schémas légendés. */
function shapeChapter(html, n, lang) {
  const t = L[lang];
  const doc = new DOMParser().parseFromString(`<div id="r">${html || ""}</div>`, "text/html");
  const root = doc.getElementById("r");
  root.querySelectorAll("script, style, iframe, object, embed, link, meta, form, input, button, video, audio").forEach(x => x.remove());
  root.querySelectorAll("*").forEach(el => [...el.attributes].forEach(a => { if (/^on/i.test(a.name) || (/^(href|src)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) el.removeAttribute(a.name); }));
  root.querySelectorAll("h1").forEach(h => { const h2 = doc.createElement("h2"); h2.innerHTML = h.innerHTML; h.replaceWith(h2); });

  // titres : les deux niveaux les plus hauts présents sont numérotés n.1, n.1.1 (pas ceux des encadrés)
  const heads = [...root.querySelectorAll("h2, h3, h4")].filter(h => !h.closest(".bk-exam, .bk-tip, blockquote, table"));
  const lv = [...new Set(heads.map(h => +h.tagName[1]))].sort();
  const toc = [];
  let a = 0, b = 0;
  heads.forEach(h => {
    // niveau : celui du numéro écrit (« 1.2 » = sous-section), sinon celui de la balise
    const raw = h.textContent.trim();
    let d = /^\d{1,2}\.\d{1,2}(?:[.)]|\s)/.test(raw) ? 1 : /^\d{1,2}[.)]\s/.test(raw) ? 0 : lv.indexOf(+h.tagName[1]);
    if (d > 1) return;
    const txt = h.textContent.trim();
    // numéro déjà écrit dans le titre (« 1. Les briques… ») : remplacé par la numérotation du document
    const lead = h.firstChild && h.firstChild.nodeType === 3 ? h.firstChild : null;
    const NUM = /^\s*(?:\d{1,2}[.)]|\d{1,2}(?:\.\d{1,2})+[.)]?)\s+(?=\S)/;
    if (lead && NUM.test(lead.nodeValue)) lead.nodeValue = lead.nodeValue.replace(NUM, "");
    if (d === 0) { a++; b = 0; } else { if (!a) a = 1; b++; }
    const num = d === 0 ? `${n}.${a}` : `${n}.${a}.${b}`;
    const id = `s-${n}-${a}${d ? "-" + b : ""}`;
    h.id = id; h.className = (h.className ? h.className + " " : "") + (d === 0 ? "pdf-h1" : "pdf-h2");
    h.insertAdjacentHTML("afterbegin", `<span class="h-num">${num}</span>`);
    toc.push({ d, num, id, txt: h.textContent.replace(num, "").trim() || txt });
  });
  // dernier titre avant un élément (légende des tableaux)
  const headBefore = el => { let x = null; for (const h of heads) { if (h.compareDocumentPosition(el) & 4) x = h; else break; } return x ? x.textContent.replace(/^\s*[\d.]+\s*/, "").trim() : ""; };

  // tableaux : légende numérotée, en-tête répété sur chaque page
  let nt = 0;
  root.querySelectorAll("table").forEach(tb => {
    if (tb.closest("table") !== tb) return;
    nt++;
    if (!tb.tHead) {
      const first = tb.rows[0];
      if (first && [...first.cells].every(c => c.tagName === "TH")) { const th = doc.createElement("thead"); th.appendChild(first); tb.insertBefore(th, tb.firstChild); }
    }
    const cap = tb.querySelector("caption"); const capTxt = cap ? cap.textContent.trim() : headBefore(tb); if (cap) cap.remove();
    const wrap = tb.closest(".bk-table") || tb;
    const fig = doc.createElement("figure"); fig.className = "pdf-tbl";
    const cols = tb.rows[0] ? tb.rows[0].cells.length : 0; if (cols >= 5) fig.classList.add("wide");
    wrap.replaceWith(fig); fig.appendChild(tb);
    fig.insertAdjacentHTML("beforeend", `<figcaption><span class="cap-n">${t.table} ${n}.${nt}</span>${capTxt ? " · " + esc(capTxt) : ""}</figcaption>`);
  });

  // images : figure légendée
  let nf = 0;
  root.querySelectorAll("img").forEach(im => {
    nf++;
    const fig = im.closest("figure") || (() => { const f = doc.createElement("figure"); im.replaceWith(f); f.appendChild(im); return f; })();
    fig.className = "pdf-fig";
    const old = fig.querySelector("figcaption"); const capTxt = (old && old.textContent.trim()) || im.getAttribute("alt") || ""; if (old) old.remove();
    fig.insertAdjacentHTML("beforeend", `<figcaption><span class="cap-n">${t.fig} ${n}.${nf}</span>${capTxt ? " · " + esc(capTxt) : ""}</figcaption>`);
  });

  // schémas de flux
  let ns = 0;
  root.querySelectorAll("p, li").forEach(el => {
    if (el.closest("table, pre, figure") || el.querySelector("p, ul, ol, table, pre, li, figure, img")) return;
    const text = el.textContent.replace(/\s+/g, " ").trim();
    if (!ARROW.test(text) || !/(→|⟶|➜|➔|->|=>)[^→⟶➜➔]*?(→|⟶|➜|➔|->|=>)/.test(text)) return;
    const sents = text.split(/(?<=[.;!?])\s+(?=[^\s])/);
    const found = sents.map(chainOf);
    if (!found.some(Boolean)) return;
    let out = "", plain = [];
    const flush = () => { if (plain.length) { out += `<span class="fl-txt">${esc(plain.join(" "))}</span>`; plain = []; } };
    sents.forEach((s, i) => {
      if (found[i]) { flush(); ns++; out += flowHtml(found[i], `${n}.${ns}`, t.flow); }
      else plain.push(s);
    });
    flush();
    el.innerHTML = out; el.classList.add("has-flow");
  });

  // encadrés : titre visible même sans titre dans le contenu
  root.querySelectorAll(".bk-exam").forEach(x => {
    if (!x.querySelector("h2, h3, h4")) x.insertAdjacentHTML("afterbegin", `<p class="box-lab">${x.classList.contains("bk-expert") ? "🎯 " + t.expert : "★ " + t.exam}</p>`);
  });
  root.querySelectorAll(".bk-tip").forEach(x => { if (!x.querySelector("h2, h3, h4, strong:first-child")) x.insertAdjacentHTML("afterbegin", `<p class="box-lab">💡 ${t.tip}</p>`); });
  // blocs de code : langage affiché
  root.querySelectorAll("pre").forEach(p => {
    const c = p.querySelector("code"); const m = c && /language-(\w+)/.exec(c.className || "");
    if (m && m[1] !== "text") p.setAttribute("data-lang", m[1]);
  });
  root.querySelectorAll("a[href]").forEach(x => { if (!/^https?:/i.test(x.getAttribute("href"))) x.removeAttribute("href"); });

  const words = wordsOf(root.textContent);
  return { html: root.innerHTML, toc, words, tables: nt, flows: ns, figs: nf };
}

function quizHtml(quiz, n, lang) {
  const t = L[lang]; const ok = (quiz || []).filter(q => q && (q[lang] || q.en || q.fr));
  if (!ok.length) return { q: "", k: "" };
  const letters = "ABCDEFGH";
  const Q = ok.map((q, i) => {
    const x = q[lang] || q.en || q.fr;
    return `<li class="qz-q"><p class="qz-t"><span class="qz-n">Q${i + 1}</span>${esc(x.q)}</p>
      <ol class="qz-o">${(x.o || []).map((o, j) => `<li><span class="qz-l">${letters[j]}</span>${esc(o)}</li>`).join("")}</ol></li>`;
  }).join("");
  const K = ok.map((q, i) => {
    const x = q[lang] || q.en || q.fr; const ans = (Array.isArray(q.a) ? q.a : [q.a]).filter(v => v != null).map(v => letters[v] || "?").join(", ");
    return `<li><span class="qz-n">Q${i + 1}</span><span class="qz-a">${ans}</span><span class="qz-e">${esc(x.e || "")}</span></li>`;
  }).join("");
  return {
    q: `<section class="qz"><h2 class="qz-h"><span class="h-num">✎</span>${t.quiz} <small>· ${ok.length} ${t.qs}</small></h2><p class="qz-sub">${t.quizSub}</p><ol class="qz-list">${Q}</ol></section>`,
    k: `<section class="qz-key"><h2 class="qz-h"><span class="h-num">✓</span>${t.key} · ${t.chapter} ${n}</h2><ol class="qz-klist">${K}</ol></section>`,
  };
}

const CSS = `
@page { size: A4; margin: 19mm 16mm 18mm 16mm;
  @top-left { content: var(--hl); }
  @top-right { content: var(--hr); }
  @bottom-left { content: "MyCertif"; font: 700 7.5pt/1 var(--sans); color: #ed0080; letter-spacing: .08em; }
  @bottom-right { content: counter(page) " / " counter(pages); font: 600 8pt/1 var(--sans); color: #6b7280; }
}
@page cover { margin: 0; @top-left { content: none; } @top-right { content: none; } @bottom-left { content: none; } @bottom-right { content: none; } }
:root { --sans: "Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, system-ui, sans-serif; --mono: "JetBrains Mono", "Cascadia Mono", Consolas, "Roboto Mono", ui-monospace, monospace;
  --mag: #ed0080; --org: #f99d1c; --mid: #f4513f; --ink: #111318; --sub: #4b5160; --line: #e3e5ea; --soft: #f6f7f9;
  --grad: linear-gradient(100deg, #ed0080 0%, #f4513f 55%, #f99d1c 100%); }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html { font: 10.4pt/1.58 var(--sans); color: var(--ink); background: #fff; }
body { margin: 0; }
@media screen { body { background: #8b8f98; } .sheet { width: 210mm; margin: 12px auto; background: #fff; padding: 16mm; } .cover { width: 210mm; margin: 12px auto; } }
a { color: inherit; text-decoration: none; }
p { margin: 0 0 .62em; orphans: 3; widows: 3; text-align: justify; hyphens: auto; }
ul, ol { margin: .2em 0 .8em; padding-left: 1.35em; }
li { margin: .18em 0; }
li::marker { color: var(--mid); font-weight: 700; }
strong, b { font-weight: 700; color: #000; }
code { font: .86em/1.4 var(--mono); background: #f3f0f5; color: #9b0057; padding: .05em .32em; border-radius: 4px; }
pre { position: relative; margin: .5em 0 1em; padding: 9px 12px; background: #0f1115; color: #e7e9ee; border-radius: 8px; border-left: 4px solid var(--mag);
  white-space: pre-wrap; overflow-wrap: anywhere; font: 8.4pt/1.5 var(--mono); break-inside: avoid; }
pre code { background: none; color: inherit; padding: 0; font: inherit; }
pre[data-lang]::before { content: attr(data-lang); position: absolute; top: 4px; right: 8px; font: 700 6.5pt var(--sans); text-transform: uppercase; letter-spacing: .1em; color: var(--org); }
blockquote { margin: .8em 0; padding: .5em 1em; border-left: 3px solid var(--org); background: #fff8ef; color: var(--sub); font-style: italic; border-radius: 0 8px 8px 0; }
hr { border: 0; height: 2px; background: var(--grad); opacity: .35; margin: 1.2em 0; }

/* ---------- couverture ---------- */
.cover { page: cover; position: relative; height: 296mm; overflow: hidden; background: #fff; display: flex; flex-direction: column; }
.cv-band { position: relative; height: 112mm; background: #0b0c0e; overflow: hidden; padding: 16mm 18mm 0; color: #fff; }
.cv-band::before { content: ""; position: absolute; inset: auto -30mm -70mm auto; width: 170mm; height: 170mm; border-radius: 50%; background: radial-gradient(circle at 35% 35%, rgba(237,0,128,.55), rgba(244,81,63,.25) 45%, transparent 70%); }
.cv-band::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 3mm; background: var(--grad); }
.cv-grid { position: absolute; inset: 0; background-image: linear-gradient(rgba(255,255,255,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.05) 1px, transparent 1px); background-size: 8mm 8mm; }
.cv-brand { position: relative; display: flex; align-items: center; gap: 4mm; }
.cv-brand svg { width: 14mm; height: 14mm; }
.cv-brand b { font: 800 17pt/1 var(--sans); letter-spacing: .02em; color: #fff; }
.cv-brand small { display: block; font: 500 8pt/1.4 var(--sans); color: #b9bec8; letter-spacing: .12em; text-transform: uppercase; margin-top: 1mm; }
.cv-cert { position: relative; display: flex; align-items: center; gap: 5mm; margin-top: 15mm; }
.cv-cert img { height: 30mm; width: auto; filter: drop-shadow(0 2mm 4mm rgba(0,0,0,.5)); }
.cv-cert p { margin: 0; font: 600 10pt/1.35 var(--sans); color: #d9dce3; text-align: left; letter-spacing: .03em; }
.cv-cert p b { display: block; color: #fff; font-size: 13pt; }
.cv-body { flex: 1; padding: 14mm 18mm 0; position: relative; }
.cv-kick { font: 800 10pt/1 var(--sans); letter-spacing: .32em; text-transform: uppercase; color: var(--mag); margin: 0 0 4mm; }
.cv-num { display: block; margin: 0 0 4mm -1mm; overflow: visible; }
.cv-title { font: 800 25pt/1.12 var(--sans); letter-spacing: -.01em; margin: 0 0 4mm; color: var(--ink); text-align: left; }
.cv-sec { font: 500 11pt/1.4 var(--sans); color: var(--sub); margin: 0 0 8mm; text-align: left; }
.cv-book { font: 600 10.5pt/1.4 var(--sans); color: var(--ink); margin: 0; text-align: left; }
.cv-book span { color: var(--sub); font-weight: 500; }
.cv-stats { display: flex; flex-wrap: wrap; gap: 3mm; margin-top: 9mm; }
.cv-stat { border: 1px solid var(--line); border-radius: 3mm; padding: 3mm 3.6mm; min-width: 24mm; background: var(--soft); }
.cv-stat b { display: block; font: 800 15pt/1.1 var(--sans); color: var(--ink); }
.cv-stat span { font: 600 7.4pt/1.3 var(--sans); color: var(--sub); text-transform: uppercase; letter-spacing: .08em; }
.cv-foot { padding: 0 18mm 13mm; display: flex; justify-content: space-between; align-items: flex-end; font: 500 8pt/1.4 var(--sans); color: #8a8f98; }
.cv-foot .bar { height: 1.4mm; width: 40mm; background: var(--grad); border-radius: 1mm; margin-bottom: 2mm; }

/* ---------- sommaire ---------- */
.toc { break-after: page; }
.toc h2.toc-h { font: 800 19pt/1.2 var(--sans); margin: 2mm 0 1mm; }
.toc .toc-bar { height: 1.2mm; width: 26mm; background: var(--grad); border-radius: 1mm; margin-bottom: 7mm; }
.toc ol { list-style: none; padding: 0; margin: 0; }
.toc li { margin: 0; break-inside: avoid; }
.toc .t1 { display: flex; gap: 4mm; align-items: baseline; padding: 2.6mm 0; border-bottom: 1px solid var(--line); font: 650 11pt/1.35 var(--sans); }
.toc .t1 .tn { font: 800 10pt/1 var(--mono); color: var(--mag); min-width: 13mm; }
.toc .t2 { display: flex; gap: 4mm; padding: .9mm 0 .9mm 17mm; font: 450 9.4pt/1.35 var(--sans); color: var(--sub); }
.toc .t2 .tn { font: 600 8.4pt/1.5 var(--mono); color: #b0567f; min-width: 14mm; }
.toc .tc { display: grid; grid-template-columns: 15mm 1fr; gap: 1mm 3mm; padding: 3mm 0; border-bottom: 1px solid var(--line); break-inside: avoid; }
.toc .tc .tcn { font: 900 18pt/1 var(--sans); color: var(--mag); }
.toc .tc b { font: 700 11pt/1.3 var(--sans); }
.toc .tc small { grid-column: 2; font: 450 8.4pt/1.45 var(--sans); color: var(--sub); }

/* ---------- ouverture de chapitre (cours entier) ---------- */
.ch { break-before: page; }
.ch:first-of-type { break-before: auto; }
.ch-open { position: relative; margin: 0 0 8mm; padding: 9mm 9mm 8mm; border-radius: 4mm; background: #0b0c0e; color: #fff; overflow: hidden; break-inside: avoid; }
.ch-open::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 1.6mm; background: var(--grad); }
.ch-open .k { font: 800 8.5pt/1 var(--sans); letter-spacing: .3em; text-transform: uppercase; color: var(--org); margin: 0 0 2mm; }
.ch-open .nb { float: right; margin-left: 6mm; overflow: visible; }
.ch-open h1 { font: 800 19pt/1.2 var(--sans); margin: 0 0 2mm; text-align: left; }
.ch-open p { color: #b9bec8; margin: 0; font-size: 9pt; text-align: left; }

/* ---------- contenu ---------- */
.content > :first-child { margin-top: 0; }
h2, h3, h4 { break-after: avoid; break-inside: avoid; text-align: left; }
.pdf-h1 { display: flex; align-items: baseline; gap: 3.5mm; font: 800 14.5pt/1.25 var(--sans); margin: 7mm 0 3mm; padding-bottom: 1.6mm; border-bottom: 1.6px solid transparent;
  border-image: var(--grad) 1; }
.pdf-h1 .h-num { flex: none; font: 800 10pt/1 var(--mono); color: #fff; background: var(--grad); padding: 1.3mm 2.2mm; border-radius: 1.6mm; }
.pdf-h2 { display: flex; align-items: baseline; gap: 2.6mm; font: 750 11.6pt/1.3 var(--sans); margin: 5mm 0 2mm; color: #1d2029; }
.pdf-h2 .h-num { flex: none; font: 700 8.8pt/1 var(--mono); color: var(--mag); }
h3:not(.pdf-h1):not(.pdf-h2), h4:not(.pdf-h1):not(.pdf-h2) { font: 750 11pt/1.3 var(--sans); margin: 4mm 0 1.5mm; }

/* tableaux */
figure { margin: 0; }
.pdf-tbl { margin: 3mm 0 5mm; }
.pdf-tbl table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 8.9pt; line-height: 1.42; border: 1px solid var(--line); border-radius: 2.4mm; overflow: hidden; }
.pdf-tbl.wide table { font-size: 7.9pt; }
.pdf-tbl thead { display: table-header-group; }
.pdf-tbl th { background: #16181d; color: #fff; text-align: left; font-weight: 700; padding: 2mm 2.6mm; vertical-align: bottom; border-bottom: 2px solid var(--mag); }
.pdf-tbl th:first-child { border-top-left-radius: 2.2mm; } .pdf-tbl th:last-child { border-top-right-radius: 2.2mm; }
.pdf-tbl th strong, .pdf-tbl th b { color: #fff; }
.pdf-tbl td { padding: 1.7mm 2.6mm; vertical-align: top; border-top: 1px solid var(--line); text-align: left; }
.pdf-tbl td + td, .pdf-tbl th + th { border-left: 1px solid var(--line); }
.pdf-tbl th + th { border-left-color: #2c3039; }
.pdf-tbl tbody tr:nth-child(even) td { background: #faf6f9; }
.pdf-tbl td:first-child { font-weight: 600; }
.pdf-tbl tr { break-inside: avoid; }
.pdf-tbl td p { margin: 0 0 .3em; text-align: left; } .pdf-tbl td ul { margin: 0; padding-left: 1.1em; }
figcaption { margin-top: 1.6mm; font: 500 8pt/1.4 var(--sans); color: var(--sub); text-align: left; }
.cap-n { font-weight: 800; color: var(--mag); letter-spacing: .02em; }
.pdf-fig { margin: 4mm 0; text-align: center; break-inside: avoid; }
.pdf-fig img { max-width: 100%; max-height: 150mm; border-radius: 2mm; border: 1px solid var(--line); }
.pdf-fig figcaption { text-align: center; }

/* schémas de flux */
.has-flow { list-style-position: inside; }
li.has-flow::marker { content: ""; }
.fl-txt { display: block; margin: 0 0 1.5mm; }
.pdf-flow { margin: 2.5mm 0 4mm; padding: 4mm 4mm 2.5mm; border: 1px solid var(--line); border-radius: 3mm; background: linear-gradient(180deg, #fff, #fbf7fa); break-inside: avoid; }
.fl-row { display: flex; flex-wrap: nowrap; align-items: stretch; row-gap: 3mm; }
.fl-row:not(.wrap) .fl-node { flex: 1 1 0; min-width: 0; max-width: 62mm; }
.fl-row.wrap { flex-wrap: wrap; }
.fl-node { position: relative; display: flex; align-items: center; gap: 2mm; max-width: 56mm; padding: 2.2mm 3mm; border-radius: 2.4mm; background: #fff; border: 1.3px solid #e6c6d8;
  font: 600 8.6pt/1.3 var(--sans); color: var(--ink); box-shadow: 0 .6mm 1.4mm rgba(17,19,24,.06); text-align: left; }
.fl-node b { flex: none; display: inline-grid; place-items: center; width: 4.6mm; height: 4.6mm; border-radius: 50%; background: #f3e6ee; color: var(--mag); font: 800 6.8pt/1 var(--sans); }
.fl-node.fl-first { border-color: var(--mag); }
.fl-node.fl-last { background: var(--grad); border-color: transparent; color: #fff; }
.fl-node.fl-last b { background: rgba(255,255,255,.25); color: #fff; }
.fl-arr { display: flex; align-items: center; padding: 0 1.4mm; }
.fl-arr svg { width: 7mm; height: 3.5mm; }
.pdf-flow figcaption { margin-top: 2.6mm; }

/* encadrés */
.bk-exam, .bk-tip { margin: 4mm 0; padding: 3mm 4.5mm 1.5mm; border-radius: 3mm; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.bk-exam { background: #fdf0f6; border: 1px solid #f6c7dd; border-left: 4px solid var(--mag); }
.bk-exam.bk-expert { background: linear-gradient(135deg, #fff8e6, #fdf1f6); border: 1px solid #ecd39a; border-left: 5px solid #e0a100; }
.bk-tip { background: #fff6ea; border: 1px solid #f7dcb3; border-left: 4px solid var(--org); }
.bk-exam h2, .bk-exam h3, .bk-exam h4, .bk-tip h3, .bk-tip h4 { font: 800 10.6pt/1.3 var(--sans); margin: 1mm 0 2mm; color: #b0005f; }
.bk-exam.bk-expert h2, .bk-exam.bk-expert h3, .bk-exam.bk-expert h4 { color: #8a5d00; }
.box-lab { font: 800 8pt/1 var(--sans) !important; letter-spacing: .16em; text-transform: uppercase; color: #b0005f; margin: 1mm 0 2.5mm !important; }
.bk-tip .box-lab { color: #b86e00; }
.bk-exam p, .bk-tip p { text-align: left; }
/* « Questions fréquentes et pièges à éviter » : encadré bleu, question en gras, réponse en retrait, jamais séparées */
.bk-faq { margin: 6mm 0 3mm; padding: 1mm 4.5mm 2mm; border: 1px solid #c4dbf6; border-left: 5px solid #2a74d0; border-radius: 3mm; background: #f3f8fe;
  box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.bk-faq h3, .bk-faq h4 { color: #1d5fb8; }
.bk-faq p { text-align: left; }
.bk-faq .faq-how { font-style: italic; font-size: 9pt; color: #555; }
.bk-faq .faq-q { margin: 2.6mm 0 .6mm; break-after: avoid; page-break-after: avoid; }
.bk-faq .faq-a { margin: 0 0 1.6mm 4mm; padding-left: 3mm; border-left: 2px solid #9cc2ee; break-inside: avoid; }
.bk-faq .faq-p li { margin: 1.4mm 0; break-inside: avoid; }

/* quiz */
.qz { break-before: page; }
.qz-h { display: flex; align-items: baseline; gap: 3mm; font: 800 15pt/1.2 var(--sans); margin: 0 0 2mm; }
.qz-h .h-num { font: 800 10pt/1 var(--sans); color: #fff; background: var(--grad); padding: 1.3mm 2.3mm; border-radius: 1.6mm; }
.qz-h small { font-size: 10pt; color: var(--sub); font-weight: 600; }
.qz-sub { color: var(--sub); font-size: 9pt; margin-bottom: 5mm; }
.qz-list { list-style: none; padding: 0; counter-reset: q; }
.qz-q { margin: 0 0 4.5mm; break-inside: avoid; }
.qz-t { font-weight: 650; margin: 0 0 1.8mm; text-align: left; }
.qz-n { display: inline-block; min-width: 9mm; font: 800 8.6pt/1 var(--mono); color: var(--mag); }
.qz-o { list-style: none; padding: 0 0 0 9mm; margin: 0; display: grid; gap: 1.3mm; }
.qz-o li { display: flex; gap: 2.4mm; align-items: baseline; margin: 0; font-size: 9.4pt; }
.qz-l { flex: none; display: inline-grid; place-items: center; width: 5mm; height: 5mm; border: 1.2px solid #c9ccd4; border-radius: 1.2mm; font: 700 7.4pt/1 var(--sans); color: var(--sub); }
.qz-key { break-before: page; }
.qz-klist { list-style: none; padding: 0; margin: 4mm 0 0; }
.qz-klist li { display: grid; grid-template-columns: 9mm 12mm 1fr; gap: 2mm; padding: 2mm 0; border-bottom: 1px solid var(--line); break-inside: avoid; font-size: 9pt; }
.qz-a { font: 800 9pt/1.3 var(--sans); color: #fff; background: var(--grad); border-radius: 1.4mm; text-align: center; padding: .4mm 0; height: fit-content; }
.qz-e { color: var(--sub); }

/* notes */
.notes { margin-top: 7mm; padding: 4mm 5mm; border: 1px dashed #c9ccd4; border-radius: 3mm; break-inside: avoid-page; }
.notes h2 { font: 800 11pt/1.2 var(--sans); margin: 0 0 2mm; }
.end-mark { margin: 8mm auto 0; width: 22mm; height: 1.2mm; border-radius: 1mm; background: var(--grad); }
`;

/**
 * Construit le document imprimable.
 * o = { lang, course, author, group, logo (data: URL), whole, chapters: [{ n, total, title, section, html, quiz, notes }] }
 */
export function buildPdfDoc(o) {
  const lang = o.lang === "en" ? "en" : "fr", t = L[lang];
  const chs = o.chapters.map(c => ({ ...c, s: shapeChapter(c.html, c.n, lang), qz: quizHtml(c.quiz, c.n, lang) }));
  const tot = chs.reduce((a, c) => ({ w: a.w + c.s.words, tb: a.tb + c.s.tables, fl: a.fl + c.s.flows, q: a.q + (c.quiz || []).length, sec: a.sec + c.s.toc.filter(x => !x.d).length }), { w: 0, tb: 0, fl: 0, q: 0, sec: 0 });
  const one = !o.whole && chs.length === 1 ? chs[0] : null;
  const date = new Date().toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  const stat = (v, l) => v ? `<div class="cv-stat"><b>${v}</b><span>${sg(l, v)}</span></div>` : "";
  const cover = `<section class="cover">
    <div class="cv-band"><div class="cv-grid"></div>
      <div class="cv-brand">${MEDAL}<div><b>MyCertif</b><small>${t.brandSub}</small></div></div>
      ${o.group ? `<div class="cv-cert">${o.logo ? `<img src="${o.logo}" alt="">` : ""}<p><b>${esc(o.group)}</b>${esc(o.course)}</p></div>` : ""}
    </div>
    <div class="cv-body">
      <p class="cv-kick">${one ? `${t.chapter} ${one.n} / ${one.total}` : `${t.course} · ${chs.length} ${t.chapters}`}</p>
      ${one ? bigNum(String(one.n).padStart(2, "0"), "cv-num", 27) : ""}
      <h1 class="cv-title">${esc(one ? one.title : o.course)}</h1>
      ${one && one.section ? `<p class="cv-sec">${esc(one.section)}</p>` : `<p class="cv-sec"></p>`}
      <p class="cv-book">${esc(o.course)}${o.author ? ` <span>· ${esc(o.author)}</span>` : ""}</p>
      <div class="cv-stats">
        ${stat(tot.sec, t.sections)}${stat(fmtMin(tot.w, lang), t.read)}${stat(tot.w.toLocaleString(lang), t.words)}
        ${stat(tot.tb, t.tables)}${stat(tot.fl, t.flows)}${stat(tot.q, t.qs)}
      </div>
    </div>
    <div class="cv-foot"><div><div class="bar"></div>${t.made} ${esc(date)}</div><div>${esc(/^https?:$/.test(location.protocol) ? (location.host + location.pathname).replace(/\/[^/]*$/, "") : "hamzabenazouz.github.io/MyCertif")}</div></div>
  </section>`;

  const tocOne = c => `<ol>${c.s.toc.map(x => x.d === 0
    ? `<li class="t1"><span class="tn">${x.num}</span><a href="#${x.id}">${esc(x.txt)}</a></li>`
    : `<li class="t2"><span class="tn">${x.num}</span><a href="#${x.id}">${esc(x.txt)}</a></li>`).join("")}
    ${c.qz.q ? `<li class="t1"><span class="tn">✎</span><a href="#qz-${c.n}">${t.quiz}</a></li>` : ""}</ol>`;
  const toc = one
    ? (one.s.toc.length ? `<section class="toc sheet"><h2 class="toc-h">${t.toc}</h2><div class="toc-bar"></div>${tocOne(one)}</section>` : "")
    : `<section class="toc sheet"><h2 class="toc-h">${t.tocCourse}</h2><div class="toc-bar"></div><ol>${chs.map(c => `<li class="tc"><span class="tcn">${String(c.n).padStart(2, "0")}</span>
        <b><a href="#ch-${c.n}">${esc(c.title)}</a></b><small>${c.s.toc.filter(x => !x.d).map(x => esc(x.txt)).join(" · ")}</small></li>`).join("")}</ol></section>`;

  const body = chs.map(c => `<section class="ch sheet" id="ch-${c.n}">
      ${one ? "" : `<header class="ch-open">${bigNum(String(c.n).padStart(2, "0"), "nb", 16)}<p class="k">${t.chapter} ${c.n}${c.section ? " · " + esc(c.section) : ""}</p>
        <h1>${esc(c.title)}</h1><p>${fmtMin(c.s.words, lang)} ${t.read} · ${c.s.words.toLocaleString(lang)} ${t.words}${c.s.tables ? ` · ${c.s.tables} ${sg(t.tables, c.s.tables)}` : ""}${c.s.flows ? ` · ${c.s.flows} ${sg(t.flows, c.s.flows)}` : ""}</p></header>`}
      <div class="content" lang="${lang}">${c.s.html}</div>
      ${c.notes ? `<aside class="notes"><h2>⚑ ${t.notes}</h2>${c.notes}</aside>` : ""}
      ${c.qz.q ? c.qz.q.replace('<section class="qz">', `<section class="qz" id="qz-${c.n}">`) + c.qz.k : `<div class="end-mark"></div>`}
    </section>`).join("");

  const hl = cssStr(o.course), hr = cssStr(one ? `${t.chapter} ${one.n} · ${one.title}` : (o.group || t.course));
  const css = CSS.replace("content: var(--hl);", `content: ${hl}; font: 600 7.5pt/1 var(--sans); color: #8a8f98;`).replace("content: var(--hr);", `content: ${hr}; font: 600 7.5pt/1 var(--sans); color: #8a8f98;`);
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><title>${esc(fileTitle(o))}</title><meta name="viewport" content="width=840">
<style>${css}</style></head><body>
<svg width="0" height="0" style="position:absolute"><defs><linearGradient id="pdf-g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ed0080"/><stop offset="1" stop-color="#f99d1c"/></linearGradient></defs></svg>
${cover}${toc}${body}</body></html>`;
}

/** Nom proposé pour le fichier PDF. */
export function fileTitle(o) {
  const lang = o.lang === "en" ? "en" : "fr", t = L[lang];
  const c = !o.whole && o.chapters.length === 1 ? o.chapters[0] : null;
  const s = `MyCertif - ${o.course}${c ? ` - ${t.chapter} ${String(c.n).padStart(2, "0")} - ${c.title}` : ` - ${t.course}`}`;
  return s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 150);
}

/**
 * Imprime le document : appli Android → service d'impression (« Enregistrer en PDF ») ; navigateur / Windows → boîte
 * d'impression (« Enregistrer au format PDF »). Renvoie "android", "print" ou "old-app" (appli trop ancienne).
 */
export async function printDoc(html, title) {
  const A = window.AndroidPdf;
  if (A && typeof A.print === "function") {
    let v = 1; try { v = typeof A.v === "function" ? A.v() : 1; } catch { /* */ }
    if (v < 2) { A.print(html, title); return "android-v1"; }
    // appli 4.25 et plus : aperçu plein écran puis service d'impression ; l'appli dit où elle en est
    return await new Promise((res, rej) => {
      const end = (f, x) => { clearTimeout(tm); window.__pdfState = null; f(x); };
      const tm = setTimeout(() => end(rej, new Error("pas de réponse de l'appli")), 60000);
      window.__pdfState = (st, msg) => {
        if (st === "open") end(res, "android");
        else if (st === "closed") end(res, "closed");
        else if (st === "err") end(rej, new Error(msg || "erreur"));
      };
      A.print(html, title);
    });
  }
  if (window.AndroidUpdate || /SplunkApp\//.test(navigator.userAgent)) return "old-app";
  document.querySelectorAll("iframe.pdf-print").forEach(f => f.remove());
  const fr = document.createElement("iframe");
  fr.className = "pdf-print"; fr.setAttribute("aria-hidden", "true"); fr.tabIndex = -1;
  fr.style.cssText = "position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;opacity:0;pointer-events:none";
  document.body.appendChild(fr);
  await new Promise(res => { fr.onload = res; fr.srcdoc = html; setTimeout(res, 4000); });
  const w = fr.contentWindow, d = fr.contentDocument;
  try { await d.fonts.ready; } catch { /* */ }
  await Promise.all([...d.images].map(im => im.decode ? im.decode().catch(() => {}) : null));
  // le titre de la page donne le nom proposé pour le fichier
  const old = document.title; document.title = title;
  const back = () => { document.title = old; setTimeout(() => fr.remove(), 1000); };
  w.addEventListener("afterprint", back, { once: true });
  setTimeout(() => { if (document.title === title) document.title = old; }, 120000);
  w.focus(); w.print();
  return "print";
}
