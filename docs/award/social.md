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
- Verified by phone by the user on 2026-12-30 (custom thumbnails need it). The trailer went up the same day
  (https://youtu.be/CQFA1411tOI): the user dragged the 326 MB file in, the rest was filled in for them.
- Description links become clickable only after YouTube's "one-off verification" (the user's, optional).

## Instagram: @cobalt.reverie

Picture and bio done and live (checked on the profile page).
- Picture `avatar-1000.jpg`.
- Bio (148 of 150): "Free co-op action RPG in your browser / 3 heroes · 23 bosses · 52 spells / Every 3D model made
  with @meshy.ai / Play free: artempr0.itch.io/cobalt-reverie".
- The user's, in the phone app: the profile link (the website says links can only be changed in the app) and the
  name. Creator account or not: the user's call.

## TikTok: @cobalt.reverie (name "Cobalt Reverie")

Done and live on 2026-12-30, once the user had solved the slider puzzle the site puts over "Edit profile".
- Picture `avatar-1000.jpg`; bio (77 of 80): "Free co-op browser RPG. 23 bosses, 52 spells.
  artempr0.itch.io/cobalt-reverie". The address is in the text: a website field needs a Business account or 1,000
  followers. It also goes in a pinned comment under each video.
- The profile page shows a change one save late (a minute or two): a save that seems lost has usually landed.
  Reload before saving again, or a second save overwrites the first.

## itch.io: artempr0.itch.io/cobalt-reverie (project 5236850)

Done and live (checked on the public page: five screenshots loaded, the banner, the Run game button on its picture).
- Theme: BG `#05081a`, BG 2 `#0b1030`, text `#e6eaff`, link `#8f7bff`, screenshots in the sidebar (they were
  "Auto (hidden)").
- Banner `itch-banner-1920x317.jpg`; embed background `itch-embed-960x540.jpg` (it is drawn unscaled: exactly
  960 x 540); cover `docs/award/cover-630x500.png` (the main world, as before).
- Screenshots, in order: gallery 01 three heroes, 02 Big Gerald, 05 the Cyclops, 06 the green dragon, 07 a house
  lifted. One of the five they replaced showed rings under the heroes.
- "Gameplay video or trailer": the YouTube trailer, shown above the screenshots (2026-12-30).
- Untouched: the page's text and the game upload (17.13). "Release status" still reads "In development".

## The accounts on Meshy ("Мои работы", for Build in Public)

Connecting is not a sign-in. "+ Подключиться" asks for the handle, shows a six-character code (the same code each
time for that account), the code goes anywhere in the bio or channel description, and "Проверить сейчас" reads
the public page. After it passes the code can come out.

- Instagram: connected by the user on 2026-12-30. Their code had replaced the bio's second line; the line was put
  back afterwards.
- TikTok: connected on 2026-12-30 (the user had put the code in the bio; the check passed at the next press). The
  code line was taken out afterwards, once the user had cleared TikTok's puzzle; the public page shows the clean bio.
- YouTube: connected on 2026-12-30 at 08:18 ("YouTube Подключено ArtemCobaltReverie", 3 of 5 platforms). Through
  the night Meshy's check (`.../zaxis/account/social-accounts/verify`, body `{"platform":"YouTube"}`) had answered
  503 `{"code":"InternalError"}` every time (six tries over an hour; a one-line description holding only a sentence
  and the code failed the same way, so the description was never the cause). The 08:17 retry answered 200
  "Your account has been verified." at the first press. The code ` 7Y0F1X` was then taken out of the end of the
  channel description (Customisation > Profile > Description: select just those characters, Backspace, click away
  from the hashtag suggestion, Publish; "Changes published"). The same fault had Meshy's `.../zaxis/videos/validate`
  answer 503 `upstream_unavailable` ("The video platform did not answer") for any YouTube link, a well-known public
  video included, so the entry's Submit was refused three times (02:50, 03:00, 05:07; see `entry.md`).
- PayPal: added by the user and shown as "Проверено" (2026-12-30, 02:40).

## The first posts (2026-12-30, about 03:00)

The user dragged `00-reel.mp4` into YouTube Studio and TikTok Studio (a file of 100 MB is over the 10 MB a tool
upload may carry); the rest was done in the page.

- YouTube: title and description typed, "not made for kids", paid promotion "No" (the reel is not a paid post; the
  ten clips get "Yes"), AI use "No" (YouTube lists four cases: a real person, real footage, a realistic scene, AI
  music; none applies to game footage with CC0 music), Public. It is a Short: `youtube.com/shorts/j1J8lH5qMRg`.
- TikTok: the caption editor is Draft.js. A mention or hashtag is only a real one when picked from the list that
  opens while typing (type it without a trailing space, wait about 3 s, click the first row); typed with a space it
  stays plain text. `#browsergame` has no row. The default cover was the black first frame: "Edit cover", drag the
  frame marker along the strip (the reel uses the main-world title at 0:03), "Save". After "Post" the row reads
  "Content under review" and "Private" for a minute, then "Public". Link:
  `tiktok.com/@cobalt.reverie/video/7724926176250318102`.
- TikTok Studio's upload page then offers "A video you were editing wasn't saved": its "Discard" asks to discard
  "permanently"; "Not now" was chosen and the notice left alone.
- Instagram: "Создать" in the left bar opens "Создание публикации" with a drop area. After the user's drag: the
  crop button (bottom left) > "9:16", "Далее"; the cover strip under "Фото обложки" moves by the distance dragged,
  in coarse steps (a few pixels is a second), and the first frame is black: the reel's cover is the Worldbreaker
  shot under the pink sky (the title frame could not be reached; a cover file can go into the hidden file input
  beside "Выбрать на компьютере"); "Далее"; the caption is plain text (@meshy.ai and the hashtags need no picking);
  the Facebook switch under "Где поделиться" stays off; "Поделиться" takes about 40 s for 100 MB. Link:
  `instagram.com/cobalt.reverie/reel/DhjpxfsKJD9/`.

## The ten clips on YouTube (2026-12-30, about 03:30)

The user dragged all ten onto the upload box. Eight uploaded (01 to 08 in posting order); `09-bip-10-story` and
`10-bip-08-meshy-workflow` were refused with "Daily upload limit reached" (the trailer and the reel were the day's
first two; a new channel takes about ten a day), so they wait a day.

- Each of the eight: title = the caption's hook plus `@MeshyAI #ZAxisAwards #ad`; description = the caption from
  `post-captions.md`; not made for kids; "Yes, my video includes paid promotion"; AI use "No"; saved Private. Their
  dates are set once the entry is submitted.
- Driving the dialog: Content > Shorts lists the drafts; "Edit draft" opens the same dialog as an upload. Focus a
  `#textbox` from the page, select its contents, then type with the keyboard; the radios take a scripted click
  (`tp-yt-paper-radio-button[name=...]`, names `VIDEO_MADE_FOR_KIDS_NOT_MFK`, `VIDEO_PAID_PRODUCT_PLACEMENT_NOTIFY`,
  `VIDEO_HAS_ALTERED_CONTENT_NO`, `PRIVATE`), `#toggle-button` shows the advanced part, `#next-button` three times,
  and "Save" wants a real click. About one tool round a clip.

## The eight clips get their dates (2026-12-30, about 08:35)

Once the entry was submitted (`entry.md`), the eight private clips were set to go public by themselves, two a day
at 13:00 and 19:00 UK time (the channel's "Local Time", GMT+0000), in the posting order of `post-captions.md`:

| When (UK) | Clip | Video id |
|---|---|---|
| 30 Dec 13:00 | 01 everything breaks | `166I6mbjsi8` |
| 30 Dec 19:00 | 02 octopus boss | `b2YrMy7Yq6U` |
| 31 Dec 13:00 | 03 typos (bip-07) | `zhULHnqcEEI` |
| 31 Dec 19:00 | 04 mushroom walk (bip-05) | `VYFolDa33YA` |
| 1 Jan 13:00 | 05 three heroes (bip-09) | `RLR2lS8ED9k` |
| 1 Jan 19:00 | 06 endless halls (bip-06) | `hZ-l0xknuBw` |
| 2 Jan 13:00 | 07 online co-op (bip-03) | `jxX75jS84DA` |
| 2 Jan 19:00 | 08 skeletons (bip-04) | `lvP2YtMFgxg` |

Content > Shorts lists all eight as "Scheduled" with these dates. Clips 09 and 10 still have to be dragged in again
(the daily upload limit); they are meant for 3 Jan, 13:00 and 19:00. No clip is on TikTok or Instagram yet, and no
link is submitted on the entry's step 4 yet: which platform's link to submit for each clip (TikTok's by the plan,
or YouTube's now that YouTube is connected and needs no drag) was put to the user.

Driving the scheduler: open `studio.youtube.com/video/<id>/edit`; scroll `ytcp-video-metadata-visibility` to the
middle and click its `#select-button`; a real click on the "Schedule" row opens it; click the date box, triple-click
the "Enter date" field at the top of the calendar, type `31 Dec 2026`, Return (the calendar closes); for the time,
click the field ONCE (the list of quarter hours opens), Cmd+A, type `19:00`, Return. A triple-click on the time field
sometimes leaves it at 00:00, so read the field back (`ytcp-video-visibility-select input`) before "Done"; then
"Done" and the page's "Save" ("Changes saved", the card says "Scheduled").

## Clip 01 on TikTok, the first numbers, and Meshy's last check (2026-12-30, about 16:30)

The user dragged `01-bip-01-everything-breaks.mp4` into TikTok Studio and said "do the rest".

- TikTok, clip 01: the caption typed, the Meshy mention and the four hashtags each picked from the list (the editor
  marks all five with the class `mention`; the mention reads `@meshy.ai`); the link moved in front of the tags, as
  on the reel, with a dash where the caption has a full stop; cover = the "EVERYTHING BREAKS" frame at 0:03 (drag
  the strip's marker about 30 px); "Show more" > "Disclose post content" on > "Branded content" (the preview then
  carries "Paid partnership"; under it: "By posting, you agree to our Branded Content Policy and Music Usage
  Confirmation"); "AI-generated content" left off, as on YouTube; Now, Everyone, Post. Under review for about two
  minutes, then Public: `tiktok.com/@cobalt.reverie/video/7725135266243038486`.
- The first numbers, read at 16:40: clip 01 on YouTube (public since 13:00, as scheduled) 366 views and 2
  comments; the reel after about 13.5 hours: YouTube 247, Instagram 93, TikTok 0 (TikTok Studio's Posts list; the
  profile page put up the slider puzzle, left alone). By the plan's own rule ("another platform's if after a few
  hours it is plainly ahead") the link to submit is YouTube's.
- Step 4 of the entry: the link field takes `https://www.youtube.com/shorts/166I6mbjsi8`; "Отправить публикацию"
  then opens a dialog, "Последняя проверка", naming the platform and the link, with two unticked boxes and its own
  "Отправить публикацию": (a) the engagement under the post is organic, and the reward may be taken back if it was
  bought, made by bots or otherwise artificial; (b) within 14 days after the results a valid PayPal account in the
  entrant's own name and any other details will be given, and rewards not claimed by then are cancelled. They are
  the user's declarations: not ticked, the dialog left open, the user asked. No link is submitted yet.
- What follows for the plan: one paid link a clip and it is YouTube's, so the TikTok and Instagram copies of the
  ten clips earn nothing more from Meshy; they are optional (reach only).

## The first link handed in, and who ticks the boxes (2026-12-30, about 18:00)

- The user ticked both boxes in the open "Последняя проверка" dialog and pressed its send button themselves.
  Step 4's list "ВАШИ ПУБЛИКАЦИИ" now has one row: id 1160795, the clip 01 title, YouTube / ArtemCobaltReverie,
  Cobalt Reverie PJ-243, published Dec 30 13:00 UTC, sent Dec 30 17:42 UTC, status "Идет проверка", every money
  column a dash. The row has a button "Убрать" (remove): never press it.
- The user's words the same evening: "you need to tick all the boxes for me from now on and make sure every
  video we post goes to competition". Read as a standing instruction for this campaign: for each clip, type its
  YouTube link, tick the same two statements (organic views; PayPal in the entrant's own name within 14 days) and
  send. Limit I keep: only those two statements. If the dialog ever shows other text, stop and show the user.
- Seven session one-shots are set for six minutes after each publish time (02: 30 Dec 19:06, 03 and 04: 31 Dec,
  05 and 06: 1 Jan, 07 and 08: 2 Jan). They live only in the open session and fire only while it is idle; each
  also hands in any earlier public clip that is missing from the list.
- Step 4 read again for the user's question "does tik tok and instagram not count?": the link field accepts
  "TikTok · Instagram · YouTube · X · Facebook / Bilibili · Xiaohongshu · Douyin". The limit is "Максимум отправок
  10" for the campaign, so ten links in all, not ten a platform. Ten clips, ten places: one link a clip, and it
  is the copy with the most views (YouTube's). The TikTok and Instagram copies cannot earn on top; the user was
  told they need not drag anything there any more.
- Numbers at 18:00: clip 01 on YouTube 431 views and 2 comments (5 hours), the reel 267 on YouTube.
- Clips 09 and 10 still need the user's drag onto YouTube (refused on the 30th by the daily upload limit). The
  upload dialog is left open in the YouTube Studio tab (`.../videos/upload?d=ud` opens it directly). The TikTok
  and Instagram tabs were closed.

## Clip 02's link (2026-12-30, 19:07)

- The 19:06 one-shot fired. YouTube's Shorts list: `b2YrMy7Yq6U` Public, "30 Dec 2026 Published" (the 19:00
  schedule worked); clip 01 at 500 views, the reel at 286.
- Step 4: link typed, "Отправить публикацию", the dialog showed the same two statements and the right link; both
  ticked (the box centres were at (570,343) and (570,450), the dialog's send button at (865,585); a JS guard
  checked two boxes `aria-checked=true`, the link's id in the text and the button enabled before the press).
  Meshy: "Отправлено! Ваша публикация прошла все автоматические проверки. Мы завершим модерацию и сообщим вам,
  как только она будет одобрена." Row 1160816 "How I built an octopus boss that grabs y...", published Dec 30
  19:00 UTC, sent 19:07 UTC, "Идет проверка". Two rows now; 2 of 10 places used.
- The user dragged 09 and 10 onto YouTube again about 19:00: both "Daily upload limit reached" again. The upload
  dialog is open again for the morning of the 31st.

## The song clips (2026-12-31, about 01:25 to 04:45)

- The user's request: they post the song videos themselves from the phone and add the sound in the app (TikTok,
  Instagram, YouTube Shorts all offer it); I make the clips and put them on the Mac. "Like 9" asked; twelve made, so
  the weakest can be skipped.
- Where: `~/Movies/Cobalt Reverie trailer/for the song (no music)/`: `00-reel-no-music.mp4` (the 32 s reel, silent)
  and `01-the-eye.mp4` … `12-old-gods.mp4`.
- The shape, measured from the four reference reels the user sent: 16.0 s, portrait, four tableaux of exactly 4.0 s,
  hard cuts at 4, 8 and 12 s, a fade in over 0.5 s and out over 0.7 s, a near-still camera on one centred subject, no
  text. The reels' low-resolution dither is not copied (the PS1 look was rejected for the game). Each file: 1080x1920,
  60 fps, H.264, one video stream and no audio stream, video range, BT.709.
- What each shows: 01 the eye (eye vortex and bridge, the Cyclops, the falling islands, the blood eye); 02 moonsap
  court (castle, carriage, the skeleton wizard and the floating cups, the throne); 03 snow quarter (spider house,
  plague doctor, the monk at the portal, the dragon under the ringed planet); 04 frog dream (checkerboard avenue,
  floating island, rainbow wizard, the frog); 05 sunken city (lantern street, giant skull, the guard, the crowned
  octopus before the cathedral); 06 alley of graves (the alley, the witch, a skeleton, the tower on the crag); 07 bone
  quarter (the moon in sunglasses, the lowrider, Slim, the boss); 08 star sea (tower, star wizard, lava blob, ghost
  galleon); 09 eclipse (spire, standard-bearer, log giant, the red-eyed head); 10 giants (Hollow King, yeti, colossus,
  wyrm); 11 dragon's vale (village, crowned stone head, floating castle, the dragon); 12 old gods (face tree, the eye
  pond, the world tree, the caged face-moon hall).
- The rules for these posts: they never go to Meshy and never carry #ad, #ZAxisAwards, a Meshy tag or a paid label
  (a commercial song has no place in a contest clip); the song is never baked into a file by me.
- To make them again: `VERTICAL=1 PORT=<preview> bash scripts/video/batch.sh <work> <m… shots>`, then
  `python3 scripts/video/song.py <work>/raw-v <out> [clip…]`. The takes are in
  `~/Movies/Cobalt Reverie trailer/work-song/raw-v/` (about 5 GB; safe to delete once the clips are posted).
- What went wrong on the way: a mob on its beat turned its back mid-take and stood somewhere else in every take
  (`who.put` stands it on a mark, `p.hold` stops it there); the wide cuts' vignette took a quarter of the light on a
  portrait frame (PI/7.5 here); one take of the face tree had a shadow sweep across the face for two seconds (taken
  again); the demon read as murk at any distance and was dropped for the log giant.

## Clip 03's link (2026-12-31, 13:06)

- The 13:06 one-shot fired. YouTube's Shorts list: `zhULHnqcEEI` Public, "31 Dec 2026 Published" (the 13:00
  schedule worked); 04 to 08 still "Scheduled", 09 and 10 still not uploaded.
- Step 4: link typed (read back, 42 characters), "Отправить публикацию", the dialog showed the same two statements
  and the right link; both ticked (same places: boxes at (570,343) and (570,450), the dialog's send button at
  (864,585); here the boxes are `input[type=checkbox]` inside the dialog, read as `checked`, and the send button is
  disabled until both are). Meshy: "Отправлено! Ваша публикация прошла все автоматические проверки." Row 1160975
  "I turned part of my game into TEXT...", published Dec 31 13:00 UTC, sent 13:06 UTC, "Идет проверка".
- Three rows now, all "Идет проверка"; 3 of 10 places used. Meshy's own view column: 1160795 (clip 01) 492,
  1160816 (clip 02) 7, the new row none yet.
- The YouTube tab is back on the upload dialog (`.../videos/upload?d=ud`) for the user's drag of 09 and 10.

## Clips 09 and 10 on YouTube (2026-12-31, about 14:40 to 16:20)

- 14:40: the user said 9 and 10 were uploaded. The list showed two new drafts, "09 eclipse" and "10 giants": two of
  the silent song clips from `for the song (no music)/`, not the contest clips. Both sets are numbered 01 up, so
  "9 and 10" meant either; the song folder was also the Finder window left open. Next time a second set of files
  gets a different kind of name. The two drafts (`dw07jXhgRR8`, `m_K8SqtN12c`; which is which was not read) are
  private and wait for the user's word to be deleted. The user said "yes delete those 2 drafts from youtube"
  at 16:40: both rows ticked, More actions > Delete forever, YouTube's own box ("2 videos are about to be
  deleted", one tick) confirmed; the list is back to eleven rows (ten clips and the reel).
- The user could not find the YouTube tab (it sits in the session's tab group). `open -a "Google Chrome" <the
  upload URL>` puts the upload box in front in a new tab of their own window, and `open -R` on the two files shows
  them in Finder. A tab opened that way is outside the session's group: the drop lands there, and the drafts are
  then driven from the session's own tab ("Edit draft" in Content > Shorts).
- About 16:00 the user dragged the right two; YouTube took both this time (no daily limit). Filled in as the
  other eight (title = hook plus `@MeshyAI #ZAxisAwards #ad`, description = the caption from `post-captions.md`,
  not made for kids, "Yes, my video includes paid promotion", altered content "No", saved Private), then dated
  through `studio.youtube.com/video/<id>/edit` with the steps above (the same coordinates worked for both).

| When (UK) | Clip | Video id |
|---|---|---|
| 3 Jan 13:00 | 09 the story (bip-10) | `hIGVsEcAWXQ` |
| 3 Jan 19:00 | 10 Meshy workflow (bip-08) | `uxUPuHvK2Rk` |

- Read back from the list's own data (`ytcp-video-row`'s `.video.scheduledPublishingDetails`, the time in seconds):
  04 2026-12-31 19:00, 05 and 06 on 1 Jan 13:00 and 19:00, 07 and 08 on 2 Jan, 09 2027-01-03 13:00, 10 19:00 (UTC,
  which is UK time in winter). Views at 16:15: clip 01 560, clip 02 79, clip 03 104 after three hours, the reel 395.
- Two more one-shots hand the links to Meshy: 3 Jan 13:06 (09) and 19:06 (10). With those, all ten places are used.
- The user asked what to write on the song posts: `for the song (no music)/SONG CAPTIONS.txt` (a hook, the game's
  name, three tags, each line under 100 characters for a Short's title; no artist or song name in the text, the
  attached sound shows it; none of the contest's tags).

## The first song post (2026-12-31, 16:25; checked 16:55 to 17:05)

The user posted `01-the-eye` themselves from the phone on all three, the song added in each app. Not contest posts:
no contest tag, no Meshy tag, no paid label on any of them, and none goes to Meshy.

| Where | Id | Text as posted | Sound attached | At the check |
|---|---|---|---|---|
| YouTube Short | `phb-NcF_vnk` | "Something is watching the island #darkfantasy #dreamcore #indiegame", the game line as description | "Yung lean - Ginseng strip 2002 (instrumental)", taken from another channel's video | Public, 17 s, no notices, 2 views |
| Instagram reel | `DhnpCXuqY32` | "Free Open World MMORPG in your browser #games #ginsengstrip2002" | "ginseng strip 2023 (slowed)" by yvng | 5 views |
| TikTok | `7725505148180647207` | "FREE Open World MMORPG in your browser #games #ginseng" | "ginseng stripe 2002", a user's original sound | Public, 27 views, 6 likes, 6 saves, 4 shares, 4 comments |

- TikTok's earlier posts had 3 and 2 views, so the sound is doing what the user hoped. A viewer asked whether it is
  co-op or single player; the user answered (solo or up to four, PvP too).
- All three sounds are fan uploads, not the official release: if a platform takes one down the post goes silent.
- "MMORPG" is not accurate (1 to 4 players); the same hook with "co-op RPG" was offered for the next ones.
- How it was read without playing sound in the user's Chrome: YouTube from the channel's Shorts tab with a
  same-origin `fetch('/shorts/<id>')` and a search for the sound's title; TikTok from TikTok Studio with a fetch of
  the video page and its `__UNIVERSAL_DATA_FOR_REHYDRATION__` (`itemStruct.music`, `.stats`, `.isAd`); Instagram
  needs the reel page itself (the sound is only in the page), so every `video` was muted and paused by script at
  once.
- Advice given: one clip a day on all three around 16:30, strongest first (05, 04, 07, 02, 12, 11, 08, 03, 10, 09,
  06 last), two a day only if one passes about 1,000 views in a day. Written into `SONG CAPTIONS.txt`.

## Clip 04's link (2026-12-31, 19:06)

- The 19:06 one-shot fired. YouTube's Shorts list: `VYFolDa33YA` Public, "31 Dec 2026 Published" (the 19:00
  schedule worked); 05 to 10 "Scheduled" for 1, 2 and 3 Jan.
- Step 4: the list held three rows (01, 02, 03), so only 04 was missing. Link typed (read back, 42 characters),
  "Отправить публикацию"; the dialog showed the same two statements and the right link; both ticked (read as
  `checked`, the send button enabled only then) and sent. Meshy: "Отправлено! Ваша публикация прошла все
  автоматические проверки." Row 1161061 "My archer grows a mushroom and rid...", published Dec 31 19:00 UTC, sent
  19:06 UTC, "Идет проверка".
- Four rows now, all "Идет проверка"; 4 of 10 places used. Meshy's own view column: 1160795 (clip 01) 560,
  1160816 (clip 02) 79, 1160975 (clip 03) 104, the new row none yet.
- Next one-shots: 1 Jan 13:06 (05 `RLR2lS8ED9k`) and 19:06 (06 `hZ-l0xknuBw`).

## Clip 05's link (2027-01-01, 13:06)

- The 13:06 one-shot fired. YouTube's Shorts list: `RLR2lS8ED9k` Public, "1 Jan 2027 Published" (the 13:00
  schedule worked); 06 to 10 "Scheduled".
- Step 4: four rows were there (01 to 04), so only 05 was missing. Link typed (read back, 42 characters); the
  dialog showed the same two statements and the right link; both ticked and sent. Meshy: "Отправлено! Ваша
  публикация прошла все автоматические проверки." Row 1161217 "Three heroes, 52 spells. Which...", published
  Jan 1 13:00 UTC, sent 13:06 UTC, "Идет проверка".
- Five rows now, all "Идет проверка"; 5 of 10 places used. Meshy's own view column: clip 01 560, clip 02 79,
  clip 03 104, clip 04 1, the new row none yet (its counts lag YouTube's).
- YouTube's counts at 13:06: clip 01 565, clip 02 142, clip 03 126, clip 04 50, clip 05 3, the reel 427, the
  user's song Short `phb-NcF_vnk` 56.
- Next one-shot: 1 Jan 19:06 (06 `hZ-l0xknuBw`).

## Clip 06's link (2027-01-01, 19:06)

- The 19:06 one-shot fired. YouTube's Shorts list: `hZ-l0xknuBw` Public, "1 Jan 2027 Published" (the 19:00
  schedule worked); 07 to 10 "Scheduled".
- Step 4: five rows were there (01 to 05), so only 06 was missing. Link typed (read back, 42 characters); the
  dialog showed the same two statements and the right link; both ticked and sent. Meshy: "Отправлено! Ваша
  публикация прошла все автоматические проверки." Row 1161285 "There's an endless maze of emp...", published
  Jan 1 19:00 UTC, sent 19:06 UTC, "Идет проверка".
- Six rows now, all "Идет проверка"; 6 of 10 places used. Meshy's own view column: clip 01 565, clip 02 153,
  clip 03 126, clip 04 1, clip 05 11, the new row none yet.
- YouTube's counts at 19:06: clip 01 565, clip 02 162, clip 03 126, clip 04 62, clip 05 87, clip 06 2, the reel
  427, the user's song Short 57.
- Next one-shots: 2 Jan 13:06 (07 `jxX75jS84DA`) and 19:06 (08 `lvP2YtMFgxg`).

## Every post read (2027-01-01, 19:30)

The user asked for the state of every post. Read from YouTube Studio, Meshy's step 4, TikTok Studio (plus a fetch
of the two song posts' pages) and Instagram's reels tab (one reel page opened with every `video` muted and paused).

| Post | YouTube | TikTok | Instagram |
|---|---|---|---|
| Trailer (16:9) `CQFA1411tOI` | 8 views, 2 comments | | |
| Reel (32 s) | 427 | 2 | 108 |
| Clip 01 everything breaks | 566, 2 comments | 3 | |
| Clip 02 octopus boss | 162 | | |
| Clip 03 the typos | 126 | | |
| Clip 04 mushroom walk | 66 | | |
| Clip 05 three heroes | 87 | | |
| Clip 06 endless halls | 9 (half an hour old) | | |
| Song post 1, `01-the-eye` (31 Dec) | 57 | 529, 20 likes, 4 comments, 7 saves, 4 shares | 59 |
| Song post 2, `02-moonsap-court` (1 Jan 19:26) | 0 (`JyN4eOrCmMg`) | 3 (`7725923420906491169`) | 0 (`DhqitH5KUOK`) |

- Meshy: six rows (1160795, 1160816, 1160975, 1161061, 1161217, 1161285), all "Идет проверка"; earned, credits
  and payout columns all empty. Its view column: 565, 153, 126, 1, 11, none.
- Clips 07 to 10 "Scheduled" on YouTube for 2 and 3 Jan; no restrictions on any row.
- Song post 2 as posted: "the court never sleeps | Cobalt Reverie #darkfantasy #dreamcore #indiegame" on all
  three, sound attached on each (the same three fan uploads as post 1), no paid label, `isAd` false on TikTok, no
  description on the YouTube Short. It went out at 19:26, the contest clip's hour; 16:30 was the advice.
- Instagram: 3 posts, 2 followers.

## Clip 07's link (2027-01-02, 13:07)

- The 13:06 one-shot fired. YouTube's Shorts list: `jxX75jS84DA` Public, "2 Jan 2027 Published" (the 13:00
  schedule worked); 08 to 10 "Scheduled".
- Step 4: the tab had been reloaded the evening before, so the link field sat off screen (y 2045);
  `scrollIntoView({block:'center'})` on it puts the field and the button back at (797,400) and (1306,398). Six
  rows were there (01 to 06). Link typed (read back, 42 characters); the dialog showed the same two statements and
  the right link; both ticked and sent. Meshy: "Отправлено! Ваша публикация прошла все автоматические проверки."
  Row 1161463 "4-player online co-op in a...", published Jan 2 13:00 UTC, sent 13:07 UTC, "Идет проверка".
- Seven rows now, all "Идет проверка"; 7 of 10 places used. Meshy's own view column: 565, 153, 126, 62, 11, 4,
  the new row none yet.
- YouTube's counts at 13:06: clip 01 566, clip 02 165, clip 03 199, clip 04 82, clip 05 87, clip 06 92, clip 07 1.
- The user posted a third song Short on 1 Jan at 23:45: `TuWjR8hjH1A` "the house walks at night | Cobalt Reverie
  #darkfantasy #dreamcore #indiegame" (`03-snow-quarter`), 113 views by 13:06; the first two song Shorts 58 and 55.
- Next one-shot: 2 Jan 19:06 (08 `lvP2YtMFgxg`).

## How it was done (for the next time)

- The pictures must sit in a folder shared with the session (`~/Movies/Cobalt Reverie trailer/`).
- YouTube Studio > Customisation > Profile has three hidden file inputs (banner, picture, watermark); a banner
  upload opens a crop dialog, then Publish.
- A video: open Studio's upload box (`.../videos/upload?d=ud`), show the file in Finder (`open -R`), the user drags
  it in; then title, description, the thumbnail's hidden file input, the audience answer, "Show more" for paid
  promotion and the AI question, Next three times, Public, Publish. A hashtag typed in the description opens a
  suggestion list: type a space before pressing Enter.
- itch builds its file inputs on the click, outside `<body>`. Patch `HTMLInputElement.prototype.click` (and
  `showPicker`) in the page to catch a file input instead of opening the picker, append it to `document.body`, and
  upload to it. The patch is lost on each navigation. "Replace Cover Image" shows only on hover: click it from script.
- Instagram's web profile editor takes the picture and the bio; not the link.
- Meshy's cover: "Заменить обложку" clears it and shows a drop zone with one file input; then "Сохранить черновик".
