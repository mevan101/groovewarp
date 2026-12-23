# python post.py RENDERS OUT set,set [wide|tall|both]   Turns the renders into the pictures the site uses.
# Each set becomes two pictures, one for each half of the beat, with the glow a real lens gives bright lights.
import sys, os
import numpy as np
from PIL import Image, ImageFilter
src, out, names = sys.argv[1], sys.argv[2], sys.argv[3].split(','); ways = ['wide', 'tall'] if len(sys.argv) < 5 or sys.argv[4] == 'both' else [sys.argv[4]]
load = lambda n: (np.asarray(Image.open(f'{src}/{n}.png').convert('RGB')).astype('float32') / 255) ** 2.2
def blur(a, r):
    k = 4; h, w = a.shape[:2]; m = max(1e-6, a.max()); im = Image.fromarray((np.clip(a / m, 0, 1) ** .5 * 255).astype('uint8')).resize((w // k, h // k), Image.BILINEAR).filter(ImageFilter.GaussianBlur(r / k)).resize((w, h), Image.BICUBIC); return (np.asarray(im).astype('float32') / 255) ** 2 * m
os.makedirs(out, exist_ok=True)
for n in names:
    for way in ways:
        L = [load(f'{n}-{way}-{g}') for g in ('base', 'a', 'b')]; size = max(L[0].shape)
        mixes = [L[0] + L[1] + .3 * L[2], L[0] + .3 * L[1] + L[2]]
        lum = np.mean([m.mean() for m in mixes]); gain = float(np.clip(.17 / lum, .68, 3.0))
        for i, c in enumerate(mixes):
            c = c * gain; hot = np.clip(c - .55, 0, None); c = c + .5 * blur(hot, size * .006) + .55 * blur(hot, size * .025) + .3 * blur(hot, size * .07)
            y = c.max(axis=2, keepdims=True); t = np.where(y < .55, y, .55 + .45 * (1 - np.exp(-(y - .55) / .45))); c = c * t / np.maximum(y, 1e-6); c = c + (y - 1.2).clip(0, 1.5) * .22   # very bright light turns white, as on film
            Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255 + .5).astype('uint8')).save(f'{out}/{n}-{way}-{i}.webp', quality=88, method=6)
            if way == 'wide' and i == 0: Image.open(f'{out}/{n}-wide-0.webp').resize((320, 180), Image.LANCZOS).save(f'{out}/{n}-small.webp', quality=80, method=6)
        print(n, way, round(gain, 2))
