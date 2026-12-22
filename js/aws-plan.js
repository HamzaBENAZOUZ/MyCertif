import { videoSlot, videoAddBtn } from "./videos.js";
// Onglet « Suivi » > cursus AWS : SAA-C03 (Solutions Architect Associate) puis SCS-C03 (Security Specialty).
// Contrairement au planning Splunk (dates figées), ce planning est CALCULÉ : liste de tâches (sections Udemy,
// résumés + QCM MyCertif, examens blancs, révisions) rangées dans les créneaux du rythme choisi.
// Changer le rythme, la date de début ou « recaler sur aujourd'hui » recalcule les dates ; les cases cochées
// suivent la tâche (id stable), pas la date. Données : clé « aws » de la ligne splunk_suivi (via js/suivi.js).

/* ------------------------------------------------------------------ contenu des formations */
// Sommaires Udemy relevés le 27/11/2026 : [n°, titre, sessions, minutes de vidéo]
import { certLogo } from "./cert-logos.js";

// SAA-C03 : depuis le 15/12/2026, HB suit « AWS Certified Solutions Architect Associate 2026 » (Udemy, 23 sections, 98 sessions,
// 13 h 50) à la place du cours Ultimate de Maarek. Sommaire envoyé par HB : [n°, section, [[titre, "m:ss"] ou [titre de quiz]]].
// Les noms de section sont déduits des titres des sessions (HB a envoyé la liste des sessions sans les en-têtes).
const SAA_LEC = [
  [1, "Introduction", [["Introduction", "4:38"], ["Hands-On Lab - Creating your own AWS Account", "10:21"], ["SAA-C03 - AWS Certified Solutions Architect - Associate Course Slides Download", "0:16"]]],
  [2, "Exam Overview", [["Exam Overview", "3:43"], ["Exam Domains", "3:44"]]],
  [3, "AWS Fundamentals", [["Amazon Web Services (AWS) Overview", "5:04"], ["AWS Global Infrastructure", "5:05"], ["The Advantages of Cloud Computing", "4:52"], ["AWS Shared Responsibility Model", "13:39"], ["AWS Support Plans", "13:42"], ["AWS Well-Architected Framework", "9:18"], ["AWS Well-Architected Framework Pillars", "12:31"]]],
  [4, "AWS Services Overview", [["AWS Services Section Introduction", "5:18"], ["AWS Compute Services Overview", "10:44"], ["AWS Container Services Overview", "6:04"], ["AWS Storage Services Overview", "17:32"], ["AWS Database Services Overview", "11:51"], ["AWS Deployment Services Overview", "14:25"], ["AWS Monitoring Services Overview", "6:06"], ["AWS Audit and Compliance Services Overview", "3:22"], ["AWS Networking and Content Delivery Services Overview", "13:54"], ["AWS Application Integration Services Overview", "10:09"], ["AWS Security Services Overview", "12:56"], ["AWS Management and Governance Services Overview", "9:50"], ["AWS Identity Services Overview", "4:32"], ["AWS Transfer and Migration Services Overview", "9:33"], ["AWS Machine Learning Services Overview", "16:41"], ["AWS Analytics Services Overview", "22:32"]]],
  [5, "AWS Identity and Access Management (IAM)", [["IAM Overview", "8:13"], ["IAM Identities", "9:00"], ["IAM Policy Types", "7:42"], ["IAM Policy Basics", "9:14"], ["IAM Policy Evaluation Logic", "9:08"], ["IAM Quiz"]]],
  [6, "Amazon VPC", [["Amazon VPC Overview", "2:25"], ["The Anatomy of an Amazon VPC", "17:15"], ["Amazon VPC Network Architectures", "10:58"], ["Hands-On Lab - Launching a Custom Amazon VPC", "11:03"], ["Hands-On Lab - Exploring the Amazon VPC Console", "15:17"], ["VPC Quiz"]]],
  [7, "Amazon EC2", [["Amazon EC2 Overview", "5:11"], ["Instance Purchasing Options", "3:40"], ["Spot Instances", "5:35"], ["On-Demand EC2 Instances", "3:00"], ["Reserved Instances", "3:50"], ["Dedicated Hosts and Instances", "3:12"], ["Savings Plans", "1:57"], ["Capacity Reservation", "1:44"], ["Amazon EC2 Instance Types", "8:06"], ["Amazon Machine Image (AMI)", "7:29"], ["Instance User Data", "2:31"], ["Instance Metadata", "6:13"], ["Amazon EC2 Networking", "14:20"], ["Amazon EC2 Network Security", "16:12"], ["Placement Groups", "4:37"], ["Hands-On Lab - Launching an Amazon EC2 Instance", "13:22"], ["EC2 Quiz"]]],
  [8, "Amazon EC2 Auto Scaling", [["Amazon EC2 Auto Scaling Overview", "9:35"], ["Amazon EC2 Auto Scaling Types", "7:45"], ["Amazon EC2 Auto Scaling Lifecycle Hooks", "6:08"], ["Auto Scaling Quiz"]]],
  [9, "Amazon EBS", [["Amazon EBS Overview", "11:10"], ["EBS Types", "5:33"], ["EBS Quiz"]]],
  [10, "Elastic Load Balancing", [["Elastic Load Balancing (ELB) Overview", "10:09"], ["Elastic Load Balancing (ELB) Types", "8:49"], ["ELB Quiz"]]],
  [11, "Amazon S3", [["Amazon S3 Overview", "9:22"], ["Amazon S3 Storage Classes", "12:41"], ["Amazon S3 Minimum Storage Duration", "4:26"], ["Amazon S3 Event Notifications", "2:53"], ["Hands-On Lab - Creating an Amazon S3 Bucket", "11:31"], ["S3 Quiz"]]],
  [12, "Amazon RDS and Aurora", [["Amazon RDS Overview", "10:58"], ["Amazon RDS Read Replica", "13:00"], ["Amazon RDS Events Notification", "6:17"], ["Amazon Aurora Overview", "7:10"], ["Hands-On Lab - Launching an Amazon RDS database", "11:20"], ["RDS Quiz"]]],
  [13, "Amazon DynamoDB", [["Amazon DynamoDB Overview", "14:30"], ["Amazon DynamoDB Core Concepts", "7:32"], ["Amazon RDS Multi-AZ Deployments", "11:05"], ["DynamoDB Quiz"]]],
  [14, "Application Integration", [["Application Integration Overview", "6:46"], ["Amazon SQS Overview", "9:42"], ["Amazon SNS Overview", "6:56"], ["AWS Amplify Overview", "3:13"], ["AWS Amplify Hands-On Lab", "11:08"], ["AWS Application Integration Services Quiz"]]],
  [15, "Serverless", [["Serverless Computing Overview", "8:38"], ["Serverless Architectures", "11:50"]]],
  [16, "Amazon Route 53", [["Route 53 Overview", "8:15"], ["Routing Policy Types", "11:06"], ["Route 53 Quiz"]]],
  [17, "Amazon CloudFront", [["Amazon CloudFront Overview", "10:45"], ["Amazon CloudFront Features", "11:35"], ["Amazon CloudFront Quiz"]]],
  [18, "AWS Well-Architected Tool", [["AWS Well-Architected Tool Overview", "3:14"], ["AWS WA Tool Step 1- Define Workload", "5:18"], ["AWS WA Tool Step 2- Conduct Architectural Review", "5:12"], ["AWS WA Tool Step 3: Apply Best Practices", "3:10"]]],
  [19, "Exam Comparisons", [["High Availability vs. Fault Tolerance", "3:26"], ["RTO vs RPO", "2:29"], ["Security Group vs Network ACL", "7:56"], ["File vs Volume vs Tape Storage Gateway", "4:05"], ["Storage Gateway vs DataSync", "4:55"], ["Amazon S3 vs. Amazon EBS vs. Amazon EFS", "15:33"]]],
  [20, "Test Taking Strategies", [["Test Taking Strategies", "11:15"]]],
  [21, "Sample Exam Questions Walkthrough", [["Sample Exam Questions Walkthrough", "17:25"]]],
  [22, "Full Practice Test", [["Full Practice Test"]]],
  [23, "Bonus", [["Bonus Lesson"]]],
];
const SAA_SRC = "AWS SAA-C03 2026 (Udemy)";
const secLen = l => l.reduce((a, x) => a + (x[1] ? +x[1].split(":")[0] * 60 + +x[1].split(":")[1] : 0), 0);   // secondes
const SAA = SAA_LEC.map(([n, t, l]) => [n, t, l.length, Math.round(secLen(l) / 60), l]);
const SCS = [
  [1, "Important Course Information", 3, 4], [2, "Code and Slides Download", 1, 1], [3, "Domain 1 - Detection", 45, 172], [4, "Domain 2 - Incident Response", 25, 98],
  [5, "Domain 3 - Infrastructure Security", 48, 194], [6, "Domain 4 - Identity and Access Management", 45, 173], [7, "Domain 5 - Data Protection", 53, 192],
  [8, "Domain 6 - Security Foundations and Governance", 29, 99], [9, "Other Services", 23, 65], [10, "Exam Preparation", 4, 12], [11, "Congratulations", 3, 9],
];
// Chapitres MyCertif AWS (livre de D. Clinton + compléments Bonso / Neal Davis) : id → titre
const CH = {
  200: ["Test d'évaluation", "Assessment test"], 201: ["Introduction au cloud et à AWS", "Introduction to cloud computing and AWS"], 202: ["Services de calcul", "Compute services"],
  203: ["Stockage AWS", "AWS storage"], 204: ["Amazon VPC", "Amazon VPC"], 205: ["Bases de données", "Database services"], 206: ["IAM", "IAM"],
  207: ["CloudTrail, CloudWatch, Config", "CloudTrail, CloudWatch, Config"], 208: ["Route 53 et CloudFront", "Route 53 and CloudFront"],
  209: ["Ingestion et analyse de données", "Data ingestion and analytics"], 210: ["Architectures résilientes", "Resilient architectures"],
  211: ["Architectures performantes", "High-performing architectures"], 212: ["Architectures sécurisées", "Secure architectures"], 213: ["Architectures optimisées en coûts", "Cost-optimized architectures"],
};
// Chaque séance de cours = autant de labs que de vidéo (demande de HB, 28/11/2026) : vidéo v min puis labs v min.

// Plan SAA : groupes de sections Udemy, puis le chapitre MyCertif qui consolide ce bloc
const SAA_PLAN = [
  { ph: 1, secs: [1, 2, 3], ch: [201] }, { ph: 1, secs: [4], ch: [207, 209] },
  { ph: 2, secs: [5], ch: [206] }, { ph: 2, secs: [6], ch: [204, 212] },
  { ph: 3, secs: [7] }, { ph: 3, secs: [8, 9, 10], ch: [202, 210] },
  { ph: 4, secs: [11] }, { ph: 4, secs: [12, 13], ch: [205] },
  { ph: 5, secs: [14, 15], ch: [211] }, { ph: 5, secs: [16, 17], ch: [208] },
  { ph: 6, secs: [18, 19], ch: [203, 213] },
];
// Nombre de mots des résumés MyCertif (relevé le 17/12/2026, sections Expert réécrites en cas d'usage pour l'écoute et sections « Questions fréquentes et pièges à éviter » comprises) : la durée d'écoute = mots / 155 par minute (vitesse 1×).
const LW = { "aws-saa-c03": [10217, 14831, 12097, 12679, 11540, 7814, 7648, 7493, 6032, 11648, 9822, 9560, 7719],
  "aws-neal-davis": [7060, 5783, 5891, 4747, 3893, 1511, 3057, 2944, 5176, 3252],
  "aws-jon-bonso": [4592, 4877, 5798, 4130, 6057, 5057, 4830, 4891, 4173, 4790, 2511, 2854, 2997, 2066, 3163],
  "aws-scs-munoz": [7377, 4407, 4302, 6857, 8882, 11720, 12695, 8762, 7066] };
// mz : chapitres du résumé Muñoz (livre AWS Security Specialty, 72 000 mots en français) à lire après le bloc de cours
const SCS_PLAN = [
  { ph: 10, secs: [1, 2, 3], ch: [207], mz: [1, 2, 5] }, { ph: 10, secs: [4], mz: [8] },
  { ph: 11, secs: [5], ch: [204], mz: [6] }, { ph: 11, secs: [6], ch: [206], mz: [4] },
  { ph: 12, secs: [7], ch: [212], mz: [7] }, { ph: 12, secs: [8, 9], mz: [3, 9] },
];
// Résumé Muñoz : titres et nombre de mots du texte français (relevé le 30/11/2026). Lecture = mots / 220 par minute.
const MZ_T = [["Fondamentaux de la sécurité", "Security fundamentals"], ["Principes et cadres de sécurité du cloud", "Cloud security principles and frameworks"],
  ["Gestion et gouvernance de la sécurité", "Security management and governance"], ["Gestion des identités et des accès", "Identity and access management"],
  ["Journalisation et surveillance", "Security logging and monitoring"], ["Protection de l'infrastructure", "Infrastructure protection"],
  ["Protection des données", "Data protection"], ["Détection des menaces et réponse aux incidents", "Threat detection and incident response"],
  ["Parcours sécurité, services et DevSecOps", "Security journey, services and DevSecOps"]];
const PHASES = {
  1: ["SAA 1 · Examen, bases du cloud, tour des services", "SAA 1 · Exam, cloud basics, services tour"], 2: ["SAA 2 · IAM, VPC", "SAA 2 · IAM, VPC"],
  3: ["SAA 3 · EC2, Auto Scaling, EBS, ELB", "SAA 3 · EC2, Auto Scaling, EBS, ELB"], 4: ["SAA 4 · S3, RDS, Aurora, DynamoDB", "SAA 4 · S3, RDS, Aurora, DynamoDB"],
  5: ["SAA 5 · Intégration, serverless, Route 53, CloudFront", "SAA 5 · Integration, serverless, Route 53, CloudFront"], 6: ["SAA 6 · Well-Architected, comparatifs", "SAA 6 · Well-Architected, comparisons"],
  7: ["SAA 7 · Examens blancs", "SAA 7 · Practice exams"], 8: ["Examen SAA-C03", "SAA-C03 exam"],
  9: ["Passerelle sécurité : IAM, KMS, CloudTrail, VPC", "Security bridge: IAM, KMS, CloudTrail, VPC"],
  10: ["SCS 1 · Détection, réponse aux incidents", "SCS 1 · Detection, incident response"], 11: ["SCS 2 · Infra, IAM", "SCS 2 · Infrastructure, IAM"],
  12: ["SCS 3 · Données, gouvernance", "SCS 3 · Data, governance"], 13: ["SCS 4 · Examens blancs", "SCS 4 · Practice exams"], 14: ["Examen SCS-C03", "SCS-C03 exam"],
};
const TYPES = ["cours", "qcm", "blanc", "revision", "examen"];
const TYPE_L = { cours: ["Cours", "Course"], qcm: ["QCM MyCertif", "MyCertif quiz"], blanc: ["Examen blanc", "Practice exam"], revision: ["Révision", "Review"], examen: ["Examen", "Exam"] };

// Tâche : { id, cert, ph, type, min, fr, en, src, ch?, bk?: [livre, chapitre], long?, flex?, pt?, exam? }
function buildTasks() {
  const T = [];
  const add = t => T.push(t);
  const course = (cert, list, plan, srcFr, tag = "s") => {
    for (const g of plan) {
      const secs = g.secs.map(n => list.find(x => x[0] === n));
      const video = secs.reduce((a, x) => a + x[3], 0);
      const label = secs.map(x => `${x[0]}. ${x[1]}`).join(" + ");
      const nSess = secs.reduce((a, x) => a + x[2], 0);
      const parts = Math.max(1, Math.round(video / 30));
      if (secs.every(x => x[4])) {
        // sommaire détaillé : les sessions sont réparties dans des séances d'environ 30 min de vidéo (une session n'est jamais coupée)
        const lec = secs.flatMap(x => x[4].map(l => ({ sec: x[0], t: l[0], s: l[1] ? secLen([l]) : 0 })));
        const total = lec.reduce((a, l) => a + l.s, 0), chunks = [[]];
        let acc = 0;
        lec.forEach(l => { const cur = chunks[chunks.length - 1]; if (cur.length && l.s && acc + l.s / 2 > total * chunks.length / parts) chunks.push([]); chunks[chunks.length - 1].push(l); acc += l.s; });
        chunks.forEach((c, k) => {
          const v = Math.max(5, Math.round(c.reduce((a, l) => a + l.s, 0) / 60)), q = c.filter(l => !l.s).length;
          const p = chunks.length > 1 ? ` (${k + 1}/${chunks.length})` : "";
          const names = c.map(l => (l.s ? l.t : "Quiz : " + l.t)).join(" · ");
          add({ id: `${cert}-${tag}${g.secs.join("_")}-${k + 1}`, cert, ph: g.ph, type: "cours", min: Math.max(15, Math.round((2 * v + 5 * q) / 5) * 5),
            fr: `Vidéos ${v} min puis labs ${v} min${p} : ${label}. Sessions : ${names}. Labs : refaire chaque hands-on dans ta console AWS, puis tout supprimer`,
            en: `Videos ${v} min then labs ${v} min${p}: ${label}. Lectures: ${names.replace(/Quiz : /g, "Quiz: ")}. Labs: redo every hands-on in your AWS console, then delete everything`, video: v,
            src: `${srcFr} · ${c.length} sessions · ${fmtMin(v)} de vidéo`, srcEn: `${srcFr} · ${c.length} lectures · ${fmtMin(v)} of video` });
        });
      } else {
        const v = Math.max(10, Math.round(video / parts / 5) * 5), each = 2 * v;
        for (let k = 1; k <= parts; k++) {
          const p = parts > 1 ? ` (${k}/${parts})` : "";
          add({ id: `${cert}-${tag}${g.secs.join("_")}-${k}`, cert, ph: g.ph, type: "cours", min: each,
            fr: `Vidéos ${v} min puis labs ${v} min${p} : ${label}. Labs : refaire chaque hands-on dans ta console AWS, puis tout supprimer`,
            en: `Videos ${v} min then labs ${v} min${p}: ${label}. Labs: redo every hands-on in your AWS console, then delete everything`, video: v,
            src: `${srcFr} · ${nSess} sessions · ${fmtMin(video)} de vidéo`, srcEn: `${srcFr} · ${nSess} lectures · ${fmtMin(video)} of video` });
        }
      }
      for (const m of g.mz || []) {
        const r = Math.max(15, Math.round(LW["aws-scs-munoz"][m - 1] / 220 / 5) * 5);
        add({ id: `${cert}-mz${m}`, cert, ph: g.ph, type: "cours", min: r + 10, bk: ["aws-scs-munoz", m],
          fr: `Lire le résumé Muñoz chap. ${m} « ${MZ_T[m - 1][0]} » (${r} min, astuces et pièges d'examen compris) puis faire son quiz de 10 questions`,
          en: `Read the Muñoz summary ch. ${m} “${MZ_T[m - 1][1]}” (${r} min, exam tips and traps included) then take its 10-question quiz`,
          src: "MyCertif · Résumé · AWS Security Specialty (Muñoz)", srcEn: "MyCertif · Summaries · AWS Security Specialty (Muñoz)" });
      }
      for (const c of g.ch || []) add(cert === "saa"
        ? { id: `${cert}-ch${c}`, cert, ph: g.ph, type: "qcm", min: 45, ch: c,
            fr: `Lire le résumé MyCertif « ${CH[c][0]} » (avec les compléments Neal Davis) puis faire le QCM du chapitre : viser ≥ 80 %`,
            en: `Read the MyCertif summary “${CH[c][1]}” (with the Neal Davis notes) then take the chapter quiz: aim for ≥ 80 %`, src: "MyCertif · AWS_CH" + String(c - 200).padStart(2, "0") }
        : { id: `${cert}-ch${c}`, cert, ph: g.ph, type: "qcm", min: 30, ch: c,
            fr: `Rafraîchir les bases SAA utiles ici : QCM MyCertif « ${CH[c][0]} » en mode mélangé`,
            en: `Refresh the SAA basics used here: MyCertif quiz “${CH[c][1]}” shuffled`, src: "MyCertif · AWS_CH" + String(c - 200).padStart(2, "0") });
    }
  };
  const flexTrio = (cert, ph, k) => {
    add({ id: `${cert}-rv${k}a`, cert, ph, type: "revision", min: 45, flex: true,
      fr: "Révision ciblée : mode « Mes erreurs » de MyCertif sur l'onglet AWS + relire les slides des services ratés",
      en: "Targeted review: MyCertif “My mistakes” mode on the AWS tab + re-read the slides of the services you missed", src: "MyCertif + slides Udemy (PDF)" });
    add({ id: `${cert}-rv${k}b`, cert, ph, type: "revision", min: 45, flex: true,
      fr: "Révision par domaine : QCM « domaine » MyCertif (30 questions) puis fiche des pièges notés",
      en: "Review by domain: MyCertif “domain” quiz (30 questions) then your notes on the traps", src: "MyCertif" });
    add({ id: `${cert}-rv${k}c`, cert, ph, type: "revision", min: 45, flex: true,
      fr: "Hands-on de consolidation : refaire dans la console AWS le lab du service le plus raté au dernier examen blanc, puis tout supprimer",
      en: "Consolidation hands-on: redo in the AWS console the lab of the service you missed most in the last practice exam, then delete everything", src: "AWS Free Tier" });
  };
  const blanc = (cert, ph, id, nameFr, nameEn, q, min, src, ch) => {
    add({ id: `${cert}-${id}`, cert, ph, type: "blanc", min, long: true, pt: id, ...(ch ? { ch } : {}),
      fr: `${nameFr} : passage chronométré (${q} questions, ${min} min), sans pause ni aide. Noter le score`, en: `${nameEn}: timed run (${q} questions, ${min} min), no breaks, no help. Record the score`, src });
    add({ id: `${cert}-${id}-c1`, cert, ph, type: "revision", min: 60,
      fr: `${nameFr} : correction, partie 1. Lire l'explication de CHAQUE question (même les justes) et noter chaque service mal compris`,
      en: `${nameEn}: review part 1. Read the explanation of EVERY question (even the right ones) and write down each service you misunderstood`, src });
    add({ id: `${cert}-${id}-c2`, cert, ph, type: "revision", min: 45,
      fr: `${nameFr} : correction, partie 2, puis revoir les sections Udemy des points faibles`, en: `${nameEn}: review part 2, then rewatch the Udemy sections on weak points`, src });
  };

  /* ===== SAA-C03 ===== */
  add({ id: "saa-start", cert: "saa", ph: 1, type: "revision", min: 45,
    fr: "Démarrage : faire le test d'évaluation MyCertif AWS (35 Q) pour mesurer le point de départ, créer le compte AWS Free Tier et une alerte AWS Budgets à 5 $",
    en: "Kick-off: take the MyCertif AWS assessment test (35 Q) to measure your starting point, create the AWS Free Tier account and a $5 AWS Budgets alert", src: "MyCertif · AWS_TEST", ch: 200 });
  // ids « saa-n… » : les séances du cours Maarek (saa-s…) ne comptent plus (nouvelle formation depuis le 15/12/2026)
  course("saa", SAA, SAA_PLAN, SAA_SRC, "n");
  course("saa", SAA, [{ ph: 7, secs: [20, 21] }], SAA_SRC, "n");   // stratégies d'examen + questions commentées
  add({ id: "saa-bilan", cert: "saa", ph: 7, type: "revision", min: 60, flex: true,
    fr: "Bilan MyCertif : refaire tous les chapitres AWS sous 80 % (onglet Progression : tableau des chapitres)", en: "MyCertif check: redo every AWS chapter under 80 % (Progress tab: chapter table)", src: "MyCertif" });
  blanc("saa", 7, "pe0", "Full Practice Test du cours", "Course Full Practice Test", 65, 130, SAA_SRC + " · section 22 (puis la Bonus Lesson)");
  // Examens blancs dans l'ordre choisi par HB le 15/12/2026 : les 6 BONSO, puis les 6 MAAREK, puis les 6 NEAL DAVIS (tous chargés
  // dans MyCertif). Après chaque bloc de 6 : « passage possible » de l'examen réel si les scores du bloc sont ≥ 80 %.
  const PT_BLOCKS = [
    { k: "bo", name: "BONSO", src: "Practice Tests SAA-C03 (Jon Bonso, Tutorials Dojo) · MyCertif BONSO_PT", ch: 260 },
    { k: "pt", name: "MAAREK", src: "Practice Exams SAA-C03 (Maarek & Singh) · MyCertif MAAREK_EB", ch: 250 },
    { k: "nd", name: "NEAL DAVIS", src: "Practice Tests SAA-C03 (Neal Davis, Digital Cloud Training) · MyCertif NEAL_PT", ch: 270 },
  ];
  PT_BLOCKS.forEach((b, bi) => {
    flexTrio("saa", 7, bi + 1);
    for (let k = 1; k <= 6; k++) blanc("saa", 7, b.k + k, `${b.name} – examen blanc ${k}`, `${b.name} – practice exam ${k}`, 65, 130, b.src + k, b.ch + k);
    add({ id: `saa-gate${bi + 1}`, cert: "saa", ph: 7, type: "examen", min: 0, gate: bi + 1,
      fr: `Passage possible n° ${bi + 1} de l'examen SAA-C03, après les 6 examens blancs ${b.name} : si tu as ≥ 80 % sur chacun (et ≥ 85 % sur les derniers), tu peux réserver l'examen à partir de ce jour-là. Sinon, continue avec ${bi < 2 ? "le bloc " + PT_BLOCKS[bi + 1].name : "la révision finale"}`,
      en: `Possible SAA-C03 exam date #${bi + 1}, after the 6 ${b.name} practice exams: if you scored ≥ 80 % on each (≥ 85 % on the last ones), you can book the exam from this day. Otherwise go on with ${bi < 2 ? "the " + PT_BLOCKS[bi + 1].name + " block" : "the final review"}`,
      src: "Pearson VUE · 150 $" });
  });
  add({ id: "saa-final", cert: "saa", ph: 8, type: "revision", min: 60,
    fr: "Révision finale : relire les 13 encadrés « À retenir pour l'examen » de MyCertif + tes notes de correction",
    en: "Final review: re-read the 13 MyCertif “Exam essentials” boxes + your review notes", src: "MyCertif" });
  add({ id: "saa-logi", cert: "saa", ph: 8, type: "revision", min: 30,
    fr: "Logistique : vérifier la convocation, la pièce d'identité, et (si OnVUE) faire le test système de Pearson VUE. Se coucher tôt",
    en: "Logistics: check the booking, your ID, and (if OnVUE) run the Pearson VUE system test. Go to bed early", src: "Pearson VUE" });
  add({ id: "saa-express", cert: "saa", ph: 8, type: "revision", min: 180, eve: "saa", bk: ["aws-saa-express", 1],
    fr: "Veille de l'examen : révision express de 3 h, 5 blocs chronométrés (sécurité, résilience, performance, coûts, pièges et logistique) avec un quiz par bloc, puis repos",
    en: "Day before the exam: 3-hour express review, 5 timed blocks (security, resilience, performance, cost, traps and logistics) with a quiz per block, then rest", src: "MyCertif · Résumé · Révision express SAA-C03", srcEn: "MyCertif · Summaries · SAA-C03 express review" });
  add({ id: "saa-exam", cert: "saa", ph: 8, type: "examen", min: 160, long: true, exam: "saa",
    fr: "PASSAGE de l'examen AWS SAA-C03 (65 Q, 130 min + 30 min ESL si demandé)", en: "SAA-C03 EXAM (65 Q, 130 min + 30 min ESL if requested)", src: "Pearson VUE · 150 $" });

  /* ===== Passerelle sécurité (entre l'examen SAA et le cours SCS, ~2 semaines au rythme Normal) ===== */
  const pont = (id, type, min, fr, en, src, more = {}) => add({ id: "pont-" + id, cert: "pont", ph: 9, type, min, fr, en, src, ...more });
  pont("neal9a", "cours", 60, "Lire (ou écouter) le résumé Neal Davis « Sécurité, identité et conformité », parties 1 à 8 : IAM, stratégies, logique d'évaluation, STS, accès entre comptes, Directory Service, Cognito",
    "Read (or listen to) the Neal Davis summary “Security, Identity & Compliance”, parts 1 to 8: IAM, policies, evaluation logic, STS, cross-account access, Directory Service, Cognito", "MyCertif · Books · Neal Davis ch. 9", { bk: ["aws-neal-davis", 9] });
  pont("neal9b", "cours", 60, "Suite du résumé Neal Davis, parties 9 à 18 : Inspector, GuardDuty, ACM, KMS, CloudHSM, Secrets Manager, WAF, Shield, RAM",
    "Neal Davis summary continued, parts 9 to 18: Inspector, GuardDuty, ACM, KMS, CloudHSM, Secrets Manager, WAF, Shield, RAM", "MyCertif · Books · Neal Davis ch. 9", { bk: ["aws-neal-davis", 9] });
  pont("q249", "qcm", 30, "Quiz Neal Davis « Sécurité » (questions extraites du livre) : viser 100 %, relire l'explication de chaque erreur",
    "Neal Davis “Security” quiz (questions extracted from the book): aim for 100 %, re-read the explanation of each mistake", "MyCertif · NEAL_09", { ch: 249 });
  pont("iam", "cours", 75, "IAM en profondeur : refus explicite, limites de permissions, SCP, stratégies de session. Hands-on : rôle entre deux comptes avec ID externe + une limite de permissions, tester avec le simulateur de stratégies",
    "IAM in depth: explicit deny, permissions boundaries, SCPs, session policies. Hands-on: cross-account role with an external ID + a permissions boundary, test with the policy simulator", "AWS Free Tier · IAM Policy Simulator");
  pont("q226", "qcm", 30, "QCM Clinton chapitre 6 (IAM) en mode mélangé", "Clinton chapter 6 quiz (IAM), shuffled", "MyCertif · CLINTON_CH06", { ch: 226 });
  pont("kms", "cours", 75, "KMS : stratégies de clé vs IAM, octrois, chiffrement d'enveloppe, rotation, clés multi-régions. Hands-on : clé gérée par le client, chiffrer un bucket S3 et un volume EBS, retrouver les appels Decrypt dans CloudTrail",
    "KMS: key policies vs IAM, grants, envelope encryption, rotation, multi-Region keys. Hands-on: customer managed key, encrypt an S3 bucket and an EBS volume, find the Decrypt calls in CloudTrail", "AWS Free Tier · KMS");
  pont("trail", "cours", 60, "Journalisation : trail multi-régions, événements de données S3, validation d'intégrité, requête Athena sur les journaux ; filtre de métrique CloudWatch + alarme sur une connexion root",
    "Logging: multi-Region trail, S3 data events, log file validation, Athena query on the logs; CloudWatch metric filter + alarm on a root sign-in", "AWS Free Tier · CloudTrail, CloudWatch");
  pont("q245", "qcm", 20, "Quiz Neal Davis « Outils de gestion » (CloudTrail, Config, CloudWatch)", "Neal Davis “Management Tools” quiz (CloudTrail, Config, CloudWatch)", "MyCertif · NEAL_05", { ch: 245 });
  pont("vpc", "cours", 75, "Sécurité réseau VPC : groupes de sécurité vs NACL, flow logs, points de terminaison et leurs stratégies, Network Firewall. Hands-on : flow logs vers CloudWatch Logs et requête Logs Insights sur les rejets",
    "VPC network security: security groups vs NACLs, flow logs, endpoints and endpoint policies, Network Firewall. Hands-on: flow logs to CloudWatch Logs and a Logs Insights query on rejects", "AWS Free Tier · VPC");
  pont("q232", "qcm", 30, "QCM Clinton chapitre 12 (architectures sécurisées) en mode mélangé", "Clinton chapter 12 quiz (secure architectures), shuffled", "MyCertif · CLINTON_CH12", { ch: 232 });
  pont("bilan", "revision", 45, "Bilan passerelle : refaire les erreurs des quiz de sécurité, lister les services encore flous (ils seront le fil rouge du cours SCS)",
    "Bridge check: redo the mistakes of the security quizzes, list the services still unclear (they become the thread of the SCS course)", "MyCertif · Mes erreurs", { flex: true });

  /* ===== SCS-C03 ===== */
  add({ id: "scs-mini", cert: "scs", ph: 10, type: "blanc", min: 70, pt: "mini", ch: 554,
    fr: "Diagnostic : Mini Practice Test SCS-C03 (35 Q, ~70 min) pour voir ce que la SAA t'a déjà apporté", en: "Diagnostic: SCS-C03 Mini Practice Test (35 Q, ~70 min) to see what the SAA already gave you",
    src: "Practice Exams SCS-C03 (Maarek & Singh)" });
  course("scs", SCS, SCS_PLAN, "Ultimate AWS SCS-C03 (Maarek)");
  add({ id: "scs-s10", cert: "scs", ph: 13, type: "cours", min: 30, fr: "Vidéos : 10. Exam Preparation + 11. Congratulations", en: "Videos: 10. Exam Preparation + 11. Congratulations", src: "Ultimate AWS SCS-C03 (Maarek) · 7 sessions · 21 min" });
  for (let k = 1; k <= 3; k++) {
    flexTrio("scs", 13, k);
    blanc("scs", 13, "pt" + k, `Main Practice Test #${k}`, `Main Practice Test #${k}`, 65, 170, "Practice Exams SCS-C03 (Maarek & Singh)", 550 + k);
  }
  add({ id: "scs-final", cert: "scs", ph: 14, type: "revision", min: 60,
    fr: "Révision finale : tes notes de correction + les tableaux KMS / IAM / logs du cours", en: "Final review: your review notes + the KMS / IAM / logging tables of the course", src: "Ultimate AWS SCS-C03 (Maarek)" });
  add({ id: "scs-logi", cert: "scs", ph: 14, type: "revision", min: 30,
    fr: "Logistique : convocation, pièce d'identité, test système OnVUE. Vérifier que le bon de -50 % est appliqué", en: "Logistics: booking, ID, OnVUE system test. Check that the 50% voucher was applied", src: "Pearson VUE" });
  add({ id: "scs-express", cert: "scs", ph: 14, type: "revision", min: 180, eve: "scs", bk: ["aws-scs-express", 1],
    fr: "Veille de l'examen : révision express de 3 h, 7 blocs chronométrés (détection et réponse, infrastructure, IAM, données, gouvernance, pièges, scénarios commentés) avec un quiz par bloc, puis repos",
    en: "Day before the exam: 3-hour express review, 7 timed blocks (detection and response, infrastructure, IAM, data, governance, traps, worked exam scenarios) with a quiz per block, then rest", src: "MyCertif · Résumé · Révision express SCS-C03", srcEn: "MyCertif · Summaries · SCS-C03 express review" });
  add({ id: "scs-exam", cert: "scs", ph: 14, type: "examen", min: 200, long: true, exam: "scs",
    fr: "PASSAGE de l'examen AWS SCS-C03 (65 Q, 170 min + 30 min ESL, en anglais)", en: "SCS-C03 EXAM (65 Q, 170 min + 30 min ESL, in English)", src: "Pearson VUE · 300 $ (150 $ avec le bon -50 %)" });
  return T;
}
function fmtMin(m) { const h = Math.floor(m / 60), r = m % 60; return h ? `${h} h${r ? " " + String(r).padStart(2, "0") : ""}` : `${r} min`; }
const TASKS = buildTasks();
const BY_ID = new Map(TASKS.map((t, i) => [t.id, i]));
const PTS = { saa: ["pe0", ...["bo", "pt", "nd"].flatMap(k => [1, 2, 3, 4, 5, 6].map(n => k + n))], scs: ["mini", "pt1", "pt2", "pt3"] };

/* ------------------------------------------------------------------ rythmes */
// minutes par jour, du lundi au dimanche
const PRESETS = {
  leger: { d: [60, 0, 0, 60, 0, 150, 60], fr: "Léger", en: "Light" },
  normal: { d: [60, 0, 60, 60, 0, 180, 60], fr: "Normal", en: "Normal" },
  intensif: { d: [60, 60, 60, 60, 0, 180, 150], fr: "Intensif", en: "Intensive" },
};
const DAY_OPTS = [0, 45, 60, 75, 90, 120, 150, 180, 240];
const HOLIDAYS = ["12-24", "12-25", "12-31", "01-01"];

const EXAMS = {
  saa: { code: "SAA-C03", name: "AWS Certified Solutions Architect – Associate", q: 65, dur: 130, pass: "720 / 1000", price: 150,
    lang: { fr: "Français disponible (ou anglais + 30 min ESL)", en: "French available (or English + 30 min ESL)" },
    url: "https://aws.amazon.com/certification/certified-solutions-architect-associate/" },
  scs: { code: "SCS-C03", name: "AWS Certified Security – Specialty", q: 65, dur: 170, pass: "750 / 1000", price: 300,
    lang: { fr: "Pas de français : anglais (demander l'aménagement ESL + 30 min)", en: "No French: English (request the ESL + 30 min accommodation)" },
    domains: "Détection 16 % · Réponse aux incidents 14 % · Sécurité de l'infra 18 % · IAM 20 % · Protection des données 18 % · Gouvernance 14 %",
    url: "https://aws.amazon.com/certification/certified-security-specialty/" },
};
const RES = [
  { fr: "AWS Certified Solutions Architect Associate 2026 – 23 sections, 13 h 50 (Udemy)", u: "https://www.udemy.com/course/aws-certified-solutions-architect-associate-certification-saa-c03/" },
  { fr: "Practice Exams SAA-C03 – 6 × 65 Q (Udemy)", u: "https://www.udemy.com/course/practice-exams-aws-certified-solutions-architect-associate/" },
  { fr: "Ultimate AWS Certified Security Specialty SCS-C03 (Udemy)", u: "https://www.udemy.com/course/ultimate-aws-certified-security-specialty/" },
  { fr: "Practice Exams SCS-C03 – mini 35 + 3 × 65 Q (Udemy)", u: "https://www.udemy.com/course/practice-exams-aws-certified-security-specialty/" },
  { fr: "Guide officiel de l'examen SAA-C03", en: "Official SAA-C03 exam guide", u: "https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-associate-03/solutions-architect-associate-03.html" },
  { fr: "Guide officiel de l'examen SCS-C03", en: "Official SCS-C03 exam guide", u: "https://docs.aws.amazon.com/aws-certification/latest/security-specialty-03/security-specialty-03.html" },
  { fr: "Compte AWS Certification (inscription, ESL, bon -50 %)", en: "AWS Certification account (booking, ESL, 50% voucher)", u: "https://www.aws.training/certification" },
  { fr: "Avantages AWS Certification (bon de -50 % sur l'examen suivant)", en: "AWS Certification benefits (50% off the next exam)", u: "https://aws.amazon.com/certification/benefits/" },
  { fr: "AWS Free Tier (pour les hands-on)", en: "AWS Free Tier (for the hands-on)", u: "https://aws.amazon.com/free/" },
];

/* ------------------------------------------------------------------ textes */
const L = {
  fr: {
    title: "Cursus AWS", tabPlan: "Planning", tabProg: "Progression", tabExams: "Examens", tabBudget: "Budget", tabRes: "Ressources",
    settings: "Réglages du planning", rhythm: "Rythme", custom: "Personnalisé", startDate: "Date de début", perWeek: "par semaine",
    holidays: "Pas de séance le 24, 25, 31 décembre et le 1er janvier", gap: "Pause après l'examen SAA (avant la passerelle sécurité)", gapDays: "jours",
    replan: "Recaler sur aujourd'hui", replanHelp: "Les séances non faites repartent d'aujourd'hui (en retard ou en avance, le planning se recale). Changer la date de début recalcule tout le planning depuis cette date.",
    askTitle: "Séance faite un autre jour", askBody: "Prévue le {p}, faite aujourd'hui ({d}). Recaler la suite du programme à partir d'aujourd'hui ?",
    askYes: "Oui, recaler la suite", askNo: "Non, garder les dates", startDone: "Planning recalculé depuis le {d}",
    replanDone: "Planning recalé à partir d'aujourd'hui", unanchor: "Annuler le recalage", reset: "Tout décocher",
    confirmReset: "Décocher toutes les séances du cursus AWS et effacer les notes et scores ?", resetDone: "Cursus remis à zéro",
    search: "Rechercher une séance…", allPhases: "Toutes les phases", allTypes: "Tous les types", hideDone: "Masquer les séances faites", gotoNext: "Aller à la prochaine séance",
    week: "Semaine", sessions: "séances", tasks: "tâches", late: "en retard", note: "Note", addNote: "+ note", noteph: "Tes notes…", noResults: "Aucune séance ne correspond aux filtres.",
    open: "Ouvrir", launch: "Lancer le QCM", best: "meilleur", never: "pas encore fait", score: "Score %", scoreph: "ex. 78",
    kTasks: "Tâches faites", kHours: "Heures faites", kLate: "En retard", kNext: "Prochain examen", of: "sur", inDays: "dans {n} j", today: "aujourd'hui",
    nextTitle: "Prochaine séance", markDone: "Tout marquer comme fait", nothingLeft: "Tout est fait. Bravo, double certifié !", byPhase: "Progression par phase",
    phase: "Phase", total: "TOTAL", ptTitle: "Scores des examens blancs", ptHelp: "Objectif : ≥ 80 % sur chaque Practice Test avant l'examen (au-dessus de 80 %, l'examen réel se passe en général sans souci). Saisis le score dans la séance.",
    chTitle: "QCM MyCertif AWS (meilleur score)", chHelp: "Calculé à partir de ton historique MyCertif. Vert : ≥ 80 %.",
    mile: "Jalon", mBooked: "Examen {c} réservé le {d}", mBook: "Réserver l'examen {c} pour le {d} (environ 3 semaines avant)", mEsl: "Demander une fois pour toutes l'aménagement ESL (+30 min) dans ton compte AWS Certification",
    mVoucher: "Récupérer le bon de -50 % (compte AWS Certification > Benefits) pour payer la SCS-C03 150 $ au lieu de 300 $", mCyber: "Soldes Udemy jusqu'au 30/11/2026 : acheter les 4 cours maintenant",
    gatesT: "Passages possibles de l'examen", gateAfter: "après les 6 examens blancs {b}", okGate: "✓ Ta date réservée tombe après le passage possible n° {k} ({d}) : c'est bon si tu as ≥ 80 % sur les 6 examens blancs {b}. Les blocs suivants deviennent facultatifs.",
    plannedDate: "Date prévue par le planning", bookedDate: "Date réservée", lastPt: "Dernier examen blanc prévu",
    okMargin: "✓ Programme fini à temps : {n} j de marge avant ton examen.", okSame: "✓ Ton examen tombe le jour prévu par le planning.",
    tightEnd: "Ton examen tombe {n} j avant la date prévue, mais après le dernier examen blanc : seules les révisions finales sont à resserrer.",
    shortPt: "Ton examen tombe avant la fin des examens blancs : il manque {n} j pour finir le programme à ce rythme.",
    suggest: "Rythme {r} ({h} h/sem) : programme fini le {d}.", apply: "Appliquer ce rythme", noFit: "Même en Intensif, le programme finit le {d} : décale l'examen ou ajoute des créneaux dans Réglages du planning.", registered: "Inscrit", passed: "Réussi",
    fmt: "Format", passMark: "Score de réussite", price: "Prix", language: "Langue", domains: "Domaines",
    examNote: "Vérifié le 27/11/2026 sur aws.amazon.com. Repassage possible après 14 jours. Résultat sous 5 jours ouvrés. Certification valable 3 ans.",
    budgetIntro: "Prix Udemy relevés le 27/11/2026 (soldes Cyber Week jusqu'au 30/11). Prix des examens : aws.amazon.com. Le taux de change est réglable.",
    rate: "Taux de change (1 $ = x €)", item: "Poste", amount: "Montant", inEur: "En €", total2: "TOTAL (tout réussi du 1er coup, avec le bon -50 %)", retake: "Par repassage éventuel",
    resNote: "Les durées viennent des sommaires Udemy (SAA 13 h 50 de vidéo depuis le 15/12/2026, SCS 16 h 57). Chaque séance de cours prévoit autant de labs que de vidéo : tu regardes, puis tu refais les hands-on dans ta console AWS.",
    synced: "Synchronisé", syncing: "Synchronisation…", offline: "Hors ligne : enregistré ici", err: "Erreur de synchronisation", local: "Enregistré sur cet appareil",
    end: "Fin du cursus", hTotal: "h de travail", h: "h", free: "Créneau libre (rattrapage)",
    lsTitle: "Écoute en parallèle", lsHelp: "en plus de la séance, dans les transports, au sport…", lsOpt: "Écoute des livres AWS 40 min par jour (en plus de la séance de travail)",
    lsPart: "de {a} à {z} min sur {n}", lsPass: "tour {n}", lsListen: "Écouter", lsResume: "Reprendre l'écoute", lsRead: "Lire", openBook: "Ouvrir le résumé", kListen: "Écoute faite", lsWeek: "d'écoute",
  },
  en: {
    title: "AWS path", tabPlan: "Schedule", tabProg: "Progress", tabExams: "Exams", tabBudget: "Budget", tabRes: "Resources",
    settings: "Schedule settings", rhythm: "Pace", custom: "Custom", startDate: "Start date", perWeek: "per week",
    holidays: "No session on Dec 24, 25, 31 and Jan 1", gap: "Break after the SAA exam (before the security bridge)", gapDays: "days",
    replan: "Re-plan from today", replanHelp: "Sessions not done restart from today (late or ahead, the schedule follows). Changing the start date recomputes the whole schedule from that date.",
    askTitle: "Session done on another day", askBody: "Planned for {p}, done today ({d}). Shift the rest of the programme from today?",
    askYes: "Yes, shift the rest", askNo: "No, keep the dates", startDone: "Schedule recomputed from {d}",
    replanDone: "Schedule re-planned from today", unanchor: "Undo re-plan", reset: "Uncheck all",
    confirmReset: "Uncheck every AWS session and clear notes and scores?", resetDone: "Path reset",
    search: "Search sessions…", allPhases: "All phases", allTypes: "All types", hideDone: "Hide completed sessions", gotoNext: "Go to next session",
    week: "Week", sessions: "sessions", tasks: "tasks", late: "overdue", note: "Note", addNote: "+ note", noteph: "Your notes…", noResults: "No session matches the filters.",
    open: "Open", launch: "Start the quiz", best: "best", never: "not done yet", score: "Score %", scoreph: "e.g. 78",
    kTasks: "Tasks done", kHours: "Hours done", kLate: "Overdue", kNext: "Next exam", of: "of", inDays: "in {n} d", today: "today",
    nextTitle: "Next session", markDone: "Mark all done", nothingLeft: "All done. Congratulations, double certified!", byPhase: "Progress by phase",
    phase: "Phase", total: "TOTAL", ptTitle: "Practice exam scores", ptHelp: "Goal: ≥ 80 % on every Practice Test before the exam (above 80 %, the real exam usually goes fine). Enter the score in the session.",
    chTitle: "MyCertif AWS quizzes (best score)", chHelp: "Computed from your MyCertif history. Green: ≥ 80 %.",
    mile: "Milestone", mBooked: "{c} exam booked on {d}", mBook: "Book the {c} exam for {d} (about 3 weeks ahead)", mEsl: "Request the ESL accommodation (+30 min) once in your AWS Certification account",
    mVoucher: "Get the 50% voucher (AWS Certification account > Benefits) to pay $150 instead of $300 for SCS-C03", mCyber: "Udemy sale until 30 Nov 2026: buy the 4 courses now",
    gatesT: "Possible exam dates", gateAfter: "after the 6 {b} practice exams", okGate: "✓ Your booked date is after possible date #{k} ({d}): fine if you score ≥ 80 % on the 6 {b} practice exams. The next blocks become optional.",
    plannedDate: "Date from the schedule", bookedDate: "Booked date", lastPt: "Last practice exam planned",
    okMargin: "✓ Programme done in time: {n} d of margin before your exam.", okSame: "✓ Your exam falls on the planned day.",
    tightEnd: "Your exam is {n} d before the planned date, but after the last practice exam: only the final review needs squeezing.",
    shortPt: "Your exam falls before the end of the practice exams: {n} d short to finish the programme at this pace.",
    suggest: "{r} pace ({h} h/week): programme done on {d}.", apply: "Use this pace", noFit: "Even at Intensive pace the programme ends on {d}: move the exam or add slots in the schedule settings.", registered: "Registered", passed: "Passed",
    fmt: "Format", passMark: "Passing score", price: "Price", language: "Language", domains: "Domains",
    examNote: "Checked on 27 Nov 2026 on aws.amazon.com. Retake after 14 days. Results within 5 business days. Valid 3 years.",
    budgetIntro: "Udemy prices noted on 27 Nov 2026 (Cyber Week sale until 30 Nov). Exam prices: aws.amazon.com. The exchange rate can be adjusted.",
    rate: "Exchange rate ($1 = x €)", item: "Item", amount: "Amount", inEur: "In €", total2: "TOTAL (all passed first time, with the 50% voucher)", retake: "Per possible retake",
    resNote: "Durations come from the Udemy outlines (SAA 13 h 50 of video since 15 Dec 2026, SCS 16 h 57). Each course session plans as much lab time as video: watch, then redo the hands-on in your AWS console.",
    synced: "Synced", syncing: "Syncing…", offline: "Offline: saved here", err: "Sync error", local: "Saved on this device",
    end: "Path ends", hTotal: "h of work", h: "h", free: "Free slot (catch-up)",
    lsTitle: "Listening on the side", lsHelp: "on top of the session: commute, gym…", lsOpt: "Listen to the AWS books 40 min a day (on top of the work session)",
    lsPart: "min {a} to {z} of {n}", lsPass: "round {n}", lsListen: "Listen", lsResume: "Resume listening", lsRead: "Read", openBook: "Open the summary", kListen: "Listening done", lsWeek: "of listening",
  },
};
const BUDGET = [
  { fr: "Udemy – AWS SAA-C03 2026 (13 h 50)", en: "Udemy – AWS SAA-C03 2026 (13 h 50)", amt: 24.99, cur: "€", st: { fr: "Estimation (remplace le cours Maarek le 15/12)", en: "Estimate (replaces the Maarek course on 15 Dec)" } },
  { fr: "Udemy – Practice Exams SAA-C03", en: "Udemy – Practice Exams SAA-C03", amt: 24.99, cur: "€", st: { fr: "Prix soldé au 27/11", en: "Sale price on 27 Nov" } },
  { fr: "Udemy – Ultimate AWS SCS-C03", en: "Udemy – Ultimate AWS SCS-C03", amt: 24.99, cur: "€", st: { fr: "Estimation (prix absent de la page envoyée)", en: "Estimate (price missing from the page sent)" } },
  { fr: "Udemy – Practice Exams SCS-C03", en: "Udemy – Practice Exams SCS-C03", amt: 12.99, cur: "€", st: { fr: "Prix soldé au 27/11", en: "Sale price on 27 Nov" } },
  { fr: "Examen SAA-C03", en: "SAA-C03 exam", amt: 150, cur: "$", st: { fr: "Vérifié aws.amazon.com", en: "Checked aws.amazon.com" } },
  { fr: "Examen SCS-C03 (300 $ − bon de 50 % après la SAA)", en: "SCS-C03 exam ($300 − 50% voucher after the SAA)", amt: 150, cur: "$", st: { fr: "Vérifié aws.amazon.com", en: "Checked aws.amazon.com" } },
  { fr: "AWS Free Tier pour les hands-on (avec alerte Budgets)", en: "AWS Free Tier for the hands-on (with a Budgets alert)", amt: 0, cur: "€", st: { fr: "Gratuit si tu nettoies après chaque lab", en: "Free if you clean up after each lab" } },
];

/* ------------------------------------------------------------------ état */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parseD = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (b, n) => { const d = new Date(b); d.setDate(d.getDate() + n); return d; };
const todayD = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function defaultAws() {
  return { v: 2, start: "2026-11-30", preset: "normal", days: PRESETS.normal.d.slice(), hol: true, gap: 7, rate: 0.86,
    done: {}, notes: {}, scores: {}, heard: {}, listen: true, anchor: null, pins: {}, exams: { saa: {}, scs: {} } };
}
export function normalizeAws(s) {
  const o = defaultAws();
  if (!s || typeof s !== "object") return o;
  if (typeof s.start === "string" && DATE_RE.test(s.start)) o.start = s.start;
  if (PRESETS[s.preset] || s.preset === "custom") o.preset = s.preset;
  if (Array.isArray(s.days) && s.days.length === 7 && s.days.every(n => DAY_OPTS.includes(n)) && s.days.some(n => n > 0)) o.days = s.days.slice();
  if (o.preset !== "custom") o.days = PRESETS[o.preset].d.slice();
  if (typeof s.hol === "boolean") o.hol = s.hol;
  if (Number.isInteger(s.gap) && s.gap >= 0 && s.gap <= 60) o.gap = s.gap;
  if (typeof s.rate === "number" && isFinite(s.rate) && s.rate > 0) o.rate = s.rate;
  for (const k of ["done", "notes", "scores"]) if (s[k] && typeof s[k] === "object") for (const id in s[k]) {
    if (!BY_ID.has(id)) continue; const v = s[k][id];
    if (k === "done" && (v === true || typeof v === "number")) o.done[id] = v === true ? 1 : v;
    if (k === "notes" && typeof v === "string" && v.trim()) o.notes[id] = v.slice(0, 5000);
    if (k === "scores" && typeof v === "number" && v >= 0 && v <= 100) o.scores[id] = v;
  }
  if (s.heard && typeof s.heard === "object") for (const id in s.heard) if (LS_IDS.has(id) && typeof s.heard[id] === "number") o.heard[id] = s.heard[id];
  if (typeof s.listen === "boolean") o.listen = s.listen;
  // v2 : les anciens recalages (v1) dont la tâche est déjà faite figeaient tout le planning, même après un changement de date de début
  if (s.anchor && DATE_RE.test(s.anchor.date || "") && BY_ID.has(s.anchor.id) && !((s.v || 1) < 2 && o.done[s.anchor.id])) o.anchor = { date: s.anchor.date, id: s.anchor.id };
  // pins : tâche faite un autre jour que prévu, recalée sur le jour réel (la suite repart du lendemain)
  if (s.pins && typeof s.pins === "object") for (const id in s.pins) if (BY_ID.has(id) && o.done[id] && DATE_RE.test(s.pins[id])) o.pins[id] = s.pins[id];
  o.v = 2;
  if (s.exams) for (const c of ["saa", "scs"]) { const x = s.exams[c] || {}; o.exams[c] = { registered: !!x.registered, passed: !!x.passed, ...(DATE_RE.test(x.date || "") ? { date: x.date } : {}) }; }
  return o;
}

/* ------------------------------------------------------------------ calcul du planning */
// Range les tâches dans les créneaux (jour → minutes). Une tâche « long » attend un créneau assez grand ;
// en attendant, les créneaux trop courts prennent une tâche « flex » plus loin dans la même certification.
export function schedule(S) {
  const cap = d => { if (S.hol && HOLIDAYS.includes(iso(d).slice(5))) return 0; return S.days[(d.getDay() + 6) % 7] || 0; };
  const maxCap = Math.max(...S.days);
  const sessions = [];   // { date, tasks: [idx], min, free? }
  const at = new Array(TASKS.length).fill(null);
  // la révision express « veille » (eve) ne passe pas dans la file : elle est posée la veille de l'examen calculé, en plus de la séance
  const queue = TASKS.map((t, i) => i).filter(i => !TASKS[i].eve);
  const anchorIdx = S.anchor ? BY_ID.get(S.anchor.id) : -1;
  let d = parseD(S.start), guard = 0, examEnd = null, anchored = anchorIdx < 0, gapDone = false;
  // après un recalage, une tâche déjà faite plus loin dans la liste (ex. un QCM fait en avance) garde sa place mais ne prend pas de temps
  const place = (ses, qi) => { const i = queue[qi]; ses.tasks.push(i); ses.min += anchorIdx >= 0 && anchored && S.done[TASKS[i].id] ? 0 : TASKS[i].min; at[i] = sessions.length; queue.splice(qi, 1); return TASKS[i]; };
  // tâche « flex » à avancer : seulement avant la prochaine tâche longue (une révision ne passe pas devant l'examen blanc suivant)
  const pins = S.pins || {}, pinOf = i => pins[TASKS[i].id];
  const flexAt = (cert, room) => { for (let n = 1; n < queue.length; n++) { const x = TASKS[queue[n]]; if (x.cert !== cert || x.long) return -1; if (x.flex && !pins[x.id] && x.min <= room + 10) return n; } return -1; };
  while (queue.length && guard++ < 5000) {
    if (!anchored && queue[0] >= anchorIdx) { anchored = true; d = parseD(S.anchor.date); }
    // tâche faite un autre jour et recalée : elle va à son jour réel (même sans créneau), la suite repart du lendemain
    if (pinOf(queue[0])) {
      const pd = pinOf(queue[0]), ses = { date: parseD(pd), tasks: [], min: 0 };
      while (queue.length && pinOf(queue[0]) === pd) { if (place(ses, 0).exam) examEnd = parseD(pd); }
      const last = sessions[sessions.length - 1];
      if (last && iso(last.date) === pd && !last.free) { ses.tasks.forEach(i => { at[i] = sessions.length - 1; }); last.tasks.push(...ses.tasks); last.min += ses.min; }
      else sessions.push(ses);
      d = addDays(parseD(pd), 1); continue;
    }
    // après l'examen SAA : pause, puis passerelle sécurité, puis SCS
    if (!gapDone && TASKS[queue[0]].cert !== "saa") { gapDone = true; if (examEnd) { const st = addDays(examEnd, 1 + S.gap); if (st > d) d = st; } }
    const c = cap(d);
    if (c > 0) {
      const ses = { date: new Date(d), tasks: [], min: 0 }, cert = TASKS[queue[0]].cert;
      // avant le recalage, la séance s'arrête juste avant la tâche de recalage (elle repart à la date du recalage)
      while (queue.length && TASKS[queue[0]].cert === cert && ses.min < c && !pinOf(queue[0]) && (anchored || queue[0] < anchorIdx)) {
        const h = TASKS[queue[0]], room = c - ses.min;
        if (!ses.tasks.length) {
          if (h.long && h.min > c + 10 && c < Math.min(maxCap, h.min)) {   // un créneau plus long viendra : on y garde la tâche longue
            const j = flexAt(cert, room); if (j > 0) { place(ses, j); continue; } break;
          }
          if (place(ses, 0).exam) { examEnd = new Date(d); break; }
          continue;
        }
        if (h.exam) break;
        if (h.min <= room + 10) { place(ses, 0); continue; }
        if (h.long) { const j = flexAt(cert, room); if (j > 0) { place(ses, j); continue; } }
        break;
      }
      sessions.push(ses.tasks.length ? ses : { ...ses, free: true });
    }
    d = addDays(d, 1);
  }
  placeEve(sessions, at);
  return { sessions, at };
}
// Révision express de 3 h : le jour d'avant l'examen (séance existante complétée, ou séance ajoutée ce jour-là), puis indices recalculés.
function placeEve(sessions, at) {
  TASKS.forEach((x, i) => {
    if (!x.eve) return;
    const ei = at[BY_ID.get(x.eve + "-exam")];
    if (ei == null) return;
    const day = iso(addDays(sessions[ei].date, -1));
    let k = sessions.findIndex(s => iso(s.date) === day);
    if (k < 0) { k = sessions.findIndex(s => iso(s.date) > day); const ses = { date: parseD(day), tasks: [], min: 0 }; if (k < 0) { sessions.push(ses); k = sessions.length - 1; } else sessions.splice(k, 0, ses); }
    const s = sessions[k]; delete s.free; s.tasks.push(i); s.min += x.min;
    at.fill(null); sessions.forEach((s2, k2) => s2.tasks.forEach(j => { at[j] = k2; }));   // une séance insérée décale les suivantes
  });
}

/* ------------------------------------------------------------------ écoute des livres (40 min par jour, en plus de la séance) */
const NEAL_T = [["Calcul", "Compute"], ["Stockage", "Storage"], ["Réseau et diffusion de contenu", "Networking & Content Delivery"], ["Bases de données", "Database"],
  ["Outils de gestion", "Management Tools"], ["Services média", "Media Services"], ["Analytique", "Analytics"], ["Intégration d'applications", "Application Integration"],
  ["Sécurité, identité et conformité", "Security, Identity & Compliance"], ["Migration", "Migration"]];
const BONSO_T = [["L'examen et la préparation", "The exam and how to prepare"], ["Bases du cloud, Well-Architected, reprise", "Cloud basics, Well-Architected, DR"], ["EC2 et Auto Scaling", "EC2 and Auto Scaling"],
  ["Conteneurs et serverless", "Containers and serverless"], ["S3, Glacier, Storage Gateway", "S3, Glacier, Storage Gateway"], ["EBS, EFS, FSx", "EBS, EFS, FSx"], ["RDS et Aurora", "RDS and Aurora"],
  ["DynamoDB, Redshift, autres bases", "DynamoDB, Redshift, other databases"], ["VPC", "VPC"], ["Route 53 et ELB", "Route 53 and ELB"], ["CloudFront, Direct Connect, Global Accelerator", "CloudFront, Direct Connect, Global Accelerator"],
  ["IAM, KMS, WAF, sécurité", "IAM, KMS, WAF, security"], ["Surveillance et messagerie", "Monitoring and messaging"], ["Développement, ML, déploiement", "Developer, ML, deployment"], ["Comparatif des services", "Service comparisons"]];
const C = n => ["aws-saa-c03", n], N = n => ["aws-neal-davis", n], J = n => ["aws-jon-bonso", n], M = n => ["aws-scs-munoz", n];
// SAA : dans l'ordre du cours (chaque passage complet = 1 tour) ; ensuite (passerelle et SCS) : le résumé Muñoz en entier puis les chapitres sécurité, en boucle
const LISTEN_SAA = [C(1), C(7), N(5), C(9), N(7), N(6), N(10), C(6), N(9), C(4), C(12), N(3), C(2), N(1), C(10), C(3), N(2), C(5), N(4), C(11), N(8), C(8), C(13),
  J(1), J(2), J(3), J(4), J(5), J(6), J(7), J(8), J(9), J(10), J(11), J(12), J(13), J(14), J(15)];
const LISTEN_SEC = [M(1), M(2), M(3), M(4), M(5), M(6), M(7), M(8), M(9), N(9), C(6), C(12), C(7), N(5), C(4), J(12)];
const LISTEN_DAY = 40, LISTEN_WPM = 155;
const lsTitle = (b, n, en) => (b === "aws-saa-c03" ? `Clinton ${en ? "ch." : "chap."} ${n} · ${CH[200 + n][en ? 1 : 0]}`
  : b === "aws-jon-bonso" ? `Jon Bonso ${en ? "ch." : "chap."} ${n} · ${BONSO_T[n - 1][en ? 1 : 0]}`
  : b === "aws-scs-munoz" ? `Muñoz ${en ? "ch." : "chap."} ${n} · ${MZ_T[n - 1][en ? 1 : 0]}` : `Neal Davis ${en ? "ch." : "chap."} ${n} · ${NEAL_T[n - 1][en ? 1 : 0]}`);
const lsLen = (b, n) => Math.max(1, Math.round(LW[b][n - 1] / LISTEN_WPM));
const lsKey = (grp, pass, b, n, from) => `ls-${grp}${pass}-${b === "aws-saa-c03" ? "c" : b === "aws-jon-bonso" ? "j" : b === "aws-scs-munoz" ? "m" : "n"}${n}-${from}`;
/** Écoute du jour pour chaque séance du planning : 40 min prises à la suite dans la liste (un chapitre peut
 *  s'étaler sur plusieurs jours, plusieurs petits chapitres peuvent tenir dans un jour), sauf le jour d'un examen.
 *  Morceau : { id, b, n, from, to, len, pass, min } (minutes de début et de fin dans le chapitre). */
export function listenPlan(p) {
  const st = { a: { pass: 1, i: 0, at: 0 }, s: { pass: 1, i: 0, at: 0 } }, out = new Array(p.sessions.length).fill(null);
  let grp = "a";
  p.sessions.forEach((s, k) => {
    if (s.tasks.length) grp = TASKS[s.tasks[0]].cert === "saa" ? "a" : "s";
    if (s.tasks.some(i => TASKS[i].exam || TASKS[i].eve)) return;   // ni le jour de l'examen, ni la veille (3 h de révision express)
    const list = grp === "a" ? LISTEN_SAA : LISTEN_SEC, c = st[grp], day = [];
    let need = LISTEN_DAY;
    while (need > 0 && c.pass <= 9) {
      const [b, n] = list[c.i], len = lsLen(b, n);
      if (c.at === 0 && day.length && need < 8) break;           // pas de début de chapitre de 3 min en fin d'écoute
      let take = Math.min(need, len - c.at);
      if (len - c.at - take < 5) take = len - c.at;              // pas de reste de moins de 5 min pour le lendemain
      day.push({ id: lsKey(grp, c.pass, b, n, c.at), b, n, from: c.at, to: c.at + take, len, pass: c.pass, min: take });
      need -= take; c.at += take;
      if (c.at >= len) { c.at = 0; c.i++; if (c.i >= list.length) { c.i = 0; c.pass++; } }
    }
    if (day.length) out[k] = day;
  });
  return out;
}
// ids possibles (pour ne garder que des cases valides dans les données)
const LS_IDS = { has: id => /^ls-[as][1-9]-[cnjm]\d{1,2}-\d{1,3}$/.test(id) };

/* ------------------------------------------------------------------ module */
export function createAwsPlan({ getLang, esc, toast, getData, setData, statusOf, startChapter, chapterBest, onSwitch, heardAt }) {
  let S = normalizeAws(getData());
  let tab = (() => { try { return localStorage.getItem("mycertif-aws-tab") || "plan"; } catch { return "plan"; } })();
  let root = null, openWeeks = null, plan = null;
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
  function reload() { S = normalizeAws(getData()); plan = null; lplan = null; openWeeks = null; if (root) render(); }
  const P = () => plan || (plan = schedule(S));
  let lplan = null;
  const LP = () => (S.listen ? lplan || (lplan = listenPlan(P())) : []);
  /** Bloc « Écoute en parallèle » d'une séance : morceaux de chapitres, case à cocher, boutons Écouter / Lire. */
  function listenHtml(k) {
    const day = LP()[k]; if (!day) return "";
    const en = lang() === "en", m = day.reduce((a, x) => a + x.min, 0);
    return `<div class="aw-listen"><div class="mono small aw-ls-h">🎧 ${esc(t("lsTitle"))} · ${fmtMin(m)} <span class="muted">· ${esc(t("lsHelp"))}</span></div>
      ${day.map(x => { const h = !!S.heard[x.id], rng = x.min < x.len ? `|${(x.from / x.len).toFixed(4)}~${(x.to / x.len).toFixed(4)}` : "";
        // écoute déjà commencée dans ce morceau (ou ce chapitre entier) : « Reprendre l'écoute », sinon « Écouter »
        const f = heardAt ? heardAt(x.b, x.n) : -1, go = f != null && f >= 0 ? (x.min >= x.len || (f >= x.from / x.len - 0.01 && f < x.to / x.len)) : f === null && x.min >= x.len;
        return `<div class="aw-ls-row${h ? " done" : ""}"><label class="sv-cb"><input type="checkbox" data-aw-heard="${x.id}" ${h ? "checked" : ""} aria-label="${esc(lsTitle(x.b, x.n, en))}"><span></span></label>
          <div class="aw-ls-t">${esc(lsTitle(x.b, x.n, en))}<span class="mono muted small"> · ${x.min < x.len ? esc(t("lsPart", { a: x.from, z: x.to, n: x.len })) : fmtMin(x.min)}${x.pass > 1 ? " · " + esc(t("lsPass", { n: x.pass })) : ""}</span></div>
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
  const examDate = c => dateOf(BY_ID.get(c + "-exam"));
  const weeklyMin = () => S.days.reduce((a, b) => a + b, 0) - 0;

  /* ---------- rendu ---------- */
  const TABS = [["plan", "tabPlan"], ["prog", "tabProg"], ["exams", "tabExams"], ["budget", "tabBudget"], ["res", "tabRes"]];
  function render(el) {
    if (el) root = el;
    if (!root) return;
    const s = stats(), st = statusOf();
    const p = Math.round((s.n / s.N) * 100);
    const e1 = examDate("saa"), e2 = examDate("scs");
    root.innerHTML = `
    <section class="sv aw">
      <div class="sv-head">
        <div class="sv-ring" style="--p:${p}"><span class="mono">${p}%</span></div>
        <div class="sv-head-txt">
          <div class="sv-head-logos">${certLogo("saa", 56, "", false)}${certLogo("scs", 56, "", false)}</div>
          <p class="mono kicker">&gt; aws certification path --saa-c03 --then scs-c03</p>
          <h1 class="glitch">${esc(t("title"))}</h1>
          <p class="muted sv-sub">SAA-C03 ${e1 ? "· " + esc(fmtShort(e1)) : ""} → SCS-C03 ${e2 ? "· " + esc(fmtShort(e2)) : ""} · ${s.n}/${s.N} ${esc(t("tasks"))}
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
        <label class="sv-field"><span class="mono">${esc(t("gap"))}</span><select id="aw-gap">${[0, 3, 7, 14, 21].map(n => `<option value="${n}" ${S.gap === n ? "selected" : ""}>${n} ${esc(t("gapDays"))}</option>`).join("")}</select></label>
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
    // jalons affichés en tête de la semaine où ils tombent
    const out = [], today = todayD();
    out.push({ d: parseD(S.start), txt: t("mCyber"), until: parseD("2026-11-30") });
    out.push({ d: parseD(S.start), txt: t("mEsl") });
    for (const c of ["saa", "scs"]) { const e = examDate(c); if (e && !(S.exams[c] || {}).registered) out.push({ d: addDays(e, -21), txt: t("mBook", { c: EXAMS[c].code, d: fmtShort(e) }) }); }
    const e1 = examDate("saa"); if (e1) out.push({ d: addDays(e1, 7), txt: t("mVoucher") });
    for (const c of ["saa", "scs"]) { const x = S.exams[c] || {}; if (x.date && !x.passed) out.push({ d: parseD(x.date), txt: t("mBooked", { c: EXAMS[c].code, d: fmtLong(parseD(x.date)) }) }); }
    return out.filter(m => !m.until || today <= m.until);
  }

  function taskHtml(i, sessIdx) {
    const x = TASKS[i], done = isDone(i), note = S.notes[x.id] || "";
    let extra = "";
    if (x.ch && startChapter) {
      const b = chapterBest(x.ch);
      extra += `<button class="btn btn-ghost btn-xs" data-aw-ch="${x.ch}">▶ ${esc(t("launch"))}</button><span class="mono small ${b >= 80 ? "aw-ok" : "muted"}">${b >= 0 ? `${esc(t("best"))} ${b} %` : esc(t("never"))}</span>`;
    }
    // tâche « lire le résumé puis faire le QCM » (chapitres 201-213) : le résumé du livre AWS s'ouvre dans l'onglet Résumé
    const bk = x.bk || (x.type === "qcm" && x.cert === "saa" && x.ch > 200 && x.ch < 214 ? ["aws-saa-c03", x.ch - 200] : null);
    if (bk) extra += `<button class="btn btn-ghost btn-xs" data-aw-listen="${bk[0]}|${bk[1]}">🎧 ${esc(t(heardAt && heardAt(bk[0], bk[1]) !== -1 ? "lsResume" : "lsListen"))}</button><a class="btn btn-ghost btn-xs" href="#/resumes/${bk[0]}/${bk[1]}">📖 ${esc(t("openBook"))}</a>`;
    if (x.pt) extra += `<label class="aw-score mono small">${esc(t("score"))} <input type="number" min="0" max="100" inputmode="numeric" data-aw-score="${x.id}" value="${S.scores[x.id] ?? ""}" placeholder="${esc(t("scoreph"))}"></label>`;
    return `<div class="aw-task${done ? " done" : ""}" id="aw-t-${i}">
      <label class="sv-cb"><input type="checkbox" data-aw-done="${i}" ${done ? "checked" : ""} aria-label="${esc(tl(x))}"><span></span></label>
      <div class="aw-tbody"><div class="sv-content"><span class="sv-badge mono aw-t-${x.type}">${esc(typeL(x.type))}</span>${esc(tl(x))} <span class="mono muted small">· ${fmtMin(x.min)}</span></div>
        <div class="muted small">${esc(lang() === "en" ? x.srcEn || x.src : x.src)}</div>
        ${extra ? `<div class="aw-extra">${extra}</div>` : ""}
        ${note ? `<div class="sv-note-prev mono">${esc(note)}</div>` : ""}
        ${videoSlot(`aws:${x.id}`, `Suivi AWS · ${tl(x)}`, "#/suivi", true)}</div>
      <div class="sv-notecell">${videoAddBtn(`aws:${x.id}`)}<button class="btn btn-ghost btn-xs${note ? " on" : ""}" data-aw-note="${i}">${note ? "✎ " + esc(t("note")) : esc(t("addNote"))}</button></div>
    </div>`;
  }

  function planHtml() {
    const p = P(), q = filters.q.trim().toLowerCase(), today = todayD();
    const weeks = new Map();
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
      const dn = allT.filter(isDone).length, first = p.sessions[ks[0]].date, monday = addDays(parseD(S.start), (w - 1) * 7);
      const hrs = allT.reduce((a, i) => a + TASKS[i].min, 0) / 60;
      const phases = [...new Set(allT.map(i => TASKS[i].ph))].map(phL).join(" · ");
      const open = q || filters.phase || filters.type || openWeeks.has(w);
      const wms = ms.filter(m => m.d >= monday && m.d < addDays(monday, 7) || (w === weeks.keys().next().value && m.d < monday));
      html += `<details class="sv-week" data-week="${w}" ${open ? "open" : ""}><summary>
        <span class="sv-wk-title mono">${esc(t("week"))} ${w}</span><span class="sv-wk-meta mono muted">${fmtShort(monday)} – ${fmtShort(addDays(monday, 6))} · ${ks.filter(k => p.sessions[k].tasks.length).length} ${esc(t("sessions"))} · ${num(hrs)} ${t("h")}</span>
        <span class="sv-wk-phase mono">${esc(phases)}</span><span class="sv-wk-prog mono"><span class="bar"><span style="width:${(dn / allT.length) * 100}%"></span></span>${dn}/${allT.length}</span></summary>
        ${wms.map(m => `<div class="aw-mile mono">★ ${esc(t("mile"))} · ${esc(m.txt)}</div>`).join("")}`;
      for (const k of ks) {
        const s = p.sessions[k];
        const tv = s.tasks.filter(i => visT.has(i));
        if (!tv.length && !(s.free && !q && !filters.phase && !filters.type && !filters.hide)) continue;
        const sDone = s.tasks.length && s.tasks.every(isDone), late = !sDone && s.tasks.length && s.date < today, isT = s.date.getTime() === today.getTime();
        const exam = s.tasks.some(i => TASKS[i].exam);
        html += `<div class="aw-sess${sDone ? " done" : ""}${isT ? " today" : ""}${exam ? " exam" : ""}${s.free ? " free" : ""}">
          <div class="aw-sh"><div class="sv-date mono"><span class="sv-dow">${esc(fmtDow(s.date))}</span> ${fmtShort(s.date)}</div>
          <div class="sv-dur mono">${s.free ? "" : fmtMin(s.min)}</div>${exam ? certLogo(TASKS[s.tasks.find(i => TASKS[i].exam)].cert, 34) : ""}${late ? `<span class="sv-late mono">${esc(t("late"))}</span>` : ""}</div>
          ${s.free ? `<div class="muted small mono aw-free">${esc(t("free"))}</div>` : tv.map(i => taskHtml(i, k)).join("")}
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

  function ptChart(c) {
    const ids = PTS[c].map(k => `${c}-${k}`), W = 320, H = 150, bw = W / ids.length;
    const bars = ids.map((id, k) => { const v = S.scores[id]; const h = v == null ? 0 : (v / 100) * (H - 30);
      const lab = c === "saa" ? id.split("-")[1].replace("bo", "B").replace("pt", "M").replace("nd", "N").replace("pe0", "C") : id.split("-")[1].replace("pt", "#").replace("pe0", "C").replace("mini", "M");
      return `<g><rect x="${k * bw + 6}" y="${H - 18 - h}" width="${bw - 12}" height="${h}" rx="4" class="${v >= 80 ? "aw-bar-ok" : "aw-bar"}"></rect>
        <text x="${k * bw + bw / 2}" y="${H - 4}" text-anchor="middle" class="aw-ax">${lab}</text>
        ${v != null ? `<text x="${k * bw + bw / 2}" y="${H - 22 - h}" text-anchor="middle" class="aw-val">${v}</text>` : ""}</g>`; }).join("");
    const y80 = H - 18 - 0.8 * (H - 30);
    return `<svg viewBox="0 0 ${W} ${H}" class="aw-chart" role="img" aria-label="${esc(EXAMS[c].code)}"><line x1="0" x2="${W}" y1="${y80}" y2="${y80}" class="aw-80"></line><text x="${W - 2}" y="${y80 - 3}" text-anchor="end" class="aw-ax">80 %</text>${bars}</svg>`;
  }

  function progHtml() {
    const s = stats(), today = todayD();
    let nextExam = null;
    for (const c of ["saa", "scs"]) { if ((S.exams[c] || {}).passed) continue; const d = S.exams[c].date ? parseD(S.exams[c].date) : examDate(c); if (d) { nextExam = { c, d }; break; } }
    const kpi = (l, v, sub = "") => `<div class="stat"><span class="stat-val mono">${v}</span><span class="stat-lbl">${esc(l)}</span>${sub ? `<span class="stat-lbl">${sub}</span>` : ""}</div>`;
    const ni = nextIndex();
    let next;
    if (ni < 0) next = `<p>${esc(t("nothingLeft"))}</p>`;
    else {
      const p = P(), k = p.at[ni], ses = p.sessions[k], d = ses.date;
      next = `<div class="aw-next-h mono muted small">${esc(fmtLong(d))} · ${fmtMin(ses.min)}${d < today ? ` <span class="sv-late">${esc(t("late"))}</span>` : ""}</div>
        ${ses.tasks.filter(i => !isDone(i)).map(i => taskHtml(i, k)).join("")}
        ${listenHtml(k)}
        <button class="btn btn-primary btn-sm" id="aw-mark-next" data-sess="${k}">✓ ${esc(t("markDone"))}</button>`;
    }
    let rowsH = "", tot = { n: 0, d: 0, h: 0, hd: 0 };
    for (const ph of [...new Set(TASKS.map(x => x.ph))]) {
      let n = 0, d = 0, h = 0, hd = 0; TASKS.forEach((x, i) => { if (x.ph !== ph) return; n++; h += x.min; if (isDone(i)) { d++; hd += x.min; } });
      tot.n += n; tot.d += d; tot.h += h; tot.hd += hd;
      rowsH += `<tr><td>${esc(phL(ph))}</td><td class="num">${d}/${n}</td><td class="num">${num(hd / 60)}/${num(h / 60)}</td><td class="num">${pct(h ? hd / h : 0)}</td></tr>`;
    }
    const chs = Object.keys(CH).map(Number).filter(c => c > 200);
    const chGrid = chs.map(c => { const b = chapterBest(c); return `<button class="aw-chip mono ${b >= 80 ? "ok" : b >= 0 ? "ko" : ""}" data-aw-ch="${c}" title="${esc(CH[c][lang() === "en" ? 1 : 0])}">CH${String(c - 200).padStart(2, "0")}<b>${b >= 0 ? b + "%" : "–"}</b></button>`; }).join("");
    const days = nextExam ? Math.round((nextExam.d - today) / 864e5) : null;
    return `<div class="stats sv-stats">
        ${kpi(t("kTasks"), `${s.n}<small>/${s.N}</small>`)}
        ${kpi(t("kHours"), `${num(s.h)}<small> ${t("h")}</small>`, `${t("of")} ${num(s.H)} ${t("h")} · ${pct(s.h / s.H)}`)}
        ${kpi(t("kLate"), `${s.late}`)}
        ${S.listen ? (() => { let L = 0, H = 0; LP().forEach(d => d && d.forEach(x => { L += x.min; if (S.heard[x.id]) H += x.min; }));
          return kpi("🎧 " + t("kListen"), `${num(H / 60)}<small> ${t("h")}</small>`, `${t("of")} ${num(L / 60)} ${t("h")}`); })() : ""}
        ${kpi(t("kNext"), nextExam ? esc(EXAMS[nextExam.c].code) : "—", nextExam ? esc(fmtShort(nextExam.d)) + " · " + esc(days === 0 ? t("today") : t("inDays", { n: days })) : "")}
      </div>
      <div class="sv-grid">
        <div class="panel sv-span"><h3 class="section-title mono">// ${esc(t("nextTitle"))}</h3>${next}</div>
        <div class="panel"><h3 class="section-title mono">// ${esc(t("ptTitle"))}</h3>
          <div class="aw-charts"><div><p class="mono small">${certLogo("saa", 28)}SAA-C03</p>${ptChart("saa")}</div><div><p class="mono small">${certLogo("scs", 28)}SCS-C03</p>${ptChart("scs")}</div></div>
          <p class="muted small">${esc(t("ptHelp"))}</p></div>
        <div class="panel"><h3 class="section-title mono">// ${esc(t("chTitle"))}</h3><div class="aw-chips">${chGrid}</div><p class="muted small">${esc(t("chHelp"))}</p></div>
        <div class="panel sv-span"><h3 class="section-title mono">// ${esc(t("byPhase"))}</h3><div class="sv-tw"><table><thead><tr><th>${esc(t("phase"))}</th><th class="num">${esc(t("tasks"))}</th><th class="num">${esc(t("h"))}</th><th class="num">%</th></tr></thead>
          <tbody>${rowsH}<tr class="sv-total"><td>${esc(t("total"))}</td><td class="num">${tot.d}/${tot.n}</td><td class="num">${num(tot.hd / 60)}/${num(tot.h / 60)}</td><td class="num">${pct(tot.hd / tot.h)}</td></tr></tbody></table></div></div>
      </div>`;
  }

  // passages possibles (SAA) : après chaque bloc de 6 examens blancs
  const GATE_N = ["BONSO", "MAAREK", "NEAL DAVIS"];
  const gates = c => (c !== "saa" ? [] : [1, 2, 3].map(k => ({ k, name: GATE_N[k - 1], d: dateOf(BY_ID.get(`saa-gate${k}`)) })));
  function examsHtml() {
    return `<div class="sv-exams">${["saa", "scs"].map(c => { const e = EXAMS[c], st = S.exams[c] || {}, pd = examDate(c);
      const lastPt = dateOf(BY_ID.get(`${c}-${PTS[c][PTS[c].length - 1]}-c2`));
      let margin = "";
      if (st.date && pd && !st.passed) {
        const b = parseD(st.date), n = Math.round((b - pd) / 864e5);
        if (n > 0) margin = `<p class="small aw-ok">${esc(t("okMargin", { n }))}</p>`;
        else if (n === 0) margin = `<p class="small aw-ok">${esc(t("okSame"))}</p>`;
        else if (gates(c).some(g => g.d && g.d <= b)) { const g = gates(c).filter(x => x.d && x.d <= b).pop();
          margin = `<p class="small aw-ok">${esc(t("okGate", { k: g.k, d: fmtShort(g.d), b: g.name }))}</p>`; }
        else if (lastPt && b > lastPt) margin = `<p class="small aw-warn">${esc(t("tightEnd", { n: -n }))}</p>`;
        else {
          // quel rythme tient la date réservée ?
          let fit = null, last = null;
          for (const k of Object.keys(PRESETS)) {
            const T = { ...S, preset: k, days: PRESETS[k].d.slice(), anchor: S.anchor, pins: S.pins }, sc = schedule(T), ei = sc.at[BY_ID.get(c + "-exam")];
            const ed = ei == null ? null : sc.sessions[ei].date; last = { k, ed };
            if (ed && ed <= b && PRESETS[k].d.reduce((a, x) => a + x, 0) > S.days.reduce((a, x) => a + x, 0)) { fit = { k, ed }; break; }
          }
          margin = `<p class="small aw-warn">${esc(t("shortPt", { n: -n }))}</p>` + (fit
            ? `<p class="small">${esc(t("suggest", { r: tl(PRESETS[fit.k]), h: num(PRESETS[fit.k].d.reduce((a, x) => a + x, 0) / 60), d: fmtShort(fit.ed) }))} <button class="btn btn-ghost btn-xs" data-aw-preset-fit="${fit.k}">${esc(t("apply"))}</button></p>`
            : `<p class="small muted">${esc(t("noFit", { d: last && last.ed ? fmtShort(last.ed) : "—" }))}</p>`);
        }
      }
      return `<div class="panel sv-exam${st.passed ? " passed" : ""}"><div class="cert-head">${certLogo(c, 72, "", false)}<div><p class="ch-num mono">${esc(e.code)}</p><h3>${esc(e.name)}</h3></div></div>
        <p><span class="muted">${esc(t("plannedDate"))} : </span><strong>${pd ? esc(fmtLong(pd)) : "—"}</strong></p>
        ${lastPt ? `<p class="small"><span class="muted">${esc(t("lastPt"))} : </span>${esc(fmtLong(lastPt))}</p>` : ""}
        ${gates(c).length ? `<p class="small"><span class="muted">${esc(t("gatesT"))} :</span><br>${gates(c).map(g => `n° ${g.k} · ${esc(t("gateAfter", { b: g.name }))} : <strong>${g.d ? esc(fmtLong(g.d)) : "—"}</strong>`).join("<br>")}</p>` : ""}
        <label class="sv-field"><span class="mono">${esc(t("bookedDate"))}</span><input type="date" data-aw-booked="${c}" value="${st.date || ""}"></label>
        ${margin}
        <p class="muted small">${esc(t("fmt"))} : ${e.q} Q · ${e.dur} min<br>${esc(t("passMark"))} : ${e.pass}<br>${esc(t("price"))} : ${money(e.price, "$")}<br>${esc(t("language"))} : ${esc(e.lang[lang()])}${e.domains ? `<br>${esc(t("domains"))} : ${esc(e.domains)}` : ""}</p>
        <a class="btn btn-ghost btn-xs" href="${e.url}" target="_blank" rel="noopener">aws.amazon.com ↗</a>
        <div class="sv-checks"><label class="sv-chk"><input type="checkbox" data-aw-exam="${c}" data-k="registered" ${st.registered ? "checked" : ""}> ${esc(t("registered"))}</label>
        <label class="sv-chk"><input type="checkbox" data-aw-exam="${c}" data-k="passed" ${st.passed ? "checked" : ""}> ${esc(t("passed"))}</label></div></div>`; }).join("")}</div>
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
      <tr><td class="muted">${esc(t("retake"))} SAA / SCS</td><td class="num muted">${money(150, "$")} / ${money(300, "$")}</td><td class="num muted">${money(150 * S.rate, "€")} / ${money(300 * S.rate, "€")}</td></tr></tbody></table></div></div>`;
  }

  function resHtml() {
    return `<div class="sv-res">${RES.map(r => `<a class="panel sv-res-item" href="${esc(r.u)}" target="_blank" rel="noopener"><strong>${esc(tl(r))}</strong><span class="mono muted small">${esc(r.u.replace(/^https:\/\/(www\.)?/, "").split("/")[0])} ↗</span></a>`).join("")}</div>
      <p class="scenario">${esc(t("resNote"))}</p>`;
  }

  /* ---------- événements ---------- */
  // Cocher une ou plusieurs tâches : si elles étaient prévues un autre jour, proposer de recaler la suite sur aujourd'hui
  function markDone(idx, after) {
    if (!idx.length) return;
    const now = Date.now(), td = todayD(), tdIso = iso(td);
    idx.forEach(i => { S.done[TASKS[i].id] = now; });
    const planned = dateOf(idx[0]);
    if (!planned || iso(planned) === tdIso) { save(); after(); return; }
    save(); after();
    askShift(planned, td, () => {
      S.pins = S.pins || {};
      idx.forEach(i => { S.pins[TASKS[i].id] = tdIso; });
      // un recalage manuel plus ancien ne doit pas renvoyer la suite avant aujourd'hui
      if (S.anchor && parseD(S.anchor.date) < td) S.anchor = null;
      openWeeks = null; save(); after(); toast(t("replanDone"), "ok");
    });
  }
  function askShift(planned, td, onYes) {
    const old = document.getElementById("aw-ask"); if (old) old.remove();
    const box = document.createElement("div"); box.id = "aw-ask"; box.className = "aw-ask"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    box.innerHTML = `<div class="panel aw-ask-card"><h3>${esc(t("askTitle"))}</h3><p>${esc(t("askBody", { p: fmtLong(planned), d: fmtLong(td) }))}</p>
      <div class="aw-ask-btns"><button class="btn btn-primary" data-a="y">${esc(t("askYes"))}</button><button class="btn btn-ghost" data-a="n">${esc(t("askNo"))}</button></div></div>`;
    const close = () => box.remove();
    box.addEventListener("click", e => { const a = e.target.closest("[data-a]"); if (e.target === box || a) { close(); if (a && a.dataset.a === "y") onYes(); } });
    document.body.appendChild(box);
  }
  function rerenderKeepScroll() { const y = scrollY; render(); scrollTo(0, y); }
  function bind() {
    const on = (sel, ev, fn) => { const el = root.querySelector(sel); if (el) el.addEventListener(ev, fn); };
    const keepOpen = () => { const d = root.querySelector(".sv-settings"); if (d) d.open = true; };
    root.querySelectorAll("[data-aw-tab]").forEach(b => (b.onclick = () => { tab = b.dataset.awTab; try { localStorage.setItem("mycertif-aws-tab", tab); } catch {} render(); scrollTo({ top: 0 }); }));
    root.querySelectorAll("[data-preset]").forEach(b => (b.onclick = () => { S.preset = b.dataset.preset; if (PRESETS[S.preset]) S.days = PRESETS[S.preset].d.slice(); openWeeks = null; save(); render(); keepOpen(); }));
    root.querySelectorAll("[data-day]").forEach(sel => sel.addEventListener("change", () => {
      const days = S.days.slice(); days[+sel.dataset.day] = +sel.value; if (!days.some(n => n > 0)) { sel.value = S.days[+sel.dataset.day]; return; }
      S.days = days; S.preset = Object.keys(PRESETS).find(k => PRESETS[k].d.join() === days.join()) || "custom"; openWeeks = null; save(); render(); keepOpen(); }));
    // nouvelle date de début : tout le planning repart de cette date (les recalages précédents sont oubliés, les cases cochées restent)
    on("#aw-start", "change", e => { if (DATE_RE.test(e.target.value)) { S.start = e.target.value; S.anchor = null; S.pins = {}; openWeeks = null; save(); render(); keepOpen();
      toast(t("startDone", { d: fmtShort(parseD(S.start)) }), "ok"); } });
    on("#aw-hol", "change", e => { S.hol = e.target.checked; save(); render(); keepOpen(); });
    on("#aw-gap", "change", e => { S.gap = +e.target.value; save(); render(); keepOpen(); });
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
    // Écouter : ouvre le résumé dans l'onglet Résumé et lance la voix tout de suite, au début du morceau du jour
    // (ou là où l'écoute s'était arrêtée si c'est dans ce morceau) ; Lire : même endroit, sans la voix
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
      const c = inp.dataset.awBooked, x = S.exams[c] || (S.exams[c] = {}); if (DATE_RE.test(inp.value)) { x.date = inp.value; x.registered = true; } else delete x.date; save(); render(); }));
    root.querySelectorAll("[data-aw-exam]").forEach(cb => cb.addEventListener("change", () => {
      const x = S.exams[cb.dataset.awExam] || (S.exams[cb.dataset.awExam] = {}); x[cb.dataset.k] = cb.checked; save(); render(); }));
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
export const _test = { TASKS, schedule, normalizeAws, defaultAws, PRESETS };
