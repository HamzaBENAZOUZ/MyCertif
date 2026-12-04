#!/usr/bin/env bash
# Copie le site MyCertif (racine du dépôt) dans les assets de l'APK, comme l'ancien build.sh :
# jamais private/ ni js/config.js (servi depuis le site en ligne), + supabase-js.
set -euo pipefail
cd "$(dirname "$0")"
SITE=..
A=app/src/main/assets
rm -rf "$A/site" "$A/vendor"; mkdir -p "$A/site/js" "$A/site/css" "$A/site/assets" "$A/vendor"
cp "$SITE/index.html" "$A/site/"
cp "$SITE/css/style.css" "$A/site/css/"
for f in "$SITE"/js/*.js; do [ "$(basename "$f")" = config.js ] || cp "$f" "$A/site/js/"; done
mkdir -p "$A/site/vendor/pdfjs" "$A/site/vendor/jszip" "$A/site/vendor/bergamot/worker"
cp "$SITE"/vendor/pdfjs/pdf.min.mjs "$SITE"/vendor/pdfjs/pdf.worker.min.mjs "$A/site/vendor/pdfjs/"
cp "$SITE"/vendor/jszip/jszip.min.js "$A/site/vendor/jszip/"
cp "$SITE"/vendor/bergamot/translator.js "$A/site/vendor/bergamot/"
cp "$SITE"/vendor/bergamot/worker/translator-worker.js "$SITE"/vendor/bergamot/worker/bergamot-translator-worker.js "$SITE"/vendor/bergamot/worker/bergamot-translator-worker.wasm "$A/site/vendor/bergamot/worker/"
cp -r "$SITE/assets/." "$A/site/assets/"
cp "$SITE/vendor/supabase.js" "$A/vendor/"
echo "assets OK"
