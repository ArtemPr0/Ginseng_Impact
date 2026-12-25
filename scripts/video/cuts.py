#!/usr/bin/env python3
"""python3 scripts/video/cuts.py <workDir> [<outDir>]: writes <workDir>/spec.json (every cut, for scripts/video/cut.py)
and <workDir>/cards.js (the caption cards' text, `window.__bip` for scripts/perf/play/trailer-cards.js).

The cuts (round 11, December 2026): the contest trailer (16:9), the reel (9:16) and the ten Build in Public clips
(9:16, each over 40 s, a caption on every part). Takes come from <workDir>/raw (landscape) and <workDir>/raw-v
(portrait), recorded by scripts/video/batch.sh; stills (studio renders of the raw Meshy models, scripts/video/studio.js,
and glyph-closeup.png, cut from a take by scripts/video/closeup.py) from <workDir>/raw/studio; cards from <workDir>/raw/cards. Finished files go to <outDir> (default
<workDir>/out).

A segment is S(shot, seconds, start, card, transition, flags...): `start` in the take's own seconds (a shot's clock
starts with its first frame, so the events in trailer-shots.js fall at their written times). A start that would run
a part past the end of its take is moved back (and said), so a held-longer part never runs out of frames.

The typos (the wave and the infect scene) are cut in only once their takes exist (g22-typo-wave and g23-infect in
both raw folders), which needs their Meshy bodies; until then the same cuts show the Glyph Gorge itself
(g24-glyphs, g25-glyph-spell) and say nothing of zombies. TYPOS=0 or TYPOS=1 forces either."""
import json, os, sys
from pathlib import Path

WORK = Path(sys.argv[1]).expanduser()
OUT = Path(sys.argv[2]).expanduser() if len(sys.argv) > 2 else WORK / 'out'
REPO = Path(__file__).resolve().parents[2]
MUS = REPO / 'src' / 'assets' / 'music' / 'licensed'
ST = WORK / 'raw' / 'studio'

TYPOS = all((WORK / d / t).is_dir() for d in ('raw', 'raw-v') for t in ('g22-typo-wave', 'g23-infect'))
if os.environ.get('TYPOS') in ('0', '1'): TYPOS = os.environ['TYPOS'] == '1'

# Numbers said on screen, from the code (docs/award/entry.md "Facts"): recompute before a re-cut.
SPELLS, MODELS, PLACES, BOSSES = 52, 220, 17, 23


def top(a, b=None, c=None):
    """A hook at the top (bold), an optional second line under it, an optional line at the bottom."""
    lines = [[a, 700, 60, 0.115]]
    if b: lines.append([b, 500, 44, 0.16])
    if c: lines.append([c, 500, 42, 0.86])
    return lines


CARDS = {}


def card(name, *lines):
    CARDS[name] = top(*lines)
    return 'v-' + name


def S(shot, dur, start=0.0, c=None, tr=0.3, *flags):
    return [shot, dur, start, c, tr, *flags]


def still(name, dur, c=None):
    return [str(ST / f'{name}.png'), dur, 0, c, 0.3]


END = 'v-bend'
CARDS['bend'] = [['COBALT REVERIE', 700, 110, 0.42], ['Free in your browser · up to 4 players', 500, 44, 0.5],
                 ['3D models made with Meshy', 500, 42, 0.56], ['#ZAxisAwards', 500, 42, 0.62]]
# The trailer's cards for what round 10 and 11 added (the older ones are in trailer-cards.js).
for name, text, size, y in [
    ('s7', 'A moon in sunglasses over the Bone Quarter', 56, 0.82), ('s8', 'A gorge written in letters', 56, 0.82),
    ('s9', 'Galleons over the Star Sea', 56, 0.82), ('s10', 'Goblin Hollow', 56, 0.82),
    ('g14', 'A world of red and black', 50, 0.86), ('g15', 'Lift the ground. Drop it burning.', 50, 0.86),
    ('g16', 'A sun, hurled down', 50, 0.86), ('g17', 'A falling moon, split in two', 50, 0.86),
    ('g20', 'Sir Aldric breaks the world like glass', 50, 0.86), ('g21', 'Two orbs. One trench.', 50, 0.86),
    ('g22', 'Knock on the church door', 50, 0.86), ('g23', 'The typos overwrite people into text', 50, 0.86),
    ('g24', 'One pass rewrites the frame as text', 50, 0.86), ('g25', 'Even the spells are letters', 50, 0.86),
    # (Since 2026-11-19 Wren grows one long mushroom and rides it: the first trailer's card spoke of a wall of them.)
    ('g6', 'Grow a mushroom. Ride it over the rooftops.', 50, 0.86),
]:
    CARDS[name] = [[text, 500, size, y]]

OUTRO = S('s6-outro', 5.0, 0.6, END, 0)

CLIPS = {
  'bip-01-everything-breaks': ('lean', 83, [
    S('s1-vortex', 4.2, 0.6, card('a0', 'I made a game where', 'everything breaks', 'Cobalt Reverie · free in your browser')),
    S('g3-castle', 5.6, 1.6, card('a1', 'A black hole in a castle', 'it swallows the stones, then blasts them out')),
    S('g20-worldbreak', 6.0, 0.4, card('a2', 'Punch the air: it cracks like glass', 'then the village is a trench', 'every house is a real Meshy 3D model')),
    S('g21-convergence', 6.2, 0.4, card('a3', 'Two orbs become one', 'and carve a road through everything')),
    S('g4-house', 4.6, 1.2, card('a4', 'Lift a whole house', "Orlan's telekinesis")),
    S('g10-knight-house', 4.2, 1.2, card('a5', 'Throw a knight through it', None, 'the hole is cut into the exact mesh you see')),
    S('g15-gather', 5.0, 2.2, card('a6', 'Lift the ground itself', 'drop it burning')),
    S('g12-snail', 5.6, 1.2, card('a7', 'Raise a wall, throw it back', "it blocks the snail's shots first")),
    OUTRO,
  ]),
  'bip-02-octopus-boss': ('boss', 80, [
    S('g13-sunken', 4.0, 1.8, card('b0', 'My octopus boss', 'grabs you and throws you', 'Big Gerald · the Sunken City')),
    S('n2-gerald', 4.6, 2.6, card('b1', 'He seizes you...', '...winds an arm round you and throws you')),
    still('octopus', 4.4, card('b2', 'Step 1: the body', 'Meshy, from a text prompt', 'a crowned deep-sea octopus king')),
    still('gerald-tentacle', 4.4, card('b3', 'Step 2: ONE tentacle', 'also Meshy, copied 8 times round him')),
    S('n2-coil', 4.4, 2.6, card('b4', 'Step 3: bones in code', 'the arm coils round the hero', 'inverse kinematics, twelve bones an arm')),
    S('n2-gerald', 4.0, 0.2, card('b5', 'Problem: grabs through walls', None, 'fix: a line-of-sight check before every grab')),
    S('n2-gerald', 4.6, 3.0, card('b6', 'Hit the arm 3 times', 'and he drops your friend'), 0.3, 'slow'),
    S('n2-gerald', 4.0, 6.0, card('b7', 'Then he inks', 'out of his siphon, never inside him')),
    OUTRO,
  ]),
  'bip-03-online-coop': ('lean-2', 30, [
    S('n1-coop', 4.2, 0.8, card('c0', 'Bring 3 friends', 'online co-op in a browser', 'no install · a 5-letter room code')),
    S('s1-vortex', 4.0, 0.6, card('c1', 'One glowing world', 'explore it together')),
    S('n1-coop', 4.4, 2.4, card('c2', 'Everyone sees the same world', 'bosses, loot, broken walls')),
    S('g1-limbs', 4.6, 1.4, card('c3', 'Fight side by side', 'skeletons fall into heaps of bones')),
    S('n2-gerald', 4.4, 2.8, card('c4', 'A boss grabs your friend?', 'hit the arm to free them')),
    S('n5-bones', 4.4, 2.2, card('c5', 'One shared loot pile', 'first to grab it keeps it')),
    S('n3-memory', 4.6, 11.0, card('c6', 'Win back lost memories', 'the whole squad watches them'), 0.3, 'bars'),
    S('g3-castle', 4.6, 3.2, card('c7', 'Or tear the world apart', 'PvP in four arenas too')),
    OUTRO,
  ]),
  'bip-04-skeletons': ('graveyard', 20, [
    S('s3-cathedral', 3.6, 0.0, card('d0', 'My skeletons', 'fall to pieces', 'Cobalt Reverie · free in your browser')),
    S('g1-limbs', 4.6, 0.6, card('d1', 'A sip first', 'then one blow')),
    S('g1-limbs', 4.4, 2.4, card('d2', 'Watch again, slower', None, 'no gore: bones burst in a gold puff'), 0.3, 'slow'),
    S('g1-limbs', 3.4, 4.2, card('d3', 'He turns to the next', 'a heap of bones each')),
    S('g17-moonfall', 5.4, 0.8, card('d4', 'Or drop a moon on the graveyard', "Sir Aldric's Moonfall")),
    S('n5-bones', 4.4, 0.2, card('d5', 'Their king rises', 'Sir Bonesworth defends his throne')),
    S('n5-bones', 2.6, 4.4, card('d6', 'One hit and he breaks', 'and drops his crown')),
    S('g9-spider', 4.4, 1.2, card('d7', 'Stranger things walk the snow', 'the Spider Chapel')),
    OUTRO,
  ]),
  'bip-05-mushroom-walk': ('dream', 10, [
    S('s5-lune', 3.6, 0.0, card('e0', 'How I built', 'a mushroom you can ride', "Wren's power in Cobalt Reverie")),
    S('n7-fungus', 4.6, 0.4, card('e1', 'Hold Space', 'a mushroom grows under him')),
    S('g6-mushrooms', 4.6, 1.4, card('e2', 'Run to steer it', 'the stalk follows his path')),
    S('g9-spider', 4.0, 0.6, card('e3', 'Wren: bow, ice and fungus', 'his mushroom took four versions')),
    S('g6-mushrooms', 4.6, 0.6, card('e4', 'Now: one big mushroom', 'small ones round its stem'), 0.3, 'slow'),
    # (The take passes behind towers at 6 s and at 8 s in portrait: these two parts keep to its clear stretches.)
    S('n7-fungus', 3.8, 1.4, card('e5', 'Problem: the stem lagged the cap', None, 'fix: new slices drawn in full at once')),
    S('n7-fungus', 4.0, 9.2, card('e6', 'Then ride it anywhere', 'over walls, over the plaza')),
    S('s4-village', 3.6, 0.0, card('e7', 'Every note came from playtests', "mine, my brother's, our friends'")),
    OUTRO,
  ]),
  'bip-06-endless-halls': ('dream', 60, [
    S('s4-village', 3.6, 0.0, card('f0', "Under my game's castle", "there's a maze of empty halls", 'the Endless Halls')),
    S('n4-halls', 4.6, 0.6, card('f1', 'Corridors that loop', "walk far enough: you're back")),
    still('halls-wall', 4.0, card('f2', 'Built from Meshy pieces', 'walls, doorways, light panels, shelves')),
    S('n4-halls', 4.4, 4.4, card('f3', 'Cobalt wallpaper', 'pale light panels, damp carpet')),
    S('n6-halls', 4.6, 0.6, card('f4', 'Problem: panels blinded you', None, 'fix: their glow cut to half')),
    S('n6-halls', 4.2, 4.6, card('f5', 'Same maze for every player', "it's built from one seed")),
    S('n4-halls', 4.2, 2.0, card('f6', 'Find the way out', 'or get lost with friends'), 0.3, 'slow'),
    OUTRO,
  ]),
  ('bip-07-typos' if TYPOS else 'bip-07-text-world'): ('graveyard', 60, [
    S('s8-gorge', 4.0, 0.2, card('k0', 'I turned part of my game', 'into TEXT', 'the Glyph Gorge · Cobalt Reverie')),
    S('g23-infect', 4.6, 1.0, card('k1', 'Every pixel is a letter', 'except these two pilgrims')),
    S('g23-infect', 4.8, 5.0, card('k2', 'Then the typos catch them', 'and red letters spill')),
    S('g23-infect', 4.8, 10.0, card('k3', 'They are overwritten into text', 'from the bite outward')),
    S('g23-infect', 4.4, 16.0, card('k4', '...and get up as typos', None, 'one shader pass + a mask of who is still plain')),
    still('typo-stripe', 4.0, card('k5', 'One Meshy body', 'one set of zombie animations', 'shared by every zombie and victim')),
    S('g22-typo-wave', 5.0, 0.4, card('k6', 'Knock on the church door', 'three waves: 5, 15, 40')),
    S('g22-typo-wave', 5.0, 5.4, card('k7', 'Fire jumps zombie to zombie', 'burn the horde')),
    OUTRO,
  ]) if TYPOS else ('graveyard', 60, [
    S('s8-gorge', 4.0, 0.2, card('k0', 'I turned part of my game', 'into TEXT', 'the Glyph Gorge · Cobalt Reverie')),
    S('g24-glyphs', 4.6, 0.0, card('k1', 'This is the real 3D scene', 'now watch it get rewritten')),
    S('g24-glyphs', 5.0, 4.6, card('k2', 'Every pixel becomes a letter', 'the brighter the pixel, the denser the glyph')),
    still('glyph-closeup', 4.2, card('k3', 'Zoom in: it is all type', None, 'one shader pass, drawn last, over the finished frame')),
    S('g25-glyph-spell', 4.8, 0.2, card('k4', 'Spells are letters too', 'a red orb and a blue one...')),
    S('g25-glyph-spell', 4.2, 4.6, card('k5', '...and the trail they leave', 'still written, still glowing')),
    still('drowned-church', 4.0, card('k6', 'Under the text: Meshy models', 'cliffs, houses, a drowned church')),
    S('s8-gorge', 3.8, 0.2, card('k7', 'Walk in from the Sunken City', 'and read your way out')),
    OUTRO,
  ]),
  'bip-08-meshy-workflow': ('lean', 120, [
    S('s2-falls', 3.6, 0.0, card('h0', 'From Meshy model', 'to game in under an hour', f'{MODELS}+ models · one person')),
    still('skeleton', 3.6, card('h1', '1. Image-to-3D', 'a reference cropped onto plain ground')),
    S('g1-limbs', 3.8, 1.4, card('h2', '2. Rig + animate in Meshy', 'biped auto-rig, presets: walk, slash, die')),
    still('village-house', 3.6, card('h3', '3. Texture + Remesh', '~30k triangles for the web')),
    S('g4-house', 4.4, 1.2, card('h4', '4. Into the engine', 'real size, collision baked from the mesh')),
    S('g20-worldbreak', 4.6, 2.0, card('h5', "The mesh breaks where it's hit", 'sliced into chunks on the fly')),
    *([still('typo-stripe', 3.6, card('h6', 'Every Meshy biped shares a skeleton', 'animate one, play it on all')),
       S('g22-typo-wave', 4.4, 2.0, card('h7', 'So one zombie became a horde', None, 'one body · one clip set · forty typos'))]
      if TYPOS else
      [S('g2-earth', 3.8, 0.6, card('h6', 'Every Meshy biped shares a skeleton', 'animate one, play it on all')),
       S('n5-bones', 4.4, 0.6, card('h7', 'So 51 kinds of enemy share their moves', None, 'one rig · many bodies'))]),
    still('octopus', 3.4, card('h8', 'Or from one line of text', 'a crowned octopus king')),
    S('n2-gerald', 4.0, 3.0, card('h9', 'And now he grabs players', None, 'Meshy · Three.js · Claude Code')),
    OUTRO,
  ]),
  'bip-09-three-heroes': ('island', 20, [
    S('s1-vortex', 4.0, 0.6, card('i0', 'Three heroes', f'{SPELLS} spells', 'which one do you play?')),
    S('g2-earth', 3.8, 0.4, card('i1', 'Sir Aldric', 'greatsword + earth')),
    S('g20-worldbreak', 5.0, 0.8, card('i2', 'He breaks the world like glass', 'Worldbreaker')),
    S('g14-domain', 3.8, 0.8, card('i3', 'Or paints it red and black', 'Crimson Domain')),
    S('g3-castle', 4.4, 2.6, card('i4', 'Orlan', 'fire + astral magic: a black hole')),
    S('g21-convergence', 5.4, 0.4, card('i5', 'Two orbs become one', 'Convergence')),
    S('g16-zenith', 4.0, 1.0, card('i6', 'A sun, hurled down', 'Zenith')),
    S('g9-spider', 4.2, 0.8, card('i7', 'Wren', 'bow, ice and fungus')),
    S('g6-mushrooms', 4.4, 0.6, card('i8', 'He grows mushrooms to climb', 'hold Space, run to steer')),
    OUTRO,
  ]),
  'bip-10-story': ('ending', 0, [
    S('s1-vortex', 4.4, 0.4, card('j0', 'Three heroes woke up', 'with no memory', 'Cobalt Reverie · "Who We Were"')),
    S('s2-falls', 3.6, 0.0, card('j1', 'A Stone Head tells them', 'the bosses stole their past')),
    S('n2-gerald', 4.4, 2.6, card('j2', 'Nine memories', 'each guarded by a boss')),
    S('n5-bones', 4.4, 4.4, card('j3', 'Beat one...', None, 'and the squad sees a flashback')),
    S('n3-memory', 4.6, 0.6, card('j4', "Sir Aldric's throne", 'Wren and the Frog King', 'Orlan who painted the moon'), 0.3, 'bars'),
    S('n3-memory', 4.6, 11.0, None, 0.3, 'bars'),
    S('s7-bones', 4.0, 0.2, card('j5', f'{PLACES} places', 'each with its own sky')),
    S('s9-starsea', 4.0, 0.2, card('j6', 'A sea of stars, a gorge of text', 'a harbour under a moon in sunglasses')),
    S('g13-sunken', 4.0, 1.8, card('j7', 'One way home', 'win back who you were')),
    OUTRO,
  ]),
}

def length(segs):
    return sum(g[1] for g in segs) - sum((g[4] or 0.04) for g in segs[:-1])


# A Build in Public video must be at least 40 s: a clip that comes out shorter has its parts held a little longer,
# a tenth of a second at a time, each only as far as its take runs (a still can be held as long as wanted).
BIP_MIN = 41.5


def room(g, raw):
    """Seconds a part can still grow by without running past the end of its take (from its start)."""
    shot, dur, start, flags = g[0], g[1], g[2], g[5:]
    if shot.endswith(('.png', '.jpg')): return 3.0
    slow = raw / f'{shot}-slow'
    d, per = (slow, 120) if 'slow' in flags and slow.is_dir() else (raw / shot, 60)
    if not d.is_dir(): return 0.6
    have = len(list(d.glob('*.jpg'))) / per
    # (A slow part plays its take at half speed: a second of video is half a second of the take.)
    return (have - start - 0.06) * (2 if per == 120 else 1) - dur


for name, (mus, mst, segs) in CLIPS.items():
    for _ in range(200):
        if length(segs) >= BIP_MIN: break
        can = [g for g in segs[:-1] if room(g, WORK / 'raw-v') >= 0.1]
        if not can: print(f'  {name}: {length(segs):.1f} s and no part can be held longer'); break
        for g in can: g[1] = round(g[1] + 0.1, 1)


def fit(name, segs, raw):
    """Moves back any start that would run its part past the end of the take (when the take is there to measure)."""
    for g in segs:
        shot, dur, start, flags = g[0], g[1], g[2], g[5:]
        if shot.endswith(('.png', '.jpg')): continue
        slow = raw / f'{shot}-slow'
        d, per = (slow, 120) if 'slow' in flags and slow.is_dir() else (raw / shot, 60)
        if not d.is_dir(): continue
        have = len(list(d.glob('*.jpg'))) / per
        # (A slow part plays its take at half speed: it uses half its length of the take.)
        need = dur / 2 if per == 120 else dur
        if need > have: print(f'  {name}: {shot} is {have:.1f} s, the part wants {need} s: SHORTEN IT')
        elif start + need > have - 0.02:
            g[2] = round(max(0.0, have - need - 0.04), 2)
            if g[2] != start: print(f'  {name}: {shot} start {start} -> {g[2]} (the take is {have:.1f} s)')


spec = {}
for name, (mus, mst, segs) in CLIPS.items():
    fit(name, segs, WORK / 'raw-v')
for name, (mus, mst, segs) in CLIPS.items():
    spec[name] = {'size': [1080, 1920], 'raw': str(WORK / 'raw-v'), 'cards': str(WORK / 'raw' / 'cards'), 'music': str(MUS / f'{mus}.m4a'),
                  'mstart': mst, 'segs': segs, 'out': str(OUT / 'build in public' / f'{name}.mp4')}

# The contest trailer (16:9) and the reel (9:16), over HoliznaCC0's "Clouds" (CC0).
TRAILER = [
    S('s1-vortex', 3.6, 1.4, 'title', 0.8),
    S('n1-coop', 2.6, 1.0, 'n1', 0.5),
    S('s2-falls', 2.3, 0.6, 's2', 0.6),
    S('s7-bones', 3.0, 0.8, 's7', 0.6),
    S('s8-gorge', 2.6, 0.8, 's8', 0.6),
    S('s9-starsea', 2.4, 0.8, 's9', 0.6),
    S('g13-sunken', 2.6, 2.0, 'g13', 0.4),
    S('n2-gerald', 3.8, 2.8, 'n2', 0.25),
    S('g1-limbs', 4.2, 1.2, 'g1', 0.25),
    S('g2-earth', 2.8, 0.4, 'g2', 0.25),
    S('g3-castle', 5.0, 1.8, 'g3', 0.25),
    S('g20-worldbreak', 5.4, 0.6, 'g20', 0.25),
    S('g21-convergence', 5.8, 0.4, 'g21', 0.25),
    *([S('g22-typo-wave', 4.4, 1.0, 'g22', 0.25), S('g23-infect', 5.2, 4.6, 'g23', 0.25)] if TYPOS else
      [S('g24-glyphs', 4.8, 0.8, 'g24', 0.25), S('g15-gather', 4.8, 2.0, 'g15', 0.25)]),
    S('n5-bones', 4.6, 2.4, 'n5', 0.25),
    S('g14-domain', 3.2, 0.8, 'g14', 0.25),
    S('g16-zenith', 3.6, 1.0, 'g16', 0.25),
    S('g12-snail', 5.0, 1.8, 'g12', 0.25),
    S('g4-house', 3.6, 2.2, 'g4', 0.25),
    S('g10-knight-house', 3.4, 1.4, 'g10', 0.25),
    S('n4-halls', 2.6, 2.0, 'n4', 0.4),
    S('n3-memory', 3.4, 11.5, 'n3', 0.4, 'bars'),
    S('g6-mushrooms', 3.6, 1.0, 'g6', 0.8),
    S('s6-outro', 4.6, 0.6, 'end', 0.0),
]
REEL = [
    S('s1-vortex', 2.8, 1.0, 'v-title', 0.5),
    S('g20-worldbreak', 3.6, 1.4, None, 0.2),
    S('g21-convergence', 3.8, 0.8, None, 0.2),
    S('n2-gerald', 2.8, 3.0, None, 0.2),
    *([S('g23-infect', 3.4, 6.0, 'v-g23', 0.2), S('g22-typo-wave', 3.2, 2.0, None, 0.2)] if TYPOS else
      [S('g24-glyphs', 3.4, 1.0, None, 0.2), S('g15-gather', 3.2, 2.6, None, 0.2)]),
    S('g3-castle', 2.6, 4.4, None, 0.2),
    S('g10-knight-house', 2.4, 1.6, None, 0.2),
    S('n5-bones', 3.0, 4.4, None, 0.2),
    S('s7-bones', 2.6, 0.8, None, 0.4),
    S('s6-outro', 3.4, 2.0, 'v-end', 0.0),
]
fit('trailer', TRAILER, WORK / 'raw')
fit('reel', REEL, WORK / 'raw-v')
spec['trailer'] = {'size': [1920, 1080], 'raw': str(WORK / 'raw'), 'cards': str(WORK / 'raw' / 'cards'), 'music': str(MUS / 'lean.m4a'),
                   'mstart': 83, 'segs': TRAILER, 'out': str(OUT / 'cobalt-reverie-trailer.mp4')}
spec['reel'] = {'size': [1080, 1920], 'raw': str(WORK / 'raw-v'), 'cards': str(WORK / 'raw' / 'cards'), 'music': str(MUS / 'lean.m4a'),
                'mstart': 97.1, 'segs': REEL, 'out': str(OUT / 'cobalt-reverie-reel.mp4')}

(WORK / 'spec.json').write_text(json.dumps(spec, indent=1))
(WORK / 'cards.js').write_text('window.__bip = ' + json.dumps(CARDS) + ';\n')
for name, s in spec.items():
    print(f"{name}: {length(s['segs']):.1f} s, {len(s['segs'])} segments")
print(len(CARDS), 'cards;', 'with the typos' if TYPOS else 'without the typos (their takes are not recorded)')
