import { videoSlot, videoAddBtn } from "./videos.js";
// Onglet « Suivi » > cursus Databricks Certified Data Engineer Associate (cours Udemy de Derar Alhussein).
// Planning CALCULÉ comme le cursus AWS (js/aws-plan.js) : tâches (blocs de vidéos + labs, résumés + QCM MyCertif,
// examens blancs, révisions) rangées dans les créneaux du rythme choisi. Les cases cochées suivent la tâche (id stable).
// Données : clé « dbx » de la ligne splunk_suivi (via js/suivi.js).
import { certLogo } from "./cert-logos.js";

/* ------------------------------------------------------------------ contenu de la formation */
// Sommaire Udemy envoyé par HB le 02/12/2026 : 63 sessions, 6 h 04 de vidéo. [titre, "m:ss"]
const LEC = [
  ["Course Overview", "1:36"], ["New Exam Version (August 6, 2026)", "0:18"], ["What is Databricks", "5:05"], ["Free Trial on Azure", "3:46"],
  ["Exploring Workspace", "4:00"], ["Course Materials", "1:43"], ["Creating Cluster", "6:51"], ["Notebooks Fundamentals", "12:04"], ["Git folders", "8:03"],
  ["Delta Lake", "5:25"], ["Understanding Delta Tables (Hands On)", "10:20"], ["Advanced Delta Lake Features", "4:17"], ["Applying Advanced Delta Features (Hands On)", "7:03"],
  ["Optimizing Data File Layout", "6:18"], ["Relational entities", "5:19"], ["Databases and Tables on Databricks (Hands On)", "6:58"], ["Set Up Delta Tables", "6:38"],
  ["Views", "3:40"], ["Working with Views (Hands On)", "7:14"], ["Databricks Lakeflow", "2:48"], ["Lakeflow Connect", "4:04"], ["File Upload (Hands On)", "2:42"],
  ["Managed connectors in Lakeflow Connect", "5:38"], ["Ingesting Enterprise Data (Hands On)", "5:57"], ["Standard Connectors in Lakeflow Connect", "4:45"],
  ["Querying Files", "6:13"], ["Reminder: Technical Considerations", "0:28"], ["Querying Files (Hands On)", "12:39"], ["Simplified File Querying", "0:30"],
  ["The _metadata Column", "0:23"], ["Writing to Tables (Hands On)", "9:00"], ["Advanced Transformations (Hands On)", "8:50"], ["Legacy JSON Querying Syntax", "0:26"],
  ["Null-Safe Join", "0:33"], ["Higher Order Functions and SQL UDFs (Hands On)", "7:15"], ["Repository Update", "0:09"], ["Data Transformations with PySpark", "15:42"],
  ["Structured Streaming", "7:30"], ["Structured Streaming (Hands On)", "8:35"], ["Incremental Data Ingestion", "4:41"], ["Auto Loader (Hands On)", "5:36"],
  ["Auto Loader options", "2:18"], ["Multi-hop Architecture", "2:16"], ["Multi-hop Architecture (Hands On)", "10:07"], ["Lakeflow Declarative Pipelines", "8:48"],
  ["Lakeflow Declarative Pipelines (Hands On)", "15:41"], ["Lakeflow Jobs (Hands On)", "9:03"], ["Databricks Asset Bundles", "3:03"], ["NOTE: DABs Renaming", "0:31"],
  ["Deploying Jobs with DABs (Hands On)", "13:23"], ["DABs Advanced Configurations", "1:33"], ["DABs Important Commands", "1:43"], ["Databricks SQL", "12:40"],
  ["Data Objects Privileges", "3:42"], ["Managing Permissions (Hands On)", "7:50"], ["Unity Catalog", "8:42"], ["Unity Catalog (Hands On)", "7:56"],
  ["Unity Catalog Advanced Topics", "1:49"], ["Fine-Grained Access Control", "14:15"], ["Cluster Best Practices", "9:45"], ["Certification Overview", "6:34"],
  ["IMPORTANT: New Exam Version (August 6, 2026)", "0:44"], ["Bonus Lecture", "1:31"],
];
const secOfLec = s => { const [m, x] = s.split(":").map(Number); return m * 60 + x; };
// Résumé MyCertif (livre de D. Alhussein) : titres et mots du texte français (relevé le 02/12/2026). Lecture = mots / 220 par minute.
const BOOK = "databricks-dea-alhussein";
const BK_T = [["Premiers pas avec Databricks", "Getting Started with Databricks"], ["Gérer les données avec Delta Lake", "Managing Data with Delta Lake"],
  ["Maîtriser les entités relationnelles", "Mastering Relational Entities"], ["Transformer les données avec Apache Spark", "Transforming Data with Apache Spark"],
  ["Traiter les données incrémentales", "Processing Incremental Data"], ["Construire des pipelines de production", "Building Production Pipelines"],
  ["Explorer Databricks SQL", "Exploring Databricks SQL"], ["Mettre en œuvre la gouvernance des données", "Implementing Data Governance"],
  ["La certification et le guide d'examen 2026", "Certification overview and 2026 exam guide"], ["À mémoriser pour l'examen", "Exam cheat sheet"]];
const LW = [8306, 5821, 4837, 5399, 6033, 6241, 3536, 5488, 5487, 5745];
// QCM MyCertif : chapitre 401-409 (409 = thèmes 2026 : CI/CD, jobs, dépannage)
const QCM_T = { 409: ["Thèmes 2026 : CI/CD, jobs et dépannage", "2026 topics: CI/CD, jobs and troubleshooting"] };
// Blocs de cours (n° des sessions Udemy, de 1 à 63), puis le résumé + QCM MyCertif qui consolide le bloc. Une séance = vidéo v min puis labs v min.
const PLAN = [
  { ph: 1, l: [1, 6] }, { ph: 1, l: [7, 9], bk: [1] }, { ph: 1, l: [10, 13] }, { ph: 1, l: [14, 17], bk: [2] }, { ph: 1, l: [18, 19], bk: [3] },
  { ph: 2, l: [20, 25] }, { ph: 2, l: [26, 31] }, { ph: 2, l: [32, 36] },
  { ph: 3, l: [37, 37], bk: [4] }, { ph: 3, l: [38, 42] }, { ph: 3, l: [43, 44], bk: [5] },
  { ph: 4, l: [45, 46] }, { ph: 4, l: [47, 52], bk: [6], q: [409] },
  { ph: 5, l: [53, 55], bk: [7] }, { ph: 5, l: [56, 59] }, { ph: 5, l: [60, 60], bk: [8] },
  { ph: 6, l: [61, 63], bk: [9] },
];
const PHASES = {
  1: ["1 · Plateforme, Delta Lake, tables et vues", "1 · Platform, Delta Lake, tables and views"],
  2: ["2 · Ingestion : Lakeflow Connect, fichiers, SQL", "2 · Ingestion: Lakeflow Connect, files, SQL"],
  3: ["3 · PySpark, streaming, Auto Loader, médaillon", "3 · PySpark, streaming, Auto Loader, medallion"],
  4: ["4 · Pipelines déclaratifs, Jobs, bundles (DABs)", "4 · Declarative pipelines, Jobs, bundles (DABs)"],
  5: ["5 · Databricks SQL, Unity Catalog, clusters", "5 · Databricks SQL, Unity Catalog, clusters"],
  6: ["6 · Examens blancs", "6 · Practice exams"], 7: ["Examen Databricks DEA", "Databricks DEA exam"],
};
const TYPES = ["cours", "qcm", "blanc", "revision", "examen"];
const TYPE_L = { cours: ["Cours", "Course"], qcm: ["QCM MyCertif", "MyCertif quiz"], blanc: ["Examen blanc", "Practice exam"], revision: ["Révision", "Review"], examen: ["Examen", "Exam"] };
const SRC = "Databricks DEA (Alhussein, Udemy)";
const SRC_PE = "Practice Exams DEA (Alhussein, Udemy)";

function fmtMin(m) { const h = Math.floor(m / 60), r = m % 60; return h ? `${h} h${r ? " " + String(r).padStart(2, "0") : ""}` : `${r} min`; }
const readMin = n => Math.max(10, Math.round(LW[n - 1] / 220 / 5) * 5);

// Tâche : { id, ph, type, min, fr, en, src, ch?, bk?: [livre, chapitre], long?, flex?, pt?, exam?, eve? }
function buildTasks() {
  const T = [], add = t => T.push({ cert: "dbx", ...t });
  add({ id: "dbx-start", ph: 1, type: "revision", min: 30,
    fr: "Démarrage : créer un compte Databricks Free Edition (gratuit, pour les labs) et télécharger les supports du cours (session 6 · Course Materials)",
    en: "Kick-off: create a Databricks Free Edition account (free, for the labs) and download the course materials (lecture 6 · Course Materials)", src: "Databricks Free Edition" });
  for (const g of PLAN) {
    const lec = LEC.slice(g.l[0] - 1, g.l[1]), sec = lec.reduce((a, x) => a + secOfLec(x[1]), 0), video = Math.round(sec / 60);
    const v = Math.max(10, Math.round(sec / 60 / 5) * 5);
    const label = g.l[0] === g.l[1] ? `${g.l[0]}. ${lec[0][0]}` : `${g.l[0]}–${g.l[1]}. ${lec.map(x => x[0]).join(", ")}`;
    add({ id: `dbx-l${g.l[0]}_${g.l[1]}`, ph: g.ph, type: "cours", min: 2 * v, video: v,
      fr: `Vidéos ${v} min puis labs ${v} min : ${label}. Labs : refaire chaque hands-on dans Databricks Free Edition`,
      en: `Videos ${v} min then labs ${v} min: ${label}. Labs: redo every hands-on in Databricks Free Edition`,
      src: `${SRC} · ${lec.length} sessions · ${fmtMin(video)} de vidéo`, srcEn: `${SRC} · ${lec.length} lectures · ${fmtMin(video)} of video` });
    for (const n of g.bk || []) {
      const r = readMin(n), ch = n <= 8 ? 400 + n : null;
      add({ id: `dbx-bk${n}`, ph: g.ph, type: ch ? "qcm" : "cours", min: r + (ch ? 25 : 0), bk: [BOOK, n], ...(ch ? { ch } : {}),
        fr: ch ? `Lire le résumé MyCertif chap. ${n} « ${BK_T[n - 1][0]} » (${r} min, encadrés « À retenir » et pièges compris) puis faire le QCM du chapitre : viser ≥ 80 %`
          : `Lire le résumé MyCertif chap. ${n} « ${BK_T[n - 1][0]} » (${r} min) : format, domaines 2026 et inscription`,
        en: ch ? `Read the MyCertif summary ch. ${n} “${BK_T[n - 1][1]}” (${r} min, key points and traps included) then take the chapter quiz: aim for ≥ 80 %`
          : `Read the MyCertif summary ch. ${n} “${BK_T[n - 1][1]}” (${r} min): format, 2026 domains and booking`,
        src: `MyCertif · Résumé · Databricks DEA${ch ? " · DBX_CH" + String(n).padStart(2, "0") : ""}`, srcEn: `MyCertif · Summaries · Databricks DEA${ch ? " · DBX_CH" + String(n).padStart(2, "0") : ""}` });
    }
    for (const c of g.q || []) add({ id: `dbx-ch${c}`, ph: g.ph, type: "qcm", min: 30, ch: c,
      fr: `QCM MyCertif « ${QCM_T[c][0]} » (bundles, Lakeflow Jobs, dépannage : thèmes ajoutés au guide 2026) : viser ≥ 80 %`,
      en: `MyCertif quiz “${QCM_T[c][1]}” (bundles, Lakeflow Jobs, troubleshooting: topics added in the 2026 guide): aim for ≥ 80 %`, src: "MyCertif · DBX_CH09" });
  }
  const flex = (k, fr, en, src) => add({ id: `dbx-rv${k}`, ph: 6, type: "revision", min: 45, flex: true, fr, en, src });
  // entre deux examens blancs (posés sur le grand créneau de la semaine), 3 révisions courtes remplissent les autres jours
  const blanc = (id, nameFr, nameEn, q, min, src, ch) => {
    add({ id: `dbx-${id}`, ph: 6, type: "blanc", min, long: true, pt: id, ...(ch ? { ch } : {}),
      fr: `${nameFr} : passage chronométré (${q} questions, ${min} min), sans pause ni aide. Noter le score`, en: `${nameEn}: timed run (${q} questions, ${min} min), no breaks, no help. Record the score`, src });
    add({ id: `dbx-${id}-c1`, ph: 6, type: "revision", min: 60,
      fr: `${nameFr} : correction. Lire l'explication de CHAQUE question (même les justes) et noter chaque notion mal comprise`,
      en: `${nameEn}: review. Read the explanation of EVERY question (even the right ones) and write down each concept you misunderstood`, src });
    add({ id: `dbx-${id}-c2`, ph: 6, type: "revision", min: 45,
      fr: `${nameFr} : revoir les vidéos et le résumé MyCertif des points faibles, refaire le lab correspondant`, en: `${nameEn}: rewatch the videos and MyCertif summary of the weak points, redo the matching lab`, src });
  };
  add({ id: "dbx-bilan", ph: 6, type: "revision", min: 45, flex: true,
    fr: "Bilan MyCertif : refaire tous les chapitres Databricks sous 80 % (onglet Progression : tableau des chapitres)", en: "MyCertif check: redo every Databricks chapter under 80 % (Progress tab: chapter table)", src: "MyCertif" });
  blanc("mc", "Examen blanc MyCertif", "MyCertif practice exam", 45, 90, "MyCertif · DBX_TEST", 400);
  const FX = [
    ["Révision ciblée : mode « Mes erreurs » de MyCertif sur l'onglet Databricks + relire les encadrés « À retenir » des chapitres ratés", "Targeted review: MyCertif “My mistakes” mode on the Databricks tab + re-read the key-points boxes of the chapters you missed", "MyCertif"],
    ["Révision par domaine : QCM « domaine » MyCertif (30 questions) puis fiche des pièges notés", "Review by domain: MyCertif “domain” quiz (30 questions) then your notes on the traps", "MyCertif"],
    ["Lab de consolidation : refaire dans Free Edition le hands-on du thème le plus raté au dernier examen blanc (Auto Loader, pipeline déclaratif, job, bundle ou droits Unity Catalog)", "Consolidation lab: redo in Free Edition the hands-on of the topic you missed most in the last practice exam (Auto Loader, declarative pipeline, job, bundle or Unity Catalog grants)", "Databricks Free Edition"],
    ["Révision syntaxe : COPY INTO, MERGE, CTAS, options Auto Loader, commandes `databricks bundle`, GRANT/REVOKE : réécrire chaque commande de mémoire", "Syntax review: COPY INTO, MERGE, CTAS, Auto Loader options, `databricks bundle` commands, GRANT/REVOKE: rewrite each command from memory", "MyCertif · Résumé chap. 10"],
  ];
  for (let k = 1; k <= 4; k++) {
    for (let j = 0; j < 3; j++) flex(`${k}${"abc"[j]}`, ...FX[(k + j - 1) % 4]);
    blanc("pe" + k, `Practice Exam ${k}`, `Practice Exam ${k}`, 55, 110, SRC_PE);
  }
  add({ id: "dbx-final", ph: 7, type: "revision", min: 60,
    fr: "Révision finale : tes notes de correction des 4 Practice Exams + le chapitre 9 (thèmes 2026)", en: "Final review: your review notes from the 4 Practice Exams + chapter 9 (2026 topics)", src: "MyCertif" });
  add({ id: "dbx-logi", ph: 7, type: "revision", min: 30,
    fr: "Logistique : vérifier la convocation et la pièce d'identité, faire le test système de la surveillance en ligne (webcam, micro, navigateur sécurisé). Se coucher tôt",
    en: "Logistics: check the booking and your ID, run the online proctoring system check (webcam, mic, secure browser). Go to bed early", src: "Databricks · inscription" });
  const r10 = readMin(10);
  add({ id: "dbx-eve", ph: 7, type: "revision", min: 90, eve: "dbx", bk: [BOOK, 10],
    fr: `Veille de l'examen : relire la fiche « À mémoriser » (chap. 10, ${r10} min), faire son quiz, puis une dernière passe « Mes erreurs » (45 min). Repos ensuite`,
    en: `Day before the exam: re-read the “Exam cheat sheet” (ch. 10, ${r10} min), take its quiz, then one last “My mistakes” pass (45 min). Then rest`,
    src: "MyCertif · Résumé · Databricks DEA chap. 10", srcEn: "MyCertif · Summaries · Databricks DEA ch. 10" });
  add({ id: "dbx-exam", ph: 7, type: "examen", min: 120, long: true, exam: "dbx",
    fr: "PASSAGE de l'examen Databricks Certified Data Engineer Associate (45 Q notées, 90 min, en anglais)", en: "Databricks Certified Data Engineer Associate EXAM (45 scored Q, 90 min, in English)", src: "Databricks · 200 $" });
  return T;
}
const TASKS = buildTasks();
const BY_ID = new Map(TASKS.map((t, i) => [t.id, i]));
const PTS = ["mc", "pe1", "pe2", "pe3", "pe4"];
const VIDEO_MIN = Math.round(LEC.reduce((a, x) => a + secOfLec(x[1]), 0) / 60);

/* ------------------------------------------------------------------ rythmes */
const PRESETS = {
  leger: { d: [60, 0, 0, 60, 0, 150, 60], fr: "Léger", en: "Light" },
  normal: { d: [60, 0, 60, 60, 0, 180, 60], fr: "Normal", en: "Normal" },
  intensif: { d: [60, 60, 60, 60, 0, 180, 150], fr: "Intensif", en: "Intensive" },
};
const DAY_OPTS = [0, 45, 60, 75, 90, 120, 150, 180, 240];
const HOLIDAYS = ["12-24", "12-25", "12-31", "01-01"];

const EXAM = { code: "Data Engineer Associate", name: "Databricks Certified Data Engineer Associate", q: 45, dur: 90, price: 200,
  pass: { fr: "Non publié (viser ≥ 80 % aux examens blancs)", en: "Not published (aim for ≥ 80 % in practice exams)" },
  lang: { fr: "Anglais, japonais, portugais (Brésil), coréen : pas de français", en: "English, Japanese, Portuguese (Brazil), Korean: no French" },
  domains: "Transformation 22 % · Ingestion 21 % · Lakeflow Jobs 16 % · Gouvernance 15 % · CI/CD 10 % · Dépannage 10 % · Plateforme 6 %",
  url: "https://www.databricks.com/learn/certification/data-engineer-associate" };
const RES = [
  { fr: "Databricks Certified Data Engineer Associate – cours (Udemy)", u: "https://www.udemy.com/course/databricks-certified-data-engineer-associate/" },
  { fr: "Practice Exams Data Engineer Associate – 4 × 55 Q (Udemy)", u: "https://www.udemy.com/course/practice-exams-databricks-certified-data-engineer-associate/" },
  { fr: "Page officielle de la certification (guide d'examen, inscription)", en: "Official certification page (exam guide, booking)", u: "https://www.databricks.com/learn/certification/data-engineer-associate" },
  { fr: "FAQ certification Databricks (repassage, validité)", en: "Databricks certification FAQ (retakes, validity)", u: "https://www.databricks.com/learn/certification/faq" },
  { fr: "Databricks Free Edition (pour les labs)", en: "Databricks Free Edition (for the labs)", u: "https://www.databricks.com/learn/free-edition" },
];

/* ------------------------------------------------------------------ textes */
const L = {
  fr: {
    title: "Cursus Databricks", tabPlan: "Planning", tabProg: "Progression", tabExams: "Examen", tabBudget: "Budget", tabRes: "Ressources",
    settings: "Réglages du planning", rhythm: "Rythme", custom: "Personnalisé", startDate: "Date de début", perWeek: "par semaine",
    holidays: "Pas de séance le 24, 25, 31 décembre et le 1er janvier",
    replan: "Recaler sur aujourd'hui", replanHelp: "Les séances non faites repartent d'aujourd'hui (en retard ou en avance, le planning se recale). Changer la date de début recalcule tout le planning depuis cette date.",
    askTitle: "Séance faite un autre jour", askBody: "Prévue le {p}, faite aujourd'hui ({d}). Recaler la suite du programme à partir d'aujourd'hui ?",
    askYes: "Oui, recaler la suite", askNo: "Non, garder les dates", startDone: "Planning recalculé depuis le {d}",
    replanDone: "Planning recalé à partir d'aujourd'hui", unanchor: "Annuler le recalage", reset: "Tout décocher",
    confirmReset: "Décocher toutes les séances du cursus Databricks et effacer les notes et scores ?", resetDone: "Cursus remis à zéro",
    search: "Rechercher une séance…", allPhases: "Toutes les phases", allTypes: "Tous les types", hideDone: "Masquer les séances faites", gotoNext: "Aller à la prochaine séance",
    week: "Semaine", sessions: "séances", tasks: "tâches", late: "en retard", note: "Note", addNote: "+ note", noteph: "Tes notes…", noResults: "Aucune séance ne correspond aux filtres.",
    launch: "Lancer le QCM", best: "meilleur", never: "pas encore fait", score: "Score %", scoreph: "ex. 78",
    kTasks: "Tâches faites", kHours: "Heures faites", kLate: "En retard", kNext: "Examen", of: "sur", inDays: "dans {n} j", today: "aujourd'hui",
    nextTitle: "Prochaine séance", markDone: "Tout marquer comme fait", nothingLeft: "Tout est fait. Bravo, certifié Databricks !", byPhase: "Progression par phase",
    phase: "Phase", total: "TOTAL", ptTitle: "Scores des examens blancs", ptHelp: "Objectif : ≥ 80 % sur chaque Practice Exam avant l'examen (le score de réussite n'est pas publié). Saisis le score dans la séance.",
    chTitle: "QCM MyCertif Databricks (meilleur score)", chHelp: "Calculé à partir de ton historique MyCertif. Vert : ≥ 80 %.",
    mile: "Jalon", mBooked: "Examen réservé le {d}", mBook: "Réserver l'examen pour le {d} (environ 3 semaines avant)",
    plannedDate: "Date prévue par le planning", bookedDate: "Date réservée", lastPt: "Dernier examen blanc prévu",
    okMargin: "✓ Programme fini à temps : {n} j de marge avant ton examen.", okSame: "✓ Ton examen tombe le jour prévu par le planning.",
    tightEnd: "Ton examen tombe {n} j avant la date prévue, mais après le dernier examen blanc : seules les révisions finales sont à resserrer.",
    shortPt: "Ton examen tombe avant la fin des examens blancs : il manque {n} j pour finir le programme à ce rythme.",
    suggest: "Rythme {r} ({h} h/sem) : programme fini le {d}.", apply: "Appliquer ce rythme", noFit: "Même en Intensif, le programme finit le {d} : décale l'examen ou ajoute des créneaux dans Réglages du planning.", registered: "Inscrit", passed: "Réussi",
    fmt: "Format", passMark: "Score de réussite", price: "Prix", language: "Langue", domains: "Domaines",
    examNote: "Guide d'examen 2026 (nouvelle version du 6 août 2026), vérifié le 02/12/2026 sur databricks.com. Repassage après 14 jours, chaque tentative est payante. Certification valable 2 ans.",
    budgetIntro: "Prix de l'examen : databricks.com. Les prix Udemy sont des estimations (prix soldé habituel) : corrige-les si besoin dans ta tête, le taux de change est réglable.",
    rate: "Taux de change (1 $ = x €)", item: "Poste", amount: "Montant", inEur: "En €", total2: "TOTAL (réussi du 1er coup)", retake: "Par repassage éventuel",
    resNote: `Les durées viennent du sommaire Udemy (63 sessions, ${fmtMin(VIDEO_MIN)} de vidéo). Chaque séance de cours prévoit autant de labs que de vidéo : tu regardes, puis tu refais les hands-on dans Databricks Free Edition.`,
    synced: "Synchronisé", syncing: "Synchronisation…", offline: "Hors ligne : enregistré ici", err: "Erreur de synchronisation", local: "Enregistré sur cet appareil",
    h: "h", free: "Créneau libre (rattrapage)",
    lsTitle: "Écoute en parallèle", lsHelp: "en plus de la séance, dans les transports, au sport…", lsOpt: "Écoute du résumé Databricks 40 min par jour (en plus de la séance de travail)",
    lsPart: "de {a} à {z} min sur {n}", lsPass: "tour {n}", lsListen: "Écouter", lsResume: "Reprendre l'écoute", lsRead: "Lire", openBook: "Ouvrir le résumé", kListen: "Écoute faite",
  },
  en: {
    title: "Databricks path", tabPlan: "Schedule", tabProg: "Progress", tabExams: "Exam", tabBudget: "Budget", tabRes: "Resources",
    settings: "Schedule settings", rhythm: "Pace", custom: "Custom", startDate: "Start date", perWeek: "per week",
    holidays: "No session on Dec 24, 25, 31 and Jan 1",
    replan: "Re-plan from today", replanHelp: "Sessions not done restart from today (late or ahead, the schedule follows). Changing the start date recomputes the whole schedule from that date.",
    askTitle: "Session done on another day", askBody: "Planned for {p}, done today ({d}). Shift the rest of the programme from today?",
    askYes: "Yes, shift the rest", askNo: "No, keep the dates", startDone: "Schedule recomputed from {d}",
    replanDone: "Schedule re-planned from today", unanchor: "Undo re-plan", reset: "Uncheck all",
    confirmReset: "Uncheck every Databricks session and clear notes and scores?", resetDone: "Path reset",
    search: "Search sessions…", allPhases: "All phases", allTypes: "All types", hideDone: "Hide completed sessions", gotoNext: "Go to next session",
    week: "Week", sessions: "sessions", tasks: "tasks", late: "overdue", note: "Note", addNote: "+ note", noteph: "Your notes…", noResults: "No session matches the filters.",
    launch: "Start the quiz", best: "best", never: "not done yet", score: "Score %", scoreph: "e.g. 78",
    kTasks: "Tasks done", kHours: "Hours done", kLate: "Overdue", kNext: "Exam", of: "of", inDays: "in {n} d", today: "today",
    nextTitle: "Next session", markDone: "Mark all done", nothingLeft: "All done. Congratulations, Databricks certified!", byPhase: "Progress by phase",
    phase: "Phase", total: "TOTAL", ptTitle: "Practice exam scores", ptHelp: "Goal: ≥ 80 % on every Practice Exam before the exam (the passing score is not published). Enter the score in the session.",
    chTitle: "MyCertif Databricks quizzes (best score)", chHelp: "Computed from your MyCertif history. Green: ≥ 80 %.",
    mile: "Milestone", mBooked: "Exam booked on {d}", mBook: "Book the exam for {d} (about 3 weeks ahead)",
    plannedDate: "Date from the schedule", bookedDate: "Booked date", lastPt: "Last practice exam planned",
    okMargin: "✓ Programme done in time: {n} d of margin before your exam.", okSame: "✓ Your exam falls on the planned day.",
    tightEnd: "Your exam is {n} d before the planned date, but after the last practice exam: only the final review needs squeezing.",
    shortPt: "Your exam falls before the end of the practice exams: {n} d short to finish the programme at this pace.",
    suggest: "{r} pace ({h} h/week): programme done on {d}.", apply: "Use this pace", noFit: "Even at Intensive pace the programme ends on {d}: move the exam or add slots in the schedule settings.", registered: "Registered", passed: "Passed",
    fmt: "Format", passMark: "Passing score", price: "Price", language: "Language", domains: "Domains",
    examNote: "2026 exam guide (new version of 6 Aug 2026), checked on 2 Dec 2026 on databricks.com. Retake after 14 days, every attempt is paid. Valid 2 years.",
    budgetIntro: "Exam price: databricks.com. Udemy prices are estimates (usual sale price). The exchange rate can be adjusted.",
    rate: "Exchange rate ($1 = x €)", item: "Item", amount: "Amount", inEur: "In €", total2: "TOTAL (passed first time)", retake: "Per possible retake",
    resNote: `Durations come from the Udemy outline (63 lectures, ${fmtMin(VIDEO_MIN)} of video). Each course session plans as much lab time as video: watch, then redo the hands-on in Databricks Free Edition.`,
    synced: "Synced", syncing: "Syncing…", offline: "Offline: saved here", err: "Sync error", local: "Saved on this device",
    h: "h", free: "Free slot (catch-up)",
    lsTitle: "Listening on the side", lsHelp: "on top of the session: commute, gym…", lsOpt: "Listen to the Databricks summary 40 min a day (on top of the work session)",
    lsPart: "min {a} to {z} of {n}", lsPass: "round {n}", lsListen: "Listen", lsResume: "Resume listening", lsRead: "Read", openBook: "Open the summary", kListen: "Listening done",
  },
};
const BUDGET = [
  { fr: "Udemy – cours Data Engineer Associate", en: "Udemy – Data Engineer Associate course", amt: 12.99, cur: "€", st: { fr: "Estimation (prix soldé habituel)", en: "Estimate (usual sale price)" } },
  { fr: "Udemy – Practice Exams (4 × 55 Q)", en: "Udemy – Practice Exams (4 × 55 Q)", amt: 12.99, cur: "€", st: { fr: "Estimation (prix soldé habituel)", en: "Estimate (usual sale price)" } },
  { fr: "Examen Databricks Data Engineer Associate", en: "Databricks Data Engineer Associate exam", amt: 200, cur: "$", st: { fr: "Vérifié databricks.com", en: "Checked databricks.com" } },
  { fr: "Databricks Free Edition pour les labs", en: "Databricks Free Edition for the labs", amt: 0, cur: "€", st: { fr: "Gratuit", en: "Free" } },
];

/* ------------------------------------------------------------------ état */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parseD = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (b, n) => { const d = new Date(b); d.setDate(d.getDate() + n); return d; };
const todayD = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const LS_IDS = { has: id => /^ls-[1-9]-b\d{1,2}-\d{1,3}$/.test(id) };

export function defaultDbx() {
  return { v: 1, start: "2026-12-07", preset: "normal", days: PRESETS.normal.d.slice(), hol: true, rate: 0.86,
    done: {}, notes: {}, scores: {}, heard: {}, listen: true, anchor: null, pins: {}, exam: {} };
}
export function normalizeDbx(s) {
  const o = defaultDbx();
  if (!s || typeof s !== "object") return o;
  if (typeof s.start === "string" && DATE_RE.test(s.start)) o.start = s.start;
  if (PRESETS[s.preset] || s.preset === "custom") o.preset = s.preset;
  if (Array.isArray(s.days) && s.days.length === 7 && s.days.every(n => DAY_OPTS.includes(n)) && s.days.some(n => n > 0)) o.days = s.days.slice();
  if (o.preset !== "custom") o.days = PRESETS[o.preset].d.slice();
  if (typeof s.hol === "boolean") o.hol = s.hol;
  if (typeof s.rate === "number" && isFinite(s.rate) && s.rate > 0) o.rate = s.rate;
  for (const k of ["done", "notes", "scores"]) if (s[k] && typeof s[k] === "object") for (const id in s[k]) {
    if (!BY_ID.has(id)) continue; const v = s[k][id];
    if (k === "done" && (v === true || typeof v === "number")) o.done[id] = v === true ? 1 : v;
    if (k === "notes" && typeof v === "string" && v.trim()) o.notes[id] = v.slice(0, 5000);
    if (k === "scores" && typeof v === "number" && v >= 0 && v <= 100) o.scores[id] = v;
  }
  if (s.heard && typeof s.heard === "object") for (const id in s.heard) if (LS_IDS.has(id) && typeof s.heard[id] === "number") o.heard[id] = s.heard[id];
  if (typeof s.listen === "boolean") o.listen = s.listen;
  if (s.anchor && DATE_RE.test(s.anchor.date || "") && BY_ID.has(s.anchor.id)) o.anchor = { date: s.anchor.date, id: s.anchor.id };
  if (s.pins && typeof s.pins === "object") for (const id in s.pins) if (BY_ID.has(id) && o.done[id] && DATE_RE.test(s.pins[id])) o.pins[id] = s.pins[id];
  const x = s.exam || {}; o.exam = { registered: !!x.registered, passed: !!x.passed, ...(DATE_RE.test(x.date || "") ? { date: x.date } : {}) };
  return o;
}

/* ------------------------------------------------------------------ calcul du planning (même règle que le cursus AWS) */
export function schedule(S) {
  const cap = d => { if (S.hol && HOLIDAYS.includes(iso(d).slice(5))) return 0; return S.days[(d.getDay() + 6) % 7] || 0; };
  const maxCap = Math.max(...S.days);
  const sessions = [], at = new Array(TASKS.length).fill(null);
  const queue = TASKS.map((t, i) => i).filter(i => !TASKS[i].eve);
  const anchorIdx = S.anchor ? BY_ID.get(S.anchor.id) : -1;
  let d = parseD(S.start), guard = 0, anchored = anchorIdx < 0;
  const place = (ses, qi) => { const i = queue[qi]; ses.tasks.push(i); ses.min += TASKS[i].min; at[i] = sessions.length; queue.splice(qi, 1); return TASKS[i]; };
  const pins = S.pins || {}, pinOf = i => pins[TASKS[i].id];
  const flexAt = room => { for (let n = 1; n < queue.length; n++) { const x = TASKS[queue[n]]; if (x.long) return -1; if (x.flex && !pins[x.id] && x.min <= room + 10) return n; } return -1; };
  while (queue.length && guard++ < 5000) {
    if (!anchored && queue[0] >= anchorIdx) { anchored = true; d = parseD(S.anchor.date); }
    if (pinOf(queue[0])) {
      const pd = pinOf(queue[0]), ses = { date: parseD(pd), tasks: [], min: 0 };
      while (queue.length && pinOf(queue[0]) === pd) place(ses, 0);
      const last = sessions[sessions.length - 1];
      if (last && iso(last.date) === pd && !last.free) { ses.tasks.forEach(i => { at[i] = sessions.length - 1; }); last.tasks.push(...ses.tasks); last.min += ses.min; }
      else sessions.push(ses);
      d = addDays(parseD(pd), 1); continue;
    }
    const c = cap(d);
    if (c > 0) {
      const ses = { date: new Date(d), tasks: [], min: 0 };
      while (queue.length && ses.min < c && !pinOf(queue[0])) {
        const h = TASKS[queue[0]], room = c - ses.min;
        if (!ses.tasks.length) {
          if (h.long && h.min > c + 10 && c < Math.min(maxCap, h.min)) { const j = flexAt(room); if (j > 0) { place(ses, j); continue; } break; }
          if (place(ses, 0).exam) break;
          continue;
        }
        if (h.exam) break;
        if (h.min <= room + 10) { place(ses, 0); continue; }
        if (h.long) { const j = flexAt(room); if (j > 0) { place(ses, j); continue; } }
        break;
      }
      sessions.push(ses.tasks.length ? ses : { ...ses, free: true });
    }
    d = addDays(d, 1);
  }
  // révision de la veille : posée le jour d'avant l'examen calculé
  TASKS.forEach((x, i) => {
    if (!x.eve) return;
    const ei = at[BY_ID.get("dbx-exam")]; if (ei == null) return;
    const day = iso(addDays(sessions[ei].date, -1));
    let k = sessions.findIndex(s => iso(s.date) === day);
    if (k < 0) { k = sessions.findIndex(s => iso(s.date) > day); const ses = { date: parseD(day), tasks: [], min: 0 }; if (k < 0) { sessions.push(ses); k = sessions.length - 1; } else sessions.splice(k, 0, ses); }
    const s = sessions[k]; delete s.free; s.tasks.push(i); s.min += x.min;
    at.fill(null); sessions.forEach((s2, k2) => s2.tasks.forEach(j => { at[j] = k2; }));
  });
  return { sessions, at };
}

/* ------------------------------------------------------------------ écoute du résumé (40 min par jour, en plus de la séance) */
// Dans l'ordre du livre ; chaque passage complet = 1 tour (les 10 chapitres font environ 4 h 30 à 155 mots/min).
const LISTEN_DAY = 40, LISTEN_WPM = 155;
const lsTitle = (n, en) => `Alhussein ${en ? "ch." : "chap."} ${n} · ${BK_T[n - 1][en ? 1 : 0]}`;
const lsLen = n => Math.max(1, Math.round(LW[n - 1] / LISTEN_WPM));
export function listenPlan(p) {
  const c = { pass: 1, i: 0, at: 0 }, out = new Array(p.sessions.length).fill(null);
  p.sessions.forEach((s, k) => {
    if (s.tasks.some(i => TASKS[i].exam || TASKS[i].eve)) return;
    const day = []; let need = LISTEN_DAY;
    while (need > 0 && c.pass <= 9) {
      const n = c.i + 1, len = lsLen(n);
      if (c.at === 0 && day.length && need < 8) break;
      let take = Math.min(need, len - c.at);
      if (len - c.at - take < 5) take = len - c.at;
      day.push({ id: `ls-${c.pass}-b${n}-${c.at}`, b: BOOK, n, from: c.at, to: c.at + take, len, pass: c.pass, min: take });
      need -= take; c.at += take;
      if (c.at >= len) { c.at = 0; c.i++; if (c.i >= LW.length) { c.i = 0; c.pass++; } }
    }
    if (day.length) out[k] = day;
  });
  return out;
}

/* ------------------------------------------------------------------ module (mêmes classes CSS que le cursus AWS) */
export function createDbxPlan({ getLang, esc, toast, getData, setData, statusOf, startChapter, chapterBest, heardAt }) {
  let S = normalizeDbx(getData());
  let tab = (() => { try { return localStorage.getItem("mycertif-dbx-tab") || "plan"; } catch { return "plan"; } })();
  let root = null, openWeeks = null, plan = null, lplan = null;
  const filters = { q: "", phase: "", type: "", hide: false };
  const lang = () => (getLang() === "en" ? "en" : "fr");
  const t = (k, v) => { let s = L[lang()][k] ?? k; if (v) for (const x in v) s = s.replace(`{${x}}`, v[x]); return s; };
  const tl = o => (lang() === "en" ? o.en || o.fr : o.fr);
  const locale = () => (lang() === "fr" ? "fr-FR" : "en-GB");
  const fmtShort = d => d.toLocaleDateString(locale(), { day: "2-digit", month: "2-digit", year: "numeric" });
  const fmtDow = d => d.toLocaleDateString(locale(), { weekday: "short" });
  const fmtLong = d => d.toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const num = (n, dg = 1) => Number(n).toLocaleString(locale(), { maximumFractionDigits: dg });
  const num2 = n => Number(n).toLocaleString(locale(), { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
  const money = (n, cur) => (cur === "$" ? (lang() === "fr" ? num2(n) + " $" : "$" + num2(n)) : (lang() === "fr" ? num2(n) + " €" : "€" + num2(n)));
  const pct = n => Math.round(n * 100) + " %";
  const phL = p => PHASES[p][lang() === "en" ? 1 : 0];
  const typeL = x => TYPE_L[x][lang() === "en" ? 1 : 0];
  const isDone = i => !!S.done[TASKS[i].id];

  function save() { setData(JSON.parse(JSON.stringify(S))); plan = null; lplan = null; }
  function reload() { S = normalizeDbx(getData()); plan = null; lplan = null; openWeeks = null; if (root) render(); }
  const P = () => plan || (plan = schedule(S));
  const LP = () => (S.listen ? lplan || (lplan = listenPlan(P())) : []);
  function listenHtml(k) {
    const day = LP()[k]; if (!day) return "";
    const en = lang() === "en", m = day.reduce((a, x) => a + x.min, 0);
    return `<div class="aw-listen"><div class="mono small aw-ls-h">🎧 ${esc(t("lsTitle"))} · ${fmtMin(m)} <span class="muted">· ${esc(t("lsHelp"))}</span></div>
      ${day.map(x => { const h = !!S.heard[x.id], rng = x.min < x.len ? `|${(x.from / x.len).toFixed(4)}~${(x.to / x.len).toFixed(4)}` : "";
        const f = heardAt ? heardAt(x.b, x.n) : -1, go = f != null && f >= 0 ? (x.min >= x.len || (f >= x.from / x.len - 0.01 && f < x.to / x.len)) : f === null && x.min >= x.len;
        return `<div class="aw-ls-row${h ? " done" : ""}"><label class="sv-cb"><input type="checkbox" data-aw-heard="${x.id}" ${h ? "checked" : ""} aria-label="${esc(lsTitle(x.n, en))}"><span></span></label>
          <div class="aw-ls-t">${esc(lsTitle(x.n, en))}<span class="mono muted small"> · ${x.min < x.len ? esc(t("lsPart", { a: x.from, z: x.to, n: x.len })) : fmtMin(x.min)}${x.pass > 1 ? " · " + esc(t("lsPass", { n: x.pass })) : ""}</span></div>
          <div class="aw-ls-b"><button class="btn btn-ghost btn-xs" data-aw-listen="${x.b}|${x.n}${rng}">🎧 ${esc(t(go ? "lsResume" : "lsListen"))}</button><button class="btn btn-ghost btn-xs" data-aw-read="${x.b}|${x.n}${rng}">📖 ${esc(t("lsRead"))}</button></div></div>`; }).join("")}
    </div>`;
  }
  const dateOf = i => { const p = P(); return p.at[i] == null ? null : p.sessions[p.at[i]].date; };
  const weekOf = d => Math.floor((d - parseD(S.start)) / 864e5 / 7) + 1;
  function stats() {
    let n = 0, m = 0, M = 0, late = 0; const today = todayD();
    TASKS.forEach((x, i) => { M += x.min; if (isDone(i)) { n++; m += x.min; } else { const d = dateOf(i); if (d && d < today) late++; } });
    return { n, N: TASKS.length, h: m / 60, H: M / 60, late };
  }
  const nextIndex = () => TASKS.findIndex((x, i) => !isDone(i));
  const examDate = () => dateOf(BY_ID.get("dbx-exam"));
  const weeklyMin = () => S.days.reduce((a, b) => a + b, 0);

  const TABS = [["plan", "tabPlan"], ["prog", "tabProg"], ["exams", "tabExams"], ["budget", "tabBudget"], ["res", "tabRes"]];
  function render(el) {
    if (el) root = el;
    if (!root) return;
    const s = stats(), st = statusOf(), p = Math.round((s.n / s.N) * 100), e = examDate();
    root.innerHTML = `
    <section class="sv aw">
      <div class="sv-head">
        <div class="sv-ring" style="--p:${p}"><span class="mono">${p}%</span></div>
        <div class="sv-head-txt">
          <div class="sv-head-logos">${certLogo("dbx", 56, "", false)}</div>
          <p class="mono kicker">&gt; databricks certification --data-engineer-associate</p>
          <h1 class="glitch">${esc(t("title"))}</h1>
          <p class="muted sv-sub">Data Engineer Associate ${e ? "· " + esc(fmtShort(e)) : ""} · ${s.n}/${s.N} ${esc(t("tasks"))} · ${num(s.H)} ${t("h")}
            <span class="sv-status mono ${st}">${st ? (st === "synced" || st === "local" ? "✓ " : st === "syncing" ? "⟳ " : "⚠ ") + esc(t(st)) : ""}</span></p>
        </div>
      </div>
      <div class="seg sv-tabs" role="tablist">${TABS.map(([k, l]) => `<button class="seg-btn" role="tab" data-aw-tab="${k}" aria-pressed="${tab === k}" aria-selected="${tab === k}">${esc(t(l))}</button>`).join("")}</div>
      <div id="aw-body">${tab === "plan" ? planHtml() : tab === "prog" ? progHtml() : tab === "exams" ? examsHtml() : tab === "budget" ? budgetHtml() : resHtml()}</div>
    </section>`;
    bind();
  }

  function settingsHtml() {
    const wm = weeklyMin(), DAYS = lang() === "fr" ? ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"] : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const presetBtn = k => { const pr = PRESETS[k], h = pr.d.reduce((a, b) => a + b, 0) / 60; return `<button class="seg-btn" data-preset="${k}" aria-pressed="${S.preset === k}">${esc(tl(pr))} · ${num(h)} ${t("h")}</button>`; };
    return `<details class="panel sv-settings" ${S.preset === "custom" ? "open" : ""}><summary class="mono">⚙ ${esc(t("settings"))} <span class="muted">· ${num(wm / 60)} ${t("h")} ${esc(t("perWeek"))} · ${esc(fmtShort(parseD(S.start)))}</span></summary>
      <div class="sv-set-row">
        <div class="sv-field"><span class="mono">${esc(t("rhythm"))}</span><div class="seg sv-scen">${Object.keys(PRESETS).map(presetBtn).join("")}<button class="seg-btn" data-preset="custom" aria-pressed="${S.preset === "custom"}">${esc(t("custom"))}</button></div></div>
        <label class="sv-field"><span class="mono">${esc(t("startDate"))}</span><input type="date" id="aw-start" value="${S.start}"></label>
      </div>
      <div class="aw-days">${DAYS.map((dn, k) => `<label class="sv-field"><span class="mono">${dn}</span><select data-day="${k}">${DAY_OPTS.map(m => `<option value="${m}" ${S.days[k] === m ? "selected" : ""}>${m ? (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}` : `${m}min`) : "—"}</option>`).join("")}</select></label>`).join("")}</div>
      <div class="sv-set-row">
        <label class="sv-chk"><input type="checkbox" id="aw-hol" ${S.hol ? "checked" : ""}> ${esc(t("holidays"))}</label>
        <label class="sv-chk"><input type="checkbox" id="aw-listen-on" ${S.listen ? "checked" : ""}> 🎧 ${esc(t("lsOpt"))}</label>
      </div>
      <div class="sv-set-row aw-actions">
        <button class="btn btn-primary btn-sm" id="aw-replan">↻ ${esc(t("replan"))}</button>
        ${S.anchor ? `<button class="btn btn-ghost btn-sm" id="aw-unanchor">${esc(t("unanchor"))}</button>` : ""}
        <button class="btn btn-ghost btn-sm" id="aw-reset">${esc(t("reset"))}</button>
      </div>
      <p class="muted small">${esc(t("replanHelp"))}</p>
    </details>`;
  }

  function milestones() {
    const out = [], e = examDate();
    if (e && !S.exam.registered) out.push({ d: addDays(e, -21), txt: t("mBook", { d: fmtShort(e) }) });
    if (S.exam.date && !S.exam.passed) out.push({ d: parseD(S.exam.date), txt: t("mBooked", { d: fmtLong(parseD(S.exam.date)) }) });
    return out;
  }

  function taskHtml(i) {
    const x = TASKS[i], done = isDone(i), note = S.notes[x.id] || "";
    let extra = "";
    if (x.ch && startChapter) {
      const b = chapterBest(x.ch);
      extra += `<button class="btn btn-ghost btn-xs" data-aw-ch="${x.ch}">▶ ${esc(t("launch"))}</button><span class="mono small ${b >= 80 ? "aw-ok" : "muted"}">${b >= 0 ? `${esc(t("best"))} ${b} %` : esc(t("never"))}</span>`;
    }
    if (x.bk) extra += `<button class="btn btn-ghost btn-xs" data-aw-listen="${x.bk[0]}|${x.bk[1]}">🎧 ${esc(t(heardAt && heardAt(x.bk[0], x.bk[1]) !== -1 ? "lsResume" : "lsListen"))}</button><a class="btn btn-ghost btn-xs" href="#/resumes/${x.bk[0]}/${x.bk[1]}">📖 ${esc(t("openBook"))}</a>`;
    if (x.pt) extra += `<label class="aw-score mono small">${esc(t("score"))} <input type="number" min="0" max="100" inputmode="numeric" data-aw-score="${x.id}" value="${S.scores[x.id] ?? ""}" placeholder="${esc(t("scoreph"))}"></label>`;
    return `<div class="aw-task${done ? " done" : ""}" id="aw-t-${i}">
      <label class="sv-cb"><input type="checkbox" data-aw-done="${i}" ${done ? "checked" : ""} aria-label="${esc(tl(x))}"><span></span></label>
      <div class="aw-tbody"><div class="sv-content"><span class="sv-badge mono aw-t-${x.type}">${esc(typeL(x.type))}</span>${esc(tl(x))} <span class="mono muted small">· ${fmtMin(x.min)}</span></div>
        <div class="muted small">${esc(lang() === "en" ? x.srcEn || x.src : x.src)}</div>
        ${extra ? `<div class="aw-extra">${extra}</div>` : ""}
        ${note ? `<div class="sv-note-prev mono">${esc(note)}</div>` : ""}
        ${videoSlot(`dbx:${x.id}`, `Suivi Databricks · ${tl(x)}`, "#/suivi", true)}</div>
      <div class="sv-notecell">${videoAddBtn(`dbx:${x.id}`)}<button class="btn btn-ghost btn-xs${note ? " on" : ""}" data-aw-note="${i}">${note ? "✎ " + esc(t("note")) : esc(t("addNote"))}</button></div>
    </div>`;
  }

  function planHtml() {
    const p = P(), q = filters.q.trim().toLowerCase(), today = todayD(), weeks = new Map();
    p.sessions.forEach((s, k) => { const w = weekOf(s.date); if (!weeks.has(w)) weeks.set(w, []); weeks.get(w).push(k); });
    const ni = nextIndex(), nw = ni >= 0 && dateOf(ni) ? weekOf(dateOf(ni)) : null;
    if (openWeeks === null) { openWeeks = new Set(); if (nw !== null) { openWeeks.add(nw); openWeeks.add(nw + 1); } }
    const ms = milestones();
    let html = "", shown = 0;
    for (const [w, ks] of weeks) {
      const allT = ks.flatMap(k => p.sessions[k].tasks);
      if (!allT.length) continue;
      const visT = new Set(allT.filter(i => {
        const x = TASKS[i];
        if (filters.phase && String(x.ph) !== filters.phase) return false; if (filters.type && x.type !== filters.type) return false; if (filters.hide && isDone(i)) return false;
        if (q) { const hay = [x.fr, x.en, x.src, phL(x.ph), typeL(x.type), S.notes[x.id] || ""].join(" ").toLowerCase(); if (!hay.includes(q)) return false; }
        return true;
      }));
      if (!visT.size) continue; shown += visT.size;
      const dn = allT.filter(isDone).length, monday = addDays(parseD(S.start), (w - 1) * 7);
      const hrs = allT.reduce((a, i) => a + TASKS[i].min, 0) / 60;
      const phases = [...new Set(allT.map(i => TASKS[i].ph))].map(phL).join(" · ");
      const open = q || filters.phase || filters.type || openWeeks.has(w);
      const wms = ms.filter(m => m.d >= monday && m.d < addDays(monday, 7) || (w === weeks.keys().next().value && m.d < monday));
      html += `<details class="sv-week" data-week="${w}" ${open ? "open" : ""}><summary>
        <span class="sv-wk-title mono">${esc(t("week"))} ${w}</span><span class="sv-wk-meta mono muted">${fmtShort(monday)} – ${fmtShort(addDays(monday, 6))} · ${ks.filter(k => p.sessions[k].tasks.length).length} ${esc(t("sessions"))} · ${num(hrs)} ${t("h")}</span>
        <span class="sv-wk-phase mono">${esc(phases)}</span><span class="sv-wk-prog mono"><span class="bar"><span style="width:${(dn / allT.length) * 100}%"></span></span>${dn}/${allT.length}</span></summary>
        ${wms.map(m => `<div class="aw-mile mono">★ ${esc(t("mile"))} · ${esc(m.txt)}</div>`).join("")}`;
      for (const k of ks) {
        const s = p.sessions[k], tv = s.tasks.filter(i => visT.has(i));
        if (!tv.length && !(s.free && !q && !filters.phase && !filters.type && !filters.hide)) continue;
        const sDone = s.tasks.length && s.tasks.every(isDone), late = !sDone && s.tasks.length && s.date < today, isT = s.date.getTime() === today.getTime();
        const exam = s.tasks.some(i => TASKS[i].exam);
        html += `<div class="aw-sess${sDone ? " done" : ""}${isT ? " today" : ""}${exam ? " exam" : ""}${s.free ? " free" : ""}">
          <div class="aw-sh"><div class="sv-date mono"><span class="sv-dow">${esc(fmtDow(s.date))}</span> ${fmtShort(s.date)}</div>
          <div class="sv-dur mono">${s.free ? "" : fmtMin(s.min)}</div>${exam ? certLogo("dbx", 34) : ""}${late ? `<span class="sv-late mono">${esc(t("late"))}</span>` : ""}</div>
          ${s.free ? `<div class="muted small mono aw-free">${esc(t("free"))}</div>` : tv.map(i => taskHtml(i)).join("")}
          ${q || filters.phase || filters.type ? "" : listenHtml(k)}
        </div>`;
      }
      html += `</details>`;
    }
    const phs = [...new Set(TASKS.map(x => x.ph))];
    return `${settingsHtml()}
      <div class="sv-filters">
        <input type="search" id="aw-q" placeholder="${esc(t("search"))}" value="${esc(filters.q)}">
        <select id="aw-phase"><option value="">${esc(t("allPhases"))}</option>${phs.map(x => `<option value="${x}" ${filters.phase === String(x) ? "selected" : ""}>${esc(phL(x))}</option>`).join("")}</select>
        <select id="aw-type"><option value="">${esc(t("allTypes"))}</option>${TYPES.map(x => `<option value="${x}" ${filters.type === x ? "selected" : ""}>${esc(typeL(x))}</option>`).join("")}</select>
        <label class="sv-chk"><input type="checkbox" id="aw-hide" ${filters.hide ? "checked" : ""}> ${esc(t("hideDone"))}</label>
        <button class="btn btn-ghost btn-sm" id="aw-goto">${esc(t("gotoNext"))}</button>
      </div>
      <div id="aw-weeks">${shown ? html : `<div class="panel muted mono" style="text-align:center">${esc(t("noResults"))}</div>`}</div>`;
  }

  function ptChart() {
    const W = 320, H = 150, bw = W / PTS.length;
    const bars = PTS.map((k, j) => { const v = S.scores["dbx-" + k]; const h = v == null ? 0 : (v / 100) * (H - 30);
      const lab = k === "mc" ? "MC" : "#" + k.slice(2);
      return `<g><rect x="${j * bw + 6}" y="${H - 18 - h}" width="${bw - 12}" height="${h}" rx="4" class="${v >= 80 ? "aw-bar-ok" : "aw-bar"}"></rect>
        <text x="${j * bw + bw / 2}" y="${H - 4}" text-anchor="middle" class="aw-ax">${lab}</text>
        ${v != null ? `<text x="${j * bw + bw / 2}" y="${H - 22 - h}" text-anchor="middle" class="aw-val">${v}</text>` : ""}</g>`; }).join("");
    const y80 = H - 18 - 0.8 * (H - 30);
    return `<svg viewBox="0 0 ${W} ${H}" class="aw-chart" role="img" aria-label="Databricks"><line x1="0" x2="${W}" y1="${y80}" y2="${y80}" class="aw-80"></line><text x="${W - 2}" y="${y80 - 3}" text-anchor="end" class="aw-ax">80 %</text>${bars}</svg>`;
  }

  function progHtml() {
    const s = stats(), today = todayD();
    const ed = S.exam.passed ? null : S.exam.date ? parseD(S.exam.date) : examDate();
    const kpi = (l, v, sub = "") => `<div class="stat"><span class="stat-val mono">${v}</span><span class="stat-lbl">${esc(l)}</span>${sub ? `<span class="stat-lbl">${sub}</span>` : ""}</div>`;
    const ni = nextIndex();
    let next;
    if (ni < 0) next = `<p>${esc(t("nothingLeft"))}</p>`;
    else {
      const p = P(), k = p.at[ni], ses = p.sessions[k], d = ses.date;
      next = `<div class="aw-next-h mono muted small">${esc(fmtLong(d))} · ${fmtMin(ses.min)}${d < today ? ` <span class="sv-late">${esc(t("late"))}</span>` : ""}</div>
        ${ses.tasks.filter(i => !isDone(i)).map(i => taskHtml(i)).join("")}
        ${listenHtml(k)}
        <button class="btn btn-primary btn-sm" id="aw-mark-next" data-sess="${k}">✓ ${esc(t("markDone"))}</button>`;
    }
    let rowsH = "", tot = { n: 0, d: 0, h: 0, hd: 0 };
    for (const ph of [...new Set(TASKS.map(x => x.ph))]) {
      let n = 0, d = 0, h = 0, hd = 0; TASKS.forEach((x, i) => { if (x.ph !== ph) return; n++; h += x.min; if (isDone(i)) { d++; hd += x.min; } });
      tot.n += n; tot.d += d; tot.h += h; tot.hd += hd;
      rowsH += `<tr><td>${esc(phL(ph))}</td><td class="num">${d}/${n}</td><td class="num">${num(hd / 60)}/${num(h / 60)}</td><td class="num">${pct(h ? hd / h : 0)}</td></tr>`;
    }
    const chGrid = [401, 402, 403, 404, 405, 406, 407, 408, 409].map(c => { const b = chapterBest(c), n = c - 400;
      return `<button class="aw-chip mono ${b >= 80 ? "ok" : b >= 0 ? "ko" : ""}" data-aw-ch="${c}" title="${esc(n <= 8 ? BK_T[n - 1][lang() === "en" ? 1 : 0] : QCM_T[409][lang() === "en" ? 1 : 0])}">CH${String(n).padStart(2, "0")}<b>${b >= 0 ? b + "%" : "–"}</b></button>`; }).join("");
    const days = ed ? Math.round((ed - today) / 864e5) : null;
    let lsK = "";
    if (S.listen) { let LL = 0, HH = 0; LP().forEach(d => d && d.forEach(x => { LL += x.min; if (S.heard[x.id]) HH += x.min; })); lsK = kpi("🎧 " + t("kListen"), `${num(HH / 60)}<small> ${t("h")}</small>`, `${t("of")} ${num(LL / 60)} ${t("h")}`); }
    return `<div class="stats sv-stats">
        ${kpi(t("kTasks"), `${s.n}<small>/${s.N}</small>`)}
        ${kpi(t("kHours"), `${num(s.h)}<small> ${t("h")}</small>`, `${t("of")} ${num(s.H)} ${t("h")} · ${pct(s.h / s.H)}`)}
        ${kpi(t("kLate"), `${s.late}`)}
        ${lsK}
        ${kpi(t("kNext"), ed ? esc(fmtShort(ed)) : "—", ed ? esc(days === 0 ? t("today") : t("inDays", { n: days })) : "")}
      </div>
      <div class="sv-grid">
        <div class="panel sv-span"><h3 class="section-title mono">// ${esc(t("nextTitle"))}</h3>${next}</div>
        <div class="panel"><h3 class="section-title mono">// ${esc(t("ptTitle"))}</h3>
          <div class="aw-charts"><div><p class="mono small">${certLogo("dbx", 28)}Data Engineer Associate</p>${ptChart()}</div></div>
          <p class="muted small">${esc(t("ptHelp"))}</p></div>
        <div class="panel"><h3 class="section-title mono">// ${esc(t("chTitle"))}</h3><div class="aw-chips">${chGrid}</div><p class="muted small">${esc(t("chHelp"))}</p></div>
        <div class="panel sv-span"><h3 class="section-title mono">// ${esc(t("byPhase"))}</h3><div class="sv-tw"><table><thead><tr><th>${esc(t("phase"))}</th><th class="num">${esc(t("tasks"))}</th><th class="num">${esc(t("h"))}</th><th class="num">%</th></tr></thead>
          <tbody>${rowsH}<tr class="sv-total"><td>${esc(t("total"))}</td><td class="num">${tot.d}/${tot.n}</td><td class="num">${num(tot.hd / 60)}/${num(tot.h / 60)}</td><td class="num">${pct(tot.hd / tot.h)}</td></tr></tbody></table></div></div>
      </div>`;
  }

  function examsHtml() {
    const e = EXAM, st = S.exam, pd = examDate(), lastPt = dateOf(BY_ID.get("dbx-pe4-c2"));
    let margin = "";
    if (st.date && pd && !st.passed) {
      const b = parseD(st.date), n = Math.round((b - pd) / 864e5);
      if (n > 0) margin = `<p class="small aw-ok">${esc(t("okMargin", { n }))}</p>`;
      else if (n === 0) margin = `<p class="small aw-ok">${esc(t("okSame"))}</p>`;
      else if (lastPt && b > lastPt) margin = `<p class="small aw-warn">${esc(t("tightEnd", { n: -n }))}</p>`;
      else {
        let fit = null, last = null;
        for (const k of Object.keys(PRESETS)) {
          const sc = schedule({ ...S, preset: k, days: PRESETS[k].d.slice() }), ei = sc.at[BY_ID.get("dbx-exam")];
          const ed = ei == null ? null : sc.sessions[ei].date; last = { k, ed };
          if (ed && ed <= b && PRESETS[k].d.reduce((a, x) => a + x, 0) > weeklyMin()) { fit = { k, ed }; break; }
        }
        margin = `<p class="small aw-warn">${esc(t("shortPt", { n: -n }))}</p>` + (fit
          ? `<p class="small">${esc(t("suggest", { r: tl(PRESETS[fit.k]), h: num(PRESETS[fit.k].d.reduce((a, x) => a + x, 0) / 60), d: fmtShort(fit.ed) }))} <button class="btn btn-ghost btn-xs" data-aw-preset-fit="${fit.k}">${esc(t("apply"))}</button></p>`
          : `<p class="small muted">${esc(t("noFit", { d: last && last.ed ? fmtShort(last.ed) : "—" }))}</p>`);
      }
    }
    return `<div class="sv-exams"><div class="panel sv-exam${st.passed ? " passed" : ""}"><div class="cert-head">${certLogo("dbx", 72, "", false)}<div><p class="ch-num mono">${esc(e.code)}</p><h3>${esc(e.name)}</h3></div></div>
        <p><span class="muted">${esc(t("plannedDate"))} : </span><strong>${pd ? esc(fmtLong(pd)) : "—"}</strong></p>
        ${lastPt ? `<p class="small"><span class="muted">${esc(t("lastPt"))} : </span>${esc(fmtLong(lastPt))}</p>` : ""}
        <label class="sv-field"><span class="mono">${esc(t("bookedDate"))}</span><input type="date" data-aw-booked="dbx" value="${st.date || ""}"></label>
        ${margin}
        <p class="muted small">${esc(t("fmt"))} : ${e.q} Q · ${e.dur} min<br>${esc(t("passMark"))} : ${esc(e.pass[lang()])}<br>${esc(t("price"))} : ${money(e.price, "$")}<br>${esc(t("language"))} : ${esc(e.lang[lang()])}<br>${esc(t("domains"))} : ${esc(e.domains)}</p>
        <a class="btn btn-ghost btn-xs" href="${e.url}" target="_blank" rel="noopener">databricks.com ↗</a>
        <div class="sv-checks"><label class="sv-chk"><input type="checkbox" data-aw-exam="dbx" data-k="registered" ${st.registered ? "checked" : ""}> ${esc(t("registered"))}</label>
        <label class="sv-chk"><input type="checkbox" data-aw-exam="dbx" data-k="passed" ${st.passed ? "checked" : ""}> ${esc(t("passed"))}</label></div></div></div>
      <p class="scenario">${esc(t("examNote"))}</p>`;
  }

  function budgetHtml() {
    let tot = 0;
    const body = BUDGET.map(b => { const eur = b.cur === "$" ? b.amt * S.rate : b.amt; tot += eur;
      return `<tr><td>${esc(tl(b))}<div class="muted small sv-src">${esc(tl(b.st))}</div></td><td class="num">${money(b.amt, b.cur)}</td><td class="num">${money(eur, "€")}</td></tr>`; }).join("");
    return `<div class="panel"><p class="muted small">${esc(t("budgetIntro"))}</p>
      <label class="sv-field sv-rate"><span class="mono">${esc(t("rate"))}</span><input type="number" id="aw-rate" step="0.01" min="0" value="${S.rate}"></label>
      <div class="sv-tw"><table><thead><tr><th>${esc(t("item"))}</th><th class="num">${esc(t("amount"))}</th><th class="num">${esc(t("inEur"))}</th></tr></thead>
      <tbody>${body}<tr class="sv-total"><td>${esc(t("total2"))}</td><td></td><td class="num">${money(tot, "€")}</td></tr>
      <tr><td class="muted">${esc(t("retake"))}</td><td class="num muted">${money(200, "$")}</td><td class="num muted">${money(200 * S.rate, "€")}</td></tr></tbody></table></div></div>`;
  }

  function resHtml() {
    return `<div class="sv-res">${RES.map(r => `<a class="panel sv-res-item" href="${esc(r.u)}" target="_blank" rel="noopener"><strong>${esc(tl(r))}</strong><span class="mono muted small">${esc(r.u.replace(/^https:\/\/(www\.)?/, "").split("/")[0])} ↗</span></a>`).join("")}</div>
      <p class="scenario">${esc(t("resNote"))}</p>`;
  }

  /* ---------- événements ---------- */
  function markDone(idx, after) {
    if (!idx.length) return;
    const now = Date.now(), td = todayD(), tdIso = iso(td);
    idx.forEach(i => { S.done[TASKS[i].id] = now; });
    const planned = dateOf(idx[0]);
    save(); after();
    if (!planned || iso(planned) === tdIso) return;
    askShift(planned, td, () => {
      S.pins = S.pins || {};
      idx.forEach(i => { S.pins[TASKS[i].id] = tdIso; });
      if (S.anchor && parseD(S.anchor.date) < td) S.anchor = null;
      openWeeks = null; save(); after(); toast(t("replanDone"), "ok");
    });
  }
  function askShift(planned, td, onYes) {
    const old = document.getElementById("aw-ask"); if (old) old.remove();
    const box = document.createElement("div"); box.id = "aw-ask"; box.className = "aw-ask"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    box.innerHTML = `<div class="panel aw-ask-card"><h3>${esc(t("askTitle"))}</h3><p>${esc(t("askBody", { p: fmtLong(planned), d: fmtLong(td) }))}</p>
      <div class="aw-ask-btns"><button class="btn btn-primary" data-a="y">${esc(t("askYes"))}</button><button class="btn btn-ghost" data-a="n">${esc(t("askNo"))}</button></div></div>`;
    box.addEventListener("click", e => { const a = e.target.closest("[data-a]"); if (e.target === box || a) { box.remove(); if (a && a.dataset.a === "y") onYes(); } });
    document.body.appendChild(box);
  }
  function rerenderKeepScroll() { const y = scrollY; render(); scrollTo(0, y); }
  function bind() {
    const on = (sel, ev, fn) => { const el = root.querySelector(sel); if (el) el.addEventListener(ev, fn); };
    const keepOpen = () => { const d = root.querySelector(".sv-settings"); if (d) d.open = true; };
    root.querySelectorAll("[data-aw-tab]").forEach(b => (b.onclick = () => { tab = b.dataset.awTab; try { localStorage.setItem("mycertif-dbx-tab", tab); } catch {} render(); scrollTo({ top: 0 }); }));
    root.querySelectorAll("[data-preset]").forEach(b => (b.onclick = () => { S.preset = b.dataset.preset; if (PRESETS[S.preset]) S.days = PRESETS[S.preset].d.slice(); openWeeks = null; save(); render(); keepOpen(); }));
    root.querySelectorAll("[data-day]").forEach(sel => sel.addEventListener("change", () => {
      const days = S.days.slice(); days[+sel.dataset.day] = +sel.value; if (!days.some(n => n > 0)) { sel.value = S.days[+sel.dataset.day]; return; }
      S.days = days; S.preset = Object.keys(PRESETS).find(k => PRESETS[k].d.join() === days.join()) || "custom"; openWeeks = null; save(); render(); keepOpen(); }));
    on("#aw-start", "change", e => { if (DATE_RE.test(e.target.value)) { S.start = e.target.value; S.anchor = null; S.pins = {}; openWeeks = null; save(); render(); keepOpen();
      toast(t("startDone", { d: fmtShort(parseD(S.start)) }), "ok"); } });
    on("#aw-hol", "change", e => { S.hol = e.target.checked; save(); render(); keepOpen(); });
    on("#aw-replan", "click", () => { const i = nextIndex(); if (i < 0) return; const td = todayD(), st = parseD(S.start); S.anchor = { date: iso(td > st ? td : st), id: TASKS[i].id }; openWeeks = null; save(); render(); toast(t("replanDone"), "ok"); });
    on("#aw-unanchor", "click", () => { S.anchor = null; openWeeks = null; save(); render(); keepOpen(); });
    on("#aw-reset", "click", () => { if (!confirm(t("confirmReset"))) return; S.done = {}; S.notes = {}; S.scores = {}; S.anchor = null; S.pins = {}; save(); render(); toast(t("resetDone"), "ok"); });
    on("#aw-q", "input", e => { filters.q = e.target.value; const pos = e.target.selectionStart; rerenderKeepScroll(); const q = root.querySelector("#aw-q"); q.focus(); q.setSelectionRange(pos, pos); });
    on("#aw-phase", "change", e => { filters.phase = e.target.value; rerenderKeepScroll(); });
    on("#aw-type", "change", e => { filters.type = e.target.value; rerenderKeepScroll(); });
    on("#aw-hide", "change", e => { filters.hide = e.target.checked; rerenderKeepScroll(); });
    on("#aw-goto", "click", () => {
      const i = nextIndex(); if (i < 0) { toast(t("nothingLeft"), "ok"); return; }
      Object.assign(filters, { q: "", phase: "", type: "", hide: false }); openWeeks.add(weekOf(dateOf(i))); render();
      const el = root.querySelector("#aw-t-" + i); if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("flash"); }
    });
    on("#aw-mark-next", "click", e => { const s = P().sessions[+e.target.dataset.sess]; markDone(s.tasks.filter(i => !isDone(i)), render); });
    on("#aw-rate", "change", e => { const v = parseFloat(e.target.value); if (isFinite(v) && v > 0) { S.rate = v; save(); render(); } });
    root.querySelectorAll("details.sv-week").forEach(d => d.addEventListener("toggle", () => { const w = +d.dataset.week; d.open ? openWeeks.add(w) : openWeeks.delete(w); }));
    root.querySelectorAll("[data-aw-done]").forEach(cb => cb.addEventListener("change", () => {
      const i = +cb.dataset.awDone, id = TASKS[i].id;
      if (cb.checked) return markDone([i], rerenderKeepScroll);
      delete S.done[id]; if (S.pins) delete S.pins[id]; save(); rerenderKeepScroll(); }));
    root.querySelectorAll("[data-aw-ch]").forEach(b => (b.onclick = () => startChapter(+b.dataset.awCh)));
    on("#aw-listen-on", "change", e => { S.listen = e.target.checked; save(); rerenderKeepScroll(); });
    root.querySelectorAll("[data-aw-heard]").forEach(cb => cb.addEventListener("change", () => {
      const id = cb.dataset.awHeard; if (cb.checked) S.heard[id] = Date.now(); else delete S.heard[id]; save(); rerenderKeepScroll(); }));
    root.querySelectorAll("[data-aw-listen]").forEach(b => (b.onclick = () => {
      const [id, n, rng] = b.dataset.awListen.split("|");
      try { sessionStorage.setItem("bk-auto", id + "|" + n + "|" + (rng ? "p" + rng : "r")); } catch { /* */ }
      location.hash = `#/resumes/${encodeURIComponent(id)}/${n}`;
    }));
    root.querySelectorAll("[data-aw-read]").forEach(b => (b.onclick = () => {
      const [id, n, rng] = b.dataset.awRead.split("|");
      try { if (rng) sessionStorage.setItem("bk-jump", JSON.stringify({ k: id + "|" + n, rng: rng.split("~").map(Number) })); } catch { /* */ }
      location.hash = `#/resumes/${encodeURIComponent(id)}/${n}`;
    }));
    root.querySelectorAll("[data-aw-score]").forEach(inp => inp.addEventListener("change", () => {
      const v = inp.value === "" ? null : Math.max(0, Math.min(100, Math.round(+inp.value))); const id = inp.dataset.awScore;
      if (v == null || !isFinite(v)) delete S.scores[id]; else { S.scores[id] = v; if (!S.done[id]) S.done[id] = Date.now(); }
      save(); rerenderKeepScroll(); }));
    root.querySelectorAll("[data-aw-preset-fit]").forEach(b => (b.onclick = () => { S.preset = b.dataset.awPresetFit; S.days = PRESETS[S.preset].d.slice(); openWeeks = null; save(); render(); }));
    root.querySelectorAll("[data-aw-booked]").forEach(inp => inp.addEventListener("change", () => {
      if (DATE_RE.test(inp.value)) { S.exam.date = inp.value; S.exam.registered = true; } else delete S.exam.date; save(); render(); }));
    root.querySelectorAll("[data-aw-exam]").forEach(cb => cb.addEventListener("change", () => { S.exam[cb.dataset.k] = cb.checked; save(); render(); }));
    root.querySelectorAll("[data-aw-note]").forEach(b => (b.onclick = () => {
      const i = +b.dataset.awNote, id = TASKS[i].id, row = b.closest(".aw-task"), ex = row.querySelector(".sv-note");
      if (ex) { ex.remove(); return; }
      const prev = row.querySelector(".sv-note-prev"); if (prev) prev.hidden = true;
      const div = document.createElement("div"); div.className = "sv-note";
      div.innerHTML = `<textarea placeholder="${esc(t("noteph"))}"></textarea>`; row.querySelector(".aw-tbody").appendChild(div);
      const ta = div.querySelector("textarea"); ta.value = S.notes[id] || ""; ta.focus();
      ta.addEventListener("input", () => { const v = ta.value; if (v.trim()) S.notes[id] = v; else delete S.notes[id]; save();
        b.classList.toggle("on", !!v.trim()); b.textContent = v.trim() ? "✎ " + t("note") : t("addNote"); });
      ta.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== b && root.contains(ta)) rerenderKeepScroll(); }, 150));
    }));
  }

  return { render, reload, detach: () => { root = null; } };
}
export const _test = { TASKS, schedule, normalizeDbx, defaultDbx, PRESETS, listenPlan, VIDEO_MIN };
