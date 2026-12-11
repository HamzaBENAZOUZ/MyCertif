# MyCertif pour Windows (portable)

Un seul fichier `MyCertif-Portable.exe`, sans installation (PC ou clé USB).
Lien stable, toujours la dernière version :
https://github.com/HamzaBENAZOUZ/MyCertif/releases/download/windows/MyCertif-Portable.exe

- La fenêtre ouvre le site MyCertif (toujours à jour). Après un premier lancement avec Internet, le service worker
  et « Mode hors ligne complet » (Paramètres › Hors ligne) permettent de l'ouvrir sans réseau, connexion gardée 30 jours.
- Les données (session, copie hors ligne, cache) sont dans `MyCertif-data` à côté du .exe.
- Vidéos : 💾 « Sur ce PC » ; choisir un dossier qui contient déjà des copies les reprend sans retélécharger.
- Construit par `.github/workflows/windows-portable.yml` (Electron + electron-builder, cible portable).
