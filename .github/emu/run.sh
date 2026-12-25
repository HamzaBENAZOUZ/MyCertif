#!/bin/bash
set -x
mkdir -p out
adb logcat -c
shot() { adb shell screencap -p /sdcard/s.png; adb pull /sdcard/s.png out/$1.png; adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb pull /sdcard/u.xml out/$1.xml; }
adb install -r .github/emu/old.apk > out/install-old.txt 2>&1
adb shell monkey -p com.hamzabenazouz.mycertif -c android.intent.category.LAUNCHER 1
sleep 30; shot old-30
adb shell am force-stop com.hamzabenazouz.mycertif
adb install -r .github/emu/new.apk > out/install-new.txt 2>&1
adb shell monkey -p com.hamzabenazouz.mycertif -c android.intent.category.LAUNCHER 1
sleep 30; shot new-30
sleep 20; shot new-50
adb logcat -d > out/logcat.txt
adb shell dumpsys package com.google.android.gms | grep -m2 versionName > out/gms.txt
true
