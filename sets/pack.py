# python pack.py FRAMES OUT.webp   Puts the dancer's frames side by side in one picture, 6 to a row.
import sys, glob
from PIL import Image
files = sorted(glob.glob(f'{sys.argv[1]}/d*.png')); one = Image.open(files[0]).size; sheet = Image.new('RGBA', (one[0] * 6, one[1] * -(-len(files) // 6)))
for i, f in enumerate(files): sheet.paste(Image.open(f), (i % 6 * one[0], i // 6 * one[1]))
sheet.save(sys.argv[2], quality=86, method=6); print(len(files), one, sheet.size)
