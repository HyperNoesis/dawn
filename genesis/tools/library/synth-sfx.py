#!/usr/bin/env python3
"""Genesis sounds synthesised from scratch (licence: own): ambience, applause, trailer hits and glitches.
Appends them to assets/library/sfx.json. Deterministic. Run from genesis/ (needs numpy and ffmpeg)."""
import json, subprocess
import numpy as np

SR = 44100
rng = np.random.default_rng(7)
def t(d): return np.arange(int(SR * d)) / SR
def noise(n): return rng.standard_normal(n)
def band(x, lo=0, hi=SR / 2, slope=0.0):
    """FFT band filter with soft edges; slope tilts the spectrum (1 = pink, 2 = brown)."""
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); f[0] = 1
    g = 1 / (1 + (max(lo, 1e-3) / f) ** 6) / (1 + (f / hi) ** 6) * (f / 500) ** (-slope / 2)
    g[f < 20] = 0
    return np.fft.irfft(X * g, len(x))
def norm(x, peak=.9): return x * peak / (np.abs(x).max() + 1e-9)
def lfo(n, rate, lo=0., hi=1.):
    """slow random curve between lo and hi"""
    k = max(2, int(n / SR * rate) + 2); pts = rng.random(k)
    return lo + (hi - lo) * np.interp(np.linspace(0, k - 1, n), np.arange(k), pts)
def sprinkle(n, rate, make):
    out = np.zeros(n)
    for _ in range(int(n / SR * rate)):
        g = make(); i = rng.integers(0, max(1, n - len(g))); out[i:i + len(g)] += g[:n - i]
    return out
def burst(d, lo, hi, decay): x = band(noise(int(SR * d)), lo, hi); return x * np.exp(-t(d) * decay)
def sine(f, d): return np.sin(2 * np.pi * np.cumsum(np.broadcast_to(f, t(d).shape)) / SR)
def reverb(x, d=1.2, wet=.35):
    ir = noise(int(SR * d)) * np.exp(-t(d) * 6 / d); n = len(x) + len(ir)
    w = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[:len(x)]
    return norm(x) * (1 - wet) + norm(w) * wet
def loopable(x, f=.4):
    k = int(SR * f); r = np.linspace(0, 1, k); y = x[:-k].copy(); y[:k] = y[:k] * np.sqrt(r) + x[-k:] * np.sqrt(1 - r); return y

N = int(SR * 12.4)
def rain(heavy):
    bed = band(noise(N), 700, 9000, .6) * lfo(N, .7, .8, 1)
    drops = sprinkle(N, 260 if heavy else 90, lambda: burst(.012, 1500, 9000, 500) * rng.uniform(.3, 1.6))
    return loopable(norm(bed) * (.8 if heavy else .35) + norm(drops) * .6)
def wind(): return loopable(norm(band(noise(N), 80, 700, 1) * lfo(N, .35, .15, 1) + band(noise(N), 400, 1100) * lfo(N, .25, 0, .12)))
def ocean():
    env = (.5 - .5 * np.cos(2 * np.pi * t(12.4) / 6)) ** 2.2
    return loopable(norm(band(noise(N), 60, 1800, 1) * (.18 + env) + band(noise(N), 1200, 7000) * env ** 2 * .25))
def fire():
    bed = band(noise(N), 60, 500, 1.5) * lfo(N, 6, .4, 1)
    pops = sprinkle(N, 14, lambda: burst(.02, 900, 8000, 260) * rng.uniform(.2, 2) ** 2)
    return loopable(norm(norm(bed) * .45 + norm(pops) * .9))
def stream():
    blips = sprinkle(N, 220, lambda: (lambda f, d: sine(np.linspace(f, f * rng.uniform(1.2, 1.8), int(SR * d)), d) * np.hanning(int(SR * d)))(rng.uniform(400, 1600), rng.uniform(.02, .06)) * rng.uniform(.1, .6))
    return loopable(norm(norm(blips) + norm(band(noise(N), 500, 5000, .5)) * .35))
def crickets():
    out = band(noise(N), 100, 900, 2) * .06
    for f, rate, amp in [(4300, 2.1, .5), (4900, 1.6, .3), (3700, 2.7, .22)]:
        chirp = np.concatenate([sine(f, .018) * np.hanning(int(SR * .018)), np.zeros(int(SR * .014))] * 4)
        for s in np.arange(rng.random() / rate, 12, 1 / rate):
            i = int(s * SR); out[i:i + len(chirp)] += chirp[:N - i] * amp
    return loopable(norm(out, .7))
def heartbeat():
    one = np.zeros(int(SR * .86))
    for at, a in [(0, 1), (.26, .7)]:
        b = sine(np.linspace(75, 40, int(SR * .16)), .16) * np.exp(-t(.16) * 26) * a; i = int(at * SR); one[i:i + len(b)] += b
    return norm(np.tile(one, 7))
def vinyl(): return loopable(norm(sprinkle(N, 25, lambda: burst(.004, 1500, 12000, 1400) * rng.uniform(.1, 1.5)) + band(noise(N), 100, 6000, 1) * .02, .5))
def room(): return loopable(norm(band(noise(N), 40, 1200, 2), .35))

def clap(): return burst(.05, 800, 5500, rng.uniform(90, 200)) * rng.uniform(.3, 1)
def applause(d, people, swell):
    n = int(SR * d); env = np.minimum(1, t(d) / swell) * np.minimum(1, (d - t(d)) / (d * .4))
    return reverb(sprinkle(n, people * 4.2, clap) * env, .8, .25)

def riser(d, kind):
    k = t(d) / d; n = len(k)
    if kind == 'noise': x = sum(band(noise(n), 200 * 2 ** i, 400 * 2 ** i) * np.clip(1 - np.abs(k * 6 - i), 0, 1) for i in range(6)) * k ** 1.5
    elif kind == 'tone': x = sum(sine(110 * m * 2 ** (k * 2.5), d) / m for m in (1, 1.006, 2.01, 3.02)) * k ** 2
    else:
        x = sum(sine(220 * m * 2 ** (k * 2), d) for m in (1, 1.26, 1.5)) * (.55 + .45 * np.sign(np.sin(2 * np.pi * np.cumsum(3 + 22 * k ** 2) / SR))) * k
    x[-int(SR * .02):] *= np.linspace(1, 0, int(SR * .02))
    return norm(x)
def subdrop(d, f0): return norm(np.tanh(2 * sine(f0 * np.exp(-t(d) * 1.4) + 25, d)) * np.exp(-t(d) * 1.3) * np.minimum(1, t(d) * 200))
def braam(f, d):
    env = np.minimum(1, t(d) / .06) * np.exp(-t(d) * .9)
    x = sum(((t(d) * f * m) % 1 - .5) * a for m, a in [(1, 1), (1.007, .9), (.994, .9), (2.003, .5), (.5, .8)])
    return reverb(norm(np.tanh(3 * band(x, 30, 2500)) * env), 1.8, .4)
def boomhit(d, f): return reverb(norm(sine(f * np.exp(-t(d) * 3) + 30, d) * np.exp(-t(d) * 3) + burst(d, 60, 3000, 14) * .5), 1.6, .3)
def glitch(d, seed):
    r = np.random.default_rng(seed); out = []
    total = 0
    while total < d * SR:
        m = int(r.integers(400, 3600)); kind = r.integers(4); tt = np.arange(m) / SR
        g = [np.sign(np.sin(2 * np.pi * r.uniform(80, 2400) * tt)), np.repeat(r.standard_normal(m // 24 + 1), 24)[:m], np.zeros(m), np.sin(2 * np.pi * r.uniform(2000, 7000) * tt)][kind]
        reps = int(r.integers(1, 4))
        out += [g * r.uniform(.3, 1)] * reps; total += m * reps
    return norm(np.concatenate(out)[:int(SR * d)], .7)

S = []  # id, name, category, audio, tags, use
def add(sid, name, cat, x, tags, use): S.append((sid, name, cat, x, tags, use))
for sid, name, x, tags in [('rain-light', 'Rain, light', rain(False), 'rain weather calm'), ('rain-heavy', 'Rain, heavy', rain(True), 'rain storm weather'), ('wind', 'Wind gusts', wind(), 'wind air outdoor'),
                           ('ocean', 'Ocean waves', ocean(), 'sea beach water waves'), ('stream', 'Running stream', stream(), 'water river nature'), ('campfire', 'Campfire crackle', fire(), 'fire flame warm'),
                           ('night-crickets', 'Night crickets', crickets(), 'night insects evening'), ('room-tone', 'Quiet room tone', room(), 'room silence indoor'), ('vinyl-crackle', 'Vinyl crackle', vinyl(), 'record retro old'),
                           ('heartbeat', 'Heartbeat', heartbeat(), 'heart tension suspense')]:
    add(sid, name, 'Ambience', x, 'ambience atmosphere loop ' + tags, 'Background bed under voice; Setting the scene')
for sid, name, d, p, sw in [('applause-small', 'Applause, small room', 4, 8, .4), ('applause-crowd', 'Applause, crowd', 6, 30, .7), ('applause-big', 'Applause, big hall', 7, 70, 1.2), ('applause-short', 'Applause, quick', 2, 16, .15)]:
    add(sid, name, 'Applause', applause(d, p, sw), 'applause clap crowd cheer audience', 'Wins and reveals; Intros')
for i, (kind, d) in enumerate([('noise', 2), ('noise', 4), ('tone', 2), ('tone', 4), ('pulse', 3), ('pulse', 5)]):
    add(f'riser-{kind}-{d}s', f'Riser, {kind} {d} seconds', 'Trailer', riser(d, kind), 'riser build tension trailer', 'Before a reveal or drop')
for i, f in enumerate([90, 130, 180]):
    add(f'sub-drop-{i+1}', f'Sub drop {i+1}', 'Trailer', subdrop(2 + i * .5, f), 'bass drop sub trailer', 'On a title or cut')
for i, f in enumerate([55, 65.4, 82.4]):
    add(f'braam-{i+1}', f'Braam {i+1}', 'Trailer', braam(f, 3), 'braam horn cinematic trailer', 'Big reveals; Titles')
    add(f'trailer-hit-{i+1}', f'Trailer hit {i+1}', 'Trailer', boomhit(2.2, 110 + 60 * i), 'impact boom hit cinematic', 'Titles; Hard cuts')
for i, d in enumerate([.3, .5, .8, 1.2, .4, .7]):
    add(f'glitch-{i+1}', f'Glitch {i+1}', 'Glitch', glitch(d, 100 + i), 'glitch digital error stutter', 'Glitch transitions; Tech edits')

J = 'assets/library/sfx.json'; doc = json.load(open(J))
doc['sounds'] = [r for r in doc['sounds'] if not r.get('g')]
for sid, name, cat, x, tags, use in S:
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '128k', f'assets/library/sfx/{sid}.mp3'], input=pcm, check=True)
    doc['sounds'].append({'id': sid, 'n': name, 'c': cat, 'd': round(len(x) / SR, 2), 't': tags, 's': 0 if cat == 'Ambience' else round(float(np.argmax(np.abs(x))) / SR, 3), 'u': use, 'v': -14 if cat == 'Ambience' else -6, 'g': 1})
json.dump(doc, open(J, 'w'), separators=(',', ':'))
print(len(S), 'made;', len(doc['sounds']), 'sounds in the library')
