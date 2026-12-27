#!/usr/bin/env python3
"""scripts/video/meshygrid.py <workDir>: the trailer's "every model made with Meshy" pictures.

Lays the studio renders of the raw Meshy models (scripts/video/studio.js, <workDir>/raw/studio/<id>.png) out as a
grid of six by three on their own backdrop, and writes it three times over as it fills, a row at a time:
<workDir>/raw/studio/meshy-grid-1.png (the heroes and the bosses), -2 (and the folk and the giants), -3 (and the
places). The cut shows them one after the other under one caption (scripts/video/cuts.py), so the models come up
in three beats and stay. Everything in the grid is in the trailer before it: what was just seen in the game is
shown again as it came out of Meshy. Run after scripts/video/stills.sh has made the renders.
"""
import math
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageOps, ImageStat

ROWS = [
    ['knight', 'wizard', 'archer', 'octopus', 'cyclops', 'loggiant'],
    ['skeleton', 'skeleton-king', 'typo-stripe', 'colossus', 'spiderchapel', 'head'],
    ['village-house', 'drowned-church', 'gang-moon', 'lowrider', 'sky-galleon', 'castle'],
]
W, H = 1920, 1080
# (The grid ends above the caption's line, at 0.86 of the height; its sides stand in from the frame's, where the
# cut's vignette is.)
TOP, BOTTOM, SIDE = 60, 880, 130
# How much of its cell a model fills, and the mean brightness a dark model is raised to (of 255).
FILL, MID = 0.88, 104


def model(im, back):
    """A studio render cut to its model and made readable: (picture, mask). The renders leave a wide margin round the
    model, and the dark ones (the knight's plate, the Cyclops, the Log Giant) are near the backdrop's own grey: in
    the cut, under its grade, they were shapes one could not make out. Each is raised by its own gamma to a middle
    brightness, never darkened; the backdrop is not touched."""
    im = im.convert('RGB')
    mask = ImageChops.difference(im, Image.new('RGB', im.size, back)).convert('L').point(lambda v: 255 if v > 6 else 0)
    box = mask.getbbox()
    if not box: return im, mask
    im, mask = im.crop(box), mask.crop(box)
    # (The model is all that the backdrop round it does not reach: a pixel of its own that happens to be the
    # backdrop's grey is still the model. Left out, such pixels stayed dark in a raised body, as specks.)
    wide = ImageOps.expand(mask, 1, 0)
    ImageDraw.floodfill(wide, (0, 0), 128)
    mask = wide.crop((1, 1, wide.width - 1, wide.height - 1)).point(lambda v: 0 if v == 128 else 255)
    mean = max(1.0, ImageStat.Stat(im.convert('L'), mask).mean[0])
    g = min(1.0, max(0.5, math.log(MID / 255) / math.log(min(254.0, mean) / 255)))
    return im.point(lambda v: round(255 * (v / 255) ** g)), mask


def main():
    st = Path(sys.argv[1]).expanduser() / 'raw' / 'studio'
    missing = [i for row in ROWS for i in row if not (st / f'{i}.png').exists()]
    if missing: raise SystemExit(f'no studio render of: {", ".join(missing)} (scripts/video/stills.sh makes them)')
    with Image.open(st / f'{ROWS[0][0]}.png') as im: back = im.convert('RGB').getpixel((2, 2))
    cw, ch = (W - 2 * SIDE) // len(ROWS[0]), (BOTTOM - TOP) // len(ROWS)
    sheet = Image.new('RGB', (W, H), back)
    for r, row in enumerate(ROWS):
        for c, name in enumerate(row):
            with Image.open(st / f'{name}.png') as src: im, mask = model(src, back)
            k = min(cw * FILL / im.width, ch * FILL / im.height)
            size = (round(im.width * k), round(im.height * k))
            im, mask = im.resize(size, Image.LANCZOS), mask.resize(size, Image.LANCZOS)
            sheet.paste(im, (SIDE + c * cw + (cw - size[0]) // 2, TOP + r * ch + (ch - size[1]) // 2), mask)
        sheet.save(st / f'meshy-grid-{r + 1}.png')
    print(f'meshy-grid-1..{len(ROWS)}.png: {sum(len(r) for r in ROWS)} models, cells {cw}x{ch}')


if __name__ == '__main__':
    main()
