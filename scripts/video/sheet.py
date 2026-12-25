#!/usr/bin/env python3
"""python3 scripts/video/sheet.py <rawDir> <out.jpg> <shot> [<shot>...]: an overview sheet of takes, to choose where a
cut starts. One row per take, a frame every STEP seconds (default 1.0; STEP=0.5 for a closer look), each labelled with
its time in the take's own seconds. COLS limits a row (default 12): a longer take wraps onto more rows. FPS=30 for a
draft take (DRAFT=1)."""
import os, sys
from pathlib import Path
from PIL import Image, ImageDraw

raw, out, shots = Path(sys.argv[1]), sys.argv[2], sys.argv[3:]
step, cols, fps = float(os.environ.get('STEP', 1.0)), int(os.environ.get('COLS', 12)), int(os.environ.get('FPS', 60))
cells = []
for shot in shots:
    frames = sorted((raw / shot).glob('*.jpg'))
    if not frames: print(f'{shot}: no frames'); continue
    per = fps * 2 if shot.endswith('-slow') else fps
    picks = frames[::max(1, int(step * per))]
    for i, f in enumerate(picks):
        cells.append((shot if i % cols == 0 else '', f'{frames.index(f) / per:.1f}', f, i % cols == 0))
    print(f'{shot}: {len(frames)} frames, {len(frames) / per:.1f} s')
with Image.open(cells[0][2]) as im: w0, h0 = im.size
tw = int(os.environ.get('TW', 240)); th = round(tw * h0 / w0)
rows, row = [], []
for c in cells:
    if c[3] and row: rows.append(row); row = []
    row.append(c)
if row: rows.append(row)
sheet = Image.new('RGB', (cols * tw, len(rows) * (th + 18)), (16, 18, 38))
d = ImageDraw.Draw(sheet)
for y, r in enumerate(rows):
    for x, (name, t, f, _) in enumerate(r):
        with Image.open(f) as im: sheet.paste(im.resize((tw, th)), (x * tw, y * (th + 18) + 18))
        d.text((x * tw + 4, y * (th + 18) + 3), f'{name}  {t}s' if name else f'{t}s', fill=(235, 235, 255))
sheet.save(out, quality=82)
print(out, sheet.size)
