#!/usr/bin/env python3
"""python3 scripts/video/song.py <rawDir> <outDir> [clip...]: cuts the silent "song clips" (2026-12-31).

The user posts these from a phone and adds the sound in the app (TikTok, Instagram, YouTube Shorts), so a clip
carries NO audio track. They are built like the four reference reels the user sent (measured from their frames):
16.0 s, portrait, four tableaux of exactly 4.0 s, hard cuts at 4, 8 and 12 s, a fade from black over the first half
second and to black over the last 0.7 s, a near-still camera on one centred subject. The look is the game's own
(the calm grade of scripts/video/cut.py): the reels' low-resolution dither is not copied.

A tableau is a take of scripts/perf/play/trailer-shots.js (its `m…` shots, recorded with VERTICAL=1 into
<rawDir>/<shot>/NNNNN.jpg at 60 fps, 4.2 s each). CLIPS[name] = [[shot, start seconds, flag...], x4]; the flag "lift"
raises a part's mid-tones. Everything is checked before ffmpeg starts.
These clips never go to the contest: no caption, no tag, no music in the file."""
import subprocess, sys
from pathlib import Path

FPS, PART, W, H = 60, 4.0, 1080, 1920
FADE_IN, FADE_OUT = 0.5, 0.7

# (A take is 4.2 s: a part starts 0.1 s in.)
CLIPS = {
    '01-the-eye': [['mi-eye', 0.1], ['mi-cyclops', 0.1], ['mi-falls', 0.1], ['mi-bloodeye', 0.1]],
    '02-moonsap-court': [['mk-castle', 0.1], ['mk-carriage', 0.1], ['mk-cups', 0.1], ['mk-king', 0.1]],
    '03-snow-quarter': [['mk-spider', 0.1], ['mk-plague', 0.1], ['mk-monk', 0.1], ['mk-dragon', 0.1]],
    '04-frog-dream': [['md-avenue', 0.1], ['md-island', 0.1], ['md-wizard', 0.1], ['md-frog', 0.1]],
    '05-sunken-city': [['ms-street', 0.1], ['ms-skull', 0.1], ['ms-guard', 0.1], ['ms-octopus', 0.1]],
    '06-alley-of-graves': [['mg-alley', 0.1], ['mg-witch', 0.1], ['mg-skeleton', 0.1], ['mg-tower', 0.1]],
    '07-bone-quarter': [['mb-moon', 0.1], ['mb-lowrider', 0.1], ['mb-slim', 0.1], ['mb-boss', 0.1]],
    '08-star-sea': [['mt-tower', 0.1], ['mt-wizard', 0.1], ['mt-blob', 0.1], ['mt-galleon', 0.1]],
    '09-eclipse': [['mi-spire', 0.1], ['mi-standard', 0.1], ['mi-loggiant', 0.1], ['mi-head', 0.1]],
    '10-giants': [['mi-hollowking', 0.1], ['mi-yeti', 0.1], ['mi-colossus2', 0.1], ['mi-wyrm', 0.1]],
    '11-dragons-vale': [['mv-village', 0.1], ['mv-head', 0.1], ['mv-castle', 0.1], ['mv-dragon', 0.1]],
    '12-old-gods': [['mi-facetree', 0.1], ['mi-eye2', 0.1], ['mi-worldtree', 0.1], ['mm-hall', 0.1]],
}


def cut(raw: Path, out: Path, name: str) -> None:
    segs = CLIPS[name]
    problems = []
    for shot, start, *fl in segs:
        d = raw / shot
        if not d.is_dir(): problems.append(f'shot missing: {d}'); continue
        have, first = len(list(d.glob('*.jpg'))), int(start * FPS)
        if have < first + int(PART * FPS): problems.append(f'{shot}: {have} frames, needs {first + int(PART * FPS)}')
    if problems: raise SystemExit(f'{name}: cannot cut\n  ' + '\n  '.join(problems))
    args, chains = ['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error'], []
    for i, (shot, start, *fl) in enumerate(segs):
        args += ['-framerate', str(FPS), '-start_number', str(int(start * FPS)), '-i', str(raw / shot / '%05d.jpg')]
        lift = ',eq=gamma=1.9:saturation=1.12' if 'lift' in fl else ''
        chains.append(f'[{i}:v]trim=duration={PART},setpts=PTS-STARTPTS,scale={W}:{H}:flags=lanczos,fps={FPS},format=yuv420p,setsar=1{lift}[v{i}]')
    total = PART * len(segs)
    chains.append(''.join(f'[v{i}]' for i in range(len(segs))) + f'concat=n={len(segs)}:v=1:a=0[j]')
    # (The vignette is gentler than the wide cuts' PI/4.8: on a portrait frame that one reached a third of the way in from
    # the top and the bottom and took a quarter of the light, leaving a part's mean near 40 of 255.)
    chains.append(f'[j]eq=saturation=1.12:contrast=1.04,colorbalance=bs=0.04:rs=0.02,noise=alls=3:allf=t,vignette=PI/7.5,'
                  f'fade=in:st=0:d={FADE_IN},fade=out:st={total - FADE_OUT:.2f}:d={FADE_OUT},'
                  # (The frames are JPEGs: full range, BT.601. A phone app expects what a phone camera writes, video range
                  # and BT.709, said in the file; left as they were, an app that ignores the flags shows crushed darks and
                  # shifted colours. Checked on flat patches: the stored values match BT.709 video range to within 1.)
                  f'scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p,'
                  f'setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709[vout]')
    out.mkdir(parents=True, exist_ok=True)
    f = out / f'{name}.mp4'
    # (No audio stream at all, and a ceiling on the rate so a phone app takes the file.)
    args += ['-filter_complex', ';'.join(chains), '-map', '[vout]', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16',
             '-maxrate', '28M', '-bufsize', '56M', '-pix_fmt', 'yuv420p', '-r', str(FPS), '-movflags', '+faststart', '-t', f'{total:.2f}', str(f)]
    subprocess.run(args, check=True)
    print(f'{f}: {total:.1f}s, {len(segs)} tableaux, {W}x{H} at {FPS} fps, no audio')


if __name__ == '__main__':
    if len(sys.argv) < 3: raise SystemExit(__doc__)
    raw, out = Path(sys.argv[1]), Path(sys.argv[2])
    for name in sys.argv[3:] or list(CLIPS):
        if name not in CLIPS: raise SystemExit(f'{name}: not a clip ({", ".join(CLIPS)})')
        cut(raw, out, name)
