#!/usr/bin/env python3
"""Rebuilds assets/library/music (the built-in soundtrack library). Only CC0 / public-domain sources:
  - FreePD (CC0 1.0), from the mirror github.com/0lhi/FreePD
  - HoliznaCC0 and FreePD picks listed in the release manifest of github.com/OlegTestov/clipwright-music
AI-generated entries in that manifest are skipped. Needs ffmpeg and network access to GitHub.
Usage (from genesis/):  python3 tools/build-music-library.py
It also writes big.json, the list of Kevin MacLeod's catalogue (CC BY 4.0, credit required); "big" rebuilds only that.
To add a FreePD track, add its "Folder/Name" to FREEPD below and run again."""
import concurrent.futures as cf
import hashlib, json, os, re, subprocess, sys, tempfile, urllib.parse, urllib.request

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'library', 'music')
MANIFEST = 'https://github.com/OlegTestov/clipwright-music/releases/download/v2/manifest.json'
ASSET = 'https://github.com/OlegTestov/clipwright-music/releases/download/v2/'
RAW = 'https://raw.githubusercontent.com/0lhi/FreePD/stream/'

PICK_MOODS = {'upbeat-electronic': 'upbeat', 'minimal-tech': 'electronic', 'cinematic-pulse': 'cinematic',
              'lofi-chill': 'chill', 'playful': 'happy', 'sting': 'cinematic'}
FREEPD = {
    'upbeat': ['Upbeat/Advertime', 'Upbeat/And Just Like That', 'Upbeat/City Sunshine', 'Upbeat/Funshine', 'Upbeat/Inventing Flight',
               'Upbeat/Screen Saver', 'Scoring/City Run', 'Scoring/Funky Energy Loop'],
    'happy': ['Upbeat/Happy Whistling Ukulele', 'Upbeat/Ukulele Song', 'Upbeat/Still Pickin', 'Comedy/Going Bananas',
              'Comedy/Llama in Pajama', 'Comedy/Silly Boy', 'Comedy/Wakka Wakka', 'Comedy/Holiday Weasel'],
    'cinematic': ['Epic/Adventure', 'Epic/Adventures of Flying Jack', 'Epic/Battle Ready', 'Epic/Cornfield Chase', 'Epic/Heroic Adventure',
                  'Epic/Honor Bound', 'Epic/Kings Trailer', 'Epic/Lonely Mountain', 'Epic/New Hero in Town', 'Epic/Strength of the Titans'],
    'emotional': ['Romance/Lovely Piano Song', 'Romance/Nostalgic Piano', 'Romance/Romantic Inspiration', 'Romance/La Citadelle',
                  'Romance/Night in Venice', 'Romance/Shining Stars', "Romance/Landra's Dream", 'Romance/Lucky Break'],
    'chill': ['Upbeat/Be Chillin', 'Scoring/Travelers Notebook', 'Scoring/Slice of Life'],
    'world': ['World/Ambient Bongos', 'World/Be Jammin', 'World/Bollywood Groove', 'World/Nomadic Sunset', 'World/Sunny Rasta',
              'World/Shenzhen Nightlife', 'World/Bonfire'],
    'suspense': ['Horror/Horror Suspense', 'Horror/The Abyss', 'Horror/Hidden Truth', 'Horror/Footsteps in the Attic',
                 'Horror/Dawn of the Apocalypse'],
    'electronic': ['Electronic/Backbeat', 'Electronic/Beat One', 'Electronic/Fireworks', 'Electronic/Space Ambience'],
}


def get(url):
    with urllib.request.urlopen(url, timeout=120) as r:
        return r.read()


def slug(text):
    return re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')[:60]


def tidy(title):
    title = re.sub(r'\([^)]*\)\.?', ' ', title.replace('_', ' '))
    title = re.sub(r'\s*-?\s*mp3$', '', title, flags=re.I)
    return re.sub(r'\s+', ' ', title).strip(' .-')


def composer(path):
    """The composer named in the source file's own tags, if any."""
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format_tags=artist', '-of', 'csv=p=0', path],
                         capture_output=True, text=True).stdout.strip().strip('"')
    if not out or re.search(r'freepd|\.com|www\.|unknown', out, re.I) or len(out) > 60:
        return ''
    return out


def encode(job):
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, 'in.mp3')
        data = get(job['url'])
        if job.get('sha256') and hashlib.sha256(data).hexdigest() != job['sha256']:
            raise RuntimeError('checksum mismatch for ' + job['url'])
        open(src, 'wb').write(data)
        artist = job['artist'] or composer(src) or 'Public domain'
        name = job['id'] + '.mp3'
        out = os.path.join(OUT, name)
        # one loudness for the whole library, so switching tracks never jumps in volume
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-map', '0:a:0', '-map_metadata', '-1',
                        '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11', '-ar', '44100', '-ac', '2', '-b:a', '96k', out], check=True)
        dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out]))
        entry = {'id': job['id'], 'title': job['title'], 'artist': artist, 'mood': job['mood'],
                 'duration': round(dur, 1), 'file': name, 'source': job['source']}
        if job.get('bpm'):
            entry['bpm'] = round(job['bpm'])
        return entry


BIG_PACK = 'https://raw.githubusercontent.com/digitalforgeca/incompetech-royalty-free/master/pack.json'
# the ones people already know from videos, shown first
FAMILIAR = ['Monkeys Spinning Monkeys', 'Sneaky Snitch', 'Carefree', 'Fluffing a Duck', 'Wallpaper', 'Scheming Weasel faster', 'Investigations',
            'Local Forecast - Elevator', 'Itty Bitty 8 Bit', 'Pixel Peeker Polka - faster', 'Life of Riley', 'Cipher', 'Sneaky Adventure',
            'Hyperfun', 'Volatile Reaction', 'Run Amok', 'The Builder', 'Inspired', 'Wholesome', 'Touching Moments', 'Call to Adventure',
            'Impact Moderato', 'Lobby Time', 'Bossa Antigua', 'Dreamy Flashback', 'Quirky Dog', 'Amazing Plan', 'Thinking Music']
FEELS = {'upbeat': {'bouncy', 'driving', 'uplifting', 'grooving'}, 'cinematic': {'epic', 'action', 'intense'},
         'chill': {'relaxed', 'calming', 'calm'}, 'happy': {'bright', 'humorous'}, 'emotional': {'somber'},
         'suspense': {'dark', 'eerie', 'unnerving', 'suspenseful', 'mysterious'}}
INSTRUMENTS = {'electronic': ('synth', '808', '909'), 'world': ('djembe', 'conga', 'bongo', 'sitar', 'kora', 'shamisen', 'erhu', 'oud',
                                                              'tabla', 'marimba', 'kalimba', 'steel drum', 'pan flute', 'bagpipe', 'koto')}


def build_big():
    """Writes big.json: titles and facts only. The audio is downloaded by the app when a track is used (CC BY 4.0)."""
    rows = []
    for t in json.loads(get(BIG_PACK))['tracks']:
        name, title, seconds = t.get('filename') or '', (t.get('title') or '').strip(), t.get('duration_seconds') or 0
        if not title or not name.lower().endswith('.mp3') or '/' in name or seconds < 10:
            continue
        feels = [f.strip() for f in t.get('feel') or []]
        inst = (t.get('instruments') or '').strip()
        moods = [m for m, words in FEELS.items() if words & {f.lower() for f in feels}]
        moods += [m for m, words in INSTRUMENTS.items() if any(w in inst.lower() for w in words)]
        rows.append([title, '' if name == title + '.mp3' else name, int(seconds), int(t.get('bpm') or 0), ' '.join(moods),
                     ', '.join(feels) + ('; ' + inst if inst else '')])
    order = {title.lower(): i for i, title in enumerate(FAMILIAR)}
    rows.sort(key=lambda r: (order.get(r[0].lower(), len(order)), r[0].lower()))
    with open(os.path.join(OUT, 'big.json'), 'w') as fh:
        json.dump({'licence': 'CC-BY-4.0', 'artist': 'Kevin MacLeod', 'tracks': rows}, fh, separators=(',', ':'), ensure_ascii=False)
    print('big catalogue', len(rows), 'familiar found', sum(1 for r in rows if r[0].lower() in order), 'of', len(FAMILIAR))


def main():
    os.makedirs(OUT, exist_ok=True)
    jobs, seen = [], set()
    for t in json.loads(get(MANIFEST))['tracks']:
        if t.get('ai_generated') or t.get('licence') != 'CC0-1.0':
            continue
        title = tidy(t['title'])
        seen.add(slug(title))
        source = t.get('source') or t.get('provenance') or ''
        jobs.append({'id': 'gm-' + slug(title), 'title': title, 'artist': 'HoliznaCC0' if 'holiznacc0' in t['file'] else '',
                     'mood': PICK_MOODS.get(t['mood'], 'upbeat'), 'bpm': t.get('bpm'), 'url': ASSET + urllib.parse.quote(t['file']),
                     'sha256': t.get('sha256'), 'source': source})
    for mood, paths in FREEPD.items():
        for path in paths:
            title = path.split('/', 1)[1]
            if slug(title) in seen:
                continue
            seen.add(slug(title))
            jobs.append({'id': 'gm-' + slug(title), 'title': title, 'artist': '', 'mood': mood,
                         'url': RAW + urllib.parse.quote(path + '.mp3'), 'source': 'https://github.com/0lhi/FreePD'})
    done, failed = [], []
    with cf.ThreadPoolExecutor(6) as pool:
        futures = {pool.submit(encode, j): j for j in jobs}
        for f in cf.as_completed(futures):
            try:
                done.append(f.result())
            except Exception as e:  # noqa: BLE001 (report every failure, keep going)
                failed.append((futures[f]['title'], str(e)[:120]))
    done.sort(key=lambda e: (e['mood'], e['title']))
    with open(os.path.join(OUT, 'catalog.json'), 'w') as fh:
        json.dump({'licence': 'CC0-1.0', 'tracks': done}, fh, indent=0, separators=(',', ':'))
    print('tracks', len(done), 'failed', failed)


if 'big' in sys.argv[1:]:
    build_big()
else:
    main()
    build_big()
