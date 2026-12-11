#!/usr/bin/env bash
# Generate small, synthetic browser-test media under /tmp/media (or MEDIA_DIR).
# Requires ffmpeg with libvpx, libvorbis, and lavfi support. No user media is touched.
set -euo pipefail

OUT="${MEDIA_DIR:-/tmp/media}"
mkdir -p "$OUT"
command -v ffmpeg >/dev/null 2>&1 || { echo "ffmpeg is required to generate test media" >&2; exit 127; }

# Landscape and portrait clips plus standalone music, matching the Editor E2E fixtures.
ffmpeg -hide_banner -loglevel error -y \
  -f lavfi -i 'testsrc2=size=640x360:rate=30:duration=4' \
  -f lavfi -i 'sine=frequency=440:sample_rate=44100:duration=4' \
  -shortest -c:v libvpx -b:v 1M -c:a libvorbis "$OUT/a.webm"
ffmpeg -hide_banner -loglevel error -y \
  -f lavfi -i 'testsrc2=size=360x640:rate=30:duration=3' \
  -f lavfi -i 'sine=frequency=660:sample_rate=44100:duration=3' \
  -shortest -c:v libvpx -b:v 1M -c:a libvorbis "$OUT/b.webm"
ffmpeg -hide_banner -loglevel error -y \
  -f lavfi -i 'sine=frequency=220:sample_rate=44100:duration=5' \
  -c:a libvorbis "$OUT/m.ogg"

# Green background with a contrasting subject for chroma-key tests.
ffmpeg -hide_banner -loglevel error -y \
  -f lavfi -i 'color=c=0x1fd04a:s=640x360:r=30:d=3' \
  -vf 'drawbox=x=220:y=100:w=200:h=160:color=red:t=fill' \
  -an -c:v libvpx -b:v 1M "$OUT/g.webm"

# Short tone followed by digital silence, for the voice-changer echo-tail E2E test.
ffmpeg -hide_banner -loglevel error -y \
  -f lavfi -i 'testsrc2=size=640x360:rate=30:duration=3' \
  -f lavfi -i 'sine=frequency=440:sample_rate=44100:duration=0.5' \
  -f lavfi -i 'anullsrc=r=44100:cl=mono:d=2.5' \
  -filter_complex '[1:a][2:a]concat=n=2:v=0:a=1[a]' \
  -map 0:v -map '[a]' -shortest -c:v libvpx -b:v 1M -c:a libvorbis "$OUT/sil.webm"

# Deterministic moving-object/silence-gap fixture used by smart-edit coverage.
ffmpeg -hide_banner -loglevel error -y \
  -f lavfi -i "color=c=0x101010:s=640x360:r=30:d=6,drawbox=x='440+60*sin(t*6)':y='80+40*cos(t*5)':w=120:h=140:color=white:t=fill" \
  -f lavfi -i "sine=frequency=440:sample_rate=44100:duration=6,volume='if(between(t,1,2)+between(t,4,5),0,0.2)'" \
  -shortest -c:v libvpx -b:v 1M -c:a libvorbis "$OUT/smart.webm"

printf 'Generated synthetic test fixtures in %s:\n' "$OUT"
ls -lh "$OUT/a.webm" "$OUT/b.webm" "$OUT/m.ogg" "$OUT/g.webm" "$OUT/sil.webm" "$OUT/smart.webm"
