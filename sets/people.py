# Smooth stylised figures, made from simple rounded shapes melted together. No real person is used.
import numpy as np, math, random
def cone(P, a, b, ra, rb):   # distance to a rounded limb from a to b
    a = np.asarray(a, 'f4'); b = np.asarray(b, 'f4'); d = b - a; t = np.clip(((P - a) @ d) / max(1e-6, float(d @ d)), 0, 1); return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def egg(P, c, r): r = np.asarray(r, 'f4'); q = (P - np.asarray(c, 'f4')) / r; k = np.linalg.norm(q, axis=-1); return (k - 1) * float(r.min())
def melt(ds, k):
    out = ds[0]
    for d in ds[1:]: h = np.clip(.5 + .5 * (out - d) / k, 0, 1); out = out * (1 - h) + d * h - k * h * (1 - h)
    return out
def bend(a, b, l1, l2, way):   # where the knee or elbow goes
    a, b, way = (np.asarray(v, 'f8') for v in (a, b, way)); d = b - a; L = min(np.linalg.norm(d), (l1 + l2) * .999); u = d / max(1e-6, np.linalg.norm(d)); x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = math.sqrt(max(0, l1 * l1 - x * x)); w = way - u * (way @ u); w /= max(1e-6, np.linalg.norm(w)); return a + u * x + w * h, a + u * L
def pose(t=0, kind=0):
    s = math.sin; c = math.cos; p = t * 2 * math.pi; q = {}
    hip = np.array([.075 * s(p), 0, .93 - .035 * abs(c(p))]); q['hip'] = hip; tilt = .1 * s(p); q['chest'] = hip + [-.05 * s(p), -.02, .37]; q['neck'] = q['chest'] + [-.02 * s(p), -.005, .17]; q['head'] = q['neck'] + [.035 * s(p + .5), -.03, .16]
    for side in (-1, 1):
        sh = q['chest'] + [side * .185, 0, .1 - side * tilt * .3]; hp = hip + [side * .095, 0, -side * tilt * .3]; lift = max(0, side * s(p)); foot = np.array([side * (.17 + .05 * lift), -.02 - .1 * lift, .075 + .09 * lift]); knee, foot = bend(hp, foot, .44, .42, (side * .25, -1, 0))
        if kind == 0: hand = sh + ([.2 * side + .12, -.18, .5 + .05 * s(p * 2)] if side > 0 else [-.3, -.16, -.22 + .05 * s(p * 2)]) if s(p) >= 0 else sh + ([-.2 - .12, -.18, .5 + .05 * s(p * 2)] if side < 0 else [.3, -.16, -.22 + .05 * s(p * 2)])
        elif kind == 1: hand = sh + [side * (.12 + .1 * s(p)), -.08, .5 + .06 * s(p + side)]
        elif kind == 2: hand = sh + [side * (.2 + .05 * s(p)), -.3, -.12 + .16 * s(p * 2 + side)]
        else: hand = sh + [side * .1, -.08 * side * s(p), -.52]
        q[side] = (sh, *bend(sh, hand, .29, .27, (side * .8, .5, -.6)), hp, knee, foot)
    if kind == 0:   # the raised arm swaps smoothly from side to side
        for side in (-1, 1):
            k = .5 + .5 * math.tanh(3 * side * s(p)); sh = q[side][0]; up = sh + np.array([side * .3, -.18, .47 + .05 * s(p * 2)]); dn = sh + np.array([-side * .02 + side * .2, -.26, -.28]); hand = up * k + dn * (1 - k) + np.array([side * .22, -.1, 0]) * (4 * k * (1 - k)); q[side] = (sh, *bend(sh, hand, .29, .27, (side * .9, .4, -.5)), *q[side][3:])
    return q
def body(q, res=.014, flares=True, hair=0, slim=1):
    from skimage.measure import marching_cubes
    lo = np.array([-.85, -.62, -.02]); n = np.ceil(np.array([1.7, 1.1, 2.3]) / res).astype(int); g = np.stack(np.meshgrid(*[lo[i] + res * np.arange(n[i]) for i in range(3)], indexing='ij'), -1).astype('f4'); s = slim
    skin = [egg(g, q['head'], (.082, .1, .118)), cone(g, q['neck'] + [0, 0, -.05], q['head'] + [0, 0, -.05], .052, .05)]; top = [egg(g, q['chest'] + [0, 0, .02], (.17 * s, .105, .2)), cone(g, q['hip'] + [0, 0, .08], q['chest'], .118 * s, .13 * s)]; leg = [egg(g, q['hip'], (.155 * s, .115, .12))]; shoe = []
    for side in (-1, 1):
        sh, el, ha, hp, kn, ft = q[side]; top += [cone(g, sh, el, .056, .046), cone(g, el, el + (ha - el) * .55, .046, .043)]; skin += [cone(g, el + (ha - el) * .5, ha, .038, .03), egg(g, ha + (ha - el) * .16, (.036, .036, .055))]
        leg += [cone(g, hp, kn, .088 * s, .058), cone(g, kn, ft + [0, .01, .03], .05, .098 if flares else .05)]; shoe += [cone(g, ft + [0, .03, -.03], ft + [side * .02, -.14, -.045], .045, .036)]
    if hair: skin_h = egg(g, q['head'] + [0, .025, .045], (.15, .15, .15) if hair == 1 else (.1, .118, .12))
    else: skin_h = egg(g, q['head'] + [0, .02, .03], (.088, .1, .1))
    parts = [melt(skin, .03), melt(top, .05), melt(leg, .04), melt(shoe, .02), skin_h]; d = melt(parts[:2], .012); d = melt([d, parts[2]], .012); d = np.minimum(np.minimum(d, parts[3]), np.maximum(parts[4], -(g[..., 2] - q['head'][2] + .045 + (g[..., 1] - q['head'][1] + .03) * .9)))
    v, f, _, _ = marching_cubes(d, 0); ij = np.clip(np.round(v[f].mean(1)).astype(int), 0, np.array(d.shape) - 1); which = np.stack([p[ij[:, 0], ij[:, 1], ij[:, 2]] for p in parts]); which[4] += .006; return v * res + lo, f, which.argmin(0)
