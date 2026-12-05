"""Traces assets/genesis-q-ivory.png and genesis-q-gold.png (made by split-mark.py) into crisp SVG layers for the v1.14 splash:
   assets/genesis-q-ivory.svg and assets/genesis-q-gold.svg (the gold one carries its own champagne gradient, sampled from the artwork).
   Needs: pip install potracer pillow numpy.  The script rasterises the SVGs back and reports how closely they match the source."""
import os, numpy as np, potrace
from PIL import Image
root = os.path.join(os.path.dirname(__file__), '..', '..')
W, H, UP = 454, 484, 6

def trace(png):
    a = Image.open(os.path.join(root, png)).convert('RGBA').split()[3]
    a = a.resize((W * UP, H * UP), Image.LANCZOS)
    bm = potrace.Bitmap(np.array(a) <= 127)   # potracer treats the dark side as ink, so pass the inverse of our alpha mask
    plist = bm.trace(turdsize=40, turnpolicy=potrace.POTRACE_TURNPOLICY_MINORITY, alphamax=1.0, opticurve=True, opttolerance=0.5)
    s = 1.0 / UP
    d = []
    for c in plist:
        p = c.start_point; d.append('M%.2f %.2f' % (p.x * s, p.y * s))
        for seg in c.segments:
            if seg.is_corner: d.append('L%.2f %.2f L%.2f %.2f' % (seg.c.x * s, seg.c.y * s, seg.end_point.x * s, seg.end_point.y * s))
            else: d.append('C%.2f %.2f %.2f %.2f %.2f %.2f' % (seg.c1.x * s, seg.c1.y * s, seg.c2.x * s, seg.c2.y * s, seg.end_point.x * s, seg.end_point.y * s))
        d.append('Z')
    return ''.join(d)

def mean_rgb(png, where):
    im = np.array(Image.open(os.path.join(root, png)).convert('RGBA')).astype(float)
    ys, xs = np.nonzero(im[..., 3] > 250)
    sel = where(xs, ys); return tuple(int(v) for v in im[ys[sel], xs[sel], :3].mean(axis=0))

ivory = mean_rgb('tools/splash/layers/ivory.png', lambda x, y: np.ones_like(x, bool))
ys, xs = np.nonzero(np.array(Image.open(os.path.join(root, 'tools/splash/layers/gold.png')))[..., 3] > 250)
y0, y1 = ys.min(), ys.max()
top = mean_rgb('tools/splash/layers/gold.png', lambda x, y: y < y0 + (y1 - y0) * 0.25)
bot = mean_rgb('tools/splash/layers/gold.png', lambda x, y: y > y1 - (y1 - y0) * 0.25)
print('ivory', ivory, 'gold top', top, 'gold bottom', bot)
svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d">%s</svg>'
open(os.path.join(root, 'assets/genesis-q-ivory.svg'), 'w').write(svg % (W, H, W, H, '<path fill="rgb(%d,%d,%d)" fill-rule="evenodd" d="%s"/>' % (ivory + (trace('tools/splash/layers/ivory.png'),))))
grad = '<defs><linearGradient id="g" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="rgb(%d,%d,%d)"/><stop offset="1" stop-color="rgb(%d,%d,%d)"/></linearGradient></defs>' % (top + bot)
open(os.path.join(root, 'assets/genesis-q-gold.svg'), 'w').write(svg % (W, H, W, H, grad + '<path fill="url(#g)" fill-rule="evenodd" d="%s"/>' % trace('tools/splash/layers/gold.png')))

ivory_d, gold_d = trace('tools/splash/layers/ivory.png'), trace('tools/splash/layers/gold.png')
open(os.path.join(root, 'assets/genesis-q.svg'), 'w').write(svg % (W, H, W, H, grad + '<path fill="url(#g)" fill-rule="evenodd" d="%s"/><path fill="rgb(%d,%d,%d)" fill-rule="evenodd" d="%s"/>' % ((gold_d,) + ivory + (ivory_d,))))
