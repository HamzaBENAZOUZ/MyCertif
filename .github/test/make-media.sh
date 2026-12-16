#!/usr/bin/env bash
# Vidéo + voix + sous-titres auto de 16376 s (durée de « Complete video »), mêmes formats que la copie GitHub (DASH fMP4, TTML déroulant).
set -euo pipefail
D=$1; mkdir -p "$D"; T=16376
# 2 min d'image (compteur) répétées jusqu'à 4 h 33, copiées sans réencodage
ffmpeg -v error -f lavfi -i "testsrc=s=1280x720:r=30" -t 120 -c:v libx264 -preset ultrafast -profile:v main -pix_fmt yuv420p -g 168 -b:v 60k -an /tmp/clip.mp4
ffmpeg -v error -stream_loop -1 -i /tmp/clip.mp4 -t $T -c copy -movflags +dash+global_sidx -f mp4 "$D/video.mp4"
ffmpeg -v error -f lavfi -i "sine=frequency=330:sample_rate=44100" -t 120 -ac 2 -c:a aac -b:a 128k /tmp/clip.m4a
ffmpeg -v error -stream_loop -1 -i /tmp/clip.m4a -t $T -c copy -movflags +dash+global_sidx -f mp4 "$D/audio.m4a"
python3 - "$D/sub_0.ttml" $T <<'PY'
import sys
out, T = sys.argv[1], int(sys.argv[2])
def ts(s): return "%02d:%02d:%06.3f" % (s // 3600, s // 60 % 60, s % 60)
ps = []; t = 0.0; n = 0
while t < T - 5:
    ps.append('<p begin="%s" end="%s" style="s2">line %d spoken at %s about AWS</p>' % (ts(t), ts(t + 4.6), n, ts(t)))
    t += 2.19; n += 1
open(out, "w").write('<?xml version="1.0" encoding="utf-8" ?>\n<tt xml:lang="en" xmlns="http://www.w3.org/ns/ttml" xmlns:tts="http://www.w3.org/ns/ttml#styling" xmlns:ttp="http://www.w3.org/ns/ttml#parameter">\n<head><styling><style xml:id="s2" tts:color="white"/></styling></head>\n<body><div>\n' + "\n".join(ps) + "\n</div></body></tt>\n")
print(n, "cues")
PY
cat > "$D/meta.json" <<J
{"id":"TESTVIDEO01","title":"Complete video","duration":$T,"video":"video.mp4","vmime":"video/mp4","height":720,"audio":"audio.m4a","amime":"audio/mp4","subs":[{"f":"sub_0.ttml","code":"en","name":"English","auto":true,"mime":"application/ttml+xml","spoken":true}],"spoken":"en","audios":[{"f":"audio.m4a","mime":"audio/mp4","lang":"en","l":"Anglais (originale)"}],"at":1796820851931,"vsync":"en,fr"}
J
