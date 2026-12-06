/* Onglet « Projets » (#/projets) : mini projets cyber.
   - liste des projets (3 projets fournis + projets créés par l'utilisateur), avancement, statut ;
   - fiche projet (#/projets/<id>) : objectif, prérequis, risques, étapes avec statut (à faire / en cours / fait), commandes à copier,
     notes, section Portfolio (livrables cochés, brouillon de post LinkedIn), ressources ;
   - guide « Valoriser sur mon portfolio » (#/projets/portfolio).
   L'état de l'utilisateur est gardé dans la ligne Supabase du Suivi (clé « cyber »), donc synchronisé entre appareils. */
import { PROJECTS, GUIDE } from "./cyber-data.js";
import { videoSlot, mountFormationVideos } from "./videos.js";

const ST_LABEL = ["À faire", "En cours", "Fait"];
const ST_ICON = ["○", "◐", "✓"];

export function createCyber({ esc, toast, getData, setData }) {
  let root = null;

  /* ---------- état ---------- */
  function load() {
    const d = getData();
    const o = d && typeof d === "object" ? d : {};
    const obj = x => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
    return { st: obj(o.st), notes: obj(o.notes), pf: obj(o.pf), mine: Array.isArray(o.mine) ? o.mine.filter(p => p && p.id && p.title) : [] };
  }
  let S = load();
  const save = () => setData({ v: 1, st: S.st, notes: S.notes, pf: S.pf, mine: S.mine, at: Date.now() });

  const all = () => [...PROJECTS, ...S.mine.map(p => ({ ...p, mine: true, icon: "🛠️", tag: "Mon projet", steps: p.steps || [], portfolio: p.portfolio || DEFAULT_PF }))];
  const find = id => all().find(p => p.id === id);
  const stOf = (p, sid) => +((S.st[p.id] || {})[sid] || 0);
  function progress(p) {
    const n = p.steps.length; if (!n) return { done: 0, n: 0, pct: 0, state: 0 };
    let done = 0, any = false;
    for (const s of p.steps) { const v = stOf(p, s.id); if (v === 2) done++; if (v) any = true; }
    return { done, n, pct: Math.round((done / n) * 100), state: done === n ? 2 : any ? 1 : 0 };
  }

  /* ---------- texte enrichi minimal : paragraphes, listes « - », `code` ---------- */
  const inline = s => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/(https:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  function rich(txt) {
    return String(txt || "").split(/\n{2,}/).map(block => {
      const lines = block.split("\n");
      const head = [], items = [];
      for (const l of lines) (l.startsWith("- ") ? items : items.length ? items : head).push(l.startsWith("- ") ? l.slice(2) : l);
      return (head.length ? `<p>${head.map(inline).join("<br>")}</p>` : "") + (items.length ? `<ul>${items.map(i => `<li>${inline(i)}</li>`).join("")}</ul>` : "");
    }).join("");
  }
  const codeBlock = (c, key, wrap) => `<div class="cy-code${wrap ? " cy-wrap" : ""}"><button class="btn btn-ghost btn-xs cy-copy" data-copy="${esc(key)}">Copier</button><pre><code>${esc(c)}</code></pre></div>`;
  const copies = new Map();
  const reg = txt => { const k = "c" + copies.size; copies.set(k, txt); return k; };

  async function copy(txt) {
    try { await navigator.clipboard.writeText(txt); }
    catch {
      const ta = document.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch { /* */ } ta.remove();
    }
    toast("Copié.", "ok");
  }

  /* ---------- vues ---------- */
  function render(el, hash) {
    root = el; S = load(); copies.clear();
    const sub = String(hash || "").replace(/^#\/?projets\/?/, "");
    if (sub === "portfolio") return renderGuide();
    if (sub === "nouveau") return renderNew();
    if (sub && find(decodeURIComponent(sub))) return renderProject(find(decodeURIComponent(sub)));
    renderList();
  }

  function card(p) {
    const g = progress(p);
    const badge = g.state === 2 ? `<span class="badge badge-ok">Terminé</span>` : g.state === 1 ? `<span class="badge badge-warn">En cours</span>` : `<span class="badge cy-badge-todo">À faire</span>`;
    return `<a class="panel cy-card" href="#/projets/${encodeURIComponent(p.id)}">
      <div class="cy-card-top"><span class="cy-ico" aria-hidden="true">${p.icon}</span><span class="mono small muted">${esc(p.tag || "")}</span>${badge}</div>
      <h3>${esc(p.title)}</h3>
      <p class="muted small">${esc(p.goal || "")}</p>
      <div class="cy-meta mono small muted">${p.level ? `<span>📈 ${esc(p.level)}</span>` : ""}${p.time ? `<span>⏱️ ${esc(p.time)}</span>` : ""}<span>${g.done}/${g.n} étapes</span></div>
      <span class="bar"><span style="width:${g.pct}%"></span></span>
    </a>`;
  }

  function renderList() {
    const ps = all();
    const done = ps.filter(p => progress(p).state === 2).length;
    // en haut : les vidéos et playlists ajoutées par l'utilisateur, rangées par formation (js/videos.js)
    root.innerHTML = `<section id="vd-fsec"></section>
      <section class="panel cy-hero">
        <p class="mono kicker">&gt; mini_projets --cyber</p>
        <h1>Projets cyber</h1>
        <p class="muted">Des projets pratiques à faire chez toi, étape par étape, avec ce qu'il faut garder pour ton portfolio. ${ps.length} projets, ${done} terminé${done > 1 ? "s" : ""}.</p>
        <div class="cy-actions"><a class="btn btn-primary btn-sm" href="#/projets/portfolio">🎯 Valoriser sur mon portfolio</a>
        <a class="btn btn-ghost btn-sm" href="#/projets/nouveau">＋ Nouveau projet</a>
        <a class="btn btn-ghost btn-sm" href="#/videos">🎬 Mes vidéos</a></div>
      </section>
      <div class="cy-grid">${ps.map(card).join("")}</div>`;
    mountFormationVideos(root.querySelector("#vd-fsec"));
  }

  function renderProject(p) {
    const g = progress(p), pf = S.pf[p.id] || {};
    const pfDone = (p.portfolio || []).filter(x => pf[x.k]).length;
    root.innerHTML = `<p class="cy-back"><a href="#/projets" class="btn btn-ghost btn-sm">← Projets</a></p>
      <section class="panel cy-head">
        <div class="cy-card-top"><span class="cy-ico" aria-hidden="true">${p.icon}</span><span class="mono small muted">${esc(p.tag || "")}</span></div>
        <h1>${esc(p.title)}</h1>
        ${p.goal ? `<p>${inline(p.goal)}</p>` : ""}
        <div class="cy-meta mono small muted">${p.level ? `<span>📈 ${esc(p.level)}</span>` : ""}${p.time ? `<span>⏱️ ${esc(p.time)}</span>` : ""}<span>${g.done}/${g.n} étapes · ${g.pct} %</span></div>
        <span class="bar"><span style="width:${g.pct}%"></span></span>
        ${videoSlot(`cy:${p.id}`, `Projet · ${p.title}`, `#/projets/${encodeURIComponent(p.id)}`)}
        ${p.mine ? `<p class="cy-actions"><button class="btn btn-danger btn-xs" id="cy-del">Supprimer ce projet</button></p>` : ""}
      </section>
      ${p.pre && p.pre.length ? `<section class="panel"><h2 class="mono cy-h">🧰 Prérequis</h2><ul>${p.pre.map(x => `<li>${inline(x)}</li>`).join("")}</ul></section>` : ""}
      ${p.risks ? `<section class="scenario cy-risk"><p class="kicker mono">⚠️ ${esc(p.risks.title)}</p>${rich(p.risks.text)}</section>` : ""}
      <section class="panel"><h2 class="mono cy-h">🪜 Étapes</h2>
        <ol class="cy-steps">${p.steps.map((s, i) => { const v = stOf(p, s.id);
          return `<li class="cy-step st${v}">
            <div class="cy-step-head"><button class="cy-st" data-st="${esc(s.id)}" title="Changer le statut (à faire → en cours → fait)" aria-label="${ST_LABEL[v]}">${ST_ICON[v]}</button>
              <details${v === 1 ? " open" : ""}><summary><span class="mono small muted">${String(i + 1).padStart(2, "0")}</span> ${esc(s.t)} <span class="cy-st-lab mono">${ST_LABEL[v]}</span></summary>
              <div class="cy-step-body">${s.d ? rich(s.d) : ""}${s.cmd ? codeBlock(s.cmd, reg(s.cmd)) : ""}${videoSlot(`cy:${p.id}:${s.id}`, `Projet · ${p.title} · étape ${i + 1} – ${s.t}`, `#/projets/${encodeURIComponent(p.id)}`)}</div></details></div>
          </li>`; }).join("")}</ol>
      </section>
      <section class="panel"><h2 class="mono cy-h">📝 Mes notes</h2>
        <p class="muted small">Ce que tu as fait, les erreurs rencontrées, les résultats chiffrés : c'est le brouillon de ton write-up. Enregistré automatiquement dans ton compte.</p>
        <textarea id="cy-notes" class="cy-notes" rows="7" placeholder="Ex. : Podman 4.9 OK, l'image Strix démarre ; 1er scan 18 min, 0,90 € ; 7 failles dont 2 faux positifs…">${esc(S.notes[p.id] || "")}</textarea>
      </section>
      <section class="panel"><h2 class="mono cy-h">🎯 Portfolio <span class="muted small">${pfDone}/${(p.portfolio || []).length}</span></h2>
        <p class="muted small">Les livrables à garder pour montrer ce projet. Le guide complet est dans <a href="#/projets/portfolio">Valoriser sur mon portfolio</a>.</p>
        <ul class="cy-pf">${(p.portfolio || []).map(x => `<li><label class="sv-chk"><input type="checkbox" data-pf="${esc(x.k)}" ${pf[x.k] ? "checked" : ""}> ${inline(x.t)}</label></li>`).join("")}</ul>
        ${p.post ? `<h3 class="mono small">Brouillon de post LinkedIn</h3>${codeBlock(p.post, reg(p.post), true)}` : ""}
      </section>
      ${p.links && p.links.length ? `<section class="panel"><h2 class="mono cy-h">🔗 Ressources</h2><ul class="cy-links">${p.links.map(l => `<li><a href="${esc(l.u)}" target="_blank" rel="noopener">${esc(l.t)}</a> <span class="mono muted small">${esc(l.u.replace(/^https:\/\/(www\.)?/, "").split("/")[0])} ↗</span></li>`).join("")}</ul></section>` : ""}`;
    bindCommon();
    root.querySelectorAll("[data-st]").forEach(b => (b.onclick = () => {
      const m = S.st[p.id] || (S.st[p.id] = {}), v = (stOf(p, b.dataset.st) + 1) % 3;
      if (v) m[b.dataset.st] = v; else delete m[b.dataset.st];
      save(); const y = scrollY; renderProject(p); scrollTo(0, y);
      if (progress(p).state === 2 && v === 2) toast("Projet terminé 🎉 Pense à la section Portfolio.", "ok");
    }));
    root.querySelectorAll("[data-pf]").forEach(cb => (cb.onchange = () => {
      const m = S.pf[p.id] || (S.pf[p.id] = {});
      if (cb.checked) m[cb.dataset.pf] = true; else delete m[cb.dataset.pf];
      save(); const y = scrollY; renderProject(p); scrollTo(0, y);
    }));
    const ta = root.querySelector("#cy-notes");
    let t = null;
    ta.oninput = () => { clearTimeout(t); t = setTimeout(() => { const v = ta.value; if (v.trim()) S.notes[p.id] = v.slice(0, 20000); else delete S.notes[p.id]; save(); }, 600); };
    ta.onblur = () => { clearTimeout(t); const v = ta.value; if ((S.notes[p.id] || "") !== (v.trim() ? v : "")) { if (v.trim()) S.notes[p.id] = v.slice(0, 20000); else delete S.notes[p.id]; save(); } };
    const del = root.querySelector("#cy-del");
    if (del) del.onclick = () => {
      if (!confirm(`Supprimer le projet « ${p.title} » et ses notes ?`)) return;
      S.mine = S.mine.filter(x => x.id !== p.id); delete S.st[p.id]; delete S.notes[p.id]; delete S.pf[p.id];
      save(); location.hash = "#/projets";
    };
  }

  function renderGuide() {
    root.innerHTML = `<p class="cy-back"><a href="#/projets" class="btn btn-ghost btn-sm">← Projets</a></p>
      <section class="panel cy-head"><p class="mono kicker">&gt; portfolio --build</p><h1>Valoriser mes projets sur mon portfolio</h1>
        <p class="muted">Comment transformer chaque mini projet en preuve de compétence : write-up, GitHub, captures, LinkedIn, CV et entretien.</p></section>
      ${GUIDE.map(s => `<section class="panel cy-guide"><h2 class="mono cy-h">${esc(s.h)}</h2>${rich(s.text)}</section>`).join("")}
      <section class="panel cy-guide"><h2 class="mono cy-h">9. Modèle de README pour chaque dépôt</h2>${codeBlock(README, reg(README), true)}</section>
      <section class="panel"><h2 class="mono cy-h">Où j'en suis</h2><ul class="cy-pf">${all().map(p => { const pf = S.pf[p.id] || {}, n = (p.portfolio || []).length, d = (p.portfolio || []).filter(x => pf[x.k]).length;
        return `<li><a href="#/projets/${encodeURIComponent(p.id)}">${p.icon} ${esc(p.title)}</a> <span class="mono muted small">· livrables ${d}/${n}</span></li>`; }).join("")}</ul></section>`;
    bindCommon();
  }

  function renderNew() {
    root.innerHTML = `<p class="cy-back"><a href="#/projets" class="btn btn-ghost btn-sm">← Projets</a></p>
      <section class="panel"><h1>Nouveau projet</h1>
        <form id="cy-new" class="form">
          <label>Titre<input name="title" required maxlength="120" placeholder="Ex. : Monter un SIEM Wazuh à la maison"></label>
          <label>Objectif<textarea name="goal" rows="3" maxlength="1000" placeholder="Ce que tu veux apprendre ou prouver"></textarea></label>
          <label>Étapes (une par ligne)<textarea name="steps" rows="8" maxlength="5000" placeholder="Installer…&#10;Configurer…&#10;Tester…&#10;Rédiger le write-up"></textarea></label>
          <button class="btn btn-primary" type="submit">Créer le projet</button>
        </form>
        <p class="muted small">La section Portfolio (write-up, dépôt, captures, post LinkedIn) est ajoutée automatiquement.</p>
      </section>`;
    root.querySelector("#cy-new").onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target), title = String(fd.get("title") || "").trim();
      if (!title) return;
      const steps = String(fd.get("steps") || "").split("\n").map(s => s.trim()).filter(Boolean).slice(0, 40).map((t, i) => ({ id: "s" + (i + 1), t }));
      const id = "p" + Date.now().toString(36);
      S.mine.push({ id, title, goal: String(fd.get("goal") || "").trim(), steps });
      save(); location.hash = "#/projets/" + id;
    };
  }

  function bindCommon() {
    root.querySelectorAll("[data-copy]").forEach(b => (b.onclick = () => copy(copies.get(b.dataset.copy) || "")));
  }

  /* données reçues d'un autre appareil : on réaffiche sauf si l'utilisateur écrit une note */
  function reload() {
    if (!root || !root.isConnected) return;
    const a = document.activeElement; if (a && root.contains(a) && (a.tagName === "TEXTAREA" || a.tagName === "INPUT" || a.tagName === "SELECT")) return;
    const y = scrollY; render(root, location.hash); scrollTo(0, y);
  }
  return { render, reload, detach: () => { root = null; } };
}

const DEFAULT_PF = [
  { k: "writeup", t: "Write-up : contexte, démarche, résultats, limites" },
  { k: "shots", t: "Captures annotées (et schéma si utile)" },
  { k: "repo", t: "Dépôt GitHub avec README (sans secrets)" },
  { k: "post", t: "Post LinkedIn publié" },
];

const README = `# <Nom du projet>

> Résumé en 3 lignes : ce que j'ai fait, avec quoi, et le résultat principal.

## Contexte et objectif
Pourquoi ce sujet compte (menace, besoin métier).

## Environnement
- Lab : … (versions, OS, outils)
- Périmètre : uniquement mes propres machines

## Démarche
1. …
2. …

\`\`\`bash
# commandes clés
\`\`\`

## Résultats
| Mesure | Valeur |
|---|---|
| … | … |

![capture](docs/capture-1.png)

## Limites et risques
…

## En entreprise, je ferais…
…

## Compétences
PKI · TLS · OWASP · …

## Sources
- …
`;
