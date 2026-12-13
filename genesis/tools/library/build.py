#!/usr/bin/env python3
"""Builds assets/library/ from open-licensed npm packages.
   npm pack gl-transitions@3.7.0 @iconify-json/fluent-emoji-flat@1.2.6, unpack each into DIR/<name>, then:
   python3 tools/library/build.py DIR/gl DIR/emoji"""
import json, sys, os, re
gl, emoji = sys.argv[1] + '/package', sys.argv[2] + '/package'
out = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'library')
os.makedirs(out + '/stickers', exist_ok=True)
words = lambda n: re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', n)
CATS = [('Wipe', r'wipe|iris|open|close|blinds|slices|curtain'), ('Slide', r'slide|push|directional|swap|pan|whip|left|right|topbottom'),
        ('Zoom', r'zoom|warp|lens|fisheye|punch|dive'), ('Spin', r'spin|rotat|swirl|whirl|vortex|revolve|roll|turn|twist|cube|flip|fold|page|door'),
        ('Glitch', r'glitch|static|tv|vhs|datamosh|pixel|mosaic|code|buffer|bytes|signal'), ('Light', r'light|flash|glow|burn|flare|bokeh|sun|spark|bloom|neon|laser'),
        ('Blur', r'blur|dream|defocus|motion'), ('Dissolve', r'dissolve|fade|melt|morph|blend'),
        ('Shapes', r'circle|square|triangle|diamond|star|heart|hex|honey|tile|grid|polka|puzzle|checker|bow')]
skip = set()
if os.path.exists(os.path.dirname(__file__) + '/transitions-skip.json'):
    skip = set(json.load(open(os.path.dirname(__file__) + '/transitions-skip.json')))
tr, credits = [], {}
for t in json.load(open(gl + '/gl-transitions.json')):
    if t.get('textures') or t['name'] in skip: continue
    if re.search(r'uniform\s+sampler2D', t['glsl']): continue
    cat = next((c for c, r in CATS if re.search(r, t['name'], re.I)), 'Creative')
    params = {k: [t['paramsTypes'][k], v] for k, v in t['defaultParams'].items() if k in t['paramsTypes']}
    tr.append({'id': 'gl.' + t['name'], 'n': words(t['name']), 'cat': cat, 'params': params, 'glsl': t['glsl']})
    credits.setdefault((t['author'], t['license']), []).append(t['name'])
json.dump(tr, open(out + '/transitions.json', 'w'), separators=(',', ':'))

icons = json.load(open(emoji + '/icons.json')); meta = json.load(open(emoji + '/metadata.json'))
w, h = icons.get('width', 32), icons.get('height', 32)
index = []
for i, (cat, names) in enumerate(meta['categories'].items()):
    slug = re.sub(r'[^a-z]+', '-', cat.lower()).strip('-')
    have = [n for n in names if n in icons['icons']]
    body = {n: icons['icons'][n]['body'] for n in have}
    json.dump({'w': w, 'h': h, 'icons': body}, open(out + '/stickers/' + slug + '.json', 'w'), separators=(',', ':'))
    index.append({'id': slug, 'n': cat, 'names': have})
json.dump(index, open(out + '/stickers/index.json', 'w'), separators=(',', ':'))

lic = ['# Bundled library credits', '', '## Transitions', 'From gl-transitions (https://github.com/gl-transitions/gl-transitions). Each keeps its own licence.', '']
lic += ['- %s (%s): %s' % (a, l, ', '.join(n)) for (a, l), n in sorted(credits.items())]
lic += ['', 'MIT and BSD licence texts require this notice to travel with copies.', '', '```', open(gl + '/LICENSE').read().strip(), '```',
        '', '## Stickers', 'Fluent Emoji (flat), Copyright (c) Microsoft Corporation, MIT licence. https://github.com/microsoft/fluentui-emoji', '',
        '```', 'MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.', '```']
open(out + '/LICENSES.txt', 'w').write('\n'.join(lic) + '\n')
print(len(tr), 'transitions;', sum(len(c['names']) for c in index), 'stickers')
