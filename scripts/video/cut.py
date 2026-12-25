#!/usr/bin/env python3
"""python3 scripts/video/cut.py <spec.json> <name> [<name>...]: cuts the named videos of a spec (scripts/video/cuts.py
writes it), in the trailer's look, at any frame size.

spec[name] = {"size": [W, H], "raw": dir, "cards": dir, "music": file, "mstart": seconds,
              "segs": [[shot, seconds, start, card|null, transition, flag...], ...], "out": file}

A shot is a frame folder under `raw` (NNNNN.jpg at 60 fps, from scripts/video/record.sh) or the path of a still
(.png/.jpg: held for its seconds under a slow push-in). `start` is in the shot's own game seconds. Flags:
  "bars"  a letterbox (a flashback);
  "slow"  real slow motion: the frames of <shot>-slow (recorded with SLOW=1 at half the game step), so every video
          frame is a new frame; the normal take is used (at normal speed) where no slow take exists.
A card is a PNG in `cards` (trailer-cards.js), laid over its shot. Everything is checked before ffmpeg starts: a
missing folder, card or frame stops the cut with its name (a short take would silently shift every later dissolve)."""
import json, subprocess, sys
from pathlib import Path
from PIL import Image

FPS = 60


def source(raw: Path, shot: str, flags):
    """(folder, frames per game second) for a shot: its slow take when asked for and there, else the normal one."""
    slow = raw / f'{shot}-slow'
    if 'slow' in flags and slow.is_dir(): return slow, FPS * 2
    return raw / shot, FPS


def cut(spec: dict, name: str) -> None:
    s = spec[name]
    W, H = s['size']
    raw, cards, segs = Path(s['raw']), Path(s['cards']), s['segs']
    problems = []
    for shot, dur, start, card, tr, *fl in segs:
        p = Path(shot)
        if p.suffix in ('.png', '.jpg'):
            if not p.exists(): problems.append(f'still missing: {p}')
        else:
            d, per = source(raw, shot, fl)
            if not d.is_dir(): problems.append(f'shot missing: {d}'); continue
            have, first = len(list(d.glob('*.jpg'))), int(start * per)
            if have < first + int(dur * FPS): problems.append(f'{d.name}: {have} frames, needs {first + int(dur * FPS)} (start {start}s + {dur}s)')
        if card and not (cards / f'{card}.png').exists(): problems.append(f'card missing: {card}.png')
    if not Path(s['music']).exists(): problems.append(f"music missing: {s['music']}")
    if problems: raise SystemExit(f'{name}: cannot cut\n  ' + '\n  '.join(problems))

    args, chains = ['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error'], []
    for shot, dur, start, card, tr, *fl in segs:
        p = Path(shot)
        if p.suffix in ('.png', '.jpg'):
            args += ['-loop', '1', '-framerate', str(FPS), '-t', f'{dur + 0.5:.2f}', '-i', str(p)]
        else:
            d, per = source(raw, shot, fl)
            args += ['-framerate', str(FPS), '-start_number', str(int(start * per)), '-i', str(d / '%05d.jpg')]
    for i, (shot, dur, start, card, tr, *fl) in enumerate(segs):
        p = Path(shot)
        head = f'[{i}:v]trim=duration={dur},setpts=PTS-STARTPTS'
        if p.suffix in ('.png', '.jpg'):
            # A still: fitted inside the frame over a dark backdrop, a slow push-in.
            fit = (f'scale={W}:{H}:force_original_aspect_ratio=decrease:flags=lanczos,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color=0x101226,'
                   f"zoompan=z='1+0.00045*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{H}:fps={FPS},")
        else:
            d, _ = source(raw, shot, fl)
            with Image.open(next(iter(sorted(d.glob('*.jpg'))))) as im: w, h = im.size
            if abs(w / h - W / H) < 0.02: fit = f'scale={W}:{H}:flags=lanczos,'
            elif w / h > W / H: fit = f'crop=ih*{W}/{H}:ih:(iw-ih*{W}/{H})/2:0,scale={W}:{H}:flags=lanczos,'
            else: fit = f'crop=iw:iw*{H}/{W}:0:(ih-iw*{H}/{W})/2,scale={W}:{H}:flags=lanczos,'
        bars = ',drawbox=x=0:y=0:w=iw:h=ih*0.1:color=black:t=fill,drawbox=x=0:y=ih*0.9:w=iw:h=ih*0.1:color=black:t=fill' if 'bars' in fl else ''
        chains.append(f'{head},{fit}fps={FPS},format=yuv420p,setsar=1{bars}[v{i}]')
    # Dissolves between shots (xfade offsets are on the joined timeline).
    cur, t, starts = 'v0', segs[0][1], [0.0]
    for i in range(1, len(segs)):
        tr = segs[i - 1][4] or 0.04
        off = t - tr
        starts.append(off)
        chains.append(f'[{cur}][v{i}]xfade=transition=fade:duration={tr}:offset={off:.3f}[x{i}]')
        cur, t = f'x{i}', off + segs[i][1]
    total = t
    # Captions: each fades in after its shot starts and out before it ends.
    n_in, card_inputs = len(segs), []
    for i, (shot, dur, start, card, tr, *fl) in enumerate(segs):
        if not card: continue
        k = n_in + len(card_inputs)
        card_inputs.append(cards / f'{card}.png')
        a = starts[i] + 0.35
        b = min(starts[i] + dur - 0.2, total)
        chains.append(f'[{k}:v]scale={W}:{H}:flags=lanczos,format=rgba,fade=in:st={a:.2f}:d=0.45:alpha=1,fade=out:st={b - 0.45:.2f}:d=0.45:alpha=1[c{k}]')
        chains.append(f"[{cur}][c{k}]overlay=0:0:enable='between(t,{a:.2f},{b:.2f})'[o{k}]")
        cur = f'o{k}'
    for f in card_inputs:
        args += ['-loop', '1', '-framerate', str(FPS), '-t', f'{total:.2f}', '-i', str(f)]
    # The reel grade: a touch more saturation and violet in the shadows, a little grain (light: heavy per-frame grain
    # turned to blocks at 60 fps), a soft vignette; fades from and to black.
    chains.append(f'[{cur}]eq=saturation=1.12:contrast=1.04,colorbalance=bs=0.04:rs=0.02,noise=alls=2:allf=t,'
                  f'vignette=PI/4.8,fade=in:st=0:d=0.6,fade=out:st={total - 1.0:.2f}:d=1.0,format=yuv420p[vout]')
    m = n_in + len(card_inputs)
    args += ['-ss', str(s.get('mstart', 0)), '-i', s['music']]
    chains.append(f'[{m}:a]atrim=0:{total:.2f},asetpts=PTS-STARTPTS,afade=in:st=0:d=0.5,afade=out:st={total - 2.0:.2f}:d=2.0[aout]')
    Path(s['out']).parent.mkdir(parents=True, exist_ok=True)
    args += ['-filter_complex', ';'.join(chains), '-map', '[vout]', '-map', '[aout]',
             '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-pix_fmt', 'yuv420p', '-r', str(FPS),
             '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', '-t', f'{total:.2f}', s['out']]
    subprocess.run(args, check=True)
    print(f"{s['out']}: {total:.1f}s, {len(segs)} segs, {len(card_inputs)} cards, {W}x{H} at {FPS} fps")


if __name__ == '__main__':
    if len(sys.argv) < 3: raise SystemExit(__doc__)
    spec = json.load(open(sys.argv[1]))
    for name in sys.argv[2:]:
        if name not in spec: raise SystemExit(f'{name}: not in the spec ({", ".join(spec)})')
        cut(spec, name)
