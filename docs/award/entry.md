# Cobalt Reverie: the Z-Axis Awards entry (Gaming track)

The text of every field of the entry on meshy.ai, kept here so it is never again only in the draft. Numbers come from
the code (see "Facts" at the end) and must be recomputed before each update of the draft. Rules read on 2026-12-25:
entries can be edited until 24 January 2027 23:59 UTC; no third-party franchises, characters or brands anywhere in the
entry; every tool used must be declared.

Everything below describes the build that is live on itch (17.1). The typos (the Glyph Gorge's zombies) are written
and tested but stay switched off until their three Meshy bodies exist, so the entry does not mention them yet: the
sentences to add when they ship are in "When the typos ship" at the end.

## Title
Cobalt Reverie

## One line
A glowing cobalt night you never get bored walking through: an action RPG for one to four players, in the browser,
where every building breaks and every model was made with Meshy.

## Play
https://artempr0.itch.io/cobalt-reverie (free, runs in a desktop browser, nothing to install)

## Video
The trailer on YouTube: (link once uploaded). File: `~/Movies/Cobalt Reverie trailer/cobalt-reverie-trailer.mp4`.

## 1. The work
Cobalt Reverie is a finished, playable action RPG that runs in a browser tab. Three heroes (Sir Aldric the knight,
Wren the archer, Orlan the wizard) wake with no memory on an island under a cobalt night sky, and win back nine lost
memories from the bosses that hold them. There are 23 bosses across 17 places: the island, a drowned city, a kingdom
of violet light, a dream, an endless maze of halls, a gorge where the whole world is drawn in text, a sea of stars,
a goblin village and a harbour under a moon in sunglasses.

The heroes share 52 spells on a ten-key bar, and the world answers them. A black hole pulls a castle apart stone by
stone. A house can be lifted and thrown into the next one. A punch cracks the air like glass and leaves a village in
a trench. Every building is a real 3D model that breaks where it is hit.

It plays alone or online with up to four friends by a five-letter room code, with a co-op story and four PvP arenas.

## 2. How it is played
Open the link and click. WASD moves, the mouse aims, the left button swings the weapon, and keys 1 to 0 pick a spell
that the right button aims and casts. Space jumps and then flies. F1 to F3 switch hero.

A new player meets the Stone Head by the first road, who sends them after the nine memories. From there the island is
open: every 40 or 50 metres there is something new, a landmark, a creature, a waterfall, a door to another realm.
Friends join by a room code and see the same world: the same bosses, the same broken walls, the same loot.

## 3. How it was made
One person made it between October and December 2026, working with an AI coding assistant, in short rounds. Each
round began from reference video and frames of a mood or a mechanic, and ended with the new place or power playable,
tested and published.

A round goes: frame the subject on plain ground; make the model in Meshy; texture and remesh it for the web; rig and
animate it in Meshy if it is a character; import it at its real size (a house is 6 m, the cathedral 55 m); bake its
collision from the mesh; place it; then play the result and fix what is wrong. Playing is the test: a headless
browser drives the real game and screenshots are compared with the reference.

The game is 72,000 lines of TypeScript on Three.js, with 2,500 automated tests. Music and sound are CC0 and CC BY
recordings (19 tracks, 387 effects), each credited in the project's licence list.

## 4. Where AI and 3D were used
Every model in the game was generated with Meshy: 226 of them, from pebbles to a 55 m cathedral, including all three
heroes, 51 kinds of enemy and 23 bosses. Nothing is hand-modelled and nothing comes from an asset store.

Meshy is also part of how the game plays, not only how it looks:
- Buildings break because their Meshy meshes are sliced at run time where a blow lands. Collision is baked from the
  same mesh, so the hole you see is the hole you walk through.
- Every character is a Meshy biped rig, and all Meshy bipeds share one skeleton. An animation added once in Meshy is
  cut to a small clip file and played by any body, so 51 kinds of enemy share a handful of clip files.
- The octopus boss is one Meshy body and one Meshy tentacle copied eight times, with bones added in code so each arm
  can reach, wrap a player, lift and throw.
- In the Glyph Gorge the finished frame is redrawn as letters: every Meshy cliff, hut and church there is read as
  text, the brighter the surface the denser the glyph, and spells fired there are written too.

The code was written with an AI coding assistant (Claude Code): the engine, the spells, the destruction, online play
and the tools that import, optimise and repair Meshy models (cutting stretched triangles, smoothing skin weights).

## Tools declared
- Meshy: Image to 3D, Text to 3D, AI texturing, remesh, auto-rigging, the animation library, and its image tool for
  concept images.
- Claude Code (Anthropic): programming assistant for all game and tool code.
- Three.js, TypeScript, Vite, Vitest; glTF-Transform and meshoptimizer for model optimisation; PeerJS for online play.
- ffmpeg for cutting the videos. Music and sound effects: CC0 and CC BY recordings, each credited.

## Best Use of Meshy: the workflow
1. A reference frame cropped to one subject on plain ground (clutter becomes geometry).
2. Meshy Image to 3D with texture; for a subject seen only from one side, a full-body A-pose concept image first.
3. Review the draft before paying for texture; drop broken ones.
4. Characters: Meshy auto-rig, then presets from its animation library (walk, run, attack, hit, death).
5. Remesh to a web budget (about 3,500 triangles for flora, 8,000 for a horde body, 30,000 to 40,000 for a landmark).
6. Into the engine at real size; collision baked from the mesh; then played and fixed.
From a prompt to a working, breakable, collidable game asset takes under an hour.

## Meshy pairs (the asset in Meshy, the same asset in the game)
1. Big Gerald, the octopus king: the body.
2. Big Gerald's tentacle: one model, eight arms.
3. Sir Bonesworth on his throne.
4. The Endless Halls: a few wall pieces, an endless maze.
5. A village house: lifted, thrown, broken where it is hit.
6. The moon in sunglasses over the Bone Quarter.

Files: `~/Movies/Cobalt Reverie trailer/meshy-pairs/` (`N-name-meshy.jpg` is the raw model on a studio backdrop,
`N-name-game.jpg` the same asset in play).

## Build in Public
Ten vertical clips, each over 40 seconds, with captions. Their post texts are in
`~/Movies/Cobalt Reverie trailer/build in public/POST CAPTIONS.txt`. Every post carries #ZAxisAwards, the Meshy tag
for its platform, the paid-partnership label or #ad, and the game link, and stays public and unedited until
31 January 2027.

## Facts (recompute before updating the draft)
From `SPELLS`, `MODELS`, `REALMS` and `ENEMY_DEFS` on 2026-12-25: 52 spells (18 + 17 + 17), plus a skill and a burst
per hero and Cleave; 226 model files in the registry; 16 realms and the island; 51 enemy kinds, 23 of them bosses;
72,700 lines of TypeScript outside tests; 2,528 tests in 234 files; 19 music tracks; 387 sound files.

## When the typos ship (17.2, after their Meshy bodies)
Add to "1. The work", after the spells paragraph: "In the Glyph Gorge, zombies called typos pull down travellers who
are still in full colour and overwrite them into text."

Replace the Glyph Gorge bullet of "4." with: "In the Glyph Gorge the frame is redrawn as text, except for bodies
masked out of it. Meshy-made people stay in full colour until a typo bites them, and are then overwritten into
letters from the bite outward. One set of zombie animations, added once in Meshy, drives every typo and every
victim."

Workflow step 4 gains: "for the typos: shamble, lunge, crouched bite, fall, lie, get up". Pair 7: "The typo: one
striped body, a horde of forty." Then re-cut the videos (`scripts/video/cuts.py` switches to the typo cuts by itself
once the takes g22-typo-wave and g23-infect are recorded).
