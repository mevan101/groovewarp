# The 3D sets

Every place on the site is built here with code and rendered with [Blender](https://www.blender.org), which is free. No outside pictures or models are used.

    python3 -m venv venv && venv/bin/pip install bpy pillow scikit-image
    venv/bin/python render.py renders disco,diner .8 12 both     # sets, size, quality, wide|tall|both
    venv/bin/python post.py renders ../site/places disco,diner both
    venv/bin/python dancer.py frames 24 640
    venv/bin/python pack.py frames ../site/places/dancer.webp

A set takes about a minute on a small computer without a graphics card.

- `kit.py`: walls, floors, lamps, chairs, crowds and other parts
- `sets.py`: the 24 sets, made from those parts
- `render.py`: renders each set in three layers: the lights that are always on, and the two groups that take turns on the beat
- `post.py`: mixes the layers into the two pictures the site uses, and adds the glow around bright lights
- `wardrobe.py`: the hats, glasses, jewellery and moustaches, measured on Google's MediaPipe reference face (Apache 2.0). `venv/bin/python wardrobe.py ../site/wardrobe` writes the models; `scripts/items.mjs` then draws their little pictures
- `people.py`, `dancer.py`, `pack.py`: the crowds and the front page's dancer
