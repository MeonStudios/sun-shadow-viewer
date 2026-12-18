#!/bin/sh
# Usage: tools/screenshot.sh [html] [out.png] [width] [height]
HTML=$(realpath "${1:-docs/index.html}"); OUT=${2:-/tmp/shot.png}
timeout 60 google-chrome --headless=new --no-sandbox --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader \
  --window-size=${3:-1400},${4:-900} --virtual-time-budget=4000 --screenshot="$OUT" "file://$HTML" >/dev/null 2>&1
echo "$OUT"
