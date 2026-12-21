// Export d'un résumé (un chapitre ou le cours entier) en Markdown (.md) : titres, listes, tableaux (GFM), code,
// encadrés d'examen en citations, quiz + corrigé. Enregistré dans Téléchargements (appli Android : pont
// AndroidPdf.saveText → Téléchargements/MyCertif ; site / Windows : téléchargement du navigateur).

const L = {
  fr: { chapter: "Chapitre", course: "Cours complet", toc: "Sommaire", quiz: "Testez-vous", key: "Corrigé", answer: "Réponse", notes: "Notes du chapitre", made: "Exporté de MyCertif le", fig: "Figure", exam: "À retenir pour l'examen", tip: "Astuce" },
  en: { chapter: "Chapter", course: "Full course", toc: "Contents", quiz: "Test yourself", key: "Answer key", answer: "Answer", notes: "Chapter notes", made: "Exported from MyCertif on", fig: "Figure", exam: "Exam takeaways", tip: "Tip" },
};

const sp = s => s.replace(/[ \t\r\n\u00a0]+/g, " ");
const escCell = s => s.replace(/\|/g, "\\|").trim();

/** Texte en ligne (gras, italique, code, liens) d'un nœud. */
function inline(node) {
  let out = "";
  node.childNodes.forEach(n => {
    if (n.nodeType === 3) { out += sp(n.nodeValue); return; }
    if (n.nodeType !== 1) return;
    const tg = n.tagName.toLowerCase(), inner = () => inline(n);
    if (tg === "br") out += "  \n";
    else if (tg === "strong" || tg === "b") { const x = inner().trim(); if (x) out += `**${x}**`; }
    else if (tg === "em" || tg === "i") { const x = inner().trim(); if (x) out += `*${x}*`; }
    else if (tg === "code") { const x = n.textContent; out += x.includes("`") ? "`` " + x + " ``" : "`" + x + "`"; }
    else if (tg === "a") { const h = n.getAttribute("href") || "", x = inner().trim(); out += /^https?:/i.test(h) ? `[${x || h}](${h})` : x; }
    else if (tg === "img") out += `*[${n.getAttribute("alt") || "image"}]*`;
    else if (tg === "sup") out += "^" + inner();
    else if (tg === "ul" || tg === "ol" || tg === "table" || tg === "pre") { /* traités en bloc */ }
    else out += inner();
  });
  return out;
}

function table(tb) {
  const rows = [...tb.rows].map(r => [...r.cells].map(c => escCell(sp(inline(c)).replace(/ {2}\n/g, " "))));
  if (!rows.length) return "";
  const n = Math.max(...rows.map(r => r.length));
  const pad = r => { while (r.length < n) r.push(""); return "| " + r.join(" | ") + " |"; };
  return [pad(rows[0]), "|" + " --- |".repeat(n), ...rows.slice(1).map(pad)].join("\n") + "\n\n";
}

function list(el, depth) {
  const ordered = el.tagName === "OL"; let i = 0, out = "";
  [...el.children].forEach(li => {
    if (li.tagName !== "LI") return;
    i++;
    const ind = "   ".repeat(depth), mark = ordered ? `${i}.` : "-";
    const clone = li.cloneNode(true); clone.querySelectorAll("ul, ol, table, pre").forEach(x => x.remove());
    out += `${ind}${mark} ${inline(clone).trim()}\n`;
    li.querySelectorAll(":scope > ul, :scope > ol").forEach(sub => { out += list(sub, depth + 1); });
    li.querySelectorAll(":scope > table").forEach(tb => { out += "\n" + table(tb); });
    li.querySelectorAll(":scope > pre").forEach(p => { out += "\n" + pre(p); });
  });
  return out + (depth ? "" : "\n");
}

function pre(p) {
  const c = p.querySelector("code"), m = c && /language-(\w+)/.exec(c.className || "");
  return "```" + (m && m[1] !== "text" ? m[1] : "") + "\n" + p.textContent.replace(/\n+$/, "") + "\n```\n\n";
}

/** Blocs d'un conteneur → Markdown ; base = niveau de titre du chapitre (## ou ###). */
function blocks(root, base, t, top = 2) {
  let out = "";
  root.childNodes.forEach(n => {
    if (n.nodeType === 3) { const x = sp(n.nodeValue).trim(); if (x) out += x + "\n\n"; return; }
    if (n.nodeType !== 1) return;
    const tg = n.tagName.toLowerCase();
    if (/^h[1-6]$/.test(tg)) { const lv = Math.min(6, base + Math.max(0, +tg[1] - top)); out += "#".repeat(lv) + " " + inline(n).trim() + "\n\n"; }
    else if (tg === "p") { const x = inline(n).trim(); if (x) out += x + "\n\n"; }
    else if (tg === "ul" || tg === "ol") out += list(n, 0);
    else if (tg === "pre") out += pre(n);
    else if (tg === "table") out += table(n);
    else if (tg === "hr") out += "---\n\n";
    else if (tg === "blockquote" || (tg === "div" && /\bbk-(exam|tip)\b/.test(n.className))) {
      const head = n.classList && n.classList.contains("bk-tip") ? `💡 ${t.tip}` : n.classList && n.classList.contains("bk-exam") && !n.querySelector("h2, h3, h4") ? `★ ${t.exam}` : "";
      let body = blocks(n, base + 1, t, top).trim();
      body = body.replace(/^#{1,6} (.*)$/gm, "**$1**");
      out += (head ? `> **${head}**\n>\n` : "") + body.split("\n").map(l => l ? "> " + l : ">").join("\n") + "\n\n";
    }
    else if (tg === "figure") {
      const im = n.querySelector("img"), cap = n.querySelector("figcaption");
      if (n.querySelector("table")) out += blocks(n, base, t, top);
      else out += `*[${t.fig}${cap ? " : " + sp(cap.textContent).trim() : im && im.alt ? " : " + im.alt : ""}]*\n\n`;
    }
    else if (tg === "img") out += `*[${t.fig}${n.alt ? " : " + n.alt : ""}]*\n\n`;
    else if (/^(script|style|iframe|video|audio|button|form)$/.test(tg)) { /* ignoré */ }
    else out += blocks(n, base, t, top);
  });
  return out;
}

export function htmlToMd(html, base = 3, lang = "fr") {
  const doc = new DOMParser().parseFromString(`<div id="r">${html || ""}</div>`, "text/html");
  const r = doc.getElementById("r");
  // le titre le plus haut du chapitre devient « base » (## pour un chapitre seul, ### dans le cours entier)
  const hs = [...r.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter(h => !h.closest(".bk-exam, .bk-tip, blockquote")).map(h => +h.tagName[1]);
  const top = hs.length ? Math.min(...hs) : 2;
  return blocks(r, base, L[lang === "en" ? "en" : "fr"], top).replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function quizMd(quiz, lang, n, h = "###") {
  const t = L[lang], ok = (quiz || []).filter(q => q && (q[lang] || q.en || q.fr)); if (!ok.length) return "";
  const letters = "ABCDEFGH";
  const qs = ok.map((q, i) => { const x = q[lang] || q.en || q.fr; return `**Q${i + 1}.** ${x.q}\n\n${(x.o || []).map((o, j) => `- ${letters[j]}. ${o}`).join("\n")}\n`; }).join("\n");
  const ks = ok.map((q, i) => { const x = q[lang] || q.en || q.fr; const a = (Array.isArray(q.a) ? q.a : [q.a]).filter(v => v != null).map(v => letters[v] || "?").join(", "); return `- **Q${i + 1} : ${a}**${x.e ? " · " + x.e : ""}`; }).join("\n");
  return `${h} ✎ ${t.quiz}\n\n${qs}\n${h} ✓ ${t.key} · ${t.chapter} ${n}\n\n${ks}\n`;
}

/** o = même objet que buildPdfDoc (js/pdf.js). */
export function buildMd(o) {
  const lang = o.lang === "en" ? "en" : "fr", t = L[lang];
  const one = !o.whole && o.chapters.length === 1 ? o.chapters[0] : null;
  const date = new Date().toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  let md = `# ${one ? `${t.chapter} ${one.n} · ${one.title}` : o.course}\n\n`;
  md += `> **${o.course}**${o.author ? ` · ${o.author}` : ""}${o.group ? `  \n> ${o.group}` : ""}${one && one.section ? `  \n> ${one.section}` : ""}  \n> ${t.made} ${date}\n\n`;
  if (!one) md += `## ${t.toc}\n\n${o.chapters.map(c => `${c.n}. ${c.title}`).join("\n")}\n\n---\n\n`;
  o.chapters.forEach(c => {
    if (!one) md += `## ${t.chapter} ${c.n} · ${c.title}\n\n${c.section ? `*${c.section}*\n\n` : ""}`;
    md += htmlToMd(c.html, one ? 2 : 3, lang) + "\n";
    if (c.notes) md += `${one ? "##" : "###"} ⚑ ${t.notes}\n\n${htmlToMd(c.notes, 4, lang)}\n`;
    const q = quizMd(c.quiz, lang, c.n, one ? "##" : "###"); if (q) md += q + "\n";
    if (!one) md += "---\n\n";
  });
  return md.replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/** Enregistre le texte : appli Android → Téléchargements/MyCertif ; navigateur → téléchargement. Renvoie le dossier ou "". */
export function saveText(name, text, mime = "text/markdown") {
  const A = window.AndroidPdf;
  if (A && typeof A.saveText === "function") {
    const r = String(A.saveText(name, mime, text) || "");
    if (r.startsWith("ok:")) return r.slice(3);
    throw new Error(r.replace(/^err:/, "") || "erreur");
  }
  if (window.AndroidUpdate || /SplunkApp\//.test(navigator.userAgent)) throw new Error("old-app");
  const url = URL.createObjectURL(new Blob([text], { type: mime + ";charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.rel = "noopener";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return "";
}
