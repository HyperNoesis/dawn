# Editor Pro tests
1. Make media: see commands below (ffmpeg, VP8 WebM + OGG) into /tmp/media (a.webm 640x360 4s, b.webm 360x640 3s, m.ogg 5s).
   ffmpeg -f lavfi -i testsrc2=size=640x360:rate=30:duration=4 -f lavfi -i sine=frequency=440:duration=4 -c:v libvpx -b:v 1M -c:a libvorbis a.webm
   ffmpeg -f lavfi -i mandelbrot=size=360x640:rate=30 -t 3 -f lavfi -i sine=frequency=660:duration=3 -c:v libvpx -b:v 1M -c:a libvorbis -shortest b.webm
   ffmpeg -f lavfi -i sine=frequency=220:duration=5 -c:a libvorbis m.ogg
2. Serve the genesis folder: python3 -m http.server 8765
3. node tests/editor_model.test.js ; node tests/editor_engine_smoke.test.js ; python3 tests/editor_e2e.py ; python3 tests/editor_freeze_e2e.py ; python3 tests/editor_clip_tools_e2e.py ; python3 tests/editor_cache_e2e.py ; python3 tests/editor_multi_e2e.py ; python3 tests/editor_keyframe_e2e.py ; python3 tests/editor_cutout_e2e.py ; node tests/editor_cutout.test.js
(Also needs a green-screen clip: ffmpeg -f lavfi -i "color=c=0x1fd04a:s=640x360:r=30:d=3,drawbox=x=220:y=100:w=200:h=160:color=red:t=fill" -c:v libvpx g.webm)
(Tests resolve paths relative to the repo, so they run from any checkout.)
