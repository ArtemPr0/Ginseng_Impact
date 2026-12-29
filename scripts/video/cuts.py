#!/usr/bin/env python3
"""python3 scripts/video/cuts.py <workDir> [<outDir>]: writes <workDir>/spec.json (every cut, for scripts/video/cut.py)
and <workDir>/cards.js (the caption cards' text, `window.__bip` for scripts/perf/play/trailer-cards.js).

The cuts (December 2026): the contest trailer (16:9), the reel (9:16) and the ten Build in Public clips (9:16, each
over 40 s, a caption on every part). Takes come from <workDir>/raw (landscape) and <workDir>/raw-v (portrait),
recorded by scripts/video/batch.sh; stills (studio renders of the raw Meshy models, scripts/video/studio.js, and
glyph-closeup.png, cut from a take by scripts/video/closeup.py) from <workDir>/raw/studio; cards from
<workDir>/raw/cards. Finished files go to <outDir> (default <workDir>/out).

A segment is S(shot, seconds, start, card, transition, flags...): `start` in the take's own seconds (a shot's clock
starts with its first frame, so the events in trailer-shots.js fall at their written times). A start that would run
a part past the end of its take is moved back (and said). Flags: 'slow', 'dim' and 'bars' are the cutter's; 'end:6.9'
is this file's: the part must be over by that second of the take (what follows is not to be shown: the camera goes
behind a tower, a flashback's colours take the frame), so a part held longer stops there.

Sound: EV gives, for each shot, the moments of its take that make a noise and the game's own sound for each
(public/audio/sfx/<kind>); every cut lays them where those moments fall in it.

What was wrong with the cuts of 2026-12-25 morning (the user watched them and found many faults) and is put right
here: captions that said what the shot did not show, three seconds of dust after half a second of breaking glass,
parts that waited for something to happen, the same shot twice in a clip, a flashback's colours or a black frame at
the end of a part, no hero ever seen close.

The typos (the wave and the infect scene) are cut in only once their takes exist (g22-typo-wave and g23-infect in
both raw folders), which needs their Meshy bodies; until then the same cuts show the Glyph Gorge itself. TYPOS=0 or
TYPOS=1 forces either."""
import json, os, sys
from pathlib import Path

WORK = Path(sys.argv[1]).expanduser()
OUT = Path(sys.argv[2]).expanduser() if len(sys.argv) > 2 else WORK / 'out'
REPO = Path(__file__).resolve().parents[2]
MUS = REPO / 'src' / 'assets' / 'music' / 'licensed'
SFX = REPO / 'public' / 'audio' / 'sfx'
ST = WORK / 'raw' / 'studio'

TYPOS = all((WORK / d / t).is_dir() for d in ('raw', 'raw-v') for t in ('g22-typo-wave', 'g23-infect'))
if os.environ.get('TYPOS') in ('0', '1'): TYPOS = os.environ['TYPOS'] == '1'

# Numbers said on screen, from the code (docs/award/entry.md "Facts"): recompute before a re-cut.
# (On screen the places are "biomes": the fourth look, 2026-12-27, "you should say biomes instead of places".)
SPELLS, MODELS, PLACES, BOSSES = 52, 220, 17, 23

# What makes a noise in each take: (second of the take, sound kind, gain[, longest it may ring]). The flashes were
# timed from the frames' brightness (a rise of the mean over a tenth of a second), the rest from the shots' events.
EV = {
    # (Cast 0.6 s in: the cracks struck at 0.75, the frame giving from 1.7, the line-art beat at 2.63, the release at 2.73.)
    'g20-worldbreak': [(0.6, 'charge', 0.55, 2.0), (0.75, 'ice-shatter', 0.6), (1.7, 'ice-shatter', 0.8), (2.63, 'ice-shatter', 1.0), (2.73, 'explosion', 1.0), (2.9, 'collapse-wood', 0.9), (3.0, 'earth-rumble', 0.8, 3.0)],
    'g21-convergence': [(0.93, 'staff-cast', 0.6), (1.83, 'lightning', 0.9), (2.5, 'explosion', 1.0), (2.65, 'earth-rumble', 0.9, 3.0), (3.2, 'collapse-wood', 0.7)],
    'g25-glyph-spell': [(0.93, 'staff-cast', 0.6), (1.83, 'lightning', 0.9), (2.5, 'explosion', 0.9), (2.65, 'earth-rumble', 0.8, 3.0)],
    'g15-gather': [(0.5, 'earth-rumble', 0.6, 2.5), (1.3, 'charge', 0.5, 1.5), (4.37, 'fire-whoosh', 0.8), (5.07, 'explosion', 1.0), (5.3, 'collapse-wood', 0.7)],
    # (At the Spider Chapel since the third look: cast 0.3 s in, the sun let fall at 2.75, its burst at 3.1. Since the
    # fourth it has turned on him: its three webs spat at 2.55, on him at 3.75.)
    'g16-zenith': [(0.35, 'fire-whoosh', 0.7), (0.6, 'charge', 0.45, 2.0), (1.7, 'growl', 0.5), (1.8, 'water-whip', 0.6), (2.75, 'whoosh', 0.8), (3.1, 'explosion', 1.0), (3.3, 'fire-impact', 0.8),
                   (2.85, 'rustle', 0.8), (2.95, 'hurt-male', 0.5)],
    # (In the cathedral: cast 0.5 s in, the nave goes red at 1.4, the cuts at 2.75, 4.1 and 4.6.)
    'g14-domain': [(0.5, 'staff-cast', 0.6), (1.4, 'lightning', 0.8), (1.5, 'earth-rumble', 0.6, 2.5), (2.75, 'slice', 0.7), (4.1, 'slice', 0.7), (4.6, 'slice', 0.7)],
    'g17-moonfall': [(0.9, 'whoosh', 0.6), (1.1, 'fire-impact', 0.8), (1.83, 'fire-impact', 0.7), (2.67, 'fire-impact', 0.7), (3.2, 'explosion', 1.0), (3.35, 'earth-rumble', 0.9, 3.0)],
    'g3-castle': [(0.3, 'vortex', 0.6, 3.0), (3.6, 'suction-drone', 0.5, 2.6), (6.2, 'explosion', 1.0), (6.35, 'collapse-stone', 0.9)],
    # (In the Bone Quarter, thrown 2 s in: lifted from 0.3, let go at 2.3, into the next house at 3.05.)
    'g4-house': [(0.3, 'staff-cast', 0.6), (0.5, 'shimmer', 0.45, 1.6), (2.2, 'whoosh', 0.8), (3.05, 'collapse-wood', 1.0), (3.3, 'debris', 0.6)],
    # (The stone king, face on: the Crystal Sentry let go at 1.8, into his cheek at 2.25 and on inside, the blocks
    # round the hole down after it.)
    'g11-sentry-head': [(0.9, 'shimmer', 0.4, 0.9), (1.76, 'whoosh', 0.9), (2.22, 'rock-impact', 1.0), (2.32, 'collapse-stone', 0.8), (2.9, 'debris', 0.6)],
    # (In at the near wall, out of the far one, and down on the grass beyond.)
    'g10-knight-house': [(1.0, 'shimmer', 0.4, 1.2), (1.76, 'whoosh', 0.9), (2.08, 'collapse-wood', 1.0), (2.4, 'hit-wood', 0.9), (2.58, 'body-fall', 0.7)],
    'g12-snail': [(1.4, 'stone-grind', 0.8), (3.3, 'hit-stone', 0.7), (5.0, 'whoosh', 0.7), (5.38, 'rock-impact', 1.0), (5.5, 'collapse-stone', 0.8)],
    'g2-earth': [(0.6, 'stomp', 0.8), (0.9, 'earth-rumble', 0.9, 2.5), (1.2, 'rock-impact', 0.8)],
    'n2-gerald': [(0.5, 'growl', 0.55), (3.0, 'water-whip', 0.9), (5.5, 'whoosh', 0.8), (6.0, 'bubbles', 0.7, 3.0)],
    'n2-coil': [(0.45, 'swing-heavy', 0.5), (1.25, 'swing-heavy', 0.5), (2.05, 'swing-heavy', 0.5), (3.2, 'water-whip', 0.9), (4.2, 'growl', 0.55), (5.35, 'bubbles', 0.8, 2.5), (5.6, 'whoosh', 0.8)],
    # (As soon as he is off his step, the playtest of 2026-12-28: his neck cracks at 3.1, the knight's swing starts at
    # 5.05 and lands at 5.28 with the king's knee up, his crown is down by the throne at 6.2. He drops his crown and
    # nothing else: no coins to hear, the game's own chime for a drop and the crown on the stone.)
    'n5-bones': [(3.1, 'bone-clatter', 0.5), (5.05, 'swing-heavy', 0.8), (5.28, 'hit-bone', 1.0), (5.4, 'bone-clatter', 0.9), (5.6, 'loot', 0.4), (6.22, 'hit-metal', 0.45)],
    # (Wren's moonbomb and an arrow after it; the Cyclops's eye lit, its fire swung round the pool onto him.)
    'b1-cyclops': [(0.55, 'bow-release', 0.8), (1.05, 'explosion', 0.7), (1.85, 'bow-release', 0.8), (2.08, 'hit-stone', 0.6), (2.2, 'roar', 0.6), (2.3, 'charge', 0.45, 1.0), (2.75, 'fire-whoosh', 0.6), (3.3, 'hurt-male', 0.6)],
    # (The Log Giant, from twenty metres: his log thrown at 1.1, through the dome of the hut the knight stands behind
    # at 2.3; the next one thrown at 3.5.)
    'b2-giant': [(0.3, 'growl', 0.6), (1.05, 'swing-heavy', 0.8), (1.2, 'whoosh', 0.6), (2.18, 'collapse-wood', 1.0), (2.32, 'debris', 0.7), (3.3, 'swing-heavy', 0.7), (3.45, 'whoosh', 0.5),
                 (4.72, 'collapse-wood', 1.0), (4.85, 'debris', 0.8), (5.4, 'debris', 0.5)],
    # (The Marsh Sovereign: his breath at 1.45, on Wren at 1.9; the Trip Volley's ten arrows from 2.25, a tenth of a
    # second apart, down on him and his beasts from 3.1.)
    'b3-marsh': [(1.4, 'roar', 0.6), (1.5, 'fire-whoosh', 0.6), (1.9, 'hurt-male', 0.6), (2.0, 'charge', 0.4, 0.8), (2.28, 'bow-release', 0.8), (2.48, 'bow-release', 0.7), (2.68, 'bow-release', 0.8),
                 (2.88, 'bow-release', 0.7), (3.08, 'bow-release', 0.8), (3.1, 'arrow-hit', 0.8), (3.3, 'shimmer', 0.5, 1.5), (3.5, 'arrow-hit', 0.8), (3.7, 'growl', 0.5), (3.9, 'arrow-hit', 0.7), (4.2, 'arrow-hit', 0.7)],
    'g24-glyphs': [(1.8, 'shimmer', 0.7, 2.0), (5.3, 'fire-whoosh', 0.8), (6.2, 'explosion', 0.9), (7.5, 'fire-whoosh', 0.8), (8.4, 'explosion', 0.9)],
    'g6-mushrooms': [(0.4, 'grow', 0.8), (3.6, 'grow', 0.6)],
    'n7-fungus': [(0.4, 'grow', 0.8), (3.6, 'grow', 0.6)],
    'g9-spider': [(1.0, 'bow-release', 0.8), (1.3, 'ice-shatter', 0.5), (4.5, 'bow-release', 0.8)],
    'g13-sunken': [(0.2, 'bubbles', 0.5, 3.0)],
    # (The Star Sea's shore: the lava under everything, a magma troll walking up to the camera from 1 s on.)
    's9-starsea': [(0.0, 'fire-loop', 0.3, 5.0), (1.3, 'stomp', 0.3), (2.1, 'stomp', 0.38), (2.9, 'stomp', 0.46), (3.3, 'growl', 0.5), (3.7, 'stomp', 0.55), (4.5, 'stomp', 0.65)],
    'h1-heroes': [(0.95, 'swing-heavy', 0.8), (4.35, 'bow-release', 0.8), (7.55, 'staff-cast', 0.8)],
    'n1-coop': [(0.4, 'sip', 0.7), (3.7, 'munch', 0.6)],
    'g23-infect': [(1.2, 'step-grass', 0.7), (2.0, 'growl', 0.6), (4.6, 'body-fall', 0.9), (5.4, 'munch', 0.8), (8.0, 'munch', 0.7), (10.8, 'munch', 0.7), (13.3, 'rustle', 0.6), (16.6, 'roar', 0.6)],
    'g22-typo-wave': [(0.3, 'growl', 0.6), (2.2, 'growl', 0.5), (3.25, 'swing-heavy', 0.8), (3.4, 'fire-whoosh', 0.8), (4.15, 'swing-heavy', 0.8), (4.3, 'hit-flesh', 0.7), (5.05, 'swing-heavy', 0.8), (5.2, 'fire-whoosh', 0.7),
                      (5.95, 'swing-heavy', 0.7), (6.3, 'fire-loop', 0.6, 5.0), (6.85, 'swing-heavy', 0.7), (7.75, 'swing-heavy', 0.7), (8.0, 'growl', 0.5), (8.65, 'swing-heavy', 0.7), (9.55, 'swing-heavy', 0.7), (10.6, 'body-fall', 0.7)],
}


def top(a, b=None, c=None):
    """A hook at the top (bold), an optional second line under it, an optional line at the bottom."""
    lines = [[a, 700, 60, 0.115]]
    if b: lines.append([b, 500, 44, 0.16])
    if c: lines.append([c, 500, 42, 0.86])
    return lines


CARDS = {}


def card(name, *lines):
    if name in CARDS: raise SystemExit(f'card {name} is defined twice')
    CARDS[name] = top(*lines)
    return 'v-' + name


# (The Glyph Gorge's takes: letters on black cells, so every part of them gets the cutter's "lift".)
TEXT_WORLD = {'s8-gorge', 'g22-typo-wave', 'g23-infect', 'g24-glyphs', 'g25-glyph-spell'}


def S(shot, dur, start=0.0, c=None, tr=0.3, *flags):
    return [shot, dur, start, c, tr, *flags, *(['lift'] if shot in TEXT_WORLD else [])]


def still(name, dur, c=None):
    return [str(ST / f'{name}.png'), dur, 0, c, 0.3]


END = 'v-bend'
CARDS['bend'] = [['COBALT REVERIE', 700, 110, 0.4], ['Free in your browser · 1 to 4 players', 500, 44, 0.48],
                 ['Every 3D model made with Meshy', 500, 42, 0.545], ['#ZAxisAwards', 500, 42, 0.61]]
def pack(hurt, first, second):
    """The skeletons' fight (g1-limbs): five run in, one lands its blow on him at `hurt`, his swing breaks three at
    `first` and the next the last two at `second`."""
    return [(0.3, 'sip', 0.7), (1.6, 'bone-clatter', 0.3), (hurt, 'hit-metal', 0.8), (hurt + 0.05, 'hurt-male', 0.6), (first - 0.15, 'swing-heavy', 0.8), (first, 'hit-bone', 1.0),
            (first + 0.1, 'bone-clatter', 1.0), (first + 0.22, 'bone-clatter', 0.7), (second - 0.15, 'swing-heavy', 0.8), (second, 'hit-bone', 1.0), (second + 0.12, 'bone-clatter', 0.9)]


# (That fight is the game's own: the first swing waits for a skeleton's blow to land, so no two takes of it keep the
# same time. Each take's moments are read from its frames, the red of his hurt and the white of the blows landing; a
# key 'v:' is the upright take's, '-slow' the half-speed one's. sounds() looks for a take's own before the shot's.)
EV['g1-limbs'] = pack(2.93, 3.4, 4.25)
# (The Meshy models come up a row at a time, scripts/video/meshygrid.py: a soft pick-up for each row.)
GRID = [str(ST / f'meshy-grid-{i}.png') for i in (1, 2, 3)]
for g in GRID: EV[g] = [(0.05, 'pickup', 0.35, 0.8)]
EV['v:g1-limbs'] = pack(3.33, 3.6, 4.6)
EV['v:g1-limbs-slow'] = pack(3.12, 3.4, 4.35)

# The trailer's own words (they replace the first trailer's, which trailer-cards.js still holds).
for name, text, size, y in [
    ('g20', 'Punch the world. It breaks.', 50, 0.86), ('s5', 'A grape-soda kingdom', 50, 0.86), ('s9', 'The floor is lava. Obviously.', 50, 0.86),
    ('s7', 'The moon wears sunglasses', 50, 0.86), ('heroes', f'Three heroes. {SPELLS} spells. Zero chill.', 50, 0.86),
    ('g14', 'Trap them in your red world', 50, 0.86), ('g16', 'A church with legs? Drop the sun.', 50, 0.86),
    ('g15', 'Lift the ground. Drop it burning.', 50, 0.86), ('g21', 'Mix red magic with blue. Run.', 50, 0.86),
    ('g3', 'Feed a castle to a black hole', 50, 0.86), ('g4', 'Pick up a house. No, really.', 50, 0.86),
    ('n2', 'Giant octopus. Not a hug.', 50, 0.86), ('g1', 'Skeletons leave in pieces', 50, 0.86),
    ('g24', 'Enter different worlds and dimensions', 44, 0.86), ('n1', 'Bring friends. Blame them later.', 50, 0.86),
    ('g6', 'Grow a mushroom. Ride it.', 50, 0.86),
    ('g22', 'Too many zombies? Use fire.', 50, 0.86), ('g23', 'Get bitten and you turn into text', 50, 0.86),
]:
    CARDS[name] = [[text, 500, size, y]]
CARDS['title'] = [['COBALT REVERIE', 700, 128, 0.44], ['A FREE ACTION RPG IN YOUR BROWSER', 500, 34, 0.56]]
# The words on the YouTube thumbnail (a frame of the Worldbreaker under them: see docs/award/entry.md, "Video").
CARDS['thumb'] = [['COBALT REVERIE', 700, 150, 0.2], ['THREE HEROES · NINE LOST MEMORIES', 500, 40, 0.31]]

OUTRO = S('s6-outro', 5.0, 0.6, END, 0, 'dim')

CLIPS = {
  'bip-01-everything-breaks': ('lean', 83, [
    # (The remade spell, 2026-12-26: cast 0.5 s in, the blast at 2.73, cream dust and nothing else from 4.7.)
    S('g20-worldbreak', 4.2, 0.5, card('a0', 'I made a game where', 'everything breaks', 'Cobalt Reverie · free in your browser'), 0.3, 'end:4.7'),
    S('g3-castle', 4.6, 3.4, card('a1', 'A black hole in a castle', 'it swallows the stones, then blasts them out')),
    S('g21-convergence', 4.2, 0.5, card('a3', 'Two orbs become one', 'and carve a road through everything')),
    S('g4-house', 4.6, 0.2, card('a4', 'Pick up a whole house', 'with your mind', 'every house is a real Meshy 3D model')),
    S('g16-zenith', 4.2, 0.3, card('a5', 'Hurl a sun', 'at a church that grew legs')),
    S('g15-gather', 4.8, 1.4, card('a6', 'Lift the ground itself', 'drop it burning')),
    S('g12-snail', 3.4, 4.5, card('a7', 'Throw a wall', 'at a giant snail')),
    S('g17-moonfall', 3.0, 0.5, card('a8', 'Or drop a moon', 'the knight calls it Moonfall'), 0.3, 'end:3.6'),
    OUTRO,
  ]),
  'bip-02-octopus-boss': ('boss', 80, [
    # (2026-12-26: he is in the first frame and takes the knight within two seconds of it, then the same again slowly.
    # The clip used to open on the city's street and show his one wide take three times over, two seconds of each
    # part a repeat of the one before; now the wide take runs once through, its grab slowed.)
    S('n2-coil', 4.2, 1.0, card('b0', 'My octopus boss', 'grabs you and throws you', 'his name is Big Gerald'), 0.3, 'end:6.3'),
    S('n2-coil', 4.5, 3.05, card('b1', 'He winds an arm round you', 'and lifts you off the seabed'), 0.3, 'slow', 'end:6.3'),
    still('octopus', 4.2, card('b2', 'Step 1: the body', 'Meshy, from a text prompt', 'a crowned deep-sea octopus king')),
    still('gerald-tentacle', 4.2, card('b3', 'Step 2: ONE tentacle', 'also Meshy, copied 8 times round him')),
    S('n2-gerald', 3.2, 0.2, card('b4', 'Step 3: bones in code', 'twelve bones an arm, so each can reach'), 0.3, 'end:3.6'),
    S('n2-gerald', 4.6, 3.2, card('b5', 'Problem: grabs through walls', None, 'fix: a line-of-sight check before every grab'), 0.3, 'slow', 'end:5.9'),
    S('n2-gerald', 4.3, 5.3, card('b7', 'Then he inks', 'out of his siphon, never inside him')),
    S('g13-sunken', 4.4, 1.2, card('b8', 'The Sunken City', 'lantern fish light the road to him')),
    OUTRO,
  ]),
  'bip-03-online-coop': ('lean-2', 30, [
    # (Three stand there since 2026-12-26, one of each hero: the words no longer count four.)
    S('n1-coop', 4.4, 0.4, card('c0', 'Play with friends', 'online co-op for up to four', 'no install · a 5-letter room code')),
    S('h1-heroes', 4.2, 0.3, card('c1', 'Everyone picks a hero', 'knight, archer or wizard')),
    S('s1-vortex', 3.6, 1.2, card('c2', 'One glowing world', 'the same for everyone in the room')),
    S('g1-limbs', 4.2, 1.4, card('c3', 'Fight side by side', 'skeletons fall into heaps of bones')),
    S('n2-coil', 2.6, 3.0, card('c4', 'A boss grabs your friend?', 'hit the arm to free them'), 0.3, 'end:6.3'),
    S('n5-bones', 4.2, 4.4, card('c5', 'Bosses fall for the whole squad', 'and everyone shares the loot'), 0.3, 'end:9.6'),
    S('n3-memory', 4.0, 11.6, card('c6', 'Win back lost memories', 'the whole squad watches them')),
    S('g3-castle', 4.4, 3.6, card('c7', 'Or tear the world apart', 'together')),
    OUTRO,
  ]),
  'bip-04-skeletons': ('graveyard', 20, [
    # (Five at once since 2026-12-26: they run in, one lands its blow at 3.33 of the upright take, his swing breaks
    # three at 3.6 and the next the last two at 4.6 (3.12, 3.4 and 4.35 in the slow one). The run and the first swing;
    # both swings again, slowly; then what is left.)
    S('g1-limbs', 3.4, 0.9, card('d0', 'My skeletons', 'fall to pieces', 'Cobalt Reverie · free in your browser'), 0.3, 'end:4.3'),
    S('g1-limbs', 4.4, 2.9, card('d2', 'Watch again, slower', None, 'no gore: bones burst in a gold puff'), 0.3, 'slow', 'end:5.1'),
    S('g1-limbs', 3.0, 4.7, card('d3', 'Five skeletons', 'two swings')),
    # (The clip is the fight shown once and once slowly, no part of it twice: the model itself fills what that left.)
    still('skeleton', 4.0, card('d9', 'One Meshy model', 'rigged and animated in Meshy', 'walk · slash · die')),
    S('s3-cathedral', 3.4, 0.0, card('d1', 'They guard a cathedral', 'of glass and moonlight')),
    S('g17-moonfall', 3.0, 0.5, card('d4', 'Or drop a moon on them', 'the knight calls it Moonfall'), 0.3, 'end:3.6'),
    # (He is up at 4.3 and down off his step; the blow is at 5.28, his crown on the stone from 6.2.)
    S('n5-bones', 4.0, 1.1, card('d5', 'Their king rises', 'Sir Bonesworth defends his throne'), 0.3, 'end:5.15'),
    S('n5-bones', 2.6, 4.95, card('d6', 'One hit and he breaks', 'and drops his crown'), 0.3, 'end:9.6'),
    S('s7-bones', 3.4, 0.2, card('d8', 'They have a quarter of their own', 'under a moon in sunglasses')),
    S('g9-spider', 4.4, 1.2, card('d7', 'Stranger things walk the snow', 'this chapel has legs')),
    OUTRO,
  ]),
  'bip-05-mushroom-walk': ('dream', 10, [
    S('g6-mushrooms', 4.2, 0.4, card('e0', 'How I built', 'a mushroom you can ride', "the archer's power in Cobalt Reverie")),
    # (The fungus take passes behind towers at about 5 s and 8 s in portrait: its parts keep to its clear stretches.)
    S('n7-fungus', 4.0, 0.4, card('e1', 'Hold Space', 'a mushroom grows under him'), 0.3, 'end:4.7'),
    S('g6-mushrooms', 4.4, 1.6, card('e2', 'Run to steer it', 'the stalk follows his path')),
    S('h1-heroes', 3.0, 3.4, card('e3', 'Wren: bow, ice and fungus', 'his mushroom took four versions'), 0.3, 'end:6.3'),
    S('g6-mushrooms', 4.6, 0.6, card('e4', 'Now: one big mushroom', 'small ones round its stem', 'the stem used to lag the cap: fixed'), 0.3, 'slow'),
    S('s5-lune', 3.6, 0.0, card('e5', 'Built to cross all of this', 'a kingdom the colour of grape soda')),
    S('n7-fungus', 4.0, 9.2, card('e6', 'Then ride it anywhere', 'over walls, over the plaza')),
    S('s4-village', 3.6, 0.0, card('e7', 'Every note came from playtests', "mine, my brother's, our friends'")),
    OUTRO,
  ]),
  'bip-06-endless-halls': ('dream', 60, [
    S('s4-village', 3.6, 0.0, card('f0', "Under my game's castle", "there's a maze of empty halls", 'the Endless Halls')),
    S('n4-halls', 4.6, 0.6, card('f1', 'Corridors that loop', "walk far enough: you're back")),
    S('n6-halls', 4.4, 0.4, card('f2', 'Built from Meshy pieces', 'walls, doorways, light panels, shelves')),
    S('n4-halls', 4.4, 4.4, card('f3', 'Cobalt wallpaper', 'pale light panels, damp carpet')),
    S('n6-halls', 4.4, 4.4, card('f4', 'Problem: panels blinded you', None, 'fix: their glow cut to half')),
    S('n4-halls', 4.4, 1.6, card('f6', 'Find the way out', 'or get lost with friends'), 0.3, 'slow'),
    S('n1-coop', 3.6, 0.6, card('f5', 'Bring your friends', 'everyone gets the same maze')),
    OUTRO,
  ]),
  ('bip-07-typos' if TYPOS else 'bip-07-text-world'): ('graveyard', 60, [
    S('s8-gorge', 4.0, 0.2, card('k0', 'I turned part of my game', 'into TEXT', 'the Glyph Gorge · Cobalt Reverie')),
    # (By the take as it is now: they run in, he is caught at 4 s and down at 5, green from the bite by 10, lies, and
    # is up at 17. The parts were timed to the take before it: "overwritten" came up over a body already text.)
    S('g23-infect', 4.2, 0.2, card('k1', 'Every pixel is a letter', 'even the pilgrims running in')),
    S('g23-infect', 3.6, 4.0, card('k2', 'Then the typos catch them', 'and red letters spill')),
    S('g23-infect', 4.6, 7.4, card('k3', 'The bite rewrites them', 'letter by letter')),
    S('g23-infect', 4.8, 14.8, card('k4', '...and get up as typos', None, 'one shader pass + a mask of who is still human')),
    still('typo-stripe', 4.0, card('k5', 'One Meshy body', 'one set of zombie animations', 'shared by every zombie and victim')),
    S('g22-typo-wave', 5.0, 0.4, card('k6', 'Knock on the church door', 'three waves: 5, 15, 40')),
    S('g22-typo-wave', 5.0, 5.4, card('k7', "The knight's blade lights the first", 'then fire jumps zombie to zombie')),
    OUTRO,
  ]) if TYPOS else ('graveyard', 60, [
    S('s8-gorge', 4.0, 0.2, card('k0', 'I turned part of my game', 'into TEXT', 'the Glyph Gorge · Cobalt Reverie')),
    S('g24-glyphs', 4.6, 0.0, card('k1', 'This is the real 3D scene', 'now watch it get rewritten')),
    S('g24-glyphs', 5.0, 4.6, card('k2', 'Every pixel becomes a letter', 'the brighter the pixel, the denser the glyph')),
    still('glyph-closeup', 4.2, card('k3', 'Zoom in: it is all type', None, 'one shader pass, drawn last, over the finished frame')),
    S('g25-glyph-spell', 4.8, 0.2, card('k4', 'Spells are letters too', 'a red orb and a blue one...')),
    S('g25-glyph-spell', 4.2, 4.6, card('k5', '...and the trail they leave', 'still written, still glowing')),
    still('drowned-church', 4.0, card('k6', 'Under the text: Meshy models', 'cliffs, houses, a drowned church')),
    S('s8-gorge', 3.8, 0.2, card('k7', 'Step through the green vortex', 'in the dead wood, and read your way out')),
    OUTRO,
  ]),
  'bip-08-meshy-workflow': ('lean', 120, [
    S('g20-worldbreak', 3.4, 0.9, card('h0', 'From Meshy model', 'to game in under an hour', f'{MODELS}+ models · one person'), 0.3, 'end:4.7'),
    still('skeleton', 3.6, card('h1', '1. Image-to-3D', 'a reference cropped onto plain ground')),
    S('g1-limbs', 3.8, 1.4, card('h2', '2. Rig + animate in Meshy', 'biped auto-rig, presets: walk, slash, die')),
    # (2026-12-29: the contest's "show how it is done" angle asks for one problem met and how it was fixed, and this
    # clip had none. The knight lifts his cup and the archer stands close: rigged bodies whose skin holds.)
    S('h1-heroes', 4.2, 0.2, card('hp', 'Problem: skin tore when a limb bent', None, 'fix: cut triangles stretched past 4x, smooth the weights')),
    still('village-house', 3.6, card('h3', '3. Texture + Remesh', '~30k triangles for the web')),
    S('g4-house', 4.4, 0.2, card('h4', '4. Into the engine', 'real size, collision baked from the mesh')),
    S('g15-gather', 4.4, 1.8, card('h5', "The mesh breaks where it's hit", 'sliced into chunks on the fly')),
    *([still('typo-stripe', 3.6, card('h6', 'Every Meshy biped shares a skeleton', 'animate one, play it on all')),
       S('g22-typo-wave', 4.4, 2.0, card('h7', 'So one zombie became a horde', None, 'one body · one clip set · forty typos'))]
      if TYPOS else
      [S('h1-heroes', 3.8, 0.2, card('h6', 'Every Meshy biped shares a skeleton', 'animate one, play it on all')),
       S('g1-limbs', 3.0, 4.4, card('h7', 'So 51 kinds of enemy share their moves', None, 'one rig · many bodies'))]),
    still('octopus', 3.4, card('h8', 'Or from one line of text', 'a crowned octopus king')),
    S('n2-coil', 2.6, 3.0, card('h9', 'And now he grabs players', None, 'Meshy · Three.js · Claude Code'), 0.3, 'end:6.3'),
    OUTRO,
  ]),
  'bip-09-three-heroes': ('island', 20, [
    S('h1-heroes', 3.0, 0.2, card('i0', 'Three heroes', f'{SPELLS} spells', 'which one do you play?'), 0.3, 'end:3.15'),
    S('g20-worldbreak', 4.2, 0.5, card('i2', 'Sir Aldric breaks the world like glass', 'Worldbreaker'), 0.3, 'end:4.7'),
    S('g14-domain', 3.8, 0.8, card('i3', 'Or paints it red and black', 'Crimson Domain')),
    S('h1-heroes', 2.8, 6.7, card('i4', 'Orlan', 'fire and astral magic')),
    S('g21-convergence', 4.2, 0.5, card('i5', 'Two orbs become one', 'Convergence')),
    S('g16-zenith', 4.0, 0.3, card('i6', 'A sun, hurled down', 'Zenith')),
    S('h1-heroes', 2.8, 3.5, card('i7', 'Wren', 'bow, ice and fungus'), 0.3, 'end:6.35'),
    S('g9-spider', 3.8, 0.8, card('i9', 'He hunts a chapel on spider legs', 'across the snow')),
    S('g6-mushrooms', 4.2, 0.6, card('i8', 'And grows mushrooms to climb', 'hold Space, run to steer')),
    OUTRO,
  ]),
  'bip-10-story': ('ending', 0, [
    S('s1-vortex', 4.2, 0.6, card('j0', 'Three heroes woke up', 'with no memory', 'Cobalt Reverie · "Who We Were"')),
    S('s2-falls', 3.6, 0.0, card('j1', 'A Stone Head tells them', 'the bosses stole their past')),
    S('n2-coil', 2.6, 0.6, card('j2', 'Nine memories', 'each guarded by a boss'), 0.3, 'end:6.3'),
    S('n5-bones', 4.4, 4.2, card('j3', 'Beat one...', None, 'and the squad sees a flashback')),
    S('n3-memory', 4.4, 0.6, card('j4', 'A knight who lost his throne', 'an archer and a Frog King', 'a wizard who painted the moon')),
    S('n3-memory', 4.2, 11.4, card('j8', 'Each one is a piece', 'of who they were')),
    S('s7-bones', 4.0, 0.2, card('j5', f'{PLACES} biomes', 'each with its own sky')),
    S('s9-starsea', 4.0, 0.9, card('j6', 'A sea of lava, a gorge of text', 'a harbour under a moon in sunglasses')),
    S('g13-sunken', 4.0, 1.8, card('j7', 'One way home', 'win back who you were')),
    OUTRO,
  ]),
}


def length(segs):
    return sum(g[1] for g in segs) - sum((g[4] or 0.04) for g in segs[:-1])


def take(g, raw):
    """(seconds of the take a part may use, seconds of the take per second of video): by its 'end:' flag or the take's
    own length; None when the take is not recorded yet (or the part is a still)."""
    shot, flags = g[0], g[5:]
    if shot.endswith(('.png', '.jpg')): return None
    slow = raw / f'{shot}-slow'
    d, per = (slow, 120) if 'slow' in flags and slow.is_dir() else (raw / shot, 60)
    if not d.is_dir(): return None
    have = len(list(d.glob('*.jpg'))) / per
    for f in flags:
        if f.startswith('end:'): have = min(have, float(f[4:]))
    return have, (0.5 if per == 120 else 1.0)


# A Build in Public video must be at least 40 s: a clip that comes out shorter has its parts held a little longer,
# a tenth of a second at a time, each only as far as its take (or its 'end:') allows; a still can be held longer.
BIP_MIN = 41.5


def room(g, raw):
    """Seconds a part can still grow by without running past what its take allows (from its start)."""
    if g[0].endswith(('.png', '.jpg')): return 2.0 - max(0.0, g[1] - 4.0) * 4
    t = take(g, raw)
    if not t: return 0.6
    have, rate = t
    return (have - g[2] - 0.06) / rate - g[1]


for name, (mus, mst, segs) in CLIPS.items():
    for _ in range(200):
        if length(segs) >= BIP_MIN: break
        can = [g for g in segs[:-1] if room(g, WORK / 'raw-v') >= 0.1]
        if not can: print(f'  {name}: {length(segs):.1f} s and no part can be held longer'); break
        for g in can: g[1] = round(g[1] + 0.1, 1)


def fit(name, segs, raw):
    """Moves back any start that would run its part past what its take allows (when the take is there to measure)."""
    for g in segs:
        t = take(g, raw)
        if not t: continue
        have, rate = t
        need = g[1] * rate
        if need > have: print(f'  {name}: {g[0]} allows {have:.1f} s, the part wants {need:.1f} s: SHORTEN IT')
        elif g[2] + need > have - 0.02:
            was, g[2] = g[2], round(max(0.0, have - need - 0.04), 2)
            if g[2] != was: print(f'  {name}: {g[0]} start {was} -> {g[2]} (it may run to {have:.1f} s)')


def sounds(segs, raw):
    """The game's sounds where the takes' noisy moments fall in the cut: [second of the video, file, gain, longest]."""
    out, t, n = [], 0.0, 0
    for i, g in enumerate(segs):
        start_on = t - ((segs[i - 1][4] or 0.04) if i else 0)
        tk = take(g, raw)
        rate = tk[1] if tk else 1.0
        own = ('v:' if Path(raw).name == 'raw-v' else '') + g[0] + ('-slow' if 'slow' in g[5:] else '')
        for ev in EV.get(own) or EV.get(own.removesuffix('-slow')) or EV.get(g[0], []):
            at, kind, gain, longest = ev[0], ev[1], ev[2], (ev[3] if len(ev) > 3 else 3.5)
            if g[2] - 0.05 <= at < g[2] + g[1] * rate - 0.15:
                files = sorted((SFX / kind).glob('*.m4a')) or sorted(f for f in (SFX / kind).glob('*.*'))
                if not files: print(f'  no sound of kind {kind}'); continue
                out.append([round(max(0.0, start_on + (at - g[2]) / rate), 2), str(files[n % len(files)]), gain, longest])
                n += 1
        t = start_on + g[1]
    return out


def cut_segs(segs):
    """A segment as the cutter takes it: this file's own flags ('end:') left out."""
    return [[*g[:5], *[f for f in g[5:] if not f.startswith('end:')]] for g in segs]


# (The upright videos are posted from a phone: 44 Mbit/s keeps a 42 s clip under 240 MB whatever is in it. Only the text
# world comes near it; the trailer, for YouTube, has no ceiling.)
PHONE_MBIT = 44
spec = {}
for name, (mus, mst, segs) in CLIPS.items():
    fit(name, segs, WORK / 'raw-v')
for name, (mus, mst, segs) in CLIPS.items():
    spec[name] = {'size': [1080, 1920], 'raw': str(WORK / 'raw-v'), 'cards': str(WORK / 'raw' / 'cards'), 'music': str(MUS / f'{mus}.m4a'),
                  'mstart': mst, 'mvol': 0.7, 'segs': cut_segs(segs), 'sfx': sounds(segs, WORK / 'raw-v'), 'maxrate': PHONE_MBIT,
                  'out': str(OUT / 'build in public' / f'{name}.mp4')}

# The contest trailer (16:9) and the reel (9:16), over HoliznaCC0's "Clouds" (CC0).
#
# The trailer (2026-12-26) is the first trailer again, the one of 29 November: the user watched both and likes that one
# better ("i like the trailer more from this folder"). Its order, its words, its unhurried parts with one thing in each
# and its look (the cutter's "calm"); with what the user asked to be put right in it re-staged and recorded anew (the
# squad without rings and standing straight, Big Gerald's arms grown from his body, skeletons that run in and a knight
# who faces them, the throne's king on his seat and his bones on the floor, the snail's wall seen as a wall, the
# knight seen flying into the house), the Endless Halls and the memory's throne left out as asked, and in their place
# the two spells of December that show best (two orbs become one; the world breaks like glass). The takes of the
# parts that did not change are December's (the same shots at 60 fps).
#
# The evening of 2026-12-26, the user's second look: the Worldbreaker "looks terrible and nothing like the spell from
# instagram reel" (the spell itself was remade, and is seen from behind him as the reel is); "a few of them running at
# him instead of one at a time ... many bones getting broken at once and looks like the player also take a bit of
# damage" (five skeletons, one lands its blow, two swings break them all); "play with friends and show 3 characters";
# "running near him but not physically going through him" (the folk are solid now, and Wren's run is beside the
# fishguard's walk); "conquer and earn your throne ... to show you can become king" (the king beaten and his crown
# taken, then the crown worn before the throne) with a crown his skull's size. And "if the video time limit allows,
# can you add more scenes ... to show how impressive, unique and creative it is": the contest's rules give the entry
# video no length limit (read 2026-12-26), so two more places (the Star Sea, the Bone Quarter), two more spells
# (the sun, the red domain) and the text world with its typos are in, each one thing to a part as before.
# The fifth look (2026-12-27 evening): "the captions should be more exciting and funny ... more relatable because the
# person watching doesn't know who big gerald is. make sure all captions in the video are more exciting and funny."
# So every card speaks to a stranger: plain words, a joke where the shot carries one, no name he has not met (an
# octopus, not Big Gerald; a kingdom the colour of grape soda, not the Lune Quarter), and no more words than its part
# gives time to read (about three a second). The text world's card is the user's own line.
# The sixth look (2026-12-28): "the captions you made were more stupid than funny (some of them) ... give me options to
# pick from for every scene". Every line below is the user's own pick, scene by scene, from four options (three new
# and the one that stood): mostly the plain exciting one that says what you do; four of the jokes were kept (the
# friends, the grape soda, the black hole, and the octopus has a new one). Change none without asking.
# (Reading time: no line faster than about 16 characters a second. The sky's eyes, the violet kingdom and the moon
# each run half a second longer for it, the sea floor 0.6 s; all four takes hold what the camera adds.)
for name, lines in {
    't-title': [['COBALT REVERIE', 700, 128, 0.44], [f'THREE HEROES · {SPELLS} SPELLS · {BOSSES} BOSSES · {PLACES} BIOMES', 500, 34, 0.54]],
    't-n1': [['Bring friends. Blame them later.', 500, 50, 0.86]],
    't-meshy': [[f'{MODELS} models. Every one made with Meshy.', 500, 50, 0.9]],
    't-s2': [['Explore a world that watches you', 500, 50, 0.86]],
    't-s5': [['A kingdom the colour of grape soda', 500, 50, 0.86]],
    't-g13': [['Walk the sea floor. Fish carry the lanterns.', 500, 50, 0.86]],
    't-n2': [['Fight a giant octopus. He fights dirty.', 500, 50, 0.86]],
    't-g1': [['Smash whole packs of skeletons to pieces', 500, 50, 0.86]],
    't-g2': [['Stomp until the ground gives up', 500, 50, 0.86]],
    't-g3': [["Don't like a castle? Feed it to a black hole.", 500, 50, 0.86]],
    't-g21': [[f'Cast {SPELLS} spells. This one splits the land.', 500, 50, 0.86]],
    # (Seven words: its part shows the card for 2.5 s only, until the blow.)
    't-n5': [[f'Beat {BOSSES} bosses. Start with the king.', 500, 50, 0.86]],
    't-b1': [['A one-eyed giant. He saw you first.', 500, 50, 0.86]],
    't-b3': [['Hunt a swamp monster with magic arrows', 500, 50, 0.86]],
    't-b2': [['Fight a giant who throws whole trees', 500, 50, 0.86]],
    't-s9': [['Cross a sea of lava under flying ships', 500, 50, 0.86]],
    't-s7': [['Even the moon wears sunglasses', 500, 50, 0.86]],
    't-g16': [['Hurl a sun at a church on spider legs', 500, 50, 0.86]],
    't-g14': [['Pull enemies into your own crimson world', 500, 50, 0.86]],
    't-g24': [['Enter different worlds and dimensions', 500, 50, 0.86]],
    't-g23': [['A world where even the zombies are text', 500, 50, 0.86]],
    't-g23b': [['Get bitten and you turn into text', 500, 50, 0.86]],
    't-g22': [['Survive waves of 40 zombies', 500, 50, 0.86]],
    't-g8': [['Burn everything with a tornado of fire', 500, 50, 0.86]],
    't-g12': [['Build a wall, then throw it at a giant snail', 500, 50, 0.86]],
    't-g4': [['Lift entire houses with telekinesis', 500, 50, 0.86]],
    't-g10': [['Use your enemies to knock down buildings', 500, 50, 0.86]],
    't-g11': [['Or smash them into a giant stone face', 500, 50, 0.86]],
    't-g20': [['Break the world with your bare fists', 500, 50, 0.86]],
    't-g6': [['Grow a giant mushroom and ride it into the sky', 500, 50, 0.86]],
    't-end': [['COBALT REVERIE', 700, 112, 0.36], ['PLAY FREE IN YOUR BROWSER · 1 TO 4 PLAYERS', 500, 36, 0.5],
              ['artempr0.itch.io/cobalt-reverie', 500, 46, 0.6], ['Every 3D model made with Meshy', 500, 34, 0.86]],
}.items():
    CARDS[name] = lines
TRAILER = [
    # (The third look, 2026-12-26: "we want it to be very high quality professional video that showcases the best parts
    # of the game". It opens on the game's most striking thing before its name: he crouches, the air cracks, the world
    # breaks in two, the blast. Then the name, the friends, the places; the fights and their bosses; what the heroes
    # can do; the text world; and the two orbs last, before the ride out. Every part in a place of its own: no two
    # fights share a backdrop.)
    S('g20-worldbreak', 4.2, 0.4, 't-g20', 0.3, 'end:4.7'),
    S('s1-vortex', 3.6, 0.6, 't-title', 0.8),
    # (The mushroom in Wren's fingers, up to his mouth, and eaten: it is in his hand 2.8 s into the take.)
    S('n1-coop', 2.8, 2.5, 't-n1', 0.5),
    # The places.
    S('s2-falls', 2.9, 0.4, 't-s2', 0.6),
    S('s5-lune', 3.1, 0.4, 't-s5', 0.6),
    S('g13-sunken', 3.2, 2.4, 't-g13', 0.4),   # (3.2 s: eight words to read)
    # (3.4 s of it since the fifth look: the troll needs the time to come up the shore.)
    S('s9-starsea', 3.4, 1.5, 't-s9', 0.5),
    # The fights and the bosses ("show more bosses and fights").
    S('n2-gerald', 4.2, 2.6, 't-n2', 0.25),
    # (The five come in, one lands its blow, his swing breaks three; the two behind them fall to the next.)
    S('g1-limbs', 5.4, 1.0, 't-g1', 0.25),
    # (The fourth look, 2026-12-27: "instead of fighting the cyclops, show the fight of the boss that is under the mud
    # pond with other creatures around it ... with the archers multi arrow ultimate". The Marsh Sovereign's breath on
    # Wren, then the Trip Volley up in its fan and down on him and his four Fog Beasts.)
    S('b3-marsh', 4.0, 1.2, 't-b3', 0.25),
    # ("The log thrower boss should throw the log from further distance and the log should break what it hits": he
    # heaves it from twenty metres, it goes through the dome of the hut the knight shelters behind, the knight comes
    # out round it as the next one flies, and that one brings the whole hut down.)
    S('b2-giant', 5.5, 0.3, 't-b2', 0.25),
    # ("As soon as he steps off the throne and tries to punch the knight should strike and break him", 2026-12-28:
    # up, down off his step, his knee comes up for a kick, the blow; the words leave before it, and his bones and
    # his crown fall by the throne.)
    S('n5-bones', 5.2, 2.5, 't-n5', 0.25, 'card:2.5', 'end:9.6'),
    # What the heroes can do.
    # (From 3.5 s: the hole hangs over the keep unchanged for its first five seconds, and bursts at 6.)
    S('g3-castle', 4.0, 3.5, 't-g3', 0.25),
    S('g8-tornado', 3.1, 0.4, 't-g8', 0.25),
    # (Its volley, his wall, the next volley breaking on it; then, past a second of nothing, the wall thrown back.)
    S('g12-snail', 3.6, 0.3, 't-g12', 0.15), S('g12-snail', 2.1, 4.8, 't-g12', 0.25),
    # (The Bone Quarter is seen once, as one scene: its street and its gang, then the house lifted out of its row.
    # Its vista used to stand with the other places and the throw came half a minute later, the same street twice.
    # The split earth is gone from the trailer for the same reason: it was fought on the Lune plaza the vista shows.)
    S('s7-bones', 2.4, 1.3, 't-s7', 0.3),
    S('g4-house', 4.2, 0.1, 't-g4', 0.25),
    # (All of it at half speed, from a take recorded at half the game's step: at full speed the knight is 20 frames
    # from Orlan's hand to the wall.)
    S('g10-knight-house', 4.4, 1.05, 't-g10', 0.25, 'slow'),
    # ("The camera should be facing the stone head and the mob that we throw should be another mob from that biome
    # ... the area of where it hit the statue breaks and the mob goes inside the statue": a Crystal Sentry of the
    # Vale from Orlan's hand into the king's cheek, the camera in after it to the hole it left.)
    S('g11-sentry-head', 3.6, 0.8, 't-g11', 0.25),
    # (The sun grown over the Spider Chapel, which has turned on him: its webs spat as the sun is let fall, the fire,
    # and the webs on him.)
    S('g16-zenith', 4.1, 0.4, 't-g16', 0.25, 'end:4.7'),
    S('g14-domain', 3.4, 0.5, 't-g14', 0.25),
    # The text world: the world as it is, rewritten; one of its people bitten into text, and up again as one of them;
    # the horde burned.
    S('g24-glyphs', 3.2, 0.4, 't-g24', 0.4),
    S('g23-infect', 3.2, 3.4, 't-g23', 0.25), S('g23-infect', 2.8, 14.8, 't-g23b', 0.3),
    S('g22-typo-wave', 3.8, 6.4, 't-g22', 0.3),
    # The last of the spells, and the ride out.
    S('g21-convergence', 4.6, 0.75, 't-g21', 0.3),
    S('g6-mushrooms', 4.2, 0.9, 't-g6', 0.5),
    # (What was just seen in the game, as it came out of Meshy: the heroes and the bosses, then the folk and the
    # giants, then the places, a row at a time under one line. Half of "Best Use of Meshy" is its share in the work;
    # the video said so in one small line on its last card and showed it nowhere.)
    [GRID[0], 0.8, 0, 't-meshy', 0.15, 'hold'], [GRID[1], 0.8, 0, 't-meshy', 0.15, 'hold'], [GRID[2], 2.6, 0, 't-meshy', 0.6, 'hold'],
    S('s6-outro', 4.8, 0.4, 't-end', 0.0, 'dim'),
]
REEL = [
    # (Half speed, from the frame starting to give to the shards fallen away: the blast is at 2.73 of the take.)
    S('g20-worldbreak', 3.8, 1.45, None, 0.12, 'slow'),
    S('s1-vortex', 2.4, 2.2, 'v-title', 0.4, 'dim'),
    S('g16-zenith', 3.0, 0.5, None, 0.2),
    S('g14-domain', 2.6, 0.9, None, 0.2),
    S('g21-convergence', 3.2, 0.7, None, 0.2),
    S('n2-coil', 2.5, 3.05, None, 0.2, 'end:6.3'),
    S('g15-gather', 3.6, 2.0, None, 0.2),
    *([S('g23-infect', 3.4, 6.0, 'v-g23', 0.2), S('g22-typo-wave', 3.0, 5.8, None, 0.2)] if TYPOS else
      [S('g24-glyphs', 3.8, 0.4, 'v-g24', 0.2)]),
    S('s7-bones', 2.4, 0.8, None, 0.3),
    S('s6-outro', 4.5, 0.6, 'v-end', 0.0, 'dim'),
]
fit('trailer', TRAILER, WORK / 'raw')
fit('reel', REEL, WORK / 'raw-v')
spec['trailer'] = {'size': [1920, 1080], 'raw': str(WORK / 'raw'), 'cards': str(WORK / 'raw' / 'cards'), 'music': str(MUS / 'lean.m4a'),
                   'mstart': 83, 'mvol': 0.7, 'segs': cut_segs(TRAILER), 'sfx': sounds(TRAILER, WORK / 'raw'), 'look': 'calm',
                   'out': str(OUT / 'cobalt-reverie-trailer.mp4')}
spec['reel'] = {'size': [1080, 1920], 'raw': str(WORK / 'raw-v'), 'cards': str(WORK / 'raw' / 'cards'), 'music': str(MUS / 'lean.m4a'),
                'mstart': 97.1, 'mvol': 0.7, 'segs': cut_segs(REEL), 'sfx': sounds(REEL, WORK / 'raw-v'), 'maxrate': PHONE_MBIT,
                'out': str(OUT / 'cobalt-reverie-reel.mp4')}

(WORK / 'spec.json').write_text(json.dumps(spec, indent=1))
(WORK / 'cards.js').write_text('window.__bip = ' + json.dumps(CARDS) + ';\n')
for name, s in spec.items():
    print(f"{name}: {length(s['segs']):.1f} s, {len(s['segs'])} segments, {len(s['sfx'])} sounds")
print(len(CARDS), 'cards;', 'with the typos' if TYPOS else 'without the typos (their takes are not recorded)')
