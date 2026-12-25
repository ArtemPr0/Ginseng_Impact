#!/usr/bin/env python3
"""python3 scripts/video/review.py <spec.json> <name> <out.jpg>: a sheet of a finished cut, one frame from each of its
parts (AT seconds into the part, default 1.3: the caption is up by then), labelled with the part's shot and its time
in the video. To look a cut over without playing it."""
import json, os, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image, ImageDraw

spec, name, out = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
s = spec[name]
at, cols = float(os.environ.get('AT', 1.3)), int(os.environ.get('COLS', 6))
segs, starts, t = s['segs'], [0.0], s['segs'][0][1]
for i in range(1, len(segs)):
    off = t - (segs[i - 1][4] or 0.04)
    starts.append(off); t = off + segs[i][1]
W, H = s['size']
tw = int(os.environ.get('TW', 320)); th = round(tw * H / W)
sheet = Image.new('RGB', (cols * tw, ((len(segs) + cols - 1) // cols) * (th + 16)), (16, 18, 38))
d = ImageDraw.Draw(sheet)
with tempfile.TemporaryDirectory() as tmp:
    for i, (g, st) in enumerate(zip(segs, starts)):
        f = Path(tmp) / f'{i}.jpg'
        when = st + min(at, g[1] * 0.6)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', f'{when:.2f}', '-i', s['out'], '-frames:v', '1', '-q:v', '3', str(f)], check=True)
        x, y = (i % cols) * tw, (i // cols) * (th + 16)
        sheet.paste(Image.open(f).resize((tw, th)), (x, y + 16))
        d.text((x + 4, y + 2), f'{st:.1f}s  {Path(g[0]).stem}', fill=(235, 235, 255))
sheet.save(out, quality=84)
print(out, sheet.size, f'{t:.1f} s')
