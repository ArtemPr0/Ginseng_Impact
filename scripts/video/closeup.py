#!/usr/bin/env python3
"""python3 scripts/video/closeup.py <frame.jpg> <out.png> [zoom=3] [cx=0.5] [cy=0.5]: a still of one part of a frame,
enlarged (nearest neighbour, so the glyphs of the text world stay crisp), in the frame's own shape. For the Build in
Public clip that zooms into the Glyph Gorge's letters."""
import sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
zoom, cx, cy = (float(v) for v in (sys.argv[3:6] + ['3', '0.5', '0.5'][len(sys.argv) - 3:]))
im = Image.open(src)
w, h = im.size
cw, ch = w / zoom, h / zoom
x0 = min(max(0, cx * w - cw / 2), w - cw); y0 = min(max(0, cy * h - ch / 2), h - ch)
im.crop((round(x0), round(y0), round(x0 + cw), round(y0 + ch))).resize((w, h), Image.NEAREST).save(out)
print(out, (w, h), f'x{zoom:g} round ({cx:g}, {cy:g})')
