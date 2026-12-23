# The dancer on the front page: python dancer.py OUT frames [size]
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *; import people
out, n, H = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); only = [int(k) for k in sys.argv[4].split(',')] if len(sys.argv) > 4 else range(n)
for k in only:
    reset(); q = people.pose(k / n, 0); v, f, w = people.body(q, .0085, True, 0); mats = [mat('#dfe4f2', .16, 1), mat('#ff4d9d', .3, .55, coat=.6), mat('#f6f1ff', .35, .1, coat=.5), mat('#e8c050', .15, 1), mat('#dfe4f2', .16, 1)]
    o = mesh(v.tolist(), f.tolist(), None, True); [o.data.materials.append(m) for m in mats]; o.data.polygons.foreach_set('material_index', w.astype('int32')); h = q['head']
    # A mirror ball for a head: rows of little square mirrors, each tilted a touch differently.
    R = .152; hx, hy, hz = h[0], h[1], h[2] + .035; ball(hx, hy, hz, R * .975, mat('#3a3348', .3, .8), 4); random.seed(3); tiles = [mat(c, .05, 1) for c in ('#ffffff', '#ffd9ec', '#d6ecff', '#fff0c8')]
    for i in range(13):
        a = -math.pi / 2 + math.pi * (i + .5) / 13; m = max(3, int(26 * math.cos(a)))
        for j in range(m):
            t = (j / m + k / n) * 6.2832; d = Vector((math.cos(a) * math.cos(t), math.cos(a) * math.sin(t), math.sin(a))); o = box(0, 0, 0, .031, .031, .006, random.choice(tiles), .002); o.location = Vector((hx, hy, hz)) + d * R; e = d + Vector((random.gauss(0, .09), random.gauss(0, .09), random.gauss(0, .09))); o.rotation_euler = e.to_track_quat('Z', 'X').to_euler()
    p = q['hip']; o = torus(p[0], p[1], p[2] + .085, .128, .017, mat('#f0c850', .18, 1)); o.scale = (1.02, .92, 1.4)
    sky('#f4eeff', '#5a4a78', .7, mid='#b8a8d8'); lamp('AREA', -2.2, -2.6, 3, 150, '#fff2e0', 'base', 1.6, (0, 0, 1.1)); lamp('AREA', 2.4, -1.2, 2, 90, '#d8c8ff', 'base', 1.4, (0, 0, 1)); lamp('AREA', 0, 2.6, 2.8, 160, '#ffffff', 'base', 1.6, (0, 0, 1.2)); lamp('AREA', 0, -3, .4, 40, '#ffd8f0', 'base', 2, (0, 0, .8))
    s = bpy.context.scene; s.render.film_transparent = True; s.render.image_settings.color_mode = 'RGBA'; c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 2.2; o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); o.location = (0, -6, 1.05); o.rotation_euler = (math.pi / 2, 0, 0); s.camera = o
    s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = True; s.view_settings.view_transform = 'Standard'; s.render.resolution_y = H; s.render.resolution_x = int(H * .7); s.render.image_settings.file_format = 'PNG'
    for thing, name, group, power in LIT: setattr(thing, name, power)
    s.render.filepath = f'{out}/d{k:02d}.png'; bpy.ops.render.render(write_still=True)
