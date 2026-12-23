# Small helpers for building the sets by hand in Blender. x is right, y is away from the camera, z is up. Metres.
import bpy, math, random
from mathutils import Vector
LIT = []      # everything that shines: (what sets its strength, group, strength)
def hexa(c):
    c = c.lstrip('#'); v = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in v) + (1,)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); LIT.clear(); random.seed(7); _m.clear(); _shapes.clear()
_m = {}
def mat(color='#888888', rough=.5, metal=0, kind=None, color2=None, scale=1, bump=.3, coat=0, alpha=1, emit=0, group='base'):
    key = (color, rough, metal, kind, color2, scale, bump, coat, alpha, emit, group)
    if key in _m: return _m[key]
    m = bpy.data.materials.new('m'); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links
    b = next(x for x in n if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = hexa(color); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Alpha'].default_value = alpha
    if emit:
        b.inputs['Emission Color'].default_value = hexa(color); LIT.append((b.inputs['Emission Strength'], 'default_value', group, emit))
    if kind:
        co = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); l.new(co.outputs['Object'], mp.inputs[0])
        def mix(f, a, c):
            r = n.new('ShaderNodeMix'); r.data_type = 'RGBA'; r.inputs[6].default_value = a; r.inputs[7].default_value = c; l.new(f, r.inputs[0]); return r.outputs[2]
        no = n.new('ShaderNodeTexNoise'); no.inputs['Detail'].default_value = 8; c2 = hexa(color2 or color); height = None
        if kind == 'brick':
            # Bricks lie in the texture's own x and y, so walls get theirs from x+y and z.
            sp = n.new('ShaderNodeSeparateXYZ'); ad = n.new('ShaderNodeMath'); cb = n.new('ShaderNodeCombineXYZ'); l.new(co.outputs['Object'], sp.inputs[0]); l.new(sp.outputs[0], ad.inputs[0]); l.new(sp.outputs[1], ad.inputs[1]); l.new(ad.outputs[0], cb.inputs[0]); l.new(sp.outputs[2], cb.inputs[1])
            t = n.new('ShaderNodeTexBrick'); l.new(cb.outputs[0], t.inputs[0]); t.inputs['Scale'].default_value = 1; t.inputs['Brick Width'].default_value = .24 * scale; t.inputs['Row Height'].default_value = .08 * scale; t.inputs['Mortar Size'].default_value = .007 * scale
            t.inputs['Color1'].default_value = hexa(color); t.inputs['Color2'].default_value = tuple(x * .55 for x in hexa(color)[:3]) + (1,); t.inputs['Mortar'].default_value = c2
            no.inputs['Scale'].default_value = 3; l.new(co.outputs['Object'], no.inputs[0]); mm = n.new('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'OVERLAY'; mm.inputs[0].default_value = .7; l.new(t.outputs[0], mm.inputs[6]); l.new(no.outputs[0], mm.inputs[7]); col = mm.outputs[2]; height = t.outputs['Factor' if 'Factor' in t.outputs else 'Fac']
            inv = n.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1; l.new(height, inv.inputs[1]); height = inv.outputs[0]
        elif kind == 'wood':
            mp.inputs['Scale'].default_value = (9 * scale, .7 * scale, 9 * scale) if bump >= 0 else (.7 * scale, 9 * scale, 9 * scale); no.inputs['Scale'].default_value = 2.2; no.inputs['Distortion'].default_value = 1.2; l.new(mp.outputs[0], no.inputs[0]); col = mix(no.outputs[0], hexa(color), c2); height = no.outputs[0]
        elif kind == 'check':
            mp.inputs['Scale'].default_value = (scale,) * 3; mp.inputs['Location'].default_value = (.001, .001, .001); t = n.new('ShaderNodeTexChecker'); t.inputs['Scale'].default_value = 1; l.new(mp.outputs[0], t.inputs[0]); t.inputs[1].default_value = hexa(color); t.inputs[2].default_value = c2; col = t.outputs[0]
        else: # rough plaster, concrete, earth, cloth
            no.inputs['Scale'].default_value = 1.4 * scale; l.new(co.outputs['Object'], no.inputs[0]); r = n.new('ShaderNodeMapRange'); r.inputs[1].default_value = .35; r.inputs[2].default_value = .7; l.new(no.outputs[0], r.inputs[0]); col = mix(r.outputs[0], hexa(color), c2); height = no.outputs[0]
        l.new(col, b.inputs['Base Color'])
        if height and bump:
            bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = abs(bump); bp.inputs['Distance'].default_value = .012; l.new(height, bp.inputs['Height']); l.new(bp.outputs[0], b.inputs['Normal'])
    _m[key] = m; return m
def put(o, m=None, smooth=False):
    if m: o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    return o
def mesh(verts, faces, m=None, smooth=False):
    d = bpy.data.meshes.new('x'); d.from_pydata(verts, [], faces); d.update(); o = bpy.data.objects.new('x', d); bpy.context.collection.objects.link(o); return put(o, m, smooth)
# Shapes are made directly, and shared, because Blender's own "add" commands get slower with every object.
def _obj(d, loc, rot=(0, 0, 0), scale=(1, 1, 1), m=None):
    o = bpy.data.objects.new('x', d); o.location = loc; o.rotation_euler = rot; o.scale = scale; bpy.context.collection.objects.link(o)
    if m: o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = m
    return o
_shapes = {}
def _shape(key, make):
    if key not in _shapes: d = make(); d.materials.append(None); _shapes[key] = d
    return _shapes[key]
def box(x, y, z, w, d, h, m, bevel=.01, rz=0):   # x, y is the middle; z is the bottom
    def make():
        e = bpy.data.meshes.new('b'); v = [(a * w / 2, b * d / 2, c * h / 2) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]; e.from_pydata(v, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); e.update(); return e
    o = _obj(_shape(('b', round(w, 4), round(d, 4), round(h, 4)), make), (x, y, z + h / 2), (0, 0, rz), m=m)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = min(bevel, w / 3, d / 3, h / 3); b.segments = 2
    return o
def cyl(x, y, z, r, h, m, r2=None, rot=(0, 0, 0), n=40):
    r2 = r if r2 is None else r2
    def make():
        c = [(math.cos(i / n * 6.28319), math.sin(i / n * 6.28319)) for i in range(n)]; v = [(a * q, b * q, k) for q, k in ((r, -h / 2), (r2, h / 2), (r, -h / 2), (r2, h / 2)) for a, b in c]
        f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(3 * n - 1, 2 * n - 1, -1)), tuple(range(3 * n, 4 * n))]; e = bpy.data.meshes.new('c'); e.from_pydata(v, [], f); e.update(); [setattr(p, 'use_smooth', i < n) for i, p in enumerate(e.polygons)]; return e
    return _obj(_shape(('c', round(r, 4), round(r2, 4), round(h, 4), n), make), (x, y, z + (h / 2 if rot == (0, 0, 0) else 0)), rot, m=m)
def ball(x, y, z, r, m, sub=4, sx=1, sy=1, sz=1, flat=False):
    def make():
        import bmesh; q = bmesh.new(); bmesh.ops.create_icosphere(q, subdivisions=sub, radius=1); e = bpy.data.meshes.new('s'); q.to_mesh(e); q.free(); [setattr(p, 'use_smooth', not flat) for p in e.polygons]; return e
    return _obj(_shape(('s', sub, flat), make), (x, y, z), scale=(r * sx, r * sy, r * sz), m=m)
def torus(x, y, z, r, t, m, rot=(0, 0, 0)):
    def make():
        A, B = 64, 14; v = [((r + t * math.cos(j / B * 6.28319)) * math.cos(i / A * 6.28319), (r + t * math.cos(j / B * 6.28319)) * math.sin(i / A * 6.28319), t * math.sin(j / B * 6.28319)) for i in range(A) for j in range(B)]
        f = [(i * B + j, (i + 1) % A * B + j, (i + 1) % A * B + (j + 1) % B, i * B + (j + 1) % B) for i in range(A) for j in range(B)]; e = bpy.data.meshes.new('t'); e.from_pydata(v, [], f); e.update(); [setattr(p, 'use_smooth', True) for p in e.polygons]; return e
    return _obj(_shape(('t', round(r, 4), round(t, 4)), make), (x, y, z), rot, m=m)
def tube(points, r, m, closed=False):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 3; s = c.splines.new('POLY'); s.points.add(len(points) - 1); s.use_cyclic_u = closed
    for p, q in zip(s.points, points): p.co = (*q, 1)
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); c.materials.append(m); return o
def text(t, x, y, z, size, m, deep=.03, font=None, rz=0):
    c = bpy.data.curves.new('w', 'FONT'); c.body = t; c.size = size; c.extrude = deep; c.align_x = 'CENTER'
    if font: c.font = bpy.data.fonts.load(font)
    o = bpy.data.objects.new('w', c); o.location = (x, y, z); o.rotation_euler = (math.pi / 2, 0, rz); bpy.context.collection.objects.link(o); c.materials.append(m); return o
def curtain(x0, x1, y, z0, z1, m, folds=1.6, deep=.12, gather=0):
    nx = int((x1 - x0) * 26) + 2; nz = 24; v = []; f = []
    for j in range(nz + 1):
        k = j / nz
        for i in range(nx + 1):
            u = i / nx; x = x0 + (x1 - x0) * u; w = math.sin(x * folds * 6.283 + math.sin(x * 2.1) * 1.3) * deep * (.6 + .4 * math.sin(k * 2 + x)); v.append((x + gather * math.sin(k * math.pi) * (x0 + x1 > 0 or -1) * (1 - abs(u - .5)), y + w, z0 + (z1 - z0) * k))
    for j in range(nz):
        for i in range(nx): a = j * (nx + 1) + i; f.append((a, a + 1, a + nx + 2, a + nx + 1))
    return mesh(v, f, m, True)
def floor(m, w=60, d=60, y=15, z=0): return mesh([(-w / 2, y - d / 2, z), (w / 2, y - d / 2, z), (w / 2, y + d / 2, z), (-w / 2, y + d / 2, z)], [(0, 1, 2, 3)], m)
def wall(x0, y0, x1, y1, h, m, z=0): return mesh([(x0, y0, z), (x1, y1, z), (x1, y1, z + h), (x0, y0, z + h)], [(0, 1, 2, 3)], m)
def room(w, back, h, wallm, floorm, ceil=None, front=-6):
    floor(floorm, w, back - front, (back + front) / 2); wall(-w / 2, back, w / 2, back, h, wallm); wall(-w / 2, front, -w / 2, back, h, wallm); wall(w / 2, front, w / 2, back, h, wallm)
    if ceil: floor(ceil, w, back - front, (back + front) / 2, h)
def lamp(kind, x, y, z, power, color, group='base', size=.3, to=None, angle=40, blend=.5, seen=False):
    d = bpy.data.lights.new('l', kind); d.color = hexa(color)[:3]; LIT.append((d, 'energy', group, power)); o = bpy.data.objects.new('l', d); o.location = (x, y, z); bpy.context.collection.objects.link(o)
    if kind == 'AREA': d.shape = 'DISK'; d.size = size
    elif kind != 'SUN': d.shadow_soft_size = size
    if kind == 'SPOT': d.spot_size = math.radians(angle); d.spot_blend = blend
    if to: o.rotation_euler = (Vector(to) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = seen
    if kind == 'AREA': o.visible_glossy = False   # soft fill light shouldn't show up as a shape in shiny floors
    return o
def beam(x, y, z, to, r0, r1, color, group, strength=.5):  # light you can see in the haze
    a = Vector((x, y, z)); b = Vector(to); d = b - a; n_ = 48; c = [(math.cos(i / n_ * 6.28319), math.sin(i / n_ * 6.28319)) for i in range(n_)]; o = mesh([(p * r0, q * r0, -d.length / 2) for p, q in c] + [(p * r1, q * r1, d.length / 2) for p, q in c], [(i, (i + 1) % n_, n_ + (i + 1) % n_, n_ + i) for i in range(n_)], None, True); o.location = (a + b) / 2; o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    m = bpy.data.materials.new('beam'); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; n.clear()
    out = n.new('ShaderNodeOutputMaterial'); em = n.new('ShaderNodeEmission'); tr = n.new('ShaderNodeBsdfTransparent'); add = n.new('ShaderNodeAddShader'); em.inputs[0].default_value = hexa(color)
    co = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); l.new(co.outputs['Generated'], sp.inputs[0]); lw = n.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .5
    # Bright by the lamp and in the middle, fading to nothing at the far end and the sides.
    def op(kind, a, b):
        q = n.new('ShaderNodeMath'); q.operation = kind
        for i, v in enumerate((a, b)): (l.new(v, q.inputs[i]) if hasattr(v, 'links') else setattr(q.inputs[i], 'default_value', v))
        return q.outputs[0]
    fade = op('POWER', op('SUBTRACT', 1, sp.outputs[2]), 1.6); side = op('POWER', op('SUBTRACT', 1, lw.outputs['Facing']), 2.2); s = n.new('ShaderNodeMath'); s.operation = 'MULTIPLY'; s.inputs[1].default_value = 0; l.new(op('MULTIPLY', fade, side), s.inputs[0]); l.new(s.outputs[0], em.inputs[1])
    LIT.append((s.inputs[1], 'default_value', group, strength)); l.new(em.outputs[0], add.inputs[0]); l.new(tr.outputs[0], add.inputs[1]); l.new(add.outputs[0], out.inputs[0]); o.data.materials.append(m)
    for v in ('visible_diffuse', 'visible_shadow', 'visible_glossy'): setattr(o, v, v == 'visible_glossy')
    return o
def sky(top='#0a0f24', low='#1a1530', strength=.3, group='base', mid=None):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; n = w.node_tree.nodes; l = w.node_tree.links; bg = next(x for x in n if x.type == 'BACKGROUND')
    co = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); r = n.new('ShaderNodeValToRGB'); l.new(co.outputs['Generated'], sp.inputs[0]); l.new(sp.outputs[2], r.inputs[0]); r.color_ramp.elements[0].color = hexa(low); r.color_ramp.elements[1].color = hexa(top); r.color_ramp.elements[1].position = .6
    if mid: e = r.color_ramp.elements.new(.16); e.color = hexa(mid)
    l.new(r.outputs[0], bg.inputs[0]); LIT.append((bg.inputs[1], 'default_value', group, strength))
def bulbs(points, colors, r=.035, power=9, groups=('a', 'b'), sag=0):
    for i, p in enumerate(points): ball(*p, r, mat(colors[i % len(colors)], emit=power, group=groups[i % len(groups)]), 2)
def string(a, b, n, sag, colors, r=.035, power=9, groups=('a', 'b')):
    pts = [tuple(a[k] + (b[k] - a[k]) * i / n - (sag * math.sin(math.pi * i / n) if k == 2 else 0) for k in range(3)) for i in range(n + 1)]
    tube(pts, .006, mat('#111111', .6)); bulbs([(p[0], p[1], p[2] - r) for p in pts[1:-1]], colors, r, power, groups)
_people = {}
def crowd(y, n, w, m, h=1.7, arms=.5, z=0):   # dancers in the dark, seen from a distance
    import people
    R = random.uniform
    if not _people:
        for i in range(10): v, f, _ = people.body(people.pose(i * .37 % 1, (0, 1, 1, 2, 3)[i % 5]), .024, i % 3 == 0, i % 3); _people[i] = (v.tolist(), f.tolist())
    for i in range(n):
        x = -w / 2 + w * (i + random.random() * .7) / n; up = random.random() < arms; k = random.choice((0, 1, 2, 5, 6, 7) if up else (3, 4, 8, 9)); key = ('p', k, m.name)
        if key not in _shapes: e = bpy.data.meshes.new('p'); v, f = _people[k]; e.from_pydata(v, [], f); e.update(); [setattr(p, 'use_smooth', True) for p in e.polygons]; e.materials.append(m); _shapes[key] = e
        g = h * R(.92, 1.07) / 1.72; o = _obj(_shapes[key], (x, y + R(-.35, .35), z), (0, 0, math.pi + R(-.7, .7)), (g * random.choice((-1, 1)), g, g))
def table(x, y, m, lampc=None, r=.38, h=.74, group='base'):
    cyl(x, y, h - .03, r, .03, m); cyl(x, y, 0, .035, h, mat('#1a1a1a', .3, .9)); cyl(x, y, 0, .22, .02, mat('#1a1a1a', .3, .9))
    if lampc: cyl(x, y, h, .03, .09, mat('#ffffff', .1, alpha=.4)); ball(x, y, h + .11, .025, mat(lampc, emit=30, group=group), 2, sz=1.6); lamp('POINT', x, y, h + .22, 6, lampc, group, .05)
def chair(x, y, m, seat, rz=0):
    c, s = math.cos(rz), math.sin(rz); P = lambda a, b: (x + a * c - b * s, y + a * s + b * c)
    for a in (-.19, .19):
        for b in (-.19, .19): px, py = P(a, b); cyl(px, py, 0, .016, .45 if b < 0 else .9, m, n=12)
    box(*P(0, 0), .44, .44, .44, .05, seat, .02, rz); box(*P(0, .19), .66, .42, .03, .24, m, .012, rz)
def sofa(x, y, w, m, rz=0):
    c, s = math.cos(rz), math.sin(rz); P = lambda a, b: (x + a * c - b * s, y + a * s + b * c)
    box(*P(0, 0), .12, w, .9, .3, m, .06, rz); box(*P(0, .36), .3, w, .24, .55, m, .09, rz)
    for a in (-1, 1): box(*P(a * w / 2, 0), .12, .2, .92, .5, m, .08, rz)
    [cyl(*P(a * (w / 2 - .06), b), 0, .025, .13, mat('#2a180c', .5)) for a in (-1, 1) for b in (-.35, .4)]
    k = max(2, round(w / .8))
    for i in range(k): box(*P(-w / 2 + w * (i + .5) / k, -.06), .4, w / k - .04, .72, .16, m, .06, rz)
def speaker(x, y, z, w=.7, h=1.1, d=.5, rz=0):
    box(x, y, z, w, d, h, mat('#101012', .7, kind='plaster', color2='#19191c', scale=8), .02, rz); s = -d / 2 - .005; f = mat('#050505', .9); g = mat('#2a2a2e', .4, .6)
    for zz, r in ((.32, .27), (.75, .17)):
        px = x - s * math.sin(rz); py = y + s * math.cos(rz); cyl(px, py, z + h * zz, w * r * 1.35, .02, f, rot=(math.pi / 2, 0, rz)); torus(px, py, z + h * zz, w * r * 1.35, .012, g, (math.pi / 2, 0, rz)); ball(px, py, z + h * zz, w * r * .45, g, 3, sy=.4)
def palm(x, y, h, group='base', lean=.4):
    b = mat('#5a4632', .9, kind='plaster', color2='#33261a', scale=6); pts = [(x + lean * (k / 10) ** 2 * h * .3, y, h * k / 10) for k in range(11)]; tube(pts, .11, b); tx, ty, tz = pts[-1]; leaf = mat('#1f4a24', .5, kind='plaster', color2='#0e2a14')
    for i in range(13):
        a = i * 2.4; L = random.uniform(1.6, 2.4); v = []; f = []
        for k in range(9):
            t = k / 8; r = L * t; dz = .55 * math.sin(t * 1.9) * L * .5 - t * t * L * .55; w = .26 * math.sin(math.pi * min(1, t * .9 + .08)); px, py = tx + math.cos(a) * r, ty + math.sin(a) * r
            v += [(px - math.sin(a) * w, py + math.cos(a) * w, tz + dz - .1 * w), (px, py, tz + dz), (px + math.sin(a) * w, py - math.cos(a) * w, tz + dz - .1 * w)]
        for k in range(8): q = k * 3; f += [(q, q + 1, q + 4, q + 3), (q + 1, q + 2, q + 5, q + 4)]
        mesh(v, f, leaf)
def shoot(out, wide, spp=40, cam=(0, -3.1, 1.4), look=(0, 6, 1.95), lens=25, blur=1.0, scale=1, exposure=0, focus=2.6):
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); s.camera = o
    # People stand near the front, so the room behind them is a little out of focus, as in a real shot.
    look = look if wide else (look[0], look[1], look[2] + .5); o.location = cam; o.rotation_euler = (Vector(look) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler(); c.lens = lens if wide else lens * 1.02; c.dof.use_dof = blur > 0; c.dof.focus_distance = focus + 1.2; c.dof.aperture_fstop = 2.4 / max(blur, .01)
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = spp; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = .04; s.cycles.use_denoising = True; s.cycles.denoiser = 'OPENIMAGEDENOISE'; s.cycles.max_bounces = 6; s.cycles.transparent_max_bounces = 24; s.cycles.sample_clamp_indirect = 6; s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.view_settings.view_transform = 'Standard'; s.view_settings.exposure = exposure; s.render.image_settings.file_format = 'PNG'; s.render.resolution_x, s.render.resolution_y = ((1280, 720) if wide else (720, 1280)); s.render.resolution_percentage = int(100 * scale); s.render.use_persistent_data = True
    for g in ('base', 'a', 'b'):
        for thing, name, group, power in LIT: setattr(thing, name, power if group == g else 0)
        s.render.filepath = f"{out}-{'wide' if wide else 'tall'}-{g}.png"; bpy.ops.render.render(write_still=True)
def leaves(x, y, z, r, m, n=520, size=.13, sz=.85):   # a clump of real leaves instead of a green ball
    v = []; f = []; U = random.uniform
    for _ in range(n):
        d = Vector((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, 1))).normalized(); p = d * r * U(.62, 1.04); p.z *= sz; a = Vector((U(-1, 1), U(-1, 1), U(-1, 1))).normalized(); b = (a.cross(d) + Vector((0, 0, .3))).normalized(); k = size * U(.6, 1.3) * max(.6, r); q = len(v)
        v += [p - b * k, p + a * k * .45, p + b * k, p - a * k * .45]; f.append((q, q + 1, q + 2, q + 3))
    o = mesh(v, f, m); o.location = (x, y, z); return o
