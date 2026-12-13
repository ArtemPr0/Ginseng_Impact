/**
 * The people who just live here: no quests, no books, a few lines each, and something to be getting on with. They walk
 * their rounds, sit at their work and mutter as you pass, so a village is a village and not a row of buildings.
 */
import type { NpcDef, NpcBehaviour } from '../world/NPCs';
import { PALETTE } from '../render/palette';

export interface Folk extends NpcDef {
  at: { x: number; z: number; dy?: number };
  /** Sits on a barrel of its own (World places it). */
  seat?: boolean;
}

const person = (id: string, name: string, title: string, model: string, at: Folk['at'], behaviour: NpcBehaviour, lines: string[], seat = false): Folk => ({
  id, name, title, model, at, behaviour, lines, seat, chatter: true, accent: PALETTE.rune, weapon: 'sword',
});
const stand = (yaw: number): NpcBehaviour => ({ kind: 'stand', yaw });
const walk = (path: Array<[number, number]>, speed = 1.2): NpcBehaviour => ({ kind: 'loop', path, speed });
const round = (x: number, z: number, r: number, n = 8): Array<[number, number]> => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, z + Math.sin((i / n) * Math.PI * 2) * r]);

const X = 1000, Z = 900;

export const FOLK: Folk[] = [
  // ----- The Dragon's Vale -----
  person('folk-lamplighter', 'Tollie', 'Lamplighter', 'gnome', { x: X + 2, z: Z + 100 }, walk([[X + 2, Z + 100], [X + 3, Z + 76], [X - 1, Z + 62], [X - 7, Z + 34], [X - 4, Z + 12], [X - 7, Z + 34], [X - 1, Z + 62], [X + 3, Z + 76]], 1.1),
    ['Forty lamps. I have lit them all. They are all lit. I check anyway.', 'The dragon breathes on number nine. It has never once needed me.', 'People say it is a small job. It is. I am small.']),
  person('folk-porter', 'Hob', 'Porter', 'knight-npc', { x: X + 12, z: Z + 62 }, walk([[X + 12, Z + 62], [X + 11, Z + 50], [X + 2, Z + 40], [X - 9, Z + 44], [X + 2, Z + 40], [X + 11, Z + 50]], 1.5),
    ['Barrels to the square. Barrels from the square. Do not ask me why.', 'The armour is for the barrels. They fight back on the stairs.', 'Mind your feet. And mine.']),
  person('folk-wenna', 'Wenna', 'Who Is Out For A Walk', 'maiden', { x: X + 9, z: Z + 58 }, walk(round(X + 1, Z + 52, 8.5), 1),
    ['Round the tree, round the tree. It is good for the legs.', 'The tree was here before the dragon. The dragon does not like to be reminded.', 'Everyone says hello to the tree. You did not. I saw.']),
  person('folk-tam', 'Old Tam', 'Who Remembers', 'wanderer', { x: X - 22, z: Z + 44 }, walk([[X - 11, Z + 44], [X - 22, Z + 44], [X - 28, Z + 42], [X - 22, Z + 44]], 0.9),
    ['I used to walk to the bridge and back for my health. Now I do it for the bridge.', 'That river moved. Do not look at me like that. It moved.', 'Good walking weather. It is always this weather.']),
  person('folk-guard-a', 'Sergeant Brask', 'Of the Vale Watch', 'knight-npc', { x: X + 30, z: Z + 40 }, walk([[X + 24, Z + 50], [X + 46, Z + 22], [X + 62, Z + 8], [X + 80, Z - 4], [X + 62, Z + 8], [X + 46, Z + 22]], 1.5),
    ['Nothing to report. Nothing has been reported since the dragon.', 'The chains hold. I check them. I do not cross them.', 'Beasts in the north wood. Stay on the lane, or do not, I am off at dusk.']),
  person('folk-guard-b', 'Pike', 'Of the Vale Watch', 'knight-npc', { x: X - 5, z: Z + 108 }, walk([[X - 5, Z + 108], [X + 8, Z + 108], [X + 11, Z + 94], [X + 8, Z + 108]], 1.2),
    ['I guard the arch. It has never tried anything.', 'Sergeant says stand here. So I walk about here.', 'Welcome to the vale. Please do not wake the lizard.']),
  person('folk-fisher', 'Grell', 'Who Has Caught Something Once', 'troll-fisher', { x: 960.5, z: 982 }, stand(Math.PI),
    ['Shh. Oh, it does not matter. There are no fish.', 'I caught one in the spring. I told it everything.', 'The river runs south and it does not come back. I respect that.']),
  person('folk-reader', 'Brother Ambrel', 'Reading Under the Tree', 'frog-monk', { x: X - 8, z: Z + 50 }, walk([[X - 8, Z + 50], [X - 9, Z + 55], [X - 8, Z + 50]], 0.5),
    ['This book says the world ends. It has been saying so for eight hundred pages.', 'I pace when it gets good. It is getting good.', 'I have read it twice. The dragon has read it four times.']),
  person('folk-gardener', 'Marrit', 'Who Grows Sunflowers', 'witch-cook', { x: 966, z: 1006 }, walk([[966, 1006], [980, 1006], [980, 1015], [966, 1015]], 0.7),
    ['They face the moon here. I did not teach them that.', 'Pick one and I will know.', 'The stew needs seeds. The seeds need the sun. We have an arrangement with the moon.']),
  person('folk-kid-a', 'Pip', 'Who Is It', 'gnome', { x: X + 1, z: Z + 58 }, walk(round(X + 1, Z + 52, 5.5, 10), 2.4), ['You are it!', 'Cannot catch me!', 'Is that a real sword? Is it? Is it?']),
  person('folk-kid-b', 'Nib', 'Who Is Not It', 'gnome', { x: X + 1, z: Z + 46 }, walk(round(X + 1, Z + 52, 5.5, 10).reverse(), 2.6), ['I am not it!', 'Pip cheats!', 'Do you know the dragon? I know the dragon.']),
  person('folk-pilgrim', 'Sister Veil', 'Walking to the Head', 'robed-priest', { x: 936, z: 931 }, walk([[939, 934], [935, 931], [931, 929.5], [935, 931]], 0.7),
    ['Every day I walk to the king and ask him to wake.', 'He has not answered. He is very patient with me.', 'Mind the braziers. They are older than the fire in them.']),
  person('folk-tippler', 'Skerrit', 'Between Drinks', 'goblin', { x: X + 8, z: Z + 86 }, { kind: 'wander', x: X + 9, z: Z + 84, radius: 5, speed: 0.8 },
    ['Which way is the tavern?', 'Was it always that big? The tavern?', 'I have only had the one. The one barrel.']),
  person('folk-stall-a', 'Gorse', 'Sells Rope', 'wizard-npc', { x: X - 9.8, z: Z + 37 }, stand(0.3),
    ['Rope. Good rope. Why would you need rope? Nobody asks that.', 'The chains out east are mine. The rope, I mean. Under the chains.', 'Fifty years in rope. It has its ups and downs.']),
  person('folk-stall-b', 'Mother Tansy', 'Sells Pies', 'witch-cook', { x: X + 11.2, z: Z + 50.5 }, stand(Math.PI - 0.2),
    ['Pies! What is in them? Pie!', 'Do not ask about the crust. It asks about you.', 'One for the dragon every feast day. He has not eaten one yet.']),
  person('folk-dwarf', 'Durra', 'Late for the Tavern', 'dwarf', { x: X - 2, z: Z + 30 }, walk([[X - 2, Z + 30], [X + 1, Z + 44], [X + 5, Z + 62], [X + 9, Z + 72], [X + 5, Z + 62], [X + 1, Z + 44]], 1.3),
    ['Out of my way, I am behind.', 'Behind on what? Drinking. Keep up.', 'The candle fellow pours short. Everybody knows. Everybody goes.']),
  // ----- The island's village and the hamlet -----
  person('folk-il-baker', 'Bryn', 'Baker of the Lower Street', 'witch-cook', { x: -44, z: 71 }, walk([[-44, 71], [-34, 69.6], [-24, 70.6], [-34, 69.6]], 1),
    ['Bread at dawn. There has not been a dawn. Bread anyway.', 'The skeletons by the fire buy nothing and sit there. Good customers, compared.', 'Smell that? That is flour and regret.']),
  person('folk-il-kid', 'Wick', 'Who Is Supposed To Be Inside', 'gnome', { x: -30, z: 70 }, walk(round(-30, 70, 2.4, 8), 2.2), ['You have a sword!', 'I am not supposed to talk to heroes.', 'Have you seen the big head? It looked at me.']),
  person('folk-il-watch', 'Corporal Dunn', 'Of the Village Watch', 'knight-npc', { x: -56, z: 58 }, walk([[-56, 58], [-39, 58]], 1.3),
    ['All quiet. I am told this is a good thing.', 'The Stone Head has not moved. I look every evening. Mostly from here.', 'Mind the tavern on the way down. It leans.']),
  person('folk-il-monk', 'Brother Sedge', 'On His Way Somewhere', 'frog-monk', { x: 2, z: 44 }, walk([[2, 44], [2, 54], [12, 58], [2, 54]], 0.8),
    ['Croak. Excuse me. Prayer.', 'The road is the prayer. So I am told by the road.', 'Which way is the sea? No. Do not tell me.']),
  person('folk-ham-a', 'Ilse', 'Who Keeps Hens', 'maiden', { x: 16, z: -12 }, walk([[17, -12], [12, -11.5], [17, -10.5], [21, -11]], 0.8),
    ['Have you seen a hen? Not any hen. A particular hen.', 'The hamlet is small but it has opinions.', 'Up the steps, past the torch. That is the whole tour.']),
  // ----- The kingdom -----
  // (Their rounds closed in with the kingdom on 2026-11-14: data/world.ts LEAN_QUARTER.)
  // Round the plaza before Yung Lune's hall door, between the braziers.
  person('folk-k-a', 'Sir Clatter', 'Courtier', 'skeleton', { x: 994, z: -18 }, walk([[994, -18], [1006, -18], [1006, -7], [994, -7]], 1.1),
    ['I have been waiting on an audience for four hundred years.', 'Lovely plaza. I walk it for my bones. All of them.', 'The king will see you. The king sees everyone. He has the sockets for it.']),
  // The plaza's east floor by the lean waves, round the lamp.
  person('folk-k-b', 'Lady Hollowell', 'Courtier', 'skeleton', { x: 1023, z: 14 }, walk([[1023, 14], [1029, 17], [1030, 27], [1023, 25]], 1),
    ['One does so like a stroll after not eating.', 'That cup is the size of a cathedral. It is a bit much.', 'Do you dance? I have the legs for it. Just the legs.']),
  // Up and down Bucket Street, south of its middle (Old Hollowstaff stands on it).
  person('folk-k-c', 'Vesper', 'Star Seller', 'void-monk', { x: 972.66, z: 9.5 }, walk([[972.66, 9.5], [979.77, 10.4], [966.1, 10.5], [952.43, 10.5], [941.5, 10.4], [952.43, 10.5], [966.1, 10.5], [979.77, 10.4]], 0.9),
    ['Stars. Slightly used.', 'The street goes both ways. Do not trust it.', 'Buckets? I do not look at the buckets. They look at me.']),
  // Down the court's aisle to the throne's braziers and back, inside the torches.
  person('folk-k-d', 'Marshal Grim', 'Of the Bone Guard', 'skeleton', { x: 994, z: -58 }, walk([[994, -58], [1006, -58], [1006, -84], [994, -84]], 1.4),
    ['Halt. No, carry on. I just like saying it.', 'The court is secure. I have counted the court.', 'Treasury is that way. I did not tell you.']),
  // Up and down the snow path's last stretch to the chapel door, between its pillars (the graves keep 5 m off it).
  person('folk-k-e', 'Old Nell', 'Sweeps the Snow', 'robed-priest', { x: 978.62, z: 63.46 }, walk([[978.62, 63.46], [975.72, 66.09], [972.61, 68.72], [975.72, 66.09]], 0.7),
    ['I sweep the graves. They snow over. I sweep the graves.', 'The chapel door is warm. Do not ask why.', 'It is a living. Not for them.']),
  // The lean skeletons hanging out on the plaza's east floor (the playtest of 2026-11-14: "add some skeletons here"):
  // two sipping their double cups (the crypt bar's reel, DeldocTvFiB), one dancing, two chatting (one shrugging his way
  // through a story, one hearing it out), round (1026.5, -8.3). The dance and the shrug are the shared emotes, skull kept.
  person('folk-k-f', 'Marrowmere', 'Who Sips Slowly', 'skeleton-red', { x: 1024.3, z: -9.6 }, { kind: 'stand', pose: 'drink', yaw: 0.53 },
    ['Slow sips. The cup lasts longer than the night.', 'Purple again. It is always purple. I like it purple.', 'Do not mind the eyes. They glow when I am happy.']),
  person('folk-k-g', 'Lady Vellum', 'Who Toasts Everything', 'skeleton-witch', { x: 1026.6, z: -10.6 }, { kind: 'stand', pose: 'drink', yaw: 1.61 },
    ['To the plaza! To the towers! To you, I suppose.', 'The hat is for the cup. The cup is for me.', 'One more sip and I will dance. That is a threat.']),
  person('folk-k-h', 'Shinbone', 'Who Cannot Stop Dancing', 'skeleton', { x: 1026.4, z: -7.6 }, { kind: 'stand', pose: 'dance', yaw: Math.PI },
    ['The music? There is no music. I bring my own.', 'Every bone moves. Some of them on purpose.', 'Join in. Your skin only slows you down.']),
  person('folk-k-i', 'Rib', 'Who Is Telling A Story', 'skeleton', { x: 1028.8, z: -8.6 }, { kind: 'stand', pose: 'shrug', yaw: 1.72 },
    ['...and then the cup was empty. Again. Every time.', 'He laughs at all my jokes. He has no choice. No lungs.']),
  person('folk-k-j', 'Old Gristle', 'Who Has Heard It Before', 'skeleton-wizard', { x: 1028.4, z: -6 }, stand(-1.42),
    ['He has told that one four hundred times. It gets better.', 'I came for the moonsap. I stayed for the moonsap.']),
  // ----- The sunken city -----
  person('folk-s-a', 'Bubbles', 'Fishguard, Off Duty', 'fish-guard', { x: -996, z: 20 }, walk([[-997, 20], [-1001, 20], [-1001, -30], [-997, -30]], 1),
    ['Off duty. I am still wet.', 'The king says more guards. There are no more guards. I am two of them.', 'Lovely currents today. It is always today.']),
  person('folk-s-b', 'Murk', 'Who Sells Water', 'fish-guard', { x: -1016, z: 40 }, stand(0),
    ['Water! Fresh water! Nobody ever buys any.', 'It is a hard market.', 'I have a lot in stock.']),
  // ----- The alley of graves -----
  person('folk-g-a', 'Mother Lull', 'Who Visits', 'robed-priest', { x: 1.6, z: -930 }, walk([[1.6, -930], [1.6, -960], [1.6, -1000], [1.6, -960]], 0.7),
    ['I come every day. They appreciate the walk.', 'Most of them are in. A few are out.', 'If you hear digging, it is not me.']),
  // ----- The Glyph Gorge (Df-HyTeOhox): resting on his stone by the falls' pool, looking at the water -----
  person('ascii-traveller', 'Ondo', 'Who Rests by the Falls', 'straw-hat-traveller', { x: -991, z: 2959, dy: 0.15 }, stand(Math.atan2(-9, -9)),
    ['A peaceful little spot. I came for a minute. That was a while ago.', 'Everything here is written down. Even the water. Even me.', 'The ones in hats by the church are not travellers. Do not rest near them.']),
  // ----- Goblin Hollow (DfaZGEXvxZt): the blue merchant behind his crystal ball -----
  person('gob-merchant', 'Mossgrin', 'Who Sells Futures', 'goblin-merchant', { x: -988, z: -894 }, stand(Math.PI),
    ['Look in the ball. Closer. See? That is you. Next week. Covered in soup.', 'Futures, two a coin. Pasts are free, nobody wants those.', 'The hut with the mouth? Do not knock. It knocks back.']),
  // ----- The Star Sea (Dfe2AcaPqWM): the goggled wizard behind his potion shelves (he surfs the river between customers) -----
  person('star-wizard', 'Professor Brasseye', 'Who Sells Starlight', 'goggle-wizard', { x: 988, z: -906 }, stand(0),
    ['Potions! Bottled nebula, comet tail, a little moon. Shake before use. Do not shake the moon.', 'Red lens for the near things, violet for the far. I see the far things better.', 'When the shop is quiet I take the board down the river. The shop is quiet a lot.']),
  // ----- The Bone Quarter (Dgsyfypzjri): the goblin boss at his cash table, a crewman by the boombox on the quay -----
  person('bones-boss', 'Big Velvet', 'Who Runs the Table', 'goblin-boss', { x: 1009.2, z: -1810 }, stand(Math.PI),
    ['The moon? Family. He watches the street for me. Both eyes. Behind the shades.', 'Dice, cards, coins. The coins are mine. The dice are mine too. The cards are negotiable.', 'Do not play the knights at cards. They have no faces to read. Neither do I, in these shades.']),
  person('bones-slim', 'Slim', 'Who Minds the Box', 'skeleton-gangster', { x: 984.7, z: -1781.2 }, stand(0),
    ['This box plays one song. It has played it since the plague. Still a good song.', 'Bones do not get cold. The tank top is for style.', 'Do not lean on the car. We bounce it. Not you.']),
  person('folk-g-b', 'Thrum', 'Gravedigger', 'skeleton', { x: -2.4, z: -1040 }, stand(0),
    ['Digging my way out of a job.', 'This one is mine. For later. It has a nice view.', 'They all come back, you know. Bad for business.']),
];
