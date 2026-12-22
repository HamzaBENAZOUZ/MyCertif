import { canCast, pairedTv, sendVideo, tvVideoProgress } from "./cast.js";
/* Vidéos référencées (YouTube) partout dans l'appli.
   - Un « emplacement » (chapitre de résumé, séance du Suivi, étape d'un projet…) porte une clé stable, ex. « bk:<livre>:<n> ».
     Le module qui l'affiche y met videoSlot(clé, libellé, lien) ; ce module-ci le remplit tout seul (MutationObserver).
   - Chaque vidéo : identifiant YouTube, début (secondes) et titre, saisis par l'utilisateur.
   - Lecture : lecteur intégré (moteur LibreTube, PlayerActivity) avec sous-titres ; repli lecteur YouTube officiel.
   - Hors ligne (Android 3.68+) : AndroidVideo.dlStart/dlState/dlCancel/dlDelete/dlList, vidéo + audio + sous-titres.
     « Ouvrir dans une appli » passe l'adresse YouTube à Android (choix de l'appli : YouTube, un fork de LibreTube…).
   - Données dans la ligne Supabase du Suivi (clé « videos »), donc synchronisées entre appareils :
     { v:1, m:{ clé:[{ i, y, s, t }] }, w:{ clé:{ l:libellé, h:lien } }, at }  */

let ctx = null;            // { toast, getData, setData, getLang }
const editing = new Map(); // clé -> id de la vidéo en cours de modification, ou "new"

const L = {
  fr: { videos: "Vidéos", add: "Ajouter une vidéo", all: "Toutes mes vidéos", url: "Lien YouTube", urlPh: "https://youtu.be/… ou https://www.youtube.com/watch?v=…",
    title: "Titre (facultatif)", titlePh: "Ex. : Cours 3 – IAM policies", start: "Début (facultatif)", startPh: "ex. 1:23 ou 83",
    save: "Enregistrer", cancel: "Annuler", edit: "Modifier", del: "Supprimer", delQ: "Supprimer cette vidéo de cet endroit ?",
    open: "Ouvrir dans une appli", share: "Partager", play: "Lire la vidéo", from: "à partir de", seen: "Vue", resumeAt: "Reprendre à {t}", onTv: "Regarder sur la télé", bad: "Lien YouTube non reconnu.",
    badT: "Début non reconnu (ex. 1:23, 83 ou 1h02m03s).", saved: "Vidéo enregistrée.", deleted: "Vidéo supprimée.", copied: "Lien copié.",
    hint: "Le bouton 📲 ouvre la vidéo dans l'appli choisie dans Paramètres > Vidéos (LibreTube par défaut). Si elle n'est pas installée, Android te propose les applis possibles.",
    libTitle: "Mes vidéos", libSub: "Toutes les vidéos que tu as référencées dans l'appli, avec l'endroit où elles sont rangées.",
    libNone: "Aucune vidéo pour l'instant. Ajoute-en depuis un chapitre de résumé, une séance du Suivi ou une étape de projet (bouton 🎬), ou ci-dessous.",
    free: "Vidéos libres (sans emplacement)", goto: "Y aller", search: "Rechercher une vidéo…", n: "vidéo(s)",
    dl: "Hors ligne", dlTip: "Télécharger la vidéo et ses sous-titres pour la regarder sans connexion", dlWait: "En attente", dlOk: "Hors ligne",
    dlErr: "Réessayer", dlStarted: "Téléchargement lancé (720p max + sous-titres). Suis-le dans la notification.", dlCancelQ: "Annuler le téléchargement ?",
    saveFull: "Fichier complet", saveTip: "Enregistrer la vidéo complète dans Téléchargements/MyCertif : un fichier vidéo (image + voix) et ses sous-titres .srt, lisibles par VLC ou un autre lecteur", saveRun: "Enregistrement de la vidéo complète dans Téléchargements/MyCertif…", saveOk: "Vidéo enregistrée : Téléchargements/MyCertif/{f} (+ sous-titres .srt au même nom). Dans VLC, les sous-titres se chargent tout seuls.", saveErr: "Enregistrement impossible", saveNeedDl: "Télécharge d'abord la vidéo hors ligne (⬇).",
    dlDelQ: "Supprimer la copie hors ligne de cette vidéo ?", dlDeleted: "Copie hors ligne supprimée.", dlDone: "Vidéo disponible hors ligne.",
    dlFail: "Téléchargement impossible", subs: "sous-titres", mb: "Mo", offTitle: "Téléchargées sur cet appareil", offSync: "Synchroniser les voix (FR + EN)", offSyncTip: "Ajoute aux vidéos déjà téléchargées les voix et sous-titres français et anglais qui manquent", offSyncGo: "Synchronisation des voix lancée : suis-la dans la notification.",
    url2: "Lien YouTube (vidéo ou playlist)", urlPh2: "https://www.youtube.com/playlist?list=… ou https://youtu.be/…",
    kindPl: "Toute la playlist", kindV: "Seulement cette vidéo", form: "Formation", formPh: "Choisir la formation…", formNeed: "Choisis la formation de cette vidéo.",
    arch: "archivée", pl: "Playlist", plN: "{n} vidéos", plPlay: "Lire", plResume: "Reprendre ({n})", plList: "Vidéos", plAt: "Vidéo {i} sur {n}", plNow: "En cours",  plSync: "Actualiser la liste",
    plDl: "Tout hors ligne", plDlQ: "Télécharger les {n} vidéos de la playlist (720p max + sous-titres) ? Ça peut prendre de la place.", plDlNone: "Toutes les vidéos sont déjà hors ligne ou en cours.",
    plLoading: "Lecture de la playlist…", plOk: "Playlist à jour : {n} vidéos.", plFail: "Playlist illisible", plWait: "La liste des vidéos s'affichera après une actualisation depuis l'appli Android.",
    fTitle: "Vidéos de formation", fSub: "{v} vidéo(s) et {p} playlist(s), rangées par formation. Celles des formations archivées sont archivées avec elles.",
    fAdd: "Vidéo ou playlist", fAll: "Toutes", fNone: "Ajoute ici les vidéos et playlists YouTube de tes formations : choisis la formation à chaque ajout. Lecture dans le lecteur intégré, sous-titres et hors ligne compris.",
    fArchShow: "Afficher les vidéos des formations archivées ({n})", fArchHide: "Masquer les vidéos des formations archivées",
    dlAnalyse: "Analyse de la vidéo (voix et sous-titres)…", dlChoose: "Télécharger pour regarder hors ligne", dlVoice: "Voix", dlSubs: "Sous-titres",
    dlAll: "Tous", dlNone: "Aucun", dlSpoken: "langue parlée", dlGo: "Télécharger", dlStartedNoSub: "Téléchargement lancé (720p max, sans sous-titres).",
    ghTitle: "Sauvegarde dans un dépôt GitHub privé", ghHelp: "Les vidéos hors ligne sont envoyées dans un dépôt GitHub privé à toi (une Release par vidéo) ; le lecteur intégré les lit ensuite directement depuis GitHub, sur tous tes appareils où le dépôt est réglé. Usage personnel uniquement.",
    ghStep1: "Sur github.com : New repository, nom MyCertif-videos, Private, coche « Add a README ».", ghStep2: "Settings > Developer settings > Fine-grained tokens > Generate : Only select repositories = MyCertif-videos, Permissions : Contents, Actions et Workflows en Read and write.", ghStep3: "Colle le dépôt et le jeton ici (gardés sur cet appareil seulement, à refaire sur la tablette).",
    ghRepo: "Dépôt (propriétaire/nom)", ghToken: "Jeton", ghTokSet: "jeton enregistré (laisser vide pour le garder)", ghForget: "Oublier le jeton", ghForgot: "Jeton effacé.", ghTesting: "Vérification…",
    ghTestOk: "Dépôt privé prêt.", ghTestPublic: "Attention : ce dépôt est public. Rends-le privé avant d'y envoyer des vidéos.", ghFail: "GitHub", ghOk: "GitHub", ghUp: "Envoi", ghSend: "GitHub",
    ghLoading: "Lecture depuis ta sauvegarde GitHub…", ghTakeOver: "YouTube a bloqué GitHub : ce téléphone envoie {n} vidéo(s) à sa place.", ghSrvFailWeb: "YouTube a bloqué GitHub. Ouvre MyCertif sur ton téléphone : il enverra la vidéo à sa place.", plLoc: "Tout sur ce PC", locFound: "{n} vidéo(s) déjà copiée(s) retrouvée(s) dans ce dossier.", locOpfs: "Dossier impossible ici : copie dans le stockage du navigateur.", locNoFs: "ce navigateur ne permet pas d'enregistrer des fichiers (essaie Chrome ou Edge)", voice: "Voix", subOff: "Sans sous-titres", speed: "Vitesse", fs: "Plein écran", gear: "Réglages : voix, sous-titres, style, vitesse, volume", vol: "Volume (clic sur l'icône : couper le son)", subStyle: "Style des sous-titres : couleur, fond, taille", ssLbl: "Sous-titres", ssTip: "Taille des sous-titres (touches - et + aussi)", ssDn: "Sous-titres plus petits (touche -)", ssUp: "Sous-titres plus grands (touche +)", ssDemo: "Exemple de sous-titre à cette taille", seekTip: "Saut des flèches ← → du clavier (Maj : ×5)", subLay: "Sous-titres : une ou deux lignes, sur l'image ou sous la vidéo", slLbl: "Lignes de sous-titres", spLbl: "Position des sous-titres", sl2: "2 lignes", sl1: "1 ligne", spIn: "Sur l'image", spBelow: "Sous la vidéo", scW: "Blanc", scY: "Jaune", scC: "Cyan", scG: "Vert", scK: "Noir", sbBox: "Fond noir", sbHalf: "Fond léger", sbLine: "Contour seul", sbWhite: "Fond blanc", ghSetup: "Sur ce PC, règle d'abord ton dépôt GitHub et ton jeton (Paramètres > Vidéos).", locLoading: "Lecture de la copie sur ce PC…", locSend: "Sur ce PC", locOk: "sur ce PC", locTip: "Copier la vidéo et ses sous-titres depuis ta sauvegarde GitHub dans un dossier de ce PC (lecture sans réseau)", locDelTip: "Copie sur ce PC : clique pour la supprimer", locDelQ: "Supprimer la copie de cette vidéo sur ce PC ?", locDone: "Vidéo copiée sur ce PC.", locErr: "Copie sur ce PC impossible", locBad: "morceau incomplet", locNeedGh: "Sauvegarde d'abord la vidéo sur GitHub (☁).", locNoDir: "Aucun dossier choisi : clique d'abord sur « Choisir » ou sur 💾 d'une vidéo.", locInBrowser: "Les copies sont dans le stockage de MyCertif (Edge interdit les dossiers sur ce PC) : elles se lisent hors ligne ici. Pour VLC, clique sur ⬇ à côté d'une vidéo copiée : ses fichiers vont dans Téléchargements.", locPolicy: "Edge interdit l'accès aux dossiers sur ce PC (stratégie de l'entreprise) : les copies vont dans le stockage de MyCertif et se lisent hors ligne ici. Pour VLC, le bouton ⬇ d'une vidéo copiée met ses fichiers dans Téléchargements.", locStore: "stockage de MyCertif (dossiers interdits par Edge)", locExpTip: "Télécharger la vidéo complète en un seul fichier .mkv (image, toutes les voix, tous les sous-titres), lisible dans VLC", mkvGo: "Téléchargement du fichier complet : {f} (dans Téléchargements). Dans VLC : menu Audio pour la voix, Sous-titres pour les sous-titres.", mkvStarted: "GitHub assemble le fichier complet (image + voix + sous-titres), 1 à 5 min. Le téléchargement partira tout seul : garde MyCertif ouvert.", mkvWait: "Fichier complet en préparation sur GitHub…", mkvLong: "Le fichier complet n'est pas encore prêt : reclique sur ⬇ dans quelques minutes (suivi dans Actions du dépôt des vidéos).", mkvErr: "Fichier complet impossible", plMkv: "Tout télécharger (.mkv)", mkvGoDesk: "Téléchargement du fichier complet : {f} → MyCertif-data\\Vidéos.", deskDlOk: "Vidéo enregistrée : {p}", deskVids: "Vidéos téléchargées", plMkvTip: "Télécharger toutes les vidéos de la liste, chacune en un seul fichier .mkv (image, voix, sous-titres)", plMkvStarted: "GitHub assemble {n} fichier(s) complet(s) ({d} déjà téléchargé(s)). Ils partent dans Téléchargements au fur et à mesure : garde MyCertif ouvert.", plMkvDone: "{d}/{n} vidéo(s) téléchargée(s) en .mkv.", plMkvLeft: "{n} pas encore prête(s) ou en erreur : reclique plus tard.", locExported: "{n} fichier(s) envoyés dans Téléchargements. Dans VLC : ouvre la vidéo, puis Audio › Piste audio › Ajouter une piste externe, et Sous-titres › Ajouter un fichier.", locPathCopied: "Emplacement copié :", locPathIs: "Emplacement :", locNameOnly: "Nom du dossier copié : « {n} ». Le navigateur ne donne pas le chemin complet (MyCertif pour Windows, si). Chaque vidéo y a son sous-dossier.", locNoPath: "Dossier introuvable : rechoisis-le avec « Choisir ».", locPickStep: "choix du dossier", locBlocked: "Edge bloque l'accès aux dossiers pour MyCertif (refus enregistré). Pour le débloquer : clique sur le cadenas à gauche de l'adresse (ou ⋯ › Infos sur l'application › Autorisations), mets « Modification de fichiers » sur Autoriser, recharge, puis « Choisir ». Ou ouvre edge://settings/content/fileEditing et retire MyCertif de la liste Bloquer.", locChosen: "Dossier des copies :", locAskPath: "Edge ne donne que le nom du dossier (« {n} »). Colle ici une seule fois son chemin complet (dans l'Explorateur : clic droit sur le dossier › Copier en tant que chemin d'accès) :", locWhere: "Emplacement", locWhereTip: "Copier l'emplacement du dossier des vidéos sur ce PC", locGone: "le dossier des vidéos n'existe plus (déplacé, supprimé ou clé USB retirée). Clique encore sur 💾 pour choisir un dossier.", locPickNow: "Le dossier des vidéos n'existe plus : clique sur « Choisir » (en surbrillance) pour en prendre un, puis relance 💾.", ghMissing: "sauvegarde incomplète", ghPlayErr: "Sauvegarde GitHub illisible, lecture sur YouTube", ghTip: "Sauvegarder la vidéo (et ses sous-titres) dans ton dépôt GitHub privé", ghStarted: "Envoi vers GitHub lancé (téléchargement d'abord si besoin). Suis-le dans la notification.", ghDone: "Vidéo sauvegardée sur GitHub.",
    ghAlready: "Déjà sur GitHub : le lecteur intégré la lit depuis ta sauvegarde.", plGh: "Tout sur GitHub", ghCheck: "Vérification sur GitHub", plGhQ: "Envoyer les {n} vidéos de la playlist sur GitHub ?",
    ghModeL: "Envoi", ghModeSrv: "Par GitHub (sans passer par l'appareil)", ghModeDev: "Par cet appareil",
    ghModeHelp: "« Par GitHub » : ton dépôt télécharge lui-même la vidéo (720p, voix et sous-titres dans la langue de l'appli, sinon anglais), sans utiliser ta connexion ; compte quelques minutes par vidéo (minutes GitHub Actions de ton compte). Si YouTube bloque GitHub, passe à « Par cet appareil ».",
    ghSrv: "GitHub en cours…", ghSrvStarted: "GitHub télécharge la vidéo (quelques minutes). Elle sera lisible depuis ta sauvegarde quand ce sera fini.", ghSrvFail: "échec du téléchargement sur GitHub (YouTube a peut-être bloqué ; essaie « Par cet appareil » dans Paramètres)" },
  en: { videos: "Videos", add: "Add a video", all: "All my videos", url: "YouTube link", urlPh: "https://youtu.be/… or https://www.youtube.com/watch?v=…",
    title: "Title (optional)", titlePh: "E.g. Lesson 3 – IAM policies", start: "Start (optional)", startPh: "e.g. 1:23 or 83",
    save: "Save", cancel: "Cancel", edit: "Edit", del: "Delete", delQ: "Remove this video from here?",
    open: "Open in an app", share: "Share", play: "Play video", from: "from", seen: "Watched", resumeAt: "Resume at {t}", onTv: "Watch on the TV", bad: "YouTube link not recognised.",
    badT: "Start not recognised (e.g. 1:23, 83 or 1h02m03s).", saved: "Video saved.", deleted: "Video deleted.", copied: "Link copied.",
    hint: "The 📲 button opens the video in the app chosen in Settings > Videos (LibreTube by default). If it is not installed, Android lists the possible apps.",
    libTitle: "My videos", libSub: "Every video you referenced in the app, with where it is stored.",
    libNone: "No videos yet. Add some from a summary chapter, a Suivi session or a project step (🎬 button), or below.",
    free: "Free videos (no place)", goto: "Go there", search: "Search videos…", n: "video(s)",
    dl: "Offline", dlTip: "Download the video and its subtitles to watch without a connection", dlWait: "Waiting", dlOk: "Offline",
    dlErr: "Retry", dlStarted: "Download started (720p max + subtitles). Follow it in the notification.", dlCancelQ: "Cancel the download?",
    saveFull: "Full file", saveTip: "Save the full video to Downloads/MyCertif: one video file (picture + voices) and its .srt subtitles, playable in VLC or another player", saveRun: "Saving the full video to Downloads/MyCertif…", saveOk: "Video saved: Downloads/MyCertif/{f} (+ .srt subtitles with the same name). VLC loads the subtitles by itself.", saveErr: "Saving failed", saveNeedDl: "Download the video offline first (⬇).",
    dlDelQ: "Delete the offline copy of this video?", dlDeleted: "Offline copy deleted.", dlDone: "Video available offline.",
    dlFail: "Download failed", subs: "subtitles", mb: "MB", offTitle: "Downloaded on this device", offSync: "Sync voices (FR + EN)", offSyncTip: "Adds the missing French and English voices and subtitles to videos already downloaded", offSyncGo: "Voice sync started: follow it in the notification.",
    url2: "YouTube link (video or playlist)", urlPh2: "https://www.youtube.com/playlist?list=… or https://youtu.be/…",
    kindPl: "The whole playlist", kindV: "Only this video", form: "Course", formPh: "Pick the course…", formNeed: "Pick the course this video belongs to.",
    arch: "archived", pl: "Playlist", plN: "{n} videos", plPlay: "Play", plResume: "Resume ({n})", plList: "Videos", plAt: "Video {i} of {n}", plNow: "Now",  plSync: "Refresh the list",
    plDl: "All offline", plDlQ: "Download the {n} videos of the playlist (720p max + subtitles)? It may take space.", plDlNone: "Every video is already offline or downloading.",
    plLoading: "Reading the playlist…", plOk: "Playlist updated: {n} videos.", plFail: "Playlist unreadable", plWait: "The video list appears after a refresh from the Android app.",
    fTitle: "Course videos", fSub: "{v} video(s) and {p} playlist(s), grouped by course. Videos of archived courses are archived with them.",
    fAdd: "Video or playlist", fAll: "All", fNone: "Add the YouTube videos and playlists of your courses here: pick the course each time. Played in the built-in player, with subtitles and offline.",
    fArchShow: "Show videos of archived courses ({n})", fArchHide: "Hide videos of archived courses",
    dlAnalyse: "Analysing the video (voices and subtitles)…", dlChoose: "Download to watch offline", dlVoice: "Voice", dlSubs: "Subtitles",
    dlAll: "All", dlNone: "None", dlSpoken: "spoken language", dlGo: "Download", dlStartedNoSub: "Download started (720p max, no subtitles).",
    ghTitle: "Backup in a private GitHub repository", ghHelp: "Offline videos are uploaded to a private GitHub repository of yours (one Release per video); the built-in player then plays them straight from GitHub on every device where the repository is set. Personal use only.",
    ghStep1: "On github.com: New repository, name MyCertif-videos, Private, tick « Add a README ».", ghStep2: "Settings > Developer settings > Fine-grained tokens > Generate: Only select repositories = MyCertif-videos, Permissions: Contents, Actions and Workflows set to Read and write.", ghStep3: "Paste the repository and token here (kept on this device only, do it again on the tablet).",
    ghRepo: "Repository (owner/name)", ghToken: "Token", ghTokSet: "token saved (leave empty to keep it)", ghForget: "Forget the token", ghForgot: "Token deleted.", ghTesting: "Checking…",
    ghTestOk: "Private repository ready.", ghTestPublic: "Warning: this repository is public. Make it private before uploading videos.", ghFail: "GitHub", ghOk: "GitHub", ghUp: "Upload", ghSend: "GitHub",
    ghLoading: "Playing from your GitHub backup…", ghTakeOver: "YouTube blocked GitHub: this phone is sending {n} video(s) instead.", ghSrvFailWeb: "YouTube blocked GitHub. Open MyCertif on your phone: it will send the video instead.", plLoc: "All on this PC", locFound: "{n} video(s) already copied found in this folder.", locOpfs: "No folder access here: copied into the browser storage.", locNoFs: "this browser cannot save files (try Chrome or Edge)", voice: "Voice", subOff: "No subtitles", speed: "Speed", fs: "Full screen", gear: "Settings: voice, subtitles, style, speed, volume", vol: "Volume (click the icon to mute)", subStyle: "Subtitle style: colour, background, size", ssLbl: "Subtitles", ssTip: "Subtitle size (also - and + keys)", ssDn: "Smaller subtitles (- key)", ssUp: "Bigger subtitles (+ key)", ssDemo: "Sample subtitle at this size", seekTip: "Keyboard ← → jump (Shift: ×5)", subLay: "Subtitles: one or two lines, on the picture or below the video", slLbl: "Subtitle lines", spLbl: "Subtitle position", sl2: "2 lines", sl1: "1 line", spIn: "On the picture", spBelow: "Below the video", scW: "White", scY: "Yellow", scC: "Cyan", scG: "Green", scK: "Black", sbBox: "Black box", sbHalf: "Light box", sbLine: "Outline only", sbWhite: "White box", ghSetup: "On this PC, first set your GitHub repository and token (Settings > Videos).", locLoading: "Playing the copy on this PC…", locSend: "On this PC", locOk: "on this PC", locTip: "Copy the video and its subtitles from your GitHub backup to a folder on this PC (plays without network)", locDelTip: "Copy on this PC: click to delete it", locDelQ: "Delete the copy of this video on this PC?", locDone: "Video copied to this PC.", locErr: "Copy to this PC failed", locBad: "incomplete chunk", locNeedGh: "Back up the video to GitHub first (☁).", locNoDir: "No folder chosen yet: click « Choose » or 💾 on a video first.", locInBrowser: "Copies are in MyCertif's storage (Edge forbids folders on this PC): they play offline here. For VLC, click ⬇ next to a copied video: its files go to Downloads.", locPolicy: "Edge forbids folder access on this PC (company policy): copies go to MyCertif's storage and play offline here. For VLC, the ⬇ button of a copied video saves its files to Downloads.", locStore: "MyCertif storage (folders forbidden by Edge)", locExpTip: "Download the full video as one .mkv file (picture, all voices, all subtitles), plays in VLC", mkvGo: "Downloading the full file: {f} (in Downloads). In VLC: Audio menu for the voice, Subtitle menu for subtitles.", mkvStarted: "GitHub is building the full file (picture + voices + subtitles), 1 to 5 min. The download will start by itself: keep MyCertif open.", mkvWait: "Full file being prepared on GitHub…", mkvLong: "The full file isn't ready yet: click ⬇ again in a few minutes (see Actions in the videos repository).", mkvErr: "Full file failed", plMkv: "Download all (.mkv)", mkvGoDesk: "Downloading the full file: {f} → MyCertif-data\\Vidéos.", deskDlOk: "Video saved: {p}", deskVids: "Downloaded videos", plMkvTip: "Download every video of the list, each as one .mkv file (picture, voices, subtitles)", plMkvStarted: "GitHub is building {n} full file(s) ({d} already downloaded). They go to Downloads one by one: keep MyCertif open.", plMkvDone: "{d}/{n} video(s) downloaded as .mkv.", plMkvLeft: "{n} not ready yet or failed: click again later.", locExported: "{n} file(s) sent to Downloads. In VLC: open the video, then Audio › Audio track › Add external track, and Subtitle › Add file.", locPathCopied: "Location copied:", locPathIs: "Location:", locNameOnly: "Folder name copied: « {n} ». The browser doesn't give the full path (MyCertif for Windows does). Each video has its own subfolder in it.", locNoPath: "Folder not found: choose it again with « Choose ».", locPickStep: "choosing the folder", locBlocked: "Edge blocks folder access for MyCertif (a refusal was saved). To unblock: click the padlock left of the address (or ⋯ › App info › Permissions), set « File editing » to Allow, reload, then « Choose ». Or open edge://settings/content/fileEditing and remove MyCertif from the Block list.", locChosen: "Copies folder:", locAskPath: "Edge only gives the folder name (« {n} »). Paste its full path here once (in Explorer: right-click the folder › Copy as path):", locWhere: "Location", locWhereTip: "Copy the location of the videos folder on this PC", locGone: "the videos folder no longer exists (moved, deleted or USB stick removed). Click 💾 again to choose a folder.", locPickNow: "The videos folder no longer exists: click the highlighted « Choose » to pick one, then press 💾 again.", ghMissing: "incomplete backup", ghPlayErr: "GitHub backup unreadable, playing on YouTube", ghTip: "Back up the video (and its subtitles) to your private GitHub repository", ghStarted: "Upload to GitHub started (downloaded first if needed). Follow it in the notification.", ghDone: "Video backed up on GitHub.",
    ghAlready: "Already on GitHub: the built-in player plays it from your backup.", plGh: "All to GitHub", ghCheck: "Checking GitHub", plGhQ: "Send the {n} videos of the playlist to GitHub?",
    ghModeL: "Upload", ghModeSrv: "Through GitHub (not via this device)", ghModeDev: "From this device",
    ghModeHelp: "« Through GitHub »: your repository downloads the video itself (720p, voice and subtitles in the app language, else English) without using your connection; a few minutes per video (your GitHub Actions minutes). If YouTube blocks GitHub, switch to « From this device ».",
    ghSrv: "GitHub working…", ghSrvStarted: "GitHub is downloading the video (a few minutes). It will play from your backup when done.", ghSrvFail: "download failed on GitHub (YouTube may have blocked it; try « From this device » in Settings)" },
};
const t = k => L[ctx && ctx.getLang && ctx.getLang() === "en" ? "en" : "fr"][k];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- liens et temps ---------- */
const ID_RE = /^[A-Za-z0-9_-]{11}$/;
export function parseTime(v) {
  const s = String(v ?? "").trim().toLowerCase();
  if (!s) return 0;
  if (/^\d+$/.test(s)) return +s;
  if (/^\d+(:\d{1,2}){1,2}$/.test(s)) return s.split(":").reduce((a, x) => a * 60 + +x, 0);
  const m = s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if (m && (m[1] || m[2] || m[3])) return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
  return NaN;
}
export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(+sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60, p = n => String(n).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}
/** Lien YouTube (watch, youtu.be, shorts, live, embed, m., music.) ou identifiant seul → { y, s } ; sinon null. */
export function parseYt(input) {
  const raw = String(input ?? "").trim();
  if (!raw) return null;
  if (ID_RE.test(raw)) return { y: raw, s: 0 };
  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : "https://" + raw); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  const parts = u.pathname.split("/").filter(Boolean);
  let y = null;
  if (host === "youtu.be") y = parts[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (parts[0] === "watch") y = u.searchParams.get("v");
    else if (["embed", "shorts", "live", "v", "e"].includes(parts[0])) y = parts[1];
  }
  if (!y || !ID_RE.test(y)) return null;
  const tv = u.searchParams.get("t") || u.searchParams.get("start") || (u.hash.match(/t=([^&]+)/) || [])[1] || "";
  const s = parseTime(tv);
  return { y, s: Number.isFinite(s) ? s : 0 };
}
/** Lien collé → { y, s, p } : vidéo (y, début s) et/ou playlist (p) ; sinon null. */
const PL_RE = /^[A-Za-z0-9_-]{10,64}$/;
export function parseLink(input) {
  const raw = String(input ?? "").trim();
  if (!raw) return null;
  if (ID_RE.test(raw)) return { y: raw, s: 0, p: null };
  if (/^(PL|OL|UU|FL|LL)[A-Za-z0-9_-]{8,62}$/.test(raw)) return { y: null, s: 0, p: raw };
  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : "https://" + raw); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  const list = /^(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(host) ? u.searchParams.get("list") : null;
  const p = list && PL_RE.test(list) ? list : null;
  const v = parseYt(raw);
  if (!v && !p) return null;
  return { y: v ? v.y : null, s: v ? v.s : 0, p };
}
const watchUrl = v => v.p ? `https://www.youtube.com/playlist?list=${v.p}`
  : `https://www.youtube.com/watch?v=${v.y}${v.l ? `&list=${v.l}` : ""}${v.s ? `&t=${v.s}s` : ""}`;
const YT_API = () => `&enablejsapi=1${/^https?:$/.test(location.protocol) ? `&origin=${encodeURIComponent(location.origin)}` : ""}`;
const embedUrl = v => { const s = startOf(v); return `https://www.youtube-nocookie.com/embed/${v.y}?autoplay=1&rel=0&playsinline=1${YT_API()}${s ? `&start=${s}` : ""}`; };

/* ---------- état ---------- */
// u = dernière modification de la vidéo, x = vidéos supprimées { id: date } : servent à fusionner les ajouts
// faits sur plusieurs appareils du même compte (mergeVideos, appelée par la synchro du Suivi).
// playlist : { i, p, t, y (1re vidéo), by, n, it:[{ y, t, d }] } ; la liste « it » vient de l'appli Android (NewPipeExtractor)
const cleanIt = a => (Array.isArray(a) ? a : []).filter(x => x && ID_RE.test(x.y)).slice(0, 500)
  .map(x => ({ y: x.y, t: String(x.t || "").slice(0, 200), d: Math.max(0, Math.floor(+x.d || 0)) }));
const validV = v => !!v && (ID_RE.test(v.y) || (typeof v.p === "string" && PL_RE.test(v.p)));
const cleanV = v => {
  const o = { i: String(v.i || rid()), y: v.y, s: Math.max(0, Math.floor(+v.s || 0)), t: String(v.t || "").slice(0, 200) };
  if (typeof v.p === "string" && PL_RE.test(v.p)) {
    o.p = v.p; o.s = 0; o.it = cleanIt(v.it);
    if (o.it.length) o.y = o.it[0].y; else if (!ID_RE.test(o.y || "")) delete o.y;
    if (v.by) o.by = String(v.by).slice(0, 120);
    if (+v.n > 0) o.n = Math.floor(+v.n);
  }
  if (+v.u > 0) o.u = Math.floor(+v.u);
  return o;
};
const X_KEEP = 180 * 864e5;
function cleanX(x) {
  const out = {}, min = Date.now() - X_KEEP;
  if (x && typeof x === "object") for (const k in x) if (+x[k] > min) out[String(k)] = Math.floor(+x[k]);
  return out;
}
/** Fusion de deux états « videos » du même compte (cet appareil + Supabase) : rien n'est perdu, les suppressions suivent. */
export function mergeVideos(a, b) {
  const ok = o => o && typeof o === "object" && !Array.isArray(o);
  if (!ok(a)) return ok(b) ? b : null;
  if (!ok(b)) return a;
  const x = cleanX(b.x);
  for (const [k, t] of Object.entries(cleanX(a.x))) x[k] = Math.max(x[k] || 0, t);
  const m = {}, w = {}, keys = new Set([...Object.keys(ok(a.m) ? a.m : {}), ...Object.keys(ok(b.m) ? b.m : {})]);
  for (const k of keys) {
    const by = new Map();
    for (const src of [a, b]) {
      const arr = ok(src.m) && Array.isArray(src.m[k]) ? src.m[k] : [];
      for (const v of arr) {
        if (!validV(v) || !v.i) continue;
        const c = cleanV(v), cur = by.get(c.i);
        if (!cur || (c.u || 0) > (cur.u || 0)) by.set(c.i, c);
      }
    }
    const arr = [...by.values()].filter(v => !(x[v.i] && x[v.i] >= (v.u || 0)));
    if (arr.length) {
      m[k] = arr;
      const wa = ok(a.w) && a.w[k], wb = ok(b.w) && b.w[k], ww = wa || wb;
      if (ww) w[k] = { l: String(ww.l || (wb && wb.l) || ""), h: String(ww.h || (wb && wb.h) || "") };
    }
  }
  return { v: 1, m, w, x, p: mergeP(a.p, b.p), at: Math.max(+a.at || 0, +b.at || 0) };
}
/* ---------- avancement de lecture (compte) ----------
   p = { idYouTube: { s: secondes, d: durée, at: date ms, f: 1 si vue jusqu'au bout } } dans l'état « videos » du compte :
   le site, l'appli Android (VideoProgress) et l'appli Windows reprennent au même endroit ; la date la plus récente gagne. */
const P_MAX = 1500;
function cleanP(p) {
  const out = {};
  if (!p || typeof p !== "object" || Array.isArray(p)) return out;
  const e = Object.entries(p).filter(([y, o]) => ID_RE.test(y) && o && +o.at > 0)
    .map(([y, o]) => [y, { s: Math.max(0, Math.floor(+o.s || 0)), d: Math.max(0, Math.floor(+o.d || 0)), at: Math.floor(+o.at), f: o.f ? 1 : 0 }]);
  e.sort((a, b) => b[1].at - a[1].at);
  for (const [y, o] of e.slice(0, P_MAX)) out[y] = o;
  return out;
}
function mergeP(a, b) {
  const A = cleanP(a), B = cleanP(b), out = { ...B };
  for (const y in A) {
    // une vidéo vue jusqu'au bout sur un appareil reste « vue » partout, même si les horloges diffèrent
    const f = (A[y].f || (out[y] && out[y].f)) ? 1 : 0;
    out[y] = { ...(!out[y] || A[y].at > out[y].at ? A[y] : out[y]), f };
  }
  return cleanP(out);
}
function load() {
  const d = ctx && ctx.getData ? ctx.getData() : null, o = d && typeof d === "object" ? d : {};
  const m = {}, w = {};
  if (o.m && typeof o.m === "object") for (const k in o.m) {
    const arr = Array.isArray(o.m[k]) ? o.m[k].filter(validV).map(cleanV) : [];
    if (arr.length) m[k] = arr;
  }
  if (o.w && typeof o.w === "object") for (const k in o.w) if (m[k] && o.w[k]) w[k] = { l: String(o.w[k].l || ""), h: String(o.w[k].h || "") };
  return { m, w, x: cleanX(o.x), p: cleanP(o.p) };
}
let S = { m: {}, w: {}, p: {} };
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function save() { if (ctx && ctx.setData) ctx.setData({ v: 1, m: S.m, w: S.w, x: S.x || {}, p: S.p || {}, at: Date.now() }); }
let progMem = {}, progSavedAt = 0;   // avancement pas encore envoyé au compte
export const progOf = y => (ID_RE.test(y || "") ? progMem[y] || load().p[y] || null : null);
/** Début de lecture : la position enregistrée si elle est après le début référencé. */
function startOf(v) {
  const o = v && v.y ? progOf(v.y) : null, s0 = (v && v.s) || 0;
  return o && o.s > s0 + 5 ? o.s : s0;
}
/** Enregistre l'avancement (secondes). final = pause, fin ou fermeture : envoi immédiat ; sinon au plus toutes les 30 s. */
function progSet(y, pos, dur, ended, final) {
  if (!ID_RE.test(y || "") || !ctx || !ctx.setData) return;
  const prev = progOf(y), d = dur > 0 && isFinite(dur) ? Math.floor(dur) : (prev ? prev.d : 0);
  const done = !!ended || (d > 0 && pos > d - 20);
  const s = done || pos < 10 ? 0 : Math.floor(pos);
  if (!prev && !s && !done) return;
  const f = done || (prev && prev.f) ? 1 : 0;
  if (!(prev && prev.s === s && prev.f === f && prev.d === d)) progMem[y] = { s, d, at: Date.now(), f };
  if (final || Date.now() - progSavedAt >= 30000) progFlush();
}
function progFlush() {
  progSavedAt = Date.now();
  if (!Object.keys(progMem).length) return;
  S = load(); S.p = mergeP(progMem, S.p); progMem = {};
  save(); progPush();
}
/** Appli Android : le lecteur intégré reprend à la position connue du compte. */
function progPush() { try { if (window.AndroidVideo && window.AndroidVideo.progPut) window.AndroidVideo.progPut(JSON.stringify(load().p)); } catch { /* */ } }
/** Appli Android : avancement des lecteurs natifs (PlayerActivity, VideoActivity) → compte, et compte → appli. */
function progFromApp(now) {
  try {
    if (!window.AndroidVideo || !window.AndroidVideo.progAll) return;
    const dev = cleanP(JSON.parse(window.AndroidVideo.progAll() || "{}"));
    S = load();
    const next = mergeP(dev, S.p);
    if (JSON.stringify(next) !== JSON.stringify(cleanP(S.p))) { S.p = next; save(); refreshProg(); if (now === true && ctx.pushNow) ctx.pushNow(); }
    progPush();
  } catch { /* */ }
}
/** Ancienne reprise du lecteur web (localStorage de ce navigateur) : reprise dans le compte une seule fois. */
function progMigrate() {
  try {
    const o = JSON.parse(localStorage.getItem("mycertif-gh-resume") || "null");
    if (!o || typeof o !== "object") return;
    S = load();
    let n = 0;
    for (const y in o) if (ID_RE.test(y) && +o[y] > 0 && !S.p[y]) { S.p[y] = { s: Math.floor(+o[y]), d: 0, at: 1, f: 0 }; n++; }
    if (n) save();
    localStorage.removeItem("mycertif-gh-resume");
  } catch { /* */ }
}
/** Barres d'avancement des miniatures, sans tout redessiner (un lecteur peut être ouvert). */
function refreshProg() {
  document.querySelectorAll("[data-vd-pg]").forEach(el => { const h = progHtml(el.dataset.vdPg, true); if (h !== el.outerHTML) el.outerHTML = h; });
}
function progHtml(y, always) {
  const o = progOf(y);
  if (!o || (!o.f && !(o.s && o.d))) return always ? `<span class="vd-pg" data-vd-pg="${esc(y)}" hidden></span>` : "";
  const pct = o.s && o.d ? Math.min(100, Math.round(o.s / o.d * 100)) : 100;
  const tip = o.s ? t("resumeAt").replace("{t}", fmtTime(o.s)) : t("seen");
  return `<span class="vd-pg${o.f ? " seen" : ""}" data-vd-pg="${esc(y)}" title="${esc(tip)}"><i style="width:${pct}%"></i>${o.f && !o.s ? `<b class="mono">✓ ${esc(t("seen"))}</b>` : ""}</span>`;
}
export const videoCount = key => { S = load(); return (S.m[key] || []).length; };

/* ---------- HTML pour les autres modules ---------- */
/** Emplacement de vidéos. compact : rien d'affiché tant qu'il n'y a pas de vidéo (le bouton videoAddBtn ouvre le formulaire). */
export function videoSlot(key, label, href, compact = false) {
  return `<div class="vd-slot${compact ? " vd-compact" : ""}" data-vd="${esc(key)}" data-vd-l="${esc(label || "")}" data-vd-h="${esc(href || "")}"></div>`;
}
export function videoAddBtn(key) {
  const n = videoCount(key);
  return `<button type="button" class="btn btn-ghost btn-xs vd-addbtn${n ? " on" : ""}" data-vd-add="${esc(key)}" title="${esc(t("add"))}" aria-label="${esc(t("add"))}">🎬${n ? " " + n : ""}</button>`;
}

/* ---------- rendu d'un emplacement ---------- */
function formHtml(key, v) {
  // section « Vidéos de formation » (clé « pj » = ajout, « pj:<formation> » = formation) : la formation est choisie à chaque fois
  const withF = key === "pj" || key.startsWith("pj:"), curF = key.startsWith("pj:") ? key.slice(3) : "";
  const pl = parseLink(v ? watchUrl(v) : "");
  return `<form class="vd-form" data-vd-form="${esc(key)}" data-vd-id="${esc(v ? v.i : "")}">
    <label><span class="mono small">${esc(t("url2"))}</span><input type="url" name="u" required inputmode="url" placeholder="${esc(t("urlPh2"))}" value="${esc(v ? watchUrl(v) : "")}"></label>
    <div class="vd-kind"${pl && pl.p && pl.y ? "" : " hidden"}><label class="sv-chk"><input type="radio" name="k" value="p" checked> ${esc(t("kindPl"))}</label>
      <label class="sv-chk"><input type="radio" name="k" value="v"> ${esc(t("kindV"))}</label></div>
    ${withF ? `<label><span class="mono small">${esc(t("form"))}</span><select name="f" required><option value="">${esc(t("formPh"))}</option>
      ${formations().filter(f => !f.arch || f.k === curF).map(f => `<option value="${esc(f.k)}"${f.k === curF ? " selected" : ""}>${esc(f.l)}${f.arch ? ` (${esc(t("arch"))})` : ""}</option>`).join("")}</select></label>` : ""}
    <div class="vd-form-row">
      <label><span class="mono small">${esc(t("title"))}</span><input type="text" name="t" maxlength="200" placeholder="${esc(t("titlePh"))}" value="${esc(v ? v.t : "")}"></label>
      <label class="vd-start"${v && v.p ? " hidden" : ""}><span class="mono small">${esc(t("start"))}</span><input type="text" name="s" inputmode="numeric" placeholder="${esc(t("startPh"))}" value="${v && v.s ? fmtTime(v.s) : ""}"></label>
    </div>
    <div class="vd-form-acts"><button class="btn btn-primary btn-sm" type="submit">${esc(t("save"))}</button><button class="btn btn-ghost btn-sm" type="button" data-vd-cancel="${esc(key)}">${esc(t("cancel"))}</button></div>
  </form>`;
}
function itemHtml(key, v) {
  if (editing.get(key) === v.i) return formHtml(key, v);
  if (v.p) return plHtml(key, v);
  const name = v.t || `YouTube · ${v.y}`;
  return `<div class="vd-item" data-vd-i="${esc(v.i)}">
    <div class="vd-frame"><button type="button" class="vd-thumb" data-vd-play="${esc(key)}|${esc(v.i)}" aria-label="${esc(t("play"))} : ${esc(name)}">
      <img src="https://i.ytimg.com/vi/${v.y}/hqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">
      <span class="vd-playico" aria-hidden="true">▶</span>${v.s ? `<span class="vd-at mono">${fmtTime(v.s)}</span>` : ""}${progHtml(v.y, true)}</button></div>
    <div class="vd-info"><strong class="vd-name">${esc(name)}</strong>${v.s ? `<span class="mono small muted">${esc(t("from"))} ${fmtTime(v.s)}</span>` : ""}
      <div class="vd-acts">
        <button type="button" class="btn btn-primary btn-xs" data-vd-open="${esc(key)}|${esc(v.i)}">📲 ${esc(openLabel())}</button>${tvBtn(`${esc(key)}|${esc(v.i)}`)}
        ${canDl() ? dlBtnHtml(v.y, v.t) : ""}${ghBtnHtml(v.y, v.t)}${locBtnHtml(v.y, v.t)}
        <button type="button" class="btn btn-ghost btn-xs" data-vd-share="${esc(key)}|${esc(v.i)}">↗ ${esc(t("share"))}</button>
        <button type="button" class="btn btn-ghost btn-xs" data-vd-edit="${esc(key)}|${esc(v.i)}" title="${esc(t("edit"))}" aria-label="${esc(t("edit"))}">✎</button>
        <button type="button" class="btn btn-ghost btn-xs" data-vd-del="${esc(key)}|${esc(v.i)}" title="${esc(t("del"))}" aria-label="${esc(t("del"))}">🗑</button>
      </div></div>
  </div>`;
}
function fill(slot) {
  slot.dataset.vdOn = "1";
  const key = slot.dataset.vd, items = S.m[key] || [], ed = editing.get(key);
  const compact = slot.classList.contains("vd-compact");
  if (!items.length && ed !== "new") {
    slot.innerHTML = compact ? "" : `<button type="button" class="btn btn-ghost btn-xs vd-new" data-vd-new="${esc(key)}">🎬 ${esc(t("add"))}</button>`;
    slot.classList.toggle("vd-empty", true);
    return;
  }
  slot.classList.toggle("vd-empty", false);
  slot.innerHTML = `<div class="vd-head"><span class="mono small vd-h">🎬 ${esc(t("videos"))} <span class="muted">${items.length}</span></span>
      ${ed === "new" ? "" : `<button type="button" class="btn btn-ghost btn-xs" data-vd-new="${esc(key)}">＋ ${esc(t("add"))}</button>`}
      ${location.hash.startsWith("#/videos") ? "" : `<a class="mono small vd-all" href="#/videos">${esc(t("all"))} →</a>`}</div>
    <div class="vd-list">${items.map(v => itemHtml(key, v)).join("")}</div>
    ${ed === "new" ? formHtml(key, null) : ""}`;
  const f = slot.querySelector(".vd-form input[name=u]");
  if (f && !f.value) f.focus();
  slot.querySelectorAll(".vd-pll").forEach(ol => { const li = ol.querySelector(".vd-pli.on"); if (li && ol.scrollHeight > ol.clientHeight) ol.scrollTop = Math.max(0, li.offsetTop - ol.offsetTop - 8); });
  for (const v of items) if (v.p && !(v.it || []).length && !plTried.has(v.p)) { plTried.add(v.p); plSync(v.p, true); }
  if (slot.querySelector(".vd-dl-dl,.vd-dl-queued")) dlWatch();
  if (slot.querySelector(".vd-gh-up,.vd-gh-queued")) ghWatch();
}
/** Redessine les emplacements d'une clé (ou tous), sauf ceux où une vidéo est en lecture. */
function refresh(key) {
  S = load();
  const fs = document.getElementById("vd-fsec");
  if (fs && (!key || key === "pj" || key.startsWith("pj:"))) {
    const a = document.activeElement;
    if (key || !(fs.querySelector("iframe, video") || (a && fs.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)))) fsecFill(fs);
  }
  document.querySelectorAll(".vd-slot").forEach(sl => { if ((!key || sl.dataset.vd === key) && !sl.querySelector("iframe, video")) fill(sl); });
  document.querySelectorAll("[data-vd-add]").forEach(b => {
    if (key && b.dataset.vdAdd !== key) return;
    const n = (S.m[b.dataset.vdAdd] || []).length;
    b.textContent = "🎬" + (n ? " " + n : ""); b.classList.toggle("on", !!n);
  });
}
export function videosRefresh() { refresh(); }

/* ---------- actions ---------- */
const findV = ref => { const [k, i] = String(ref).split("|"); S = load(); return { k, v: (S.m[k] || []).find(x => x.i === i) }; };
const slotsOf = key => [...document.querySelectorAll(".vd-slot")].filter(s => s.dataset.vd === key);
function openForm(key, id) {
  editing.set(key, id);
  let sl = slotsOf(key);
  if (!sl.length) return;
  sl.forEach(s => fill(s));
  sl[0].scrollIntoView({ block: "nearest", behavior: "smooth" });
}
/* ---------- appli qui ouvre les vidéos (réglage propre à l'appareil) ---------- */
const APP_KEY = "mycertif-video-app";
export const VIDEO_APPS = [
  { k: "libretube", fr: "LibreTube", en: "LibreTube", pk: ["com.github.libretube", "com.github.libretube.debug"] },
  { k: "youtube", fr: "YouTube", en: "YouTube", pk: ["com.google.android.youtube"] },
  { k: "ask", fr: "Choisir à chaque fois", en: "Ask every time", pk: [] },
];
/** Réglage : "libretube" (par défaut), "youtube", "ask" ou un identifiant d'appli Android (ex. com.exemple.video). */
export function videoApp() { try { return localStorage.getItem(APP_KEY) || "libretube"; } catch { return "libretube"; } }
export function setVideoApp(v) { try { localStorage.setItem(APP_KEY, String(v || "libretube").trim()); } catch { /* */ } refresh(); }
const appPkgs = () => {
  const a = videoApp(), x = VIDEO_APPS.find(o => o.k === a);
  if (!x) return /^[a-zA-Z][\w.]+$/.test(a) ? [a] : [];
  // LibreTube installé sous un autre identifiant (fork) : repéré par son nom dans la liste des applis vidéo
  if (a === "libretube") return [...x.pk, ...(detectedApps() || []).filter(o => /libre\s*tube/i.test(o.l) || /libretube/i.test(o.p)).map(o => o.p)];
  return x.pk;
};
const appName = () => { const a = videoApp(), x = VIDEO_APPS.find(o => o.k === a); if (x) return x.k === "ask" ? "" : x.fr;
  const d = (detectedApps() || []).find(o => o.p === a); return d ? d.l : a.split(".").pop(); };
/** Vrai si l'appli Android peut viser une appli précise (APK 3.62+). */
export const canPickApp = () => !!(window.AndroidVideo && window.AndroidVideo.openWith);
/** Applis de l'appareil qui ouvrent les liens YouTube (APK 3.65+) : [{ p: identifiant, l: nom }]. */
export function detectedApps() { try { return window.AndroidVideo && window.AndroidVideo.apps ? JSON.parse(window.AndroidVideo.apps()) || [] : null; } catch { return null; } }
export function appInstalled(pk) { try { return !!(window.AndroidVideo && window.AndroidVideo.has && window.AndroidVideo.has(pk)); } catch { return false; } }
const openLabel = () => { const n = appName(); return n && canPickApp() ? (ctx.getLang && ctx.getLang() === "en" ? "Open in " : "Ouvrir dans ") + n : t("open"); };

function openApp(v) {
  const url = watchUrl(v);
  // appli ciblée (LibreTube par défaut) ; si elle n'est pas installée, Android propose les applis possibles
  try { if (canPickApp()) { window.AndroidVideo.openWith(url, appPkgs().join(",")); return; } } catch { /* */ }
  try { if (window.AndroidVideo && window.AndroidVideo.open) { window.AndroidVideo.open(url); return; } } catch { /* */ }
  // appli Android d'avant la 3.61 : la navigation vers un site externe part déjà vers Android (ACTION_VIEW)
  if (/SplunkApp\//.test(navigator.userAgent)) { location.href = url; return; }
  window.open(url, "_blank", "noopener");
}
async function share(v) {
  const url = watchUrl(v);
  try { if (window.AndroidVideo && window.AndroidVideo.share) { window.AndroidVideo.share(url, v.t || ""); return; } } catch { /* */ }
  if (navigator.share) { try { await navigator.share({ title: v.t || "YouTube", url }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(url); ctx.toast(t("copied"), "ok"); } catch { window.prompt("URL", url); }
}
/** Toucher une vidéo : "native" = lecteur LibreTube intégré (APK 3.67+), "inapp" = lecteur YouTube intégré,
    "app" = l'ouvrir dans l'appli choisie (LibreTube…). Réglage de l'appareil. */
const TAP_KEY = "mycertif-video-tap";
export const canNative = () => !!(window.AndroidVideo && window.AndroidVideo.playNative);
export function videoTap() {
  let v = null; try { v = localStorage.getItem("mycertif-video-tap2"); } catch { /* */ }
  if (v === "native" && !canNative()) v = null;
  return v || (canNative() ? "native" : (() => { try { return localStorage.getItem(TAP_KEY) || "app"; } catch { return "app"; } })());
}
export function setVideoTap(v) { try { localStorage.setItem("mycertif-video-tap2", ["native", "inapp", "app"].includes(v) ? v : "native"); } catch { /* */ } }
export function lastOpen() { try { return JSON.parse(localStorage.getItem("mycertif-video-last")) || null; } catch { return null; } }
/* ---------- hors ligne (appli Android 3.68+ : vidéo + sous-titres téléchargés, lus par le lecteur intégré) ---------- */
export const canDl = () => !!(window.AndroidVideo && window.AndroidVideo.dlState);
export function dlState(y) { try { return JSON.parse(window.AndroidVideo.dlState(y)) || { s: "none" }; } catch { return { s: "none" }; } }
export function dlList() { try { return JSON.parse(window.AndroidVideo.dlList()) || []; } catch { return []; } }
function dlLabel(st, c) {
  if (c) return st.s === "done" ? "✓" : st.s === "queued" ? "⏳" : st.s === "dl" ? `${st.p || 0}%` : st.s === "err" ? "⚠" : "⬇";
  if (st.s === "done") return `✓ ${t("dlOk")}${st.mb ? ` · ${st.mb} ${t("mb")}` : ""}${st.subs ? ` · ${st.subs} ${t("subs")}` : ""}`;
  if (st.s === "queued") return `⬇ ${t("dlWait")}… ✕`;
  if (st.s === "dl") return `⬇ ${st.p || 0} % ✕`;
  if (st.s === "err") return `⬇ ${t("dlErr")}`;
  return `⬇ ${t("dl")}`;
}
const canSave = () => !!(window.AndroidVideo && window.AndroidVideo.saveFull);
function saveState(y) { try { return JSON.parse(window.AndroidVideo.saveState(y)) || { s: "none" }; } catch { return { s: "none" }; } }
const saveLabel = (y, c) => { const s = canSave() ? saveState(y) : { s: "none" }; return s.s === "run" ? `💾 ${s.p || 0} %` : c ? "💾" : `💾 ${t("saveFull")}`; };
/** Android : vidéo hors ligne → un seul fichier dans Téléchargements/MyCertif (bouton visible seulement quand elle est téléchargée). */
function saveBtnHtml(y, done, c = false) {
  if (!canSave()) return "";
  return `<button type="button" class="btn btn-ghost btn-xs vd-save${c ? " vd-dlc" : ""}" data-vd-save="${esc(y)}"${c ? ' data-c="1"' : ""} title="${esc(t("saveTip"))}"${done ? "" : " hidden"}>${esc(saveLabel(y, c))}</button>`;
}
let saveTimer = 0;
function saveTap(y) {
  if (dlState(y).s !== "done") return ctx.toast(t("saveNeedDl"), "err");
  if (saveState(y).s === "run") return ctx.toast(t("saveRun"), "ok");
  try { window.AndroidVideo.saveFull(y); } catch { return; }
  ctx.toast(t("saveRun"), "ok");
  const paint = () => document.querySelectorAll(`[data-vd-save="${CSS.escape(y)}"]`).forEach(b => { b.textContent = saveLabel(y, b.dataset.c); });
  clearInterval(saveTimer);
  let n = 0;
  saveTimer = setInterval(() => {
    const s = saveState(y); paint();
    if (s.s === "ok") { clearInterval(saveTimer); ctx.toast(t("saveOk").replace("{f}", s.f || ""), "ok"); }
    else if (s.s === "err") { clearInterval(saveTimer); ctx.toast(`${t("saveErr")} : ${s.m || ""}`, "err"); }
    else if (s.s === "none" && ++n > 5) clearInterval(saveTimer);   // autorisation de stockage refusée (Android 9 et moins)
  }, 1000);
}
const saveBtnAfter = (y, st, c, html) => html + saveBtnHtml(y, st.s === "done", c);
function dlBtnHtml(y, title = "", c = false) {
  const st = dlState(y);
  return saveBtnAfter(y, st, c, `<button type="button" class="btn btn-ghost btn-xs vd-dl vd-dl-${st.s}${c ? " vd-dlc" : ""}" data-vd-dl="${esc(y)}" data-t="${esc(title)}" data-st="${st.s}"${c ? ' data-c="1"' : ""} title="${esc(st.s === "err" ? `${t("dlFail")} : ${st.m || ""}` : t("dlTip"))}">${esc(dlLabel(st, c))}</button>`);
}
let dlTimer = 0;
function dlWatch() {
  if (dlTimer || !canDl()) return;
  dlTimer = setInterval(() => {
    let busy = false;
    document.querySelectorAll("[data-vd-dl]").forEach(b => {
      const prev = b.dataset.st, st = dlState(b.dataset.vdDl);
      if (st.s === "queued" || st.s === "dl") busy = true;
      if (prev !== st.s || st.s === "dl") {
        b.textContent = dlLabel(st, b.dataset.c); b.dataset.st = st.s; b.className = `btn btn-ghost btn-xs vd-dl vd-dl-${st.s}${b.dataset.c ? " vd-dlc" : ""}`;
        if (prev === "dl" && st.s === "done") ctx.toast(t("dlDone"), "ok");
        document.querySelectorAll(`[data-vd-save="${CSS.escape(b.dataset.vdDl)}"]`).forEach(x => { x.hidden = st.s !== "done"; });
        if (prev === "dl" && st.s === "err") ctx.toast(`${t("dlFail")} : ${st.m || ""}`, "err");
      }
    });
    if (!busy) { clearInterval(dlTimer); dlTimer = 0; }
  }, 1500);
}
function dlTap(b, v) {
  const st = dlState(v.y);
  if (st.s === "done") {
    if (!confirm(t("dlDelQ"))) return;
    try { window.AndroidVideo.dlDelete(v.y); } catch { /* */ }
    ctx.toast(t("dlDeleted"), "ok");
  } else if (st.s === "queued" || st.s === "dl") {
    if (!confirm(t("dlCancelQ"))) return;
    try { window.AndroidVideo.dlCancel(v.y); } catch { /* */ }
  } else {
    // appli 3.73+ : choix de la voix et des sous-titres quand la vidéo en propose plusieurs
    if (window.AndroidVideo.dlOptions) { dlAsk(v); return; }
    try { window.AndroidVideo.dlStart(v.y, v.t || ""); } catch { return; }
    ctx.toast(t("dlStarted"), "ok");
  }
  dlRefreshBtns(v.y);
}
function dlRefreshBtns(y) {
  setTimeout(() => { document.querySelectorAll(`[data-vd-dl="${y}"]`).forEach(x => { const s2 = dlState(y); x.textContent = dlLabel(s2, x.dataset.c); x.dataset.st = s2.s; x.className = `btn btn-ghost btn-xs vd-dl vd-dl-${s2.s}${x.dataset.c ? " vd-dlc" : ""}`; }); dlWatch(); }, 300);
}

/* ---------- choix de la voix et des sous-titres avant le téléchargement ---------- */
/** Langue de l'appli puis anglais : choix par défaut de la voix et des sous-titres. */
const prefLangs = () => { const l = ctx && ctx.getLang && ctx.getLang() === "en" ? "en" : "fr"; return l === "en" ? ["en"] : [l, "en"]; };
const lg = c => String(c || "").split("-")[0].toLowerCase();
/** Hors ligne : voix et sous-titres téléchargés par défaut (langue de l'appli, puis français et anglais). */
const dlLangs = () => [...new Set([...prefLangs(), "fr", "en"])];
function setNativeLang() { try { if (window.AndroidVideo && window.AndroidVideo.setLang) window.AndroidVideo.setLang(prefLangs()[0]); } catch { /* */ } }
const dlAsking = new Map();   // id YouTube -> vidéo en attente des choix
function dlAsk(v) {
  if (dlAsking.has(v.y)) return;
  setNativeLang();
  dlAsking.set(v.y, v);
  ctx.toast(t("dlAnalyse"), "ok");
  try { window.AndroidVideo.dlOptions(v.y); } catch { dlAsking.delete(v.y); }
}
function dlGo(v, audio, subs) {
  try {
    if (window.AndroidVideo.dlStart2) window.AndroidVideo.dlStart2(v.y, v.t || "", audio || "", subs == null ? null : JSON.stringify(subs));
    else window.AndroidVideo.dlStart(v.y, v.t || "");
  } catch { return; }
  ctx.toast(subs && !subs.length ? t("dlStartedNoSub") : t("dlStarted"), "ok");
  dlRefreshBtns(v.y);
}
function dlOptDone(y, json) {
  const v = dlAsking.get(y); dlAsking.delete(y);
  if (!v) return;
  let o = null; try { o = JSON.parse(json); } catch { /* */ }
  if (!o || !o.ok) { ctx.toast(`${t("dlFail")}${o && o.m ? " : " + o.m : ""}`, "err"); return; }
  const au = o.audios || [], su = o.subs || [];
  const P = dlLangs(), DEF = "langs:" + P.join(",");
  if (au.length <= 1 && su.length <= 1) return dlGo(v, DEF, ["lang:" + P.join(",")]);
  // par défaut : une voix par langue (français, anglais) quand elle existe, sinon la voix d'origine ; sous-titres français et anglais
  let aDef = new Set(P.map(l => au.findIndex(a => lg(a.lang) === l)).filter(i => i >= 0));
  if (!aDef.size) aDef = new Set([Math.max(0, au.findIndex(a => a.orig))]);
  const rank = (x, l) => (lg(x.code) !== l ? 99 : x.tr ? 2 : x.auto ? 1 : 0);
  const sDef = new Set();
  for (const l of P) { let b = -1; su.forEach((x, i) => { if (rank(x, l) < 99 && (b < 0 || rank(x, l) < rank(su[b], l))) b = i; }); if (b >= 0) sDef.add(b); }
  const d = document.createElement("dialog");
  d.className = "vd-dlg";
  d.innerHTML = `<form method="dialog" class="vd-dlgf">
    <h3>⬇ ${esc(t("dlChoose"))}</h3><p class="muted small">${esc(v.t || o.t || "")}</p>
    ${au.length > 1 ? `<fieldset><legend class="mono small">${esc(t("dlVoice"))}</legend>${au.map((a, i) => `<label class="sv-chk"><input type="checkbox" name="a" value="${esc(a.k)}"${aDef.has(i) ? " checked" : ""}> ${esc(a.l)}</label>`).join("")}</fieldset>` : ""}
    ${su.length ? `<fieldset><legend class="mono small">${esc(t("dlSubs"))} <button type="button" class="btn btn-ghost btn-xs" data-all="1">${esc(t("dlAll"))}</button> <button type="button" class="btn btn-ghost btn-xs" data-all="0">${esc(t("dlNone"))}</button></legend>
      <div class="vd-dlgsubs">${su.map((x, i) => `<label class="sv-chk"><input type="checkbox" name="s" value="${esc(x.k)}"${sDef.has(i) ? " checked" : ""}> ${esc(x.l)}${x.spoken ? ` <span class="muted small">· ${esc(t("dlSpoken"))}</span>` : ""}</label>`).join("")}</div></fieldset>` : ""}
    <div class="vd-form-acts"><button class="btn btn-primary btn-sm" value="ok">${esc(t("dlGo"))}</button><button class="btn btn-ghost btn-sm" value="no">${esc(t("cancel"))}</button></div>
  </form>`;
  document.body.appendChild(d);
  d.addEventListener("click", e => { const b = e.target.closest("[data-all]"); if (b) { e.preventDefault(); d.querySelectorAll("input[name=s]").forEach(c => { c.checked = b.dataset.all === "1"; }); } });
  d.addEventListener("close", () => {
    if (d.returnValue === "ok") {
      const as = [...d.querySelectorAll("input[name=a]:checked")].map(c => c.value);
      const ss = [...d.querySelectorAll("input[name=s]")];
      const sel = ss.filter(c => c.checked).map(c => c.value);
      // voix : une clé, plusieurs clés « k1|k2| », ou aucune case (pas de choix proposé) = français et anglais
      const audio = !d.querySelector("input[name=a]") ? DEF : as.length > 1 ? as.join("|") + "|" : (as[0] || "");
      dlGo(v, audio, !ss.length ? ["lang:" + P.join(",")] : sel.length === ss.length ? null : sel);
    }
    d.remove();
  });
  d.showModal();
}

/* ---------- Google TV associée : la vidéo (ou la playlist) s'ouvre dans le lecteur intégré de la télé ---------- */
const tvOn = () => { try { return canCast() && !!pairedTv(); } catch { return false; } };
function tvBtn(ref, small) {
  if (!tvOn()) return "";
  return `<button type="button" class="btn btn-ghost btn-xs" data-vd-tv="${ref}" title="${esc(t("onTv"))}" aria-label="${esc(t("onTv"))}">📺${small ? "" : " " + esc(t("onTv"))}</button>`;
}
async function toTv(v) {
  const it = v.p ? (v.it || []) : [{ y: v.y, t: v.t }];
  if (!it.length || !it[0].y) return ctx.toast(t("bad"), "err");
  const qi = v.p ? Math.max(0, plLast(v)) : 0;
  progFlush();
  const all = load().p, prog = {};
  for (const x of it) if (all[x.y]) prog[x.y] = all[x.y];
  // début référencé (« à partir de ») plus loin que l'avancement : la télé y commence
  if (!v.p && v.s && !(prog[v.y] && prog[v.y].s > v.s)) prog[v.y] = { s: v.s, d: (prog[v.y] || {}).d || 0, at: Date.now(), f: (prog[v.y] || {}).f || 0 };
  const g = ctx.getGh ? ctx.getGh() : null;
  const ok = await sendVideo({ ids: it.map(x => x.y), titles: it.map(x => x.t || ""), qi, prog, gh: g && g.repo && g.token ? { repo: g.repo, token: g.token } : null });
  if (ok && v.p) { plSetLast(v, qi); refresh(); }
}
/** Avancement des vidéos regardées sur la télé → compte. */
async function progFromTv() {
  try {
    const dev = await tvVideoProgress(); if (!dev) return;
    S = load();
    const next = mergeP(cleanP(dev), S.p);
    if (JSON.stringify(next) !== JSON.stringify(cleanP(S.p))) { S.p = next; save(); refreshProg(); progPush(); }
  } catch { /* */ }
}

/** Avant de lire : dernier avancement du compte (vidéo regardée sur un autre appareil), attente bornée à 2,5 s. */
const freshProg = () => (ctx && ctx.pull && window.AndroidVideo ? Promise.race([ctx.pull().catch(() => {}), new Promise(r => setTimeout(r, 2500))]) : Promise.resolve());
async function play(btn, v) {
  await freshProg();
  progPush();
  // vidéo téléchargée ou pas de réseau : lecteur intégré (lit la copie hors ligne)
  if (canNative() && canDl() && (dlState(v.y).s === "done" || navigator.onLine === false)) {
    try { window.AndroidVideo.playNative(v.y, v.s || 0, v.t || ""); return; } catch { /* */ }
  }
  // appli choisie (LibreTube par défaut) : la vidéo part directement dans cette appli
  const tap = videoTap();
  if (tap === "native" && canNative()) { try { window.AndroidVideo.playNative(v.y, v.s || 0, v.t || ""); return; } catch { /* */ } }
  if (canPickApp() && tap === "app" && videoApp() !== "ask") return openApp(v);
  // appli Android 3.64+ : écran vidéo de MyCertif (le lecteur intégré à la page y restait figé)
  try { if (window.AndroidVideo && window.AndroidVideo.play) { window.AndroidVideo.play(v.y, v.s || 0, v.t || ""); return; } } catch { /* */ }
  // PC : copie sauvegardée dans le dépôt GitHub privé, lue via le relais Supabase
  if (!window.AndroidVideo && (locHas(v.y) || (ghOn() && ghIds.has(v.y) && ctx.relay))) return webGhPlay(btn, v);
  iframeIn(btn, embedUrl(v), v.t);
}
/* ---------- lecture web de la sauvegarde GitHub ----------
   Le navigateur ne peut pas suivre la redirection d'une pièce jointe privée : la fonction Supabase « gh-asset »
   renvoie le lien temporaire signé (≈ 1 h) ou le texte des petits fichiers (meta.json, sous-titres). */
async function ghRelay(body) {
  const c = wConf();
  const { data, error } = await ctx.relay({ repo: c.repo, ...body }, c.token);
  if (error) throw new Error(error.message || String(error));
  if (!data || data.error) throw new Error((data && data.error) || "relais");
  return data;
}
const cloudHas = y => locHas(y) || (ghOn() && ghIds.has(y) && !!ctx.relay);
async function webGhPlay(btn, v, onEnd) {
  let frame = btn.closest(".vd-frame") || (btn.closest(".vd-item") || document).querySelector(".vd-frame");
  if (!frame) return;
  const itemSel = (() => { const it = frame.closest(".vd-item[data-vd-i]"); return it ? `.vd-item[data-vd-i="${CSS.escape(it.dataset.vdI)}"] .vd-frame` : ""; })();
  // copie sur ce PC d'abord (lecture sans réseau), sinon la sauvegarde GitHub
  const loc = locHas(v.y) ? await locSource(v.y).catch(() => null) : null;
  if (!loc && (!ghOn() || !ghIds.has(v.y) || !ctx.relay || navigator.onLine === false)) return iframeIn(btn, embedUrl(v), v.t);
  document.querySelectorAll(".vd-frame.on").forEach(f => { if (f !== frame) { const sl = f.closest(".vd-slot"); f.classList.remove("on"); f.innerHTML = ""; if (sl) fill(sl); } });
  if (!frame.isConnected && itemSel) frame = document.querySelector(itemSel);   // l'emplacement a été redessiné
  if (!frame) return;
  frame.classList.add("on");
  frame.innerHTML = `<div class="vd-ghload mono">${loc ? "💾" : "☁"} ${esc(t(loc ? "locLoading" : "ghLoading"))}</div>`;
  try {
    const src = loc || await ghSource(v.y);
    await mountPlayer(frame, v, src, onEnd);
  } catch (e) {
    ctx.toast(`${t("ghPlayErr")} : ${e.message}`, "err");
    iframeIn(btn, embedUrl(v), v.t);
  }
}
/** Source GitHub : { meta, url(nom), text(nom) } ; les liens signés durent ≈ 1 h. */
async function ghSource(y) {
  const r = await ghRelay({ mode: "release", tag: "v-" + y });
  const as = r.assets || [], A = n => as.find(a => a.name === n);
  if (!A("meta.json")) throw new Error(t("ghMissing"));
  const meta = JSON.parse((await ghRelay({ mode: "text", asset: A("meta.json").id })).text);
  return {
    meta, has: n => !!A(n), size: n => (A(n) || {}).size || 0, renew: true,
    url: async n => { const a = A(n); return a ? (await ghRelay({ asset: a.id })).url : ""; },
    text: async n => { const a = A(n); return a ? (await ghRelay({ mode: "text", asset: a.id })).text : ""; },
  };
}
/** Sous-titres en WebVTT (le navigateur ne lit que ce format) : TTML, srv3 et json3 de YouTube convertis,
    puis sous-titres auto « déroulants » réécrits en blocs de deux lignes (pageVtt). */
function toVtt(txt, lines = 2) { const v = toVtt0(txt); return (v && pageVtt(v, lines)) || v; }
/** HB : pas de lignes qui apparaissent et disparaissent une à une. Les sous-titres auto de YouTube (une ligne reprend la
    dernière du précédent, ou ils se chevauchent) deviennent des blocs de deux lignes nouvelles, affichées et remplacées ensemble.
    Même logique que SubPager.kt dans l'appli Android. null = rien à changer. */
function pageVtt(vtt, lines = 2) {
  const sec = x => { const m = /(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:[.,]\d+)?)/.exec(x || ""); return m ? ((+(m[1] || 0) * 60 + +m[2]) * 60 + +m[3].replace(",", ".")) * 1000 : NaN; };
  const cues = [];
  for (const block of vtt.replace(/\r\n/g, "\n").split(/\n{2,}/)) {
    const ls = block.split("\n"), i = ls.findIndex(l => l.includes("-->"));
    if (i < 0) continue;
    const [x, y] = ls[i].split("-->"), a = sec(x), b = sec(y);
    const lines = ls.slice(i + 1).map(l => l.replace(/<[^>]*>/g, "").trim()).filter(Boolean);
    if (lines.length && b > a) cues.push({ a, b, lines });
  }
  cues.sort((p, q) => p.a - q.a);
  if (cues.length < 4) return null;
  let roll = 0;
  for (let j = 1; j < cues.length; j++) { const p = cues[j - 1], c = cues[j]; if ((c.lines.length > 1 && c.lines[0] === p.lines[p.lines.length - 1]) || c.a < p.b - 200) roll++; }
  if (roll * 4 < cues.length) return null;
  const out = [];
  for (const c of cues) for (const t of c.lines) { const hit = out.slice(-3).reverse().find(o => o.t === t); if (hit) hit.b = Math.max(hit.b, c.b); else out.push({ t, a: c.a, b: c.b }); }
  const ts = ms => { ms = Math.max(0, Math.round(ms)); return [ms / 3600e3, ms / 60e3 % 60, ms / 1000 % 60].map(v => String(Math.floor(v)).padStart(2, "0")).join(":") + "." + String(ms % 1000).padStart(3, "0"); };
  const res = [];
  for (let i = 0; i < out.length;) {
    const f = out[i], s = out[i + 1], pair = lines > 1 && !!s && s.a - f.a < 7000, n = pair ? 2 : 1, next = out[i + n];
    const endMax = Math.max(f.b, pair ? s.b : 0, f.a + 1000);
    const end = next ? Math.max(Math.min(endMax, next.a), f.a + 300) : endMax;
    res.push(`${ts(f.a)} --> ${ts(end)}\n${f.t}${pair ? "\n" + s.t : ""}`);
    i += n;
  }
  return "WEBVTT\n\n" + res.join("\n\n") + "\n";
}
function toVtt0(txt) {
  const t0 = String(txt || "").replace(/^\uFEFF/, "").trim();
  if (!t0) return "";
  if (/^WEBVTT/.test(t0)) return t0;
  const ts = ms => { ms = Math.max(0, Math.round(ms)); const h = Math.floor(ms / 3600e3), m = Math.floor(ms / 60e3) % 60, s2 = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s2).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`; };
  const cues = [];
  const add = (a, b, x) => { x = String(x || "").replace(/\s+\n/g, "\n").trim(); if (x && b > a) cues.push(`${ts(a)} --> ${ts(b)}\n${x}`); };
  try {
    if (t0[0] === "{") {   // json3
      for (const e of JSON.parse(t0).events || []) if (e.segs) add(e.tStartMs, e.tStartMs + (e.dDurationMs || 2000), e.segs.map(x => x.utf8 || "").join(""));
    } else {
      const doc = new DOMParser().parseFromString(t0, "text/xml");
      const clock = (v, tick) => {
        if (v == null || v === "") return NaN;
        let m = /^(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(v); if (m) return ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000;
        m = /^([\d.]+)(h|m|s|ms|t)$/.exec(v); if (m) return +m[1] * ({ h: 3600e3, m: 60e3, s: 1000, ms: 1, t: 1000 / (tick || 1e7) })[m[2]];
        return +v * 1000;
      };
      const tt = doc.getElementsByTagName("tt")[0];
      if (tt) {   // TTML
        const tick = +(tt.getAttribute("ttp:tickRate") || 0) || 1e7;
        for (const p of doc.getElementsByTagName("p")) {
          const a = clock(p.getAttribute("begin"), tick); let b = clock(p.getAttribute("end"), tick);
          if (!Number.isFinite(b)) b = a + clock(p.getAttribute("dur"), tick);
          const x = [...p.childNodes].map(n => (n.nodeName === "br" ? "\n" : n.textContent)).join("");
          if (Number.isFinite(a) && Number.isFinite(b)) add(a, b, x);
        }
      } else {   // srv3 / timedtext : <p t="ms" d="ms">
        for (const p of doc.getElementsByTagName("p")) { const a = +p.getAttribute("t"), d = +p.getAttribute("d") || 2000; if (Number.isFinite(a)) add(a, a + d, p.textContent); }
      }
    }
  } catch { return ""; }
  return cues.length ? "WEBVTT\n\n" + cues.join("\n\n") + "\n" : "";
}
const SPEEDS = [0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.25, 1.5, 1.75, 2];
const WSEEK = "mycertif-web-seek", SEEKS = [1, 2, 3, 5, 10];   // saut des flèches ← → (HB : 5 s et plus, c'était trop)
const WVOL = "mycertif-web-vol", WSPEED = "mycertif-web-speed", WSUB = "mycertif-web-sub", WSTY = "mycertif-web-substyle";
// style des sous-titres du lecteur web : affichés par MyCertif dans .vd-sub (pas par le navigateur, sinon
// les réglages de sous-titres de Windows passent devant et écrasent couleur et fond) : couleur, fond, taille ; gardé sur l'appareil
// sc couleur, sb fond, sl nombre de lignes (1 ou 2), sp position (sur l'image ou sous la vidéo)
const SUBSTY = { sc: ["w", "y", "c", "g", "k"], sb: ["box", "half", "line", "white"], sl: ["2", "1"], sp: ["in", "below"] };
const SUBSTY_DEF = { sc: "w", sb: "box", ss: "100", sl: "2", sp: "in" };
// taille des sous-titres (HB) : de 50 à 250 %, pas de 10 % avec A− / A+ (ou les touches - et +) ; les anciens 75 / 125 % restent valables
const SS_MIN = 50, SS_MAX = 250, SS_STEP = 10;
const ssOk = x => { const n = Math.round(+x); return n >= SS_MIN && n <= SS_MAX && n % 5 === 0 ? String(n) : ""; };
const ssList = cur => [...new Set([...Array((SS_MAX - SS_MIN) / SS_STEP + 1)].map((_, i) => String(SS_MIN + i * SS_STEP)).concat(cur))].sort((a, b) => a - b);
function subStyle() {
  let o = {}; try { o = JSON.parse(localStorage.getItem(WSTY)) || {}; } catch { /* */ }
  const r = {}; for (const k in SUBSTY) r[k] = SUBSTY[k].includes(o[k]) ? o[k] : SUBSTY_DEF[k];
  r.ss = ssOk(o.ss) || SUBSTY_DEF.ss; return r;
}
const subStyLabel = (k, x) => t(k === "sl" ? (x === "1" ? "sl1" : "sl2") : k === "sp" ? (x === "below" ? "spBelow" : "spIn")
  : { w: "scW", y: "scY", c: "scC", g: "scG", k: "scK", box: "sbBox", half: "sbHalf", line: "sbLine", white: "sbWhite" }[x]);
async function mountPlayer(frame, v, src, onEnd) {
  const meta = src.meta;
  // voix : « audios » (plusieurs langues) sinon la voix unique ; par défaut la langue de l'appli, sinon anglais
  const voices = (Array.isArray(meta.audios) && meta.audios.length ? meta.audios : [{ f: meta.audio, l: "", lang: meta.spoken }]).filter(a => a.f && src.has(a.f));
  const vi = Math.max(0, [...prefLangs(), "en"].map(l => voices.findIndex(a => lg(a.lang) === l)).find(i => i >= 0) ?? 0);
  const [vu, au] = await Promise.all([src.url(meta.video), voices[vi] ? src.url(voices[vi].f) : ""]);
  if (!vu) throw new Error(t("ghMissing"));
  // sous-titres : choix gardé, sinon langue de l'appli, sinon langue parlée, sinon anglais
  const subs = (meta.subs || []).filter(s => src.has(s.f)).slice(0, 40);
  let wsub = ""; try { wsub = localStorage.getItem(WSUB) || ""; } catch { /* */ }
  const want = [...(wsub && wsub !== "off" ? [wsub] : []), ...prefLangs(), meta.spoken, "en"].filter(Boolean);
  const rk = s => { const c = lg(s.code), i = want.indexOf(c); return (i < 0 ? 99 : i) * 2 + (s.auto ? 1 : 0); };
  const def = subs.length && wsub !== "off" ? subs.reduce((b, s) => (rk(s) < rk(b) ? s : b)) : null;
  const sty = subStyle();
  const raws = await Promise.all(subs.map(s => src.text(s.f).catch(() => "")));
  const texts = raws.map(x => toVtt(x, +sty.sl));
  if (!frame.isConnected || !frame.classList.contains("on")) return;
  const ok = subs.map((s, i) => ({ s, i })).filter(x => texts[x.i]);
  let spd = 1; try { spd = +localStorage.getItem(WSPEED) || 1; } catch { /* */ }
  let seekS = 2; try { const x = +localStorage.getItem(WSEEK); if (SEEKS.includes(x)) seekS = x; } catch { /* */ }
  const vname = (a, i) => a.l || (a.lang ? (new Intl.DisplayNames([ctx.getLang && ctx.getLang() === "en" ? "en" : "fr"], { type: "language" }).of(a.lang) || a.lang) : `${t("voice")} ${i + 1}`);
  // la voix est un <audio> à part : la vidéo n'a pas de son, donc le volume du navigateur est grisé → curseur à nous
  let vol = 1; try { const x = parseFloat(localStorage.getItem(WVOL)); if (x >= 0 && x <= 1) vol = x; } catch { /* */ }
  let vol0 = false;
  frame.querySelectorAll("iframe").forEach(ytClose); frame.querySelectorAll("video").forEach(vidClose);
  frame.innerHTML = `<video${au ? " data-xa" : ""} controls controlslist="nofullscreen" playsinline autoplay preload="auto" title="${esc(meta.title || v.t || "")}"></video>
    <div class="vd-sub" data-sc="${sty.sc}" data-sb="${sty.sb}" data-ss="${sty.ss}" data-sl="${sty.sl}" data-sp="${sty.sp}" aria-live="off"></div><div class="vd-ssh" aria-live="polite"></div>${au ? '<audio preload="auto" hidden></audio>' : ""}
    <div class="vd-wbar mono">
      <div class="vd-wtop">
      <button type="button" class="vd-wss" data-w="ssDn" title="${esc(t("ssDn"))}" aria-label="${esc(t("ssDn"))}">A<small>−</small></button>
      <button type="button" class="vd-wss" data-w="ssUp" title="${esc(t("ssUp"))}" aria-label="${esc(t("ssUp"))}">A<small>+</small></button>
      <button type="button" class="vd-wgear" data-w="gear" aria-expanded="false" title="${esc(t("gear"))}" aria-label="${esc(t("gear"))}">⚙</button>
      </div>
      <div class="vd-wpanel">
      <label title="${esc(t("voice"))}">🔊 <select data-w="voice"${voices.length < 2 ? " disabled" : ""}>${voices.map((a, i) => `<option value="${i}"${i === vi ? " selected" : ""}>${esc(vname(a, i))}</option>`).join("")}</select></label>
      <label title="${esc(t("subs"))}">CC <select data-w="sub"><option value="-1">${esc(t("subOff"))}</option>${ok.map(x => `<option value="${x.i}"${x.s === def ? " selected" : ""}>${esc(x.s.name || x.s.code)}</option>`).join("")}</select></label>
      <label class="vd-wsty" title="${esc(t("subStyle"))}">Aa ${["sc", "sb"].map(k => `<select data-w="${k}">${SUBSTY[k].map(x => `<option value="${x}"${sty[k] === x ? " selected" : ""}>${esc(subStyLabel(k, x))}</option>`).join("")}</select>`).join("")}</label>
      <label class="vd-wlay" title="${esc(t("subLay"))}">☰ ${["sl", "sp"].map(k => `<select data-w="${k}" aria-label="${esc(t(k === "sl" ? "slLbl" : "spLbl"))}">${SUBSTY[k].map(x => `<option value="${x}"${sty[k] === x ? " selected" : ""}>${esc(subStyLabel(k, x))}</option>`).join("")}</select>`).join("")}</label>
      <label class="vd-wsize" title="${esc(t("ssTip"))}">${esc(t("ssLbl"))} <button type="button" data-w="ssDn" aria-label="${esc(t("ssDn"))}">A−</button><select data-w="ss" aria-label="${esc(t("ssLbl"))}">${ssList(sty.ss).map(x => `<option value="${x}"${sty.ss === x ? " selected" : ""}>${x} %</option>`).join("")}</select><button type="button" data-w="ssUp" aria-label="${esc(t("ssUp"))}">A+</button></label>
      <label title="${esc(t("seekTip"))}">⇆ <select data-w="seek" aria-label="${esc(t("seekTip"))}">${SEEKS.map(x => `<option value="${x}"${x === seekS ? " selected" : ""}>${x} s</option>`).join("")}</select></label>
      <label title="${esc(t("speed"))}">⏱ <select data-w="speed">${SPEEDS.map(x => `<option value="${x}"${x === spd ? " selected" : ""}>${String(x).replace(".", ",")}×</option>`).join("")}</select></label>
      ${au ? `<label title="${esc(t("vol"))}"><button type="button" data-w="mute" aria-label="${esc(t("vol"))}">${vol0 ? "🔇" : "🔈"}</button><input type="range" data-w="vol" min="0" max="1" step="0.05" value="${vol}" aria-label="${esc(t("vol"))}"></label>` : ""}
      ${canLocal() ? `<label class="vd-wloc">${locBtnHtml(v.y, meta.title || v.t || "", true).replace(locWhereBtn(true), "")}${locWhereBtn(true)}</label>` : ""}
      </div>
    </div>
    <button type="button" class="vd-fsb" data-w="fs" title="${esc(t("fs"))}" aria-label="${esc(t("fs"))}"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg></button>`;
  const vid = frame.querySelector("video"), aud = frame.querySelector("audio");
  vid.dataset.vdY = v.y;
  const trk = [];
  // pistes (refaites quand on passe de 2 lignes à 1 : les sous-titres auto « déroulants » sont regroupés autrement)
  const mkTracks = () => {
    trk.forEach(tr => { if (tr) { URL.revokeObjectURL(tr.src); tr.remove(); } }); trk.length = 0;
    ok.forEach(({ s, i }) => {
      const tr = document.createElement("track");
      tr.kind = "subtitles"; tr.label = s.name || s.code; tr.srclang = lg(s.code);
      tr.src = URL.createObjectURL(new Blob([texts[i]], { type: "text/vtt" }));
      vid.appendChild(tr); trk[i] = tr;
    });
  };
  mkTracks();
  // vars du cadre : taille et lignes (servent aussi à placer ⛶ au-dessus de la bande « sous la vidéo »)
  const frameVars = () => { frame.style.setProperty("--ss", sty.ss / 100); frame.style.setProperty("--sl", sty.sl); };
  frameVars();
  // sous-titres dessinés par nous (piste « hidden ») : le style de l'appli s'applique, Windows ne peut pas l'écraser
  const subEl = frame.querySelector(".vd-sub");
  let curTt = null;
  // HB : sous-titres auto de YouTube « déroulants » (la phrase lue remontait, la nouvelle arrivait dessous). On n'affiche
  // que des phrases nouvelles : jusqu'à deux lignes qui restent en place (la 2e s'ajoute sous la 1re), puis on repart d'un bloc vide.
  let lastCue = null, lastRaw = "", shown = [], lastHtml = "";
  const cueLines = c => String(c.text || "").replace(/<[^>]*>/g, "").split("\n").map(x => x.trim()).filter(Boolean);
  const drawSub = () => {
    const cs = curTt && curTt.activeCues ? [...curTt.activeCues].filter(c => cueLines(c).length) : [];
    let html = "";
    if (cs.length) {
      const c = cs.reduce((b, x) => (x.startTime >= b.startTime ? x : b));
      if (c === lastCue) html = lastHtml;
      else {
        const lines = cueLines(c), prev = new Set(lastRaw.split("\n"));
        let k = 0; while (k < lines.length - 1 && prev.has(lines[k])) k++;
        const fresh = lines.slice(k);
        const max = +sty.sl;
        shown = max < 2 ? [fresh.join(" ")] : k > 0 && shown.length + fresh.length <= 2 ? [...shown, ...fresh] : fresh;
        // une ligne seule reste tout en bas ; on ne garde la place d'une 2e ligne que si le sous-titre suivant va l'ajouter
        // (ainsi la 1re ligne ne bouge pas quand la 2e arrive, et une phrase seule n'est pas surélevée)
        let two = shown.length > 1;
        if (max > 1 && shown.length === 1 && curTt.cues) {
          const nx = [...curTt.cues].filter(x => x.startTime > c.startTime).reduce((b, x) => (!b || x.startTime < b.startTime ? x : b), null);
          const nl = nx ? cueLines(nx) : [];
          two = nl.length > 1 && nl[0] === lines[lines.length - 1];
        }
        html = (two ? '<i class="vd-sub2"></i>' : "") + shown.map(x => `<span>${esc(x)}</span>`).join("");
        lastCue = c; lastRaw = lines.join("\n"); lastHtml = html;
      }
    }
    if (subEl.dataset.demo && !html) return;   // exemple affiché pendant un changement de taille
    if (html) delete subEl.dataset.demo;
    if (subEl.innerHTML !== html) subEl.innerHTML = html;
  };
  const showSub = i => {
    [...vid.textTracks].forEach(tt => { tt.mode = "disabled"; tt.oncuechange = null; });
    const tr = trk[i]; curTt = tr ? tr.track : null;
    if (curTt) { curTt.mode = "hidden"; curTt.oncuechange = drawSub; }
    drawSub();
  };
  vid.addEventListener("timeupdate", drawSub);
  // plein écran sur le cadre (vidéo + sous-titres + barre), pas sur la vidéo seule
  const fsToggle = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else if (frame.requestFullscreen) frame.requestFullscreen().catch(() => {}); };
  // un clic dans l'image met en pause / relance (hors barre de commandes du navigateur, en bas)
  // commandes du navigateur visibles (souris qui bouge depuis < 2,5 s, ou pause) : les sous-titres passent au-dessus
  let actT = 0;
  const act = () => { frame.classList.toggle("vd-act", vid.paused || Date.now() - actT < 2500); };
  frame.addEventListener("mousemove", () => { actT = Date.now(); act(); setTimeout(act, 2600); });
  frame.addEventListener("mouseleave", () => { actT = 0; act(); });
  ["play", "pause", "ended"].forEach(ev => vid.addEventListener(ev, act));
  // réglages repliés derrière ⚙ : l'image n'est plus couverte par les menus
  const wbar = frame.querySelector(".vd-wbar"), gear = frame.querySelector('[data-w="gear"]');
  const gearSet = on => { wbar.classList.toggle("open", on); gear.setAttribute("aria-expanded", on ? "true" : "false"); };
  gear.addEventListener("click", () => gearSet(!wbar.classList.contains("open")));
  // taille des sous-titres : A− / A+ (en haut à droite et dans ⚙), touches - et + ; gardée sur l'appareil
  const ssHint = frame.querySelector(".vd-ssh"), ssSel = frame.querySelector('[data-w="ss"]');
  let ssT = 0, hT = 0;
  const hint = x => { ssHint.textContent = x; ssHint.classList.add("on"); clearTimeout(hT); hT = setTimeout(() => ssHint.classList.remove("on"), 1600); };
  const ssSet = n => {
    n = Math.max(SS_MIN, Math.min(SS_MAX, Math.round(n / 5) * 5));
    sty.ss = String(n); subEl.dataset.ss = sty.ss; frameVars();
    try { localStorage.setItem(WSTY, JSON.stringify(sty)); } catch { /* */ }
    if (![...ssSel.options].some(o => o.value === sty.ss)) ssSel.innerHTML = ssList(sty.ss).map(x => `<option value="${x}">${x} %</option>`).join("");
    ssSel.value = sty.ss;
    frame.querySelectorAll('[data-w="ssDn"]').forEach(b => { b.disabled = n <= SS_MIN; });
    frame.querySelectorAll('[data-w="ssUp"]').forEach(b => { b.disabled = n >= SS_MAX; });
    // repère : taille affichée + exemple de sous-titre s'il n'y en a pas à l'écran à ce moment
    hint(t("ssLbl") + " " + n + " %");
    if (!subEl.innerHTML || subEl.dataset.demo) { subEl.dataset.demo = "1"; subEl.innerHTML = `<span>${esc(t("ssDemo"))}</span>`; }
    clearTimeout(ssT);
    ssT = setTimeout(() => { if (subEl.dataset.demo) { delete subEl.dataset.demo; subEl.innerHTML = ""; lastCue = null; drawSub(); } }, 1600);
  };
  const ssStep = d => { const c = +sty.ss; ssSet(d > 0 ? Math.floor(c / SS_STEP) * SS_STEP + SS_STEP : Math.ceil(c / SS_STEP) * SS_STEP - SS_STEP); };
  frame.querySelectorAll('[data-w="ssDn"], [data-w="ssUp"]').forEach(b => b.addEventListener("click", e => { e.preventDefault(); ssStep(b.dataset.w === "ssUp" ? 1 : -1); }));
  frame.querySelectorAll('[data-w="ssDn"]').forEach(b => { b.disabled = +sty.ss <= SS_MIN; });
  frame.querySelectorAll('[data-w="ssUp"]').forEach(b => { b.disabled = +sty.ss >= SS_MAX; });
  // clavier : ← → avancent / reculent du saut choisi (2 s par défaut, Maj = ×5), - et + changent la taille des sous-titres.
  // Pris avant le navigateur (sinon la vidéo saute de 5 s ou plus, ou la page défile) quand le focus est dans le lecteur,
  // en plein écran, ou sur la page sans champ de saisie actif alors que le lecteur est visible
  const onKey = e => {
    if (!frame.isConnected || !frame.contains(vid)) { removeEventListener("keydown", onKey, true); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const a = document.activeElement, tg = e.target;
    if (tg && (/^(SELECT|INPUT|TEXTAREA)$/.test(tg.tagName) || tg.isContentEditable)) return;
    const inF = document.fullscreenElement === frame || (a && frame.contains(a));
    if (!inF) {
      if (document.fullscreenElement || (a && a !== document.body)) return;
      const r = frame.getBoundingClientRect(); if (r.bottom < 40 || r.top > innerHeight - 40 || !r.width) return;
    }
    const sk = { ArrowRight: 1, ArrowLeft: -1 }[e.key] || 0;
    const sd = ["+", "="].includes(e.key) ? 1 : ["-", "_"].includes(e.key) ? -1 : 0;
    if (!sk && !sd) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (sd) { ssStep(sd); return; }
    const step = seekS * (e.shiftKey ? 5 : 1), d = vid.duration || Infinity;
    vid.currentTime = Math.max(0, Math.min(d - 0.1, vid.currentTime + sk * step));
    hint((sk > 0 ? "+" : "−") + step + " s");
  };
  addEventListener("keydown", onKey, true);
  vid.addEventListener("click", e => {
    if (e.offsetY > vid.clientHeight - 60) return;
    e.preventDefault();
    if (wbar.classList.contains("open")) { gearSet(false); return; }
    if (vid.paused || vid.ended) vid.play().catch(() => {}); else vid.pause();
  });
  vid.addEventListener("dblclick", e => { e.preventDefault(); fsToggle(); });
  frame.querySelector('[data-w="fs"]').addEventListener("click", fsToggle);
  if (aud) {
    const mb = frame.querySelector('[data-w="mute"]'), vr = frame.querySelector('[data-w="vol"]');
    const applyVol = () => { aud.volume = vol; aud.muted = vol0; mb.textContent = vol0 || !vol ? "🔇" : "🔈"; };
    vr.addEventListener("input", () => { vol = +vr.value; vol0 = false; applyVol(); try { localStorage.setItem(WVOL, String(vol)); } catch { /* */ } });
    mb.addEventListener("click", () => { vol0 = !vol0; applyVol(); });
    applyVol();
  }
  // plein écran lancé sur la vidéo seule (bouton du navigateur) : on le reporte sur le cadre pour garder les sous-titres
  vid.addEventListener("fullscreenchange", () => { if (document.fullscreenElement === vid) document.exitFullscreen().then(() => frame.requestFullscreen()).catch(() => {}); });
  if (def) setTimeout(() => showSub(subs.indexOf(def)), 0);
  const bar = frame.querySelector(".vd-wbar");
  bar.addEventListener("change", async e => {
    const sel = e.target, w = sel.dataset.w;
    if (w === "sub") { const i = +sel.value; showSub(i); try { localStorage.setItem(WSUB, i < 0 ? "off" : lg(subs[i].code)); } catch { /* */ } }
    if (w in SUBSTY) { sty[w] = sel.value; subEl.dataset[w] = sel.value; frameVars(); try { localStorage.setItem(WSTY, JSON.stringify(sty)); } catch { /* */ } }
    if (w === "sl") {
      raws.forEach((x, i) => { texts[i] = toVtt(x, +sty.sl); });
      const cur = trk.findIndex(tr => tr && tr.track === curTt);
      mkTracks(); lastCue = null; lastRaw = ""; shown = [];
      if (cur >= 0) { const go = () => showSub(cur); trk[cur].addEventListener("load", go, { once: true }); go(); } else drawSub();
    }
    if (w === "ss") ssSet(+sel.value);
    if (w === "seek") { seekS = +sel.value; try { localStorage.setItem(WSEEK, sel.value); } catch { /* */ } }
    if (w === "speed") { vid.playbackRate = +sel.value; try { localStorage.setItem(WSPEED, sel.value); } catch { /* */ } }
    if (w === "voice" && aud) {
      const a = voices[+sel.value]; if (!a) return;
      const go = !vid.paused; vid.pause();
      aud.src = await src.url(a.f);
      aud.addEventListener("loadedmetadata", () => { aud.currentTime = vid.currentTime; if (go) vid.play().catch(() => {}); }, { once: true });
    }
  });
  vid.addEventListener("loadedmetadata", () => { vid.playbackRate = spd; }, { once: true });
  vid.src = vu; if (aud) aud.src = au;
  const start = startOf(v);
  if (start) vid.addEventListener("loadedmetadata", () => { vid.currentTime = start; }, { once: true });
  if (aud) {
    const sync = () => { if (Math.abs(aud.currentTime - vid.currentTime) > 0.25) aud.currentTime = vid.currentTime; };
    vid.addEventListener("play", () => { sync(); aud.play().catch(() => {}); });
    vid.addEventListener("playing", () => { sync(); aud.play().catch(() => {}); });
    vid.addEventListener("pause", () => aud.pause());
    vid.addEventListener("waiting", () => aud.pause());
    vid.addEventListener("seeked", sync);
    vid.addEventListener("timeupdate", sync);
    vid.addEventListener("ratechange", () => { aud.playbackRate = vid.playbackRate; });
  }
  vid.addEventListener("timeupdate", () => { if (vid.currentTime > 0) progSet(v.y, vid.currentTime, vid.duration, false, false); });
  vid.addEventListener("pause", () => { if (!vid.ended && vid.currentTime > 0) progSet(v.y, vid.currentTime, vid.duration, false, true); });
  vid.addEventListener("ended", () => { progSet(v.y, vid.duration || vid.currentTime, vid.duration, true, true); refreshProg(); if (onEnd) onEnd(); });
  if (!src.renew) return;
  // lien signé expiré (≈ 1 h) : on redemande des liens neufs et on reprend au même endroit
  let renew = 0;
  const again = async () => {
    if (renew++ > 3 || !frame.contains(vid)) return;
    try {
      const at = vid.currentTime, go = !vid.paused || vid.error;
      const cur = voices[+(bar.querySelector('[data-w="voice"]') || {}).value || 0] || voices[0];
      const [nv, na] = await Promise.all([src.url(meta.video), cur ? src.url(cur.f) : ""]);
      vid.src = nv; if (aud && na) aud.src = na;
      vid.addEventListener("loadedmetadata", () => { vid.currentTime = at; if (go) vid.play().catch(() => {}); }, { once: true });
    } catch { /* */ }
  };
  vid.addEventListener("error", again);
  if (aud) aud.addEventListener("error", again);
}

/* ---------- copie hors ligne sur PC (navigateurs Chrome / Edge) ----------
   Un dossier choisi une fois (File System Access, poignée gardée dans IndexedDB) reçoit <dossier>/<id>/ :
   vidéo, audio, sous-titres puis meta.json en dernier. Les gros fichiers viennent du dépôt GitHub par morceaux de 16 Mo
   via le relais (les liens signés de GitHub ne sont pas lisibles directement par une page web). */
// dossier choisi (Chrome, Edge) sinon stockage privé du navigateur (OPFS : Firefox, Brave, Opera…)
const hasPicker = () => typeof window.showDirectoryPicker === "function";
/** Sélecteur de dossier. Si Edge refuse les options (dossier « Vidéos » absent ou redirigé, dernier dossier effacé),
 *  on le rouvre sans options. AbortError = l'utilisateur a fermé la fenêtre. */
async function pickDir() {
  try { return await window.showDirectoryPicker({ id: "mycertif-videos", mode: "readwrite", startIn: "videos" }); }
  catch (e) {
    // AbortError = fenêtre fermée ; NotAllowedError = accès aux fichiers bloqué par Edge ; SecurityError = plus de clic :
    // un 2e essai ne changerait rien (et ferait perdre l'erreur d'origine)
    if (!e || ["AbortError", "NotAllowedError", "SecurityError"].includes(e.name)) throw e;
    console.warn("MyCertif sélecteur de dossier (avec options)", e);
    return window.showDirectoryPicker({ mode: "readwrite" });
  }
}
const hasOpfs = () => !!(navigator.storage && navigator.storage.getDirectory);
export const canLocal = () => !window.AndroidVideo && (hasPicker() || hasOpfs());
async function opfsDir() { const r = await navigator.storage.getDirectory(); try { await navigator.storage.persist(); } catch { /* */ } return r.getDirectoryHandle("mycertif-videos", { create: true }); }
const LOC_IDS = "mycertif-local-ids", CHUNK = 16 * 1024 * 1024;
let locIds = (() => { try { return JSON.parse(localStorage.getItem(LOC_IDS)) || {}; } catch { return {}; } })();
const locSave = () => { try { localStorage.setItem(LOC_IDS, JSON.stringify(locIds)); } catch { /* */ } };
const locHas = y => canLocal() && !!(locIds[y] && locIds[y].done);
const LOC = {};   // téléchargements en cours { id: { p } }
function idb(mode, fn) {
  return new Promise((ok, ko) => {
    const rq = indexedDB.open("mycertif-local", 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore("kv");
    rq.onerror = () => ko(rq.error);
    rq.onsuccess = () => { const tx = rq.result.transaction("kv", mode), r = fn(tx.objectStore("kv")); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => ko(tx.error); };
  });
}
const notFound = e => !!e && e.name === "NotFoundError";
/** Le dossier gardé existe-t-il encore ? (déplacé, supprimé, clé USB retirée ou lettre de lecteur changée → NotFoundError) */
async function dirAlive(h) {
  try { for await (const k of h.keys()) { void k; break; } return true; } catch (e) { return !notFound(e); }
}
/** Oublie le dossier disparu : ses copies ne sont plus lisibles (elles reviennent si on rechoisit ce dossier). */
async function locForget() {
  try { await idb("readwrite", s => s.delete("dir")); } catch { /* */ }
  Object.keys(locIds).forEach(y => { delete locIds[y]; locPaint(y); }); locSave();
}
/** Chemin complet du dossier (MyCertif pour Windows seulement : Edge et Chrome ne donnent que le nom). */
const LOC_PATH = "mycertif-loc-path:";
async function locPath(h) {
  if (!h || !h.queryPermission) return "";
  try { const p = window.MyCertifDesk && await window.MyCertifDesk.dirPath(h.name); if (p) return p; } catch { /* */ }
  try { return localStorage.getItem(LOC_PATH + h.name) || ""; } catch { return ""; }   // chemin tapé une fois dans Edge
}
/** Le dossier est-il le stockage privé de MyCertif (OPFS) plutôt qu'un vrai dossier du PC ? */
async function isOpfs(h) {
  try { return !!(h && hasOpfs() && await (await navigator.storage.getDirectory()).resolve(h)); } catch { return false; }
}
/** ⬇ : un seul fichier .mkv (image, toutes les voix, tous les sous-titres) depuis la sauvegarde GitHub.
 *  S'il n'existe pas encore, GitHub l'assemble (workflow « MyCertif mkv ») et le téléchargement part tout seul ensuite.
 *  Hors ligne, ou sans sauvegarde GitHub : fichiers séparés de la copie sur ce PC. */
const MKV = {};   // assemblages en cours { id: true }
const mkvAsset = async y => ((await ghRelay({ mode: "release", tag: "v-" + y })).assets || []).find(a => /\.mkv$/i.test(a.name || ""));
async function mkvGo(a) {
  const { url } = await ghRelay({ asset: a.id });
  // MyCertif pour Windows : téléchargé par l'appli dans MyCertif-data\Vidéos (un lien externe s'ouvrirait dans le navigateur)
  if (window.MyCertifDesk && window.MyCertifDesk.download && await window.MyCertifDesk.download(url).catch(() => false)) { ctx.toast(t("mkvGoDesk").replace("{f}", a.name), "ok"); return; }
  const l = document.createElement("a"); l.href = url; l.rel = "noopener"; l.style.display = "none";
  document.body.appendChild(l); l.click(); setTimeout(() => l.remove(), 5000);
  ctx.toast(t(window.MyCertifDesk && window.MyCertifDesk.videosDir ? "mkvGoDesk" : "mkvGo").replace("{f}", a.name), "ok");
}
async function fullDl(y) {
  const gh = !window.AndroidVideo && ghOn() && ghIds.has(y) && !!ctx.relay && navigator.onLine !== false;
  if (!gh) return locHas(y) ? locExport(y) : ctx.toast(t("locNeedGh"), "err");
  if (MKV[y]) return ctx.toast(t("mkvWait"), "warn");
  try {
    const a = await mkvAsset(y);
    if (a) return mkvGo(a);
    MKV[y] = true; locPaint(y);
    await GH().ghMkv(y);
    ctx.toast(t("mkvStarted"), "ok");
    for (let i = 0; i < 40; i++) {   // jusqu'à 20 min
      await new Promise(r => setTimeout(r, 30000));
      const b = await mkvAsset(y).catch(() => null);
      if (b) { await mkvGo(b); return; }
    }
    ctx.toast(t("mkvLong"), "warn");
  } catch (e) {
    console.warn("MyCertif ⬇ mkv", y, e);
    ctx.toast(`${t("mkvErr")} : ${errTxt(e)}`, "err");
  } finally { delete MKV[y]; locPaint(y); }
}
/** ⬇ Toute la liste : lance l'assemblage des .mkv manquants en parallèle sur GitHub, puis télécharge chaque fichier
 *  dès qu'il est prêt (les déjà prêts tout de suite). Garde la page ouverte ; Edge peut demander une fois
 *  l'autorisation de télécharger plusieurs fichiers. */
async function plFullDl(items) {
  const ids = [...new Set(items.map(x => x.y).filter(y => ghIds.has(y) && !MKV[y]))];
  if (!ids.length) return ctx.toast(t("mkvWait"), "warn");
  if (!ghOn() || !ctx.relay || navigator.onLine === false) return ctx.toast(t("locNeedGh"), "err");
  ids.forEach(y => { MKV[y] = true; locPaint(y); });
  let done = 0, fail = 0;
  const left = new Set();
  const take = async (y, a) => { try { await mkvGo(a); done++; } catch { fail++; } left.delete(y); delete MKV[y]; locPaint(y); await new Promise(r => setTimeout(r, 1500)); };
  try {
    for (const y of ids) {
      try {
        const a = await mkvAsset(y);
        if (a) { await take(y, a); continue; }
        await GH().ghMkv(y); left.add(y);
      } catch (e) { console.warn("MyCertif ⬇ liste", y, e); fail++; delete MKV[y]; locPaint(y); }
    }
    if (left.size) ctx.toast(t("plMkvStarted").replace("{n}", left.size).replace("{d}", done), "ok");
    for (let i = 0; i < 60 && left.size; i++) {   // jusqu'à 30 min
      await new Promise(r => setTimeout(r, 30000));
      for (const y of [...left]) { const a = await mkvAsset(y).catch(() => null); if (a) await take(y, a); }
    }
    ctx.toast(t("plMkvDone").replace("{d}", done).replace("{n}", ids.length) + (left.size || fail ? " " + t("plMkvLeft").replace("{n}", left.size + fail) : ""), left.size || fail ? "warn" : "ok");
  } finally { [...left].forEach(y => { delete MKV[y]; locPaint(y); }); }
}
/** ⬇ (hors ligne) : enregistre la vidéo, ses voix et ses sous-titres dans Téléchargements (fichiers lisibles dans VLC).
 *  Utile surtout quand Edge interdit les dossiers : la copie est alors dans le stockage de MyCertif. */
async function locExport(y) {
  try {
    const dir = await locDir(true); if (!dir) throw new Error(t("locNoFs"));
    const d = await dir.getDirectoryHandle(y);
    const meta = JSON.parse(await (await (await d.getFileHandle("meta.json")).getFile()).text());
    // noms en ASCII : avec un accent, Chromium ignore le nom proposé et enregistre « download »
    const base = String(meta.title || (locIds[y] && locIds[y].t) || y).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "").replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || y;
    const ext = f => (f.match(/\.[a-z0-9]+$/i) || [""])[0];
    const files = [[meta.video, "video"]];
    const auds = (meta.audios && meta.audios.length ? meta.audios : [{ f: meta.audio, lang: "" }]).filter(a => a && a.f);
    auds.forEach((a, i) => files.push([a.f, `voix ${a.lang || i + 1}`]));
    (meta.subs || []).forEach(s => files.push([s.f, `sous-titres ${s.code || ""}${s.auto ? " auto" : ""}`.trim()]));
    let n = 0;
    for (const [f, label] of files) {
      if (!f) continue;
      let file; try { file = await (await d.getFileHandle(f)).getFile(); } catch { continue; }
      const url = URL.createObjectURL(file), a = document.createElement("a");
      a.href = url; a.download = `MyCertif - ${base} - ${label}${ext(f)}`;   // un site ne peut pas choisir un sous-dossier de Téléchargements : préfixe commun a.style.display = "none";
      document.body.appendChild(a); a.click(); n++;
      setTimeout(() => a.remove(), 5000);
      setTimeout(() => URL.revokeObjectURL(url), 120000);
      await new Promise(r => setTimeout(r, 600));   // Edge accepte mieux plusieurs téléchargements espacés
    }
    ctx.toast(t("locExported").replace("{n}", n), "ok");
  } catch (e) {
    console.warn("MyCertif ⬇ fichiers", y, e);
    if (notFound(e)) { delete locIds[y]; locSave(); locPaint(y); }
    ctx.toast(`${t("locErr")} : ${errTxt(e, "⬇")}`, "err");
  }
}
/** Bouton « Copier l'emplacement » : chemin complet si connu, sinon le nom du dossier avec une explication. */
async function locCopyPath() {
  const h = await idb("readonly", s => s.get("dir")).catch(() => null);
  if (!h) return ctx.toast(t("locNoDir"), "err");
  if (!h.queryPermission || await isOpfs(h)) return ctx.toast(t("locInBrowser"), "warn");   // stockage privé du navigateur : pas de dossier visible
  const full = await locPath(h), txt = full || h.name;
  let ok = false; try { await navigator.clipboard.writeText(txt); ok = true; } catch { /* */ }
  if (full) return ctx.toast(`${t(ok ? "locPathCopied" : "locPathIs")} ${full}`, ok ? "ok" : "warn");
  // Edge / Chrome ne donnent que le nom : on demande le chemin complet une fois, il est gardé sur ce PC
  const typed = (window.prompt(t("locAskPath").replace("{n}", h.name), "") || "").trim().replace(/^"|"$/g, "");
  if (!typed) return ctx.toast(t("locNameOnly").replace("{n}", h.name), "warn");
  try { localStorage.setItem(LOC_PATH + h.name, typed); } catch { /* */ }
  try { await navigator.clipboard.writeText(typed); } catch { /* */ }
  ctx.toast(`${t("locPathCopied")} ${typed}`, "ok");
}
/** Paramètres › Vidéos, bouton « Choisir » mis en avant (le sélecteur de dossier exige un clic direct). */
function goPick() {
  location.hash = "#/settings";
  setTimeout(() => { const b = document.getElementById("vd-loc-pick"); if (b) { b.hidden = false; b.scrollIntoView({ block: "center", behavior: "smooth" }); b.classList.add("btn-primary"); b.focus(); } }, 400);
}
/** Dossier des vidéos ; ask = la demande vient d'un clic (on peut ouvrir le sélecteur ou redemander l'accès). */
async function locDir(ask) {
  let h = await idb("readonly", s => s.get("dir")).catch(() => null);
  if (h) {
    if (!h.queryPermission) return h;   // stockage du navigateur : pas d'autorisation à demander
    let p = "gone";
    try {
      p = await h.queryPermission({ mode: "readwrite" });
      if (p !== "granted" && ask) p = await h.requestPermission({ mode: "readwrite" });
    } catch (e) { if (!notFound(e)) throw e; p = "gone"; }   // dossier effacé : Edge refuse même la demande d'accès
    if (p === "granted" && await dirAlive(h)) return h;
    if (p === "granted" || p === "gone") { console.warn("MyCertif copie PC : dossier gardé introuvable", h.name); await locForget(); h = null; }
    if (!ask) return null;
  }
  if (!hasPicker()) { if (!hasOpfs()) return null; h = await opfsDir(); }
  else {
    if (!ask) return null;
    try { h = await pickDir(); }
    catch (e) {
      if (e && e.name === "AbortError") throw e;
      // le sélecteur ne s'ouvre qu'en réponse directe à un clic : on demande un nouveau clic plutôt que de basculer
      // (une demande d'accès vient d'utiliser le clic) : on ouvre Paramètres › Vidéos sur le bouton « Choisir »
      // dossiers interdits (réglage ou stratégie d'entreprise d'Edge) : stockage de MyCertif, fichiers récupérables par ⬇
      if (e && e.name === "NotAllowedError") { if (!hasOpfs()) { const g = new Error(t("locBlocked")); g.name = "PickNow"; throw g; } h = await opfsDir(); ctx.toast(t("locPolicy"), "warn"); }
      else {
      if (e && e.name === "SecurityError") { goPick(); const g = new Error(t("locPickNow")); g.name = "PickNow"; throw g; }
      if (!hasOpfs()) throw e; h = await opfsDir(); ctx.toast(t("locOpfs"), "ok");
      }
    }
  }
  try { await idb("readwrite", s => s.put(h, "dir")); } catch { /* */ }
  locScan(h);
  return h;
}
/** Dossier (re)choisi : les vidéos déjà copiées dedans (par Edge, Chrome ou MyCertif pour Windows) sont reprises
 *  sans les retélécharger ; seules celles dont le meta.json (écrit en dernier) est présent comptent. */
async function locScan(dir) {
  let n = 0;
  try {
    for await (const [y, d] of dir.entries()) {
      if (d.kind !== "directory" || (locIds[y] && locIds[y].done)) continue;
      try {
        const meta = JSON.parse(await (await (await d.getFileHandle("meta.json")).getFile()).text());
        let size = 0; for await (const f of d.values()) if (f.kind === "file") size += (await f.getFile()).size;
        locIds[y] = { done: 1, mb: Math.round(size / 1048576), t: meta.title || "", at: Date.now() }; n++;
      } catch { /* pas une copie complète */ }
    }
  } catch { /* accès refusé */ }
  if (n) { locSave(); Object.keys(locIds).forEach(locPaint); ctx.toast(t("locFound").replace("{n}", n), "ok"); }
  return n;
}
async function locSource(y) {
  const dir = await locDir(true);
  if (!dir) throw new Error(t("locGone"));
  let d;
  try { d = await dir.getDirectoryHandle(y); }
  catch (e) { if (notFound(e)) { delete locIds[y]; locSave(); locPaint(y); } throw e; }   // copie effacée : lecture depuis GitHub
  const file = async n => (await d.getFileHandle(n)).getFile();
  const meta = JSON.parse(await (await file("meta.json")).text());
  const names = new Set(); for await (const k of d.keys()) names.add(k);
  return { meta, has: n => names.has(n), size: () => 0, renew: false,
    url: async n => (names.has(n) ? URL.createObjectURL(await file(n)) : ""), text: async n => (names.has(n) ? (await file(n)).text() : "") };
}
async function locSaveVideo(y, title) {
  if (LOC[y]) return;
  if (!ghOn() || !ghIds.has(y)) return ctx.toast(t("locNeedGh"), "err");
  let dir; try { dir = await locDir(true); } catch (e) { if (e && e.name === "PickNow") ctx.toast(e.message, "warn"); else if (!e || e.name !== "AbortError") ctx.toast(`${t("locErr")} : ${errTxt(e, "dossier")}`, "err"); return "stop"; }   // sélecteur annulé
  if (!dir) { ctx.toast(`${t("locErr")} : ${t("locNoFs")}`, "err"); return "stop"; }
  LOC[y] = { p: 0 }; locPaint(y);
  try {
    for (let attempt = 0; ; attempt++) {
      try { await locCopy(y, title, dir); break; }
      catch (e) {
        if (!notFound(e)) throw e;
        // dossier ou fichier disparu pendant la copie : dossier encore là → on recommence une fois, sinon on l'oublie
        if (!(await dirAlive(dir))) { await locForget(); const g = new Error(t("locGone")); g.name = "Gone"; throw g; }
        if (attempt >= 1) throw e;
        console.warn("MyCertif copie PC : fichier introuvable, nouvel essai", y, e);
        try { await dir.removeEntry(y, { recursive: true }); } catch { /* */ }
        LOC[y].p = 0; locPaint(y);
      }
    }
    ctx.toast(t("locDone"), "ok");
  } catch (e) {
    console.warn("MyCertif copie PC", y, e);
    ctx.toast(`${t("locErr")} : ${e && e.name === "Gone" ? e.message : errTxt(e, LOC[y] && LOC[y].step)}`, "err");
    return e && e.name === "Gone" ? "stop" : "err";
  } finally { delete LOC[y]; locPaint(y); }
  return "ok";
}
/** Message d'erreur avec son type et l'étape (pour comprendre une erreur vue sur le PC). */
const errTxt = (e, step) => `${(e && e.message) || e}${e && e.name && e.name !== "Error" ? ` [${e.name}${step ? ", " + step : ""}]` : step ? ` [${step}]` : ""}`;
async function locCopy(y, title, dir) {
  const st = n => { if (LOC[y]) LOC[y].step = n; };
  st("sauvegarde GitHub");
  const src = await ghSource(y), meta = src.meta;
  st("sous-dossier " + y); const d = await dir.getDirectoryHandle(y, { create: true });
  const big = [...new Set([meta.video, meta.audio, ...((meta.audios || []).map(a => a.f))])].filter(n => n && src.has(n));
  const total = big.reduce((s, n) => s + src.size(n), 0) || 1; let done = 0;
  for (const n of big) {
    let url = await src.url(n); const size = src.size(n);
    st("création " + n); const w = await (await d.getFileHandle(n, { create: true })).createWritable();
    try {
      for (let pos = 0, tries = 0; pos < size;) {
        const end = Math.min(pos + CHUNK, size) - 1;
        let blob;
        try { blob = await ghRelay({ mode: "chunk", url, start: pos, end }); }
        catch (e) { if (tries++ < 4) { url = await src.url(n); continue; } throw e; }
        if (!(blob instanceof Blob) || blob.size !== end - pos + 1) { if (tries++ < 4) { url = await src.url(n); continue; } throw new Error(t("locBad")); }
        st("écriture " + n); await w.write({ type: "write", position: pos, data: blob });
        pos = end + 1; done += blob.size; tries = 0;
        LOC[y].p = Math.min(99, Math.floor(done * 100 / total)); locPaint(y);
      }
      st("fermeture " + n); await w.close();
    } catch (e) { await w.abort().catch(() => {}); throw e; }
  }
  for (const s of meta.subs || []) {
    if (!src.has(s.f)) continue;
    const txt = await src.text(s.f).catch(() => ""); if (!txt) continue;
    st("sous-titres " + s.f); const w = await (await d.getFileHandle(s.f, { create: true })).createWritable(); await w.write(txt); await w.close();
  }
  st("meta.json"); const w = await (await d.getFileHandle("meta.json", { create: true })).createWritable(); await w.write(JSON.stringify(meta)); await w.close();
  locIds[y] = { done: 1, mb: Math.round(total / 1048576), t: title || meta.title || "", at: Date.now() }; locSave();
}
async function locDelete(y) {
  if (!window.confirm(t("locDelQ"))) return;
  try { const dir = await locDir(true); if (dir) await dir.removeEntry(y, { recursive: true }); } catch { /* dossier déjà supprimé */ }
  delete locIds[y]; locSave(); locPaint(y);
}
function locLabel(y, c) {
  if (LOC[y]) return c ? `💾${LOC[y].p}%` : `💾 ${LOC[y].p} %`;
  if (locHas(y)) return c ? "💾✓" : `💾 ✓ ${t("locOk")}`;
  return c ? "💾" : `💾 ${t("locSend")}`;
}
const locWhereBtn = (c = false) => `<button type="button" class="btn btn-ghost btn-xs${c ? " vd-dlc" : ""}" data-vd-locpath="1" title="${esc(t("locWhereTip"))}">📋${c ? "" : " " + esc(t("locWhere"))}</button>`;
function locBtnHtml(y, title = "", c = false) {
  if (!canLocal() || !(locHas(y) || (ghOn() && ghIds.has(y)))) return "";
  return (locHas(y) ? locWhereBtn(true) : "") + `<button type="button" class="btn btn-ghost btn-xs vd-dlc" data-vd-locexp="${esc(y)}" title="${esc(t("locExpTip"))}">⬇</button>` + `<button type="button" class="btn btn-ghost btn-xs vd-loc${c ? " vd-dlc" : ""}" data-vd-loc="${esc(y)}" data-t="${esc(title)}"${c ? ' data-c="1"' : ""} title="${esc(t(locHas(y) ? "locDelTip" : "locTip"))}">${esc(locLabel(y, c))}</button>`;
}
function locPaint(y) {
  document.querySelectorAll(`[data-vd-locexp="${CSS.escape(y)}"]`).forEach(b => { b.textContent = MKV[y] ? "⏳" : "⬇"; });
  document.querySelectorAll(`[data-vd-loc="${CSS.escape(y)}"]`).forEach(b => { b.textContent = locLabel(y, b.dataset.c); b.title = t(locHas(y) ? "locDelTip" : "locTip"); });
}
function locClick(y, title) {
  if (LOC[y]) return;
  if (locHas(y)) return locDelete(y);
  locSaveVideo(y, title);
}
function iframeIn(btn, src, title, y) {
  const frame = btn.closest(".vd-frame") || (btn.closest(".vd-item") || document).querySelector(".vd-frame");
  if (!frame) return;
  frame.querySelectorAll("iframe").forEach(ytClose);
  frame.innerHTML = `<iframe src="${src}" title="${esc(title || "YouTube")}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen; web-share"
    allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  frame.classList.add("on");
  const m = /\/embed\/([A-Za-z0-9_-]{11})\?/.exec(src);
  ytListen(frame.querySelector("iframe"), y || (m && m[1]) || "");
  // une seule vidéo à la fois : les autres lecteurs ouverts se referment
  document.querySelectorAll(".vd-frame.on").forEach(f => { if (f !== frame) { const sl = f.closest(".vd-slot"); f.querySelectorAll("iframe").forEach(ytClose); f.querySelectorAll("video").forEach(vidClose); f.classList.remove("on"); f.innerHTML = ""; if (sl) fill(sl); } });
}
/* Lecteur YouTube du site : l'API iframe (postMessage, sans script externe) donne la position et la durée → avancement du compte. */
const ytFrames = new Map();   // fenêtre de l'iframe → { y, t, d, st }
function ytListen(ifr, y) {
  if (!ifr) return;
  const f = { y: ID_RE.test(y) ? y : "", t: 0, d: 0, st: -1 };
  const hi = () => { try { ifr.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*"); } catch { /* */ } };
  try { ytFrames.set(ifr.contentWindow, f); } catch { /* */ }
  ifr.addEventListener("load", () => { try { ytFrames.set(ifr.contentWindow, f); } catch { /* */ } hi(); setTimeout(hi, 1500); setTimeout(hi, 4000); });
}
function ytClose(ifr) {
  let f; try { f = ytFrames.get(ifr.contentWindow); ytFrames.delete(ifr.contentWindow); } catch { /* */ }
  if (f && f.y && f.t > 0) { progSet(f.y, f.t, f.d, false, true); refreshProg(); }
}
function vidClose(vid) { const y = vid.dataset.vdY; if (y && vid.currentTime > 0) progSet(y, vid.currentTime, vid.duration, vid.ended, true); }
function ytMsg(e) {
  if (!/^https:\/\/(www\.)?youtube(-nocookie)?\.com$/.test(e.origin || "")) return;
  const f = ytFrames.get(e.source); if (!f) return;
  let m; try { m = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
  const i = m && m.info; if (!i || typeof i !== "object") return;
  const vid = i.videoData && i.videoData.video_id;
  // playlist : la vidéo suivante commence, on enregistre la précédente
  if (vid && ID_RE.test(vid) && vid !== f.y) { if (f.y && f.t > 0) progSet(f.y, f.t, f.d, false, true); f.y = vid; f.t = 0; f.d = 0; f.st = -1; }
  if (typeof i.duration === "number" && i.duration > 0) f.d = i.duration;
  if (typeof i.currentTime === "number") f.t = i.currentTime;
  if (!f.y) return;
  if (typeof i.playerState === "number" && i.playerState !== f.st) {
    f.st = i.playerState;
    if (f.st === 0) { progSet(f.y, f.d || f.t, f.d, true, true); refreshProg(); return; }
    if (f.st === 2 && f.t > 0) { progSet(f.y, f.t, f.d, false, true); return; }
  }
  if (f.t > 0) progSet(f.y, f.t, f.d, false, false);
}
function submit(form) {
  const key0 = form.dataset.vdForm, id = form.dataset.vdId, slot = form.closest(".vd-slot");
  const p = parseLink(form.u.value);
  if (!p) { ctx.toast(t("bad"), "err"); form.u.focus(); return; }
  const asPl = !!p.p && (!p.y || !form.k || form.k.value !== "v");
  if (!asPl && !p.y) { ctx.toast(t("bad"), "err"); form.u.focus(); return; }
  let key = key0;
  if (form.f) {
    if (!form.f.value) { ctx.toast(t("formNeed"), "err"); form.f.focus(); return; }
    key = "pj:" + form.f.value;
  }
  let s = p.s;
  if (!asPl && form.s.value.trim()) { s = parseTime(form.s.value); if (!Number.isFinite(s)) { ctx.toast(t("badT"), "err"); form.s.focus(); return; } }
  S = load();
  const now = Date.now(), old = id ? Object.entries(S.m).map(([k, a]) => [k, a.find(x => x.i === id)]).find(x => x[1]) : null;
  const title = form.t.value.trim().slice(0, 200);
  const rec = asPl
    ? cleanV({ ...(old && old[1].p === p.p ? old[1] : {}), i: id || rid(), p: p.p, t: title, u: now })
    : { i: id || rid(), y: p.y, s, t: title, u: now };
  // changement de formation : retiré de l'ancienne (la suppression suit sur les autres appareils, la nouvelle version est plus récente)
  if (old && old[0] !== key) {
    S.m[old[0]] = S.m[old[0]].filter(x => x.i !== id);
    if (!S.m[old[0]].length) { delete S.m[old[0]]; delete S.w[old[0]]; }
    S.x = S.x || {}; S.x[id] = now - 1;
  }
  const arr = S.m[key] || (S.m[key] = []);
  const at = arr.findIndex(x => x.i === rec.i);
  if (at >= 0) arr[at] = rec; else arr.push(rec);
  if (form.f) { const f = formations().find(x => x.k === form.f.value); S.w[key] = { l: `${t("fTitle")} · ${f ? f.l : form.f.value}`, h: "#/projets" }; }
  else if (slot) S.w[key] = { l: slot.dataset.vdL || (S.w[key] || {}).l || "", h: slot.dataset.vdH || (S.w[key] || {}).h || "" };
  save(); editing.delete(key0); editing.delete(key); refresh(key0); if (key !== key0) refresh(key);
  ctx.toast(t("saved"), "ok");
  if (asPl && !(rec.it || []).length) { plTried.add(rec.p); plSync(rec.p); }
}
function del(ref) {
  const { k, v } = findV(ref); if (!v || !confirm(t("delQ"))) return;
  S.m[k] = S.m[k].filter(x => x.i !== v.i);
  S.x = S.x || {}; S.x[v.i] = Date.now();   // suppression transmise aux autres appareils
  if (!S.m[k].length) { delete S.m[k]; delete S.w[k]; }
  save(); refresh(k); ctx.toast(t("deleted"), "ok");
}

function onClick(e) {
  const b = e.target.closest("[data-vd-tv],[data-vd-play],[data-vd-open],[data-vd-share],[data-vd-edit],[data-vd-del],[data-vd-new],[data-vd-add],[data-vd-cancel],[data-vd-dl],[data-vd-offplay],[data-vd-offdel],[data-vd-plplay],[data-vd-plitem],[data-vd-pllist],[data-vd-plsync],[data-vd-pldl],[data-vd-fadd],[data-vd-ff],[data-vd-farch],[data-vd-gh],[data-vd-plgh],[data-vd-loc],[data-vd-ghsetup],[data-vd-offsync],[data-vd-plloc],[data-vd-locpath],[data-vd-locexp],[data-vd-plmkv],[data-vd-openvids],[data-vd-save]");
  if (!b) return;
  const d = b.dataset;
  if (d.vdTv) { const r = findV(d.vdTv); if (r.v) toTv(r.v); return; }
  if (d.vdOffsync) { setNativeLang(); try { if (d.vdOffsync !== "1") window.AndroidVideo.dlSyncVoices2(dlLangs().join(","), d.vdOffsync); else window.AndroidVideo.dlSyncVoices(dlLangs().join(",")); } catch { try { window.AndroidVideo.dlSyncVoices(dlLangs().join(",")); } catch { return; } } return ctx.toast(t("offSyncGo"), "ok"); }
  if (d.vdGhsetup) { ctx.toast(t("ghSetup"), "err"); location.hash = "#/settings"; setTimeout(() => { const r = document.getElementById("vd-gh-repo"); if (r) { const sec = r.closest(".set-sec.folded"); if (sec) sec.querySelector(".set-fold-h").click(); r.scrollIntoView({ block: "center", behavior: "smooth" }); r.focus(); } }, 400); return; }
  if (d.vdGh) return ghSend(d.vdGh, d.t || "");
  if (d.vdLocpath) return locCopyPath();
  if (d.vdSave) return saveTap(d.vdSave);
  if (d.vdLocexp) return fullDl(d.vdLocexp);
  if (d.vdOpenvids) { window.MyCertifDesk.openVideos().catch(() => {}); return; }
  if (d.vdPlmkv) { const r = findV(d.vdPlmkv); if (r.v) plFullDl(r.v.it || []); return; }
  if (d.vdLoc) return locClick(d.vdLoc, d.t || "");
  if (d.vdPlloc) {
    const r = findV(d.vdPlloc); if (!r.v) return;
    const todo = (r.v.it || []).filter(x => ghIds.has(x.y) && !locHas(x.y));
    if (!todo.length) return ctx.toast(t("locDone"), "ok");
    // une vidéo après l'autre (le dossier est demandé au premier clic)
    (async () => { for (const x of todo) { if (!locHas(x.y) && await locSaveVideo(x.y, x.t || "") === "stop") break; } refresh(); })();
    return;
  }
  if (d.vdPlgh) {
    const r = findV(d.vdPlgh); if (!r.v) return;
    return plGhAll(r, b);
  }
  if (d.vdFadd != null) { editing.set("pj", "new"); refresh("pj"); const u = document.querySelector('#vd-fsec form[data-vd-form="pj"] input[name=u]'); if (u) { u.focus(); u.scrollIntoView({ block: "nearest", behavior: "smooth" }); } return; }
  if (d.vdFf != null) { try { localStorage.setItem(FF_KEY, d.vdFf); } catch { /* */ } return refresh("pj"); }
  if (d.vdFarch != null) { showArch = !showArch; return refresh("pj"); }
  if (d.vdPlitem) { const [k, i, n] = d.vdPlitem.split("|"), r = findV(`${k}|${i}`); return r.v && plPlay(b, r.v, +n); }
  if (d.vdPlplay || d.vdPllist || d.vdPlsync || d.vdPldl) {
    const r = findV(d.vdPlplay || d.vdPllist || d.vdPlsync || d.vdPldl); if (!r.v) return;
    if (d.vdPlplay) return plPlay(b, r.v);
    if (d.vdPllist) { if (plOpen.has(r.v.i)) plOpen.delete(r.v.i); else plOpen.add(r.v.i); return refresh(r.k); }
    if (d.vdPlsync) return plSync(r.v.p);
    return plDlAll(r.v);
  }
  if (d.vdOffplay) { try { window.AndroidVideo.playNative(d.vdOffplay, 0, d.t || ""); } catch { /* */ } return; }
  if (d.vdOffdel) {
    if (!confirm(t("dlDelQ"))) return;
    try { window.AndroidVideo.dlDelete(d.vdOffdel); } catch { /* */ }
    ctx.toast(t("dlDeleted"), "ok");
    const sec = b.closest(".vd-off"), li = b.closest("li"); if (li) li.remove(); if (sec && !sec.querySelector("li")) sec.remove();
    return refresh();
  }
  if (d.vdAdd != null || d.vdNew != null) { e.preventDefault(); e.stopPropagation(); return openForm(d.vdAdd ?? d.vdNew, "new"); }
  if (d.vdCancel != null) { editing.delete(d.vdCancel); return refresh(d.vdCancel); }
  if (d.vdDel) return del(d.vdDel);
  if (d.vdDl) { const it = b.closest(".vd-item"), slot = b.closest(".vd-slot"); const r = findV(`${slot ? slot.dataset.vd : ""}|${it ? it.dataset.vdI : ""}`); return dlTap(b, r.v && !r.v.p && r.v.y === d.vdDl ? r.v : { y: d.vdDl, t: d.t || "" }); }
  const { k, v } = findV(d.vdPlay || d.vdOpen || d.vdShare || d.vdEdit);
  if (!v) return;
  if (d.vdPlay) return play(b, v);
  if (d.vdOpen) return openApp(v);
  if (d.vdShare) return share(v);
  if (d.vdEdit) return openForm(k, v.i);
}

/* ---------- sauvegarde GitHub (dépôt privé de l'utilisateur, appli 3.76+) ---------- */
// Envoi : VideoDownloadService (téléchargement d'abord si besoin) ; lecture : le lecteur intégré lit la copie GitHub en priorité.
const GH_IDS = "mycertif-gh-ids";
/* Site (PC) : même interface que le pont Android, en JavaScript ; dépôt et jeton gardés dans ce navigateur (localStorage).
   Seul l'envoi « par GitHub » existe ici (le dépôt télécharge la vidéo) ; la lecture reste YouTube. */
const WGH_KEY = "mycertif-gh-web";
/* Dépôt et jeton enregistrés aussi dans le compte (ligne splunk_suivi, lisible seulement par son propriétaire) :
   ils suivent l'utilisateur sur tous ses appareils et navigateurs. Le plus récent (« at ») l'emporte. */
function acctGh() { try { const g = ctx && ctx.getGh && ctx.getGh(); return g && typeof g.at === "number" ? g : null; } catch { return null; } }
function acctGhSave(repo, token) { try { if (ctx && ctx.setGh) ctx.setGh({ repo: repo || "", token: token || "", at: Date.now() }); } catch { /* */ } }
const wLocal = () => { try { return JSON.parse(localStorage.getItem(WGH_KEY)) || {}; } catch { return {}; } };
const wConf = () => {
  const l = wLocal(), a = acctGh();
  if (a && (a.at || 0) > (l.at || 0)) { const c = { repo: a.repo, token: a.token, at: a.at }; try { localStorage.setItem(WGH_KEY, JSON.stringify(c)); } catch { /* */ } return c; }
  return l;
};
/** Appli Android : jeton gardé par l'appli, aligné sur celui du compte (dans les deux sens). */
let ghAcctDone = 0;
function ghAcctAndroid() {
  const A = window.AndroidVideo; if (!A || !A.ghConf || Date.now() - ghAcctDone < 5000) return;
  ghAcctDone = Date.now();
  let n = {}; try { n = JSON.parse(A.ghConf()) || {}; } catch { /* */ }
  const a = acctGh();
  if (a && a.token && a.repo && (!n.token || n.repo !== a.repo)) { try { A.ghSet(a.repo, a.token); } catch { /* */ } return; }
  if (a && !a.token && n.token && A.ghToken) return;   // effacé ailleurs : on garde celui de l'appareil, réenvoyé ci-dessous seulement s'il change
  if (n.token && n.repo && A.ghToken && !a && ctx.ghReady && ctx.ghReady()) { try { acctGhSave(n.repo, A.ghToken()); } catch { /* */ } }
}
async function wApi(path, opt = {}) {
  const c = wConf();
  const r = await fetch("https://api.github.com" + path, { ...opt, headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + c.token, "X-GitHub-Api-Version": "2022-11-28", ...(opt.body ? { "Content-Type": "application/json" } : {}), ...(opt.headers || {}) } });
  if (r.status === 404) return null;
  const txt = await r.text();
  if (!r.ok) { let m = txt; try { m = JSON.parse(txt).message; } catch { /* */ } throw new Error(`GitHub ${r.status} : ${m}`); }
  return txt ? JSON.parse(txt) : {};
}
const b64 = s => btoa(unescape(encodeURIComponent(s)));
const unb64 = s => decodeURIComponent(escape(atob(String(s).replace(/\s/g, ""))));
const cb = (name, ...a) => { try { window[name] && window[name](...a); } catch { /* */ } };
const WEBGH = {
  web: true,
  ghConf: () => { const c = wConf(); return JSON.stringify({ repo: c.repo || "", token: !!c.token }); },
  ghSet: (repo, tok) => {
    const c = wConf(), rr = String(repo || "").trim().replace(/^https:\/\/github\.com\//, "").replace(/\/$|\.git$/g, "");
    c.repo = /^[\w.-]+\/[\w.-]+$/.test(rr) ? rr : "";
    if (tok && tok.trim()) c.token = tok.trim() === "-" ? "" : tok.trim();
    c.at = Date.now();
    try { localStorage.setItem(WGH_KEY, JSON.stringify(c)); } catch { /* */ }
    acctGhSave(c.repo, c.token);
  },
  ghState: () => JSON.stringify({ s: "none" }),
  ghTest: async () => {
    try {
      const c = wConf(); if (!c.repo || !c.token) throw new Error("dépôt ou jeton manquant");
      const r = await wApi(`/repos/${c.repo}`); if (!r) throw new Error("dépôt introuvable (nom, ou jeton sans accès à ce dépôt)");
      if (r.permissions && r.permissions.push === false) throw new Error("le jeton ne peut pas écrire dans ce dépôt");
      cb("__vdGhTest", JSON.stringify({ ok: true, private: !!r.private }));
    } catch (e) { cb("__vdGhTest", JSON.stringify({ ok: false, m: e.message })); }
  },
  ghList: async () => {
    try {
      const c = wConf(), ids = [];
      for (let page = 1; page < 30; page++) {
        const a = await wApi(`/repos/${c.repo}/releases?per_page=100&page=${page}`) || [];
        for (const r of a) { const y = String(r.tag_name || "").replace(/^v-/, ""); if (ID_RE.test(y) && (r.assets || []).some(x => x.name === "meta.json")) ids.push(y); }
        if (a.length < 100) break;
      }
      cb("__vdGhList", JSON.stringify({ ok: true, ids }));
    } catch (e) { cb("__vdGhList", JSON.stringify({ ok: false, m: e.message })); }
  },
  ghRuns: async () => {
    try {
      const c = wConf(), r = await wApi(`/repos/${c.repo}/actions/workflows/mycertif-video.yml/runs?per_page=50`);
      const runs = ((r && r.workflow_runs) || []).map(x => ({ y: String(x.display_title || "").replace(/^video /, "").trim(), s: x.status, c: x.conclusion, at: x.created_at, u: x.html_url })).filter(x => ID_RE.test(x.y));
      cb("__vdGhRuns", JSON.stringify({ ok: true, runs }));
    } catch (e) { cb("__vdGhRuns", JSON.stringify({ ok: false, m: e.message })); }
  },
  /** Fichier unique .mkv (image + voix + sous-titres) : installe le workflow « MyCertif mkv » puis le lance. */
  ghMkv: async y => {
    const c = wConf(); if (!c.repo || !c.token) throw new Error("sauvegarde GitHub non configurée (Paramètres > Vidéos)");
    const info = await wApi(`/repos/${c.repo}`); if (!info) throw new Error("dépôt introuvable");
    const branch = info.default_branch || "main", WF = ".github/workflows/mycertif-mkv.yml";
    const text = await (await fetch(new URL("assets/gh/mycertif-mkv.yml", location.href), { cache: "no-cache" })).text();
    const cur = await wApi(`/repos/${c.repo}/contents/${WF}?ref=${branch}`).catch(() => null);
    if (!cur || unb64(cur.content || "") !== text) {
      try { await wApi(`/repos/${c.repo}/contents/${WF}`, { method: "PUT", body: JSON.stringify({ message: "MyCertif : fichier vidéo unique (.mkv)", branch, content: b64(text), ...(cur && cur.sha ? { sha: cur.sha } : {}) }) }); }
      catch (e) { throw new Error(/40[34]/.test(e.message) ? "le jeton doit avoir aussi les droits Workflows et Actions (Read and write)" : e.message); }
      await new Promise(r => setTimeout(r, 3000));
    }
    await wApi(`/repos/${c.repo}/actions/workflows/mycertif-mkv.yml/dispatches`, { method: "POST", body: JSON.stringify({ ref: branch, inputs: { id: y } }) });
  },
  ghServer: async (y, title, langs) => {
    try {
      const c = wConf(); if (!c.repo || !c.token) throw new Error("sauvegarde GitHub non configurée (Paramètres > Vidéos)");
      const info = await wApi(`/repos/${c.repo}`); if (!info) throw new Error("dépôt introuvable");
      const branch = info.default_branch || "main", WF = ".github/workflows/mycertif-video.yml";
      const text = await (await fetch(new URL("assets/gh/mycertif-video.yml", location.href), { cache: "no-cache" })).text();
      const cur = await wApi(`/repos/${c.repo}/contents/${WF}?ref=${branch}`).catch(() => null);
      if (!cur || unb64(cur.content || "") !== text) {
        try { await wApi(`/repos/${c.repo}/contents/${WF}`, { method: "PUT", body: JSON.stringify({ message: "MyCertif : workflow de sauvegarde des vidéos", branch, content: b64(text), ...(cur && cur.sha ? { sha: cur.sha } : {}) }) }); }
        catch (e) { throw new Error(/40[34]/.test(e.message) ? "le jeton doit avoir aussi les droits Workflows et Actions (Read and write)" : e.message); }
        await new Promise(r => setTimeout(r, 3000));
      }
      const l = String(langs || "fr,en").split(",").map(x => x.trim().toLowerCase()).filter(x => /^[a-z]{2,3}$/.test(x)).join(",") || "fr,en";
      await wApi(`/repos/${c.repo}/actions/workflows/mycertif-video.yml/dispatches`, { method: "POST", body: JSON.stringify({ ref: branch, inputs: { id: y, title: String(title || "").slice(0, 150), langs: l } }) });
      cb("__vdGhSrv", y, JSON.stringify({ ok: true }));
    } catch (e) { cb("__vdGhSrv", y, JSON.stringify({ ok: false, m: e.message })); }
  },
};
/** Pont GitHub : appli Android (3.76+) ou version web ci-dessus. */
const GH = () => (window.AndroidVideo && window.AndroidVideo.ghConf ? window.AndroidVideo : !window.AndroidVideo ? WEBGH : null);
export const canGh = () => !!GH();
export function ghConf() { ghAcctAndroid(); try { return JSON.parse(GH().ghConf()) || {}; } catch { return {}; } }
export const ghOn = () => { if (!canGh()) return false; const c = ghConf(); return !!(c.repo && c.token); };
let ghIds = (() => { try { return new Set(JSON.parse(localStorage.getItem(GH_IDS)) || []); } catch { return new Set(); } })();
const ghSave = () => { try { localStorage.setItem(GH_IDS, JSON.stringify([...ghIds])); } catch { /* */ } };
// envoi « par GitHub » : le workflow du dépôt télécharge la vidéo lui-même ; suivi { id: { at, st: "wait"|"err", m, u } }
const GH_MODE = "mycertif-gh-mode", GH_SRV = "mycertif-gh-srv";
export const ghMode = () => { if (GH() && GH().web) return "srv"; try { return localStorage.getItem(GH_MODE) === "dev" ? "dev" : "srv"; } catch { return "srv"; } };
const canSrv = () => !!(GH() && GH().ghServer);
let ghSrv = (() => { try { return JSON.parse(localStorage.getItem(GH_SRV)) || {}; } catch { return {}; } })();
const srvSave = () => { try { localStorage.setItem(GH_SRV, JSON.stringify(ghSrv)); } catch { /* */ } };
let pollT = 0;
function ghPoll(now = false) {
  clearTimeout(pollT); pollT = 0;
  for (const [y, e] of Object.entries(ghSrv)) if (Date.now() - e.at > 3 * 3600e3) delete ghSrv[y];
  srvSave();
  if (!Object.values(ghSrv).some(e => e.st === "wait")) return;
  const go = () => { try { GH().ghRuns(); GH().ghList(); } catch { /* */ } ghPoll(); };
  pollT = setTimeout(go, now ? 0 : 45000);
}
// GitHub n'a pas pu télécharger (YouTube bloque souvent ses serveurs) : sur le téléphone, l'appli prend le relais
function titleOf(y) {
  for (const arr of Object.values((S && S.m) || {})) for (const v of arr) {
    if (v.y === y && v.t) return v.t;
    const x = (v.it || []).find(z => z.y === y); if (x && x.t) return x.t;
  }
  return "";
}
const canDevUp = () => !!(window.AndroidVideo && window.AndroidVideo.ghUp);
function devTakeOver(list) {
  const todo = list.filter(x => !ghIds.has(x.y) && !["done", "up", "queued"].includes(ghState(x.y).s));
  if (!todo.length) return 0;
  setNativeLang();
  for (const x of todo) { delete ghSrv[x.y]; try { window.AndroidVideo.ghUp(x.y, x.t || titleOf(x.y), "lang:" + prefLangs().join(",")); } catch { /* */ } }
  srvSave(); setTimeout(() => { refresh(); ghWatch(); }, 400);
  return todo.length;
}
const GH_TOOK = "mycertif-gh-took";
function ghRunsDone(json) {
  let r = null; try { r = JSON.parse(json); } catch { /* */ }
  if (!r || !r.ok) return;
  let ch = false; const take = [];
  for (const [y, e] of Object.entries(ghSrv)) {
    if (e.st !== "wait") continue;
    const run = (r.runs || []).find(x => x.y === y && Date.parse(x.at) >= e.at - 120e3);
    if (run && run.s === "completed" && run.c !== "success") {
      if (canDevUp()) { take.push({ y, t: e.t || "" }); continue; }
      e.st = "err"; e.m = t(canDevUp() ? "ghSrvFail" : "ghSrvFailWeb"); e.u = run.u; ch = true; ctx.toast(`${t("ghFail")} : ${e.m}`, "err");
    }
  }
  // sur le téléphone : vidéos demandées ailleurs (PC) que GitHub n'a pas pu récupérer ces 3 derniers jours
  if (canDevUp()) {
    let took = {}; try { took = JSON.parse(localStorage.getItem(GH_TOOK)) || {}; } catch { /* */ }
    const last = {};
    for (const x of r.runs || []) if (Date.now() - Date.parse(x.at) < 3 * 86400e3 && (!last[x.y] || x.at > last[x.y].at)) last[x.y] = x;
    for (const x of Object.values(last)) if (x.s === "completed" && x.c !== "success" && !took[x.y] && !take.some(z => z.y === x.y)) take.push({ y: x.y, t: x.t || "" });
    if (take.length) {
      take.forEach(x => { took[x.y] = Date.now(); });
      for (const k of Object.keys(took)) if (Date.now() - took[k] > 7 * 86400e3) delete took[k];
      try { localStorage.setItem(GH_TOOK, JSON.stringify(took)); } catch { /* */ }
      const n = devTakeOver(take);
      if (n) ctx.toast(t("ghTakeOver").replace("{n}", n), "ok");
    }
  }
  if (ch) { srvSave(); refresh(); }
}
function ghState(y) {
  const e = ghSrv[y];
  if (e && !ghIds.has(y)) return e.st === "err" ? { s: "err", m: e.m } : { s: "srv" };
  let st = { s: "none" }; try { st = JSON.parse(GH().ghState(y)) || st; } catch { /* */ }
  if (st.s === "none" && ghIds.has(y)) st = { s: "done" };
  if (st.s === "done" && !ghIds.has(y)) { ghIds.add(y); ghSave(); }
  return st;
}
function ghLabel(st, c) {
  if (st.s === "srv") return c ? "☁⏳" : `☁ ${t("ghSrv")}`;
  if (c) return st.s === "done" ? "☁✓" : st.s === "up" ? `☁${st.p || 0}%` : st.s === "queued" ? "☁…" : st.s === "err" ? "☁⚠" : "☁";
  return st.s === "done" ? `☁ ✓ ${t("ghOk")}` : st.s === "up" ? `☁ ${t("ghUp")} ${st.p || 0} %` : st.s === "queued" ? `☁ ${t("dlWait")}…` : st.s === "err" ? `☁ ${t("dlErr")}` : `☁ ${t("ghSend")}`;
}
const ghSetupNeeded = () => !!(GH() && GH().web) && !ghOn();   // site sans dépôt réglé : le ☁ mène aux réglages
function ghBtnHtml(y, title = "", c = false) {
  if (ghSetupNeeded()) return `<button type="button" class="btn btn-ghost btn-xs vd-gh${c ? " vd-dlc" : ""}" data-vd-ghsetup="1" title="${esc(t("ghSetup"))}">${c ? "☁" : `☁ ${esc(t("ghSend"))}`}</button>`;
  if (!ghOn()) return "";
  const st = ghState(y);
  return `<button type="button" class="btn btn-ghost btn-xs vd-gh vd-gh-${st.s}${c ? " vd-dlc" : ""}" data-vd-gh="${esc(y)}" data-t="${esc(title)}" data-st="${st.s}"${c ? ' data-c="1"' : ""} title="${esc(st.s === "err" ? `${t("ghFail")} : ${st.m || ""}` : t("ghTip"))}">${esc(ghLabel(st, c))}</button>`;
}
let ghTimer = 0;
function ghWatch() {
  if (ghTimer || !canGh()) return;
  ghTimer = setInterval(() => {
    let busy = false;
    document.querySelectorAll("[data-vd-gh]").forEach(b => {
      const prev = b.dataset.st, st = ghState(b.dataset.vdGh);
      if (st.s === "queued" || st.s === "up") busy = true;
      if (prev !== st.s || st.s === "up") {
        b.textContent = ghLabel(st, b.dataset.c); b.dataset.st = st.s;
        b.className = `btn btn-ghost btn-xs vd-gh vd-gh-${st.s}${b.dataset.c ? " vd-dlc" : ""}`;
        if (prev === "up" && st.s === "done") ctx.toast(t("ghDone"), "ok");
        if ((prev === "up" || prev === "queued") && st.s === "err") ctx.toast(`${t("ghFail")} : ${st.m || ""}`, "err");
      }
    });
    if (!busy) { clearInterval(ghTimer); ghTimer = 0; }
  }, 1500);
}
function ghSend(y, title) {
  const st = ghState(y);
  if (st.s === "done") return ctx.toast(t("ghAlready"), "ok");
  if (st.s === "queued" || st.s === "up" || st.s === "srv") return;
  setNativeLang();
  if (ghMode() === "srv" && canSrv()) {
    ghSrv[y] = { at: Date.now(), st: "wait", t: title || "" }; srvSave();
    try { GH().ghServer(y, title || "", prefLangs().join(",")); } catch { delete ghSrv[y]; srvSave(); return; }
    ctx.toast(t("ghSrvStarted"), "ok"); refresh(); ghPoll();
    return;
  }
  try { window.AndroidVideo.ghUp(y, title || "", "lang:" + prefLangs().join(",")); } catch { return; }
  ctx.toast(t("ghStarted"), "ok");
  setTimeout(() => { refresh(); ghWatch(); }, 400);
}
/** « Tout sur GitHub » : sur le site, revérifie d'abord le dépôt (vidéos déjà sauvegardées et envois en cours),
 *  n'envoie que ce qui manque, puis réactualise l'affichage. */
async function plGhAll(r, btn) {
  if (GH() && GH().web) {
    if (btn) { btn.disabled = true; btn.textContent = `☁ ${t("ghCheck")}…`; }
    try { await GH().ghList(); await GH().ghRuns(); } catch { /* */ }
    if (btn && btn.isConnected) btn.disabled = false;
    refresh();
  }
  const todo = (r.v.it || []).filter(x => !["done", "up", "queued", "srv"].includes(ghState(x.y).s));
  if (!todo.length) { refresh(); return ctx.toast(t("ghAlready"), "ok"); }
  if (!confirm(t("plGhQ").replace("{n}", todo.length))) return;
  setNativeLang();
  if (ghMode() === "srv" && canSrv()) {
    // par GitHub : un lancement toutes les 2 s (le dépôt traite les vidéos en parallèle)
    todo.forEach((x, k) => { ghSrv[x.y] = { at: Date.now(), st: "wait", t: x.t || "" }; setTimeout(() => { try { GH().ghServer(x.y, x.t || "", prefLangs().join(",")); } catch { /* */ } }, k * 2000); });
    srvSave(); ctx.toast(t("ghSrvStarted"), "ok"); plOpen.add(r.v.i); refresh(); return ghPoll();
  }
  for (const x of todo) { try { window.AndroidVideo.ghUp(x.y, x.t || "", "lang:" + prefLangs().join(",")); } catch { /* */ } }
  ctx.toast(t("ghStarted"), "ok"); plOpen.add(r.v.i);
  return setTimeout(() => { refresh(); ghWatch(); dlWatch(); }, 400);
}
function ghListDone(json) {
  let r = null; try { r = JSON.parse(json); } catch { /* */ }
  if (!r || !r.ok) return;
  ghIds = new Set(r.ids || []); ghSave();
  let n = 0;
  for (const y of Object.keys(ghSrv)) if (ghIds.has(y)) { delete ghSrv[y]; n++; }
  if (n) { srvSave(); ctx.toast(t("ghDone"), "ok"); }
  refresh();
}
function ghSrvDone(y, json) {
  let r = null; try { r = JSON.parse(json); } catch { /* */ }
  if (r && r.ok) return;
  ghSrv[y] = { at: Date.now(), st: "err", m: (r && r.m) || "" }; srvSave();
  ctx.toast(`${t("ghFail")} : ${(r && r.m) || ""}`, "err"); refresh();
}
/** Réglages > Vidéos : dépôt privé et jeton (gardés sur cet appareil seulement). */
export function ghSettingsHtml() {
  if (!canGh()) return "";
  const c = ghConf(), fr = !(ctx && ctx.getLang && ctx.getLang() === "en");
  return `<div class="vd-ghset"><h4 class="mono">☁ ${esc(t("ghTitle"))}</h4>
    <p class="muted small">${esc(t("ghHelp"))}</p>
    <ol class="muted small vd-ghsteps"><li>${esc(t("ghStep1"))}</li><li>${esc(t("ghStep2"))}</li><li>${esc(t("ghStep3"))}</li></ol>
    <div class="set-row"><span>${esc(t("ghRepo"))}</span><input type="text" id="vd-gh-repo" class="vd-q" style="max-width:300px" placeholder="HamzaBENAZOUZ/MyCertif-videos" value="${esc(c.repo || "")}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
    <div class="set-row"><span>${esc(t("ghToken"))}</span><input type="password" id="vd-gh-tok" class="vd-q" style="max-width:300px" placeholder="${esc(c.token ? t("ghTokSet") : "github_pat_…")}" autocomplete="off"></div>
    ${canSrv() && !GH().web ? `<div class="set-row"><span>${esc(t("ghModeL"))}</span><div class="seg" role="group">
      <button type="button" class="seg-btn" data-ghmode="srv" aria-pressed="${ghMode() === "srv"}">${esc(t("ghModeSrv"))}</button>
      <button type="button" class="seg-btn" data-ghmode="dev" aria-pressed="${ghMode() === "dev"}">${esc(t("ghModeDev"))}</button></div></div>
      <p class="muted small">${esc(t("ghModeHelp"))}</p>` : ""}
    <div class="vd-form-acts"><button type="button" class="btn btn-primary btn-sm" id="vd-gh-save">${esc(t("save"))}</button>
      ${c.token ? `<button type="button" class="btn btn-ghost btn-sm" id="vd-gh-forget">${esc(t("ghForget"))}</button>` : ""}
      <span class="mono small muted" id="vd-gh-st">${c.repo && c.token ? esc(fr ? "Configuré" : "Configured") : ""}</span></div>
    ${canLocal() ? `<div class="set-row"><span>💾 ${esc(fr ? "Dossier des copies sur ce PC" : "Folder for copies on this PC")}</span><span>${!hasPicker() ? `<span class="muted small">${esc(fr ? "stockage du navigateur" : "browser storage")}</span>` : ""}<button type="button" class="btn btn-ghost btn-xs" id="vd-loc-pick"${hasPicker() ? "" : " hidden"}>${esc(fr ? "Choisir" : "Choose")}</button>
      <button type="button" class="btn btn-ghost btn-xs" id="vd-loc-copy" title="${esc(fr ? "Copier l'emplacement du dossier des vidéos (à coller dans l'Explorateur ou VLC)" : "Copy the videos folder location (paste it in Explorer or VLC)")}">📋 ${esc(fr ? "Copier l'emplacement" : "Copy location")}</button>
      ${window.MyCertifDesk ? `<button type="button" class="btn btn-ghost btn-xs" id="vd-loc-open">📂 ${esc(fr ? "Ouvrir" : "Open")}</button>` : ""}
      ${window.MyCertifDesk && window.MyCertifDesk.openVideos ? `<button type="button" class="btn btn-ghost btn-xs" data-vd-openvids="1" title="MyCertif-data\\Vidéos">📂 ${esc(t("deskVids"))}</button>` : ""}
      <span class="mono small muted" id="vd-loc-st"></span></span></div>
      <p class="muted small">${esc(fr ? "Le bouton 💾 d'une vidéo sauvegardée sur GitHub la copie (avec ses sous-titres) dans ce dossier ; elle se lit ensuite sans réseau. Chrome ou Edge." : "The 💾 button of a video backed up on GitHub copies it (with subtitles) into this folder; it then plays without network. Chrome or Edge.")}</p>` : ""}</div>`;
}
export function ghSettingsBind(root) {
  const lp = root.querySelector("#vd-loc-pick");
  if (lp) {
    const st = root.querySelector("#vd-loc-st");
    const show = async h => { if (!st) return; st.textContent = h ? (await isOpfs(h) ? t("locStore") : (await locPath(h)) || h.name) : ""; };
    idb("readonly", x => x.get("dir")).then(show).catch(() => {});
    lp.addEventListener("click", async () => {
      let h;
      try { h = await pickDir(); }
      catch (e) {
        console.warn("MyCertif Choisir", e);
        if (e && e.name === "NotAllowedError" && hasOpfs()) { h = await opfsDir(); ctx.toast(t("locPolicy"), "warn"); }
        else {
          if (e && e.name === "NotAllowedError") return ctx.toast(t("locBlocked"), "err");
          if (!e || e.name !== "AbortError") ctx.toast(`${t("locErr")} : ${errTxt(e, t("locPickStep"))}`, "err");
          return;
        }
      }
      try { await idb("readwrite", x => x.put(h, "dir")); }
      catch (e) { ctx.toast(`${t("locErr")} : ${errTxt(e, "IndexedDB")}`, "err"); return; }
      lp.classList.remove("btn-primary"); show(h); if (!(await isOpfs(h))) ctx.toast(`${t("locChosen")} ${h.name}`, "ok"); locScan(h); refresh();
    });
  }
  const lc = root.querySelector("#vd-loc-copy");
  if (lc) lc.addEventListener("click", () => locCopyPath());
  const lo = root.querySelector("#vd-loc-open");
  if (lo) lo.addEventListener("click", async () => {
    const h = await idb("readonly", x => x.get("dir")).catch(() => null);
    const ok = h && h.queryPermission && await window.MyCertifDesk.openDir(h.name).catch(() => false);
    if (!ok) ctx.toast(t("locNoPath"), "err");
  });
  const sv = root.querySelector("#vd-gh-save"); if (!sv) return;
  const st = root.querySelector("#vd-gh-st");
  window.__vdGhTest = json => {
    let r = null; try { r = JSON.parse(json); } catch { /* */ }
    if (r && r.ok) { st.textContent = r.private ? t("ghTestOk") : t("ghTestPublic"); ctx.toast(st.textContent, r.private ? "ok" : "warn"); try { GH().ghList(); } catch { /* */ } }
    else { st.textContent = `${t("ghFail")} : ${(r && r.m) || ""}`; ctx.toast(st.textContent, "err"); }
  };
  sv.onclick = () => {
    const repo = root.querySelector("#vd-gh-repo").value.trim(), tok = root.querySelector("#vd-gh-tok").value.trim();
    try { GH().ghSet(repo, tok); } catch { return; }
    // appli Android : le compte reçoit aussi le dépôt et le jeton (la version web le fait dans son ghSet)
    if (!GH().web) { try { acctGhSave(repo, tok ? tok : (window.AndroidVideo.ghToken ? window.AndroidVideo.ghToken() : "")); } catch { /* */ } }
    root.querySelector("#vd-gh-tok").value = "";
    st.textContent = t("ghTesting");
    try { GH().ghTest(); } catch { /* */ }
  };
  root.querySelectorAll("[data-ghmode]").forEach(b => (b.onclick = () => {
    try { localStorage.setItem(GH_MODE, b.dataset.ghmode); } catch { /* */ }
    root.querySelectorAll("[data-ghmode]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  }));
  const fg = root.querySelector("#vd-gh-forget");
  if (fg) fg.onclick = () => { try { const r = ghConf().repo || ""; GH().ghSet(r, "-"); if (!GH().web) acctGhSave(r, ""); } catch { /* */ } st.textContent = t("ghForgot"); fg.remove(); };
}

/* ---------- playlists ---------- */
const plOpen = new Set(), plTried = new Set(), plPending = new Set();
const PLK = "mycertif-pl-last";
/** Vrai si l'appli Android sait lire le contenu d'une playlist (APK 3.71+). */
export const canPl = () => !!(window.AndroidVideo && window.AndroidVideo.playlist);
const durTxt = d => (d > 0 ? fmtTime(d) : "");
/** Dernière vidéo lue de la playlist (choisie ici ou atteinte par l'enchaînement du lecteur intégré) : index, ou -1. */
function plLast(v) {
  let o = {}; try { o = JSON.parse(localStorage.getItem(PLK)) || {}; } catch { /* */ }
  const r = o[v.p] || {}; let idx = Number.isInteger(r.i) ? r.i : -1;
  try {
    const q = window.AndroidVideo && window.AndroidVideo.queueLast ? JSON.parse(window.AndroidVideo.queueLast() || "null") : null;
    if (q && q.at > (r.at || 0)) { const k = (v.it || []).findIndex(x => x.y === q.y); if (k >= 0) idx = k; }
  } catch { /* */ }
  // avancement du compte (playlist regardée sur un autre appareil, la télé par ex.) plus récent que cet appareil
  try {
    const it = v.it || [], P = { ...load().p, ...progMem };
    let qAt = 0; try { const q = window.AndroidVideo && window.AndroidVideo.queueLast ? JSON.parse(window.AndroidVideo.queueLast() || "null") : null; qAt = (q && q.at) || 0; } catch { /* */ }
    let bk = -1, bAt = Math.max(r.at || 0, qAt);
    it.forEach((x, k) => { const o = P[x.y]; if (o && o.at > bAt) { bAt = o.at; bk = k; } });
    if (bk >= 0) idx = P[it[bk].y].f && bk < it.length - 1 ? bk + 1 : bk;
  } catch { /* */ }
  return Math.min(idx, (v.it || []).length - 1);
}
function plSetLast(v, i) {
  let o = {}; try { o = JSON.parse(localStorage.getItem(PLK)) || {}; } catch { /* */ }
  o[v.p] = { i, at: Date.now() };
  try { localStorage.setItem(PLK, JSON.stringify(o)); } catch { /* */ }
}
function plSync(p, quiet = false) {
  if (!canPl() || plPending.has(p)) return;
  plPending.add(p);
  try { window.AndroidVideo.playlist(p); } catch { plPending.delete(p); return; }
  if (!quiet) ctx.toast(t("plLoading"), "ok");
  document.querySelectorAll(`[data-vd-plsync]`).forEach(b => { if (b.dataset.p === p) b.classList.add("vd-spin"); });
}
function plDone(p, json) {
  plPending.delete(p);
  let r = null; try { r = JSON.parse(json); } catch { /* */ }
  if (!r || !r.ok) { ctx.toast(`${t("plFail")}${r && r.m ? " : " + r.m : ""}`, "err"); return refresh(); }
  S = load(); let hit = 0;
  for (const k in S.m) S.m[k] = S.m[k].map(v => {
    if (v.p !== p) return v;
    hit++;
    return cleanV({ ...v, t: v.t || r.t, by: r.by, n: r.n, it: r.it, u: Date.now() });
  });
  if (hit) { save(); ctx.toast(t("plOk").replace("{n}", (r.it || []).length), "ok"); }
  refresh();
}
const totDur = it => { const d = it.reduce((a, x) => a + (x.d || 0), 0); if (!d) return ""; const h = Math.floor(d / 3600), m = Math.round((d % 3600) / 60); return h ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`; };
function plHtml(key, v) {
  const it = v.it || [], n = it.length, last = plLast(v), name = v.t || `${t("pl")} · ${v.p}`, ref = `${esc(key)}|${esc(v.i)}`;
  const open = plOpen.has(v.i), cur = Math.max(0, last), dur = totDur(it);
  const nOff = canDl() ? it.filter(x => dlState(x.y).s === "done").length : 0;
  return `<div class="vd-item vd-pl${open ? " open" : ""}" data-vd-i="${esc(v.i)}">
    <div class="vd-plside">
      <div class="vd-frame"><button type="button" class="vd-thumb" data-vd-plplay="${ref}" aria-label="${esc(t("play"))} : ${esc(name)}">
        ${(it[cur] || v).y ? `<img src="https://i.ytimg.com/vi/${(it[cur] || v).y}/hqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}
        <span class="vd-playico" aria-hidden="true">▶</span>
        <span class="vd-plbadge mono">☰ ${n ? esc(t("plN").replace("{n}", n)) : esc(t("pl"))}${dur ? `<br>${esc(dur)}` : ""}</span></button></div>
      <div class="vd-info">
        <strong class="vd-name">${esc(name)}</strong>
        <span class="mono small muted">${esc(t("pl"))}${v.by ? " · " + esc(v.by) : ""}${n ? " · " + esc(t("plN").replace("{n}", n)) : ""}${dur ? " · " + esc(dur) : ""}${nOff ? ` · ✓ ${nOff} ${esc(t("dlOk").toLowerCase())}` : ""}</span>
        ${n && last >= 0 ? `<div class="vd-plprog"><span class="bar"><span style="width:${Math.round(((last + 1) / n) * 100)}%"></span></span>
          <span class="mono small muted">${esc(t("plAt").replace("{i}", last + 1).replace("{n}", n))} · ${esc(it[last].t || "")}</span></div>` : ""}
        ${!n && !canPl() ? `<span class="small muted">${esc(t("plWait"))}</span>` : ""}
        <div class="vd-acts">
          <button type="button" class="btn btn-primary btn-sm" data-vd-plplay="${ref}">${!window.AndroidVideo && it[cur] && cloudHas(it[cur].y) ? (locHas(it[cur].y) ? "💾" : "☁") : "▶"} ${esc(last > 0 ? t("plResume").replace("{n}", `${last + 1}/${n}`) : t("plPlay"))}</button>
          ${n ? `<button type="button" class="btn btn-ghost btn-xs vd-pltog${open ? " on" : ""}" data-vd-pllist="${ref}" aria-expanded="${open}">☰ ${esc(t("plList"))}</button>` : ""}
          ${canDl() && n ? `<button type="button" class="btn btn-ghost btn-xs" data-vd-pldl="${ref}">⬇ ${esc(t("plDl"))}</button>` : ""}
          ${nOff && window.AndroidVideo && window.AndroidVideo.dlSyncVoices ? `<button type="button" class="btn btn-ghost btn-xs" data-vd-offsync="${esc(it.filter(x => dlState(x.y).s === "done").map(x => x.y).join(","))}" title="${esc(t("offSyncTip"))}">🔊 ${esc(t("offSync"))}</button>` : ""}
          ${canLocal() && ghOn() && it.some(x => ghIds.has(x.y) && !locHas(x.y)) ? `<button type="button" class="btn btn-ghost btn-xs" data-vd-plloc="${ref}">💾 ${esc(t("plLoc"))}</button>` : ""}
          ${canLocal() && (ghOn() || it.some(x => locHas(x.y))) ? locWhereBtn() : ""}
          ${!window.AndroidVideo && ghOn() && it.some(x => ghIds.has(x.y)) ? `<button type="button" class="btn btn-ghost btn-xs" data-vd-plmkv="${ref}" title="${esc(t("plMkvTip"))}">⬇ ${esc(t("plMkv"))}</button>` : ""}
          ${window.MyCertifDesk && window.MyCertifDesk.openVideos ? `<button type="button" class="btn btn-ghost btn-xs" data-vd-openvids="1" title="MyCertif-data\\Vidéos">📂 ${esc(t("deskVids"))}</button>` : ""}
          ${(ghOn() || ghSetupNeeded()) && n ? `<button type="button" class="btn btn-ghost btn-xs" ${ghOn() ? `data-vd-plgh="${ref}"` : 'data-vd-ghsetup="1"'}>☁ ${esc(t("plGh"))}</button>` : ""}
          ${canPl() ? `<button type="button" class="btn btn-ghost btn-xs${plPending.has(v.p) ? " vd-spin" : ""}" data-vd-plsync="${ref}" data-p="${esc(v.p)}" title="${esc(t("plSync"))}" aria-label="${esc(t("plSync"))}">↻</button>` : ""}
          <button type="button" class="btn btn-ghost btn-xs" data-vd-open="${ref}" title="${esc(openLabel())}" aria-label="${esc(openLabel())}">📲</button>${tvBtn(ref, true)}
          <button type="button" class="btn btn-ghost btn-xs" data-vd-share="${ref}" title="${esc(t("share"))}" aria-label="${esc(t("share"))}">↗</button>
          <button type="button" class="btn btn-ghost btn-xs" data-vd-edit="${ref}" title="${esc(t("edit"))}" aria-label="${esc(t("edit"))}">✎</button>
          <button type="button" class="btn btn-ghost btn-xs" data-vd-del="${ref}" title="${esc(t("del"))}" aria-label="${esc(t("del"))}">🗑</button>
        </div>
      </div>
    </div>
    ${n ? `<ol class="vd-pll">${it.map((x, k) => `<li class="vd-pli${k === last ? " on" : ""}">
      <button type="button" class="vd-plrow" data-vd-plitem="${ref}|${k}" aria-label="${esc(t("play"))} : ${esc(x.t)}">
        <span class="vd-pln mono">${k === last ? "▶" : k + 1}</span>
        <span class="vd-plth"><img src="https://i.ytimg.com/vi/${x.y}/mqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">${x.d ? `<span class="vd-pldur mono">${durTxt(x.d)}</span>` : ""}${progHtml(x.y, true)}</span>
        <span class="vd-plt">${esc(x.t || x.y)}${k === last ? `<span class="mono small vd-plnow">${esc(t("plNow"))}</span>` : ""}</span></button>
      ${canDl() ? dlBtnHtml(x.y, x.t, true) : ""}${ghBtnHtml(x.y, x.t, true)}${locBtnHtml(x.y, x.t, true)}</li>`).join("")}</ol>` : ""}
  </div>`;
}
/** Lecture d'une playlist : lecteur intégré qui enchaîne les vidéos (APK 3.71+), sinon comme une vidéo seule ; sur le site, lecteur YouTube. */
async function plPlay(btn, v, idx) {
  await freshProg();
  progPush();
  const it = v.it || [];
  if (idx == null) idx = Math.max(0, plLast(v));
  idx = Math.max(0, Math.min(idx, Math.max(0, it.length - 1)));
  if (it.length) plSetLast(v, idx);
  const cur = it[idx] ? { y: it[idx].y, s: 0, t: it[idx].t, l: v.p } : null;
  if (!cur && window.AndroidVideo) { if (canPl()) return plSync(v.p); return openApp(v); }
  const tap = videoTap(), off = cur && canDl() && (dlState(cur.y).s === "done" || navigator.onLine === false);
  if (cur && canNative() && (tap === "native" || off)) {
    try { if (window.AndroidVideo.playQueue) { window.AndroidVideo.playQueue(JSON.stringify(it.map(x => x.y)), JSON.stringify(it.map(x => x.t || "")), idx); return refresh(); } } catch { /* */ }
    try { window.AndroidVideo.playNative(cur.y, 0, cur.t || ""); return; } catch { /* */ }
  }
  if (cur && canPickApp() && tap === "app" && videoApp() !== "ask") return openApp(cur);
  if (cur) { try { if (window.AndroidVideo && window.AndroidVideo.play) { window.AndroidVideo.play(cur.y, 0, cur.t || ""); return; } } catch { /* */ } }
  // site : vidéo sauvegardée (copie sur ce PC ou dépôt GitHub) lue depuis la sauvegarde, puis la suivante
  if (cur && !window.AndroidVideo && cloudHas(cur.y)) {
    const side = (btn.closest(".vd-item") || document).querySelector(".vd-plside .vd-thumb, .vd-plside .vd-frame") || btn;
    webGhPlay(side, cur, () => { if (idx + 1 < it.length) { refresh(); const b2 = document.querySelector(`.vd-pl[data-vd-i="${CSS.escape(v.i)}"] [data-vd-plplay]`) || btn; plPlay(b2, v, idx + 1); } });
    return;
  }
  // site : lecteur YouTube qui enchaîne toute la playlist
  const st0 = cur ? startOf(cur) : 0;
  iframeIn(btn, `https://www.youtube-nocookie.com/embed/videoseries?list=${v.p}&index=${idx}&autoplay=1&rel=0&playsinline=1${YT_API()}${st0 ? `&start=${st0}` : ""}`, v.t, cur ? cur.y : "");
  const frame = (btn.closest(".vd-item") || document).querySelector(".vd-frame.on");
  if (frame && btn.closest(".vd-pll")) frame.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
function plDlAll(v) {
  const todo = (v.it || []).filter(x => dlState(x.y).s !== "done" && dlState(x.y).s !== "dl" && dlState(x.y).s !== "queued");
  if (!todo.length) return ctx.toast(t("plDlNone"), "ok");
  if (!confirm(t("plDlQ").replace("{n}", todo.length))) return;
  // voix et sous-titres en français et en anglais (voix d'origine si aucune des deux)
  setNativeLang();
  for (const x of todo) { try { if (window.AndroidVideo.dlStart2) window.AndroidVideo.dlStart2(x.y, x.t || "", "langs:" + dlLangs().join(","), JSON.stringify(["lang:" + dlLangs().join(",")])); else window.AndroidVideo.dlStart(x.y, x.t || ""); } catch { /* */ } }
  ctx.toast(t("dlStarted"), "ok");
  plOpen.add(v.i);
  setTimeout(() => { refresh(); dlWatch(); }, 400);
}

/* ---------- section « Vidéos de formation » (haut de l'onglet Projets) ---------- */
// formations fournies par app.js : [{ k, l, arch, logo }] ; clé des vidéos : « pj:<formation> »
const FF_KEY = "mycertif-vd-ff";
let showArch = false;
const formations = () => { try { return (ctx && ctx.formations && ctx.formations()) || []; } catch { return []; } };
const fArch = k => { const f = formations().find(x => x.k === k); return !!(f && f.arch); };
/** Place la section dans el (vide) et la remplit ; rappelée à chaque changement. */
export function mountFormationVideos(el) { if (!el) return; el.id = "vd-fsec"; el.classList.add("panel", "vd-fsec"); S = load(); fsecFill(el); }
function fsecFill(sec) {
  const F = formations(), cnt = f => (S.m["pj:" + f.k] || []).length;
  const act = F.filter(f => !f.arch && cnt(f)), arch = F.filter(f => f.arch && cnt(f));
  const nArch = arch.reduce((a, f) => a + cnt(f), 0);
  let ff = ""; try { ff = localStorage.getItem(FF_KEY) || ""; } catch { /* */ }
  const pool = showArch ? [...act, ...arch] : act;
  if (ff && !pool.some(f => f.k === ff)) ff = "";
  const shown = pool.filter(f => !ff || f.k === ff);
  const vis = act.flatMap(f => S.m["pj:" + f.k]), nP = vis.filter(v => v.p).length, nV = vis.length - nP;
  const adding = editing.get("pj") === "new";
  sec.innerHTML = `<div class="vd-fhead"><div><p class="mono kicker">&gt; videos --formation</p><h2>🎬 ${esc(t("fTitle"))}</h2>
      <p class="muted small">${esc(t("fSub").replace("{v}", nV).replace("{p}", nP))}</p></div>
      ${adding ? "" : `<button type="button" class="btn btn-primary btn-sm" data-vd-fadd>＋ ${esc(t("fAdd"))}</button>`}</div>
    ${adding ? formHtml("pj", null) : ""}
    ${pool.length > 1 ? `<div class="vd-chips" role="group">${[{ k: "", l: t("fAll"), n: pool.reduce((a, f) => a + cnt(f), 0) }, ...pool.map(f => ({ ...f, n: cnt(f) }))]
      .map(f => `<button type="button" class="seg-btn" data-vd-ff="${esc(f.k)}" aria-pressed="${f.k === ff}">${f.logo || ""}${esc(f.s || f.l)} <span class="muted">${f.n}</span></button>`).join("")}</div>` : ""}
    ${!act.length && !adding ? `<p class="muted">${esc(t("fNone"))}</p>` : ""}
    ${shown.map(f => `<div class="vd-fgroup${f.arch ? " vd-farch" : ""}"><h3 class="vd-fh">${f.logo || ""}<span>${esc(f.l)}</span> <span class="muted small">${cnt(f)}</span>${f.arch ? ` <span class="mono small muted">🗄️ ${esc(t("arch"))}</span>` : ""}</h3>
      ${videoSlot("pj:" + f.k, `${t("fTitle")} · ${f.l}`, "#/projets", true)}</div>`).join("")}
    ${nArch ? `<p><button type="button" class="btn btn-ghost btn-xs" data-vd-farch>🗄️ ${esc(showArch ? t("fArchHide") : t("fArchShow").replace("{n}", nArch))}</button></p>` : ""}`;
  if (adding) { const u = sec.querySelector("input[name=u]"); if (u && !u.value) u.focus(); }
}

/* ---------- page « Mes vidéos » (#/videos) ---------- */
/** Bloc « Hors ligne » de #/videos : copies téléchargées sur cet appareil (lecture, suppression). */
const OFF_OPEN = "mycertif-vd-offopen";
function offHtml() {
  if (!canDl()) return "";
  const list = dlList();
  if (!list.length) return "";
  const mb = list.reduce((a, x) => a + (x.mb || 0), 0);
  let open = false; try { open = localStorage.getItem(OFF_OPEN) === "1"; } catch { /* */ }
  const sync = window.AndroidVideo && window.AndroidVideo.dlSyncVoices;
  return `<details class="panel vd-group vd-off" data-hay="${esc(list.map(x => x.t).join(" ").toLowerCase())}"${open ? " open" : ""}>
    <summary class="cy-h vd-offsum"><h2 class="cy-h">⬇ ${esc(t("offTitle"))} <span class="muted small">${list.length} · ${Math.round(mb)} ${esc(t("mb"))}</span></h2><span class="vd-offchev" aria-hidden="true">▾</span></summary>
    ${sync ? `<p class="vd-offsync"><button type="button" class="btn btn-ghost btn-xs" data-vd-offsync="1" title="${esc(t("offSyncTip"))}">🔊 ${esc(t("offSync"))}</button></p>` : ""}
    <ul class="vd-offl">${list.map(x => `<li><button type="button" class="btn btn-ghost btn-xs" data-vd-offplay="${esc(x.id)}" data-t="${esc(x.t || "")}">▶</button>
      <span class="vd-offt">${esc(x.t || x.id)}</span><span class="mono small muted">${x.mb} ${esc(t("mb"))}${x.voices && x.voices.length > 1 ? ` · 🔊 ${x.voices.length}` : ""}${x.subs ? ` · ${x.subs} ${esc(t("subs"))}` : ""}</span>
      ${saveBtnHtml(x.id, true, true)}<button type="button" class="btn btn-ghost btn-xs" data-vd-offdel="${esc(x.id)}" title="${esc(t("del"))}" aria-label="${esc(t("del"))}">🗑</button></li>`).join("")}</ul></details>`;
}
/** Télé : vidéos commencées et pas finies, la plus récente d'abord (« Continuer à regarder »). */
export function tvContinueHtml(n = 6) {
  S = load();
  const P = { ...S.p, ...progMem }, where = new Map();
  const hid = k => k.startsWith("pj:") && fArch(k.slice(3));
  for (const k in S.m) if (!hid(k)) for (const v of S.m[k]) {
    if (!v.p && v.y && !where.has(v.y)) where.set(v.y, { a: `data-vd-play="${esc(k)}|${esc(v.i)}"`, t: v.t, l: (S.w[k] || {}).l });
    else if (v.p) (v.it || []).forEach((x, j) => { if (x.y && !where.has(x.y)) where.set(x.y, { a: `data-vd-plitem="${esc(k)}|${esc(v.i)}|${j}"`, t: x.t, l: v.t || (S.w[k] || {}).l }); });
  }
  const list = Object.entries(P).filter(([y, o]) => o && !o.f && o.s > 5 && where.has(y)).sort((a, b) => b[1].at - a[1].at).slice(0, n);
  return list.map(([y, o]) => { const w = where.get(y), pct = o.d ? Math.min(100, Math.round(o.s / o.d * 100)) : 0;
    return `<button type="button" class="tv-vd" ${w.a}><span class="tv-vd-img"><img src="https://i.ytimg.com/vi/${esc(y)}/mqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"><span class="vd-playico" aria-hidden="true">▶</span>
      <span class="vd-pg"><i style="width:${pct}%"></i></span></span><strong>${esc(w.t || "YouTube · " + y)}</strong><span class="muted small">${esc(w.l || "")} · ${fmtTime(o.s)}</span></button>`; }).join("");
}
export function renderVideos(el) {
  S = load();
  const hid = k => k.startsWith("pj:") && fArch(k.slice(3));   // formations archivées : leurs vidéos le sont aussi
  const keys = Object.keys(S.m).filter(k => k !== "lib" && !hid(k));
  const total = Object.entries(S.m).filter(([k]) => !hid(k)).reduce((a, [, x]) => a + x.length, 0);
  el.innerHTML = `<section class="panel cy-hero vd-lib-head">
      <p class="mono kicker">&gt; index=videos | table titre, emplacement</p>
      <h1>🎬 ${esc(t("libTitle"))}</h1>
      <p class="muted">${esc(t("libSub"))} ${total} ${esc(t("n"))}.</p>
      <p class="muted small">${esc(t("hint"))}</p>
      ${total > 3 ? `<input type="search" id="vd-q" class="vd-q" placeholder="${esc(t("search"))}">` : ""}
    </section>
    ${offHtml()}
    ${keys.length ? "" : `<p class="panel muted">${esc(t("libNone"))}</p>`}
    ${keys.map(k => { const w = S.w[k] || {}, hay = [w.l, ...(S.m[k] || []).map(v => v.t)].join(" ").toLowerCase();
      return `<section class="panel vd-group" data-hay="${esc(hay)}"><div class="vd-ghead"><h2 class="cy-h">${esc(w.l || k)}</h2>${w.h ? `<a class="btn btn-ghost btn-xs" href="${esc(w.h)}">${esc(t("goto"))} →</a>` : ""}</div>
        ${videoSlot(k, w.l, w.h)}</section>`; }).join("")}
    <section class="panel vd-group" data-hay="${esc((S.m.lib || []).map(v => v.t).join(" ").toLowerCase())}"><h2 class="cy-h">${esc(t("free"))}</h2>${videoSlot("lib", t("free"), "#/videos")}</section>`;
  const q = el.querySelector("#vd-q");
  if (q) q.addEventListener("input", () => { const s = q.value.trim().toLowerCase(); el.querySelectorAll(".vd-group").forEach(g => { g.hidden = !!s && !g.dataset.hay.includes(s); }); });
  scan();
}

/* ---------- démarrage ---------- */
function scan() { const sl = document.querySelectorAll(".vd-slot:not([data-vd-on])"); if (!sl.length) return; S = load(); sl.forEach(fill); }
let scheduled = false;
export function initVideos(c) {
  ctx = c;
  // MyCertif pour Windows : les vidéos téléchargées vont dans MyCertif-data\Vidéos (prévenu à la fin de chaque fichier)
  try { if (window.MyCertifDesk && window.MyCertifDesk.onDownload) window.MyCertifDesk.onDownload(d => ctx.toast(d.state === "completed" ? t("deskDlOk").replace("{p}", d.path) : `${t("mkvErr")} : ${d.name} (${d.state})`, d.state === "completed" ? "ok" : "err")); } catch { /* */ }
  document.addEventListener("toggle", e => { const d = e.target; if (d && d.classList && d.classList.contains("vd-off")) { try { localStorage.setItem(OFF_OPEN, d.open ? "1" : "0"); } catch { /* */ } } }, true);
  // compte rendu de l'appli Android après « Ouvrir dans … »
  window.__vdOpened = (pk, how) => { try { localStorage.setItem("mycertif-video-last", JSON.stringify({ pk, how, at: Date.now() })); } catch { /* */ } if (how === "chooser" && pk) ctx.toast((ctx.getLang && ctx.getLang() === "en" ? "App not found on this device: " : "Appli introuvable sur cet appareil : ") + pk + (ctx.getLang && ctx.getLang() === "en" ? ". Pick it in Settings > Videos." : ". Choisis-la dans Paramètres > Vidéos."), "err"); };
  document.addEventListener("click", onClick, true);
  // retour du lecteur (téléchargement lancé depuis son bouton ⬇) : état des boutons « Hors ligne » à jour
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && canDl() && document.querySelector("[data-vd-dl]")) refresh(); });
  window.__vdPl = plDone;
  // avancement de lecture : lecteur YouTube du site, retour du lecteur Android, envoi avant fermeture
  window.addEventListener("message", ytMsg);
  window.__vdProg = progFromApp;
  progMigrate();
  setTimeout(progFromApp, 1500);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") progFlush(); else { progFromApp(); progFromTv(); } });
  setTimeout(progFromTv, 4000);
  window.addEventListener("pagehide", progFlush);
  window.__vdDlOpt = dlOptDone;
  window.__vdGhList = ghListDone;
  window.__vdGhRuns = ghRunsDone;
  window.__vdGhSrv = ghSrvDone;
  ghPoll(true);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && Object.keys(ghSrv).length) ghPoll(true); });
  if (ghOn()) { try { GH().ghList(); if (canDevUp()) GH().ghRuns(); } catch { /* */ } }
  // le compte se synchronise après l'ouverture : on reprend alors le dépôt et le jeton qu'il contient
  let ghWas = ghOn();
  [3000, 8000, 20000].forEach(d => setTimeout(() => { ghAcctDone = 0; const on = ghOn(); if (on && !ghWas) { ghWas = true; try { GH().ghList(); if (canDevUp()) GH().ghRuns(); } catch { /* */ } } }, d));
  // hors ligne : la synchro des voix et sous-titres ne part plus toute seule à l'ouverture (batterie),
  // seulement avec le bouton « Synchroniser les voix »
  setNativeLang();
  document.addEventListener("input", e => {
    const u = e.target; if (!u || u.name !== "u" || !u.form || !u.form.dataset.vdForm) return;
    const p = parseLink(u.value), k = u.form.querySelector(".vd-kind"), st = u.form.querySelector(".vd-start");
    if (k) k.hidden = !(p && p.p && p.y);
    const pl = p && p.p && (!p.y || !u.form.k || u.form.k.value !== "v");
    if (st) st.hidden = !!pl;
  }, true);
  document.addEventListener("change", e => { const r = e.target; if (r && r.name === "k" && r.form && r.form.dataset.vdForm) { const st = r.form.querySelector(".vd-start"); if (st) st.hidden = r.value !== "v"; } }, true);
  document.addEventListener("submit", e => { const f = e.target.closest && e.target.closest("form[data-vd-form]"); if (f) { e.preventDefault(); submit(f); } }, true);
  new MutationObserver(() => { if (scheduled) return; scheduled = true; queueMicrotask(() => { scheduled = false; scan(); }); })
    .observe(document.body, { childList: true, subtree: true });
  scan();
}
export const _test = { parseYt, parseTime, fmtTime };
