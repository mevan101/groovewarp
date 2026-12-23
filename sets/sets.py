# The sets themselves. Lights in group 'base' stay on; 'a' and 'b' take turns on the beat.
from kit import *
import os
FONTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sets', 'fonts')
SETS = {}
def set_(f): SETS[f.__name__] = f; return f

@set_
def disco():
    room(16, 9, 6, mat('#0c0714', .35), mat('#050507', .12), mat('#08060c', .8)); sky('#120820', '#120820', .15)
    cols = ['#ff2d8a', '#ffb020', '#22c8ff', '#7a3cff', '#22e08a', '#ff5a1f']
    for i in range(-7, 7):
        for j in range(-5, 8):
            k = (i * 3 + j * 5) % 6; box(i * 1.05 + .52, j * 1.05 + .5, 0, 1.0, 1.0, .06, mat(cols[k], .16, emit=.75 if (i + j) % 2 else .55, group='a' if (i * 7 + j * 3) % 3 else 'b', coat=1), .015)
    b = ball(0, 4.6, 4.35, .78, mat('#f4f4ff', .06, 1), 4, flat=True); cyl(0, 4.6, 5.1, .015, .9, mat('#888888', .3, 1))
    for i, x in enumerate((-6, -3.6, 3.6, 6)):
        for k in range(9): box(x, 8.7, .3 + k * .6, .34, .1, .42, mat(cols[(k + i) % 6], emit=4, group='ab'[(k + i) % 2]), .03)
    for i in range(10):
        a = i / 10 * 6.283; beam(math.cos(a) * .6, 4.6 + math.sin(a) * .5, 4.35, (math.cos(a) * 8, 4.6 + math.sin(a) * 5.5, random.uniform(-.5, 3)), .03, .42, cols[i % 6], 'ab'[i % 2], .55)
    for i, (x, c) in enumerate(((-4.6, '#ff2d8a'), (4.6, '#22c8ff'), (-1.8, '#ffb020'), (1.8, '#7a3cff'))): lamp('SPOT', x, 2, 5.7, 900, c, 'ab'[i % 2], .1, (0, 4.6, 4.35), 22); lamp('SPOT', x, 6, 5.7, 700, c, 'ab'[(i + 1) % 2], .15, (x * .6, 8, 0), 50)
    crowd(7.4, 13, 13, mat('#08060c', .6)); lamp('AREA', 0, -1, 5, 420, '#c070ff', 'base', 4, (0, 8, 2)); lamp('AREA', -6, 8, 4, 500, '#ff2d8a', 'a', 4, (0, 5, 1)); lamp('AREA', 6, 8, 4, 500, '#2a8aff', 'b', 4, (0, 5, 1))

@set_
def ballroom():
    gold = mat('#c8963c', .28, 1); room(18, 11, 7.5, mat('#4a1c1a', .7, kind='plaster', color2='#5f2a22'), mat('#8a5228', .16, kind='wood', color2='#4c2810', scale=1.4, bump=.08, coat=.6), mat('#d8c39a', .7)); sky('#2a1a10', '#2a1a10', .3)
    for i in range(-4, 5):
        x = i * 2.1; box(x, 10.7, 0, .42, .5, 6.6, mat('#e8d8b4', .5, kind='plaster', color2='#cdb98e'), .04); box(x, 10.62, 0, .56, .66, .5, gold, .03); box(x, 10.62, 6.2, .62, .7, .4, gold, .04)
        for k in range(3): box(x + (k - 1) * .13, 10.42, .6, .05, .06, 5.5, gold, .01)
        if i < 4:
            xx = x + 1.05; box(xx, 10.9, .9, 1.2, .08, 3.7, mat('#ffd9a0', .1, .9), .02)
            for r in (.95, .72, .5): torus(xx, 10.8, 4.7, r * .72, .03, gold, (math.pi / 2, 0, 0))
            for a in range(9): t = math.pi * a / 8; tube([(xx, 10.78, 4.7), (xx + math.cos(t) * .68, 10.78, 4.7 + math.sin(t) * .68)], .012, gold)
        cyl(x, 10.3, 2.55, .05, .28, gold, .11); ball(x, 10.3, 2.98, .13, mat('#ffd9a0', emit=14, group='ab'[i % 2]), 3); lamp('POINT', x, 10.05, 3.1, 60, '#ffb764', 'ab'[i % 2], .12)
    for cx, cy, s in ((-3.6, 6, 1), (3.6, 6, 1), (0, 8, .9)):
        cyl(cx, cy, 5.9, .02, 1.6, gold)
        for r, z, n in ((.95 * s, 5.25, 14), (.62 * s, 5.6, 10), (.3 * s, 5.95, 6)):
            torus(cx, cy, z, r, .025, gold)
            for i in range(n): a = i / n * 6.283; ball(cx + math.cos(a) * r, cy + math.sin(a) * r, z + .1, .045, mat('#ffe2b0', emit=22), 2, sz=1.5); ball(cx + math.cos(a) * r, cy + math.sin(a) * r, z - .12, .04, mat('#ffffff', .02, .3, alpha=.5), 2, sz=1.8)
        lamp('POINT', cx, cy, 5.2, 420, '#ffc27a', 'base', .5)
    for x in (-7.6, 7.6): curtain(x - 1, x + 1, 9.8, 0, 6.6, mat('#7a1420', .75), 1.4, .13)
    for x, y in ((-6.6, 6.6), (6.6, 6.6), (-5.2, 8.6), (5.2, 8.6)): table(x, y, mat('#f3ead8', .8), '#ffb050', .5); chair(x - .75, y, gold, mat('#7a1420', .8), 1.57); chair(x + .75, y, gold, mat('#7a1420', .8), -1.57)

@set_
def cellar():
    br = mat('#7c3a26', .85, kind='brick', color2='#3a2c24', bump=.9); room(13, 8, 4.2, br, mat('#4a2c18', .35, kind='wood', color2='#2a170b', bump=.15), mat('#1c120c', .9)); sky('#1a0f08', '#1a0f08', .2)
    brass = mat('#c99a45', .22, 1); black = mat('#0a0a0b', .12, coat=1)
    for x in (-4.4, 0, 4.4):
        for k in range(17):
            a = math.pi * k / 16; o = box(x + math.cos(a) * 1.75, 7.8, 1.9 + math.sin(a) * 1.75, .3, .5, .34, mat('#8d4a30', .85, kind='brick', color2='#3a2c24', bump=.9), .02); o.rotation_euler[1] = -a
        box(x, 7.95, 0, 3.2, .06, 1.95, mat('#1a0e0a', .9), 0)
    for x in (-5.2, -.0, 5.2): cyl(x, 7.3, 2.3, .05, .16, brass, .1); ball(x, 7.3, 2.52, .09, mat('#ffb45e', emit=22, group='ab'[int(x) % 2]), 3); lamp('POINT', x, 7.0, 2.6, 70, '#ff9a40', 'ab'[int(x) % 2], .1)
    box(0, 6.2, 0, 7.4, 3, .3, mat('#2b180c', .3, kind='wood', color2='#170c05'), .02); curtain(-3.4, 3.4, 7.5, .3, 3.6, mat('#5e0f1a', .8), 1.7, .1)
    # A grand piano, a double bass, drums and a microphone.
    v = [(-3.0, 5.3), (-1.5, 5.3), (-1.5, 6.0), (-1.75, 6.5), (-2.1, 6.9), (-2.6, 7.0), (-3.0, 6.7)]
    n = len(v); mesh([(a, b, .95) for a, b in v] + [(a, b, 1.28) for a, b in v], [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], black)
    lid = mesh([(a, b, 0) for a, b in v], [tuple(range(n))], black); lid.location = (0, 0, 1.3); lid.rotation_euler = (0, 0, 0); box(-2.25, 5.18, .95, 1.4, .22, .1, mat('#f4f0e6', .2, coat=1), .005)
    for a, b in ((-2.9, 5.4), (-1.6, 5.4), (-2.5, 6.8)): cyl(a, b, .3, .05, .66, black, .035)
    ball(2.7, 6.6, .95, .36, mat('#8a4a18', .2, coat=1), 4, sy=.35, sz=1.25); ball(2.7, 6.6, 1.45, .27, mat('#8a4a18', .2, coat=1), 4, sy=.35, sz=1.1); box(2.7, 6.5, 1.6, .06, .05, 1.0, black, .01)
    dr = mat('#b01a28', .15, .4, coat=1); cyl(1.1, 6.7, .72, .34, .3, dr, rot=(math.pi / 2, 0, 0)); torus(1.1, 6.53, .72, .34, .018, brass, (math.pi / 2, 0, 0)); cyl(1.1, 6.52, .72, .325, .01, mat('#efe6d2', .6), rot=(math.pi / 2, 0, 0))
    for a, b, z, r in ((.6, 6.4, .85, .17), (1.55, 6.4, .8, .2), (1.1, 6.55, 1.12, .15)): cyl(a, b, z, r, .16, dr); torus(a, b, z + .16, r, .01, brass)
    for a, b, z in ((.35, 6.7, 1.45), (1.9, 6.7, 1.5)): cyl(a, b, z, .24, .015, brass, .02); cyl(a, b, .3, .01, z - .3, brass)
    cyl(0, 5.3, .3, .012, 1.35, brass); ball(0, 5.27, 1.7, .05, mat('#cccccc', .25, 1), 3, sz=1.5); cyl(0, 5.3, .3, .14, .02, brass)
    lamp('SPOT', -2, 2.2, 4, 520, '#ffd19a', 'a', .1, (-1.8, 6.3, .9), 38); lamp('SPOT', 2, 2.2, 4, 520, '#7aa2ff', 'b', .1, (1.6, 6.4, .9), 38); lamp('SPOT', 0, 2, 4, 380, '#ffe2bd', 'base', .1, (0, 5.6, 1.2), 30)
    beam(-2, 3.8, 4.1, (-1.8, 6.3, .4), .05, .7, '#ffce8c', 'a', .22); beam(2, 3.8, 4.1, (1.6, 6.4, .4), .05, .7, '#86a8ff', 'b', .22)
    lamp('AREA', 0, 1, 4, 260, '#ffb878', 'base', 4, (0, 7, 1))
    for x, y in ((-4.6, 3.6), (4.6, 3.8), (-5.4, 5.6), (5.5, 5.8)): table(x, y, mat('#3a2010', .25, coat=.5), '#ff9d3a'); chair(x - .6, y + .1, mat('#2a170c', .4), mat('#5e0f1a', .7), 1.57); chair(x + .62, y, mat('#2a170c', .4), mat('#5e0f1a', .7), -1.4)
    return dict(cam=(0, -1.0, 1.4), look=(0, 6, 1.7))

@set_
def diner():
    chrome = mat('#dfe5ea', .08, 1); red = mat('#c4142a', .22, coat=.8); teal = mat('#7fd0c4', .45, kind='plaster', color2='#74c4b8'); room(13, 7.4, 3.5, teal, mat('#f1ede2', .12, kind='check', color2='#121316', scale=2.2, coat=.7), mat('#efece2', .8)); sky('#7fa6d8', '#ffb98a', .5, mid='#f08a7a')
    for x in (-4.2, 0, 4.2):
        box(x, 7.36, 1.25, 3.2, .06, 1.5, mat('#ff9a78', emit=1.1), 0); box(x, 7.3, 1.05, 3.2, .1, .42, mat('#2b3a63', emit=.25), 0)
        for z in (1.2, 2.72): box(x, 7.28, z, 3.35, .12, .07, chrome, .02)
        for a in (-1.65, 0, 1.65): box(x + a, 7.28, 1.2, .06, .12, 1.55, chrome, .02)
    for k in range(3): box(0, 7.33, .55 + k * .09, 13, .05, .035, chrome, .01)
    for i, (z, c) in enumerate(((3.05, '#ff3d7a'), (3.18, '#38e0ff'))): box(0, 7.15, z, 12.6, .05, .04, mat(c, emit=9, group='ab'[i]), .015); lamp('AREA', 0, 6.6, z, 130, c, 'ab'[i], 3, (0, 5, 0))
    for x in (-4.3, -1.45, 1.45, 4.3):
        for d, s in ((-.62, 1), (.62, -1)):
            box(x + d, 6.2, 0, .5, 1.5, .44, red, .06); box(x + d * 1.42, 6.2, .3, .16, 1.55, .95, red, .07)
            for q in range(5): box(x + d * 1.33 , 5.58 + q * .31, .5, .1, .26, .68, mat('#efe9dc', .3, coat=.6) if q % 2 else red, .05)
            box(x + d * 1.42, 6.2, 1.24, .19, 1.57, .04, chrome, .015)
        box(x, 6.2, .72, .66, 1.45, .045, mat('#f4f2ea', .15, coat=.8), .02); box(x, 6.2, .715, .69, 1.48, .035, chrome, .015); cyl(x, 6.2, 0, .05, .72, chrome); cyl(x + .1, 6.6, .765, .03, .16, mat('#c4142a', .3)); cyl(x - .1, 6.62, .765, .03, .16, mat('#e8b321', .3))
        cyl(x, 6.0, 2.1, .2, .16, red, .05); ball(x, 6.0, 2.1, .06, mat('#fff0d0', emit=25), 3); cyl(x, 6, 2.25, .008, 1.3, chrome); lamp('POINT', x, 6, 2.0, 55, '#ffe0b0', 'base', .1)
    # The jukebox.
    jx = 5.35; wood = mat('#7a3a14', .2, kind='wood', color2='#4a1f08', coat=1); box(jx, 5.0, 0, 1.0, .65, 1.15, wood, .06); cyl(jx, 5.0, 1.15, .5, .65, wood, rot=(math.pi / 2, 0, 0)); cyl(jx, 4.66, 1.15, .38, .03, mat('#ffcf70', emit=3, group='a'), rot=(math.pi / 2, 0, 0))
    for i, c in enumerate(('#ff5a2a', '#ffd23a', '#46e0c0')):
        r = .47 - i * .045; tube([(jx - r, 4.64, .15)] + [(jx + math.cos(math.pi - math.pi * k / 20) * r, 4.64, 1.15 + math.sin(math.pi * k / 20) * r) for k in range(21)] + [(jx + r, 4.64, .15)], .017, mat(c, emit=7, group='ab'[i % 2]))
    box(jx, 4.66, .2, .6, .03, .55, chrome, .02); lamp('POINT', jx - .2, 4.1, 1.1, 40, '#ffa050', 'a', .3)
    for x in (-5.5, -4.6, 2.6, 3.5): cyl(x, 3.6, 0, .19, .03, chrome); cyl(x, 3.6, 0, .035, .7, chrome); cyl(x, 3.6, .68, .19, .1, red); torus(x, 3.6, .7, .19, .014, chrome)
    lamp('AREA', 0, 1.5, 3.4, 260, '#fff1dc', 'base', 4, (0, 3.5, 0))
    return dict(cam=(0, -1.4, 1.4), look=(0, 6, 1.55))

def shelf(x, y, z, w, n, m, items, d=.3, gap=.42):
    for k in range(n):
        box(x, y, z + k * gap, w, d, .03, m); q = x - w / 2 + .06
        while q < x + w / 2 - .06: q += items(q, y - .02, z + k * gap + .03)
def bottles(x, y, z):
    h = random.uniform(.2, .32); m = mat(random.choice(('#2f6b2a', '#8a4a12', '#d8c79a', '#6b1420', '#1d4c66')), .06, coat=1); cyl(x, y, z, .036, h * .65, m, n=16); cyl(x, y, z + h * .65, .034, h * .2, m, .013, n=16); cyl(x, y, z + h * .8, .013, h * .2, m, n=12); return random.uniform(.09, .13)
def books(x, y, z):
    w = random.uniform(.025, .06); box(x, y, z, w, .2, random.uniform(.2, .31), mat(random.choice(('#7a2a22', '#24425e', '#c9a24a', '#3d5a3a', '#e3d7be', '#1c1c22', '#94522c')), .7), .004); return w + .006
def drums(x, y, z, color='#101014', s=1):
    br = mat('#d0a045', .2, 1); ch = mat('#d8dce2', .12, 1); sh = mat(color, .15, .3, coat=1); hd = mat('#efe9dc', .5); R = (math.pi / 2, 0, 0)
    cyl(x, y, z + .32 * s, .32 * s, .42 * s, sh, rot=R); cyl(x, y - .22 * s, z + .32 * s, .3 * s, .01, hd, rot=R); torus(x, y - .21 * s, z + .32 * s, .32 * s, .018, ch, R)
    for a, b, c, r, h in ((-.28, .05, .68, .15, .2), (.16, .05, .7, .16, .22), (.62, -.12, .3, .21, .36), (-.58, -.18, .55, .18, .14)): cyl(x + a * s, y + b * s, z + c * s, r * s, h * s, sh); torus(x + a * s, y + b * s, z + (c + h) * s, r * s, .01, ch); cyl(x + a * s, y + b * s, z + (c + h) * s, r * s * .97, .005, hd)
    for a, b, c, r in ((-.85, .1, 1.05, .2), (-.5, .35, 1.4, .26), (.75, .3, 1.35, .28)): cyl(x + a * s, y + b * s, z + c * s, r * s, .03, br, .03); cyl(x + a * s, y + b * s, z, .012, c * s, ch, n=10)
def amp(x, y, z, color='#0e0e10', grill='#2a2622'):
    m = mat(color, .6, kind='plaster', color2='#1a1a1e', scale=9); box(x, y, z, .75, .36, .74, m, .02); box(x, y - .185, z + .05, .67, .01, .64, mat(grill, .9, kind='plaster', color2='#15120f', scale=20)); box(x, y, z + .76, .75, .3, .26, m, .02); box(x, y - .155, z + .86, .67, .01, .1, mat('#b9975a', .3, 1))
    for k in range(7): cyl(x - .26 + k * .085, y - .165, z + .91, .016, .02, mat('#111111', .3), rot=(math.pi / 2, 0, 0), n=12)
    ball(x + .3, y - .17, z + .91, .012, mat('#ff2a1a', emit=20), 2)
def mic(x, y, z=0): m = mat('#c8ccd2', .2, 1); cyl(x, y, z, .013, 1.42, m, n=12); cyl(x, y, z, .16, .025, mat('#151517', .4, .8)); ball(x, y - .02, z + 1.47, .05, m, 3, sz=1.3)
def truss(x0, x1, y, z, m, d=.16):
    for a in (0, d * 2):
        for b in (0, d * 2): tube([(x0, y + a, z + b), (x1, y + a, z + b)], .022, m)
    n = int((x1 - x0) / .4)
    for i in range(n): u = x0 + (x1 - x0) * i / n; v = x0 + (x1 - x0) * (i + 1) / n; tube([(u, y, z), (v, y, z + d * 2)], .011, m); tube([(u, y, z + d * 2), (v, y + d * 2, z + d * 2)], .011, m)
def can(x, y, z, to, color, group, power=600, strength=.35, wide=.7, angle=28):
    m = mat('#0d0d0f', .4, .5); d = (Vector(to) - Vector((x, y, z))).normalized(); o = cyl(x, y, z, .11, .3, m, .14, rot=(.001, 0, 0)); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); p = Vector((x, y, z)) + d * .16; ball(*p, .09, mat(color, emit=18, group=group), 3); lamp('SPOT', *p, power, color, group, .08, to, angle); beam(*p, to, .06, wide, color, group, strength)
def windows(x0, x1, y, z0, z1, color, chance=.35, sx=.55, sz=.75, groups=('base',), side=None):
    z = z0
    while z < z1:
        x = x0
        while x < x1:
            if random.random() < chance:
                c = random.choice(color); g = random.choice(groups)
                box(x, y, z, sx * .55, .03, sz * .55, mat(c, emit=random.choice((1.5, 3)), group=g), 0) if side is None else box(side, x, z, .03, sx * .55, sz * .55, mat(c, emit=2, group=g), 0)
            x += sx
        z += sz
def house(x, y, w, h, color, trim='#d9cfbd', front='brick', lit=.5, door=None):
    m = mat(color, .9, kind=front, color2='#b8a898' if front == 'brick' else color, bump=.6); box(x, y + 2, 0, w, 4, h, m, 0); t = mat(trim, .7); box(x, y - .06, h - .25, w + .2, .4, .3, t, .02); n = max(2, int(w / 1.5))
    for f in range(int((h - .8) / 2.7)):
        for i in range(n):
            xx = x - w / 2 + w * (i + .5) / n; z = f * 2.7 + 1.1; on = random.random() < lit
            if door is not None and f == 0 and i == door: box(xx, y - .03, 0, 1.05, .12, 2.35, t, .02); box(xx, y - .07, 0, .85, .12, 2.15, mat(random.choice(('#7a1f1a', '#1f4a5a', '#2a5a35')), .4), .02); continue
            box(xx, y - .04, z - .1, .98, .14, .1, t, .01); box(xx, y - .04, z + 1.42, .98, .14, .12, t, .01); box(xx, y - .01, z, .8, .06, 1.42, mat('#ffbe6e', emit=random.choice((.8, 1.6))) if on else mat('#141c28', .05, .4), 0); box(xx, y - .05, z, .035, .06, 1.42, t, 0); box(xx, y - .05, z + .7, .8, .06, .035, t, 0)
def road(c='#1b1c20', wet=.18, c2='#2c2d31'): floor(mat(c, wet, kind='plaster', color2=c2, scale=1.4, bump=.5, coat=.35), 80, 60, 20)

@set_
def neon():
    road('#0b0b12', .07, '#15141f'); wall(-20, 9, 20, 9, 9, mat('#1a1226', .8, kind='brick', color2='#0c0914', bump=.9)); sky('#0a0618', '#2a0f3c', .25); pk, cy, vi = '#ff2f92', '#24e2ff', '#8a3dff'
    for i, r in enumerate((3.1, 2.8, 2.5)): tube([(math.cos(t / 48 * 6.283) * r, 8.7, 3.4 + math.sin(t / 48 * 6.283) * r) for t in range(48)], .04, mat((pk, vi, cy)[i], emit=13, group='aba'[i]), True)
    for s in (-1, 1):
        for k in range(4): x = s * (4.2 + k * .55); tube([(x, 8.7 - k * .5, .1), (x, 8.7 - k * .5, 4.6 + k * .4), (x + s * 1.2, 8.7 - k * .5, 5.6 + k * .4)], .035, mat((pk, cy, vi, pk)[k], emit=12, group='ab'[k % 2]))
        for k in range(3):   # arcade cabinets
            x = s * (5.4 + k * 1.0); y = 6.6 - k * .5; rz = -s * .45; b = mat('#14121c', .3, coat=.6); box(x, y, 0, .75, .8, 1.85, b, .03, rz); box(x - s * .18, y - .4, 1.0, .58, .05, .5, mat((cy, pk, '#ffd23a')[k], emit=2.6, group='ab'[k % 2]), .01, rz); box(x - s * .18, y - .4, 1.58, .62, .06, .18, mat((pk, '#ffd23a', cy)[k], emit=5, group='ba'[k % 2]), .01, rz); box(x - s * .22, y - .52, .82, .66, .3, .09, b, .02, rz)
    lamp('AREA', 0, 7.6, 3.4, 420, pk, 'a', 4, (0, 0, .5)); lamp('AREA', -6, 6, 3, 260, cy, 'b', 2.5, (0, 1, .5)); lamp('AREA', 6, 6, 3, 260, vi, 'b', 2.5, (0, 1, .5)); lamp('AREA', 0, 1, 5, 420, '#8a4aff', 'base', 4, (0, 9, 3))

@set_
def arena():
    m = mat('#9a9ca4', .3, 1); floor(mat('#0a0a0c', .14, coat=.5), 40, 40, 8); wall(-20, 11, 20, 11, 12, mat('#070709', .9)); sky('#05060c', '#05060c', .1); box(0, 8, 0, 14, 5, .9, mat('#101013', .3), .03); C = ('#2f6bff', '#ff3a2a', '#ffb12a', '#c43dff')
    for y, z in ((6.2, 6.3), (9.6, 7.2)): truss(-8.5, 8.5, y, z, m)
    for i in range(8): x = -7 + i * 2; can(x, 6.3, 6.15, (x * .45 + (-1) ** i * 1.6, 5.5, 0), C[i % 4], 'ab'[i % 2], 1000, .4, .75)
    for i in range(6): x = -5.5 + i * 2.2; can(x, 9.8, .95, (x * 1.9, 7.5, 8.5), C[(i + 2) % 4], 'ba'[i % 2], 300, .42, .7)
    for i in range(6): x = (-5.3, -4.5, -3.7, 3.7, 4.5, 5.3)[i]; amp(x, 9.6, .9); amp(x, 9.6, 1.95)
    drums(0, 9.3, 1.35, '#a01420', 1.15); box(0, 9.4, .9, 3, 2.2, .45, mat('#0c0c0f', .4), .02); mic(0, 6.6, .9); mic(-2, 6.9, .9); mic(2, 6.9, .9)
    for x in (-8, 8):
        for k in range(4): speaker(x, 6.6, 3 + k * .75, 1.4, .72, .7)
    for i in range(7): box(-3 + i, 5.7, .92, .45, .35, .26, mat('#0a0a0c', .6), .03)
    crowd(4.6, 17, 17, mat('#040405', .7), 1.7, .75); crowd(3.5, 12, 18, mat('#040405', .7), 1.62, .7); lamp('AREA', 0, 10.5, 5, 900, '#8fb0ff', 'base', 6, (0, 6, 1)); lamp('AREA', 0, 3, 7, 700, '#9ab0ff', 'base', 6, (0, 9, 2)); lamp('AREA', 0, 10.6, 3, 900, '#ff5a3a', 'a', 8, (0, 4, 1)); lamp('AREA', 0, 10.6, 3, 900, '#4a6aff', 'b', 8, (0, 4, 1))

@set_
def club():
    room(10, 7, 3.4, mat('#17130f', .9, kind='brick', color2='#090807', bump=1), mat('#1b1815', .3, kind='plaster', color2='#0d0c0b', scale=2), mat('#050505', .95)); sky('#0a0504', '#0a0504', .1); box(0, 5.9, 0, 7, 2.4, .5, mat('#0e0c0b', .5, kind='wood', color2='#1d1712'), .02)
    for i in range(46):
        w = random.uniform(.35, .6); h = w * 1.4; s = random.choice((0, 0, 1, -1)); c = random.choice(('#e8e0cc', '#d9361f', '#e6c321', '#d8d8d8', '#f08cb4', '#1a1a1a')); z = random.uniform(.5, 2.5); m = mat(c, .85, kind='plaster', color2=random.choice(('#1a1a1a', '#6b6456')), scale=random.choice((1.6, 2.4)), bump=0)
        box(random.uniform(-4.6, 4.6), 6.97 - i * .0006, z, w, .01, h, m, 0) if s == 0 else box(s * (4.97 - i * .0006), random.uniform(1, 6.6), z, .01, w, h, m, 0)
    amp(-2.6, 6.3, .5); amp(-1.75, 6.4, .5); amp(2.5, 6.3, .5, grill='#4a1410'); drums(.2, 6.25, .5, '#c9c4b8'); mic(0, 5.05, .5); mic(1.8, 5.2, .5)
    for i, x in enumerate((-3, -1, 1, 3)): can(x, 4.3, 3.2, (x * .4, 6.2, .5), ('#ff2414', '#ffe0b0', '#ff2414', '#2f6bff')[i], 'abab'[i], 420, .38, .55, 42)
    tube([(-4.9, 5, 3.1), (4.9, 5, 3.05)], .05, mat('#3a3a3c', .4, .8)); tube([(-4.8, 0, 2.9), (-4.8, 7, 2.9)], .07, mat('#4a4542', .5, .8)); crowd(3.6, 9, 9.4, mat('#060505', .7), 1.68, .6); lamp('POINT', 4.3, 2.5, 2.9, 90, '#ff5a2a', 'base', .1); lamp('POINT', -4.3, 3, 2.9, 90, '#4a6aff', 'base', .1); lamp('AREA', 0, 1, 3.2, 170, '#ffb890', 'base', 3, (0, 6, .8)); lamp('AREA', 0, 6.6, 3.2, 160, '#ff4a2a', 'a', 4, (0, 5, 0)); lamp('AREA', 0, 6.6, 3.2, 160, '#5a7aff', 'b', 4, (0, 5, 0))
    return dict(cam=(0, -1.4, 1.4), look=(0, 6, 1.6))

@set_
def warehouse():
    con = mat('#6e6f73', .75, kind='plaster', color2='#46474c', scale=1.2, bump=.6); floor(mat('#3b3c40', .22, kind='plaster', color2='#232428', scale=1.1, coat=.2), 40, 40, 10); wall(-9, 16, 9, 16, 7, con); wall(-9, -6, -9, 16, 7, con); wall(9, -6, 9, 16, 7, con); floor(mat('#2c2d31', .9), 18, 24, 6, 7); sky('#070a12', '#070a12', .15)
    for y in (4, 8, 12, 15.5):
        for x in (-6, 6): box(x, y, 0, .7, .7, 7, con, .03)
        box(0, y, 6.3, 18, .5, .7, con, .03); tube([(-9, y + 1.4, 6.1), (9, y + 1.4, 6.1)], .12, mat('#7f868d', .3, .9))
    G = ('#21ff7a', '#25d6ff', '#ff2ba0')
    for i in range(15): x = -5 + i * 10 / 14; tube([(0, 14.5, 3.2), (x * 3.2, -4, 3.9 + (i % 3) * .8)], .009, mat(G[0], emit=55, group='a'))
    for s, c in ((-1, G[1]), (1, G[2])):
        for i in range(8): tube([(s * 6.4, 13.5, 5.2), (-s * (i * 2.2 - 3), -2, .4 + i * .55)], .008, mat(c, emit=50, group='b'))
    for i, x in enumerate((-4, -1.4, 1.4, 4)): can(x, 14.6, 5.9, (x * 1.6, 5, 0), '#d8e8ff', 'ab'[i % 2], 1500, .5, 1.5)
    box(0, 14, 0, 4, .9, 1.1, mat('#0c0c0e', .5), .03); speaker(-3.2, 14, 0, 1.2, 2.6, .9); speaker(3.2, 14, 0, 1.2, 2.6, .9); crowd(9, 14, 12, mat('#050608', .7), 1.7, .6); crowd(6.6, 10, 13, mat('#050608', .7), 1.65, .4); lamp('AREA', 0, 15, 5.5, 700, '#7fa8ff', 'base', 8, (0, 5, 1))

@set_
def theatre():
    red = mat('#8e0f1c', .7); gold = mat('#c9963a', .28, 1); floor(mat('#6d3f1e', .2, kind='wood', color2='#3c1f0d', bump=.1, coat=.5), 24, 24, 6); wall(-12, 9.2, 12, 9.2, 9, mat('#2a060a', .9)); sky('#120506', '#120506', .15); curtain(-7, 7, 8, 0, 6.6, red, 1.05, .2)
    for s in (-1, 1): curtain(s * 6.4 - 1.6, s * 6.4 + 1.6, 6.4, 0, 7, mat('#74091a', .7), 1.2, .22); box(s * 8.3, 6, 0, .9, .8, 7.4, gold, .06); ball(s * 8.3, 5.6, 5.2, .5, gold, 3, sy=.3, sz=1.3)
    for k in range(7):
        x = -6 + k * 2; v = []; f = []
        for j in range(9):
            for i in range(17): u = i / 16; w = j / 8; v.append((x - 1.05 + 2.1 * u, 6.0 + .13 * math.sin(w * 22), 7.0 - (1.05 * math.sin(math.pi * u) + .15) * w))
        for j in range(8):
            for i in range(16): a = j * 17 + i; f.append((a, a + 1, a + 18, a + 17))
        mesh(v, f, red, True); tube([(x - 1.05 + 2.1 * i / 16, 5.98, 7.0 - 1.05 * math.sin(math.pi * i / 16) - .15) for i in range(17)], .035, gold)
    for i in range(15): x = -7 + i; cyl(x, 4.4, 0, .1, .07, gold, .13); ball(x, 4.45, .1, .06, mat('#ffdc9a', emit=20, group='ab'[i % 2]), 3)
    lamp('SPOT', -5, -3, 7, 2600, '#ffe2b4', 'a', .1, (-1.8, 8, 2.2), 26, .15); lamp('SPOT', 5, -3, 7, 2600, '#ffc9a0', 'b', .1, (1.8, 8, 2.2), 26, .15); lamp('SPOT', 0, -3, 7, 1500, '#fff0d8', 'base', .1, (0, 7, 1), 52, .8); mic(0, 6.4)
    lamp('AREA', 0, 0, 6, 700, '#ffd0a0', 'base', 6, (0, 8, 3))

@set_
def concerthall():
    gold = mat('#d0a045', .3, 1); cream = mat('#e9ddc4', .6, kind='plaster', color2='#dccda9'); floor(mat('#9a6232', .2, kind='wood', color2='#6b3d1a', bump=.08, coat=.5), 26, 30, 8); wall(-10, 14, 10, 14, 12, cream); wall(-10, -6, -10, 14, 12, cream); wall(10, -6, 10, 14, 12, cream); floor(cream, 20, 24, 4, 12); sky('#2a2016', '#2a2016', .3)
    for i in range(21): x = -4 + i * .4; h = 3 + 2.4 * abs(math.cos(i * .45)) + (1.2 if i in (0, 20) else 0); cyl(x, 13.3, 3.4, .15, h, mat('#dfe2e6', .15, 1), n=20); cyl(x, 13.3, 3.0, .04, .4, mat('#dfe2e6', .15, 1), .15, n=20)
    box(0, 13.4, 2.6, 9.4, .9, .5, mat('#6b3414', .3, kind='wood', color2='#3a1a08', coat=.6), .05)
    for s in (-1, 1):
        for z in (2.6, 5.6):
            for k in range(4): y = 3 + k * 2.8; box(s * 9.4, y, z, 1.4, 2.6, .8, mat('#f0e4ca', .5), .12); box(s * 8.68, y, z + .76, .06, 2.6, .08, gold, .02); ball(s * 8.6, y, z + .38, .22, gold, 3, sx=.25); box(s * 9.8, y, z + .8, .3, 2.3, 1.7, mat('#6e0f1c', .85), .05); ball(s * 8.6, y + 1.3, z + 1.1, .09, mat('#ffd59a', emit=20, group='ab'[k % 2]), 3)
    for r in range(4):
        for i in range(8 + r * 2):
            a = math.pi * (i + .5) / (8 + r * 2); x = -math.cos(a) * (2.6 + r * 1.15); y = 8.4 + math.sin(a) * (.8 + r * .95); box(x, y, r * .16, .42, .42, .46, mat('#151214', .5), .02); box(x, y + .2, r * .16 + .46, .42, .04, .42, mat('#151214', .5), .02); box(x * .9, y - .5, r * .16 + .95, .4, .02, .3, mat('#0c0c0d', .4), .01).rotation_euler[0] = -.5; cyl(x * .9, y - .48, 0, .012, r * .16 + 1, mat('#0c0c0d', .4), n=8)
    for x in (-4.6, 4.6): cyl(x, 7, 8.4, .02, 3.6, gold); [ball(x + math.cos(i / 16 * 6.283) * 1.1, 7 + math.sin(i / 16 * 6.283) * 1.1, 8.4, .06, mat('#ffe2b0', emit=26), 2, sz=1.5) for i in range(16)]; torus(x, 7, 8.3, 1.1, .04, gold); lamp('POINT', x, 7, 8.1, 900, '#ffd29a', 'base', .6)
    lamp('SPOT', 0, 1, 11, 2400, '#ffe8c4', 'a', .3, (0, 12, 4), 50); lamp('AREA', 0, 5, 11.5, 900, '#ffdcae', 'b', 5, (0, 8, 0))

@set_
def barn():
    w = mat('#6b4424', .8, kind='wood', color2='#38200f', bump=.6); floor(mat('#7c5330', .55, kind='wood', color2='#4a2d15', bump=.3), 20, 26, 6); wall(-7, 10, 7, 10, 6, mat('#5e3a1e', .85, kind='wood', color2='#2f1b0c', bump=.7)); sky('#1c120a', '#1c120a', .25)
    for i in range(-24, 25): box(i * .29, 9.95, 0, .02, .05, 6, mat('#120a05', 1), 0)
    for s in (-1, 1): wall(s * 7, -6, s * 7, 10, 6, w); [box(s * 6.85, y, 0, .28, .28, 5.4, w, .02) for y in (2, 5, 8)]
    for y in (2, 5, 8):
        box(0, y, 5.2, 14, .26, .3, w, .02)
        for s in (-1, 1): tube([(s * 6.7, y, 3.8), (s * 5.3, y, 5.25)], .1, w)
    for k in range(4): a = (-6.6, 1.8 + k * 2.3, 4.9); b = (6.6, 2.6 + k * 2.2, 4.8); string(a, b, 18, .75, ['#ffbf66'], .042, 12)
    for x, y, z, r in ((-5.6, 7.4, 0, .1), (-4.5, 8.2, 0, -.2), (-5.4, 8.6, .48, .05), (5.4, 7.8, 0, .2), (4.3, 8.7, 0, -.1), (5.5, 8.8, .48, .3), (5.9, 5.9, 0, 1.4)): box(x, y, z, 1.05, .55, .47, mat('#c99b45', .95, kind='wood', color2='#8c6420', scale=3, bump=.9), .04, r)
    for x in (-2.6, 2.6): cyl(x, 8.4, 0, .33, .9, mat('#7a4a20', .5, kind='wood', color2='#4c2a0f')); [torus(x, 8.4, z, .335, .018, mat('#3a3836', .4, .9)) for z in (.15, .45, .75)]; cyl(x, 8.4, .9, .06, .2, mat('#c9c4b4', .3, .8)); ball(x, 8.4, 1.16, .07, mat('#ffb050', emit=26), 3)
    torus(0, 9.75, 3.6, .75, .05, mat('#4a2e18', .7), (math.pi / 2, 0, 0)); [tube([(0, 9.75, 3.6), (math.cos(i * .524) * .75, 9.75, 3.6 + math.sin(i * .524) * .75)], .025, mat('#4a2e18', .7)) for i in range(12)]
    lamp('AREA', 0, 5, 5, 260, '#ffb468', 'base', 6, (0, 6, 0)); lamp('POINT', -3, 6, 4, 160, '#ffa850', 'a', .5); lamp('POINT', 3, 6, 4, 160, '#ffa850', 'b', .5); lamp('AREA', 0, -3, 4, 60, '#ffcf9a', 'base', 3, (0, 4, 0))
    lamp('AREA', 0, 1, 5, 420, '#ffbe78', 'base', 5, (0, 9, 1.5))
    return dict(cam=(0, -1.6, 1.4), look=(0, 6, 2.1))

@set_
def lounge():
    pan = mat('#7a4522', .45, kind='wood', color2='#4a2611', bump=.2); floor(mat('#a5622c', .95, kind='plaster', color2='#8a4a1c', scale=18, bump=1), 16, 20, 4); wall(-6, 6.6, 6, 6.6, 3.1, pan); wall(-6, -6, -6, 6.6, 3.1, pan); wall(6, -6, 6, 6.6, 3.1, mat('#d8a040', .8)); floor(mat('#e8dcc0', .9), 12, 14, 0, 3.1); sky('#3a2412', '#3a2412', .25)
    for i in range(-19, 20): box(i * .31, 6.58, 0, .014, .04, 3.1, mat('#2a1408', .9), 0)
    sofa(-1.2, 5.6, 3.0, mat('#c4682a', .85, kind='plaster', color2='#a8521c', scale=14)); 
    for x, c in ((-2.3, '#e3b23a'), (-.1, '#7a3a1c')): box(x, 5.45, .56, .46, .16, .44, mat(c, .9), .08).rotation_euler[0] = -.3
    for i, c in enumerate(('#e0562a', '#e8a62a', '#7a3a1c')): torus(-1.2, 6.5, 2.05, .62 - i * .2, .075, mat(c, .6), (math.pi / 2, 0, 0))
    box(2.6, 6.1, 0, 2.2, .5, .62, mat('#8a4f24', .3, kind='wood', color2='#5a2e10', coat=.4), .02); box(2.2, 6.1, .62, .62, .42, .12, mat('#c8c4ba', .25, .7), .02); cyl(2.14, 6.08, .74, .16, .012, mat('#0a0a0a', .2)); cyl(2.14, 6.08, .752, .055, .003, mat('#e0562a', .5)); tube([(2.44, 6.2, .78), (2.42, 6.0, .78), (2.24, 5.98, .77)], .008, mat('#dddddd', .2, 1))
    for x in (1.2, 4.05): speaker(x, 6.15, 0, .5, .95, .4)
    for i in range(20): box(2.85 + i * .032, 6.05, .62, .012, .3, .31, mat(random.choice(('#c4682a', '#e8dcc0', '#24425e', '#7a1f1a', '#e3b23a')), .6), 0)
    cyl(-3.6, 6.0, 0, .15, .03, mat('#c99a45', .3, 1)); cyl(-3.6, 6.0, 0, .015, 1.45, mat('#c99a45', .3, 1)); cyl(-3.6, 6.0, 1.4, .3, .38, mat('#ffb258', emit=2.4), .17); lamp('POINT', -3.6, 5.8, 1.55, 90, '#ffa24a', 'base', .15)
    for x, y in ((4.9, 5.7), (-5.1, 5.6)):
        cyl(x, y, 0, .2, .4, mat('#d8c8a8', .7), .26); [tube([(x, y, .4), (x + math.cos(i * 2.4) * .25, y + math.sin(i * 2.4) * .2, 1.0), (x + math.cos(i * 2.4) * .6, y + math.sin(i * 2.4) * .4, 1.2 + (i % 4) * .13)], .012, mat('#2c5a24', .6)) or ball(x + math.cos(i * 2.4) * .62, y + math.sin(i * 2.4) * .4, 1.18 + (i % 4) * .13, .2, mat('#2f6b2a', .45), 2, sz=.12, sx=1.2) for i in range(11)]
    for i, c in enumerate(('#ff7a2a', '#ff3a6a', '#ffd23a')): cyl(3.5 + i * .22, 6.1, .62, .045, .3, mat(c, emit=5, group='aba'[i]), .03)
    lamp('POINT', 3.7, 5.6, 1.2, 60, '#ff6a3a', 'a', .2); lamp('POINT', 0, 5, 2.8, 70, '#ffb868', 'b', .3); lamp('AREA', 0, -2, 3, 80, '#ffd8a8', 'base', 3, (0, 4, .5))
    lamp('AREA', 0, 1, 3, 130, '#ffcf98', 'base', 4, (0, 6, .8))
    return dict(cam=(0, -0.3, 1.4), look=(0, 6, 1.35))

@set_
def bedroom():
    wal = mat('#33395c', .85, kind='plaster', color2='#2c3152'); floor(mat('#6a4a30', .5, kind='wood', color2='#4a3020'), 14, 18, 3); wall(-5, 6, 5, 6, 3, wal); wall(-5, -6, -5, 6, 3, wal); wall(5, -6, 5, 6, 3, wal); floor(mat('#20243c', .9), 10, 12, 0, 3); sky('#141a35', '#33305e', .5)
    box(-.4, 5.99, 1.05, 2.5, .03, 1.55, mat('#1c2a4e', .1, emit=.7), 0); [box(-.4 + random.uniform(-1.15, 1.15), 5.96, 1.07 + random.uniform(0, 1.0), random.uniform(.03, .06), .01, random.uniform(.04, .08), mat(random.choice(('#ffcf7a', '#8ad0ff', '#ff8aa8')), emit=6, group=random.choice('ab')), 0) for _ in range(70)]
    for x in (-1.65, -.4, .85): box(x, 5.94, 1.0, .07, .09, 1.66, mat('#e8e0d4', .5), .01)
    for z in (1.0, 2.6): box(-.4, 5.94, z, 2.57, .1, .07, mat('#e8e0d4', .5), .01)
    for s in (-1.95, 1.15): curtain(s - .3, s + .3, 5.86, .4, 2.8, mat('#a8607a', .85), 2.4, .05)
    box(-.4, 5.5, .7, 2.5, .72, .05, mat('#a87848', .4, kind='wood', color2='#7a5028'), .02); [box(x, 5.5, 0, .06, .6, .7, mat('#7a5028', .5), .01) for x in (-1.55, .75)]; box(.1, 5.55, .75, .5, .04, .32, mat('#0f1118', .2), .01); box(.1, 5.525, .77, .46, .01, .28, mat('#7a9aff', emit=1.8), 0); cyl(-1.2, 5.6, .75, .09, .02, mat('#d8a040', .4)); tube([(-1.2, 5.6, .76), (-1.3, 5.62, 1.1), (-1.05, 5.5, 1.25)], .012, mat('#d8a040', .4, .5)); cyl(-1.0, 5.46, 1.12, .11, .14, mat('#d8a040', .4), .04); lamp('POINT', -1.0, 5.42, 1.05, 45, '#ffb25a', 'base', .05)
    shelf(3.2, 5.82, .5, 1.7, 5, mat('#8a5c34', .5, kind='wood', color2='#5e3c1e'), books); box(-3.7, 4.8, 0, 2.0, 2.3, .4, mat('#5a4030', .6), .03); box(-3.7, 4.75, .38, 1.95, 2.2, .24, mat('#e0d6cc', .9), .1); box(-3.7, 4.2, .5, 2.0, 1.4, .18, mat('#c87a5a', .95, kind='plaster', color2='#b0664a', scale=6), .08); box(-3.7, 5.6, .6, .8, .4, .2, mat('#f2ead8', .9), .09)
    string((-4.8, 5.9, 2.7), (-.4, 5.9, 2.85), 16, .22, ['#ffc66a'], .024, 12); string((-.4, 5.9, 2.85), (4.8, 5.9, 2.7), 18, .22, ['#ffc66a'], .024, 12)
    for i, (c, x, z) in enumerate((('#d9565a', -3.3, 1.6), ('#e8b84a', -4.0, 1.9), ('#5aa8a0', 2.0, 1.9))): box(x, 5.97, z, .5, .015, .68, mat(c, .8, kind='plaster', color2='#f0e6d4', scale=2.2, bump=0), .003)
    lamp('AREA', 0, -2, 2.8, 45, '#ffb8a0', 'base', 3, (0, 4, .5)); lamp('POINT', 2.4, 4.8, 2.2, 30, '#ff7ab0', 'a', .3); lamp('POINT', -2.4, 4.6, 2.2, 30, '#7a8aff', 'b', .3)
    lamp('AREA', 0, 1, 2.9, 150, '#d8a8ff', 'base', 3, (0, 6, .8))
    return dict(cam=(0, -0.2, 1.4), look=(0, 6, 1.45))

@set_
def block():
    road(); sky('#101634', '#5a2f4e', .45, mid='#2a2550')
    for x, w, h, c, d in ((-8.8, 5, 9, '#7a3626', 1), (-4, 4.4, 10.6, '#8c5a3a', 2), (.6, 4.6, 9.4, '#6e2f24', 0), (5.2, 4.4, 11.2, '#94664a', 1), (9.8, 4.6, 9, '#7a3a2a', 0)): house(x, 11, w, h, c, lit=.5, door=d); [box(x - w / 2 + w * (d + .5) / max(2, int(w / 1.5)), 10.55 - k * .28, 0, 1.4, .3, .45 - k * .15, mat('#8f857a', .8), .02) for k in range(3)]
    floor(mat('#55524f', .7, kind='plaster', color2='#3c3a38', scale=2), 40, 3, 9.7, .06)
    for x in (-6.5, 6.5): tube([(x, 8.6, 0), (x, 8.6, 4.2), (x * .93, 8.3, 4.6)], .05, mat('#16181a', .4, .8)); ball(x * .92, 8.25, 4.5, .15, mat('#ffc680', emit=26), 3); lamp('POINT', x * .92, 8.2, 4.3, 420, '#ffb060', 'base', .15)
    for k in range(4): string((-9, 4.5 + k * 1.7, 5), (9, 5.2 + k * 1.6, 5.2), 22, .9, ['#ff5a5a', '#ffd25a', '#5ad0ff', '#ff8ae0'], .055, 12)
    speaker(-4.4, 7.2, 0, 1.0, 1.7, .8, .3); speaker(-4.4, 7.2, 1.72, .9, .8, .7, .3); speaker(4.4, 7.4, 0, 1.0, 1.7, .8, -.3); speaker(4.4, 7.4, 1.72, .9, .8, .7, -.3)
    bb = mat('#1c1d21', .35); box(0, 7.4, 0, 2.2, .7, .85, mat('#3a2c22', .6, kind='wood', color2='#241910'), .02); [cyl(x, 7.35, .86, .16, .03, mat('#0a0a0a', .2)) for x in (-.6, .6)]; box(0, 7.3, .85, .34, .3, .1, bb, .01)
    lamp('AREA', -3, 6, 5, 340, '#ff6a8a', 'a', 3, (0, 7, 0)); lamp('AREA', 3, 6, 5, 340, '#5ab8ff', 'b', 3, (0, 7, 0)); lamp('AREA', 0, -3, 5, 90, '#ffcf9a', 'base', 4, (0, 5, 0))

@set_
def beach():
    floor(mat('#c79a68', .95, kind='plaster', color2='#9a6f45', scale=1.6, bump=1), 80, 18, 2); floor(mat('#1d4a66', .05, kind='plaster', color2='#16384f', scale=.8, bump=.7), 200, 120, 71, -.03); sky('#27407c', '#ff8a4a', 1.0, mid='#e8607a'); ball(0, 88, 7, 5.5, mat('#ff9a3a', emit=1.7), 5)
    for i in range(3): tube([(-40 + k * 2, 10.6 + i * .5 + .22 * math.sin(k * .9 + i), .0) for k in range(41)], .05, mat('#ffe8d0', .6))
    for x, y, h, l in ((-5.6, 7.4, 6.2, .5), (-7.6, 9, 7.2, .2), (5.8, 8, 6.6, -.5), (8.4, 9.8, 7.4, -.2)): palm(x, y, h, lean=l)
    for s in (-1, 1): [cyl(s * (3.4 + k * 1.6), 6.4 + k * .5, 0, .035, 1.4, mat('#5a3a1c', .8)) and ball(s * (3.4 + k * 1.6), 6.4 + k * .5, 1.55, .12, mat('#ff9a30', emit=16, group='ab'[k % 2]), 3, sz=1.8) and lamp('POINT', s * (3.4 + k * 1.6), 6.1 + k * .5, 1.7, 90, '#ff8a30', 'ab'[k % 2], .15) for k in range(3)]
    string((-5.7, 7.3, 3.8), (5.8, 7.9, 3.9), 22, 1.0, ['#ffd27a', '#ff7a9a', '#7ad8ff'], .06, 12); lamp('AREA', 0, 14, 4, 900, '#ff9a5a', 'base', 8, (0, 2, 0)); lamp('AREA', 0, -4, 5, 160, '#ffc0a0', 'base', 5, (0, 4, 0))

@set_
def garden():
    floor(mat('#2f4a20', .95, kind='plaster', color2='#1a2f12', scale=9, bump=1), 50, 40, 12); sky('#0f1838', '#4a3a68', .5, mid='#2a2a58'); g = [mat(c, .8, kind='plaster', color2='#1c3a16', scale=7, bump=1) for c in ('#3f7a30', '#2c5e26', '#558a3a')]
    for i in range(34): a = -9 + i * .55; leaves(a, 11 + random.uniform(-.5, 1), random.uniform(.4, 1.6), random.uniform(.9, 1.4), g[i % 3], 900)
    for x, y in ((-6.4, 8.6), (6.6, 8.8), (-2.4, 13), (3, 13.4)): tube([(x, y, 0), (x + .1, y, 1.6), (x, y, 3)], .16, mat('#3c2a1a', .9, kind='plaster', color2='#22170d', scale=6)); [leaves(x + random.uniform(-1.2, 1.2), y + random.uniform(-.8, .8), 3.7 + random.uniform(-.7, 1.1), random.uniform(.7, 1.1), g[i % 3], 700) for i in range(12)]
    for k in range(4): string((-6.4, 7.6 + k * .9, 3.9), (6.6, 7.8 + k * .8, 4), 24, .95, ['#ffcf80'], .04, 12)
    [ball(x, y, z, .24, mat(c, emit=3.2, group='ab'[i % 2]), 3, sz=1.1) for i, (x, y, z, c) in enumerate(((-3.6, 7, 3.1, '#ff8a5a'), (-1.4, 8, 2.75, '#ffd06a'), (1.2, 7.4, 2.85, '#ff6a8a'), (3.4, 8, 3.0, '#ffd06a'), (0, 9.4, 3.3, '#8ad0ff')))]
    for x, y in ((-4.2, 6.4), (4.4, 6.6), (-2.6, 9)): table(x, y, mat('#e8e0d0', .8), '#ffb050', .45); [chair(x + s * .75, y, mat('#d8d0c0', .5), mat('#f0e8da', .7), -s * 1.57) for s in (-1, 1)]
    [ball(random.uniform(-8, 8), random.uniform(5, 10), random.uniform(.05, .16), .05, mat(random.choice(('#ffffff', '#ffb0c8', '#ffe070')), .7), 2) for _ in range(130)]
    lamp('AREA', 0, 7.5, 4.2, 330, '#ffb870', 'base', 6, (0, 7, 0)); lamp('POINT', -3, 6.6, 2.8, 110, '#ff8a5a', 'a', .3); lamp('POINT', 3, 7, 2.8, 110, '#ffb86a', 'b', .3); lamp('AREA', 0, -3, 4, 70, '#a8b8ff', 'base', 4, (0, 4, 0))
    lamp('AREA', 0, 3, 5, 500, '#ffd090', 'base', 6, (0, 10, 1.5))

@set_
def church():
    st = mat('#b9a98e', .8, kind='plaster', color2='#93836a', scale=1.2, bump=.5); wd = mat('#5a3216', .35, kind='wood', color2='#331a0a', coat=.3); floor(mat('#8c7a62', .25, kind='check', color2='#5b4c3c', scale=1.4, coat=.3), 16, 30, 6); wall(-7, 14, 7, 14, 11, st); wall(-7, -6, -7, 14, 9, st); wall(7, -6, 7, 14, 9, st); sky('#20180f', '#20180f', .3)
    for s in (-1, 1): mesh([(s * 7, -6, 8), (s * 7, 14, 8), (0, 14, 12), (0, -6, 12)], [(0, 1, 2, 3)], wd)
    def glass(cx, y, z, w, h, axis=0):
        g = ('#d4263a', '#2456c8', '#e8a820', '#1f8a5a', '#7a2fb0', '#e86a20'); n = 5; r = int(h / .34)
        for j in range(r):
            zz = z + j * .34; half = w / 2 if zz < z + h * .62 else w / 2 * max(.05, math.sqrt(max(0, 1 - ((zz - z - h * .62) / (h * .4)) ** 2)))
            for i in range(n):
                a = -half + 2 * half * (i + .5) / n; m = mat(g[(i * 2 + j * 3 + (i * j) % 4) % 6], .3, emit=2.6, group='ab'[(i + j) % 2] if j % 3 else 'base'); q = 2 * half / n - .035
                box(cx + a, y, zz, q, .04, .3, m, .004) if not axis else box(cx, y + a, zz, .04, q, .3, m, .004)
    for cx, h in ((-2.3, 5), (0, 6.6), (2.3, 5)): glass(cx, 13.9, 3.6, 1.5, h); box(cx, 13.8, 3.4, 1.9, .3, .16, st, .03)
    for s in (-1, 1):
        for y in (2, 5.5, 9): glass(s * 6.93, y, 2.8, 1.3, 3.6, 1); beam(s * 6.8, y, 5.2, (s * 1.8, y - .7, 0), .5, .9, '#ffd9a0', 'ab'[y == 5.5], .16)
        for y in (.5, 3.8, 7.3, 11): cyl(s * 6.3, y, 0, .3, 7, st, .26); box(s * 6.3, y, 7, .85, .85, .3, st, .08); tube([(s * 6.3 * math.cos(t / 10 * 1.57), y, 7.2 + 3.6 * math.sin(t / 10 * 1.57)) for t in range(11)], .13, wd)
    for r in range(4): box(0, 11 + r * .75, r * .3, 7.4, .75, .3, mat('#7a1a24', .8), .02); 
    for r in range(3):   # choir
        for i in range(10): x = -3.1 + i * .69 + (r % 2) * .2; rb = mat(('#5a1a8a', '#6a2098')[i % 2], .75); y = 11.2 + r * .75; z = .3 + r * .3; cyl(x, y, z, .3, 1.3, rb, .17, n=18); ball(x, y, z + 1.28, .2, rb, 3, sy=.7, sz=.7); ball(x, y, z + 1.55, .11, mat(('#5a3626', '#7a4a34', '#c08a68')[(i * 7 + r) % 3], .6), 3, sz=1.2); ball(x, y + .03, z + 1.6, .12, mat('#1a120e', .8), 3)
    for s in (-1, 1): [cyl(s * (4.6 + i * .28), 12.6, 0, .02, 1.2 + i * .15, mat('#c9963a', .3, 1)) and ball(s * (4.6 + i * .28), 12.6, 1.28 + i * .15, .035, mat('#ffb850', emit=30, group='ab'[i % 2]), 2, sz=1.7) for i in range(5)]; box(s * 5.3, 9.6, 0, 1.6, .5, .5, wd, .02)
    lamp('SPOT', 0, 4, 10, 1700, '#ffe6c0', 'base', .3, (0, 12, 1), 50); lamp('AREA', 0, -2, 7, 260, '#ffd8a8', 'base', 4, (0, 6, 1))

@set_
def palace():
    st = mat('#d9b48a', .75, kind='plaster', color2='#bb8f62', scale=1.3, bump=.4); wh = mat('#efe0c4', .6); gold = mat('#d8a83e', .3, 1); floor(mat('#c9a57c', .3, kind='check', color2='#7a3a2a', scale=1.1, coat=.3), 40, 30, 8); sky('#141a44', '#6a3560', .55, mid='#30275c'); wall(-14, 11.5, 14, 11.5, 8, st)
    for k in range(-3, 4):   # scalloped arches
        x = k * 3.0; box(x, 11.3, .1, 2.3, .1, 3.0, mat('#3a1520', .9), 0); cyl(x, 11.32, 3.1, 1.15, .1, mat('#3a1520', .9), rot=(math.pi / 2, 0, 0)); pts = []
        for t in range(57): a = math.pi * t / 56; r = 1.22 + .1 * abs(math.sin(a * 4.5)); pts.append((x - math.cos(a) * r, 11.2, 3.1 + math.sin(a) * r * 1.2))
        tube([(x - 1.22, 11.2, .1)] + pts + [(x + 1.22, 11.2, .1)], .09, wh); lamp('POINT', x, 11.0, 2.4, 60, '#ffae5a', 'ab'[k % 2], .2)
        px = x + 1.5; cyl(px, 10.9, 0, .2, 3.6, wh, .16); torus(px, 10.9, .35, .22, .06, gold); torus(px, 10.9, 3.5, .2, .06, gold)
        ball(x, 11.4, 6.9, .62, wh, 4, sz=1.15); cyl(x, 11.4, 7.5, .05, .6, gold, .005); string((x - 1.5, 11.0, 5.6), (x + 1.5, 11.0, 5.6), 14, .5, ['#ffd27a', '#ffb050'], .045, 12)
        for j in range(8): string((x - 1.4 + j * .4, 11.05, 6.2), (x - 1.4 + j * .4 + .01, 11.05, 3.8 + abs(j - 3.5) * .3), 9, 0, ['#ffcf80'], .022, 12)
    box(0, 11.2, 5.9, 27, .8, .3, wh, .05); box(0, 11.1, 6.2, 27, .3, .35, wh, .05)
    for x, y, c in ((-3.4, 7, '#a01c30'), (0, 8.2, '#1c4a7a'), (3.4, 7, '#a01c30')): box(x, y, .005, 2.8, 2.0, .02, mat(c, .95, kind='plaster', color2='#d8a83e', scale=5), .004); [ball(x + s * .7, y + .5, .2, .24, mat(('#e8a020', '#c02a6a', '#1c8a6a')[(s + int(x)) % 3], .8), 3, sx=1.8, sz=.75) for s in (-1, 1)]
    mg = ['#ff8a1a', '#ffb81a', '#ff6a10']
    for s in (-1, 1):
        box(s * 3.9, 8.9, 0, .18, .18, 3.7, gold, .02); [ball(s * 3.9 + random.uniform(-.13, .13), 8.8 + random.uniform(-.1, .1), .1 + i * .06, .07, mat(mg[i % 3], .9), 2) for i in range(60)]
        for i in range(5): cyl(s * (2.4 + i * .35), 5.6 + i * .25, 0, .07, .05, gold, .1); ball(s * (2.4 + i * .35), 5.6 + i * .25, .1, .035, mat('#ffb050', emit=34, group='ab'[i % 2]), 2, sz=1.7)
    for j in range(4):
        for i in range(70): t = i / 69; ball(-3.9 + 7.8 * t + random.uniform(-.04, .04), 8.8, 3.75 - (.25 + j * .28) * math.sin(math.pi * t * (1 + j % 2)) ** 2 + random.uniform(-.04, .04), .06, mat(mg[(i // 4 + j) % 3], .9), 2)
    lamp('AREA', 0, 5, 7, 420, '#ffbe80', 'base', 5, (0, 9, 0)); lamp('POINT', -3, 6, 2.8, 90, '#ff8a4a', 'a', .3); lamp('POINT', 3, 6, 2.8, 90, '#ff70a0', 'b', .3); lamp('AREA', 0, -3, 4, 60, '#c8b8ff', 'base', 4, (0, 5, 0))

@set_
def rooftop():
    floor(mat('#4d4a4b', .6, kind='plaster', color2='#353336', scale=2, bump=.5), 26, 15, 2.5); sky('#26346e', '#ff9a58', .8, mid='#c8567a'); br = mat('#6a3a2c', .9, kind='brick', color2='#8a7a6c', bump=.8); box(0, 9.6, 0, 26, .35, .95, br, .01); box(0, 9.6, .95, 26, .5, .1, mat('#a89a88', .7), .02)
    for i in range(46):
        a = random.uniform(-36, 36); d = random.uniform(24, 70); w = random.uniform(3, 7); h = random.uniform(-2, 7) + d * .16 * random.uniform(.5, 1.5); box(a, d, -14, w, w, 14 + h, mat(random.choice(('#2c2a40', '#3a2e44', '#242338', '#4a3444')), .8), 0); windows(a - w * .42, a + w * .42, d - w / 2 - .06, -6, h - .8, ('#ffc56a', '#ffe0a0', '#ff9a5a'), .34, .75, 1.05, ('base', 'a', 'b')) if d < 52 else None
    wd = mat('#5a3a22', .8, kind='wood', color2='#33200f', bump=.6); tx, ty = -6.2, 8; [cyl(tx + a, ty + b, 0, .07, 2.4, mat('#2a2628', .5, .8)) for a in (-.8, .8) for b in (-.8, .8)]; cyl(tx, ty, 2.4, 1.3, 2.3, wd, 1.2); cyl(tx, ty, 4.7, 1.4, .9, mat('#3a2c26', .8), .05); [torus(tx, ty, 2.6 + k * .5, 1.29 - k * .02, .025, mat('#2a2628', .4, .9)) for k in range(5)]
    for x, y in ((-7.8, 3.5), (7.8, 3.5), (-3.4, 9.2), (4.2, 9.2)): cyl(x, y, 0, .04, 3.4, mat('#1a1a1c', .4, .8))
    for a, b, s in (((-7.8, 3.5, 3.3), (4.2, 9.2, 3.3), .7), ((7.8, 3.5, 3.3), (-3.4, 9.2, 3.3), .7), ((-3.4, 9.2, 3.3), (4.2, 9.2, 3.3), .45), ((-7.8, 3.5, 3.3), (-3.4, 9.2, 3.3), .5), ((7.8, 3.5, 3.3), (4.2, 9.2, 3.3), .5)): string(a, b, 18, s, ['#ffcf80'], .055, 12)
    sofa(-3.8, 7.8, 2.3, mat('#c8b8a0', .9, kind='plaster', color2='#b0a088', scale=14), .3); box(-3.2, 6.5, 0, 1.0, .6, .36, wd, .03); [ball(-3.4 + i * .22, 6.5, .42, .035, mat('#ffb050', emit=30), 2, sz=1.6) for i in range(3)]
    box(3.2, 7.8, 0, 2.3, .75, 1.05, wd, .03); [cyl(3.2 + s * .55, 7.7, 1.05, .2, .04, mat('#0c0c0c', .2)) for s in (-1, 1)]; speaker(1.4, 8, 0, .7, 1.7, .6, .2); speaker(5.1, 8, 0, .7, 1.7, .6, -.2)
    [cyl(x, y, 0, .24, .5, mat('#b06a48', .8), .3) and [leaves(x + random.uniform(-.2, .2), y + random.uniform(-.2, .2), .85 + random.uniform(0, .4), .4, mat('#3f7a30', .7), 300, .2) for _ in range(3)] for x, y in ((6.6, 8.6), (-1.6, 9))]
    lamp('AREA', 6, 16, 4, 1500, '#ff9a5a', 'base', 5, (0, 3, 1)); lamp('AREA', 0, 6, 3.4, 170, '#ffc070', 'base', 5, (0, 6, 0)); lamp('POINT', 3.2, 6.8, 2.4, 110, '#ff5a9a', 'a', .3); lamp('POINT', -3, 6.6, 2.4, 110, '#6a9aff', 'b', .3); lamp('AREA', 0, -3, 4, 90, '#ffb090', 'base', 4, (0, 4, 0))

def car(x, y, rz, color, lit='a'):
    before = set(bpy.data.objects); body = mat(color, .12, .4, coat=1); gl = mat('#0a0e14', .04, .5); bl = mat('#0b0b0c', .5); ch = mat('#d8dce2', .1, 1)
    for prof, w, m in (([(-2.25, .32), (-2.3, .62), (-2.15, .82), (-1.0, .92), (2.0, .95), (2.28, .8), (2.3, .34)], 1.8, body), ([(-1.05, .9), (-.35, 1.36), (.95, 1.38), (1.75, .94)], 1.5, gl), ([(-.42, 1.33), (-.3, 1.41), (.9, 1.43), (1.05, 1.35)], 1.44, body)):   # nose towards -y
        n = len(prof); v = [(s * w / 2, a, b) for s in (-1, 1) for a, b in prof]; o = mesh(v, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)], m); b = o.modifiers.new('b', 'BEVEL'); b.width = .09; b.segments = 4; [setattr(q, 'use_smooth', True) for q in o.data.polygons]
    for s in (-1, 1):
        for a in (-1.45, 1.45): cyl(s * .86, a, .33, .33, .24, bl, rot=(0, math.pi / 2, 0)); cyl(s * .95, a, .33, .21, .1, ch, rot=(0, math.pi / 2, 0), n=10)
        box(s * .62, -2.24, .56, .42, .12, .15, mat('#f4f8ff', emit=30, group=lit), .03); box(s * .62, 2.27, .62, .45, .06, .12, mat('#ff1a1a', emit=6), .02)
    box(0, -2.27, .5, .74, .08, .22, bl, .02); [box(0, -2.31, .53 + k * .05, .7, .02, .012, ch, 0) for k in range(4)]; box(0, -2.3, .33, 1.76, .12, .1, ch, .03)
    e = bpy.data.objects.new('e', None); bpy.context.collection.objects.link(e)
    for o in set(bpy.data.objects) - before - {e}: o.parent = e
    e.location = (x, y, 0); e.rotation_euler = (0, 0, rz)

@set_
def parking():
    con = mat('#77787c', .8, kind='plaster', color2='#4a4b50', scale=1.1, bump=.6); floor(mat('#33343a', .1, kind='plaster', color2='#1e1f24', scale=.9, coat=.5), 40, 44, 14); floor(mat('#3c3d42', .9), 40, 44, 14, 3.5); wall(-18, 24, 18, 24, 3.5, con); sky('#06080f', '#06080f', .15)
    for y in (3.4, 9, 15, 21):
        for x in (-5.4, 5.4): box(x, y, 0, .75, .75, 3.5, con, .03); box(x, y, .15, .78, .78, 1.0, mat('#e0b020', .6, kind='plaster', color2='#a87e10', scale=3), .03)
        box(0, y, 3.05, 40, .55, .45, con, .02)
        for x in (-2.7, 2.7): box(x, y + 2.6, 3.3, .16, 1.9, .07, mat('#d8ecff', emit=11, group='base' if y > 4 else 'b'), .01)
        for x in (-8.6, 8.6): box(x, y + 2.6, 3.3, .16, 1.9, .07, mat('#ff2f7a' if x < 0 else '#2fb8ff', emit=16, group='ab'[x > 0]), .01)
    for x in (-3.6, -1.2, 1.2, 3.6): box(x, 9, .002, .1, 4.4, .006, mat('#d8d8d0', .7), 0)
    car(-3.0, 8.4, .42, '#b0101c', 'a'); car(3.0, 8.4, -.42, '#1c2a5a', 'b'); car(-7.6, 13, .1, '#d8d8dc', 'base'); car(7.8, 13, -.1, '#121214', 'base')
    beam(-3.5, 6.0, .6, (-1.2, .5, .35), .12, .9, '#dfeaff', 'a', .4); beam(3.5, 6.0, .6, (1.2, .5, .35), .12, .9, '#dfeaff', 'b', .4)
    lamp('AREA', -8, 9, 2.8, 420, '#ff2f7a', 'a', 2.5, (0, 7, 0)); lamp('AREA', 8, 9, 2.8, 420, '#2fb8ff', 'b', 2.5, (0, 7, 0)); lamp('AREA', 0, 13, 3.2, 260, '#cfe4ff', 'base', 4, (0, 10, 0)); lamp('AREA', 0, 2, 3.3, 60, '#cfe4ff', 'base', 3, (0, 5, 0))

@set_
def studio():
    floor(mat('#f1c8dc', .08, coat=1), 30, 30, 6); wall(-15, 10, 15, 10, 10, mat('#f7b9d4', .8)); sky('#ffd6e6', '#ffc0da', .55); P = ['#ff8ab8', '#8ad8ff', '#ffe08a', '#c4a4ff', '#a4f0d0']
    for i in range(5): r = 4.4 - i * .72; torus(0, 9.6 - i * .22, 2.3, r, .24, mat(P[i], .22, coat=.8), (math.pi / 2, 0, 0)); tube([(math.cos(t / 60 * 6.283) * (r - .36), 9.5 - i * .22, 2.3 + math.sin(t / 60 * 6.283) * (r - .36)) for t in range(60)], .035, mat('#fff4fa', emit=7, group='ab'[i % 2]), True)
    for k in range(3): cyl(0, 7.6, k * .2, 3.4 - k * .55, .2, mat(('#ffffff', '#ffd0e4', '#ffffff')[k], .15, coat=1), n=90); torus(0, 7.6, k * .2 + .19, 3.4 - k * .55, .025, mat('#fff0f8', emit=9, group='ba'[k % 2]))
    for i, (x, y, r) in enumerate(((-5.2, 7.6, .9), (-6.4, 6.4, .5), (-4.2, 6.2, .36), (5.3, 7.8, .95), (6.5, 6.5, .52), (4.3, 6.1, .34), (-7.4, 8.4, 1.1), (7.6, 8.6, 1.15))): ball(x, y, r, r, mat(P[i % 5], .12, coat=1) if i % 3 else mat('#f8f8ff', .04, 1), 5)
    for i, (x, z, r) in enumerate(((-5.6, 4.6, .32), (-3.9, 5.5, .22), (4.2, 5.3, .26), (5.8, 4.3, .36), (-6.8, 5.9, .42), (6.9, 5.8, .4))): ball(x, 7.6, z, r, mat('#ffffff', .04, 1), 5)
    for s in (-1, 1): [cyl(s * (5.6 + k * .9), 9.2, 0, .3, 3.0 + k * .9, mat(P[(k + (s > 0) * 2) % 5], .2, coat=.8)) for k in range(3)]
    lamp('AREA', -4, 1, 6, 420, '#ffffff', 'base', 4, (0, 8, 1)); lamp('AREA', 5, 3, 6, 260, '#ffd0f0', 'a', 3, (0, 8, 1)); lamp('AREA', -5, 4, 5, 260, '#c0e4ff', 'b', 3, (0, 8, 1))

@set_
def pub():
    wd = mat('#4a2814', .35, kind='wood', color2='#28140a', bump=.25, coat=.3); br = mat('#7e4430', .9, kind='brick', color2='#6a5e52', bump=.9); room(12, 7, 3.3, br, mat('#5a3820', .3, kind='wood', color2='#331d0e', bump=.15, coat=.3), mat('#d8c8a4', .8)); sky('#2a1a0e', '#2a1a0e', .25); brass = mat('#c99a45', .25, 1)
    box(1.6, 5.4, 0, 6.4, .75, 1.08, wd, .03); box(1.6, 5.35, 1.08, 6.7, .95, .07, mat('#6a3a1a', .18, kind='wood', color2='#3c1e0c', coat=.8), .02); tube([(-1.5, 4.85, .22), (4.7, 4.85, .22)], .03, brass); [box(-1.1 + i * 1.08, 5.0, .18, .8, .04, .74, mat('#5e3418', .4, kind='wood', color2='#351b0b'), .02) for i in range(6)]
    box(1.6, 6.9, .9, 6.2, .12, 2.1, mat('#8a6a48', .08, .9), 0); [shelf(1.6, 6.7, 1.2 + k * .52, 6.0, 1, wd, bottles, .26) for k in range(3)]; [box(1.6, 6.78, 1.18 + k * .52, 6, .03, .02, mat('#ffb860', emit=7, group='ab'[k % 2]), 0) for k in range(3)]
    for x in (.2, .55, .9): cyl(x, 5.4, 1.15, .035, .3, brass); cyl(x, 5.3, 1.42, .02, .3, mat(('#1a1a1a', '#7a1a1a', '#1a4a2a')[int(x * 3) % 3], .3), .035)
    for x in (-1, .6, 2.2, 3.8): cyl(x, 4.35, .72, .2, .07, mat('#5a1a18', .5)); [tube([(x + a * .1, 4.35 + b * .1, .72), (x + a * .2, 4.35 + b * .2, 0)], .018, wd) for a in (-1, 1) for b in (-1, 1)]
    for x in (-1, 1.0, 3.0): cyl(x, 5.2, 2.0, .2, .2, mat('#1f5a3a', .25, coat=.6), .06); ball(x, 5.2, 2.0, .07, mat('#ffe0a8', emit=26), 3); cyl(x, 5.2, 2.2, .008, 1.1, brass); lamp('POINT', x, 5.2, 1.9, 60, '#ffc070', 'base', .1)
    box(-4, 6.75, 0, 2.3, .5, 1.5, mat('#5a5048', .9, kind='brick', color2='#8a7c6e', bump=1), .02); box(-4, 6.5, 0, 1.3, .1, 1.0, mat('#080504', 1), 0); box(-4, 6.6, 1.5, 2.6, .7, .12, wd, .03); [ball(-4.35 + i * .1, 6.42, .16 + (i % 3) * .1, .12, mat(('#ff7a1a', '#ffb030', '#ff4a10')[i % 3], emit=13, group='ab'[i % 2]), 2, sz=1.8) for i in range(8)]; lamp('POINT', -4, 6.0, .5, 130, '#ff7a28', 'a', .25); lamp('POINT', -3.9, 6.0, .5, 130, '#ff8a30', 'b', .25)
    for i in range(12): w = random.uniform(.3, .55); x = -5.4 + (i % 6) * .56; z = 1.9 + (i // 6) * .6; box(x, 6.98, z, w * .8, .03, w * .9, mat(random.choice(('#c9963a', '#2a1a10', '#8a5a2a')), .4), .01); box(x, 6.955, z + .04, w * .62, .02, w * .72, mat(random.choice(('#c8b48a', '#4a6a7a', '#7a8a5a', '#a85a3a')), .8, kind='plaster', color2='#3a3020', scale=5, bump=0), 0)
    for x, y in ((-3.6, 4.4), (-5.0, 5.0)): table(x, y, wd, '#ffa840', .38); chair(x + .65, y, wd, mat('#5a1a18', .6), -1.57); chair(x - .65, y, wd, mat('#5a1a18', .6), 1.57)
    lamp('AREA', 0, 0, 3.2, 110, '#ffd09a', 'base', 3, (0, 5, 0))
    return dict(cam=(0, -1.2, 1.4), look=(0, 6, 1.5))

@set_
def festival():
    floor(mat('#6a8a3a', .95, kind='plaster', color2='#3f5a22', scale=7, bump=1), 200, 140, 60); sky('#4a7ac8', '#ffd9a0', .9, mid='#f7b488')
    for x, y, r, h in ((-38, 95, 34, 9), (20, 110, 46, 12), (62, 90, 30, 8)): ball(x, y, -4, r, mat('#6a86a0', .9, kind='plaster', color2='#7a8a86', scale=.2), 4, sz=h / r)
    m = mat('#c0c4ca', .3, 1); tr = mat('#1a1a1e', .5); box(0, 21, 0, 12, 7, 1.5, tr, .05); [truss(-6.6, 6.6, y, 8, m, .22) for y in (17.6, 24)]; [box(x, y, 0, .45, .45, 8.4, m, .03) for x in (-6.5, 6.5) for y in (17.8, 24)]
    v = []; f = []
    for i in range(21):
        for j in range(5): a = math.pi * i / 20; v.append((-math.cos(a) * 7.4, 16.6 + j * 2.2, 8.2 + math.sin(a) * 2.6 - j * .25))
    for i in range(20):
        for j in range(4): q = i * 5 + j; f.append((q, q + 1, q + 6, q + 5))
    mesh(v, f, mat('#e8562a', .7), True)
    for i in range(12):
        for k in range(6): box(-5 + i * .91, 24.2, 2 + k * .95, .86, .1, .9, mat(('#ff3a7a', '#ffb02a', '#2ac8ff', '#8a4aff')[(i // 2 + k) % 4], emit=1.4, group='ab'[(i + k) % 2]), .01)
    [speaker(s * 7.8, 18, 1.2 + k * 1.2, 1.7, 1.15, 1) for s in (-1, 1) for k in range(5)]; drums(0, 22, 1.5, '#c02030', 1.6); [amp(x, 23, 1.5) for x in (-3.6, -2.7, 2.7, 3.6)]
    for i in range(9): x = -13 + i * 3.25; y = 13 + (i % 3) * 1.6; cyl(x, y, 0, .035, 4.6, m); c = ('#ff3a5a', '#ffc02a', '#2ab8c8', '#ff7a2a', '#8a4ac8')[i % 5]; mesh([(x, y, 4.6), (x + 1.15, y - .1, 4.35 + .1 * math.sin(i)), (x + 1.0, y, 3.5), (x, y, 3.4)], [(0, 1, 2, 3)], mat(c, .8))
    for i, (x, y, c) in enumerate(((-12, 17, '#f4ead4'), (-16, 21, '#e8b84a'), (12.5, 17, '#f4ead4'), (17, 21, '#5aa8a0'))): cyl(x, y, 0, 2.2, 1.9, mat(c, .8)); cyl(x, y, 1.9, 2.5, 1.9, mat(c, .8), .05)
    cols = [mat(c, .85) for c in ('#c8483a', '#e0b04a', '#3a6a9a', '#e8e0d0', '#4a7a4a', '#2a2a34', '#b05a8a')]
    for r in range(4):
        for c in range(4): k = random.randrange(7); random.seed(r * 9 + c); crowd(9 + r * 1.7, 6, 15 + r * 3, cols[k], 1.7, .55)
    for k in range(3): string((-9, 7 + k * 2, 4.4), (9, 7.4 + k * 2, 4.4), 24, 1.0, ['#ffe2a0'], .06, 7)
    lamp('SUN', 20, 40, 14, 3.4, '#ffd09a', 'base', .03, (0, 0, 0)); lamp('SUN', -10, -10, 12, 1.0, '#ffe6cc', 'base', .2, (0, 10, 0)); lamp('SPOT', -5, 17, 8.6, 2500, '#ff4a9a', 'a', .2, (0, 21, 1), 50); lamp('SPOT', 5, 17, 8.6, 2500, '#4ab8ff', 'b', .2, (0, 21, 1), 50)

@set_
def town():
    floor(mat('#a89880', .8, kind='check', color2='#94836c', scale=2.6), 60, 60, 24); sky('#4a8ad8', '#d8ecff', 1.0); C = ['#e8703a', '#f2c14a', '#3aa8a0', '#e85a7a', '#5a8ad0', '#f0e2c4', '#7ab85a', '#c85a3a']
    for s in (-1, 1):
        y = 2.5
        for i in range(8):
            d = random.uniform(3.2, 4.2); h = random.uniform(5.4, 7.8); c = C[(i * 3 + (s > 0) * 4) % 8]; x = s * 5.6; box(x + s * 2, y + d / 2, 0, 4, d, h, mat(c, .85, kind='plaster', color2=c, bump=.5, scale=2), .01); box(x + s * 1.9, y + d / 2, h, 4.2, d + .02, .22, mat('#f4ecda', .7), .03)
            for f in range(2):
                for q in (.28, .72):
                    yy = y + d * q; z = 1.0 + f * 2.7 if (f or q > .5) else 0; hh = 1.5 if z else 2.3; tr = mat('#f6f0e0', .6); box(x - s * .02, yy, z, .1, 1.0, hh, tr, .02); box(x - s * .05, yy, z + .08, .1, .8, hh - .16, mat('#2a4456', .08, .4) if z else mat(C[(i + 5) % 8], .5), .01)
                    if z: [box(x - s * .08, yy + w * .66, z, .06, .4, hh, mat(C[(i + 2) % 8], .6), .015) for w in (-1, 1)]
                    if f: box(x - s * .3, yy, 3.5, .5, 1.3, .06, tr, .01); [box(x - s * .52, yy - .6 + k * .2, 3.55, .025, .025, .6, mat('#1c1c1e', .5, .8), 0) for k in range(7)]; box(x - s * .52, yy, 4.13, .04, 1.3, .04, mat('#1c1c1e', .5, .8), 0); [ball(x - s * .5, yy + random.uniform(-.55, .55), 3.6 + random.uniform(-.1, .2), .11, mat(random.choice(('#e8304a', '#ff70a0', '#3a7a34')), .8), 2) for _ in range(9)]
            y += d
    for k in range(7):
        y = 4 + k * 3; sag = [(-5.6 + 11.2 * i / 24, y, 5 - .9 * math.sin(math.pi * i / 24)) for i in range(25)]; tube(sag, .01, mat('#eeeeee', .8)); [mesh([(a[0] - .17, a[1], a[2]), (a[0] + .17, a[1], a[2]), (a[0] + .13, a[1] - .05, a[2] - .42), (a[0] - .13, a[1] - .05, a[2] - .42)], [(0, 1, 2, 3)], mat(C[(i + k) % 5], .9)) for i, a in enumerate(sag[1:-1])]
    for x, y in ((-3.9, 6.4), (3.9, 7.4), (-3.8, 10.5)): table(x, y, mat('#e8e0d0', .5), None, .42); [chair(x + q * .75, y, mat('#2a6a8a', .5), mat('#2a6a8a', .5), -q * 1.57) for q in (-1, 1)]; cyl(x, y, 0, .025, 2.4, mat('#d8d0c0', .5)); cyl(x, y, 2.2, 1.25, .45, mat(C[int(y) % 5], .8), .04, n=8)
    ball(0, 60, -2, 26, mat('#5a7a5a', .9), 4, sz=.5); ts = mat('#d8b080', .8); box(0, 32, 0, 3.4, 3.4, 11, ts, .05); box(0, 32, 11, 2.6, 2.6, 2.4, ts, .05); cyl(0, 32, 13.4, 1.9, 2.6, mat('#a8482a', .7), .05, n=4); cyl(0, 30.25, 8.2, .8, .1, mat('#f4ecd8', .6), rot=(math.pi / 2, 0, 0))
    lamp('SUN', 9, -8, 16, 4.2, '#fff0d4', 'base', .02, (0, 6, 0)); lamp('POINT', -3, 6, 3, 40, '#ffd090', 'a', .3); lamp('POINT', 3, 6, 3, 40, '#ffd090', 'b', .3)
