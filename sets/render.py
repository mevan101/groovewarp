# python render.py OUT set[,set] [scale] [samples] [wide|tall|both]
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit, sets, time
out, names, scale, spp, way = sys.argv[1], sys.argv[2].split(','), float(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
for n in names:
    for wide in {'wide': [True], 'tall': [False], 'both': [True, False]}[way]:
        t = time.time(); kit.reset(); shot = sets.SETS[n]() or {}; kit.shoot(f'{out}/{n}', wide, spp, scale=scale, **shot); print('done', n, wide, round(time.time() - t), 's', flush=True)
