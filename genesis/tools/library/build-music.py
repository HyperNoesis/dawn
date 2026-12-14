#!/usr/bin/env python3
"""Packs a curated set of FreePD tracks (CC0 / public domain, https://freepd.com) for the editor.
Source files come from the CC0 mirror https://github.com/SoundSafari/CC0-1.0-Music (folder freepd.com).
Each track: first 100 s, 4 s fade-out when trimmed, levelled to about -18 LUFS, 72 kbps MP3.
Usage: build-music.py /path/to/CC0-1.0-Music/freepd.com   (writes assets/library/music/*.mp3 and assets/library/music.json)"""
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
src = sys.argv[1]; root = os.path.join(os.path.dirname(__file__), '..', '..'); out = os.path.join(root, 'assets', 'library', 'music'); os.makedirs(out, exist_ok=True)
CUT = 100
PICK = {
 'Cinematic': ['Epic Blockbuster 2', 'Emotional Blockbuster 2', 'Kings Trailer', 'Heroic Adventure', 'Strength of the Titans', 'Rulers of Our Lands', 'Video Game Blockbuster', 'Honor Bound', 'The Crown', 'Horizon Flare', 'Novus Initium', 'Apex'],
 'Emotional': ['Lovely Piano Song', 'Nostalgic Piano', 'Piano Magic Motive', 'Hopeful', 'Romantic Inspiration', 'Relaxing Ballad', 'Eye of Forgiveness', 'Journey of Hope', 'Finally See The Light', 'Landra\'s Dream', 'Infinite Peace'],
 'Chill': ['Be Chillin', 'Study and Relax', 'Meditating Beat', 'Kalimba Relaxation Music', 'Martini Sunset', 'Pina Colada', 'Nomadic Sunset', 'Sunday Dub', 'River Meditation', 'Night in Venice', 'Flutey Jazz', '3 am West End'],
 'Upbeat': ['Advertime', 'Funshine', 'Happy Whistling Ukulele', 'Ukulele Song', 'Celebration', 'Gotta Keep On Movin', 'Energizing', 'Elevate Inspirate', 'Inspiration', 'Hippety Hop', 'Spring Chicken', 'Slice of Life', 'Fireworks', 'And Here We Go'],
 'Electronic': ['Circuit', 'Beat One', 'Beat Thee', 'Blippy Trance', 'Funky Energy Loop', 'Drop Point', 'Groovin', 'Funkeriffic', 'Rush', 'Shenzhen Nightlife', 'Take the Ride', 'Downtown Boogie', 'Alternative Clock Dimension', 'Be Jammin'],
 'Dark': ['Abstract Anxiety', 'Horror Suspense', 'Horror Mytery', 'Evil Incoming', 'Mind Chaos', 'The Abyss', 'Fright Night Twist', 'Creepy Hallow', 'Cold Journey', 'Night Vigil'],
 'Ambient': ['Space Ambience', 'Alien Spaceship Atmosphere', 'Mothership', 'Aquatic City Vanished', 'Aquarium', 'The Lagoon', 'Forest Night', 'Ice and Snow', 'Icicles Melting', 'Infinite Wonder', 'Parhelion', 'Mysterious Lights'],
 'World and retro': ['Bollywood Groove', 'Breaking Bollywood', 'Cumbish', 'Sunny Rasta', 'Hillbilly Swing', 'Frogs Legs Rag', 'Village Tarantella', 'Land of Pirates', 'Dancing at the Inn'],
 'Classical': ['Brandenburg Concerto III, Allegro I', 'The Celebrated Minuet', 'A Waltz For Naseem', 'Isolation Waltz', 'Overture'],
 'Action': ['Action Strike', 'Spec Ops', 'Battle Ready', 'Guerilla Tactics', 'Night Attack', 'Hit n Smash', 'Uberpunch', 'Epic Boss Battle'],
 'Fun and quirky': ['Silly Boy', 'Going Bananas', 'Wakka Wakka', 'Managing Mischief', 'Improved Ice Cream Truck', 'Creepy Comedy'],
}
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
jobs = [(cat, t) for cat, ts in PICK.items() for t in ts]
for cat, t in jobs:
    assert os.path.exists(os.path.join(src, t + '.mp3')), 'missing ' + t
def dur(p): return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p], capture_output=True, text=True).stdout.strip())
def enc(job):
    cat, t = job; p = os.path.join(src, t + '.mp3'); full = dur(p); cut = min(full, CUT); fade = 4 if full > CUT + 1 else 0
    af = 'loudnorm=I=-18:TP=-1.5:LRA=11' + (',afade=t=out:st=%.2f:d=%d' % (cut - fade, fade) if fade else '')
    d = os.path.join(out, slug(t) + '.mp3')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-t', str(cut), '-i', p, '-vn', '-map_metadata', '-1', '-af', af, '-ar', '44100', '-ac', '2', '-c:a', 'libmp3lame', '-b:a', '72k', '-joint_stereo', '1', d], check=True)
    return {'id': slug(t), 'n': t, 'c': cat, 'd': round(dur(d), 1), 'full': round(full)}
with ThreadPoolExecutor(4) as ex: rows = list(ex.map(enc, jobs))
json.dump({'license': 'CC0 / public domain (FreePD)', 'source': 'https://freepd.com via https://github.com/SoundSafari/CC0-1.0-Music', 'tracks': rows}, open(os.path.join(root, 'assets', 'library', 'music.json'), 'w'), separators=(',', ':'))
print(len(rows), 'tracks', round(sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out)) / 1048576, 1), 'MB')
