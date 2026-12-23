#!/usr/bin/env bash
# Makes every media file the tests in tests/ expect, in /tmp/media (or $1). Needs ffmpeg.
set -euo pipefail
out="${1:-/tmp/media}"; mkdir -p "$out"; cd "$out"
ff() { ffmpeg -loglevel error -y "$@"; }
ff -f lavfi -i testsrc2=size=360x640:rate=30:duration=3 -f lavfi -i sine=frequency=550:duration=3 -c:v libvpx -b:v 1M -c:a libvorbis s.webm
V="-c:v libvpx -b:v 1M"; A="-c:a libvorbis"
ff -f lavfi -i testsrc2=size=640x360:rate=30:duration=4 -f lavfi -i sine=frequency=440:duration=4 $V $A a.webm
ff -f lavfi -i mandelbrot=size=360x640:rate=30 -t 3 -f lavfi -i sine=frequency=660:duration=3 $V $A -shortest b.webm
ff -f lavfi -i sine=frequency=220:duration=5 $A m.ogg
ff -f lavfi -i "color=c=0x1fd04a:s=640x360:r=30:d=3,drawbox=x=220:y=100:w=200:h=160:color=red:t=fill" -c:v libvpx g.webm
ff -f lavfi -i "color=c=0x101010:s=640x360:r=30:d=6,drawbox=x='440+60*sin(t*6)':y='80+40*cos(t*5)':w=120:h=140:color=white:t=fill" -f lavfi -i "sine=frequency=440:duration=6,volume='if(between(mod(t,3),0,1),1,0)':eval=frame" $V $A -shortest sil.webm
ff -f lavfi -i testsrc2=size=640x360:rate=30:duration=2 -f lavfi -i sine=frequency=880:duration=1 -f lavfi -i anullsrc=r=44100:cl=mono:d=1 -filter_complex "[1][2]concat=n=2:v=0:a=1[a]" -map 0:v -map "[a]" -c:v libvpx $A loud_then_quiet.webm
ff -f lavfi -i testsrc2=size=640x360:rate=30:duration=7 -f lavfi -i sine=frequency=440:duration=7 $V $A t.webm
ff -f lavfi -i testsrc2=size=640x360:rate=30:duration=5 -f lavfi -i sine=frequency=330:duration=5 $V $A t2.webm
# anim.gif: 0.4 s red, 0.4 s blue, looping
ff -f lavfi -i color=c=red:s=160x120:r=10:d=0.4 -f lavfi -i color=c=blue:s=160x120:r=10:d=0.4 -filter_complex "[0][1]concat=n=2:v=1:a=0,split[x][y];[x]palettegen[p];[y][p]paletteuse" -loop 0 anim.gif
# beat.ogg: a click every 0.5 s
ff -f lavfi -i "aevalsrc='if(lt(mod(t,0.5),0.03),0.9*sin(2*PI*1000*t),0)':s=48000:d=6" $A beat.ogg
# noisy.webm: tone for 2 s over a constant noise bed, then noise only
ff -f lavfi -i testsrc2=size=640x360:rate=30:duration=6 -f lavfi -i "aevalsrc='0.3*sin(2*PI*440*t)*lt(t,2)+0.004*(random(0)*2-1)':s=48000:d=6" $V $A noisy.webm
# big.webm: larger than 1080p, so the Editor builds a preview proxy
ff -f lavfi -i testsrc2=size=2560x1440:rate=30:duration=2 -f lavfi -i sine=frequency=440:duration=2 -c:v libvpx -b:v 4M -deadline realtime $A big.webm
echo "test media ready in $out"
# wm.png / stk.png: a magenta watermark and a cyan sticker
ff -f lavfi -i "color=c=0xff00ff:s=200x100" -frames:v 1 wm.png
ff -f lavfi -i "color=c=0x00ffff:s=120x120" -frames:v 1 stk.png
# subj.webm (step 3.16 tracking): an 80x80 test pattern moving over a still, blurred-noise picture.
# Centre of the pattern at time t on the 640x360 frame: x = 140 + 120 t, y = 180 + 40 sin(3 t).
ff -f lavfi -i "nullsrc=s=640x360:d=1,geq=random(1)*255:128:128,gblur=sigma=3,eq=contrast=2.5" -frames:v 1 -update 1 bgnoise.png
ff -loop 1 -framerate 30 -t 4 -i bgnoise.png -f lavfi -i testsrc2=size=80x80:rate=30 -filter_complex "[0][1]overlay=x='100+120*t':y='140+40*sin(t*3)':shortest=1,format=yuv420p" $V subj.webm

# Step 3.19: a public-domain astronaut photo (scikit-image) sliding right at 120 px/s on a 640x480 frame, for the face and tracking tests
python3 - <<'PY' && ffmpeg -v error -y -f lavfi -i "color=c=0x606870:s=640x480:r=30:d=4" -loop 1 -i astro_head.png -filter_complex "[1:v]scale=420:420[a];[0:v][a]overlay=x='20+120*t':y='30+20*sin(2*t)':shortest=1" -c:v libvpx -b:v 2M -pix_fmt yuv420p faceclip.webm || true
import os
from skimage import data
from PIL import Image
Image.fromarray(data.astronaut()).crop((90, 0, 360, 270)).save("astro_head.png")
PY
