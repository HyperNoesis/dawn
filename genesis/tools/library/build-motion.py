"""Genesis motion stickers: original vector (Lottie) animations, made here (licence: own).
Words are turned into outlines from the bundled OFL fonts, so no font is needed to play or export them.
Run from genesis/: python3 tools/library/build-motion.py   (needs fonttools and brotli)."""
import json, math, os, random
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen

OUT = 'assets/library/motion'
FR, DUR = 30, 60  # 2 s loop
INK, WHITE, GOLD = '#101014', '#FFFFFF', '#FFC83D'
RED, PINK, BLUE, GREEN, PURPLE, ORANGE, CYAN, LIME = '#FF3B30', '#FF2D78', '#2F7BFF', '#1FBF5B', '#8B3DFF', '#FF7A1A', '#14D9E6', '#C6F432'

FONTS = {}
def font(name):
    if name not in FONTS:
        FONTS[name] = TTFont(f'assets/textfonts/{name}.woff2')
    return FONTS[name]

class Contours(BasePen):
    def __init__(self, gs):
        super().__init__(gs); self.all = []; self.cur = None
    def _moveTo(self, p): self.cur = {'v': [p], 'i': [(0, 0)], 'o': [(0, 0)]}
    def _lineTo(self, p):
        self.cur['v'].append(p); self.cur['i'].append((0, 0)); self.cur['o'].append((0, 0))
    def _curveToOne(self, a, b, c):
        v = self.cur['v'][-1]
        self.cur['o'][-1] = (a[0] - v[0], a[1] - v[1])
        self.cur['v'].append(c); self.cur['i'].append((b[0] - c[0], b[1] - c[1])); self.cur['o'].append((0, 0))
    def _closePath(self):
        c = self.cur
        if c and len(c['v']) > 1 and c['v'][-1] == c['v'][0]:
            c['i'][0] = c['i'][-1]; [c[k].pop() for k in 'vio']
        if c: self.all.append(c)
        self.cur = None
    _endPath = _closePath

def rgb(h): return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1]
def st(v): return {'a': 0, 'k': v}
def fill(c): return {'ty': 'fl', 'c': st(rgb(c)), 'o': st(100), 'r': 1}
def stroke(c, w): return {'ty': 'st', 'c': st(rgb(c)), 'o': st(100), 'w': st(w), 'lc': 2, 'lj': 2}
def path(v, i=None, o=None, closed=True):
    z = [[0, 0]] * len(v)
    return {'ty': 'sh', 'ks': st({'c': closed, 'v': [list(map(lambda n: round(n, 2), p)) for p in v],
                                  'i': [list(map(lambda n: round(n, 2), p)) for p in (i or z)], 'o': [list(map(lambda n: round(n, 2), p)) for p in (o or z)]})}
def rect(w, h, r=0, x=0, y=0): return {'ty': 'rc', 'p': st([x, y]), 's': st([w, h]), 'r': st(r), 'd': 1}
def ellipse(w, h=None, x=0, y=0): return {'ty': 'el', 'p': st([x, y]), 's': st([w, h or w]), 'd': 1}
def star(points, outer, inner, x=0, y=0, rot=0):
    pts = []
    for k in range(points * 2):
        a = math.pi * k / points - math.pi / 2 + rot; r = outer if k % 2 == 0 else inner
        pts.append((x + r * math.cos(a), y + r * math.sin(a)))
    return path(pts)

def text(word, fname, size, x=0, y=0, maxw=None):
    f = font(fname); gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f['head'].unitsPerEm
    names = [cmap.get(ord(ch), '.notdef') for ch in word]
    width = sum(f['hmtx'][n][0] for n in names) * size / upm
    if maxw and width > maxw: size *= maxw / width; width = maxw
    k = size / upm
    cap = getattr(f['OS/2'], 'sCapHeight', 0) or upm * .7
    shapes, pen_x = [], x - width / 2
    for n in names:
        p = Contours(gs); gs[n].draw(p)
        for c in p.all:
            v = [(pen_x + px * k, y + cap * k / 2 - py * k) for px, py in c['v']]
            shapes.append(path(v, [(a * k, -b * k) for a, b in c['i']], [(a * k, -b * k) for a, b in c['o']]))
        pen_x += f['hmtx'][n][0] * k
    return shapes

def kf(frames):
    """[(frame, value)] -> animated property with a smooth ease."""
    out = []
    for n, (t, v) in enumerate(frames):
        k = {'t': t, 's': v if isinstance(v, list) else [v]}
        if n < len(frames) - 1: k['i'] = {'x': [.3], 'y': [1]}; k['o'] = {'x': [.6], 'y': [0]}
        out.append(k)
    return {'a': 1, 'k': out}

def tr(p=(0, 0), s=None, r=None, o=None):
    return {'ty': 'tr', 'p': p if isinstance(p, dict) else st(list(p)), 'a': st([0, 0]), 's': s or st([100, 100]), 'r': r or st(0), 'o': o or st(100)}
def group(items, **t):
    # Lottie paints the first item on top, so a list of groups (written bottom to top) is flipped here.
    if all(i.get('ty') == 'gr' for i in items): items = items[::-1]
    return {'ty': 'gr', 'it': items + [tr(**t)]}

def doc(groups, w, h):
    """groups are listed bottom to top; each becomes part of one centred layer."""
    return {'v': '5.7.0', 'fr': FR, 'ip': 0, 'op': DUR, 'w': w, 'h': h, 'assets': [], 'layers': [
        {'ddd': 0, 'ind': 1, 'ty': 4, 'nm': 'g', 'sr': 1, 'ip': 0, 'op': DUR, 'st': 0, 'bm': 0, 'ao': 0,
         'ks': {'o': st(100), 'r': st(0), 'p': st([w / 2, h / 2, 0]), 'a': st([0, 0, 0]), 's': st([100, 100, 100])},
         'shapes': list(reversed(groups))}]}

# ---------- motions ----------
def pop(delay=0): return kf([(0, [0, 0]), (delay, [0, 0]), (delay + 9, [112, 112]), (delay + 14, [100, 100]), (50, [100, 100]), (59, [0, 0])])
def pulse(): return kf([(0, [100, 100]), (15, [108, 108]), (30, [100, 100]), (45, [108, 108]), (59, [100, 100])])
def wobble(a=5): return kf([(0, -a), (15, a), (30, -a), (45, a), (59, -a)])
def bob(dx, dy): return kf([(0, [0, 0]), (15, [dx, dy]), (30, [0, 0]), (45, [dx, dy]), (59, [0, 0])])
def draw_on(a=0, b=26): return {'ty': 'tm', 's': st(0), 'e': kf([(0, 0), (a, 0), (b, 100), (59, 100)]), 'o': st(0), 'm': 1}

ITEMS = []
def add(cat, sid, name, d):
    ITEMS.append({'id': sid, 'n': name, 'c': cat}); json.dump(d, open(f'{OUT}/{sid}.json', 'w'), separators=(',', ':'))

def slug(s): return ''.join(c if c.isalnum() else '-' for c in s.lower()).strip('-')

def icon(kind, c, x, s=1):
    P = lambda pts: path([(x + a * s, b * s) for a, b in pts])
    if kind == 'play': return [P([(-16, -22), (22, 0), (-16, 22)]), fill(c)]
    if kind == 'plus': return [rect(40 * s, 10 * s, 5 * s, x), rect(10 * s, 40 * s, 5 * s, x), fill(c)]
    if kind == 'heart': return [path([(x, 22), (x - 26, -6), (x, -12), (x + 26, -6)], [(0, 0), (0, 16), (0, -16), (0, -22)], [(0, 0), (0, -22), (0, -16), (0, 16)]), fill(c)]
    if kind == 'bell': return [path([(x - 24, 14), (x - 16, -4), (x, -24), (x + 16, -4), (x + 24, 14)], [(0, 0), (0, 10), (-14, 0), (0, -14), (0, 0)], [(0, 0), (0, -14), (14, 0), (0, 10), (0, 0)]), ellipse(16, 12, x, 19), fill(c)]
    if kind == 'send': return [P([(-24, -20), (26, 0), (-24, 20), (-14, 0)]), fill(c)]
    if kind == 'chat': return [rect(52, 38, 14, x, -4), P([(-14, 12), (-2, 14), (-18, 26)]), fill(c)]
    if kind == 'save': return [P([(-18, -24), (18, -24), (18, 24), (0, 10), (-18, 24)]), fill(c)]
    if kind == 'link': return [rect(30, 18, 9, x - 11), rect(30, 18, 9, x + 11), stroke(c, 7)]
    if kind == 'up': return [P([(0, -24), (24, 4), (9, 4), (9, 24), (-9, 24), (-9, 4), (-24, 4)]), fill(c)]

# 1. social buttons
for label, ic, bg, fg in [('SUBSCRIBE', 'play', RED, WHITE), ('FOLLOW', 'plus', PINK, WHITE), ('LIKE', 'heart', WHITE, PINK), ('SHARE', 'send', BLUE, WHITE),
                          ('COMMENT', 'chat', PURPLE, WHITE), ('SAVE', 'save', GOLD, INK), ('LINK IN BIO', 'link', INK, WHITE), ('TURN ON ALERTS', 'bell', ORANGE, WHITE),
                          ('FOLLOW FOR MORE', 'plus', GREEN, WHITE), ('WATCH TILL THE END', 'play', INK, GOLD), ('SWIPE UP', 'up', WHITE, INK), ('PART 2', 'play', CYAN, INK)]:
    body = [group([rect(480, 112, 56, 6, 10), fill('#000000')], o=st(28)), group([rect(480, 112, 56), fill(bg)]),
            group(icon(ic, fg, -184)), group(text(label, 'poppins-latin-700', 46, 30, 0, 340) + [fill(fg)])]
    add('Social', slug(label), label.title(), doc([group(body, s=pop())], 540, 180))
    soft = [group([rect(480, 112, 22), stroke(bg if bg != INK else WHITE, 10)]), group([rect(454, 86, 14), fill(INK)], o=st(72)),
            group(icon(ic, bg if bg != INK else WHITE, -176)), group(text(label, 'bebas-neue-latin-400', 68, 30, 0, 330) + [fill(WHITE)])]
    add('Social', slug(label) + '-outline', label.title() + ', outline', doc([group(soft, s=pulse())], 540, 180))

# 2. word bursts
words = [('WOW', PINK), ('OMG', PURPLE), ('NEW', RED), ('SALE', RED), ('HOT', ORANGE), ('LOL', BLUE), ('YES', GREEN), ('NO', RED), ('WAIT', ORANGE), ('LOOK', PINK),
         ('FREE', GREEN), ('TIP', BLUE), ('POV', INK), ('BOOM', ORANGE), ('OMO!', PURPLE), ('E CHOKE', PINK), ('NO CAP', BLUE), ('WAHALA', RED), ('BEFORE', INK), ('AFTER', GREEN),
         ('DAY 1', PURPLE), ('THE END', INK)]
for n, (w, c) in enumerate(words):
    wordg = lambda col, size=124: [group(text(w, 'luckiest-guy-latin-400', size, 8, 10, 330) + [fill(INK)]),
                                   group(text(w, 'luckiest-guy-latin-400', size, 0, 0, 330) + [stroke(INK, 14)]),
                                   group(text(w, 'luckiest-guy-latin-400', size, 0, 0, 330) + [fill(col)])]
    if n % 2 == 0:
        parts = [group([star(14, 250, 196), fill(c)], r=kf([(0, 0), (59, 26)]), s=pop()), group([star(14, 214, 170), fill(GOLD if c != GOLD else WHITE)], r=kf([(0, 10), (59, -16)]), s=pop(2)),
                 group(wordg(WHITE), s=pop(4), r=wobble(4))]
    else:
        parts = [group([rect(440, 190, 40, 10, 12), fill(INK)], r=st(-4), s=pop()), group([rect(440, 190, 40), fill(c if c != INK else GOLD), stroke(WHITE, 10)], r=st(-4), s=pop()),
                 group(wordg(WHITE), r=st(-4), s=pop(4))]
    add('Words', 'word-' + slug(w), w, doc(parts, 540, 540))

# 3. arrows and marks
def arrow(c, rot=0, curve=False):
    if curve:
        line = [path([(-150, 90), (90, -30)], [(0, 0), (-150, -40)], [(20, -170), (0, 0)], closed=False), draw_on(), stroke(c, 30)]
        head = [path([(25, -55), (95, -28), (52, 33)], closed=False), stroke(c, 30)]
        return [group(line), group(head, s=kf([(0, [0, 0]), (22, [0, 0]), (30, [100, 100]), (59, [100, 100])]))]
    shaft = [(-150, -34), (20, -34), (20, -92), (150, 0), (20, 92), (20, 34), (-150, 34)]
    return [group([path(shaft), stroke(WHITE, 30)]), group([path(shaft), fill(c)])]
for cname, c in [('red', RED), ('gold', GOLD), ('white', WHITE), ('blue', BLUE), ('lime', LIME)]:
    for dname, rot, d in [('right', 0, (30, 0)), ('down', 90, (0, 30)), ('left', 180, (-30, 0)), ('up', -90, (0, -30))]:
        if cname in ('red', 'gold') or dname in ('right', 'down'):
            add('Arrows', f'arrow-{dname}-{cname}', f'Arrow {dname}, {cname}', doc([group([group(arrow(c), r=st(rot))], p=bob(*d))], 420, 420))
    add('Arrows', f'arrow-curve-{cname}', f'Curved arrow, {cname}', doc(arrow(c, curve=True), 420, 420))

def hand_circle(seed):
    r = random.Random(seed); v, i, o = [], [], []
    for k in range(10):
        a = -2.4 + k * math.pi / 4; rx, ry = 190 + r.uniform(-12, 12), 120 + r.uniform(-10, 10)
        t = (math.pi / 4) * .355
        v.append((rx * math.cos(a), ry * math.sin(a))); i.append((rx * math.sin(a) * t * 1.05, -ry * math.cos(a) * t * 1.05)); o.append((-rx * math.sin(a) * t * 1.05, ry * math.cos(a) * t * 1.05))
    return path(v, i, o, closed=False)
for n, (cname, c) in enumerate([('red', RED), ('gold', GOLD), ('white', WHITE), ('lime', LIME), ('pink', PINK)]):
    add('Marks', f'circle-{cname}', f'Draw a circle, {cname}', doc([group([hand_circle(n), draw_on(0, 28), stroke(c, 16)])], 460, 320))
    add('Marks', f'underline-{cname}', f'Scribble underline, {cname}', doc([group([path([(-200, 0), (190, -14), (-160, 22), (170, 20)], [(0, 0), (-120, -16), (110, -30), (-100, -18)], [(120, -26), (-120, 6), (110, -14), (0, 0)], closed=False), draw_on(0, 24), stroke(c, 18)])], 460, 120))
    add('Marks', f'box-{cname}', f'Highlight box, {cname}', doc([group([rect(420, 240, 18), draw_on(0, 30), stroke(c, 16)])], 460, 280))
def mark(pts, c, w=44): return [group([path(pts, closed=False), draw_on(2, 20), stroke(WHITE, w + 22)]), group([path(pts, closed=False), draw_on(2, 20), stroke(c, w)])]
add('Marks', 'check', 'Green tick', doc([group(mark([(-110, 10), (-30, 90), (120, -80)], GREEN), s=pulse())], 340, 300))
add('Marks', 'cross', 'Red cross', doc([group(mark([(-90, -90), (90, 90)], RED) + mark([(90, -90), (-90, 90)], RED), s=pulse())], 300, 300))
for sid, ch, c in [('question', '?', BLUE), ('exclaim', '!', RED), ('double-exclaim', '!!', ORANGE), ('hundred', '100', RED)]:
    add('Marks', sid, sid.replace('-', ' ').title(), doc([group([group(text(ch, 'luckiest-guy-latin-400', 250, maxw=340) + [stroke(WHITE, 30)]), group(text(ch, 'luckiest-guy-latin-400', 250, maxw=340) + [fill(c)])], r=wobble(8), s=pop())], 400, 320))
add('Marks', 'target', 'Spotlight rings', doc([group([ellipse(120), stroke(c, 14)], s=kf([(0, [20, 20]), (d, [20, 20]), (d + 34, [300, 300]), (59, [300, 300])]), o=kf([(0, 0), (d, 100), (d + 34, 0), (59, 0)])) for d, c in [(0, RED), (10, GOLD), (20, WHITE)]], 420, 420))

# 4. celebrate
PALETTE = [RED, GOLD, BLUE, GREEN, PINK, PURPLE, CYAN, ORANGE]
def burst(seed, colours, shape, count=26, gravity=60):
    r = random.Random(seed); out = []
    for k in range(count):
        a = 2 * math.pi * k / count + r.uniform(-.2, .2); d = r.uniform(130, 250)
        end = [d * math.cos(a), d * math.sin(a)]
        piece = {'confetti': rect(26, 14, 3), 'dots': ellipse(r.uniform(16, 34)), 'stars': star(5, 26, 11), 'hearts': path([(0, 18), (-22, -5), (0, -9), (22, -5)], [(0, 0), (0, 13), (0, -13), (0, -18)], [(0, 0), (0, -18), (0, -13), (0, 13)]), 'sparks': rect(44, 8, 4)}[shape]
        ang = math.degrees(a)
        out.append(group([piece, fill(colours[k % len(colours)])], p=kf([(0, [0, 0]), (22, end), (59, [end[0] * 1.08, end[1] + gravity])]),
                         r=st(ang) if shape == 'sparks' else kf([(0, 0), (59, r.uniform(-360, 360))]), s=kf([(0, [0, 0]), (8, [110, 110]), (40, [100, 100]), (59, [0, 0])])))
    return out
for sid, name, cols, shape, g in [('confetti', 'Confetti burst', PALETTE, 'confetti', 90), ('confetti-gold', 'Gold confetti', [GOLD, '#FFE9A6', '#C9962B'], 'confetti', 90),
                                  ('hearts', 'Heart burst', [RED, PINK, '#FF8FB1'], 'hearts', 20), ('stars', 'Star burst', [GOLD, WHITE, ORANGE], 'stars', 20),
                                  ('dots', 'Dot pop', PALETTE, 'dots', 10), ('sparks', 'Spark lines', [GOLD, WHITE], 'sparks', 0), ('sparks-neon', 'Neon sparks', [CYAN, PINK, LIME], 'sparks', 0)]:
    add('Celebrate', sid, name, doc(burst(len(sid) * 7, cols, shape, gravity=g), 600, 600))
def twinkle(c): return [group([star(4, 80, 16, x, y), fill(c)], s=kf([(0, [100, 100]), (15 + d, [35, 35]), (30 + d, [115, 115]), (59, [100, 100])])) for d, (x, y) in zip((0, 6, 12), [(0, 0), (0, 0), (0, 0)])][:1]
for cname, c in [('gold', GOLD), ('white', WHITE), ('cyan', CYAN)]:
    spots = [(-110, -80, 90), (100, -30, 120), (-30, 100, 70)]
    add('Celebrate', 'twinkle-' + cname, 'Twinkle, ' + cname, doc([group([group([star(4, sz, sz * .2), fill(c)])], p=(x, y), s=kf([(0, [20, 20]), (8 + n * 10, [110, 110]), (24 + n * 10, [20, 20]), (59, [20, 20])]), r=kf([(0, 0), (59, 45)])) for n, (x, y, sz) in enumerate(spots)], 420, 420))
for cname, c in [('gold', GOLD), ('pink', PINK), ('white', WHITE)]:
    add('Celebrate', 'rays-' + cname, 'Sun rays, ' + cname, doc([group([group([path([(-14, -130), (14, -130), (26, -290), (-26, -290)]), fill(c)], r=st(k * 30)) for k in range(12)], r=kf([(0, 0), (59, 30)]), o=st(80))], 600, 600))

# 5. bars and counters
for cname, c in [('gold', GOLD), ('pink', PINK), ('cyan', CYAN), ('white', WHITE)]:
    add('Bars', 'equalizer-' + cname, 'Sound bars, ' + cname, doc([group([rect(34, 220, 17), fill(c)], p=(-180 + k * 60, 0), s=kf([(t, [100, random.Random(k * 31 + t % 59).uniform(20, 100)]) for t in (0, 10, 20, 30, 40, 50, 59)])) for k in range(7)], 460, 260))
    add('Bars', 'loading-' + cname, 'Loading bar, ' + cname, doc([group([rect(460, 44, 22), fill(INK)], o=st(65)), group([path([(-206, 0), (206, 0)], closed=False), {'ty': 'tm', 's': st(0), 'e': kf([(0, 0), (52, 100), (59, 100)]), 'o': st(0), 'm': 1}, stroke(c, 28)])], 500, 80))
    plate = [group([rect(560, 130, 14, 0, 0), fill(INK)], o=st(82)), group([rect(16, 130, 4, -272, 0), fill(c)]), group([rect(380, 14, 7, -50, 18), fill(c)], o=st(90)), group([rect(250, 12, 6, -115, 46), fill(WHITE)], o=st(60))]
    add('Bars', 'lower-third-' + cname, 'Name plate, ' + cname, doc([group(plate, p=kf([(0, [-640, 0]), (12, [0, 0]), (48, [0, 0]), (59, [-640, 0])]))], 600, 160))
    nums = []
    for n, t in enumerate(['3', '2', '1']):
        nums.append(group(text(t, 'archivo-black-latin-400', 170) + [fill(WHITE)], o=kf([(0, 0)] + [(max(1, n * 20), 0), (n * 20 + 3, 100), (n * 20 + 17, 100), (n * 20 + 19, 0), (59, 0)])))
    add('Bars', 'countdown-' + cname, 'Countdown 3 2 1, ' + cname, doc([group([ellipse(300), fill(INK)], o=st(75)), group([ellipse(300), {'ty': 'tm', 's': kf([(0, 0), (59, 100)]), 'e': st(100), 'o': st(0), 'm': 1}, stroke(c, 24)])] + nums, 340, 340))

json.dump({'license': 'own', 'source': 'Genesis (tools/library/build-motion.py)', 'stickers': ITEMS}, open(f'{OUT}/index.json', 'w'), separators=(',', ':'))
print(len(ITEMS), 'motion stickers')
