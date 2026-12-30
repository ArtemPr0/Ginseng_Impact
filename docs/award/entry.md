# Cobalt Reverie: the Z-Axis Awards entry (Gaming track)

The text of every field of the draft entry on meshy.ai as it was saved on 2026-12-30 (each text checked against the
reloaded form by length and checksum), so it is never again only in the draft. Numbers come from the code (see
"Facts" at the end) and must be recomputed before each update of the draft.

## When the results come, and where (official rules, read 2026-12-30)

Submission 17 Nov 2026 to 24 Jan 2027 23:59 UTC; initial review 25 to 29 Jan; final judging 1 to 14 Feb; winners
announced on or around 17 Feb 2027; winner notification 18 to 26 Feb; the ceremony in person during GDC 2027.
"Potential winners will be notified by email at the address associated with their Meshy account" (the Gmail of the
account artem.prokhorov19, shown under Meshy > Settings > Profile) and must reply within 14 days of the request
with proof of identity, age and country, or the prize is lost. Build in Public rewards may come as a redemption link
to the same address, redeemed to PayPal.

## Submitted (2026-12-30, 08:24)

The fourth press of "Отправить работу" went through: `POST .../zaxis/entries/<id>/submit` answered 200 with
`"displayId":"PJ-243","status":"submitted","reviewStatus":"pending"`, and the page showed "Ваша работа отправлена. Мы
проверим работу и добавим её в Галерею после одобрения. Редактировать её можно до 24 янв. 2027 г." On "Мои работы" the
row reads Cobalt Reverie, Игры, "На проверке". The card's "Отправить ещё" starts a second entry: never press it.

- Read back before the press, as before each one: no "Не заполнено", video `CQFA1411tOI`, 20 pictures, the main-world
  cover, the three boxes ticked by the user, the button live.
- The three refused presses (02:50, 03:00, 05:07) all got 503 `upstream_unavailable` from Meshy's YouTube lookup. It
  came back about 08:15: the YouTube account check passed at 08:18 (`social.md`), Submit at 08:24. About seven hours.
- The entry stays editable until 24 Jan 2027 23:59 UTC. The Build in Public posts (step 4) can be added at any time
  until then; none is submitted yet.

## Submit pressed twice, refused by Meshy (2026-12-30, about 02:50 and 03:00)

The user answered "ok" to "Shall I press Submit on the Z-Axis entry now?". Both presses of "Отправить работу" came
back with the red line "Сейчас не удалось проверить ваше видео, поэтому работа не отправлена. Повторите попытку
через несколько минут." The entry is still a draft (PJ-243); nothing in it changed.

- The cause is on Meshy's side: `POST .../zaxis/videos/validate` answers 503, `reason: upstream_unavailable`, "The
  video platform did not answer, try again later". A well-known public YouTube link, added on step 2 as a test and
  removed again, got the same answer, so it is not our trailer. The YouTube account check fails the same hour.
- Before each press the review step was read back: no "Не заполнено", video `CQFA1411tOI`, 20 pictures, the
  main-world cover, the three boxes ticked by the user.
- Retries are set for 05:07 and 08:23 (session-only). If it still fails then, the next step is Meshy's support,
  with the number PJ-243. The form stays open until 24 Jan 2027.

## The check before submitting (2026-12-30, late)

The user agreed to the three declarations in chat and ticked them, then asked for a check of everything, a rating
and what can realistically be won, before submitting. Nothing was submitted in this pass.

- **The form, read back.** The six texts match this file by length and checksum (569, 3213, 2938, 2299, 2339 and
  1999). Review step: Cobalt Reverie, Games, individual work, United Kingdom, the main-world cover, video
  `CQFA1411tOI`, 20 pictures, the itch link, five Meshy features, 10 pairs, Claude Code; no field flagged, three
  boxes ticked, "Отправить работу" live. "Мои работы" lists the entry as a draft.
- **The live game** (itch build 2951829, a cold profile, muted headless Chrome): title up, 250 files and 168 MB
  down in 28 s, none failed, no error box, console clean; a real click (CDP) clears the title and shows the HUD;
  holding W for 5 s moves the hero 22 m. A scripted click does nothing: the page wants a trusted one.
- **Prizes** (official rules, section 10). Each track: Gold US$5,000, Silver US$3,000, Bronze US$1,000 (each with
  a trophy, a year of Meshy Ultra, up to US$1,000 of travel), places 4 to 10 US$300 and a year of Meshy Premium.
  Best Use of Meshy, across all tracks: US$5,000 / 3,000 / 1,000. One track award an entry at most, tool awards on
  top. A tool award needs the tool in a substantial role and proof of use (screenshots of the workflow). Country is
  the one declared and is verified with identity before any prize.
- **The rules' own wording of the criteria** (section 9), sharper than the track page: Creativity 40, "originality
  of the idea, design and world-building, and the human creative decisions behind the work"; Craft 30, production
  quality and whether it plays as intended; AI Innovation 30, how essential and how skilful the AI use is.
- **Claude's rating, an estimate and not a fact**: Creativity 6.5 of 10 (the look and subjects come from other
  people's pictures, said in the entry; what is the user's is the combination, the rules of play and the story),
  Craft 7.5, AI Innovation 8.5 to 9; about 7.5 weighted. About 1 in 3 for the ten finalists, under 1 in 10 for a
  medal, about 1 in 15 for Best Use of Meshy; Build in Public US$400 to 600 if the ten clips go up soon.
- **Accounts on Meshy**: Instagram and TikTok connected; YouTube not (Meshy's check returned 503 three times);
  PayPal not added, though the user believed it was. Details in `social.md`.

## Late on 2026-12-30 (the trailer live, its link in the draft; what stops Submit)

The user dragged the trailer into YouTube (326 MB is over the upload tool's 10 MB cap), solved TikTok's puzzle and
verified the channel by phone, and said to do the rest.

- **The trailer**: https://youtu.be/CQFA1411tOI, Public, 1080p60, 103 s, the main-world thumbnail, the title and
  description of `post-captions.md`. YouTube's required answers: not made for kids; no paid promotion (it is the
  entry's own video, not a paid Build in Public post); "No" to the AI question, which covers only realistic-looking
  scenes, real people or places and AI music. Checked from outside: oEmbed returns it, the watch page is playable.
- **The draft**: the link is in step 2's video field (saved; the review step lists `CQFA1411tOI` and flags nothing).
  On entry the form said it could not verify the video just then and would check again on submission.
- **The itch page**: the same link in "Gameplay video or trailer"; the trailer plays above the screenshots.
- **TikTok**: picture and bio set (`social.md`).
- **Not submitted.** The review step ends with three boxes that must be ticked before "Отправить работу" unlocks:
  the work is original and the user owns its materials or the rights, with AI-made parts within their tools' terms;
  it was finished after 1 February 2026 and has no discriminatory, offensive, excessively violent or sexual
  content; Z-Axis Awards and partners may use and promote it. They are the user's own declarations and a grant of
  rights, so Claude left them unticked and asked.

## The evening of 2026-12-30 (the main world back as the cover; the accounts and the itch page)

The user, after the morning's pass: "do whatever increases the chance of winning ... i opened my youtube channel, the
insta and tik tok accounts ... format them add pictures description and get all the pages ready so we can make the
posts and then submit the application", and then: "the picture for comp uses the frog king world now, but i want it
to use the previous image we had of the main world and use it for banners too".

- **Cover.** The island cover is back in the draft (`docs/award/cover-1920x1080.png`, the same file as before the
  morning; Save draft only, read back after a reload: one cover, the island). The heroes before the Frog God stay as
  gallery picture 04 and as option 1 in `cover options/` (`docs/award/cover-2026-12-30.jpg`). Seen at card size
  (320 x 180) beside the other three, the island cover's title, waterfall and vortex read.
- **Banners.** The same view taken again without text at 2560 x 1440 (`scripts/perf/play/award-cover.js` gives the
  camera) under the cover's own title: the YouTube banner (the title inside the 1546 px strip every device shows),
  the itch banner (a 1920 x 317 strip of it), the picture behind itch's Run game button (960 x 540 exactly: itch
  does not scale it) and the YouTube thumbnail (the cover at 1280 x 720). Files in `docs/award/social/`.
- **The accounts and the itch page**: `docs/award/social.md` has each one's state, pictures and texts.
- Not done, the user's: TikTok's puzzle (then its picture and bio), Instagram's link (phone app only), the
  channel's phone verification (custom thumbnails), the trailer upload (326 MB), Submit.

## The pass of 2026-12-30 (the whole game, the best pictures)

The user, on the draft as it stood: the cover "is really low quality", and the texts "mention the most recent stuff
we did only ... address the game as a whole rather than the recent changes only ... take the best models and
pictures from the game ... make it perfect and exciting so the people judging the competition would want to go and
play my game." The videos stay as they are ("the videos are good tho, the reel and trailer").

**Why the cover looked soft.** The form previews the cover from a 480 x 270 copy stretched to about 1,060 px; the
stored file was 1920 x 1080. The public gallery's cards (about 321 x 180) use a 1280 px copy, and an entry page shows
a picture at 958 x 539 from the same 1280 px copy, under a strip of thumbnails 126 x 70. So a judge never sees more
than 1280 px, and what counts is how a picture reads small: bold, bright, one big subject. The old cover (the dark
island, a thin title) and most of the old gallery (wide dark-blue views, nine of seventeen from December) failed that.
(That was Claude's reading of the cover. The user wanted the island back and it went back the same evening: above.)

**What changed in the draft (Save draft only; read back after a reload).**
- Cover: the three heroes before the Frog God in the Frog King's Dream, "COBALT REVERIE" in the game's own title
  face with "Three heroes · 23 bosses · co-op in your browser" under it. Two more wait in `cover options/` (the
  Cyclops in the rainbow river; the party under the Vale's green dragon).
- Gallery: all 20 replaced again, in an order that walks the whole game (list under "Images").
- Texts: the overview, the idea, the workflow and the note rewritten for the whole game (11,358 characters with the
  unchanged AI text). The idea now tours the island and its portals, the three heroes and what all of them do (fly,
  swim, climb, sip), the 52 spells, the 23 bosses, the talk (about 1,800 written lines, ten quests, shops, charms,
  hired companions) and both stories with their ending. The workflow opens on the game's growth from 14 October,
  month by month. The note is a walk a judge can follow from the first step (bridge, Cyclops, the three heroes'
  tricks, then each portal by where it stands).
- A fact corrected: "a 55 m cathedral" is gone (the cathedral stands at 0.65 of its model, about 36 m).

**How the new pictures were taken.** In the built game (17.13) in a muted headless Chrome: the camera pinned, the
render scale locked at 2 (2560 x 1440, reduced to 1920 x 1080), the HUD absent (the WebGL canvas alone), mobs
calmed, the exposure raised for the night biomes, and for four staged shots one or two key lights added as a
photographer would (the same staging the trailer's co-op shot uses). The three heroes together are the host and two
co-op guests (`?mpbots=2&mode=coop`), their co-op rings hidden. Nothing in a picture is painted in afterwards except
the cover's title and the three name plates. The tools are scratch files, not in the repo.

**Build in Public, read again on the form's step 4.** One pool of $150,000 for everyone; when it is spent no new
post is taken and approved posts stop earning. A video earns by its views, counted until seven days after 24 January:
$40 once approved, $60 from 2,000 views, $75 from 10,000, $150 from 50,000, $250 from 100,000, $700 from 250,000,
$1,250 from 500,000, $2,000 from 1,000,000, $5,000 from 5,000,000; at most 10 posts and $50,000 a campaign. The reel
(32.2 s) is under the 40 s floor and cannot earn as it is; the ten clips (41.5 to 43.1 s) and the trailer (102.9 s)
can. The plan for posting is in `post-captions.md`.

## The pass of 2026-12-29 ("make my application perfect")

The user: "read the competition, study it and make my application perfect". What was read, and what it changed.

**The contest (official rules, last updated 17 Nov 2026, the track pages, the FAQ, the Build in Public terms).**
- 1,430 entries, 461 of them in Gaming, from 346 authors. Meshy's staff pick up to 10 finalists a track (25 to 29
  Jan), then at least two judges score each (1 to 14 Feb); winners about 17 Feb 2027. Entries close 24 Jan 2027 23:59
  UTC and can be edited until then.
- Gaming is scored Creativity 40% ("Does the game offer an experience we haven't seen yet?"), Craft 30%
  ("Playability, feel and stability ... one coherent, finished game"), AI Innovation 30% ("Do the AI-made 3D assets
  truly serve gameplay and world-building?"). Best Use of Meshy: Core Role 50%, Ingenuity 30%, Overall Quality 20%.
  Social numbers do not count.
- The entry must be original, with no third-party franchises, characters or brands; every tool declared; Gaming needs
  a public video link (YouTube, Vimeo or Bilibili) that shows the finished work. Meshy may ask for project files.
- The form's own hints: what it is = one or two sentences, what the work is and in what form it exists now; the idea
  = where it came from and what makes it yours; images = final shots, close-ups and work stages.

**The other entries (40 pages opened, 8 read in full; digest kept only in the session, its findings here).**
- Most are one-mechanic browser toys or mass submissions; perhaps 25 to 45 serious games for the 10 places. The
  strongest (a roguelite already on Steam, a browser car-combat game, a co-op horror shooter, a kaiju city-wrecker,
  a three.js action RPG of ten worlds with 145 Meshy models) give status and address in two sentences, one hook,
  itemised Meshy numbers with something a judge can check, an exact list of what is not AI, and a path for the
  judge. Their five texts total 3,000 to 7,000 characters; ours were 12,628, the longest page met.
- Ours on paper: on the edge of the ten, not inside. Strongest on AI Innovation and Best Use of Meshy (the most
  Meshy models of any entry that counts them, and the deepest use in play); weaker on Creativity as presented (it
  sold quantity); Craft unjudgeable without the video. No entry opened combines browser, online co-op, a large
  world, destruction and bosses.

**What changed in the draft (Save draft only; read back after a reload).**
- The five texts rewritten and cut from 12,628 to 9,277 characters: the overview is status, address and hook in 529;
  the idea drops the spell lists, the list of biomes and the story's ending; the workflow keeps the pipeline and six
  failures; the AI text opens on counted, dated numbers (227 model files, 66 rigged bodies, about 70 clips, 14 Oct to
  25 Dec) and says exactly what is Meshy, what is code and what is neither; the note is a judge's path.
- Left as it was, on purpose: the plain statement of where the look came from. The subjects do come from other
  people's AI-made pictures (single frames were the references for Meshy), the idea opens on it and a paragraph
  "What is mine" says what was built on them. Nothing in the entry claims those subjects as the user's own
  invention. Whether to say more (name the sources) is the user's call.
- Pictures: all 20 replaced with current frames in a new order, the last three now work stages (the asset in Meshy
  beside the same asset in the game). Six of the ten pairs' game sides replaced.
- Not changed: the cover (three options wait in `~/Movies/Cobalt Reverie trailer/cover options/`), the Meshy
  workflow text of step 3, the tools, the consent boxes, the video field (empty).

**What changed in the game: 17.13.** A cold first load, as a judge meets it, showed the whole HUD through the title
and the keys as one paragraph of 1,100 characters; and a refused pointer lock put up the page's red "Something went
wrong" box. Now the title and the pause screen show nothing of the HUD, the keys are twelve short rows that fit
itch's 960 x 540 embed, and a refused lock is caught (within 2 s of leaving the lock it keeps the pause screen).
Measured on the built game at 25 Mbit: the title is up in about 5 s with 4 MB down; the world streams in behind it
(about 100 MB by 40 s, about 300 MB for the island in all). The live
build, loaded cold from itch's own address after the push (build #2951829): the title within 2 s, twelve key rows,
no HUD under it, no error box, a clean console; itch sends the island compressed, about 200 MB, all of it down
within 10 s on a fast line.

**Build in Public (not judged; the pool is paid in the order posts are received).** Each video must be new, show the
finished entry, run 40 s or more, explain what is seen (voice or captions), carry #ZAxisAwards, the Meshy tag and a
paid-partnership label or #ad, and meet every requirement of one of three angles: show the work (the whole piece,
then three closer looks, each explained), show the making (start, three stages, the finished entry), or show how it
is done (the workflow, the tools named, three steps with real settings, and one problem met and how it was fixed).
Nine of the ten clips meet the first angle. Clip 8, the workflow clip, had no problem and fix: it has one now
("Problem: skin tore when a limb bent / fix: cut triangles stretched past 4x, smooth the weights", 43.1 s).

## The game the entry describes, build by build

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
- Cover: the main world (the island: the waterfall, the eye vortex, the gold tree, the spires, the sky's eyes) under
  "A SILENT KINGDOM BEYOND THE FOG / COBALT REVERIE" (`cover options/0-main-world (in the draft).png`, 1920 x 1080,
  the repo's `docs/award/cover-1920x1080.png`). For the morning of 2026-12-30 it was the three heroes before the
  Frog God; the user asked for the main world back. Options 1 to 3 wait beside it; the three of 2026-12-29 are in
  `old/2026-12-30/cover options/`.

## Step 2: Project details

### Video
https://www.youtube.com/watch?v=CQFA1411tOI (in the draft since 2026-12-30; the form takes up to five YouTube or
Bilibili links).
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

### Images (20 of 20)
In the draft since 2026-12-30, in this order (the form keeps the order of upload; files in
`~/Movies/Cobalt Reverie trailer/gallery/`, numbered as they stand in the form): 01 the three heroes, one panel each
with a name plate (Sir Aldric, Wren, Orlan); 02 Big Gerald; 03 Yung Lune on his throne between the moonsap falls; 04
the heroes before the Frog God; 05 the Cyclops in the rainbow river; 06 the party under the green dragon; 07 a house
lifted whole under the moon in sunglasses; 08 the eye vortex; 09 the Star Sea; 10 the Worldbreaker; 11 skeletons
bursting under the Stone Head; 12 Moonfall; 13 the Spider Chapel and Zenith's sun; 14 the typo wave burning; 15 the
Log Giant's mushroom house; 16 the mushroom ride over the Lune Quarter; 17 the skeleton king on his throne; then the
three work stages of 2026-12-29 (18 the tentacle, 19 the rigged zombie, 20 the village house). New on 2026-12-30:
01, 03, 04, 05, 06 (captured that day) and 07, 08, 11, 16, 17 (frames of the trailer's own takes). The set of
2026-12-29 is in `old/2026-12-30/gallery/`.
Uploads work since the user shared the folder with the session: `/add-dir ~/Movies/Cobalt Reverie trailer`, typed
with plain spaces as a message of its own (a backslash before a space is taken literally and fails). One file a call.
The cover has no file input until "Replace cover" is pressed; pressing it only clears the picture and shows the
drop zone, whose hidden input then takes the file.

### What it is (`zaxis-overview`, 569 / 4000)
Cobalt Reverie is a free open-world action RPG for 1 to 4 players online. Three heroes wake with no memory in a night kingdom that has lost its sound: 17 biomes, 23 bosses, 52 spells, a full story with an ending, and a world you can pull apart. Lift a whole house and throw it through a castle. Get seized by a giant octopus and thrown through a church. Lick the Frog King and wake in his dream. It is finished and live now in any desktop browser at artempr0.itch.io/cobalt-reverie, with nothing to install. Every 3D model in it, 220+ of them, was generated with Meshy.

### The idea (`zaxis-concept`, 3213 / 4000)
I wanted to walk inside the dreamlike AI art I kept scrolling past at night: navy skies, neon waterfalls pouring off floating rocks, giant glowing mushrooms, an eye-shaped vortex in the ground. Those pictures are beautiful but frozen. Cobalt Reverie is that look as a real place, at real scale, that you and your friends can explore, fight in and break apart.

The world: one island and the doors out of it. On the island, a rainbow eye vortex under a candle-lit bridge, a 9 m cyclops wading in the river, a talking Stone Head, a cathedral, a lantern village, a snowfield with a yeti. Through its portals: the Lune Quarter, where Yung Lune holds court between falls of purple moonsap among skeletons in gold grills; the Sunken City, a drowned street ruled by an octopus; the Dragon's Vale, whose green dragon wants a book; the Frog King's Dream, a rainbow fever under a column of eyes; a sea of lava; a quarter where the moon wears sunglasses; and the Glyph Gorge, drawn entirely in letters, where zombies called typos overwrite travellers into text.

What you do there:
• Play three heroes, swapped at a keypress. Sir Aldric the knight grabs a monster and swings it as a club. Wren the archer grows a giant mushroom under his feet and rides its stalk over the rooftops. Orlan the wizard lifts a whole house and throws it. All three fly, swim, climb, and stop to sip from their cups.
• Cast 52 spells: a black hole that swallows a house and spits it back out, a fire tornado, time frozen while you draw the line a cut will follow, a punch that cracks the view like glass, a moon pulled down from the sky.
• Break what you hit. Buildings fall into their own pieces and the rubble stays to be walked on. Monsters lose limbs and keep coming: a one-legged skeleton hops.
• Fight 23 bosses that use the world on you. Big Gerald the octopus seizes a player with one of eight tentacles and throws them through buildings; a friend can hit the arm to make him let go. A second cyclops climbs out of a grave. A chapel walks the snow on spider legs.
• Talk. About 1,800 written lines, and the townsfolk notice what you did ("You licked the frog. Your pupils are moons. I will sell you nothing tonight."). Ten quests with choices, shops, charms, companions for hire.

The story. The kingdom has lost its sound, and the heroes their past. A great Stone Head sends them after both. Nine bosses hold their memories, and each one won back plays as a flashback for the whole squad: Sir Aldric on a throne he once owned, Wren as a tadpole beside the Frog King, Orlan painting a face on the moon. Beat the Hollow King and the sound returns: a concert, fireworks, credits, then New Game+.

Together or alone: up to 4 friends join with a 5-letter code and play the whole story in co-op, or fight each other in four arenas.

What is mine. The pictures gave me the mood and the subjects: single frames were my references for Meshy. What I built on them is the game: the story, the rules of play, the layout of 17 biomes (each with one mood, one sky, one palette), and three rules I held to: real-world scale (a house is 6 m tall, the cyclops 9 m), something new every 40-50 m at walking pace, and no gore (limbs pop off in a gold puff).

### How you made it (`zaxis-workflow`, 2938 / 4000)
First commit 14 Oct 2026; 580+ commits since, and a public build on itch.io after every playtest, up to v17.13 (29 Dec 2026). It grew in the open:
• Mid October: an island to climb, glide and swim across, the first hundred Meshy models, the first bosses, quests, trade and hired companions.
• Late October: the Lune Quarter, the Sunken City and the Dragon's Vale; music for each biome; loot, charms and saving.
• November: the ending; then destruction, the spell bars and the black hole; then online co-op, PvP and the memory story.
• December: the Glyph Gorge, the Star Sea, Goblin Hollow, the Bone Quarter and the last spells.

How each thing is made:
1. Pictures to a map. I broke night-fantasy reference images into subjects and moods and gave each mood its own biome.
2. Meshy for every 3D model. Image-to-3D from a frame cropped onto a plain background; Text-to-3D where no clean frame existed. I looked at every draft before texturing and threw away the broken ones (melted hands, fused legs). Then texture, and Remesh to about 30k triangles for the web.
3. Rig and animate in Meshy. Humanoids take the biped auto-rig and animation presets. All Meshy bipeds share one skeleton, so a preset added once is cut to a small clip file any body can play. Creatures that cannot take a biped rig move by code.
4. Into the engine: custom TypeScript and Three.js, with peer-to-peer online play over WebRTC. I directed it; Claude Code, an AI coding agent, wrote the code. Each model gets its real-world size, a collision grid baked from its own mesh, and chunks for destruction.

What went wrong and how I fixed it:
• Torn skin. Rigged monsters tore into sheets when a limb bent. A survey plays every clip and lists triangles stretched past 4x; tools cut them and smooth the weights. Every mob is now under about 5% stretched surface.
• Destruction that broke too much. Meshes are sliced into chunks with a support graph, so a hit knocks out only what it touches and only unsupported pieces fall.
• Two players, two worlds. My first co-op playtest found 24 things one player saw and the other did not (a boss on one screen only, loot that stayed after a friend took it). Each became a test and a fix, checked in real two-browser sessions.
• A model with no foot. The Cyclops came out of Meshy with one leg ending in an open tube. I kept the model: my mesh tools close the good foot's sole and mirror that leg onto the other side on its own bones.
• A cup that fits a hand. Each hero's fingers are solved joint by joint onto the cup, and a sip brings the rim to where the lips were measured.
• Weight. 220+ models in one browser tab needed LOD, culling, a light budget, lazy loading and a quality setting that steps down on slow laptops.

Every change is covered by 2,700+ automated tests and replayed by a bot in a headless browser before it ships. Then a playtest round: 10 to 30 notes from me, my brother or a friend, a new build, and again.

### What AI made possible (`zaxis-aiInTheWork`, 2299 / 4000)
Every 3D model in the game was generated with Meshy: 227 model files in today's build (the heroes, every monster and boss, every NPC, castles, houses, bridges, statues, trees, mushrooms, cups and coins), added to the game between 14 October and 25 December 2026. 66 of them are bodies rigged in Meshy, playing about 70 different animation clips from its presets. Nothing was modelled by hand.

Exactly what is what:
• Meshy: every model, its texture, the Remesh to web size, the biped rigs and the animation presets. Meshy Agent drew the concept sheets for the text-world zombies and their victims and built the bodies from them.
• Code, not Meshy: terrain, water, sky, vortexes, fog, fire and spell effects, the letter shader, and the motion of creatures that cannot take a biped rig.
• Claude Code, an AI coding agent, wrote the engine's code under my direction and ran the tests.
• Neither: music and sound are CC0/CC-BY recordings (no AI audio, no commercial music); voices are macOS text-to-speech processed with ffmpeg.

Where the generated meshes become play, not decoration:
• Destruction runs on the real mesh. The engine slices each Meshy building into chunks, so when you throw a knight through a house, the hole is in the exact model you see.
• Collision comes from the mesh. You can run up the moon-snail's shell or stand on a broken tower, because the walkable surface is baked from the generated geometry.
• A model as a living limb. One Meshy tentacle, copied 8 times and given bones in code, is Big Gerald's arms: each reaches for a player, lifts, swings and throws them.
• One body, a horde. One rigged zombie's presets, cut into clip files that any Meshy biped can borrow, drive forty typos and the travellers they overwrite.

What it changed. I am one person. A world of this size (17 biomes, three playable heroes, 23 bosses) would take a team of 3D artists years. With Meshy a new subject went from a reference frame to an animated model standing in the game in under an hour. When a playtest said "this boss needs tentacles that grab you", the answer was a day, not months.

What still took a person: choosing every subject, the story, the layout of the world, real-world sizes, the look of each biome, the feel of combat, and hundreds of playtest calls about what felt wrong.

### Anything else (`zaxis-creatorsNote`, 2339 / 4000)
For judges, the shortest way in:

1. Open artempr0.itch.io/cobalt-reverie in Chrome, Edge or Firefox on a desktop or laptop with a mouse, and click the title. Nothing to install, no account. The title is up within seconds and the world streams in behind it, so for the first minute or two things may pop in. Quality starts on Auto and steps down by itself; on an older laptop click QUALITY on the title until it says LOW.
2. The whole story can be played alone. Friends are optional: Play With Friends on the title, Host a Room, send the 5-letter code or link (up to 4 players, co-op or PvP).

The first five minutes:
• Walk straight ahead. The flagstone road leads to a wooden bridge over the rainbow eye vortex, and the Cyclops stands in the river to your right.
• F3 for Orlan. Hold right click on the black hole spell, aim at a house, release: it is swallowed and blasted back out.
• F2 for Wren. Hold Space and run: a giant mushroom grows under him and its stalk follows his path over the rooftops.
• F1 for Sir Aldric. Press G on a skeleton, swing him into his friends, then throw him through a house.

Then further out:
• The lantern arch at the end of the village street, a few steps from where you start, is the road to the Dragon's Vale.
• Past the bridge, to the west: the whirlpool in the lily pond goes down to the Sunken City and Big Gerald. Beyond it the Frog King sits in his hollow, and the swirling portal by the face tree leads to the Lune Quarter, where Yung Lune holds court.
• North over the causeway, the great Stone Head starts the story.
• Press F at the island castle's door, walk to the throne and ask Sir Bonesworth for it.
• The green vortex in the dead wood at the north of the island leads to the Glyph Gorge. Press F at the church door there and three waves of text zombies (5, 15, then 40) pour down the road. Set one on fire and it spreads.

Keys (the title and the pause screen list them): WASD move, Space jump and again to fly, left click attack, 1-0 pick a spell, hold right click to aim it and release to cast.

Credits: game direction, story and design by me (Artem Prokhorov). Engine code written with Claude Code. Every 3D model generated with Meshy. Music: 19 CC0/CC-BY tracks (HoliznaCC0, Tsorthan Grove, RandomMind, Cethiel and others); sound effects: CC0 (Kenney and Freesound CC0 recordings).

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
Up to 10 posts; each approved video earns $40 and more by its views (the steps are in the pass of 2026-12-30
above), paid through PayPal only, from one pool that closes when it is spent. Nothing is posted yet. The ten vertical
clips (41.5 to 43.1 s, captions on every part) are in `~/Movies/Cobalt Reverie trailer/build in public/`, and their
post texts and the posting plan in `docs/award/post-captions.md` (copies, `POST CAPTIONS.txt` and `POSTING PLAN.txt`,
sit in the folder). Every post carries #ZAxisAwards, the Meshy tag for its platform (@MeshyAI on TikTok, YouTube and
X; @meshy.ai on Instagram; @Meshy on Facebook), the paid-partnership label or #ad, and the game link, and stays
public and unedited until 31 January 2027. The user posts them, connects each platform once and PayPal on Meshy's
"My works" page, and pastes the links into this step.

## What only the user can do
1. Done on 2026-12-30: the trailer is on YouTube and its link is in step 2. Left: tick the three declarations at
   the foot of the review step (see "Late on 2026-12-30") and press Submit.
2. Read the five texts on the review step and say what to word differently. The one point that needs the user's own
   judgement: how the idea speaks of the pictures the look came from.
3. Look at the cover on step 1 (the main world again, by the user's word of 2026-12-30).
4. Decide the two consent boxes on step 3 (both are ticked in the draft).
5. Post the Build in Public clips and paste their links (optional; the pool is paid in the order received).
6. Press Submit. The entry stays editable until 24 January 2027.
7. The billing banner on meshy.ai (a failed renewal payment) is the user's alone.

## Facts (recompute before updating the draft)
On 2026-12-30 (main at 17.13, no game change): 581 commits on main; 109 model files committed by 15 Oct and 168 by 20
Oct; about 1,830 dialogue lines in four books (`src/data/dialogue/`); ten quests; ten memories, nine held by bosses;
four arenas; the ending (`src/game/Ending.ts`): the Hollow King dead, the sound back, the concert, fireworks, credits,
New Game+. The cathedral stands at 0.65 of its model, so no text gives its height.
On 2026-12-29 (main at 17.13): the same 52 spells, 246 registry entries, 16 realms and the island, 53 enemy kinds, 23
bosses; 248 GLB files in `public/models`, 227 of them with a mesh (21 hold only clips), 66 rigged bodies, 70
different clip names, 4.5 million triangles, 318 MB; the first models committed 14 Oct 2026, the last bodies 25 Dec
(a clip file on 28 Dec); 580 commits on main; 2,770 tests in 245 files, all passing; 19 music tracks.
From `SPELLS`, `MODELS`, `REALMS` and `ENEMY_DEFS` on the evening of 2026-12-28 (main at 17.12): 52 spells (18 + 17 + 17), plus a
skill and a burst per hero and Cleave; 246 registry entries over 226 model files (so "220+ models"); 16 realms and the
island (17 biomes); 53 enemy kinds (the five typo kinds, the Magma Troll and the Lava Blob among them), 23 of them
bosses; 573 commits on main; 2,764 tests in 244 files, all passing; 19 music tracks.
(Earlier that day, main at 17.11: 569 commits, 2,746 tests.)
(Earlier on 2026-12-28, main at 17.9: 563 commits, 2,735 tests.)
(On 2026-12-25, main at 17.3: 245 entries, 51 enemy kinds, 523 commits, 2,531 tests in 234 files.)
