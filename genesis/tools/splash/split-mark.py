"""Splits assets/genesis-logo-atelier.png into two layers for the v1.13 splash:
   assets/genesis-q-ivory.png (ring + slash) and assets/genesis-q-gold.png (the champagne wedge).
   Run: python3 tools/splash/split-mark.py   (needs Pillow). Layers are re-composited and compared to the source as a check."""
from PIL import Image
import numpy as np, os
root = os.path.join(os.path.dirname(__file__), '..', '..')
src = Image.open(os.path.join(root, 'assets/genesis-logo-atelier.png')).convert('RGBA')
a = np.array(src).astype(np.int32)
warm = a[..., 0] - a[..., 2]                  # ivory is about 12, champagne about 100
gold = (warm > 55) & (a[..., 3] > 0)
# grow the gold mask one pixel into semi-transparent edge pixels so the anti-aliased rim stays with the wedge
from scipy.ndimage import binary_dilation
gold_edge = binary_dilation(gold, iterations=1) & (a[..., 3] > 0) & (a[..., 3] < 255) & (warm > 30)
gold = gold | gold_edge
g = a.copy(); g[~gold, 3] = 0
i = a.copy(); i[gold, 3] = 0
Image.fromarray(g.astype('uint8'), 'RGBA').save(os.path.join(root, 'assets/genesis-q-gold.png'), optimize=True)
Image.fromarray(i.astype('uint8'), 'RGBA').save(os.path.join(root, 'assets/genesis-q-ivory.png'), optimize=True)
re = Image.alpha_composite(Image.open(os.path.join(root, 'assets/genesis-q-ivory.png')), Image.open(os.path.join(root, 'assets/genesis-q-gold.png')))
d = np.abs(np.array(re).astype(int) - np.array(src).astype(int)).max()
print('max channel difference after re-composite:', d, 'gold px:', int(gold.sum()))
