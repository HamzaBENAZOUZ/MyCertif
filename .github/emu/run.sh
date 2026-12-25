#!/bin/bash
set -x
mkdir -p out
P=com.hamzabenazouz.mycertif; A=$P/com.hamzabenazouz.splunk.MainActivity
shot() { adb shell screencap -p /sdcard/s.png; adb pull /sdcard/s.png out/$1.png; adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb pull /sdcard/u.xml out/$1.xml; adb shell dumpsys activity top | grep -m3 -E "ACTIVITY|mResumed" >> out/top.txt; }
adb install -r .github/emu/old.apk > out/install-old.txt 2>&1
adb shell am start -W -n $A > out/start-old.txt 2>&1
sleep 30; shot old-30
adb shell input keyevent KEYCODE_HOME; adb shell am force-stop $P
adb install -r .github/emu/new.apk > out/install-new.txt 2>&1
adb logcat -c
adb shell am start -W -n $A > out/start-new.txt 2>&1
sleep 30; shot new-up-30
adb logcat -d > out/logcat-up.txt
adb shell am force-stop $P; adb uninstall $P
adb install .github/emu/new.apk > out/install-fresh.txt 2>&1
adb logcat -c
adb shell am start -W -n $A > out/start-fresh.txt 2>&1
sleep 30; shot new-fresh-30
adb logcat -d > out/logcat-fresh.txt
true
