#!/bin/bash
# Detached driver: render flag + music quiz proofs on the VPS and cut
# web-optimized clips + posters. Survives SSH drops (run via nohup).
set -e
cd /root/quiz-kit
PROOFS=/var/www/mv/quiz/proofs
mkdir -p "$PROOFS"

render() { cp "$1" props.json; node render-vps.mjs; }

cut() { # $1 = name, $2 = trim seconds
  ffmpeg -y -hide_banner -loglevel error -i out.mp4 -t "$2" -vf scale=1280:720 \
    -c:v libx264 -crf 30 -preset veryfast -pix_fmt yuv420p -c:a aac -b:a 96k \
    -movflags +faststart "$PROOFS/$1_web.mp4"
  ffmpeg -y -hide_banner -loglevel error -ss 20 -i out.mp4 -frames:v 1 -q:v 4 "$PROOFS/$1.jpg"
  cp out.mp4 "$PROOFS/$1.mp4"
}

echo "STEP flag-render $(date -u +%T)"
render flag-props.json
cut flag 26
echo "STEP music-render $(date -u +%T)"
render music-props.json
cut music 30
echo "ALL_PROOFS_DONE $(date -u +%T)"
