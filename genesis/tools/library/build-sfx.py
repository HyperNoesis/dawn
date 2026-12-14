#!/usr/bin/env python3
"""Packs the wyzowl/sfx-kit sound effects (CC0 1.0, https://github.com/wyzowl/sfx-kit) for the editor:
48 kHz 24-bit WAV -> 128 kbps MP3 (plays everywhere), plus a small manifest the editor loads on demand.
Usage: build-sfx.py /path/to/sfx-kit   (writes assets/library/sfx/*.mp3 and assets/library/sfx.json)"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
src = sys.argv[1]; root = os.path.join(os.path.dirname(__file__), '..', '..'); out = os.path.join(root, 'assets', 'library', 'sfx')
os.makedirs(out, exist_ok=True)
items = json.load(open(os.path.join(src, 'sounds.json')))['sounds']
CATS = {}
def enc(it):
    dst = os.path.join(out, it['id'] + '.mp3')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', os.path.join(src, it['file']), '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k', dst], check=True)
with ThreadPoolExecutor(4) as ex: list(ex.map(enc, items))
rows = []
for it in items:
    cat = it['category'].replace('-', ' ').capitalize(); CATS[cat] = CATS.get(cat, 0) + 1
    rows.append({'id': it['id'], 'n': it['name'], 'c': cat, 'd': round(it['duration'], 2), 't': ' '.join(it.get('tags', [])), 's': round(it.get('sync', {}).get('at', 0), 3), 'u': '; '.join(it.get('use_for', [])[:3]), 'v': it.get('under_voiceover_db', None)})
json.dump({'license': 'CC0 1.0', 'source': 'https://github.com/wyzowl/sfx-kit', 'sounds': rows}, open(os.path.join(root, 'assets', 'library', 'sfx.json'), 'w'), separators=(',', ':'))
print(len(rows), 'sounds', CATS)
