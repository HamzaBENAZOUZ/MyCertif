#!/usr/bin/env bash
# Installe l'APK, copie la vidéo « hors ligne », ouvre le lecteur (début puis reprise à 3 h) et garde journaux + captures.
set -x
M=$1; O=$2; mkdir -p "$O"
P=com.hamzabenazouz.splunk; ID=TESTVIDEO01
APK=$(ls android/app/build/outputs/apk/debug/*.apk | head -1)
OLD=$(ls /tmp/old/android/app/build/outputs/apk/debug/*.apk 2>/dev/null | head -1)
adb root; sleep 3; adb wait-for-device
DIR=/sdcard/Android/data/$P/files/offline/$ID
setup() {
  adb install -r -g "$1"
  adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 8; adb shell am force-stop $P
  # écrit sous /data/media (sous FUSE), au nom de l'appli, comme un vrai téléchargement
  local R=/data/media/0/Android/data/$P/files/offline/$ID
  local U=$(adb shell stat -c %u /data/data/$P | tr -d '\r')
  adb shell mkdir -p $R
  for f in video.mp4 audio.m4a sub_0.ttml meta.json; do adb shell ls $R/$f >/dev/null 2>&1 || adb push "$M/$f" $R/$f >/dev/null; done
  adb shell chown -R $U:1078 /data/media/0/Android/data/$P/files; adb shell chmod -R u+rwX,g+rwX /data/media/0/Android/data/$P/files
  adb shell restorecon -R /data/media/0/Android/data/$P
  adb shell ls -laZ $R | tee -a "$O/summary.txt"
  adb shell run-as $P ls -la $DIR | tee -a "$O/summary.txt"
}
run() { # nom, extras
  adb logcat -c; adb logcat -b crash -c
  adb shell run-as $P rm -f shared_prefs/mycertif_progress.xml shared_prefs/mycertif_resume.xml
  adb shell am force-stop $P; sleep 1
  adb shell am start -W -n $P/.PlayerActivity --es id $ID --es title Complete_video $2
  for s in 5 15 40 70; do sleep $(( s - ${last:-0} )); last=$s
    adb exec-out screencap -p > "$O/$1-$s.png"
    echo "$1 t=$s pid=$(adb shell pidof $P | tr -d '\r') top=$(adb shell dumpsys activity activities | grep -m1 topResumedActivity | tr -d '\r')" | tee -a "$O/summary.txt"
  done; last=0
  adb shell input keyevent KEYCODE_HOME; sleep 3   # onPause : position enregistrée
  echo "$1 position: $(adb shell run-as $P cat shared_prefs/mycertif_progress.xml | grep -o 's&quot;:[0-9]*' | tr -d '\r')" | tee -a "$O/summary.txt"
  adb logcat -d -v time > "$O/$1-logcat.txt"; adb logcat -b crash -d > "$O/$1-crash.txt"
  grep -E "FATAL|ANR in|OutOfMemory|MyCertifPlayer|Skipped [0-9]+ frames|beginning of crash" "$O/$1-logcat.txt" | head -60 >> "$O/summary.txt"
  adb shell am force-stop $P; sleep 2
}
if [ -n "$OLD" ]; then setup "$OLD"; echo "### 4.11 (main)" >> "$O/summary.txt"; run old-start ""; run old-at3h "--ei start 10800"; fi
setup "$APK"; echo "### corrigée" >> "$O/summary.txt"
run start ""
run at3h "--ei start 10800"
run at4h20 "--ei start 15600"
# vidéo complète enregistrée dans Téléchargements/MyCertif (même code que le bouton 💾)
adb logcat -c
adb shell am start -W -n $P/.ExportTestActivity --es id $ID
for i in $(seq 1 90); do sleep 5; L=$(adb logcat -d -s MyCertifExportTest:I | tail -1); echo "$L"; echo "$L" | grep -q '"run"' || break; done
adb logcat -d -s MyCertifExportTest:I MyCertifExport:W AndroidRuntime:E | tail -20 >> "$O/summary.txt"
adb shell ls -la /sdcard/Download/MyCertif/ | tee -a "$O/summary.txt"
mkdir -p "$O/export"; adb pull /sdcard/Download/MyCertif/. "$O/export/" >/dev/null
for f in "$O"/export/*; do echo "== $f" >> "$O/summary.txt"; ffprobe -v error -show_entries format=duration:stream=codec_type,codec_name:stream_tags=language -of compact "$f" >> "$O/summary.txt" 2>&1; done
head -20 "$O"/export/*.srt >> "$O/summary.txt" 2>/dev/null
find "$O/export" -name '*.mp4' -size +50M -exec sh -c 'ffmpeg -v error -ss 10000 -i "$1" -frames:v 1 "$2/export-frame.png"; rm "$1"' _ {} "$O" \;
adb shell dumpsys meminfo $P | head -5 >> "$O/summary.txt" || true
true
