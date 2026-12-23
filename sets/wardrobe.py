# The hats, glasses, jewellery and moustaches of each time, as small 3D models for site/dress.js.
# Run:  python wardrobe.py OUT_DIR     (needs numpy and bpy, which only supplies fast ray casting for the soft shadows)
#
# Everything is measured in centimetres on MediaPipe's reference face: x to the picture's right, y up, z towards the camera.
# The eyes are at y 2.7, the hairline at y 8.3, the chin at y -9.4, the temples at x 7.7 and z -2.4.
import sys, os, math, struct
import numpy as np
import bpy  # noqa: F401  (makes mathutils available)
from mathutils import Vector
from mathutils.bvhtree import BVHTree

CLOTH, GLOSS, METAL, LENS, PEARL, LEATHER, HAIR, SPARKLE, MIRROR = range(9)
MAIN = 16  # this part takes the colour the visitor picks
rng = np.random.default_rng(7)

class Item:
    def __init__(self): self.v, self.f, self.c, self.m, self.n = [], [], [], [], 0
    def add(self, v, f, colour, kind):
        v = np.asarray(v, float); f = np.asarray(f, int); self.v.append(v); self.f.append(f + self.n); self.n += len(v)
        c = np.asarray(colour, float); self.c.append(np.broadcast_to(c, (len(v), 3)).copy()); self.m.append(np.full(len(v), kind)); return self
    def done(self): return np.concatenate(self.v), np.concatenate(self.f), np.concatenate(self.c), np.concatenate(self.m)

def grid(nu, nv, close_u=True, close_v=False):
    f = []
    for j in range(nv if close_v else nv - 1):
        for i in range(nu if close_u else nu - 1):
            a, b, c, d = j * nu + i, j * nu + (i + 1) % nu, ((j + 1) % nv) * nu + (i + 1) % nu, ((j + 1) % nv) * nu + i
            f += [(a, b, c), (a, c, d)]
    return f
def smooth(points, n):  # a smooth line through a few points
    p = np.asarray(points, float); t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); t /= t[-1]
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); out = []
    for u in np.linspace(0, 1, n):
        i = min(len(p) - 2, max(0, np.searchsorted(t, u, 'right') - 1)); s = (u - t[i]) / max(1e-9, t[i + 1] - t[i]); a, b, c, d = q[i:i + 4]
        out.append(0.5 * (2 * b + (c - a) * s + (2 * a - 5 * b + 4 * c - d) * s * s + (3 * b - a - 3 * c + d) * s ** 3))
    return np.array(out)
def rot(v, x=0, y=0, z=0):
    v = np.asarray(v, float)
    for a, (i, j) in ((x, (1, 2)), (y, (2, 0)), (z, (0, 1))):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); w = v.copy(); w[..., i], w[..., j] = c * v[..., i] - s * v[..., j], s * v[..., i] + c * v[..., j]; v = w
    return v
def lathe(profile, n=72, steps=None, bend=None, ax=1.0, az=1.0):
    p = smooth(profile, steps) if steps else np.asarray(profile, float); a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    r, y = p[:, None, 0], p[:, None, 1]; x, z = r * np.sin(a)[None] * ax, r * np.cos(a)[None] * az
    v = np.stack([x, np.broadcast_to(y, x.shape), z], -1)
    if bend: v = bend(v, np.broadcast_to(a[None], x.shape), np.broadcast_to(r, x.shape))
    return v.reshape(-1, 3), grid(n, len(p))
def tube(path, radius, n=10, closed=False, flat=1.0, up=(0, 1, 0)):
    p = np.asarray(path, float); m = len(p); r = np.broadcast_to(np.asarray(radius, float), (m,)); v = []
    for i in range(m):
        t = p[(i + 1) % m] - p[i - 1] if closed else p[min(m - 1, i + 1)] - p[max(0, i - 1)]; t = t / (np.linalg.norm(t) + 1e-9)
        s = np.cross(up, t); s = s / (np.linalg.norm(s) + 1e-9) if np.linalg.norm(s) > 1e-4 else np.array([1., 0, 0]); w = np.cross(t, s)
        for k in range(n): a = 2 * math.pi * k / n; v.append(p[i] + r[i] * (math.cos(a) * s * flat + math.sin(a) * w))
    f = grid(n, m, True, closed)
    if not closed:
        for e, o in ((0, 1), (m - 1, 0)): c = len(v); v.append(p[e]); f += [(c, e * n + (k + 1 - o) % n, e * n + (k + o) % n) for k in range(n)]
    return np.array(v), f
def ball(c, r, n=12, squash=(1, 1, 1)):
    v = [[math.sin(math.pi * j / n) * math.sin(2 * math.pi * i / (2 * n)), math.cos(math.pi * j / n), math.sin(math.pi * j / n) * math.cos(2 * math.pi * i / (2 * n))] for j in range(n + 1) for i in range(2 * n)]
    return np.array(v) * r * np.array(squash) + np.array(c), grid(2 * n, n + 1)
def sheet(corners, nu, nv, shape):  # a flat patch, given a form by `shape(u, v)`, with both sides drawn
    v = np.array([shape(i / (nu - 1), j / (nv - 1)) for j in range(nv) for i in range(nu)]); return v, grid(nu, nv, False)

# ---- Hats. They are made around the band, then set on the head: a little lower at the back. ----
AX, AZ = 8.45, 10.1
def wear(v, tilt=-11, y=7.3, z=-2.7, side=0): return rot(np.asarray(v), x=tilt, z=side) + np.array([0, y, z])
def ellipse(r_in): return dict(ax=AX * r_in, az=AZ * r_in)
def band(it, h, colour, kind=GLOSS, out=1.018, y0=0.0, tilt=-11, y=7.3, crown=None, side=0):
    k = crown or (lambda t: 1.0); p = [(k(0) * out - .012, y0), (k(0) * out, y0 + .12), (k(1) * out, y0 + h - .12), (k(1) * out - .012, y0 + h)]
    v, f = lathe(p, 96, ax=AX, az=AZ); it.add(wear(v, tilt, y, side=side), f, colour, kind)
def ribbon_bow(it, at, size, colour, kind, turn=0, tilt=-11, y=7.3):
    for s in (-1, 1):
        v, f = sheet(None, 9, 7, lambda u, w: (s * size * (0.12 + u), (w - .5) * size * (0.34 + .75 * math.sin(u * math.pi * .62)), size * .16 * math.sin(u * math.pi) + .12 * math.cos(w * 9))); it.add(wear(rot(v, y=turn) + at, tilt, y), f, colour, kind)
    v, f = ball((0, 0, .1), size * .2, 8, (1, 1.25, .8)); it.add(wear(rot(v, y=turn) + at, tilt, y), f, colour, kind)

def fedora(brim=6.0, crown=11.5, colour=(.34, .24, .17), ribbon=(.08, .06, .06), curl=1.0, pinch=1.0):
    it = Item()
    def top(v, a, r):
        w = v.copy(); h = np.clip(v[..., 1] / crown, 0, 1.2); x, z = v[..., 0], v[..., 2]
        w[..., 1] -= 2.9 * np.exp(-(x / 1.9) ** 2) * np.clip((h - .72) / .25, 0, 1) * np.exp(-((z + 1) / 8.5) ** 4)  # the crease
        front = np.clip(z / AZ, 0, 1) ** 1.5 * np.clip((h - .35) / .5, 0, 1); w[..., 0] *= 1 - .34 * pinch * front * np.exp(-((np.abs(x) - 3.6) / 3.0) ** 2)
        w[..., 2] *= 1 - .05 * h; w[..., 1] += .7 * np.clip(z / AZ, -1, 1) * np.clip(h, 0, 1); return w
    v, f = lathe([(1.0, 0), (.995, 2), (.97, 5), (.93, 8.2), (.86, 10.4), (.72, 11.45), (.45, 11.8), (.2, 11.85), (.0, 11.85)], 96, 40, top, AX, AZ); it.add(wear(v), f, colour, CLOTH | MAIN)
    def edge(v, a, r): w = v.copy(); o = np.clip((r - 1) / (brim / 9.), 0, 1); w[..., 1] += curl * o ** 1.7 * (1.7 * np.sin(a) ** 2 - 1.5 * np.cos(a) * np.where(np.cos(a) > 0, 1.0, .1) + .9 * (np.cos(a) < 0) * np.cos(a) ** 2); return w
    b = brim / 9.; v, f = lathe([(.985, .1), (1.02, .05), (1 + b * .5, .0), (1 + b * .97, .0), (1 + b, -.12), (1 + b * .97, -.24), (1 + b * .5, -.26), (.97, -.2)], 96, 26, edge, AX, AZ); it.add(wear(v), f, colour, CLOTH | MAIN)
    band(it, 2.7, ribbon, crown=lambda t: 1 - .012 * t); ribbon_bow(it, np.array([AX * 1.05, 1.4, -1.0]), 1.7, ribbon, GLOSS, 90); return it
def cowboy():
    it = Item(); colour = (.62, .45, .29)
    def top(v, a, r):
        w = v.copy(); h = np.clip(v[..., 1] / 12.5, 0, 1.2); x, z = v[..., 0], v[..., 2]; w[..., 1] -= 3.4 * np.exp(-(x / 2.1) ** 2) * np.clip((h - .68) / .28, 0, 1); w[..., 0] *= 1 - .3 * np.clip(z / AZ, 0, 1) * np.clip((h - .4) / .5, 0, 1); w[..., 1] += .5 * np.abs(z / AZ) ** 2 * h; return w
    v, f = lathe([(1.0, 0), (.99, 2.5), (.96, 6), (.92, 9.5), (.84, 11.8), (.66, 12.8), (.35, 13), (0, 13)], 96, 40, top, AX, AZ); it.add(wear(v), f, colour, CLOTH | MAIN)
    def edge(v, a, r): w = v.copy(); o = np.clip((r - 1) / .95, 0, 1); s = np.sin(a) ** 2; w[..., 1] += o ** 1.5 * (6.4 * s ** 1.6 - 2.3 * (1 - s)); w[..., 0] *= 1 - .16 * o * s; return w
    v, f = lathe([(.985, .1), (1.03, .05), (1.5, 0), (1.9, 0), (1.95, -.13), (1.9, -.26), (1.5, -.27), (.97, -.2)], 96, 28, edge, AX, AZ); it.add(wear(v), f, colour, CLOTH | MAIN)
    band(it, 1.5, (.2, .11, .06), LEATHER)
    for a in np.linspace(-70, 70, 9): p = rot(np.array([0, .85, AZ * 1.035]), y=a) * np.array([AX / AZ, 1, 1]); v, f = ball(p, .42, 7, (1, 1, .45)); it.add(wear(v), f, (.85, .82, .74), METAL)
    return it
def boater():
    it = Item(); straw = (.86, .72, .46)
    v, f = lathe([(1.0, 0), (1.0, .6), (1.0, 7.8), (.985, 8.3), (.9, 8.5), (.5, 8.55), (0, 8.55)], 96, None, None, AX, AZ); it.add(wear(v, -7), f, straw, CLOTH | MAIN)
    v, f = lathe([(.98, .15), (1.02, .12), (1.58, .12), (1.6, 0), (1.58, -.18), (1.02, -.2), (.97, -.2)], 96, None, None, AX, AZ); it.add(wear(v, -7), f, straw, CLOTH | MAIN)
    for y0, h, c in ((0.05, 3.2, (.05, .07, .16)), (1.15, 1.0, (.75, .08, .1))): band(it, h, c, out=1.02 + (h < 2) * .006, y0=y0, tilt=-7)
    ribbon_bow(it, np.array([AX * 1.04, 1.6, 0]), 1.8, (.05, .07, .16), GLOSS, 90, -7); return it
def tophat():
    it = Item(); c = (.045, .045, .055)
    v, f = lathe([(1.0, 0), (.965, 4), (.96, 9), (1.0, 14.5), (1.01, 15.2), (.97, 15.6), (.5, 15.7), (0, 15.7)], 96, 36, None, AX, AZ); it.add(wear(v, -7), f, c, GLOSS | MAIN)
    def edge(v, a, r): w = v.copy(); o = np.clip((r - 1) / .45, 0, 1); w[..., 1] += o ** 1.6 * 2.6 * np.sin(a) ** 2 - .5 * o * np.cos(a) ** 2; return w
    v, f = lathe([(.985, .1), (1.02, .05), (1.4, 0), (1.45, -.05), (1.47, -.2), (1.4, -.3), (.97, -.25)], 96, 24, edge, AX, AZ); it.add(wear(v, -7), f, c, GLOSS | MAIN); band(it, 3.0, (.1, .1, .12), CLOTH, tilt=-7, crown=lambda t: 1 - .03 * t); return it
def cloche():
    it = Item(); c = (.42, .12, .2)
    def low(v, a, r): w = v.copy(); k = np.clip(-(v[..., 1] - 1) / 4.5, 0, 1); w[..., 1] += k * (1.3 * np.clip(np.cos(a), 0, 1) - 2.3 * np.clip(-np.cos(a), 0, 1) - .9 * np.sin(a) ** 2); return w
    v, f = lathe([(1.13, -3.4), (1.09, -2.4), (1.03, -1), (1.02, 1), (1.0, 4), (.93, 6.6), (.77, 8.5), (.5, 9.6), (.2, 9.95), (0, 10)], 96, 44, low, AX, AZ); it.add(wear(v, -9, 7.0), f, c, CLOTH | MAIN)
    v, f = lathe([(1.12, -3.4), (1.02, -1), (.98, 1)], 96, 10, low, AX, AZ); it.add(wear(v, -9, 7.0), f, tuple(x * .5 for x in c), CLOTH)
    band(it, 1.7, (.9, .78, .55), out=1.04, tilt=-9, y=7.0)
    for k in range(7):  # a silk flower
        a = k * 360 / 7; v, f = sheet(None, 6, 6, lambda u, w: ((w - .5) * 1.5 * math.sin(math.pi * (.15 + u * .8)), .3 + u * 1.8, .35 * math.sin(u * 2.5) + .1)); v = rot(rot(v, z=a), y=68) + np.array([AX * .99, 1.0, 3.6]); it.add(wear(v, -9, 7.0), f, (.93, .82, .6), GLOSS)
    v, f = ball((AX * 1.02 + .25, 1.0, 3.75), .5, 8); it.add(wear(v, -9, 7.0), f, (.95, .9, .8), PEARL); return it
def feather_band():
    it = Item(); band(it, 1.5, (.08, .07, .09), SPARKLE | MAIN, out=1.015, tilt=-13, y=6.4)
    for y0 in (0, 1.35): 
        a = np.linspace(0, 2 * math.pi, 110, endpoint=False)
        for t in a: v, f = ball((math.sin(t) * AX * 1.035, y0 + .08, math.cos(t) * AZ * 1.035), .2, 5); it.add(wear(v, -13, 6.4), f, (.93, .9, .84), PEARL)
    base = np.array([5.6, .9, 8.0])
    for k, (lean, length, tone) in enumerate(((-24, 13.5, .9), (-8, 16, .98), (9, 13, .84))):
        spine = smooth([(0, 0, 0), (0, length * .4, -.5), (.5, length * .75, -1.6), (1.6, length, -3.4)], 46); spine = rot(spine, z=-lean)
        v, f = tube(spine, np.linspace(.1, .02, 46), 5); it.add(wear(v + base, -13, 6.4), f, (tone, tone * .95, tone * .88), HAIR)
        for i in range(4, 46):
            t = i / 45; reach = 2.2 * math.sin(math.pi * min(1, .12 + t * .9)) ** .7
            for s in (-1, 1):
                p = spine[i]; d = rot(np.array([s * reach, reach * .75, 0]), z=-lean + rng.normal(0, 7)); q = [p, p + d * .5 + np.array([0, .12, .12]), p + d + np.array([0, -.35 * reach, -.35])]
                line = smooth(q, 5); w = np.array([.13, .12, .1, .07, .01]); vv = np.concatenate([np.stack([line + np.array([0, x, 0]) * 1 for x in (0,)])[0] - np.array([0, 1, 0]) * w[:, None], line + np.array([0, 1, 0]) * w[:, None]]); ff = [(a, a + 1, a + 6) for a in range(4)] + [(a, a + 6, a + 5) for a in range(4)]
                it.add(wear(vv + base, -13, 6.4), ff, np.array((tone, tone * .95, tone * .88)) * rng.uniform(.88, 1.04), HAIR)
    v, f = ball(base + np.array([0, 0, .55]), 1.0, 9, (1, 1.2, .5)); it.add(wear(v, -13, 6.4), f, (.15, .75, .62), GLOSS)
    for t in np.linspace(0, 2 * math.pi, 14, endpoint=False): v, f = ball(base + np.array([math.cos(t) * 1.05, math.sin(t) * 1.25, .5]), .17, 5); it.add(wear(v, -13, 6.4), f, (.95, .93, .9), SPARKLE)
    return it
def flat_cap():
    it = Item(); c = (.36, .33, .27)
    def puff(v, a, r): w = v.copy(); h = np.clip(v[..., 1] / 7, 0, 1); f = np.cos(a); w[..., 2] += 3.2 * h * np.clip(r, 0, 1) * np.where(f > 0, f, .1); w[..., 1] -= 2.6 * h * np.clip(f, 0, 1) * np.clip(r, 0, 1.2) ** 2; w[..., 1] += .16 * np.sin(a * 8) * h * np.clip(1.1 - r, 0, 1); return w
    v, f = lathe([(1.0, -.5), (1.02, .3), (1.12, 2.2), (1.13, 4.4), (1.02, 6.4), (.78, 7.7), (.42, 8.4), (0, 8.55)], 96, 34, puff, AX, AZ); it.add(wear(v, -8), f, c, CLOTH | MAIN); peak(it, c, 4.6, CLOTH | MAIN, tilt=-8, y=7.1, droop=1.8)
    v, f = ball((0, 8.5, .6), .55, 7, (1, .4, 1)); it.add(wear(v, -8), f, c, CLOTH | MAIN); return it
def peak(it, colour, length, kind, tilt=-11, y=7.3, droop=1.4, back=False, wide=64, curve=1.0):
    def shape(u, w):
        a = math.radians((u - .5) * 2 * wide); reach = length * (max(0, math.cos((u - .5) * math.pi)) ** .55) * w; x, z = math.sin(a) * AX * 1.0, math.cos(a) * AZ * 1.0
        return x * (1 + reach * .012), .35 - droop * (reach / length) ** 1.4 - curve * 1.9 * (abs(u - .5) * 2) ** 2.2 * w, z + reach
    for d in (0, .3):
        v, f = sheet(None, 41, 12, shape); v = v - np.array([0, d, 0]); v = rot(v, y=180) if back else v; it.add(wear(v, tilt, y), f, np.array(colour) * (1 if not d else .55), kind)
def cap(back=False, colour=(.75, .1, .12), front=None, flat=True):
    it = Item(); T = -13 if back else -2
    def dome(v, a, r): w = v.copy(); w[..., 1] *= 1 + .07 * np.cos(a) * np.clip(r, 0, 1); return w
    v, f = lathe([(1.0, -.6), (1.015, .3), (1.02, 2.3), (.99, 4.6), (.89, 6.9), (.67, 8.6), (.37, 9.5), (0, 9.8)], 96, 40, dome, AX, AZ); c = np.broadcast_to(np.array(colour, float), (len(v), 3)).copy()
    if front: c[(v[:, 2] > 1.5) & (np.abs(v[:, 0]) < 7.4)] = front
    seam = np.abs(((np.degrees(np.arctan2(v[:, 0] / AX, v[:, 2] / AZ)) + 360) % 60) - 30); c[seam > 28.6] *= .62; vv = rot(v, y=180) if back else v; it.add(wear(vv, T), f, c, CLOTH | (0 if front else MAIN))
    peak(it, colour, 7.0, CLOTH | MAIN, tilt=T, y=6.9, droop=3.0 if flat else 3.6, back=back, wide=62, curve=.55 if flat else 1.3)
    v, f = ball((0, 9.8, 0), .62, 7, (1, .45, 1)); it.add(wear(v, T), f, colour, CLOTH | MAIN)
    v, f = lathe([(1.022, -.6), (1.03, -.5), (1.03, .5), (1.022, .6)], 96, None, None, AX, AZ); it.add(wear(v, T), f, np.array(colour) * .7, CLOTH | MAIN); return it
def bucket():
    it = Item(); c = (.16, .3, .52)
    v, f = lathe([(1.03, 0), (1.0, 2), (.955, 5), (.9, 7.8), (.86, 8.3), (.5, 8.7), (0, 8.8)], 96, 36, None, AX, AZ); it.add(wear(v, -9), f, c, CLOTH | MAIN)
    def edge(v, a, r): w = v.copy(); w[..., 1] += .28 * np.sin(a * 5 + .6) * np.clip((r - 1.03) / .4, 0, 1) - .8 * np.cos(a) * np.clip((r - 1.03) / .4, 0, 1); return w
    v, f = lathe([(1.02, .1), (1.05, 0), (1.25, -1.9), (1.42, -3.7), (1.42, -3.95), (1.23, -2.2), (1.01, -.3)], 96, 26, edge, AX, AZ); o = np.sin((v[:, 1]) * 5.5) > .75; col = np.where(o[:, None], np.array(c) * .72, np.array(c)); it.add(wear(v, -9), f, col, CLOTH | MAIN); band(it, .25, np.array(c) * .6, CLOTH | MAIN, out=1.04, tilt=-9); return it
def beanie():
    it = Item(); c = (.2, .22, .27)
    rib = lambda amount: (lambda v, a, r: v * (1 + amount * np.sin(a * 60)[..., None] * np.array([1, 0, 1])))
    v, f = lathe([(1.03, -.5), (1.04, 2), (1.02, 5), (.93, 8), (.72, 10.6), (.42, 12), (.12, 12.5), (0, 12.4)], 240, 34, rib(.007), AX, AZ); it.add(wear(v, -14, 7.2), f, c, CLOTH | MAIN)
    v, f = lathe([(1.03, -1.2), (1.09, -1.1), (1.1, .5), (1.1, 2.3), (1.08, 2.8), (1.02, 2.7)], 240, 12, rib(.011), AX, AZ); it.add(wear(v, -14, 7.2), f, np.array(c) * .9, CLOTH | MAIN); return it
def pillbox():
    it = Item(); c = (.86, .42, .55)
    v, f = lathe([(0, .15), (.6, .1), (.72, 0), (.73, .3), (.735, 3.6), (.72, 4.1), (.66, 4.35), (.3, 4.5), (0, 4.5)], 80, None, None, AX, AZ); it.add(wear(v, -24, 9.9, -4.2), f, c, GLOSS | MAIN)
    ribbon_bow(it, np.array([0, 2.0, AZ * .755]), 1.6, np.array(c) * .8, GLOSS | MAIN, 0, -24, 9.9); it.v = [x if i < 1 else x + np.array([0, 0, -1.5]) for i, x in enumerate(it.v)]; return it
def headscarf():
    it = Item(); c = np.array((.78, .1, .12))
    def slope(v, a, r): w = v.copy(); w[..., 1] += 1.0 * np.cos(a); return w
    v, f = lathe([(1.0, -1.0), (1.035, -.8), (1.05, 1.0), (1.03, 2.8), (.99, 3.1)], 120, 16, slope, AX, AZ); a = np.arctan2(v[:, 0], v[:, 2]) * 9; col = np.tile(c, (len(v), 1)); dots = (np.sin(a * 2) > .55) & (np.sin(v[:, 1] * 3.6 + np.floor(a * 2 / math.pi)) > .35); col[dots] = (.97, .95, .9); it.add(wear(v, -16, 7.4), f, col, CLOTH)
    for s in (-1, 1): 
        v, f = sheet(None, 14, 9, lambda u, w: (s * (0.3 + 4.4 * u), .9 + 3.6 * u ** .8 + (w - .5) * (1.0 + 3.0 * math.sin(u * 2.6)), .9 * math.sin(u * 3) + .35 * math.cos(w * 6))); col = np.tile(c, (len(v), 1)); col[(np.arange(len(v)) * 7919 % 9) == 0] = (.97, .95, .9); it.add(wear(v + np.array([0, .6, AZ * 1.03]), -16, 7.4), f, col, CLOTH)
    v, f = ball((0, 2.0, AZ * 1.06), 1.05, 10, (1, 1.1, .8)); it.add(wear(v, -16, 7.4), f, c, CLOTH); return it
def flower_crown():
    it = Item()
    for t in np.linspace(0, 2 * math.pi, 46, endpoint=False):  # leaves
        p = np.array([math.sin(t) * AX * 1.02, rng.normal(.5, .35), math.cos(t) * AZ * 1.02]); v, f = sheet(None, 5, 7, lambda u, w: ((u - .5) * 1.1 * math.sin(math.pi * (.06 + .9 * w)), w * 2.3, .25 * math.sin(w * 3) + .1 - abs(u - .5) * .3)); v = rot(rot(v, z=rng.uniform(-115, 115)), y=math.degrees(t)) + p; it.add(wear(v, -14, 7.4), f, np.array((.2, .42, .16)) * rng.uniform(.7, 1.3), CLOTH)
    tones = [(.97, .95, .9), (.96, .76, .2), (.92, .42, .56), (.86, .3, .2), (.72, .56, .85)]
    for i, t in enumerate(np.linspace(0, 2 * math.pi, 17, endpoint=False)):
        r = rng.uniform(1.25, 1.95); c = np.array(tones[i % 5]); p = np.array([math.sin(t) * AX * 1.07, rng.normal(.75, .45), math.cos(t) * AZ * 1.07]); n = 9
        for layer, k in ((1.0, 1.0), (.66, .88)):
            for q in range(n): v, f = sheet(None, 5, 6, lambda u, w: ((u - .5) * r * .72 * layer * math.sin(math.pi * (.14 + .8 * w)) ** .7, .12 + w * r * layer, .5 * (1 - layer) + .42 * r * (.35 * w + .4 * (1 - layer)) - .2 * abs(u - .5))); v = rot(rot(v, z=q * 360 / n + layer * 31), y=math.degrees(t)) + p; it.add(wear(v, -14, 7.4), f, c * k * rng.uniform(.92, 1.05), CLOTH)
        v, f = ball((0, 0, .45), r * .3, 7, (1, 1, .6)); it.add(wear(rot(v, y=math.degrees(t)) + p, -14, 7.4), f, (.85, .6, .12), CLOTH)
    return it
def sweatband():
    it = Item(); v, f = lathe([(.99, -1.6), (1.03, -1.55), (1.05, -.8), (1.053, 0), (1.05, .8), (1.03, 1.55), (.99, 1.6)], 120, 20, None, AX, AZ); c = np.tile(np.array((.96, .96, .95)), (len(v), 1)); y = v[:, 1]; c[(y > .3) & (y < .75)] = (.9, .15, .35); c[(y < -.3) & (y > -.75)] = (.12, .35, .85); it.add(wear(v, -10, 6.9), f, c, CLOTH); return it
def headphones(big=True):
    it = Item(); a = np.linspace(-97, 97, 60); R = 13.2; c = (.1, .1, .11)
    arc = np.stack([np.sin(np.radians(a)) * 9.0, np.cos(np.radians(a)) * R + .7, np.full(60, -2.9)], -1); v, f = tube(arc, 1.0, 14, flat=.42, up=(0, 0, 1)); it.add(v, f, c, LEATHER | MAIN)
    arc2 = arc + np.stack([np.sin(np.radians(a)), np.cos(np.radians(a)), np.zeros(60)], -1) * .55; v, f = tube(arc2, .22, 8); it.add(v, f, (.8, .8, .82), METAL)
    for s in (-1, 1):
        for prof, col, kind in (([(0, 1.9), (2.6, 1.9), (3.5, 1.6), (3.9, .9), (3.9, .2), (3.4, 0)], c, GLOSS | MAIN), ([(3.2, .15), (4.1, 0), (4.25, -.7), (3.9, -1.4), (3.0, -1.5), (2.2, -1.2)], (.05, .05, .055), LEATHER), ([(0, 2.02), (1.9, 2.02), (2.05, 1.92)], (.82, .82, .84), METAL)):
            v, f = lathe(prof, 48, None if kind == METAL else 16); v = v[:, [1, 0, 2]] * np.array([s, 1.12, 1]); it.add(v + np.array([s * 9.0, .3, -3.0]), f, col, kind)
    return it

# ---- Glasses. Each is one lens shape, mirrored, bent around the face. ----
def eye_shape(kind, n=72):
    a = np.linspace(0, 2 * math.pi, n, endpoint=False); c, s = np.cos(a), np.sin(a); sup = lambda w, h, p: np.stack([w * np.sign(c) * np.abs(c) ** (2 / p), h * np.sign(s) * np.abs(s) ** (2 / p)], -1)
    if kind == 'round': return sup(2.35, 2.35, 2)
    if kind == 'cat': p = sup(2.75, 1.75, 2.6); up = np.clip(p[:, 0] / 2.75, 0, 1) ** 2 * np.clip(p[:, 1] / 1.75 + .5, 0, 1); p[:, 0] += .75 * up; p[:, 1] += 1.25 * up; return p
    if kind == 'way': p = sup(2.75, 2.05, 4); p[:, 0] *= 1 + .1 * p[:, 1] / 2; p[:, 1] += .22 * p[:, 0] / 2.7 * (p[:, 1] > 0); return p
    if kind == 'aviator': p = sup(2.95, 2.5, 2.7); low = np.clip(-p[:, 1] / 2.5, 0, 1); p[:, 0] = p[:, 0] * (1 - .28 * low) + .3 * low; p[:, 1] -= .35 * low; return p
    if kind == 'big': return sup(3.25, 2.95, 3.0) + np.array([.25, -.15])
    if kind == 'slim': return sup(2.7, 1.12, 2.5)
    if kind == 'rimless': p = sup(2.95, 1.75, 3.2); p[:, 0] *= 1 + .06 * p[:, 1]; return p
    if kind == 'brow': return sup(2.55, 2.0, 2.9)
    if kind == 'thick': return sup(2.7, 2.0, 4.2)
    if kind == 'shutter': p = sup(3.1, 2.15, 4.5); p[:, 0] *= 1 + .07 * p[:, 1] / 2; return p
def glasses(kind, rim, colour, rim_kind, tint, lens=LENS, gap=3.35, y=2.35, depth=1.0, half=False, main=True, cover=None):
    it = Item(); shape = eye_shape(kind); front = 6.75
    def place(p, s, dz=0.0): x = s * (gap + p[..., 0]); return np.stack([x, y + p[..., 1], front + dz - .034 * x ** 2], -1)
    flag = MAIN if main else 0
    for s in (-1, 1):
        n = len(shape); mid = shape.mean(0)
        if kind != 'shutter':
            rings = [mid + (shape - mid) * k for k in (0.02, .35, .7, .97)]; v = np.concatenate([place(r, s, .16 * (1 - k * k)) for r, k in zip(rings, (0, .35, .7, 1))]); t = np.clip((v[:, 1] - y + 2.4) / 4.8, 0, 1)[:, None]; it.add(v, grid(n, 4), np.array(tint[0]) * (1 - t) + np.array(tint[1]) * t, lens)
        else:
            for h in np.linspace(-1.7, 1.7, 6): v, f = tube(place(np.stack([np.linspace(-2.95, 2.95, 24) * (1 + .03 * h), np.full(24, h)], -1), s), .2, 8, flat=1.4); it.add(v, f, colour, rim_kind | flag)
        if rim:
            out = shape + (shape - mid) / np.linalg.norm(shape - mid, axis=1, keepdims=True) * rim * .5; r = np.full(n, rim)
            if half: r = np.where(shape[:, 1] > .25, rim, .16); out = np.where((shape[:, 1] > .25)[:, None], out, shape)
            v, f = tube(place(out, s), r * (.62 if rim > .3 else 1), 10, True, depth, up=(0, 0, 1)); col = np.tile(np.array(colour, float), (len(v), 1)); k = np.full(len(v), rim_kind | flag)
            if half: thin = np.repeat(shape[:, 1] <= .25, 10); col[thin] = (.83, .68, .36); k[thin] = METAL
            it.add(v, f, col, rim_kind | flag); it.m[-1] = k
        ex = shape[np.argmax(shape[:, 0] + .35 * shape[:, 1])]; hinge = place(ex[None], s)[0]; r = max(.13, rim * .62)
        path = smooth([hinge, hinge + np.array([s * .75, .02, -1.0]), (s * 8.15, hinge[1] * .5 + 1.2, -.5), (s * 8.35, 1.2, -4), (s * 8.2, -.6, -6.6)], 26); v, f = tube(path, np.linspace(r * 1.15, r * .7, 26), 8, flat=.55); it.add(v, f, colour, rim_kind | flag)
    inner = shape[np.argmin(shape[:, 0])]; b = place(np.array([[inner[0], .55 if kind not in ('slim',) else .15]]), 1)[0]
    if kind == 'aviator':
        for yy in (.7, 1.75): v, f = tube(smooth([(-b[0] - .3 * (yy > 1), y + yy, b[2]), (0, y + yy + (.12 if yy > 1 else .3), front + .1), (b[0] + .3 * (yy > 1), y + yy, b[2])], 16), .13, 8); it.add(v, f, colour, rim_kind | flag)
    else: v, f = tube(smooth([(-b[0], b[1], b[2]), (0, b[1] + .45, front + .15), (b[0], b[1], b[2])], 18), max(.13, rim * .6), 10); it.add(v, f, colour, rim_kind | flag)
    return it

# ---- Around the neck. The neck is a tube about 6 across, leaning forward. ----
def loop(rx, rz, y, drop, n, z=-4.2, front=0.0): a = np.linspace(0, 2 * math.pi, n, endpoint=False); c = np.cos(a); k = (c * .5 + .5) ** 1.6; up = np.clip((.55 - c) / 1.2, 0, 1) ** 1.3; return np.stack([np.sin(a) * (rx * (1 - .1 * k) * (1 - up) + 6.0 * up), y - drop * k + 4.2 * up, z + c * rz + front * k], -1)
def bowtie():
    it = Item(); c = np.array((.62, .06, .09)); at = np.array([0, -15.2, 3.6])
    for s in (-1, 1):
        for side in (0, 1): v, f = sheet(None, 14, 11, lambda u, w: (s * (.5 + 4.3 * u), (w - .5) * (1.5 + 2.6 * u ** .8 + .2 * math.sin(u * 9)), (.75 * math.sin(min(1, u * 1.15) * math.pi) + .1 + .13 * math.sin(w * 15) * (1 - u)) * (1 - 1.35 * side))); it.add(v + at, f, c * (.95 + .05 * side), GLOSS | MAIN)
    v, f = ball(at + np.array([0, 0, .45]), 1.0, 10, (.85, 1.05, .7)); it.add(v, f, c * .9, GLOSS | MAIN); v, f = tube(loop(6.2, 6.1, -14.0, 1.2, 60, -3.4), .5, 8, True, .3, up=(0, 1, 0)); it.add(v, f, c * .55, CLOTH | MAIN); return it
def pearls(turns=2):
    it = Item()
    for k in range(turns):
        p = loop(7.2 + k * 1.3, 7.0 + k * .8, -13.2, 4.2 + k * 5.0, 58 + 18 * k, front=1.6 + k * .9)
        for q in p: v, f = ball(q, .52, 7); it.add(v, f, (.96, .93, .87), PEARL)
    return it
def chain(medal=False):
    it = Item(); p = loop(7.6, 7.2, -13.2, 9.5, 64, front=3.0); gold = (.95, .72, .28)
    for i in range(64):
        t = p[(i + 1) % 64] - p[i - 1]; t /= np.linalg.norm(t); w = np.cross(t, (0, .3, 1)); w /= np.linalg.norm(w); u = np.cross(t, w); q = w if i % 2 else (w * .25 + u * .97); a = np.linspace(0, 2 * math.pi, 14, endpoint=False); ring = p[i] + np.cos(a)[:, None] * t * .72 + np.sin(a)[:, None] * q * .42; v, f = tube(ring, .17, 6, True, up=np.cross(t, q)); it.add(v, f, gold, METAL)
    if medal:
        c = p[0] + np.array([0, -2.6, .3]); v, f = lathe([(0, .3), (1.7, .3), (1.95, .22), (2.1, .32), (2.25, .22), (2.25, -.2), (0, -.25)], 40); v = v[:, [0, 2, 1]]; it.add(v + c, f[:: 1], gold, METAL)
        for k in range(8): a = k * math.pi / 4; v, f = tube([c + np.array([0, 0, .32]), c + np.array([math.cos(a) * 1.4, math.sin(a) * 1.4, .32])], .1, 5); it.add(v, f, gold, METAL)
    return it
def choker(): it = Item(); v, f = lathe([(1.0, 0), (1.02, .08), (1.02, 1.2), (1.0, 1.28)], 80, None, lambda v, a, r: v + np.stack([np.zeros_like(a), -1.6 * (np.cos(a) * .5 + .5), np.zeros_like(a)], -1), 6.7, 6.5); it.add(v + np.array([0, -12.9, -3.7]), f, (.05, .05, .06), CLOTH | MAIN); v, f = ball((0, -14.4, 3.2), .55, 9, (1, 1.2, .6)); it.add(v, f, (.85, .85, .88), METAL); return it
def neckerchief():
    it = Item(); c = np.array((.2, .42, .7)); path = loop(6.7, 6.6, -14.0, 2.6, 110, -3.7); n = 26; v = []  # rolled cloth: a flat band with folds that run along it
    for i, p in enumerate(path):
        out = np.array([p[0], 0, p[2] + 3.7]); out /= np.linalg.norm(out) + 1e-9; t = 2 * math.pi * i / 110
        for k in range(n): b = 2 * math.pi * k / n; fold = 1 + .14 * math.sin(b * 5 + 2.2 * math.sin(t * 3) + t * 2); v.append(p + out * math.cos(b) * .62 * fold + np.array([0, 1, 0]) * math.sin(b) * 1.45 * fold)
    it.add(np.array(v), grid(n, 110, True, True), c, CLOTH | MAIN)
    for s, long in ((-1, 5.2), (1, 6.4)): v, f = sheet(None, 13, 16, lambda u, w: (s * (.15 + 2.6 * w) + (u - .5) * (1.1 + 3.2 * w), -long * w - .5 * abs(u - .5) * w, .5 * math.sin(w * 2.6) + .3 * math.sin(u * 11 + w * 2) * (.3 + w))); it.add(v + np.array([0, -16.7, 4.0]), f, c * (.95 if s > 0 else .85), CLOTH | MAIN)
    v, f = ball((0, -16.5, 4.1), 1.15, 14, (1.05, 1, .85)); v = v * 1.0; v[:, 0] += .1 * np.sin(v[:, 1] * 6); it.add(v, f, c * .95, CLOTH | MAIN); return it
def hoops(): 
    it = Item(); a = np.linspace(0, 2 * math.pi, 40, endpoint=False)
    for s in (-1, 1): v, f = tube(np.stack([np.full(40, s * 8.35) + np.sin(a) * .15, -4.6 + np.cos(a) * 2.1, -3.0 + np.sin(a) * 2.1 * .9], -1) + np.array([0, 0, .4]), .17, 8, True, up=(1, 0, 0)); it.add(v, f, (.95, .74, .32), METAL)
    return it

# ---- Moustaches: hundreds of short hairs that start on the lip. ----
def moustache(width, thick, droop, colour, n, curl=0.0, parting=.25):
    it = Item(); c = np.array(colour)
    lip = lambda x: 5.95 - .055 * x * x + .25 * math.exp(-(x / 1.1) ** 2)  # how far forward the lip is
    for i in range(n):
        s = 1 if i % 2 else -1; u = rng.beta(1.05, 1.15); x = s * (parting + u * width); h = thick * (1 - .62 * u ** 1.4); y0 = -2.35 - droop * u ** 1.6 + rng.uniform(-.5, .5) * h; L = (.75 + .95 * u) * (.55 + thick * .55) * rng.uniform(.8, 1.2); a = math.radians(-62 + 46 * u + rng.normal(0, 7)); d = np.array([s * math.cos(a), math.sin(a)]); pts = []
        for t in np.linspace(0, 1, 5): xx = x + d[0] * L * t; yy = y0 + d[1] * L * t + curl * u ** 2 * t * t * 1.4; pts.append((xx, yy, lip(xx) + .12 + .34 * math.sin(t * 2.4) * thick + rng.uniform(0, .1)))
        line = np.array(pts); side = np.array([-d[1], d[0], 0]) * np.array([1, 1, 0]); w = (.075 * np.array([.8, 1, .9, .6, .05]))[:, None]; v = np.concatenate([line - side * w, line + side * w]); it.add(v, [(a, a + 1, a + 6) for a in range(4)] + [(a, a + 6, a + 5) for a in range(4)], c * rng.uniform(.65, 1.35), HAIR | MAIN)
    return it

BLACK, GOLD, SILVER = (.045, .042, .045), (.93, .73, .36), (.8, .8, .83)
ITEMS = {
    'fedora': fedora, 'boater': boater, 'tophat': tophat, 'cloche': cloche, 'featherband': feather_band, 'flatcap': flat_cap, 'cowboy': cowboy, 'pillbox': pillbox, 'headscarf': headscarf, 'flowers': flower_crown, 'sweatband': sweatband,
    'bucket': bucket, 'cap': lambda: cap(), 'capback': lambda: cap(True, (.1, .12, .2)), 'trucker': lambda: cap(False, (.12, .2, .42), (.93, .93, .9), False), 'beanie': beanie, 'headphones': headphones,
    'round': lambda: glasses('round', .15, GOLD, METAL, ((.75, .35, .12), (.55, .2, .1))), 'cateye': lambda: glasses('cat', .42, (.62, .05, .12), GLOSS, ((.1, .1, .12), (.06, .06, .08))), 'browline': lambda: glasses('brow', .5, (.1, .055, .03), GLOSS, ((.9, .93, .95), (.86, .9, .93)), half=True),
    'wayfarer': lambda: glasses('way', .46, BLACK, GLOSS, ((.09, .1, .11), (.03, .03, .035))), 'aviator': lambda: glasses('aviator', .14, GOLD, METAL, ((.5, .36, .2), (.12, .08, .05))), 'oversized': lambda: glasses('big', .36, (.42, .2, .07), GLOSS, ((.85, .5, .2), (.4, .18, .08)), gap=3.6, y=2.1),
    'shutter': lambda: glasses('shutter', .4, (.95, .2, .55), GLOSS, ((0, 0, 0), (0, 0, 0)), gap=3.55), 'slim': lambda: glasses('slim', .13, BLACK, METAL, ((.05, .05, .06), (.03, .03, .04)), y=2.2), 'rimless': lambda: glasses('rimless', 0, SILVER, METAL, ((.85, .45, .65), (.5, .2, .55)), gap=3.5), 'thick': lambda: glasses('thick', .5, BLACK, GLOSS, ((.93, .95, .97), (.9, .93, .96))),
    'bowtie': bowtie, 'pearls': pearls, 'chain': chain, 'medallion': lambda: chain(True), 'choker': choker, 'neckerchief': neckerchief, 'hoops': hoops,
    'pencil': lambda: moustache(2.7, .42, .55, (.1, .07, .05), 420, parting=.35), 'handlebar': lambda: moustache(3.5, .95, .5, (.2, .12, .07), 900, 1.5), 'seventies': lambda: moustache(3.4, 1.25, 1.7, (.17, .1, .06), 1100, parting=.05),
}
def shadows(v, f, n):  # how open each point is to the light, from 48 rays
    tree = BVHTree.FromPolygons([Vector(p) for p in v], [tuple(int(i) for i in t) for t in f]); d = rng.normal(size=(48, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); out = np.empty(len(v))
    for i in range(len(v)):
        hit = 0; m = Vector(n[i]); p = Vector(v[i]) + m * .06
        for q in d: q = Vector(q); q = q if q.dot(m) > 0 else -q; hit += tree.ray_cast(p, q, 6.0)[0] is not None
        out[i] = 1 - hit / 48
    return out
def save(name, make, folder):
    v, f, c, m = make().done(); a, b, d = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; fn = np.cross(b - a, d - a); keep = np.linalg.norm(fn, axis=1) > 1e-9; f, fn = f[keep], fn[keep]; n = np.zeros_like(v)
    for k in range(3): np.add.at(n, f[:, k], fn)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; hair = (m & 15) == HAIR; soft = shadows(v, f, n); soft[hair] = np.clip(.45 + .55 * soft[hair], 0, 1); lo, hi = v.min(0), v.max(0); assert len(v) < 65536, (name, len(v))
    pos = np.round((v - lo) / (hi - lo + 1e-9) * 65535).astype('<u2'); body = np.zeros(len(v), dtype=[('p', '<u2', 3), ('m', '<u2'), ('n', 'i1', 4), ('c', 'u1', 4)]); body['p'] = pos; body['m'] = m; body['n'][:, :3] = np.round(n * 127); body['c'][:, :3] = np.round(np.clip(c, 0, 1) * 255); body['c'][:, 3] = np.round(soft * 255)
    with open(os.path.join(folder, name + '.bin'), 'wb') as o: o.write(struct.pack('<2I6f', len(v), f.size, *lo, *(hi - lo))); o.write(body.tobytes()); o.write(f.astype('<u2').tobytes())
    print(name, len(v), len(f), os.path.getsize(os.path.join(folder, name + '.bin')) // 1024, 'KB', np.round(lo, 1), np.round(hi, 1), flush=True)
if __name__ == '__main__':
    folder = sys.argv[1]; os.makedirs(folder, exist_ok=True)
    for n in (sys.argv[2:] or ITEMS): save(n, ITEMS[n], folder)
