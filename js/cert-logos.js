// Logos (badges officiels) des certifications, affichés partout où une certification apparaît :
// onglets de l'Entraînement, fiches d'examen, Résumé, Suivi. Clés : section de l'appli (aws), groupe du
// Résumé (aws, aws-sec, aws-sap, aws-soa, aws-aip, dbx) ou certification du cursus AWS (saa, scs). Une clé sans logo ne rend rien.
const SRC = {
  saa: "assets/certs/aws-saa.png",
  scs: "assets/certs/aws-scs.png",
  sap: "assets/certs/aws-sap.png",
  dbx: "assets/certs/databricks.png",
  soa: "assets/certs/aws-soa.png",
  aip: "assets/certs/aws-aip.png",
};
const ALIAS = { aws: "saa", "aws-saa": "saa", "aws-sec": "scs", "aws-scs": "scs", "aws-sap": "sap", databricks: "dbx", "aws-soa": "soa", "aws-aip": "aip" };
const NAME = { saa: "AWS Certified Solutions Architect – Associate", scs: "AWS Certified Security – Specialty", sap: "AWS Certified Solutions Architect – Professional", dbx: "Databricks Certified Data Engineer Associate", soa: "AWS Certified CloudOps Engineer – Associate", aip: "AWS Certified Generative AI Developer – Professional" };

// Certifications créées dans Paramètres : médaille dégradée avec les initiales du code (pas d'image).
const CUSTOM = {};
// Certifications créées dans Paramètres qui ont un badge officiel dans l'appli (par code).
const CODE_SRC = { SOAC03: "soa", AIPC01: "aip" };
export function setCustomLogo(k, label, name, src) {
  let ok = /^(data:image\/|assets\/|https:\/\/)/.test(src || "") ? src : "";
  if (!ok) { const n = String(label || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), hit = Object.keys(CODE_SRC).find(c => n.includes(c)); if (hit) ok = SRC[CODE_SRC[hit]]; }
  CUSTOM[k] = { label: String(label || "?"), name: String(name || label || ""), src: ok };
}
const initials = s => {
  const w = s.replace(/[^\p{L}\p{N}\s-]/gu, " ").trim();
  const code = w.match(/^[A-Z]{2,4}/); if (code) return code[0].slice(0, 3);
  return w.split(/[\s-]+/).filter(Boolean).map(x => x[0]).join("").slice(0, 3).toUpperCase() || "?";
};
function customSvg(k, size, cls, deco) {
  const c = CUSTOM[k], ini = initials(c.label), g = "mcg" + k;
  const fs = ini.length > 2 ? 30 : 36;
  return `<svg class="cert-logo${cls ? " " + cls : ""}" viewBox="0 0 100 116" height="${size}" style="height:${size}px;width:auto" role="${deco ? "presentation" : "img"}" ${deco ? 'aria-hidden="true"' : `aria-label="${c.name.replace(/"/g, "&quot;")}"`}>
<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#a855f7"/></linearGradient></defs>
<path d="M30 70 L18 112 L36 102 L46 116 L52 76 Z M70 70 L82 112 L64 102 L54 116 L48 76 Z" fill="#7c3aed" opacity=".85"/>
<circle cx="50" cy="48" r="44" fill="url(#${g})"/><circle cx="50" cy="48" r="36" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.5"/>
<text x="50" y="${48 + fs * 0.36}" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="800" font-size="${fs}" fill="#fff">${ini.replace(/[<&]/g, "")}</text></svg>`;
}

// Groupes du Résumé sans badge officiel : badge de la certification ajoutée dans Paramètres qui porte ce code.
const BY_CODE = { "aws-soa": "SOA-C03", "aws-aip": "AIP-C01" };
const norm = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const ck = k => {
  if (CUSTOM[k] || !BY_CODE[k]) return k;
  const c = norm(BY_CODE[k]), hit = Object.keys(CUSTOM).find(x => norm(CUSTOM[x].label).includes(c) || norm(CUSTOM[x].name).includes(c));
  return hit || k;
};
/** Chemin de l'image du badge, ou "" (PDF des résumés). */
export const certLogoSrc = k => { k = ck(k); return SRC[ALIAS[k] || k] || (CUSTOM[k] && CUSTOM[k].src) || ""; };
export const hasCertLogo = k => { k = ck(k); return !!(SRC[ALIAS[k] || k] || CUSTOM[k]); };
/** <img> du badge, ou "" ; size = hauteur en px (largeur proportionnelle) ; deco = image décorative (alt vide). */
export function certLogo(k, size = 40, cls = "", deco = true) {
  k = ck(k);
  const id = ALIAS[k] || k, src = SRC[id];
  if (!src && CUSTOM[k] && CUSTOM[k].src) return `<img class="cert-logo${cls ? " " + cls : ""}" src="${CUSTOM[k].src.replace(/"/g, "%22")}" alt="${deco ? "" : CUSTOM[k].name.replace(/"/g, "&quot;")}" height="${size}" style="height:${size}px" loading="lazy" decoding="async">`;
  if (!src) return CUSTOM[k] ? customSvg(k, size, cls, deco) : "";
  return `<img class="cert-logo${cls ? " " + cls : ""}" src="${src}" alt="${deco ? "" : NAME[id]}" height="${size}" style="height:${size}px" loading="lazy" decoding="async">`;
}
