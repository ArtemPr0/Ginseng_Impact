#!/usr/bin/env python3
"""python3 scripts/video/cut.py <spec.json> <name> [<name>...]: cuts the named videos of a spec (scripts/video/cuts.py
writes it), in the trailer's look, at any frame size.

spec[name] = {"size": [W, H], "raw": dir, "cards": dir, "music": file, "mstart": seconds, "mvol": 0.8,
              "segs": [[shot, seconds, start, card|null, transition, flag...], ...],
              "sfx": [[seconds into the video, sound file, gain, longest it may ring], ...], "out": file}

A shot is a frame folder under `raw` (NNNNN.jpg at 60 fps, from scripts/video/record.sh) or the path of a still
(.png/.jpg: held for its seconds under a slow push-in). `start` is in the shot's own game seconds. Flags:
  "bars"  a letterbox (a flashback);
  "dim"   the picture at half brightness, for a card of words to stand on (the title, the end card);
  "lift"  the mid-tones raised (a world drawn as letters on black cells is dark however bright its letters are);
  "slow"  real slow motion: the frames of <shot>-slow (recorded with SLOW=1 at half the game step), so every video
          frame is a new frame; the normal take is used (at normal speed) where no slow take exists.
A card is a PNG in `cards` (trailer-cards.js), laid over its shot. The sound is the music with the game's own sound
effects laid on it at the moments scripts/video/cuts.py gives, then brought to one loudness (-15 LUFS). Everything
is checked before ffmpeg starts: a missing folder, card, frame or sound stops the cut with its name (a short take
would silently shift every later dissolve)."""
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
    sfx = s.get('sfx', [])
    for at, f, gain, *_ in sfx:
        if not Path(f).exists(): problems.append(f'sound missing: {f}')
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
            # (On its own backdrop's colour: on another, the still was a grey box between two darker bands.)
            with Image.open(p) as im: r, g, b = im.convert('RGB').getpixel((2, 2))
            fit = (f'scale={W}:{H}:force_original_aspect_ratio=decrease:flags=lanczos,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color=0x{r:02x}{g:02x}{b:02x},'
                   f"zoompan=z='1+0.00045*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{H}:fps={FPS},")
        else:
            d, _ = source(raw, shot, fl)
            with Image.open(next(iter(sorted(d.glob('*.jpg'))))) as im: w, h = im.size
            if abs(w / h - W / H) < 0.02: fit = f'scale={W}:{H}:flags=lanczos,'
            elif w / h > W / H: fit = f'crop=ih*{W}/{H}:ih:(iw-ih*{W}/{H})/2:0,scale={W}:{H}:flags=lanczos,'
            else: fit = f'crop=iw:iw*{H}/{W}:0:(ih-iw*{H}/{W})/2,scale={W}:{H}:flags=lanczos,'
        bars = ',drawbox=x=0:y=0:w=iw:h=ih*0.1:color=black:t=fill,drawbox=x=0:y=ih*0.9:w=iw:h=ih*0.1:color=black:t=fill' if 'bars' in fl else ''
        if 'dim' in fl: bars += ',lutrgb=r=val*0.45:g=val*0.45:b=val*0.52'
        if 'lift' in fl: bars += ',eq=gamma=1.5:saturation=1.12'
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
        a = starts[i] + 0.12
        b = min(starts[i] + dur - 0.1, total)
        chains.append(f'[{k}:v]scale={W}:{H}:flags=lanczos,format=rgba,fade=in:st={a:.2f}:d=0.25:alpha=1,fade=out:st={b - 0.3:.2f}:d=0.3:alpha=1[c{k}]')
        chains.append(f"[{cur}][c{k}]overlay=0:0:enable='between(t,{a:.2f},{b:.2f})'[o{k}]")
        cur = f'o{k}'
    for f in card_inputs:
        args += ['-loop', '1', '-framerate', str(FPS), '-t', f'{total:.2f}', '-i', str(f)]
    # The grade: the shadows lifted (the game is lit for a dark room: on a phone half the cut of 2026-12-25 was near
    # black, and its contrast and vignette made that worse), a touch more saturation, a little grain (light: heavy
    # per-frame grain turned to blocks at 60 fps), a faint vignette; fades from and to black.
    chains.append(f'[{cur}]eq=gamma=1.16:saturation=1.1,colorbalance=bs=0.03:rs=0.015,noise=alls=2:allf=t,'
                  f'vignette=PI/7,fade=in:st=0:d=0.35,fade=out:st={total - 0.8:.2f}:d=0.8,format=yuv420p[vout]')
    m = n_in + len(card_inputs)
    args += ['-ss', str(s.get('mstart', 0)), '-i', s['music']]
    chains.append(f"[{m}:a]atrim=0:{total:.2f},asetpts=PTS-STARTPTS,volume={s.get('mvol', 0.8)},afade=in:st=0:d=0.4,afade=out:st={total - 2.0:.2f}:d=2.0[mus]")
    mix = ['[mus]']
    for j, (at, f, gain, *rest) in enumerate(sfx):
        if at >= total - 0.05: continue
        longest = rest[0] if rest else 3.5   # (a rumble or a drone would ring on under the next parts)
        args += ['-i', f]
        chains.append(f'[{m + 1 + len(mix) - 1}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:{longest},afade=t=out:st={longest - 0.4:.2f}:d=0.4,'
                      f'volume={gain},adelay={int(at * 1000)}:all=1[s{j}]')
        mix.append(f'[s{j}]')
    chains.append(f"{''.join(mix)}amix=inputs={len(mix)}:normalize=0:duration=first,alimiter=limit=0.95,loudnorm=I=-15:TP=-1.5:LRA=11,aresample=48000[aout]")
    Path(s['out']).parent.mkdir(parents=True, exist_ok=True)
    args += ['-filter_complex', ';'.join(chains), '-map', '[vout]', '-map', '[aout]',
             '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-pix_fmt', 'yuv420p', '-r', str(FPS),
             '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', '-t', f'{total:.2f}', s['out']]
    subprocess.run(args, check=True)
    print(f"{s['out']}: {total:.1f}s, {len(segs)} segs, {len(card_inputs)} cards, {len(mix) - 1} sounds, {W}x{H} at {FPS} fps")


if __name__ == '__main__':
    if len(sys.argv) < 3: raise SystemExit(__doc__)
    spec = json.load(open(sys.argv[1]))
    for name in sys.argv[2:]:
        if name not in spec: raise SystemExit(f'{name}: not in the spec ({", ".join(spec)})')
        cut(spec, name)
