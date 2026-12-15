// Logos (badges officiels) des certifications, affichés partout où une certification apparaît :
// onglets de l'Entraînement, fiches d'examen, Résumé, Suivi. Clés : section de l'appli (aws), groupe du
// Résumé (aws, aws-sec, dbx) ou certification du cursus AWS (saa, scs). Une clé sans logo ne rend rien.
const SRC = {
  saa: "assets/certs/aws-saa.png",
  scs: "assets/certs/aws-scs.png",
  dbx: "assets/certs/databricks.png",
};
const ALIAS = { aws: "saa", "aws-saa": "saa", "aws-sec": "scs", "aws-scs": "scs", databricks: "dbx" };
const NAME = { saa: "AWS Certified Solutions Architect – Associate", scs: "AWS Certified Security – Specialty", dbx: "Databricks Certified Data Engineer Associate" };

/** Chemin de l'image du badge, ou "" (PDF des résumés). */
export const certLogoSrc = k => SRC[ALIAS[k] || k] || "";
export const hasCertLogo = k => !!SRC[ALIAS[k] || k];
/** <img> du badge, ou "" ; size = hauteur en px (largeur proportionnelle) ; deco = image décorative (alt vide). */
export function certLogo(k, size = 40, cls = "", deco = true) {
  const id = ALIAS[k] || k, src = SRC[id];
  if (!src) return "";
  return `<img class="cert-logo${cls ? " " + cls : ""}" src="${src}" alt="${deco ? "" : NAME[id]}" height="${size}" style="height:${size}px" loading="lazy" decoding="async">`;
}
