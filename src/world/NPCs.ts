import { Group, Vector3 } from 'three';
import { yawToRotation } from '../models/ModelRig';
import { Rig, type RigPose } from '../characters/Rig';
import type { CharacterDef } from '../characters/roster';
import { MODELS } from '../data/models';
import { PALETTE } from '../render/palette';
import { SpeechBubble } from './SpeechBubble';
import { voiceUrl, VOICES } from '../data/voices';
import { type Moment, reactionFor } from '../models/Emotes';
import { inTheWay } from '../combat/Solid';

/** Poses that keep an NPC in a seat (their reactions stay seated: Emotes.reactionFor). */
const SEATED_POSES = new Set<string>(['sit', 'read', 'throne', 'sitSword', 'fish', 'row', 'ride', 'kneel', 'pray']);

export type NpcBehaviour =
  | { kind: 'stand'; pose?: RigPose['pose']; yaw: number }
  | { kind: 'loop'; path: Array<[number, number]>; speed: number; pose?: RigPose['pose'] }
  | { kind: 'wander'; x: number; z: number; radius: number; speed: number }
  /**
   * A guard in a doorway: he blocks it, facing out (`yaw`), until the player comes within `trigger` metres; then he
   * says his line (a data/voices id), steps `aside` to that spot and turns to `asideYaw`, and the way is open.
   */
  | { kind: 'guard'; yaw: number; aside: [number, number]; asideYaw: number; trigger: number; line: string; pose?: RigPose['pose'] };

export interface ShopEntry { itemId: string; price: number }

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  /** Meshy model id (several NPCs share one body). */
  model: string;
  /** Placeholder and trail colour. */
  accent: number;
  weapon: CharacterDef['weapon'];
  lines: string[];
  behaviour: NpcBehaviour;
  /** Items for sale (buy) — the NPC also buys any material. */
  shop?: ShopEntry[];
  /** No body of its own (it speaks for a landmark: the vale's green dragon), talked to within `talkRange` metres. */
  invisible?: boolean;
  talkRange?: number;
  /** Hire as a companion for this many shards. */
  hire?: { cost: number; atk: number; maxHp: number; ranged: boolean };
  /**
   * A recorded line the NPC says by itself when the player is near (between sips for the cup gnome): the file
   * under public/audio, the caption shown in a speech bubble, the pause between repeats and the hearing range.
   */
  voice?: { url: string; caption: string; every: number; range: number; firstAfter?: number };
  /** Slurp at this fraction of the drink clip (the moment the cup meets the mouth). */
  sipAt?: number;
  /** Passing folk: says one of its lines now and then when the hero is near. */
  chatter?: boolean;
  /** Scale multiplier applied to the rig (ogres, trolls). */
  scale?: number;
  /** Where his speech bubble floats, in metres over his feet (the model's height + 0.55 unless said): the Count's clears his carriage roof. */
  bubbleAbove?: number;
}

export const NPC_DEFS: NpcDef[] = [
  {
    // The giant head at the causeway's end (LAYOUT.head; its eyes and its own spoken lines are world/StoneHead.ts): it
    // has no body of its own and is talked to from anywhere on the rise before its face (ANCHORS), or the causeway's
    // end. Its bubble floats at its mouth's height (StoneHead.ts MOUTH, 14.4 m, less the 1.4 its own bubble hangs
    // below it), over the anchor's ground (~7.6 m on the rise).
    id: 'stone-head', name: 'The Stone Head', title: "The Kingdom's Last Voice", weapon: 'staff',
    model: 'wizard-npc', accent: PALETTE.blood, invisible: true, talkRange: 30,
    lines: [VOICES['head-doing-here'].text, VOICES['head-blocking'].text, 'Left. No. My left.'],
    // (Facing down the causeway, as the face does.)
    behaviour: { kind: 'stand', yaw: Math.PI / 2 },
    bubbleAbove: 5.4,
  },
  {
    id: 'king', name: 'The Antlered King', title: 'Who Buys What the Fog Drops', weapon: 'sword',
    model: 'king', accent: PALETTE.witch,
    lines: ['Kneel or do not. The candles do not care.', 'Bring me what the great ones drop. I pay in coins and in silence.', 'My crown was antlers before it was gold. Everything here was something else first.'],
    behaviour: { kind: 'stand', pose: 'throne', yaw: Math.PI / 2 },
    shop: [{ itemId: 'crown-blade', price: 900 }, { itemId: 'moon-dew', price: 30 }, { itemId: 'star-chart', price: 220 }],
  },
  {
    id: 'sentry', name: 'Sir Halvard', title: 'Knight of the Lonely Cliff', weapon: 'greatsword',
    model: 'knight-seated', accent: PALETTE.blood,
    lines: ['Those windows have been lit for a hundred years. No one has come out.', 'I sit. I watch. For three hundred coins I will stand.', 'The pass below is the beast\'s. Go around, or go with me.'],
    behaviour: { kind: 'stand', pose: 'sitSword', yaw: Math.PI * 0.6 },
    hire: { cost: 300, atk: 95, maxHp: 2200, ranged: false },
  },
  {
    id: 'standard', name: 'Hollow Jack', title: 'Standard-Bearer of No Army', weapon: 'staff',
    model: 'skeleton-banner', accent: PALETTE.rune,
    lines: ['The banner is for a kingdom that lost. I kept the banner.', 'Wind up here never stops. Neither does the aurora. Neither do I.'],
    behaviour: { kind: 'stand', pose: 'banner', yaw: Math.PI * 0.25 },
  },
  {
    id: 'bride', name: 'The Pale Bride', title: 'Who Walks to the Sea', weapon: 'staff',
    model: 'bride', accent: PALETTE.moon,
    lines: ['He said he would meet me where the sand ends.', 'The sand does not end. I keep walking.', '...do you hear the bells?'],
    // Across the desert toward the south-east shore, where the sand ends at the cliff.
    behaviour: { kind: 'loop', path: [[40, 60], [50, 62], [58, 56], [50, 62]], speed: 0.9 },
  },
  {
    id: 'rose-knight', name: 'Sir Corvin', title: 'Who Brought a Rose', weapon: 'sword',
    model: 'knight-rose', accent: PALETTE.blood,
    lines: ['Do not speak loudly. She has not said yes yet.', 'A rose from the Last Garden. Red ones are rare here.'],
    behaviour: { kind: 'stand', pose: 'offer', yaw: Math.PI },
  },
  {
    id: 'maiden', name: 'Elowen', title: 'Of the Flower Garden', weapon: 'staff',
    model: 'maiden', accent: PALETTE.electric,
    lines: ['He walked through the fog for this. I am deciding.', 'The blue ones mean waiting. The red ones mean now.'],
    behaviour: { kind: 'stand', pose: 'bow', yaw: 0 },
  },
  {
    id: 'wanderer', name: 'The Lanternbearer', title: 'Who Has Seen the Burning Shore', weapon: 'staff',
    model: 'wanderer', accent: 0xff7a2a,
    lines: ['Across the water a castle burns and never falls. I stopped asking why.', 'Follow the lantern if you like. It only ever leads back down this street.'],
    // Up and down the street of the village in the forest, lantern held out.
    behaviour: { kind: 'loop', path: [[-52, 70], [-30, 70.4], [-12, 70], [-30, 69.6]], speed: 1.1, pose: 'lantern' },
  },
  {
    id: 'watcher-knight', name: 'Dunmar', title: 'Guard of the Porcelain Hall', weapon: 'sword',
    // (The chain-mail knight of Bucket Street, DeaqHWJBBPw: the court's guard wears the faceted mail now.)
    model: 'mail-knight', accent: PALETTE.electric,
    lines: ['The King is inside. Mind the porcelain.', 'I stand here so the snow stays out. Mostly it does not.'],
    // In the doorway of Yung Lune's hall (its opening is x 997-1003 at z -26.05), stepping aside for the hero.
    behaviour: { kind: 'guard', yaw: Math.PI / 2, aside: [1004.6, -24.35], asideYaw: Math.PI, trigger: 7, line: 'guard-cool', pose: 'watch' },
  },
  {
    id: 'watcher-mage', name: 'Sel', title: 'Who Watches the Snow', weapon: 'staff',
    model: 'wizard-npc', accent: PALETTE.rune,
    lines: ['The snow here falls in little squares. I came to study it and forgot to leave.', 'Dunmar guards the hall now. I watch the houses breathe.'],
    // At the east end of the street of purple houses, looking down it.
    behaviour: { kind: 'stand', pose: 'watch', yaw: Math.PI },
  },
  {
    id: 'cook', name: 'Mother Marrow', title: 'Who Stirs the Sea', weapon: 'staff',
    model: 'witch-cook', accent: PALETTE.witch,
    lines: ['Stir it widdershins or it stirs you.', 'Rot salve. Thirty coins. It smells like the pot. It works like the pot.', 'The castle on the rock? I cooked for them once. They did not come back for seconds.'],
    behaviour: { kind: 'stand', pose: 'stir', yaw: Math.PI },
    shop: [{ itemId: 'rot-salve', price: 30 }, { itemId: 'witch-staff', price: 320 }],
  },
  {
    id: 'aldous', name: 'Sir Aldous', title: 'Knight of the Tavern', weapon: 'greatsword',
    model: 'knight-npc', accent: PALETTE.rune,
    lines: ['Sit. The ale is cold and the moon is patient.', 'I have guarded worse roads than yours for less coin.', 'The fog takes the careless. Hire a sword that does not care.'],
    behaviour: { kind: 'stand', pose: 'sit', yaw: -Math.PI / 2 },
    hire: { cost: 120, atk: 70, maxHp: 1400, ranged: false },
  },
  {
    id: 'mirren', name: 'Mirren', title: 'Wizard of the Long Night', weapon: 'staff',
    model: 'wizard-npc', accent: PALETTE.dusk,
    lines: ['Every ruin here was a kingdom once. Buy something before it is a ruin again.', 'Moon dew heals. Lunar charms sharpen. Star charts remember.', 'The stars are not above us. They are behind the fog.'],
    behaviour: { kind: 'stand', pose: 'sit', yaw: -Math.PI / 2 },
    shop: [{ itemId: 'moon-dew', price: 35 }, { itemId: 'lunar-charm', price: 180 }, { itemId: 'travelers-blade', price: 220 }, { itemId: 'star-chart', price: 260 }],
  },
  {
    id: 'vigil', name: 'The Vigil', title: 'Knight who Kneels', weapon: 'sword',
    model: 'knight-npc', accent: PALETTE.moon,
    lines: ['I knelt here when the last bell rang. I am still listening.', 'If you walk toward the head, I will walk beside you.', 'My oath is cheap. My sword is not.'],
    behaviour: { kind: 'stand', pose: 'kneel', yaw: -Math.PI / 2 },
    hire: { cost: 200, atk: 85, maxHp: 1900, ranged: false },
  },
  {
    id: 'croak', name: 'Brother Croak', title: 'Frog Monk of the Lotus Pond', weapon: 'staff',
    model: 'frog-monk', accent: PALETTE.rune,
    lines: ['The lotus opens for the moon, not for you. Sit anyway.', 'Lotus tea steadies the blade hand. Thirty coins.', 'The Frog King dreams in the hollow. Do not wake him with iron.'],
    behaviour: { kind: 'stand', pose: 'read', yaw: Math.PI * 0.4 },
    shop: [{ itemId: 'lotus-tea', price: 30 }, { itemId: 'moon-dew', price: 40 }],
  },
  {
    id: 'frogking', name: 'The Frog King', title: 'Who Dreams in the Hollow', weapon: 'sword',
    model: 'frogking', accent: PALETTE.dusk,
    lines: ['Ribbit. The hollow is mine, and the dreams in it.', 'My skin remembers colours you have never seen.', 'Croak was such a good tadpole.'],
    behaviour: { kind: 'stand', yaw: Math.PI / 2 },
  },
  {
    id: 'brother', name: 'Glintgrin', title: "Goldgrin's Brother", weapon: 'sword',
    model: 'gnome-brother', accent: PALETTE.rune,
    lines: ['These grills? Real diamonds. Mostly.', 'Goldgrin got the cup. I got the teeth. Fair split.', 'Close the round door on your way out. Draughts.'],
    behaviour: { kind: 'stand', yaw: Math.PI },
  },
  {
    id: 'pim', name: 'Pim', title: 'Gnome Astronomer', weapon: 'staff',
    model: 'gnome', accent: PALETTE.rune,
    lines: ['The galaxy turns once every age. I have counted three turns. I am very old, or very bored.', 'A star chart shows the hunters of this land on your map. Mirren sells them; I draw them.', 'Do not look at the moon when it smiles.'],
    behaviour: { kind: 'stand', pose: 'telescope', yaw: -Math.PI * 0.75 },
  },
  {
    id: 'grub', name: 'Grub', title: 'Ogre Woodhauler', weapon: 'sword',
    model: 'ogre', accent: PALETTE.witch,
    lines: ['Logs. Heavy. Grub carry.', 'Village pays Grub in soup. Grub likes soup.'],
    // Logs from the west woods down the village street and back.
    behaviour: { kind: 'loop', path: [[-58, 70], [-34, 70], [-8, 70], [-34, 70]], speed: 1.6, pose: 'carry' },
    scale: 1,
  },
  {
    id: 'moss', name: 'Old Moss', title: 'Troll Fisher', weapon: 'staff',
    model: 'troll-fisher', accent: PALETTE.witch,
    lines: ['Fish glow here. Everything glows here. Tastes the same.', 'Sat here three winters. River never stops. Neither does Moss.'],
    behaviour: { kind: 'stand', pose: 'fish', yaw: -Math.PI / 2 },
  },
  {
    id: 'gob-a', name: 'Snik', title: 'Tavern Goblin', weapon: 'sword',
    model: 'goblin', accent: PALETTE.witch,
    lines: ['Grk. Mine.', 'Knight pays. Goblin drinks. Good arrangement.'],
    behaviour: { kind: 'stand', pose: 'sit', yaw: Math.PI / 2 },
  },
  {
    id: 'gob-b', name: 'Vrak', title: 'Tavern Goblin', weapon: 'sword',
    model: 'goblin', accent: PALETTE.witch,
    lines: ['...hic.'],
    behaviour: { kind: 'stand', pose: 'sit', yaw: Math.PI / 2 },
  },
  // The user's own gnome (docs/reference/frames/cup-gnome.png): sips his cup and asks after Young Lune.
  {
    id: 'cup-gnome', name: 'Goldgrin', title: 'Gnome of the Purple Cup', weapon: 'staff',
    model: 'cup-gnome', accent: PALETTE.dusk,
    lines: ['Where is Young Lune?', 'Tall fella. Sad songs. Big coat. You seen him?', 'Two cups. One for me, one for when he shows up.'],
    behaviour: { kind: 'stand', pose: 'drink', yaw: Math.atan2(59 - 64, 0 - 6.5) },
    voice: { url: voiceUrl('where-is-young-lean'), caption: VOICES['where-is-young-lean'].text, every: 7, range: 16 },
    sipAt: 0.34,
  },
  // --- Fifth batch of reels ---
  {
    id: 'grumble', name: 'Grumble', title: 'Gnome of the Mushroom Tavern', weapon: 'staff',
    model: 'gnome', accent: PALETTE.blood,
    lines: ['Off my table. I was here before the table.', 'The lamps are mushrooms. The mushrooms are lamps. Nobody asks which came first.', 'Lift me again and I bite.'],
    behaviour: { kind: 'stand', pose: 'watch', yaw: Math.PI / 2 },
    shop: [{ itemId: 'lotus-tea', price: 28 }, { itemId: 'moon-dew', price: 34 }],
  },
  {
    id: 'priest', name: 'The Root Priest', title: 'Keeper of the World Tree', weapon: 'staff',
    model: 'robed-priest', accent: PALETTE.rune,
    lines: ['The light runs up the bark like water runs down a hill. Backwards. Always backwards.', 'Every stone here has a name carved on it. Mine is not carved yet.', 'A rider burns through the dead wood at night. Let him pass.'],
    behaviour: { kind: 'stand', pose: 'pray', yaw: -Math.PI / 2 },
  },
  {
    id: 'lantern-witch', name: 'The Lantern Witch', title: 'Who Watches the Spire City', weapon: 'staff',
    model: 'witch', accent: PALETTE.witch,
    lines: ['The city across the water has more bridges than people.', 'Keep your lantern low. The aqueducts are listening.', 'I came to see the waterfalls. That was a long time ago.'],
    behaviour: { kind: 'stand', pose: 'lantern', yaw: Math.PI },
  },
  {
    id: 'skeleton-king', name: 'The Skeleton King', title: 'Counter of Coins', weapon: 'sword',
    model: 'skeleton-king', accent: PALETTE.moon,
    lines: ['Every coin on these stones was paid to cross the portal. Some paid twice.', 'Bring me what the great ones drop. I pay better than the antlered fool on the island.', 'The crystals grow from the ceiling because the ceiling is the sky.'],
    // On the dragon throne at the head of the court, facing down it (+z).
    behaviour: { kind: 'stand', pose: 'throne', yaw: Math.PI / 2 },
    shop: [{ itemId: 'moon-dew', price: 26 }, { itemId: 'star-chart', price: 200 }],
  },
  {
    // The river hall's own king (Dd0wR9Jh2lH), back on its marble throne since Yung Lune moved into the moonsap castle
    // across the moat (playtest 2026-11-20).
    id: 'galaxy-king', name: 'The Galaxy King', title: 'Lord of the River Hall', weapon: 'staff',
    model: 'galaxy-king', accent: PALETTE.electric,
    lines: ['The river in my hall runs from the stars to the door. Mind your step: it is deeper than it looks.', 'Yung Lune? He moved across the moat, into the castle where the moonsap falls. He took the good cups.', 'I lent him this throne for a winter. The winter lasted a long time.'],
    behaviour: { kind: 'stand', pose: 'throne', yaw: Math.PI / 2 },
  },
  // (Old Hollowstaff, the skeleton wizard of the bucket street, is a boss now: data/enemies 'diamond-wizard'.)
  {
    id: 'galaxy-wizard', name: 'The Star Brewer', title: 'Wizard of the Round Tower', weapon: 'staff',
    model: 'galaxy-wizard', accent: PALETTE.dusk,
    lines: ['Pink is the colour of a potion that has made up its mind.', 'Meteors fall past my window every night. I have stopped wishing.', 'One sip and you will see the city as I do. Thirty coins.'],
    behaviour: { kind: 'stand', pose: 'stir', yaw: 0 },
    shop: [{ itemId: 'lotus-tea', price: 30 }],
  },
  {
    id: 'yunglean', name: 'Yung Lune', title: 'King of the Sad Side of the World', weapon: 'sword',
    model: 'rift-king', accent: PALETTE.dusk,
    lines: ['Bittersweet... everything is bittersweet.', 'The porcelain cracks easily. Walk soft.', 'Porcelain in the floor, snow in the sky. It is enough. It is never enough.'],
    behaviour: { kind: 'stand', pose: 'throne', yaw: Math.PI / 2 },
    // His idle line, when you have been standing around near him a while.
    voice: { url: voiceUrl('lean-idle'), caption: 'Bittersweet... everything is bittersweet. Do you happen to have any iced tea on you? No? Shame.', every: 70, range: 9, firstAfter: 25 },
  },
  {
    id: 'void-monk', name: 'The Void Monk', title: 'Keeper of the Ring Portals', weapon: 'staff',
    model: 'void-monk', accent: PALETTE.dusk,
    lines: ['Each ring holds a sky. Only one of them leads home.', 'Step into the swirl to return to the island.', 'My face? It was a face. Now it is a door.'],
    behaviour: { kind: 'stand', yaw: Math.PI },
  },
  {
    id: 'market-a', name: 'Snaggle', title: 'Goblin Merchant of the Kingdom', weapon: 'sword',
    model: 'goblin', accent: PALETTE.witch,
    lines: ['Crystal ball, slightly used, shows mostly next Tuesday.', 'Everything here is porcelain. Prices too: they crack.', 'Mind the moonsap waves. They have opinions.'],
    // Behind his stall between two of the purple houses, facing the street.
    behaviour: { kind: 'stand', pose: 'offer', yaw: Math.PI / 2 },
    shop: [{ itemId: 'moon-dew', price: 32 }, { itemId: 'rot-salve', price: 28 }],
  },
  {
    id: 'market-b', name: 'Grizzle', title: 'Goblin Merchant of the Kingdom', weapon: 'sword',
    model: 'goblin', accent: PALETTE.blood,
    lines: ['Lanterns! Lanterns that remember where you left them!', 'Snaggle overcharges. I overcharge less.'],
    behaviour: { kind: 'stand', pose: 'offer', yaw: -Math.PI / 2 },
    shop: [{ itemId: 'lotus-tea', price: 26 }],
  },
  // --- Round 6: the Lune Quarter (@returndark reels DeXn5rSPxR8, Den1ausBXai, DeldocTvFiB, Def4LDkxikA) ---
  {
    id: 'skeleton-lord', name: 'The Skeleton Lord', title: 'Who Breathes the Purple Smoke', weapon: 'sword',
    model: 'skeleton-lord', accent: PALETTE.dusk,
    lines: ['Every diamond in these teeth was a promise someone broke.', 'Sit. The smoke is free. The view costs.', 'The carriage brings guests to the castle. The castle keeps them.'],
    behaviour: { kind: 'stand', pose: 'sit', yaw: Math.PI },
  },
  {
    id: 'court-knight', name: 'Sir Cobalt', title: 'Guest of the Pavilion', weapon: 'sword',
    model: 'blue-knight', accent: PALETTE.electric,
    lines: ['I came for one goblet. That was many goblets ago.', 'My sword is ice. It never melts in here: nothing does.', 'He talks in smoke. I nod. It works.'],
    behaviour: { kind: 'stand', pose: 'sit', yaw: Math.PI },
  },
  {
    id: 'potion-brewer', name: 'Merrow the Pourer', title: 'Keeper of the Galaxy Bottles', weapon: 'staff',
    model: 'wizard-npc', accent: PALETTE.dusk,
    lines: ['Each bottle holds a little night sky. Shake it and the stars rearrange.', 'The fountains pour moonsap. Sip from the basins if you are brave, it spins the world.', 'Do not drink the one with the planet in it.'],
    behaviour: { kind: 'stand', pose: 'stir', yaw: Math.PI / 2 },
    shop: [{ itemId: 'lotus-tea', price: 30 }, { itemId: 'star-chart', price: 210 }],
  },
  {
    id: 'bartender', name: 'Old Ribs', title: 'Bartender of the Sky Bar', weapon: 'sword',
    model: 'skeleton-lord', accent: PALETTE.dusk,
    lines: ['Ice, straw, a slice of orange. House style.', 'The dragon drinks on credit. You do not.', 'Mind the edge. The last fellow who leaned too far is still falling.'],
    behaviour: { kind: 'stand', pose: 'offer', yaw: Math.PI * 0.75 },
    shop: [{ itemId: 'moon-dew', price: 30 }, { itemId: 'lotus-tea', price: 26 }],
  },
  {
    id: 'dock-knight', name: 'Sir Velvet', title: 'Who Drinks With the Dragon', weapon: 'sword',
    model: 'blue-knight', accent: PALETTE.electric,
    lines: ['He is called Grillmaw. Do not stare at his teeth, he knows they are nice.', 'We watch the sun go down from here. It never quite does.', 'One more cup and then we fly. Probably.'],
    behaviour: { kind: 'stand', pose: 'sit', yaw: Math.PI },
  },
  {
    id: 'plague-doctor', name: 'The Plague Doctor', title: 'Who Prescribes the Purple', weapon: 'staff',
    model: 'plague-doctor', accent: PALETTE.blood,
    lines: ['Symptoms? Slowness. Purple vision. My diagnosis: you need another cup.', 'The chest is full of medicine. And gold. Mostly gold.', 'I make house calls. The houses are all graves out here.'],
    // (Lounging on his chest: the model is one piece with it.)
    behaviour: { kind: 'stand', yaw: Math.PI * 0.85 },
    shop: [{ itemId: 'rot-salve', price: 24 }, { itemId: 'moon-dew', price: 30 }],
  },
  {
    id: 'crypt-red', name: 'Rattlebones', title: 'Regular of the Crypt Bar', weapon: 'sword',
    model: 'skeleton-red', accent: PALETTE.witch,
    lines: ['Green eyes? Moonsap does that. To skeletons.', 'This coat was red when I bought it. So was I.', 'Cheers to the snow. It never asks for anything.'],
    behaviour: { kind: 'stand', yaw: Math.PI * 0.4 },
  },
  {
    id: 'crypt-witch', name: 'Mother Grin', title: 'Who Wears the Tall Hat', weapon: 'staff',
    model: 'skeleton-witch', accent: PALETTE.dusk,
    lines: ['The hat stays on. The head under it is optional.', 'Gold teeth, gold chain, purple cup. A lady keeps standards.'],
    behaviour: { kind: 'stand', yaw: Math.PI * 0.42 },
  },
  {
    id: 'crypt-bones', name: 'Knuckles', title: 'Who Counts the Skulls', weapon: 'sword',
    model: 'skeleton', accent: PALETTE.moon,
    lines: ['Four hundred and twelve skulls on that wall. I check every night.', 'Some of them are friends. Some of them owe me a drink.'],
    behaviour: { kind: 'stand', pose: 'sit', yaw: Math.PI },
  },
  {
    id: 'gold-knight', name: 'Sir Gilt', title: 'Who Toasts the Dead', weapon: 'sword',
    model: 'gold-knight', accent: PALETTE.dusk,
    lines: ['To the dead! They are excellent company and never leave early.', 'The skulls behind me were knights. Raise your cup to them.'],
    behaviour: { kind: 'stand', yaw: Math.PI / 2 },
  },
  // --- Round 6: the Dragon's Vale (Dd5Bqt7vQ5T); the toasters stand round the long table in its tavern (Interiors.ts) ---
  {
    id: 'waxwick', name: 'Waxwick', title: 'The Man With the Candle Head', weapon: 'staff',
    model: 'candle-head', accent: PALETTE.moon,
    lines: ['Mind the drips. Everything I say comes out warm.', 'A toast! To short wicks and long nights.', 'I do not blow out. I have tried.'],
    behaviour: { kind: 'stand', yaw: Math.PI / 2 },
  },
  {
    id: 'brannoc', name: 'Brannoc', title: 'Dwarf of the Blue Mail', weapon: 'sword',
    model: 'dwarf', accent: PALETTE.electric,
    lines: ['Raise it higher! The candle in the cup is for luck, not for drinking.', 'The dragon? He sleeps through the singing. We have checked.'],
    behaviour: { kind: 'stand', yaw: Math.PI / 4 },
  },
  {
    id: 'hilde', name: 'Hilde', title: 'Dwarf of the Braided Beard', weapon: 'sword',
    model: 'dwarf', accent: PALETTE.blood,
    lines: ['Three braids for three wars. The fourth is for the ale.', 'If the head on the hill ever opens its eyes, I am leaving.'],
    behaviour: { kind: 'stand', yaw: Math.PI * 0.75 },
  },
  {
    // In the black-and-gold carriage at the lean castle's bridge (world/Carriage.ts carries him about).
    id: 'carriage-count', name: 'Count Rattlewheel', title: 'Who Rides to Nowhere in Style', weapon: 'sword',
    model: 'skeleton-lord', accent: PALETTE.dusk,
    lines: ['Climb up, climb up. Smoke? It is purple, it is free, it is terrible for you.', 'A drink for the road. The road goes round the castle twice and back. We never arrive.', 'Take the reins if you like. The horses left years ago. The carriage did not notice.'],
    behaviour: { kind: 'stand', pose: 'sit', yaw: 0 },
    // He sits 0.82 m up inside the carriage (Carriage.ts), whose roof is 3.2 m over its base: the bubble's lower edge
    // rides over 0.4 m clear of it, so the cabin cuts none of it off from an ordinary camera angle.
    bubbleAbove: 3.1,
  },
  {
    // The green dragon lying at the street's end (Vale.ts): he speaks from his head, his neck turning to you.
    id: 'vale-dragon', name: 'Verdigris', title: 'The Dragon Who Sleeps Behind the Vale', weapon: 'staff',
    model: 'wizard-npc', accent: PALETTE.witch, invisible: true, talkRange: 10,
    lines: ['Small one. You walk loud. The reader only now got me to sleep.', 'The castle over the clouds was mine once. I let them keep it; the view bored me.', 'The head on the hill was a king who tried to ride me. He is resting now. Forever, mostly.', 'Bring the reader more books. Chapter nine is wearing thin.'],
    behaviour: { kind: 'stand', yaw: Math.PI / 2 },
  },
  {
    id: 'dragon-reader', name: 'The Dragon\'s Reader', title: 'Who Reads Him to Sleep', weapon: 'staff',
    model: 'wizard-npc', accent: PALETTE.rune,
    lines: ['Chapter nine. He likes chapter nine; he snores through the rest.', 'Do not wake him. His dreams are the only thing keeping the castle in the air.', 'The book glows when the story is true.'],
    behaviour: { kind: 'stand', pose: 'read', yaw: Math.PI / 2 },
  },
  {
    id: 'vale-knight', name: 'Sir Rowan', title: 'Watch of the Vale', weapon: 'sword',
    model: 'knight-npc', accent: PALETTE.blood,
    lines: ['The stone king on the hill wore his crown to bed and never woke.', 'The castle over the clouds sends a lantern down on chains when it wants something.', 'Stay on the street at night. The lanterns know the way home.'],
    behaviour: { kind: 'stand', yaw: Math.PI },
  },
  {
    id: 'vale-beggar', name: 'Old Penny', title: 'Who Asks for Coins', weapon: 'staff',
    model: 'wanderer', accent: PALETTE.moon,
    lines: ['A coin for an old woman? I will tell you which stall waters its ale.', 'I was rich once. Then I lent the dragon money.'],
    behaviour: { kind: 'stand', pose: 'sit', yaw: 0 },
  },
  {
    id: 'vale-merchant', name: 'Tobble', title: 'Stallkeeper of the Vale', weapon: 'sword',
    model: 'goblin', accent: PALETTE.witch,
    lines: ['Dragon scales, genuine, shed this morning. Do not ask how I know.', 'Lantern oil! Rope! Things that look like rope!'],
    behaviour: { kind: 'stand', pose: 'offer', yaw: Math.PI },
    shop: [{ itemId: 'moon-dew', price: 30 }, { itemId: 'lotus-tea', price: 26 }],
  },
  // DeVj-Z8POjl: the diver walking the kelp road between the jellyfish lanterns.
  {
    id: 'diver', name: 'The Diver', title: 'Who Walks the Kelp Road', weapon: 'staff',
    model: 'diver', accent: PALETTE.rune,
    lines: ['The helmet stays on. I do not remember the air well enough to miss it.', 'The jellyfish lanterns go out if you stare at them. Do not stare.', 'Up the street, past the fish, the Fish King pours.'],
    behaviour: { kind: 'loop', path: [[-1000.8, 50], [-999.4, 36], [-1000.6, 24], [-999.4, 36]], speed: 0.8 },
  },
  {
    id: 'fish-king', name: 'The Fish King', title: 'Host of the Sea Castle', weapon: 'staff',
    model: 'fish-king', accent: PALETTE.rune,
    lines: ['Welcome under the lake. Breathe if you like; it changes nothing down here.', 'The jellyfish are the lamps. The lamps are rude.', 'Drink from the purple chalice. Forty coins, and you will float a little.'],
    behaviour: { kind: 'stand', pose: 'offer', yaw: Math.PI / 2 },
    shop: [{ itemId: 'moon-dew', price: 40 }, { itemId: 'lotus-tea', price: 30 }],
  },
];

/** A talking, posed or wandering non-player character built on the party rig. */
export class Npc {
  private chatWait = 2 + Math.random() * 10;
  private lookNow = 0;
  private flinchT = 0;
  private flinchX = 0;
  private flinchZ = 0;
  /** The step's shape: metres out, seconds going out, holding there, and coming back (a flinch: 1, 0.25, 0, 2). */
  private flinchD = 1;
  private flinchOut = 0.25;
  private flinchHold = 0;
  private flinchBack = 2;
  /** The emote it is playing (react) and how long is left. */
  private emote: { key: NonNullable<RigPose['pose']>; left: number } | null = null;
  /** Waved at the hero on this approach (reset once the hero is 20 m off). */
  private waved = false;
  /** Seconds of the hero being near before it gets bored and breaks into a little dance (react('bored')). */
  private boredIn = 20 + Math.random() * 40;
  readonly rig: Rig;
  readonly object: Group;
  readonly pos = new Vector3();
  yaw = 0;
  private seg = 0;
  private along = 0;
  private wanderTarget: { x: number; z: number } | null = null;
  private wanderWait = 0;
  private speed = 0;
  /** Sound hooks, set once by main.ts (NPCs never import the audio engine). */
  static sound: {
    voice(url: string, gain: number, channel?: 'npc' | 'mob' | 'head'): Promise<number>;
    slurp(gain: number, pos?: { x: number; y: number; z: number }): void;
    /** Says a line it has no recording of in its own babble (audio/Babble). */
    babble?(npcId: string, text: string, gain: number): void;
  } | null = null;
  private speech: SpeechBubble | null = null;
  private voiceWait = 4;
  private speaking = 0;
  private lastPhase = 0;
  private gone = false;
  /** A guard's moment: in the doorway, stepping aside, or stood aside. */
  private guard: 'block' | 'step' | 'aside' = 'block';
  /** Set by the world: the doorway is free (its barrier comes down). */
  onStepAside?: () => void;

  /** A guard leaves the doorway at once (a PvP match: the same open door on every machine). */
  standAside(): void {
    if (this.def.behaviour?.kind !== 'guard' || this.guard !== 'block') return;
    this.guard = 'step';
    this.onStepAside?.();
  }
  /** Out of the world for now (Croak in the sack, Yung Lune off his throne to fight): not drawn, not talked to, silent. */
  get hidden(): boolean {
    return this.gone;
  }

  set hidden(v: boolean) {
    this.gone = v;
    this.object.visible = !v;
    // (World.showZone shows a zone's things again when the player returns; it leaves this one alone.)
    this.object.userData.hidden = v;
  }

  constructor(readonly def: NpcDef, start: { x: number; z: number }, private readonly heightAt: (x: number, z: number, y?: number) => number) {
    this.rig = new Rig({ id: def.id, name: def.name, title: def.title, element: 'fog', weapon: def.weapon, maxHp: 1, atk: 1, accent: def.accent }, def.model);
    this.object = this.rig.root;
    if (def.invisible) { this.object.visible = false; this.object.userData.hidden = true; }
    if (def.scale && def.scale !== 1) this.object.scale.setScalar(def.scale);
    this.pos.set(start.x, heightAt(start.x, start.z), start.z);
    if (def.behaviour.kind === 'stand') this.yaw = def.behaviour.yaw;
    if (def.behaviour.kind === 'loop') {
      this.pos.set(def.behaviour.path[0][0], 0, def.behaviour.path[0][1]);
      this.pos.y = heightAt(this.pos.x, this.pos.z);
    }
    if (def.voice) this.voiceWait = def.voice.firstAfter ?? this.voiceWait;
  }

  /**
   * Says the voice line now (also used when the player opens a conversation). An NPC without a recorded line shows
   * written line `line` in a bubble instead (his first, the one the talk panel opens on, unless another is asked for),
   * his pose kept (a seated one stays seated).
   */
  /** Seated (or riding, rowing, enthroned): reacts from the seat (models/Emotes.reactionFor). */
  get seated(): boolean {
    const b = this.def.behaviour;
    const p = b.kind === 'stand' || b.kind === 'loop' ? b.pose : undefined;
    if (p === 'drink') return /sit/.test(MODELS[this.def.model ?? '']?.clips?.drink ?? 'sit');
    return p !== undefined && SEATED_POSES.has(p);
  }

  /**
   * A bystander's reaction to a moment (a kill nearby, a boss down, the party falling, the hero walking up, a level):
   * a shared emote held for a few seconds. Talking, walking or busy with one already, it lets the moment pass.
   */
  react(moment: Moment): boolean {
    if (this.gone || this.def.invisible || this.emote) return false;
    const r = reactionFor(moment, this.seated);
    if (!r) return false;
    this.emote = { key: r.key as NonNullable<RigPose['pose']>, left: r.seconds };
    return true;
  }

  /** Swung at within two metres: a standing NPC steps a metre back (seated, walking and scripted ones hold). */
  startle(from: { x: number; z: number }): void {
    const b = this.def.behaviour;
    const d = Math.hypot(this.pos.x - from.x, this.pos.z - from.z);
    if (d > 2 || d < 0.01 || this.flinchT > 0 || b.kind !== 'stand' || b.pose) return;
    this.step((this.pos.x - from.x) / d, (this.pos.z - from.z) / d, 1, 0.25, 0, 2);
  }

  /**
   * A building `r` metres in radius centred on `from` is coming down: run out past its edge (plus four metres), away
   * from the centre, at a run, cower there ten seconds, then walk home. Everyone runs, seated or not.
   */
  flee(from: { x: number; z: number }, r: number): void {
    if (this.gone) return;
    let dx = this.pos.x - from.x, dz = this.pos.z - from.z;
    let d = Math.hypot(dx, dz);
    if (d < 0.01) { dx = 1; dz = 0; d = 1; }
    const out = Math.max(1, r + 4 - d);
    this.step(dx / d, dz / d, out, out / 5.5, 10, out / 1.4);
  }

  private step(x: number, z: number, d: number, out: number, hold: number, back: number): void {
    this.flinchX = x;
    this.flinchZ = z;
    this.flinchD = d;
    this.flinchOut = out;
    this.flinchHold = hold;
    this.flinchBack = back;
    this.flinchT = out + hold + back;
  }

  /** Sets out along a new path at `speed` m/s (the loop restarts from its first leg): the Pale Bride's walk to the shore. */
  walk(path: Array<[number, number]>, speed: number): void {
    this.def.behaviour = { kind: 'loop', path, speed };
    this.seg = 0;
    this.along = 0;
  }

  speak(gain = 1, line = 0): void {
    const v = this.def.voice;
    if (v) {
      if (this.speaking > 0) return;
      this.speaking = 2.6;
      this.voiceWait = v.every;
      this.bubbleFor().say(v.caption, 2.4);
      void Npc.sound?.voice(v.url, gain, 'npc');
      return;
    }
    const bubble = this.bubbleFor();
    const text = this.def.lines[line] ?? this.def.lines[0];
    if (bubble.sprite.visible || !text) return;
    bubble.say(text, 2.4);
    Npc.sound?.babble?.(this.def.id, text, gain);
  }

  /**
   * Says `text` in his speech bubble (a bark, a line he has no recording of), for longer the longer it is; the bubble
   * shows the new line at once. Nothing while he is out of the world (in the sack, off his throne to fight).
   */
  bubble(text: string, seconds = Math.min(5, 1.6 + text.length * 0.05)): void {
    if (this.gone || !text) return;
    this.bubbleFor().say(text, seconds);
  }

  /**
   * The bubble over his head (or where his def puts it), made the first time he has something to say. One with no
   * body (invisible: the dragon, the Stone Head) is hidden itself, so his bubble hangs in the group he stands in, over
   * his spot (he never walks).
   */
  private bubbleFor(): SpeechBubble {
    if (!this.speech) {
      const above = this.def.bubbleAbove ?? (MODELS[this.def.model]?.height ?? 1.8) + 0.55;
      const host = this.def.invisible ? this.object.parent : null;
      if (host) {
        const at = new Vector3(this.pos.x, this.pos.y + above, this.pos.z);
        host.updateWorldMatrix(true, false);
        host.worldToLocal(at);
        this.speech = new SpeechBubble(at.y);
        this.speech.sprite.position.copy(at);
        // (The world shows a zone's things again when the player comes back; a bubble shows itself when it speaks.)
        this.speech.sprite.userData.hidden = true;
        host.add(this.speech.sprite);
      } else {
        this.speech = new SpeechBubble(above);
        this.object.add(this.speech.sprite);
      }
    }
    return this.speech;
  }

  /** Voice lines and sips for NPCs that have them; `d` is the distance to the player. */
  private sounds(dt: number, d: number): void {
    const v = this.def.voice;
    this.speech?.update(dt);
    if (this.speaking > 0) this.speaking -= dt;
    if (this.def.chatter) {
      this.chatWait -= dt;
      if (this.chatWait <= 0 && d < 8) { this.chatWait = 16 + Math.random() * 18; this.speak(1, Math.floor(Math.random() * this.def.lines.length)); }
    }
    if (v) {
      this.voiceWait -= dt;
      // Speak between sips: once the cup is back down (end of the drink loop) and the pause has passed.
      if (this.voiceWait <= 0 && d < v.range && this.speaking <= 0 && (this.lastPhase > 0.8 || !this.rig.model)) this.speak(Math.max(0.15, 1 - d / v.range));
    }
    if (this.def.sipAt !== undefined && this.speaking <= 0 && this.rig.model) {
      const phase = this.rig.model.clipPhase;
      if (this.lastPhase < this.def.sipAt && phase >= this.def.sipAt && d < 16) Npc.sound?.slurp(Math.max(0.1, 1 - d / 16), { x: this.pos.x, y: this.pos.y, z: this.pos.z });
      this.lastPhase = phase;
    } else if (this.rig.model) this.lastPhase = this.rig.model.clipPhase;
  }

  /** Whether the hero stands before him on his way along the unit heading (ux, uz), at his own height (Solid.inTheWay). */
  private yields(player: Vector3, ux: number, uz: number): boolean {
    return Math.abs(player.y - this.pos.y) < 2 && inTheWay(this.pos.x, this.pos.z, ux, uz, player.x, player.z);
  }

  /** Distance from the player at which the talk prompt appears. */
  get talkRange(): number {
    if (this.def.talkRange) return this.def.talkRange;
    return 4.2 * (this.def.scale ?? 1) * Math.max(1, (MODELS[this.def.model]?.height ?? 1.8) / 1.8);
  }

  update(dt: number, player: Vector3, talking: boolean, animate = true): void {
    if (this.gone) return;
    const b = this.def.behaviour;
    let moving = false;
    if (talking) {
      this.yaw = Math.atan2(player.z - this.pos.z, player.x - this.pos.x);
    } else if (b.kind === 'loop') {
      const a = b.path[this.seg];
      const c = b.path[(this.seg + 1) % b.path.length];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      // (He waits for a hero standing before him: his body is solid now, Solid.npcBody, and walking on he shoved one
      // who stood in a talk or a cast along ahead of him. The review of 2026-12-26.)
      const waits = this.yields(player, (c[0] - a[0]) / (len || 1), (c[1] - a[1]) / (len || 1));
      if (!waits) this.along += dt * b.speed;
      if (this.along >= len) { this.along = 0; this.seg = (this.seg + 1) % b.path.length; }
      const t = Math.min(1, this.along / len);
      this.pos.x = a[0] + (c[0] - a[0]) * t;
      this.pos.z = a[1] + (c[1] - a[1]) * t;
      const target = Math.atan2(c[1] - a[1], c[0] - a[0]);
      this.yaw += Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw)) * Math.min(1, dt * 5);
      moving = !waits;
      this.speed = b.speed;
    } else if (b.kind === 'guard') {
      const d = Math.hypot(player.x - this.pos.x, player.z - this.pos.z);
      if (this.guard === 'block') {
        this.yaw = b.yaw;
        if (d < b.trigger) {
          this.guard = 'step';
          const v = VOICES[b.line];
          if (v) { this.bubbleFor().say(v.text, 3); this.speaking = 2.4; void Npc.sound?.voice(voiceUrl(b.line), 1); }
          this.onStepAside?.();
        }
      } else if (this.guard === 'step') {
        const dx = b.aside[0] - this.pos.x;
        const dz = b.aside[1] - this.pos.z;
        const dd = Math.hypot(dx, dz);
        if (dd < 0.1) { this.guard = 'aside'; }
        else {
          const step = Math.min(dd, 1.6 * dt);
          this.pos.x += (dx / dd) * step;
          this.pos.z += (dz / dd) * step;
          const target = Math.atan2(dz, dx);
          this.yaw += Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw)) * Math.min(1, dt * 6);
          moving = true;
          this.speed = 1.6;
        }
      } else this.yaw += Math.atan2(Math.sin(b.asideYaw - this.yaw), Math.cos(b.asideYaw - this.yaw)) * Math.min(1, dt * 4);
    } else if (b.kind === 'wander') {
      if (!this.wanderTarget) {
        this.wanderWait -= dt;
        if (this.wanderWait <= 0) {
          const ang = Math.random() * Math.PI * 2;
          const r = Math.random() * b.radius;
          this.wanderTarget = { x: b.x + Math.cos(ang) * r, z: b.z + Math.sin(ang) * r };
        }
      } else {
        const dx = this.wanderTarget.x - this.pos.x;
        const dz = this.wanderTarget.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.4) { this.wanderTarget = null; this.wanderWait = 2 + Math.random() * 4; }
        // (A hero in his way: he thinks of somewhere else to go.)
        else if (this.yields(player, dx / d, dz / d)) { this.wanderTarget = null; this.wanderWait = 1 + Math.random() * 2; }
        else {
          this.pos.x += (dx / d) * b.speed * dt;
          this.pos.z += (dz / d) * b.speed * dt;
          const target = Math.atan2(dz, dx);
          this.yaw += Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw)) * Math.min(1, dt * 5);
          moving = true;
          this.speed = b.speed;
        }
      }
    }
    if (moving) this.pos.y += (this.heightAt(this.pos.x, this.pos.z, this.pos.y) - this.pos.y) * Math.min(1, dt * 8);
    // A startled step (a metre back over a quarter second, home again over two) or a run from a falling building.
    if (this.flinchT > 0) {
      this.flinchT = Math.max(0, this.flinchT - dt);
      const total = this.flinchOut + this.flinchHold + this.flinchBack;
      const t = total - this.flinchT;
      const k = (t < this.flinchOut ? t / this.flinchOut : t < this.flinchOut + this.flinchHold ? 1 : this.flinchT / this.flinchBack) * this.flinchD;
      const x = this.pos.x + this.flinchX * k, z = this.pos.z + this.flinchZ * k;
      const y = this.flinchD > 1.5 ? this.heightAt(x, z, this.pos.y + 1) : this.pos.y;
      this.object.position.set(x, y, z);
    } else this.object.position.copy(this.pos);
    this.object.rotation.y = yawToRotation(this.yaw);
    this.sounds(dt, Math.hypot(player.x - this.pos.x, player.z - this.pos.z));
    // A wave the first time the hero walks up (once per approach); the emote held while it lasts.
    const far = Math.hypot(player.x - this.pos.x, player.z - this.pos.z);
    if (far > 20) this.waved = false;
    else if (far < 6 && !this.waved && !talking && !moving) { this.waved = true; this.react('wave'); }
    // Now and then, with the hero about to see it, a little dance or jumping jacks for nobody in particular.
    if (far < 25 && !talking && !moving && !this.emote && (this.boredIn -= dt) <= 0) { this.boredIn = 25 + Math.random() * 45; this.react('bored'); }
    if (this.emote) { this.emote.left -= dt; if (this.emote.left <= 0 || talking || moving) this.emote = null; }
    const pose = this.emote ? this.emote.key : b.kind === 'guard' && moving ? undefined : this.speaking > 0 ? 'talk' : talking ? (this.def.voice ? b.kind === 'stand' ? b.pose : undefined : undefined) : b.kind === 'stand' || b.kind === 'guard' || b.kind === 'loop' ? b.pose : undefined;
    // The hero within ten metres, ahead of it: the head follows, the pose stays.
    const dx = player.x - this.pos.x, dz = player.z - this.pos.z, near = Math.hypot(dx, dz);
    let want = 0;
    if (!talking && !moving && near < 10 && near > 0.5) {
      const off = Math.atan2(Math.sin(Math.atan2(dz, dx) - this.yaw), Math.cos(Math.atan2(dz, dx) - this.yaw));
      if (Math.abs(off) < 2) want = -Math.max(-1.1, Math.min(1.1, off));
    }
    this.lookNow += (want - this.lookNow) * Math.min(1, dt * 4);
    if (animate) this.rig.animate({ mode: 'ground', speed: moving ? this.speed : 0, pose, look: Math.abs(this.lookNow) > 0.01 ? this.lookNow : undefined }, dt);
  }
}
