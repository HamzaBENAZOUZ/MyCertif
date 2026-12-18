# Appli Android MyCertif : licence et composants tiers

L'appli Android MyCertif (dossier `android/`) est distribuée sous **GPL-3.0** (texte complet : `LICENSE`),
parce qu'elle intègre du code et des bibliothèques sous GPL-3.0. Le code source correspondant à chaque APK
publié (`app/MyCertif.apk`) est ce dépôt, à la version du même numéro.

## Code repris
- **LibreTube** (https://github.com/libre-tube/LibreTube, via le fork https://github.com/HamzaBENAZOUZ/LibreTube), GPL-3.0 :
  `com/github/libretube/player/**` (lecture SABR), `com/github/libretube/api/poToken/**` (jeton PoToken),
  `com/github/libretube/util/NewPipeDownloaderImpl.kt`, `src/main/proto/**`, `assets/po_token.html`.
  Les fichiers `LibreTubeApp.kt`, `BuildConfig.kt`, `api/ExternalApi.kt`, `api/obj/*.kt`, `helpers/DisplayHelper.kt`,
  `ui/dialogs/ShareDialog.kt` sont des versions réduites ou adaptées pour MyCertif.

## Bibliothèques
- NewPipeExtractor, version de LibreTube (`com.github.libre-tube:NewPipeExtractor`), GPL-3.0
- AndroidX Media3 / ExoPlayer, AndroidX Core, Apache-2.0
- OkHttp, Apache-2.0 ; Protocol Buffers, BSD-3-Clause ; kotlinx.coroutines / kotlinx.serialization, Apache-2.0
- Apache Commons Compress, Apache-2.0 (lecture des archives .tar.bz2 de sherpa-onnx)
- Voix naturelles (téléchargées à la demande, hors APK) : moteur sherpa-onnx 1.13.8 (Apache-2.0, ONNX Runtime MIT), Supertonic 3 (code MIT, modèle OpenRAIL), voix Piper (licences dans le MODEL_CARD de chaque voix) ; extraits audio `assets/voices/*.mp3` générés avec ces voix
- supabase-js (MIT, `android/vendor/supabase-LICENSE`), pdf.js (Apache-2.0), JSZip (MIT), Bergamot (MPL-2.0)

## Construction
`.github/workflows/android-build.yml` : `android/prepare-assets.sh` copie le site dans les assets, puis
`gradle assembleRelease` produit un APK non signé (branche `ci-out`). La clé de signature n'est pas dans le dépôt.
