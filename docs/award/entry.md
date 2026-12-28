# Cobalt Reverie: the Z-Axis Awards entry (Gaming track)

The text of every field of the draft entry on meshy.ai as it was saved on 2026-12-28 (each of the six texts checked
against the reloaded form by length and checksum), so it is never again only in the draft. Numbers come from the code
(see "Facts" at the end) and must be recomputed before
each update of the draft. Rules read on 2026-12-25: entries can be edited until 24 January 2027 23:59 UTC; no
third-party franchises, characters or brands anywhere in the entry; every tool used must be declared.

It describes the build that is live on itch (17.3, with the typos). Since 2026-12-26 the live build is 17.4: the same
game with both throne rooms made solid (nothing sinks into their floors), Big Gerald's arms grown from his body and the
archer standing upright; and since that evening 17.5: the Worldbreaker redrawn after its reel (the view breaks into
big glass shards round a starry wedge, a line-drawn impact frame, then the blast), the townsfolk solid (a hero walks
round them, and a walker waits for a hero in his way), the skeleton king's crown the size of his skull. Since the
morning of 2026-12-27 it is 17.6, the user's third list fixed in the game: a body thrown at a house goes through it
and out of the far wall, the Worldbreaker splits the view in two with one crack, the Star Sea's land is wider with
lava off its edges, the skeleton king walks up and strikes, the archer eats his mushroom from his hand, Zenith's sun
is a ball of fire, and the typos are bright green on a Gorge that drains to grey only while they are upon the hero.
Since the evening of 2026-12-27 it is 17.7 and then 17.8, the user's fourth list fixed in the game: the Worldbreaker
breaks the view only round the knight's fists (the one crack up the sky stays; 17.8 takes a bar of stars off the
frame's top edge, which showed while the world was split); a mob thrown at the great stone head breaks the stone where
it strikes and goes on into it; the Spider Chapel's webs are ribbons that show from afar; the Glyph Gorge is drawn
wholly in characters of many kinds, its people too (the living in their own colours, the typos green, the spilled
letters red); Matrix vision keeps its light and shade.
Since 2026-12-28 it is 17.9, the user's fifth list fixed in the game: the Star Sea's land lies in a sea of lava that
runs to the horizon, with a shore of cooled rock to walk on, and has mobs of its own (Magma Trolls and Lava Blobs,
both bodies the game already had, restyled); falling in burns and puts the hero back on the street. The Sunken
City's floor has no edge to see. The Glyph Gorge is drawn in letters as small as the reels' (5 by 8 px at 1080p, where
they were 8 by 12.8: two and a half times as many on screen), its horde in the reels' striped and coloured shirts. The Cyclops stands on two whole feet (his right
lower leg is a mirror of his left: a repair of the same Meshy model).
Later on 2026-12-28 it is 17.11 (17.10, then 17.11 an hour on): Gather's ball is a closed crust of rock at every
size, the bead of light that draws the rocks hidden inside it, its light showing only in the thin cracks between
them (the user: "fully filled with rocks so the light bulb ... isn't visible and you can only see some light coming
off the tiny cracks in between rocks"); the boulders it throws out leave the fireball hot and are dark rock 1.2 s
later (ninety of them orange for three seconds crossed the view as flat orange shapes).
Since the evening of 2026-12-28 it is 17.12, the user's seventh list fixed in the game. Sir Bonesworth has no light
in his skull, kicks where he swung both arms (a Meshy animation preset added to his own rig: Meshy has hooks and a
kick, no overhand punch), and drops his crown and nothing else: the crown itself brings back The Crown, with no
shard and no coins beside it. The typos' spill is letters, not red rectangles ("splashy text bursting out of the
body and creating a puddle"): red characters thrown from the bite in pulses, falling as thrown things do and leaving
marks where they land, and one pool that seeps outward under the bitten (`src/render/LetterSpill.ts`).
Until 2026-12-28 no field of the entry changed with any of these. On 2026-12-28, at the user's word ("17 biomes",
up to date with the current game, as strong as it can be), all six texts were brought to 17.9 and the draft saved
(Save draft only): the overview counts 17 biomes and 23 bosses and names the lava sea, the glass break and the
letters; the idea lists the four newest biomes as they are now (the Bone Quarter among them); the workflow counts
560+ commits up to v17.9 and tells of the Cyclops's repair and the text pass; the AI text says biomes, names Meshy
Agent's part and the Magma Troll; the note tells how to reach the Glyph Gorge and call the wave; the Meshy workflow
ends on the Magma Troll. "District" and "places" are gone from every field: the user's word is biomes.
Later that day, with 17.11 live, the workflow's "up to v17.9" was set to "up to v17.11" and the draft saved (Save
draft only; read back from the reloaded form: 3,429 characters, the other four texts of step 2 unchanged, 18
pictures). The itch page's own text says "17 biomes to explore" since the same morning (`itch-page.md`).
On the evening of 2026-12-28, with 17.12 live, "up to v17.11" was set to "up to v17.12" and the draft saved (Save
draft only; read back from the reloaded form: 3,429 characters with the same checksum as the text below, the other
four texts of step 2 unchanged, 18 pictures, the video field empty). No other text of the entry speaks of what 17.12
changed.

## Step 1: About the project
- Title: Cobalt Reverie
- Category: Games
- Country: GB
- Cover: the island cover ("A silent kingdom beyond the fog / COBALT REVERIE"), unchanged since November.

## Step 2: Project details

### Video
Empty until the trailer is on YouTube (the form takes a YouTube or Bilibili link).
File: `~/Movies/Cobalt Reverie trailer/cobalt-reverie-trailer.mp4`. Since 2026-12-26 this is the November trailer
re-made (its calm look and thin captions, the staging faults of that cut put right, the Endless Halls and the memory
scene left out, Worldbreaker and Convergence added); the cut of 25 December is kept in `old/2026-12-25-evening/`.
Since the evening of 2026-12-27 it runs 100 s (the rules set no length for the video); the 96 s cut of that morning
is kept in `old/2026-12-27-morning/`, the 90 s one in `old/2026-12-26-evening/`, the 66 s one in
`old/2026-12-26-afternoon/`. It is the user's fourth list put right on top of the third: the Worldbreaker's break kept
to the knight's fists; the title card counting "17 biomes"; in the Cyclops's place the Marsh Sovereign in his mud pond,
his Fog Beasts round him, fought with the archer's Trip Volley; the Log Giant's log breaking the hut the knight
shelters behind; the skeleton king standing up from his throne, taking a few steps and broken in one blow; a Crystal
Sentry thrown at the stone king's face, seen from the front, the stone breaking where he strikes and he going on
inside; the Spider Chapel facing the camera and throwing its webs as the sun is hurled at it; the Glyph Gorge and its
typos all in characters. Every scene is still in a place of its own, and before the end card is the grid of 18 models
under "220 models. Every one made with Meshy." Its order: Worldbreaker, title, co-op, four biomes, Big Gerald, the
skeleton pack, the Marsh Sovereign, the Log Giant, the skeleton king, the black hole, the fog beasts, the snail wall,
the Bone Quarter, a house lifted, the knight thrown, the sentry into the stone king, Zenith, the Crimson Domain, the
Glyph Gorge, the typos, the burning wave, Convergence, the mushroom ride, the Meshy grid, the end card. Loudness
-15.0 LUFS, true peak -1.1 dBFS. Its thumbnail is a frame of the Worldbreaker's break under the title.
Since 2026-12-28 it runs 100.8 s, the user's fifth list on top of the fourth (the 100 s cut is kept in
`old/2026-12-27-evening/`). Every caption is rewritten for someone who has never seen the game: plain words, a joke,
no name he has not met ("Get grabbed by a giant octopus. It's not a hug.", "Flying pirate ships. The floor is lava.";
the text world's is the user's own, "Enter different worlds and dimensions"). The Star Sea is shot from its shore:
lava to the horizon, a Magma Troll walking up, Lava Blobs on the rock, a galleon overhead. The octopus and the Sunken
City stand on a floor with no edge. The text world is at the reels' letter size, and its wave is seen from high up
with a long lens, as the reel sees it. Same order of scenes. Loudness -15.1 LUFS, true peak -1.2 dBFS.
Since the morning of 2026-12-28 (the sixth look) it runs 102.8 s. The user found some of those captions "more stupid
than funny" and picked every line from options, scene by scene (the early-morning cut is kept in
`old/2026-12-28-early/`): mostly the plain line that says what you do ("Break the world with your bare fists", "Cross
a sea of lava under flying ships", "Survive waves of 40 zombies", "Grow a giant mushroom and ride it into the sky"),
a joke only where it is light ("Fight a giant octopus. He fights dirty.", "Even the moon wears sunglasses"). The whole
list is at the end of `SUBMIT CHECKLIST.txt` and in `scripts/video/cuts.py` (the `t-` cards): none of them changes
without asking. The same takes in the same order; the sky's eyes, the violet kingdom, the sea floor and the moon each
run about half a second longer so their lines can be read. Loudness -15.0 LUFS, true peak -1.4 dBFS. The reel's one
caption is the user's pick too ("Get bitten and you turn into text"); the ten Build in Public clips are as they were
(their captions tell how the game was made, they are not the trailer's lines).
On the evening of 2026-12-28 the king's shot and the typos' bite were taken again from 17.12 and the six videos that
show them cut again with no caption changed: the trailer (102.85 s, -15.0 LUFS, -1.4 dBFS, as before), the reel
(32.2 s) and Build in Public clips 03, 04, 07 and 10 (41.5 to 41.9 s). In the king's shot he steps off the throne's
step, lifts his knee to kick, and the knight breaks him at once (the user: "as soon as he steps of the throne and
tries to punch the knight should strike and break him"); his crown lands in view and his bones lie to the end of the
shot. In the bite red letters fly, mark the ground and pool. What they replaced is in `old/2026-12-28-evening/`.

### Images (18 of 20)
`~/Movies/Cobalt Reverie trailer/gallery/`, 01 to 18: Worldbreaker, Convergence, Big Gerald, the Bone Quarter, the
black hole over the castle, the Star Sea, the Glyph Gorge, the Crimson Domain, Moonfall, co-op (the three heroes), the
island, the Lune Quarter, Gather, Goblin Hollow, the Sunken City, the ice snail, the typo wave, the typos infecting.
(The form shows them in the order its uploads finished, not this one.)
`gallery/13` (Gather) was taken again on 2026-12-28 from 17.11: the closed ball of rock on its beam over the house,
boulders streaming up to it. The draft's Gather picture is the burst over the same house, which is still true to the
game; the new one shows what the spell is. It waits with the others below (fourteen pictures and two free places).
Waiting to go into the draft (since 2026-12-26, more since 2026-12-27 and 2026-12-28): thirteen pictures. Seven of
the gallery: the Worldbreaker (`gallery/01`, the break round his fists), Big Gerald (`gallery/03`), the Star Sea
(`gallery/06`, new on 2026-12-28: the lava sea and its mobs), the Glyph Gorge (`gallery/07`), co-op (`gallery/10`, one
hero of each kind), the typo wave (`gallery/17`) and the typos infecting (`gallery/18`). 03, 07, 17 and 18 were taken
again on 2026-12-28: the sea floor with no edge, the text world as 17.9 draws it. Six game sides in `meshy-pairs/`:
1 to 3 (Big Gerald, his tentacle, the skeleton king with his smaller crown) and 7 to 9 (the zombies; pairs 8 to 10 of
the draft); 1, 2, 7, 8 and 9 were taken again on 2026-12-28. The draft still holds the frames of 25 December (kept in
`old/2026-12-25-evening/`; later sets in `old/2026-12-26-afternoon/`, `old/2026-12-27-morning/` and
`old/2026-12-27-evening/`): uploads from that folder are not open to Claude's session (tried again on 2026-12-28:
refused).
For the two free slots (new on 2026-12-28, frames of the trailer's own takes): `gallery/19-spider-chapel.jpg` (the
wizard hurling Zenith's sun at the church on spider legs) and `gallery/20-log-giant.jpg` (the Log Giant's log breaking
the mushroom house the knight shelters behind). Fifteen pictures wait in all: thirteen to replace, two to add.
On the evening of 2026-12-28 three of the waiting pictures were taken again from 17.12 (frames of the new takes; what
they replaced is in `old/2026-12-28-evening/`): `gallery/18` (the typo crouched over the pilgrim in a pool of red
letters), `meshy-pairs/3-bonesworth-game.jpg` (the keeper on his throne, the knight before him) and
`meshy-pairs/9-typo-animation-game.jpg` (the bite, red letters thrown and pooling). With Gather's, sixteen pictures
wait: fourteen to replace, two to add. The user asked for them to be replaced ("do this: 3. Replace the pictures"),
but the folder was not shared with the session by those words: one more upload was tried and refused. It needs
`/add-dir ~/Movies/Cobalt\ Reverie\ trailer` typed as a message of its own, or the pictures replaced by hand.

### What it is (`zaxis-overview`, 786 / 4000)
Cobalt Reverie is a free action RPG for 1 to 4 players online that runs in any desktop browser (itch.io, nothing to install). It is a glowing cobalt night world of 17 biomes: floating islands, rainbow eye vortexes, a drowned city, moonlit castles, a sea of lava under flying galleons, and a gorge drawn entirely in letters. All of it is built from 220+ Meshy-generated 3D models. Three heroes have lost their memories, and nine of the game's 23 bosses guard them. Everything breaks: tear a house out of the ground with telekinesis and throw it through a castle, punch the air until the view cracks like glass, or get grabbed by a giant octopus and thrown through a church. In the gorge of letters even the zombies are text (the typos), and their bite overwrites travellers into letters.

### The idea (`zaxis-concept`, 3986 / 4000)
I wanted to walk inside the dreamlike AI art I kept scrolling past at night: deep navy skies, neon waterfalls pouring off floating rocks, giant glowing mushrooms, eye vortexes in the ground. Those images are beautiful but frozen. Cobalt Reverie is my answer: what if that aesthetic were a real place, at real scale, that you and your friends could explore, fight in and break apart?

The story: "Who We Were". Three heroes wake in a silent kingdom with no memory of who they are. A great Stone Head tells them their memories are held by the bosses of this world. Each hero has three memories, nine in all, and each one is guarded by a boss. Win one back and the whole squad watches it as an in-game flashback: Sir Aldric on a throne he once owned, Wren as a tadpole beside the Frog King, Orlan painting a face on the moon. Bosses and NPCs drop hints along the way ("I'd swear I've sat on that throne..."). The ending is a homecoming. Aldric takes back his throne, the Frog King greets Wren as his lost son, and Orlan remembers that he made this world and that the Stone Head was his first creation, left behind to wake him.

Play together. Up to 4 friends join with a 5-letter room code: co-op through the whole story, with one shared loot pile, reviving downed friends, and the room surviving if the host leaves. There is also PvP (free-for-all and 2v2) in four arenas.

The world: 17 biomes, each with one mood, one sky and one palette:
• The Island Heart: a flagstone road between glowing mushrooms to a candle-lit bridge over an eye-shaped vortex.
• The Lune Quarter: a violet night city of gold-grilled skeletons, diamond-toothed dragons and a castle you can walk inside.
• The Sunken City: a drowned street under a rippling water ceiling, ruled by Big Gerald, an octopus who stole the church bell.
• The Dragon's Vale, Frost March, the Alley of Graves, the Frog King's dream, and the Endless Halls, a looping cobalt maze.
• The newest: the Glyph Gorge, drawn entirely in small glowing letters, where zombies made of text overwrite travellers; the Star Sea, a land in a sea of lava under flying galleons; Goblin Hollow, a market whose hut is a monster's open mouth; the Bone Quarter, a quay under a moon in sunglasses.

Bosses that play differently. Big Gerald seizes you with one of eight tentacles, swings you round and throws you through buildings; hit the arm and he drops your friend. The Antlered Warden makes trees burst up under you and whips branches along the ground. Sir Bonesworth rises from his throne and tells you "You're gonna have to take it from me."

Three heroes. Sir Aldric (greatsword and earth: fissures, spike rows, a stone wall he kicks at enemies, a grab to swing a monster as a weapon, Moonfall: a red moon he splits with one thrust, and Worldbreaker: a punch that cracks the air like glass and flattens a village). Orlan (fire and astral magic: fire tornadoes, starfall, a black hole that swallows buildings and blasts them back out, and Convergence: a red orb and a blue one that merge and carve a road through everything). Wren (bow, ice and fungus: he grows a giant mushroom under his feet and rides its stalk over rooftops, whips water, spins up whirlwinds and surfs a ribbon of ice). 52 spells over three bars, V to freeze time and slice along a line you draw, hold-to-aim with a live trajectory, and telekinesis that lifts whole houses.

Design rules I set:
• Real-world scale (6 m houses, a 55 m cathedral, a 9 m cyclops), so the dream feels like a place.
• Never boring for more than 10 seconds: something new every 40-50 m at walking pace.
• Honest destruction: only what is hit breaks, rubble lands and can be walked on.
• No gore: limbs pop off in a gold puff and monsters keep fighting. A one-legged skeleton hops, a legless one crawls.
• A cinematic look, not retro: bloom on glows, a colour grade per biome, warm light only in small points.
• Every build was rebuilt from playtests with my brother and friends, online, until it felt right.

### How you made it (`zaxis-workflow`, 3429 / 4000)
Timeline: first commit 14 Oct 2026. Since then: 560+ commits and public builds on itch.io after every playtest, up to v17.12 (28 Dec 2026).

1. Mood board to map. I broke night-fantasy reference images into subjects and moods, and gave each mood its own biome.

2. Meshy for every 3D asset. Image-to-3D from a frame cropped onto a plain background for creatures, castles and props; Text-to-3D where no clean frame existed. I reviewed every draft before texturing and threw away broken ones (melted hands, fused legs). Heroes were generated in A-pose so they could be rigged.

3. Rigging and animation. Humanoids went through Meshy's biped auto-rig and animation presets (walk, run, slashes, casts, archery, sipping, sitting, dying). All Meshy bipeds share one skeleton, so a preset added once is cut to a small clip file any body can play: one set of zombie moves drives a horde of forty and their victims. Creatures that can't take a biped rig got procedural motion. Big Gerald's tentacles and the Warden's whip branches are single Meshy models that I had skinned in code onto 12-bone chains and driven by inverse kinematics (FABRIK), so they can reach, wrap, lift and throw.

4. Engine. A custom TypeScript + Three.js engine: bloom and per-biome grading, water and vortex shaders, enemy AI, 52 spells, telekinesis, destruction, cinematic flashbacks, and peer-to-peer online play (WebRTC; the host runs the monsters, and if the host leaves, a friend takes over the room under the same code). I directed it, and Claude Code (an AI coding agent) wrote the code under my direction, with 2,700+ automated tests.

What went wrong and how it was fixed:
• Torn skin on rigged monsters. A stretch survey plays every clip and lists triangles stretched past 4x, then tools cut them and smooth jumpy skin weights. Every mob is under ~5% stretched surface.
• Walking through things. Collision grids are baked from each Meshy mesh with vertical ray picks, so you collide with the real shape of a castle or a snail shell, not a box.
• Destruction. Meshy meshes are sliced into chunks with a support graph, so a hit knocks out only what it touches and only unsupported pieces fall.
• Online desyncs. My first co-op playtest found 24 things one player saw and the other didn't (a boss only on one screen, loot that stayed after a friend took it). Every one became a test and a fix, checked with real two-browser sessions.
• Performance. 220+ models in one browser world needed LOD, culling, a light budget, lazy loading and a quality setting that adapts to slow laptops.
• A flawed model. The Cyclops came out of Meshy with one leg ending in an open tube and no foot. I kept the model: my mesh tools cut the good foot's sole level, close it, and mirror that leg onto the other side on its own bones.
• A world as text. The Glyph Gorge is one shader pass that redraws the whole frame as letters in cells of 5 by 8 pixels, with a mask of who is still alive, so the living keep their own colours until a bite rewrites them.
• Headless verification. Every change is checked by a bot that loads the game in Chrome, plays the change, takes contact sheets, and audits floating, buried or overlapping objects.

Then: endless playtest rounds. A typical round was 10-30 notes from me, my brother or a friend ("boss HP flickers when I'm near two bosses", "the camera dives into my head on slopes"), turned into tests, fixes, a new build and another round.

### What AI made possible (`zaxis-aiInTheWork`, 2782 / 4000)
Every 3D asset in the world was generated with Meshy: 220+ GLB models, including the heroes, every monster and boss, every NPC, castles, houses, cathedrals, bridges, statues, trees, mushrooms, crystals, cups and coins, and the modular walls of the Endless Halls. Nothing was hand-modelled.

What Meshy did:
• Image-to-3D from reference images: dragons with diamond teeth, a crowned stone head, a moon-shell snail, the Spider Chapel, gold-grilled skeletons, the Fish King, the Frog King.
• Text-to-3D for subjects with no clean frame, prompted as complete bodies in A-pose (both hands, both feet, the back) so they could be rigged. Big Gerald's body and his tentacle, and the Warden's whip branch, were made this way.
• Texturing (image-guided to keep a design consistent), and Remesh to web-ready triangle counts.
• Biped auto-rig and animation presets for the heroes, NPCs and humanoid mobs.
• Meshy Agent drew the concept sheets for the text-world zombies and their victims, and built the bodies from them.

Where the AI assets become gameplay, not just decoration:
• Destruction runs on the real mesh. The engine slices each Meshy building into chunks, so when you throw a knight through a house, the hole is in the exact model you see.
• Collision comes from the mesh. You can run up the moon-snail's shell or stand on a broken tower because the walkable surface is baked from the generated geometry.
• Meshy models as living limbs. One Meshy tentacle, copied 8 times and given bones in code, becomes Big Gerald's arms. Each one reaches for a player, lifts, swings and throws them, and players can hit an arm to free a friend.
• One model, many places. The same pillared hall is a blue moon throne room on the island and a violet one in the Lune Quarter; the same skeleton is a throne keeper, a crawling cripple and a pile of bones; the gorge troll, drawn as cooling lava, is the Magma Troll of the lava sea.

Why it matters: I'm one person. A world of this size (17 biomes, three playable heroes, 23 bosses, dozens of animated monsters and NPCs) would take a team of 3D artists years. With Meshy, a new subject went from a reference frame to an animated model standing in the game in under an hour. When a playtest said "this boss needs tentacles that grab you", the answer was a day, not months.

Other AI, declared in full on the Tools step: Claude Code wrote the engine code under my direction and ran the automated tests and headless checks. Music and sound effects are CC0/CC-BY recordings (no AI audio, no commercial music). Voices are macOS text-to-speech processed with ffmpeg.

What still took a human: choosing every subject, the story, the world layout, real-world sizes, the look of each biome, the combat feel, and hundreds of playtest calls about what felt wrong.

### Anything else (`zaxis-creatorsNote`, 1645 / 4000)
How to play: open the itch.io link in Chrome, Edge or Firefox on a desktop or laptop. WASD to move, mouse to look, Space to jump (hold Space with Wren to grow his mushroom), left click to attack, hold right click to aim a spell and release to cast, 1-0 for spells (Shift or Alt with a number for the second and third bars), V to freeze time and cut, G to grab, F to interact and enter buildings, F1-F3 to switch heroes, hold Q to revive a friend. A Quality setting in the menu (Esc) helps on older laptops.

Play with friends: on the title screen choose Play With Friends, Host a Room and send the 5-letter code or link. Up to 4 players, co-op or PvP.

Things to try in the first five minutes:
• With Orlan, hold right click on the black hole spell, aim at a house, release: it gets swallowed and blasted back out.
• With Wren, hold Space and run: a giant mushroom grows under him and its stalk follows his path over the rooftops.
• With Sir Aldric, press G on a skeleton, swing him into his friends, then throw him through a house.
• Press F at the island castle's door, walk to the throne and ask Sir Bonesworth for it.
• Go further: the green vortex in the dead wood at the north of the island leads to the Glyph Gorge. Press F at the church door there and three waves of text zombies (5, 15, then 40) pour down the road. Set one on fire and it spreads.

Credits: game direction, story and design by me (Artem Prokhorov). Engine code written with Claude Code. All 3D models generated with Meshy. Music: 19 CC0/CC-BY tracks (HoliznaCC0, Tsorthan Grove, RandomMind, Cethiel and others); sound effects: CC0 (Kenney and Freesound CC0 recordings).

### Link to the experience
https://artempr0.itch.io/cobalt-reverie (free, runs in a desktop browser, nothing to install)

## Step 3: Tools

- Special award ticked: "Meshy · Best Use of Meshy". Manus and PixVerse are not ticked.
- Meshy features pressed: 3D model, Texture, Rig, Animation, Meshy Agent.
- Other tools pressed: Claude Code. Nothing else.
- Two consent boxes, both ticked in the draft (read 2026-12-28; the user's to decide): Meshy may post about the work
  on the user's behalf; also publish the work on the user's Community profile.

### Meshy pairs (10): the asset in Meshy, the same asset in the game
Files: `~/Movies/Cobalt Reverie trailer/meshy-pairs/` (numbered 1 to 9 there: its 1, 2, 3, 4 are the form's 4, 5, 6, 7 and its 7, 8, 9 the form's 8, 9, 10). The form crops each image to 16:9, so a
taller one is padded first with its own corner colour.

| Pair | In Meshy | In the game |
|---|---|---|
| 1-3 | unchanged since November | |
| 4 | Big Gerald's body, as generated | Big Gerald in the Sunken City |
| 5 | the one tentacle | the tentacle in play |
| 6 | Sir Bonesworth's skeleton | on his throne |
| 7 | the Endless Halls' wall pieces | the Halls |
| 8 | the striped typo in the Meshy workspace, rigged | the typo wave on the church street |
| 9 | Meshy Agent's three concepts and bodies | the two pilgrims running into the yard |
| 10 | the typo playing an animation preset in Meshy | the bite: red letters spilling and pooling round the pilgrim |

### Workflow (`zaxis-workflow-meshy`, 1999 / 2000)
Meshy made every 3D asset in the game: 220+ models, nothing hand-modelled. In Cobalt Reverie the Meshy meshes are not just scenery. They are the gameplay.

Meshy models as gameplay:
• Big Gerald (pairs 4-5): the body is Text-to-3D; ONE Meshy tentacle, copied 8 times, gets a 12-bone chain in code and inverse kinematics, so each arm reaches for a player, grabs, swings and throws them through buildings. Hit the arm 3 times and it drops your friend.
• Destruction on the real mesh: every Meshy building is sliced into chunks, so a knight thrown through a house leaves the hole in the exact model you see.
• Collision from the mesh: you run up the snail's shell or stand on a broken tower because the walkable surface is baked from Meshy's geometry.
• Sir Bonesworth (pair 6): one rigged Meshy skeleton is a throne keeper who rises and fights, a hopping one-legged mob, and a heap of bones when he breaks.
• The Endless Halls (pair 7): a few modular Meshy wall, door and light pieces build an endless seeded maze, the same on every player's screen.
• The typos (pairs 8-10): Meshy Agent drew three concepts and built the bodies. One striped zombie's animation presets are cut into small clip files that every Meshy biped borrows, so one body and eight moves make a horde of forty and the pilgrims they overwrite into text.

My loop per subject (under an hour from frame to game): crop a reference onto a plain background, Image-to-3D (or Text-to-3D in A-pose when no clean frame exists), review drafts and drop broken ones before texturing, texture, Remesh to ~30k triangles, biped auto-rig and animation presets for humanoids. Then: real-world size, collision baked, chunks for destruction.

Problems I fixed on top: torn skin on rigs (find triangles stretched past 4x, cut them, smooth weights), limbs fused to bodies, one model restyled per biome (the gorge troll, drawn as cooling lava, is the lava sea's Magma Troll).

Left: the raw Meshy output, as generated. Right: the same model in the game.

## Step 4: Build in Public (optional)
Up to 10 posts, paid through PayPal only. Nothing is posted yet. The ten vertical clips (each over 40 seconds, with
captions) are in `~/Movies/Cobalt Reverie trailer/build in public/`, and their post texts in
`docs/award/post-captions.md` (a copy, `POST CAPTIONS.txt`, sits beside the clips). Every post carries #ZAxisAwards,
the Meshy tag for its platform, the paid-partnership label or #ad, and the game link, and stays public and unedited
until 31 January 2027. The user posts them, connects the platforms and PayPal on Meshy's "My works" page, and pastes
the links into this step.

## What only the user can do
1. Upload the trailer to YouTube (public) and paste its link into the Video field of step 2.
2. Decide the two consent boxes on step 3 (both are ticked in the draft).
3. Post the Build in Public clips and paste their links (optional).
4. Press Submit. The entry stays editable until 24 January 2027.

## Facts (recompute before updating the draft)
From `SPELLS`, `MODELS`, `REALMS` and `ENEMY_DEFS` on the evening of 2026-12-28 (main at 17.12): 52 spells (18 + 17 + 17), plus a
skill and a burst per hero and Cleave; 246 registry entries over 226 model files (so "220+ models"); 16 realms and the
island (17 biomes); 53 enemy kinds (the five typo kinds, the Magma Troll and the Lava Blob among them), 23 of them
bosses; 573 commits on main; 2,764 tests in 244 files, all passing; 19 music tracks.
(Earlier that day, main at 17.11: 569 commits, 2,746 tests.)
(Earlier on 2026-12-28, main at 17.9: 563 commits, 2,735 tests.)
(On 2026-12-25, main at 17.3: 245 entries, 51 enemy kinds, 523 commits, 2,531 tests in 234 files.)
