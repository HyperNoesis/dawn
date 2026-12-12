# Editor Pro tests
1. Make media: run tools/make-test-media.sh. Older notes on the commands (ffmpeg, VP8 WebM + OGG) into /tmp/media (a.webm 640x360 4s, b.webm 360x640 3s, m.ogg 5s).
   ffmpeg -f lavfi -i testsrc2=size=640x360:rate=30:duration=4 -f lavfi -i sine=frequency=440:duration=4 -c:v libvpx -b:v 1M -c:a libvorbis a.webm
   ffmpeg -f lavfi -i mandelbrot=size=360x640:rate=30 -t 3 -f lavfi -i sine=frequency=660:duration=3 -c:v libvpx -b:v 1M -c:a libvorbis -shortest b.webm
   ffmpeg -f lavfi -i sine=frequency=220:duration=5 -c:a libvorbis m.ogg
2. Serve the genesis folder: python3 -m http.server 8765
3. node tests/editor_model.test.js ; node tests/editor_engine_smoke.test.js ; python3 tests/editor_e2e.py ; python3 tests/editor_freeze_e2e.py ; python3 tests/editor_clip_tools_e2e.py ; python3 tests/editor_cache_e2e.py ; python3 tests/editor_multi_e2e.py ; python3 tests/editor_keyframe_e2e.py ; python3 tests/editor_cutout_e2e.py ; node tests/editor_cutout.test.js
(Also needs a green-screen clip: ffmpeg -f lavfi -i "color=c=0x1fd04a:s=640x360:r=30:d=3,drawbox=x=220:y=100:w=200:h=160:color=red:t=fill" -c:v libvpx g.webm)
(Tests resolve paths relative to the repo, so they run from any checkout.)

Smart-edit fixture (silence gaps + action on the right side), for editor_smart_e2e.py:
   ffmpeg -f lavfi -i "color=c=0x101010:s=640x360:r=30:d=6,drawbox=x='440+60*sin(t*6)':y='80+40*cos(t*5)':w=120:h=140:color=white:t=fill" -f lavfi -i "sine=frequency=440:duration=6,volume='if(between(mod(t,3),0,1),1,0)':eval=frame" -c:v libvpx -b:v 1M -c:a libvorbis -shortest /tmp/media/sil.webm
Bundle tests: node tests/editor_bundle.test.js ; python3 tests/editor_bundle_e2e.py

Reversed-audio test media: ffmpeg -y -f lavfi -i testsrc2=size=640x360:rate=30:duration=2 -f lavfi -i sine=frequency=880:duration=1 -f lavfi -i anullsrc=r=44100:cl=mono:d=1 -filter_complex "[1][2]concat=n=2:v=0:a=1[a]" -map 0:v -map "[a]" -c:v libvpx -c:a libvorbis /tmp/media/loud_then_quiet.webm

W3 export cutout: python3 tests/editor_exportcutout_e2e.py ; node tests/editor_exportmatte.test.js
Steps 1.17 to 1.20: python3 tests/editor_s117_120_e2e.py [screenshot_dir]  (needs a server on :8765; uses /tmp/media/{a,b}.webm plus wm.png and stk.png, see tools/make-test-media.sh)
