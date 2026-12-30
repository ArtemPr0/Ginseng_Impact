# The accounts and the itch page (set up 2026-12-30)

The user opened a YouTube channel, an Instagram account and a TikTok account for the game and asked for them to be
formatted and made ready for the posts. This is each one's state, its pictures and its texts. A copy for the user
sits at `~/Movies/Cobalt Reverie trailer/social/PROFILE TEXTS.txt`, beside the picture files (also in
`docs/award/social/`).

One picture on every account (`avatar-1000.jpg`: Orlan the wizard, a crop of the three-heroes take). The banners and
the itch page use the main world, the island view of the entry's cover, under "A SILENT KINGDOM BEYOND THE FOG /
COBALT REVERIE": the user's choice ("the previous image we had of the main world ... use it for banners too"), in
place of the Frog King's Dream that Claude had first put there.

## YouTube: @ArtemCobaltReverie (channel UCzXqPdyqIvV68fKo2zV3Kyw)

Done and live (checked on the public channel page).
- Picture `avatar-1000.jpg`; banner `youtube-banner-2560x1440.jpg` (title 1342 px wide, inside the 1546 px strip
  that every device shows).
- Link: "Play Cobalt Reverie free" to the itch page (a link title takes 30 characters at most).
- Description:

  > Cobalt Reverie is a free open-world action RPG you play in your browser, alone or with up to three friends online.
  >
  > Three heroes wake with no memory in a night kingdom that has lost its sound. 17 biomes, 23 bosses, 52 spells, a full story with an ending, and a world you can pull apart. Lift a whole house and throw it through a castle. Get seized by a giant octopus and thrown through a church. Lick the Frog King and wake in his dream.
  >
  > Play free, nothing to install: https://artempr0.itch.io/cobalt-reverie
  >
  > Made by one developer in eleven weeks with Three.js, Claude Code and Meshy. Every 3D model in the game, 220+ of them, was generated with Meshy. An entry in Meshy's Z-Axis Awards (Gaming). #ZAxisAwards

- Channel keywords: cobalt reverie, browser game, free browser game, co-op rpg, action rpg, open world, indie game,
  three.js, webgl, meshy, z-axis awards.
- Upload defaults: tags (cobalt reverie, browser game, free game, co-op rpg, action rpg, indie game, gamedev,
  three.js, meshy, z-axis awards), category Gaming, video language English.
- Left as the user set them: the name "Artem (Cobalt Reverie)" and the handle. Left empty: contact e-mail, country.
- The user's: phone verification (Settings > Channel > Feature eligibility showed "Intermediate features:
  Eligible", not enabled), which custom thumbnails need; and the trailer upload itself (326 MB).

## Instagram: @cobalt.reverie

Picture and bio done and live (checked on the profile page).
- Picture `avatar-1000.jpg`.
- Bio (148 of 150): "Free co-op action RPG in your browser / 3 heroes · 23 bosses · 52 spells / Every 3D model made
  with @meshy.ai / Play free: artempr0.itch.io/cobalt-reverie".
- The user's, in the phone app: the profile link (the website says links can only be changed in the app) and the
  name. Creator account or not: the user's call.

## TikTok: @cobalt.reverie (name "Cobalt Reverie")

Not set. The site put a slider puzzle over the profile on every visit, and that is the user's to solve.
- Picture `avatar-1000.jpg`; bio (65 of 80): "Free co-op RPG in your browser. 23 bosses, 52 spells. Play free ↓".
- A website field needs a Business account or 1,000 followers; until then the address goes in a pinned comment.

## itch.io: artempr0.itch.io/cobalt-reverie (project 5236850)

Done and live (checked on the public page: five screenshots loaded, the banner, the Run game button on its picture).
- Theme: BG `#05081a`, BG 2 `#0b1030`, text `#e6eaff`, link `#8f7bff`, screenshots in the sidebar (they were
  "Auto (hidden)").
- Banner `itch-banner-1920x317.jpg`; embed background `itch-embed-960x540.jpg` (it is drawn unscaled: exactly
  960 x 540); cover `docs/award/cover-630x500.png` (the main world, as before).
- Screenshots, in order: gallery 01 three heroes, 02 Big Gerald, 05 the Cyclops, 06 the green dragon, 07 a house
  lifted. One of the five they replaced showed rings under the heroes.
- Untouched: the page's text and the game upload (17.13). Empty: "Gameplay video or trailer".

## How it was done (for the next time)

- The pictures must sit in a folder shared with the session (`~/Movies/Cobalt Reverie trailer/`).
- YouTube Studio > Customisation > Profile has three hidden file inputs (banner, picture, watermark); a banner
  upload opens a crop dialog, then Publish.
- itch builds its file inputs on the click, outside `<body>`. Patch `HTMLInputElement.prototype.click` (and
  `showPicker`) in the page to catch a file input instead of opening the picker, append it to `document.body`, and
  upload to it. The patch is lost on each navigation. "Replace Cover Image" shows only on hover: click it from script.
- Instagram's web profile editor takes the picture and the bio; not the link.
- Meshy's cover: "Заменить обложку" clears it and shows a drop zone with one file input; then "Сохранить черновик".
