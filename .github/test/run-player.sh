#!/usr/bin/env bash
# Installe l'APK, copie la vidéo « hors ligne », ouvre le lecteur (début puis reprise à 3 h) et garde journaux + captures.
set -x
M=$1; O=$2; mkdir -p "$O"
P=com.hamzabenazouz.splunk; ID=TESTVIDEO01
APK=$(ls android/app/build/outputs/apk/debug/*.apk | head -1)
adb root; sleep 3; adb wait-for-device
adb install -r -g "$APK"
adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 8; adb shell am force-stop $P
DIR=/sdcard/Android/data/$P/files/offline/$ID
adb shell mkdir -p $DIR
for f in video.mp4 audio.m4a sub_0.ttml meta.json; do adb push "$M/$f" $DIR/$f >/dev/null; done
adb shell ls -la $DIR
adb shell chown -R $(adb shell stat -c %u /sdcard/Android/data/$P/files | tr -d '\r'):ext_data_rw $DIR 2>/dev/null
run() { # nom, extras
  adb logcat -c; adb logcat -b crash -c
  adb shell am start -W -n $P/.PlayerActivity --es id $ID --es title "Complete video" $2
  for s in 5 15 40 70; do sleep $(( s - ${last:-0} )); last=$s
    adb exec-out screencap -p > "$O/$1-$s.png"
    echo "$1 t=$s pid=$(adb shell pidof $P | tr -d '\r') top=$(adb shell dumpsys activity activities | grep -m1 topResumedActivity | tr -d '\r')" | tee -a "$O/summary.txt"
  done; last=0
  adb logcat -d -v time > "$O/$1-logcat.txt"; adb logcat -b crash -d > "$O/$1-crash.txt"
  grep -E "FATAL|ANR in|OutOfMemory|MyCertifPlayer|ExoPlayerImpl|beginning of crash" "$O/$1-logcat.txt" | head -60 >> "$O/summary.txt"
  adb shell am force-stop $P; sleep 2
}
run start ""
run at3h "--ei start 10800"
adb shell dumpsys meminfo $P | head -5 >> "$O/summary.txt" || true
true
