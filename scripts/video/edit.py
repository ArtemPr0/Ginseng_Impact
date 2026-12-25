#!/usr/bin/env python3
"""python3 scripts/video/edit.py <workDir> <music> <out.mp4> [--vertical] [--short] [--music-start=S] [--raw=DIR]

Cuts the Cobalt Reverie trailer from <workDir>/raw/<shot>/NNNNN.jpg (scripts/video/record.sh) and
<workDir>/raw/cards/*.png (trailer-cards.js), in the @ozavry_ reel style: slow push-ins that dissolve into one
another under a poetic caption, then gameplay cut on the beat, then the end card. A soft vignette, a little film
grain and a gentle cobalt-violet grade over everything. --vertical makes the 1080x1920 cut (Reels/Shorts) from shots
recorded natively in portrait (VERTICAL=1 scripts/video/record.sh, --raw=<workDir>/raw-v; the cards stay in raw/cards), --short
keeps only the reel's ~16 s (four vistas, three fights, the end card)."""
import subprocess, sys
from pathlib import Path

work, music, out = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
vertical, short = '--vertical' in sys.argv, '--short' in sys.argv
mstart = next((float(a.split('=')[1]) for a in sys.argv if a.startswith('--music-start=')), 0.0)
raw = next((Path(a.split('=', 1)[1]) for a in sys.argv if a.startswith('--raw=')), work / 'raw')
cards = work / 'raw' / 'cards'
W, H = (1080, 1920) if vertical else (1920, 1080)
FPS = 60  # the takes are 60 fps since 2026-11-29 (read at 30 they played at half speed); cut.py + cuts.py are the current tools

# (shot, seconds to use, start offset in seconds, card or None, transition into the NEXT shot in seconds)
# (FULL stays under the game score's 57.7 s.)
FULL = [
    ('s1-vortex', 3.5, 0.0, 'title', 0.8),
    ('s2-falls', 2.6, 0.0, 's2', 0.8),
    ('s3-cathedral', 2.6, 0.0, 's3', 0.8),
    ('s4-village', 2.6, 0.0, 's4', 0.8),
    ('s5-lune', 2.8, 0.0, 's5', 0.8),
    ('g13-sunken', 3.4, 1.4, 'g13', 0.5),
    # The skeletons: a leg off and it hops, both off and it falls and crawls at him; then the kills, the bones collapsing.
    ('g1-limbs', 4.6, 0.4, 'g1', 0.25),
    ('g1-limbs', 2.7, 6.1, None, 0.25),
    ('g2-earth', 3.0, 0.2, 'g2', 0.25),
    # The whole crush, from the hole opening to the last of the castle falling in.
    ('g3-castle', 5.6, 1.5, 'g3', 0.25),
    ('g8-tornado', 3.1, 0.3, 'g8', 0.25),
    ('g9-spider', 2.7, 1.0, 'g9', 0.25),
    # The snail shoots at him first, then the wall goes up, its next rings break on it, the wall is thrown back.
    ('g12-snail', 6.0, 0.3, 'g12', 0.25),
    ('g4-house', 3.9, 1.2, 'g4', 0.25),
    ('g10-knight-house', 3.8, 1.2, 'g10', 0.25),
    ('g11-knight-head', 3.8, 1.2, 'g11', 0.25),
    ('g6-mushrooms', 4.0, 0.9, 'g6', 0.8),
    ('s6-outro', 4.6, 0.0, 'end', 0.0),
]
SHORT = [
    ('s1-vortex', 3.2, 1.0, 'title', 0.6),
    ('g1-limbs', 2.8, 2.4, None, 0.2),
    ('g2-earth', 2.4, 0.3, None, 0.2),
    ('g10-knight-house', 2.6, 1.5, None, 0.2),
    ('g3-castle', 2.8, 3.6, None, 0.2),
    ('g11-knight-head', 2.6, 1.5, None, 0.2),
    ('g12-snail', 5.2, 0.4, None, 0.2),
    ('g4-house', 3.0, 3.2, None, 0.6),
    ('s6-outro', 3.2, 2.0, 'end', 0.0),
]
EDIT = [s for s in (SHORT if short else FULL) if (raw / s[0]).is_dir()]

args, chains = ['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error'], []
for i, (shot, dur, start, card, _) in enumerate(EDIT):
    args += ['-framerate', str(FPS), '-start_number', str(int(start * FPS)), '-i', str(raw / shot / '%05d.jpg')]
# (The vertical cut takes portrait frames as they are: the playtest of 2026-11-18, round 4, rejected both the centre
# crop of the wide frame and the wide frame shrunk over a blurred fill. A wide frame given to it still gets the crop.)
def portrait(shot):
    from PIL import Image
    with Image.open(next((raw / shot).glob('*.jpg'))) as im: return im.height > im.width
for i, (shot, dur, start, card, _) in enumerate(EDIT):
    head = f'[{i}:v]trim=duration={dur},setpts=PTS-STARTPTS'
    if vertical and portrait(shot): fit = 'scale=1080:1920:flags=lanczos,'
    elif vertical: fit = 'crop=ih*9/16:ih:(iw-ih*9/16)/2:0,scale=1080:1920:flags=lanczos,'
    else: fit = ''
    chains.append(f'{head},{fit}fps={FPS},format=yuv420p,setsar=1[v{i}]')
# Dissolves between shots (xfade offsets are on the joined timeline).
cur, t = 'v0', EDIT[0][1]
starts = [0.0]
for i in range(1, len(EDIT)):
    tr = EDIT[i - 1][4] or 0.04
    off = t - tr
    starts.append(off)
    chains.append(f'[{cur}][v{i}]xfade=transition=fade:duration={tr}:offset={off:.3f}[x{i}]')
    cur, t = f'x{i}', off + EDIT[i][1]
total = t
# Captions: each fades in after its shot starts and out before it ends.
n_in = len(EDIT)
card_inputs = []
for i, (shot, dur, start, card, _) in enumerate(EDIT):
    if not card: continue
    f = cards / f"{'v-' if vertical else ''}{card}.png"
    if not f.exists(): continue
    k = n_in + len(card_inputs)
    card_inputs.append(f)
    a = starts[i] + (0.5 if card not in ('title', 'end') else 0.7)
    b = starts[i] + dur - (0.4 if card != 'end' else 0.0)
    fo = min(b, total) - 0.6
    chains.append(f'[{k}:v]format=rgba,fade=in:st={a:.2f}:d=0.6:alpha=1,fade=out:st={fo:.2f}:d=0.6:alpha=1[c{k}]')
    chains.append(f'[{cur}][c{k}]overlay=0:0:enable=\'between(t,{a:.2f},{min(b, total):.2f})\'[o{k}]')
    cur = f'o{k}'
for f in card_inputs:
    args += ['-loop', '1', '-framerate', str(FPS), '-t', f'{total:.2f}', '-i', str(f)]
# The reel grade: a touch more saturation and violet in the shadows, film grain, a soft vignette; fade from and to black.
chains.append(f'[{cur}]eq=saturation=1.12:contrast=1.04,colorbalance=bs=0.04:rs=0.02,noise=alls=7:allf=t,'
              f'vignette=PI/4.6,fade=in:st=0:d=0.8,fade=out:st={total - 1.0:.2f}:d=1.0,format=yuv420p[vout]')
m = len(EDIT) + len(card_inputs)
args += ['-ss', str(mstart), '-i', music]
chains.append(f'[{m}:a]atrim=0:{total:.2f},asetpts=PTS-STARTPTS,afade=in:st=0:d=0.5,afade=out:st={total - 2.0:.2f}:d=2.0[aout]')
args += ['-filter_complex', ';'.join(chains), '-map', '[vout]', '-map', '[aout]',
         '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-r', str(FPS),
         '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', '-t', f'{total:.2f}', out]
subprocess.run(args, check=True)
print(f'{out}: {total:.1f}s, {len(EDIT)} shots, {len(card_inputs)} cards, {W}x{H}')
