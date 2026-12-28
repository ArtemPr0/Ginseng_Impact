import { HALLS_HAUNTS } from './chests';
import type { BrainParams } from '../combat/EnemyBrain';
import type { Element } from '../combat/Elements';
import { RIVER } from '../world/Terrain';

export type EnemyKind = 'beast' | 'bucket' | 'crystalsentry' | 'emberrider' | 'yeti' | 'shade' | 'warden' | 'wyrm' | 'rivershade' | 'croc' | 'passbeast' | 'troll' | 'lurker' | 'marshdemon' | 'hollowking' | 'skeleton' | 'loggiant' | 'styro-ghoul' | 'lean-chucker' | 'rift-king' | 'spiderchapel' | 'lean-bubble' | 'dmt-entity' | 'cyclops' | 'cyclops-lord' | 'blood-eye' | 'trip-wizard' | 'galaxy-knight' | 'mail-knight' | 'diamond-wizard' | 'fish-guard' | 'angler' | 'grave-skeleton' | 'throne-keeper' | 'koi' | 'pit-frog' | 'jellyfish' | 'archway-shade' | 'brazier-hermit' | 'vale-knight' | 'octopus' | 'sea-barrel' | 'necromancer' | 'grave-witch' | 'moonsnail' | 'dokkaebi' | 'magma-troll' | 'lava-blob' | TypoKind;

/** The typos (round 11): the striped body plain and in two more shirts, and the two pilgrims turned. */
export const TYPO_KINDS = ['typo', 'typo-teal', 'typo-gold', 'typo-red', 'typo-blue'] as const;
export type TypoKind = (typeof TYPO_KINDS)[number];

/** What can circle a mob, and the projectile each flies as when thrown. */
/** How a thrown thing trails, bursts and turns in the air (combat/Throws). */
export type ThrowTrail = 'fire' | 'witchfire' | 'water' | 'poison' | 'frost' | 'sparkle';
export type ThrowBurst = 'crater' | 'witchfire' | 'splash' | 'poison' | 'frost' | 'shatter';
export type ThrowSpin = 'tumble' | 'frisbee' | 'flop' | 'face';
/**
 * A thing of its own place a boss throws (the playtest of 2026-11-14: no more plain bolts and pale glows): a model id,
 * how tall it is (m), its trail, its burst, how it turns; `face` turns the model so its front leads (radians), `tint`
 * recolours it.
 */
export interface ThrowLook { model: string; size: number; trail: ThrowTrail; burst: ThrowBurst; spin: ThrowSpin; face?: number; tint?: number }

export type OrbitModel = 'gem' | 'lean-cup' | 'barrel';
/** How a circling thing flies when thrown: a gem, a double cup, or the model itself tumbling (a barrel). */
export const ORBIT_SHOT: Record<OrbitModel, 'gem' | 'cup' | 'prop'> = { gem: 'gem', 'lean-cup': 'cup', barrel: 'prop' };

export type BossAttackKind = 'slam' | 'boulder' | 'roar' | 'volley' | 'summon' | 'blink' | 'roots' | 'sweep' | 'breath' | 'charge' | 'bite' | 'logthrow' | 'punch' | 'grab' | 'cupmortar' | 'cupvolley' | 'snowstorm' | 'web' | 'webdrop' | 'hop' | 'kaleido' | 'eyebeam' | 'mirror' | 'glare' | 'thorns' | 'rainbow' | 'diamond' | 'tentacle' | 'ink' | 'whirlpool' | 'grove' | 'lash' | 'seize' | 'erupt' | 'matrix';

export interface BossAttack {
  kind: BossAttackKind; range: number; windup: number; recover: number; weight: number;
  /** The fight phase (by health, thirds: combat/Gerald.bossPhase) from which it is used; 1 when unset. */
  from?: 1 | 2 | 3;
}

export interface DropEntry { itemId: string; chance: number }

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  maxHp: number;
  def: number;
  atk: number;
  speed: number;
  element: Element;
  hover: number;
  bodyRadius: number;
  height: number;
  brain: BrainParams;
  respawn: number;
  boss?: boolean;
  title?: string;
  attacks?: BossAttack[];
  flying?: boolean;
  scale?: number;
  shards: [number, number];
  drops?: DropEntry[];
  /** Who its 'summon' attack calls (its own place's mobs; fog beasts if unset). */
  summons?: EnemyKind;
  /** Keeps the mob near its spawn (water-bound bosses). */
  leash?: number;
  /** Heavy walker: footsteps shake the camera and puff dust. */
  stomp?: boolean;
  /** Wading: the feet never sink below this world height (stands in water with its body above it). */
  floatAt?: number;
  /**
   * Lies on the bottom of its water while calm and rises when it fights until only the top `eyes` metres of it are out
   * (the crocodiles, the playtest of 2026-11-22: "at the bottom of the river, not at the top"). `floatAt` is the water line.
   */
  lurk?: { eyes: number };
  /** Sits at its spot (its spawn's yaw) until the player comes near, then gets up to fight; sits back down at home. */
  seated?: boolean;
  /** Falls apart into a heap of bones when it dies (instead of a death clip). */
  collapse?: boolean;
  /** Ignores the player until hit (then fights until it loses them). */
  neutral?: boolean;
  /** Never fights back; still dies when hit (decorative flyers you can shoot). */
  passive?: boolean;
  /** Its arms: this model, eight of it skinned to bone chains round its body (Big Gerald reborn: render/GeraldArms.ts). */
  arms?: string;
  /** Never leaves this disc (the Lake Lurker's pond): it goes along the edge instead. */
  keepIn?: { x: number; z: number; r: number };
  /** A thing to play with, not a creature (the Pit's frogs): whirled and thrown, never eaten by a black hole. */
  prop?: boolean;
  /** Wings that beat (a clip-less flyer): the root bone of each wing, how far (radians) and how often (Hz). */
  wings?: { right: string; left: string; amp: number; rate: number };
  /** Flying: never lower than this height above the ground under it (or above the hero, if higher), metres. */
  flyAbove?: number;
  /** A body that is not a model: a living bubble of lean (render/LeanBubble), `bodyRadius` across; or a `proxy`, the
   *  hit body of something the world draws and moves itself (the moon-shell snail, World.snailBehaviour). */
  body?: 'bubble' | 'proxy';
  /** What a bubble is of, when not moonsap (render/LeanBubble): magma, a blob of the Star Sea's lava. */
  bubble?: 'magma';
  /** Slag with the fire still in it (render/Materials patchMolten): its body dark and cooling, its cracks glowing. */
  molten?: boolean;
  /** You can stand on it (combat/Solid): a cylinder `r` metres wide whose top is `top` metres over its feet. */
  solid?: { r: number; top: number };
  /** A seated giant's sweep, metres from its feet (arms and weapon at full swing): trees and landmarks keep beyond it (World.ts). */
  reach?: number;
  /** Drawn as the dream sees it: every colour at once (render/Materials patchTrippy). */
  trippy?: boolean;
  /**
   * A giant eye (the Blood Eye): the body tilts so its own painted pupil looks at the hero. `axis` is the way the eye
   * looks (x, y of a unit vector, z forward): blood-eye.glb's painted pupil is centred on (0.03, 0.22), so the eye
   * looks 19 degrees up. (A drawn iris laid over it was removed on 2026-11-14: it read as
   * a second pupil.)
   */
  eye?: { axis: [number, number] };
  /** Colour of its eye beam (default the dream's cyan). */
  beamColor?: number;
  /** Its texture glows (emissive from its own colours) at this strength: the Blood Eye burns in the night. */
  glow?: number;
  /** Things circling it (a model, this many): its 'diamond' attack throws the one nearest the hero (ORBIT_SHOT). */
  /** What circles it, how far out (m, default 1.6) and how high over its feet (default 1.5), at what size (default 1). */
  orbit?: { model: OrbitModel; count: number; radius?: number; height?: number; size?: number };
  /** Its body is one unrigged octopus mesh whose arms move in the shader (combat/OctopusBody). */
  tentacles?: boolean;
  /** What its volley and its boulder throw instead of a plain bolt (combat/Throws). */
  throws?: ThrowLook;
  /** Lines it says (ids in data/voices): when it spots you, as it throws, as it dies, and when you fall. */
  voices?: { aggro: string[]; attack: string[]; death: string[]; win: string[] };
  /** The body it wears (a data/models id) when that is not its kind's own: several kinds share one file (modelOf). */
  model?: string;
  /** Its body's colours multiplied by this one (a shirt of another colour on a shared body), its glow with them. */
  tint?: number;
  /**
   * It catches fire: carrying the blood aura it is burning (combat/Typos.burning): slowed, losing health, lighting its
   * neighbours, leaving a small fire where it falls. Sir Aldric's blade, any burning ground and any fire spell light it.
   */
  flammable?: boolean;
  /** One of many at once: its bar shows only once it is wounded, it casts no shadow, and far or out of view its bones move every second or third frame. */
  horde?: boolean;
  /** A wave's runner: the host's copy of its kind's def, faster and frailer (combat/Typos.runnerOf); the spawn message says so. */
  runner?: boolean;
}

/** The data/models id of the body a mob wears: its own kind's, unless its def names another (EnemyDef.model). */
export function modelOf(def: Pick<EnemyDef, 'kind' | 'model'>): string {
  return def.model ?? def.kind;
}

/** The Styro-Ghouls' high, autotuned lines (the user's script). */
const GHOUL_VOICES = {
  aggro: ['ghoul-aggro-1', 'ghoul-aggro-2'],
  attack: ['ghoul-attack-1', 'ghoul-attack-2', 'ghoul-attack-3'],
  death: ['ghoul-death-1', 'ghoul-death-2'],
  win: ['ghoul-win-1', 'ghoul-win-2'],
};

/**
 * A typo (round 11, ztryfu's DhGcxAGzOlX "typos wave test" and Dg-6zsGzvl- "typos infect"): a zombie of the Glyph
 * Gorge in ordinary clothes. Slow and frail, it lunges to grab and bites; it reads as glyphs by its own light (`glow`:
 * a dark body is sparse dots in the text pass); it burns (`flammable`) and comes in numbers (`horde`).
 */
const TYPO: Omit<EnemyDef, 'kind' | 'name'> = {
  maxHp: 240, def: 10, atk: 46, speed: 0.7, element: 'rot', hover: 0, bodyRadius: 0.4, height: 1.75,
  brain: { aggroRange: 16, attackRange: 1.8, windup: 0.45, recover: 0.9, attackCooldown: 0.9 }, respawn: 90, leash: 60, shards: [1, 3],
  attacks: [{ kind: 'grab', range: 2.6, windup: 0.5, recover: 0.9, weight: 2 }, { kind: 'bite', range: 1.8, windup: 0.45, recover: 0.8, weight: 3 }],
  glow: 0.85, flammable: true, horde: true,
};

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  // (The infected wear the reel's shirts, DhGcxAGzOlX: the striped body as it was made, black and white, and in teal
  // and in gold. The fifth look, 2026-12-27: "copy exactly how it is on the reels i sent you". They were every one a
  // sickly green for a day, from the third look of 12-26, when a typo was a dozen coarse cells of text and only a
  // colour could say what it was; at the reels' cell the text pass draws each in its own colours, AsciiPass TYPO_INK.)
  typo: { ...TYPO, kind: 'typo', name: 'Typo', model: 'typo-stripe' },
  'typo-teal': { ...TYPO, kind: 'typo-teal', name: 'Typo', model: 'typo-stripe', tint: 0x48e8c8 },
  'typo-gold': { ...TYPO, kind: 'typo-gold', name: 'Typo', model: 'typo-stripe', tint: 0xf2d058 },
  // A pilgrim the typos got to (the "Typos infect" scene): his own body, turned, in his own red or blue.
  'typo-red': { ...TYPO, kind: 'typo-red', name: 'Typo', model: 'pilgrim-red' },
  'typo-blue': { ...TYPO, kind: 'typo-blue', name: 'Typo', model: 'pilgrim-blue' },
  // The huge blue cyclops wading at the eye pool beside the hamlet (#28): minds his own business until hit, then
  // stamps, throws stones, and sweeps the bank with the yellow beam of his eye.
  cyclops: {
    kind: 'cyclops', stomp: true, name: 'The Cyclops', title: 'Who Wades the Eye', maxHp: 8800, def: 85, atk: 160, speed: 2.4, element: 'stone', hover: 0, bodyRadius: 2.2, height: 9, boss: true,
    // A flaming boulder (the boulder was a 10 m pale glow: the playtest of 2026-11-14).
    throws: { model: 'boulder', size: 1.8, trail: 'fire', burst: 'crater', spin: 'tumble' },
    neutral: true, floatAt: 0.9, beamColor: 0xffd23a, glow: 1.1,
    brain: { aggroRange: 22, attackRange: 7, windup: 1.0, recover: 1.4, attackCooldown: 1.0 }, respawn: 300, leash: 8, shards: [200, 300],
    attacks: [{ kind: 'slam', range: 8, windup: 1.0, recover: 1.4, weight: 3 }, { kind: 'boulder', range: 24, windup: 1.0, recover: 1.1, weight: 2 }, { kind: 'eyebeam', range: 26, windup: 1.1, recover: 1.3, weight: 2 }, { kind: 'roar', range: 14, windup: 1.0, recover: 1.4, weight: 1 }],
    drops: [{ itemId: 'moon-dew', chance: 1 }, { itemId: 'rune-shard', chance: 1 }],
  },
  // The cyclops at the end of the Alley of Graves (01.16.54), before the gothic tower: he throws the graves.
  'cyclops-lord': {
    kind: 'cyclops-lord', stomp: true, name: 'The Grave Cyclops', title: 'Keeper of the Alley', maxHp: 4400, def: 55, atk: 175, speed: 3.0, element: 'stone', hover: 0, bodyRadius: 1.9, height: 7, boss: true,
    throws: { model: 'boulder', size: 2.3, trail: 'fire', burst: 'crater', spin: 'tumble' },
    beamColor: 0xffd23a, glow: 1.0,
    brain: { aggroRange: 24, attackRange: 6, windup: 0.9, recover: 1.3, attackCooldown: 0.9 }, respawn: 300, leash: 22, shards: [260, 360],
    attacks: [{ kind: 'slam', range: 7, windup: 0.9, recover: 1.3, weight: 3 }, { kind: 'boulder', range: 24, windup: 0.9, recover: 1.0, weight: 3 }, { kind: 'eyebeam', range: 26, windup: 1.0, recover: 1.2, weight: 2 }, { kind: 'roar', range: 14, windup: 1.0, recover: 1.4, weight: 1 }],
    drops: [{ itemId: 'star-chart', chance: 1 }, { itemId: 'moon-dew', chance: 1 }],
  },
  // The giant red spiky eyeball over the chasm (01.32.26): it watches the causeway, burns it with its stare, throws
  // its thorns, and pins whoever meets its glare.
  'blood-eye': {
    kind: 'blood-eye', name: 'The Blood Eye', title: 'That Watches the Chasm', maxHp: 7600, def: 60, atk: 150, speed: 3.5, element: 'blood', hover: 0, bodyRadius: 2.6, height: 6, boss: true,
    flying: true, flyAbove: 14, floatAt: 10, eye: { axis: [0.035, 0.32] }, beamColor: 0xff2a2a, glow: 1.0,
    brain: { aggroRange: 34, attackRange: 30, windup: 1.0, recover: 1.2, attackCooldown: 0.9, preferredRange: 16 }, respawn: 300, leash: 40, shards: [220, 320],
    attacks: [{ kind: 'eyebeam', range: 30, windup: 1.0, recover: 1.2, weight: 3 }, { kind: 'thorns', range: 26, windup: 1.0, recover: 1.2, weight: 2 }, { kind: 'glare', range: 30, windup: 1.4, recover: 1.0, weight: 2 }],
    drops: [{ itemId: 'lurker-eye', chance: 1 }, { itemId: 'star-chart', chance: 1 }],
  },
  // The wizard in a rainbow robe who flies in the frog's dream (01.32.45): his ribbons and spells, when they touch you,
  // send the whole world swirling.
  'trip-wizard': {
    kind: 'trip-wizard', name: 'The Prism Wizard', title: 'Who Paints the Trip', maxHp: 4200, def: 50, atk: 115, speed: 4.5, element: 'astral', hover: 0, bodyRadius: 0.7, height: 1.9, boss: true,
    flying: true, flyAbove: 5, trippy: true,
    brain: { aggroRange: 28, attackRange: 24, windup: 0.9, recover: 1.0, attackCooldown: 0.7, preferredRange: 13 }, respawn: 25, leash: 60, shards: [260, 340],
    attacks: [{ kind: 'rainbow', range: 26, windup: 0.9, recover: 1.0, weight: 3 }, { kind: 'kaleido', range: 26, windup: 1.0, recover: 1.0, weight: 2 }, { kind: 'blink', range: 20, windup: 0.5, recover: 0.4, weight: 1 }],
    drops: [{ itemId: 'star-chart', chance: 1 }],
  },
  // Bubbles of lean come alive in the giant cups of the kingdom: they bob about in the lean and leap at you.
  'lean-bubble': {
    kind: 'lean-bubble', name: 'Moonsap Bubble', maxHp: 260, def: 10, atk: 58, speed: 3.2, element: 'astral', hover: 0, bodyRadius: 0.7, height: 1.4, body: 'bubble',
    brain: { aggroRange: 9, attackRange: 5, windup: 0.5, recover: 1.0, attackCooldown: 0.7 }, respawn: 45, leash: 4.2, shards: [3, 6],
    attacks: [{ kind: 'hop', range: 5, windup: 0.5, recover: 1.0, weight: 1 }],
  },
  // The Star Sea's own (the playtest of 2026-12-27, the fifth look: "there should be a few mobs around there like lava
  // mobs"): bodies the game has, molten. A troll of cooling slag, the gorge troll's body at a mob's size, who slams
  // and throws burning rock; and blobs of the lava itself, hopped out onto the shore.
  'magma-troll': {
    kind: 'magma-troll', stomp: true, name: 'Magma Troll', maxHp: 1500, def: 60, atk: 115, speed: 3.4, element: 'blood', hover: 0, bodyRadius: 0.95, height: 2.3, molten: true,
    throws: { model: 'boulder', size: 0.9, trail: 'fire', burst: 'crater', spin: 'tumble' },
    brain: { aggroRange: 14, attackRange: 3.2, windup: 0.6, recover: 1.1, attackCooldown: 0.8 }, respawn: 60, leash: 14, shards: [14, 22],
    attacks: [{ kind: 'slam', range: 3.6, windup: 0.7, recover: 1.2, weight: 3 }, { kind: 'boulder', range: 16, windup: 0.9, recover: 1.0, weight: 2 }],
  },
  'lava-blob': {
    kind: 'lava-blob', name: 'Lava Blob', maxHp: 320, def: 14, atk: 70, speed: 3.2, element: 'blood', hover: 0, bodyRadius: 0.7, height: 1.4, body: 'bubble', bubble: 'magma',
    brain: { aggroRange: 9, attackRange: 5, windup: 0.5, recover: 1.0, attackCooldown: 0.7 }, respawn: 45, leash: 4.2, shards: [4, 8],
    attacks: [{ kind: 'hop', range: 5, windup: 0.5, recover: 1.0, weight: 1 }],
  },
  // The Frog King as he really is, in his dream: a seven-metre god of every colour, floating over the fractal floor.
  // Rings of tripping orbs, a sweeping stare, a leap that lands where you stand, and reflections of himself.
  'dmt-entity': {
    kind: 'dmt-entity', name: 'The Frog God', title: 'Who Dreams You Back', maxHp: 3400, def: 50, atk: 110, speed: 3, element: 'astral', hover: 0.5, bodyRadius: 2.4, height: 7, boss: true, trippy: true, solid: { r: 3.2, top: 5.4 },
    brain: { aggroRange: 55, attackRange: 30, windup: 1.0, recover: 1.1, attackCooldown: 0.6, preferredRange: 11 }, respawn: 20, leash: 60, shards: [420, 520],
    attacks: [
      { kind: 'kaleido', range: 30, windup: 1.0, recover: 1.0, weight: 3 },
      { kind: 'eyebeam', range: 26, windup: 0.9, recover: 1.2, weight: 2 },
      { kind: 'hop', range: 22, windup: 0.9, recover: 1.3, weight: 2 },
      { kind: 'mirror', range: 30, windup: 1.2, recover: 1.4, weight: 1 },
    ],
    // (No Third Eye here: the quest graph hands it over once, on the first kill, data/quests.ts trip 'god'.)
    drops: [{ itemId: 'moon-dew', chance: 1 }],
  },
  // The chapel on spider legs (DdmvaMvMvS4): it stalks the kingdom's snowfield past the graves on its own legs (no longer
  // hung in the sky over the island's west rim, 2026-11-03: dangling legs read as broken), and when you come near it spits webs that pin you where you stand and drops nets over where you are.
  spiderchapel: {
    kind: 'spiderchapel', name: 'The Spider Chapel', title: 'That Walks the Snow', maxHp: 9500, def: 85, atk: 140, speed: 4.5, element: 'fog', hover: 4.5, bodyRadius: 7, height: 28, boss: true,
    brain: { aggroRange: 18, attackRange: 18, windup: 1.0, recover: 1.4, attackCooldown: 1.2, preferredRange: 14 }, respawn: 360, leash: 60, shards: [260, 360],
    attacks: [{ kind: 'web', range: 36, windup: 1.0, recover: 1.4, weight: 3 }, { kind: 'webdrop', range: 30, windup: 1.2, recover: 1.5, weight: 2 }],
    drops: [{ itemId: 'star-chart', chance: 1 }, { itemId: 'rune-shard', chance: 1 }],
  },
  // Yung Lune's kingdom: short purple imps with leaking double cups on their backs, lobbing cups like mortar shells.
  'styro-ghoul': {
    kind: 'styro-ghoul', name: 'Styro-Ghoul', maxHp: 640, def: 28, atk: 66, speed: 3.6, element: 'astral', hover: 0, bodyRadius: 0.5, height: 1.25,
    brain: { aggroRange: 16, attackRange: 15, windup: 0.9, recover: 1.0, attackCooldown: 0.8, preferredRange: 9 }, respawn: 60, leash: 18, shards: [8, 14],
    attacks: [{ kind: 'cupmortar', range: 16, windup: 0.9, recover: 1.1, weight: 1 }],
    drops: [{ itemId: 'moon-dew', chance: 0.25 }], voices: GHOUL_VOICES,
  },
  // Their boss, enthroned in the domed pavilion: gets up when you come in and fills the room with exploding cups.
  'lean-chucker': {
    kind: 'lean-chucker', name: 'The Sap-Chucker', title: 'Who Holds the Pavilion', maxHp: 5200, def: 70, atk: 120, speed: 3.2, element: 'astral', hover: 0, bodyRadius: 0.8, height: 1.9, boss: true,
    brain: { aggroRange: 14, attackRange: 18, windup: 1.0, recover: 1.2, attackCooldown: 0.8, preferredRange: 8 }, respawn: 200, leash: 22, shards: [150, 220], seated: true,
    attacks: [{ kind: 'cupvolley', range: 20, windup: 1.0, recover: 1.3, weight: 3 }, { kind: 'cupmortar', range: 20, windup: 0.8, recover: 1.0, weight: 2 }, { kind: 'sweep', range: 5, windup: 0.6, recover: 1.0, weight: 1 }],
    drops: [{ itemId: 'rune-shard', chance: 1 }, { itemId: 'moon-dew', chance: 1 }], voices: GHOUL_VOICES,
  },
  // Old Hollowstaff on the bucket street (DeaqHWJBBPw's skeleton wizard): double cups of lean circle him (they were
  // diamonds; the playtest of 2026-11-12 asked for cups), and the one nearest you is thrown at you; it fills back in a
  // few seconds.
  'diamond-wizard': {
    kind: 'diamond-wizard', name: 'Old Hollowstaff', title: 'Who Throws His Cups', maxHp: 4800, def: 60, atk: 115, speed: 3.0, element: 'astral', hover: 0, bodyRadius: 0.7, height: 1.9, boss: true,
    brain: { aggroRange: 15, attackRange: 18, windup: 0.6, recover: 0.6, attackCooldown: 0.5, preferredRange: 9 }, respawn: 220, leash: 18, shards: [140, 210],
    attacks: [{ kind: 'diamond', range: 20, windup: 0.5, recover: 0.5, weight: 5 }, { kind: 'blink', range: 12, windup: 0.5, recover: 0.4, weight: 1 }, { kind: 'sweep', range: 3, windup: 0.6, recover: 1.0, weight: 1 }],
    drops: [{ itemId: 'rune-shard', chance: 1 }, { itemId: 'star-chart', chance: 0.4 }], collapse: true, orbit: { model: 'lean-cup', count: 9 },
  },
  // Yung Lune himself, off his throne when you challenge him: digital snow, cups, his ghouls.
  'rift-king': {
    kind: 'rift-king', summons: 'styro-ghoul', name: 'Yung Lune', title: 'King of the Sad Side of the World', maxHp: 9000, def: 80, atk: 135, speed: 3.6, element: 'astral', hover: 0, bodyRadius: 0.7, height: 1.85, boss: true,
    // Diamonds (the Lune Quarter's own sparkle), cut and glinting.
    throws: { model: 'gem', size: 0.8, trail: 'sparkle', burst: 'shatter', spin: 'tumble', tint: 0x8fc8ff },
    brain: { aggroRange: 34, attackRange: 14, windup: 1.0, recover: 1.2, attackCooldown: 0.7, preferredRange: 7 }, respawn: 1e9, leash: 45, shards: [300, 400],
    attacks: [{ kind: 'snowstorm', range: 24, windup: 1.2, recover: 1.0, weight: 3 }, { kind: 'cupmortar', range: 20, windup: 0.8, recover: 1.0, weight: 2 }, { kind: 'summon', range: 30, windup: 1.3, recover: 1.5, weight: 1 }, { kind: 'volley', range: 18, windup: 0.9, recover: 1.0, weight: 2 }],
    drops: [{ itemId: 'moon-dew', chance: 1 }],
  },
  // DdjlyzyOcnK: the skeletons warming their bones at the campfire; they get up when you come close.
  skeleton: {
    kind: 'skeleton', name: 'Campfire Skeleton', maxHp: 560, def: 22, atk: 72, speed: 3.2, element: 'fog', hover: 0, bodyRadius: 0.45, height: 1.75,
    brain: { aggroRange: 10, attackRange: 1.9, windup: 0.55, recover: 0.9, attackCooldown: 0.6 }, respawn: 90, leash: 16, shards: [6, 12],
    drops: [{ itemId: 'old-bone', chance: 1 }, { itemId: 'old-bone', chance: 0.5 }], seated: true, collapse: true,
  },
  // Sir Bonesworth risen from the castle hall's throne to defend it (Adventures.challengeKeeper): one hit breaks him.
  'throne-keeper': {
    kind: 'throne-keeper', name: 'Sir Bonesworth', title: 'Keeper of the Throne', maxHp: 1, def: 0, atk: 40, speed: 2.2, element: 'fog', hover: 0, bodyRadius: 0.45, height: 1.75,
    brain: { aggroRange: 14, attackRange: 2.0, windup: 1.1, recover: 1.2, attackCooldown: 1.4 }, respawn: 1e9, leash: 12, shards: [20, 30],
    drops: [{ itemId: 'bonesworth-crown', chance: 1 }], collapse: true,
  },
  // Out of the ground of the Alley of Graves while you walk it (CombatSystem.updateGraveRising): never respawned.
  'grave-skeleton': {
    kind: 'grave-skeleton', name: 'Risen Skeleton', maxHp: 420, def: 18, atk: 64, speed: 3.0, element: 'fog', hover: 0, bodyRadius: 0.45, height: 1.75,
    brain: { aggroRange: 12, attackRange: 1.9, windup: 0.55, recover: 0.9, attackCooldown: 0.7 }, respawn: 120, leash: 22, shards: [3, 7],
    drops: [{ itemId: 'old-bone', chance: 0.4 }], collapse: true,
  },
  // Round 9 (2026-11-10), from the reels: the hooded figure with the armoured gauntlet from the gothic archway
  // (DdnJDwBMUoj) haunting the dead wood and the gorge rim; the brown-robed hermit who lifts a fire brazier
  // (DdyN2PNyIxb) on the peak's flank and the Frost March; the red-caped knight of the vale's street (Dd5Bqt7vQ5T).
  'archway-shade': {
    kind: 'archway-shade', name: 'Archway Shade', maxHp: 720, def: 32, atk: 92, speed: 3.4, element: 'fog', hover: 0, bodyRadius: 0.5, height: 2.0,
    brain: { aggroRange: 13, attackRange: 2.4, windup: 0.5, recover: 1.0, attackCooldown: 0.7 }, respawn: 90, leash: 22, shards: [10, 18],
    drops: [{ itemId: 'old-bone', chance: 0.4 }, { itemId: 'moon-dew', chance: 0.25 }],
  },
  'brazier-hermit': {
    kind: 'brazier-hermit', name: 'Brazier Hermit', maxHp: 620, def: 26, atk: 84, speed: 3.0, element: 'blood', hover: 0, bodyRadius: 0.5, height: 1.9,
    brain: { aggroRange: 12, attackRange: 2.4, windup: 0.55, recover: 1.0, attackCooldown: 0.8 }, respawn: 90, leash: 20, shards: [8, 16],
    drops: [{ itemId: 'moon-dew', chance: 0.35 }],
  },
  'vale-knight': {
    kind: 'vale-knight', name: 'Vale Knight', maxHp: 950, def: 46, atk: 104, speed: 3.6, element: 'lunar', hover: 0, bodyRadius: 0.5, height: 1.9,
    brain: { aggroRange: 12, attackRange: 2.4, windup: 0.5, recover: 0.9, attackCooldown: 0.7 }, respawn: 120, leash: 22, shards: [12, 22],
    drops: [{ itemId: 'beast-fang', chance: 0.3 }, { itemId: 'moon-dew', chance: 0.3 }],
  },
  // The Glyph Gorge's church street (Df_JH2FhK_G, DgDis3ozpku): the dokkaebi, a Korean vampire in a gat with a pale
  // sword. Its power is ztryfu's: the world tears and turns to green text (Matrix vision) and it dashes through it,
  // three blinks round the hero leaving afterimages, each ending in a cut.
  dokkaebi: {
    kind: 'dokkaebi', name: 'Dokkaebi', maxHp: 980, def: 40, atk: 102, speed: 3.8, element: 'astral', hover: 0, bodyRadius: 0.5, height: 1.9,
    brain: { aggroRange: 14, attackRange: 2.6, windup: 0.5, recover: 0.9, attackCooldown: 0.8 }, respawn: 120, leash: 18, shards: [14, 24],
    attacks: [{ kind: 'sweep', range: 2.8, windup: 0.5, recover: 0.9, weight: 4 }, { kind: 'matrix', range: 12, windup: 0.6, recover: 1.2, weight: 1 }, { kind: 'blink', range: 9, windup: 0.4, recover: 0.4, weight: 1 }],
    drops: [{ itemId: 'moon-dew', chance: 0.35 }],
  },
  // The castle at the end of the Alley of Graves (the playtest of 2026-11-14: "add some witchcraft, necromancy, skeleton
  // mobs on and around the mountain castle"): necromancers in the reel's hooded robes, purple bolts, raising the risen
  // dead; witches on the castle's rock who never walk (their model has no rig: a walk only slid them along) but hex the
  // ground under you and throw green bolts.
  necromancer: {
    kind: 'necromancer', summons: 'grave-skeleton', name: 'Grave Necromancer', maxHp: 900, def: 34, atk: 96, speed: 3.0, element: 'astral', hover: 0, bodyRadius: 0.5, height: 2.0,
    // Skulls in violet witchfire, teeth first.
    throws: { model: 'giant-skull', size: 0.75, trail: 'witchfire', burst: 'witchfire', spin: 'face' },
    brain: { aggroRange: 14, attackRange: 14, windup: 0.7, recover: 1.0, attackCooldown: 0.9, preferredRange: 8 }, respawn: 120, leash: 14, shards: [14, 24],
    attacks: [{ kind: 'volley', range: 14, windup: 0.8, recover: 1.0, weight: 3 }, { kind: 'summon', range: 16, windup: 1.2, recover: 1.5, weight: 1 }, { kind: 'blink', range: 8, windup: 0.4, recover: 0.4, weight: 1 }, { kind: 'sweep', range: 2.6, windup: 0.6, recover: 1.0, weight: 2 }],
    drops: [{ itemId: 'old-bone', chance: 0.6 }, { itemId: 'moon-dew', chance: 0.3 }], glow: 0.35,
  },
  'grave-witch': {
    kind: 'grave-witch', name: 'Grave Witch', maxHp: 700, def: 26, atk: 88, speed: 0, element: 'rot', hover: 0, bodyRadius: 0.5, height: 1.85,
    // Her brews, bottle and all: they smash and pool poison where they land.
    throws: { model: 'potion-bottle', size: 0.7, trail: 'poison', burst: 'poison', spin: 'tumble', tint: 0x6aff3a },
    brain: { aggroRange: 16, attackRange: 18, windup: 0.8, recover: 1.2, attackCooldown: 1.1, preferredRange: 10 }, respawn: 120, leash: 4, shards: [12, 20],
    attacks: [{ kind: 'roots', range: 18, windup: 0.9, recover: 1.2, weight: 3 }, { kind: 'volley', range: 16, windup: 0.8, recover: 1.0, weight: 2 }],
    drops: [{ itemId: 'moon-dew', chance: 0.4 }], glow: 0.35,
  },
  // The giant who hauls logs on his back: leave him be and he walks his road; hit him and he throws the logs.
  // The moon-shell snail (playtest 2026-11-18, round 4: "should be attackable and have health"): the walking landmark
  // keeps its crawl, its rings and its solid shell; this is its health, carried along over its shell.
  moonsnail: {
    kind: 'moonsnail', name: 'The Moon-Shell Colossus', title: 'Who Crawls the Frost', maxHp: 9000, def: 120, atk: 0, speed: 0, element: 'lunar', hover: 0, bodyRadius: 5, height: 9, boss: true,
    passive: true, body: 'proxy',
    brain: { aggroRange: 0, attackRange: 0, windup: 1, recover: 1, attackCooldown: 9 }, respawn: 240, shards: [160, 240],
    drops: [{ itemId: 'moon-dew', chance: 1 }, { itemId: 'rune-shard', chance: 1 }],
  },
  loggiant: {
    kind: 'loggiant', stomp: true, name: 'The Log Giant', title: 'Who Carries the Forest', maxHp: 5400, def: 80, atk: 135, speed: 2.1, element: 'stone', hover: 0, bodyRadius: 1.2, height: 4.2, boss: true,
    brain: { aggroRange: 24, attackRange: 4, windup: 0.8, recover: 1.2, attackCooldown: 0.9 }, respawn: 180, leash: 34, shards: [120, 180], neutral: true,
    attacks: [{ kind: 'logthrow', range: 26, windup: 1.0, recover: 1.3, weight: 3 }, { kind: 'punch', range: 4.4, windup: 0.6, recover: 1.0, weight: 3 }, { kind: 'grab', range: 3.4, windup: 0.7, recover: 1.7, weight: 2 }],
    drops: [{ itemId: 'moon-dew', chance: 1 }, { itemId: 'rune-shard', chance: 1 }],
  },
  // DeaqHWJBBPw: white buckets with grinning faces, full of blue crystals, scuttling on skeletal legs.
  bucket: {
    kind: 'bucket', name: 'Bucket Mimic', maxHp: 520, def: 25, atk: 62, speed: 3.4, element: 'stone', hover: 0, bodyRadius: 0.5, height: 1.0,
    brain: { aggroRange: 10, attackRange: 2.0, windup: 0.4, recover: 0.8, attackCooldown: 0.5 }, respawn: 30, leash: 16, shards: [4, 9], drops: [{ itemId: 'rune-shard', chance: 0.4 }, { itemId: 'moon-dew', chance: 0.2 }],
  },
  // Round 6, the Lune Quarter. DeaqHWJBBPw: knights in faceted blue mail and gold chains walking Bucket Street.
  'mail-knight': {
    kind: 'mail-knight', name: 'Chain-Mail Knight', maxHp: 980, def: 55, atk: 88, speed: 3.0, element: 'stone', hover: 0, bodyRadius: 0.55, height: 1.95,
    brain: { aggroRange: 12, attackRange: 2.4, windup: 0.6, recover: 0.9, attackCooldown: 0.6 }, respawn: 60, leash: 18, shards: [8, 14],
    drops: [{ itemId: 'rune-shard', chance: 0.5 }],
  },
  // The sea king's castle in the Sunken City: fish-headed guards with tridents at its gate, anglerfish men in its lane.
  'fish-guard': {
    kind: 'fish-guard', neutral: true, name: 'Castle Fishguard', maxHp: 1100, def: 55, atk: 92, speed: 3.2, element: 'tide', hover: 0, bodyRadius: 0.55, height: 2.0,
    brain: { aggroRange: 10, attackRange: 2.6, windup: 0.6, recover: 0.9, attackCooldown: 0.6 }, respawn: 70, leash: 10, shards: [10, 16],
    drops: [{ itemId: 'rune-shard', chance: 0.4 }],
  },
  angler: {
    kind: 'angler', name: 'Deep Angler', maxHp: 900, def: 40, atk: 98, speed: 3.6, element: 'tide', hover: 0, bodyRadius: 0.55, height: 1.9,
    brain: { aggroRange: 9, attackRange: 2.4, windup: 0.5, recover: 0.8, attackCooldown: 0.5 }, respawn: 70, leash: 9, shards: [10, 16],
    drops: [{ itemId: 'moon-dew', chance: 0.3 }],
  },
  // DeOemU1BOZF: a knight in galaxy-patterned plate guarding the Skeleton Court's treasury.
  'galaxy-knight': {
    kind: 'galaxy-knight', stomp: true, name: 'Galaxy Knight', maxHp: 1900, def: 95, atk: 130, speed: 2.6, element: 'astral', hover: 0, bodyRadius: 0.7, height: 2.2,
    brain: { aggroRange: 12, attackRange: 3.0, windup: 0.8, recover: 1.0, attackCooldown: 0.7 }, respawn: 75, leash: 16, shards: [14, 24],
    drops: [{ itemId: 'star-chart', chance: 0.08 }, { itemId: 'rune-shard', chance: 0.7 }],
  },
  // Dd0wR9Jh2lH: a humanoid of blue crystal shards walking rippled sand.
  crystalsentry: {
    kind: 'crystalsentry', name: 'Crystal Sentry', maxHp: 1700, def: 90, atk: 120, speed: 3.2, element: 'stone', hover: 0, bodyRadius: 0.6, height: 1.95,
    brain: { aggroRange: 12, attackRange: 3.2, windup: 0.7, recover: 1.0, attackCooldown: 0.6 }, respawn: 45, leash: 20, shards: [12, 20], drops: [{ itemId: 'rune-shard', chance: 0.8 }],
  },
  // Ddn0A49tnW7: a red-eyed rider on a black horse with a burning mane, through the dead wood.
  emberrider: {
    kind: 'emberrider', stomp: true, name: 'The Ember Rider', title: 'Who Rides the Dead Wood', maxHp: 6200, def: 70, atk: 150, speed: 5.5, element: 'blood', hover: 0, bodyRadius: 1.3, height: 2.7, boss: true,
    brain: { aggroRange: 18, attackRange: 5, windup: 0.6, recover: 1.2, attackCooldown: 0.8 }, respawn: 200, leash: 30, shards: [140, 200],
    attacks: [{ kind: 'charge', range: 18, windup: 0.7, recover: 1.3, weight: 3 }, { kind: 'breath', range: 8, windup: 0.9, recover: 1.4, weight: 2 }, { kind: 'roar', range: 12, windup: 0.9, recover: 1.2, weight: 1 }],
    drops: [{ itemId: 'beast-fang', chance: 1 }, { itemId: 'moon-dew', chance: 1 }],
  },
  beast: {
    kind: 'beast', name: 'Fog Beast', maxHp: 650, def: 30, atk: 85, speed: 3.6, element: 'rot', hover: 0, bodyRadius: 0.5, height: 1.85,
    brain: { aggroRange: 12, attackRange: 2.6, windup: 0.45, recover: 1.1, attackCooldown: 0.7 }, respawn: 35, leash: 22, shards: [8, 16], drops: [{ itemId: 'beast-fang', chance: 0.5 }, { itemId: 'moon-dew', chance: 0.3 }],
  },
  passbeast: {
    kind: 'passbeast', stomp: true, name: 'The Pass Beast', title: 'Terror of the Mountain Pass', maxHp: 5200, def: 60, atk: 140, speed: 4.8, element: 'rot', hover: 0, bodyRadius: 1.4, height: 2.4, boss: true,
    brain: { aggroRange: 18, attackRange: 4, windup: 0.6, recover: 1.2, attackCooldown: 0.8 }, respawn: 180, leash: 28, shards: [120, 180],
    attacks: [{ kind: 'bite', range: 4, windup: 0.5, recover: 1.0, weight: 3 }, { kind: 'charge', range: 16, windup: 0.8, recover: 1.4, weight: 2 }, { kind: 'roar', range: 12, windup: 0.9, recover: 1.2, weight: 1 }],
    drops: [{ itemId: 'fang-cleaver', chance: 1 }, { itemId: 'beast-fang', chance: 1 }],
  },
  yeti: {
    kind: 'yeti', stomp: true, name: 'The Yeti', title: 'Lord of the Frozen Grove', maxHp: 7000, def: 80, atk: 160, speed: 3.4, element: 'lunar', hover: 0, bodyRadius: 1.3, height: 3.2, boss: true,
    // A chunk of ice off the March (a crystal, iced blue; the frosted rock stayed a dark rock), shedding snow.
    throws: { model: 'purple-crystal', size: 1.4, trail: 'frost', burst: 'frost', spin: 'tumble', tint: 0x9fd8ff },
    brain: { aggroRange: 18, attackRange: 4, windup: 0.8, recover: 1.3, attackCooldown: 0.9 }, respawn: 240, leash: 30, shards: [160, 240],
    attacks: [{ kind: 'slam', range: 5, windup: 0.9, recover: 1.4, weight: 3 }, { kind: 'boulder', range: 20, windup: 0.9, recover: 1.0, weight: 2 }, { kind: 'roar', range: 12, windup: 1.0, recover: 1.5, weight: 1 }],
    drops: [{ itemId: 'glacier-maul', chance: 1 }, { itemId: 'yeti-pelt', chance: 1 }, { itemId: 'moon-dew', chance: 1 }],
  },
  shade: {
    // (4.5 m, haunting the cathedral's nave: at 10 m out on the shore he towered over everything.)
    throws: { model: 'giant-skull', size: 0.85, trail: 'witchfire', burst: 'witchfire', spin: 'face' },
    kind: 'shade', name: 'The Horned Shade', title: 'Who Haunts the Cathedral', maxHp: 6200, def: 50, atk: 130, speed: 3.0, element: 'astral', hover: 0.3, bodyRadius: 1.5, height: 4.5, boss: true,
    brain: { aggroRange: 14, attackRange: 12, windup: 0.8, recover: 1.1, attackCooldown: 0.7, preferredRange: 7 }, respawn: 240, leash: 11, shards: [160, 240],
    attacks: [{ kind: 'volley', range: 14, windup: 0.9, recover: 1.0, weight: 3 }, { kind: 'summon', range: 16, windup: 1.2, recover: 1.6, weight: 1 }, { kind: 'blink', range: 10, windup: 0.5, recover: 0.4, weight: 2 }, { kind: 'sweep', range: 3, windup: 0.6, recover: 1.0, weight: 3 }],
    drops: [{ itemId: 'horn-staff', chance: 1 }, { itemId: 'shade-horn', chance: 1 }, { itemId: 'star-chart', chance: 0.5 }],
  },
  rivershade: {
    kind: 'rivershade', name: 'The River Shade', title: 'What Rises from the Water', maxHp: 3800, def: 40, atk: 110, speed: 2.4, element: 'tide', hover: 0.2, bodyRadius: 1.0, height: 3, boss: true, leash: 14,
    // Koi out of the river, flopping all the way.
    throws: { model: 'koi', size: 1.1, trail: 'water', burst: 'splash', spin: 'flop' },
    brain: { aggroRange: 15, attackRange: 13, windup: 0.8, recover: 1.0, attackCooldown: 0.8, preferredRange: 7 }, respawn: 200, shards: [90, 140],
    attacks: [{ kind: 'volley', range: 14, windup: 0.8, recover: 1.0, weight: 3 }, { kind: 'summon', range: 18, windup: 1.2, recover: 1.5, weight: 1 }, { kind: 'sweep', range: 4, windup: 0.6, recover: 0.9, weight: 2 }],
    drops: [{ itemId: 'tide-blade', chance: 1 }, { itemId: 'river-pearl', chance: 1 }],
  },
  warden: {
    kind: 'warden', stomp: true, name: 'The Antlered Warden', title: 'Who Wades the Great River', maxHp: 9000, def: 90, atk: 170, speed: 2.6, element: 'rot', hover: 0, bodyRadius: 1.8, height: 6.5, boss: true, leash: 26,
    brain: { aggroRange: 20, attackRange: 6, windup: 1.0, recover: 1.6, attackCooldown: 1.0 }, respawn: 300, shards: [220, 320],
    // Round 2 of the co-op playtest (2026-11-21): trees burst up round you (grove) and branches whip along a line (lash).
    attacks: [{ kind: 'roots', range: 16, windup: 1.1, recover: 1.6, weight: 2 }, { kind: 'grove', range: 18, windup: 1.0, recover: 1.5, weight: 3 }, { kind: 'sweep', range: 7, windup: 0.9, recover: 1.4, weight: 3 }, { kind: 'slam', range: 6, windup: 1.0, recover: 1.5, weight: 2 }, { kind: 'lash', range: 15, windup: 1.0, recover: 1.4, weight: 3 }],
    drops: [{ itemId: 'warden-bough', chance: 1 }, { itemId: 'warden-antler', chance: 1 }, { itemId: 'moon-dew', chance: 1 }],
  },
  wyrm: {
    // moon-wyrm.glb's smart rig has no clips: its wings (the upper side chains, measured) beat by hand.
    wings: { right: 'Bone_035', left: 'Bone_037', amp: 0.55, rate: 1.1 },
    kind: 'wyrm', name: 'The Moon Wyrm', title: 'That Circles the Lonely Towers', maxHp: 8000, def: 70, atk: 150, speed: 9, element: 'lunar', hover: 14, bodyRadius: 2.2, height: 3, boss: true, flying: true,
    brain: { aggroRange: 30, attackRange: 22, windup: 0.9, recover: 1.4, attackCooldown: 1.0, preferredRange: 13 }, respawn: 300, leash: 45, shards: [240, 340],
    attacks: [{ kind: 'breath', range: 20, windup: 1.1, recover: 1.5, weight: 3 }, { kind: 'charge', range: 30, windup: 0.8, recover: 1.6, weight: 2 }],
    drops: [{ itemId: 'wyrm-fang-blade', chance: 1 }, { itemId: 'wyrm-scale', chance: 1 }, { itemId: 'star-chart', chance: 1 }],
  },
  troll: {
    kind: 'troll', stomp: true, name: 'The Gorge Troll', title: 'Red-Eyed Keeper of the Chasm', maxHp: 6400, def: 85, atk: 150, speed: 4.6, element: 'stone', hover: 0, bodyRadius: 1.3, height: 3.2, boss: true, leash: 26,
    throws: { model: 'boulder', size: 1.7, trail: 'fire', burst: 'crater', spin: 'tumble' },
    brain: { aggroRange: 18, attackRange: 4.5, windup: 0.7, recover: 1.2, attackCooldown: 0.8 }, respawn: 240, shards: [150, 220],
    attacks: [{ kind: 'slam', range: 5, windup: 0.8, recover: 1.3, weight: 3 }, { kind: 'charge', range: 18, windup: 0.7, recover: 1.4, weight: 2 }, { kind: 'boulder', range: 20, windup: 0.9, recover: 1.0, weight: 2 }],
    drops: [{ itemId: 'troll-club', chance: 1 }, { itemId: 'troll-hide', chance: 1 }, { itemId: 'moon-dew', chance: 1 }],
  },
  lurker: {
    kind: 'lurker', name: 'The Lake Lurker', title: 'What Watches from the Shallows', maxHp: 5200, def: 55, atk: 125, speed: 2.2, element: 'tide', hover: 0, floatAt: 0.6, bodyRadius: 1.2, height: 2.8, boss: true, leash: 8,
    // He roams his pond (round 2 of the co-op playtest, 2026-11-21: his patrol, ENEMY_SPAWNS) and never leaves it.
    keepIn: { x: -18, z: -18, r: 10.5 },
    // Lily pads off its own pond, spun flat like plates.
    throws: { model: 'lily-pad', size: 0.6, trail: 'water', burst: 'splash', spin: 'frisbee' },
    brain: { aggroRange: 14, attackRange: 12, windup: 0.8, recover: 1.0, attackCooldown: 0.8, preferredRange: 7 }, respawn: 220, shards: [130, 200],
    attacks: [{ kind: 'volley', range: 14, windup: 0.8, recover: 1.0, weight: 3 }, { kind: 'sweep', range: 4, windup: 0.6, recover: 0.9, weight: 2 }, { kind: 'summon', range: 16, windup: 1.2, recover: 1.5, weight: 1 }],
    drops: [{ itemId: 'tide-hook', chance: 1 }, { itemId: 'moonstring-bow', chance: 1 }, { itemId: 'lurker-eye', chance: 1 }],
  },
  marshdemon: {
    kind: 'marshdemon', name: 'The Marsh Sovereign', title: 'Four Horns of the Flooded Nave', maxHp: 8600, def: 90, atk: 165, speed: 2.0, element: 'astral', hover: 0, bodyRadius: 1.6, height: 5, boss: true, leash: 16,
    brain: { aggroRange: 18, attackRange: 10, windup: 0.9, recover: 1.3, attackCooldown: 0.9, preferredRange: 5 }, respawn: 300, shards: [220, 320],
    attacks: [{ kind: 'sweep', range: 7, windup: 0.8, recover: 1.2, weight: 3 }, { kind: 'breath', range: 16, windup: 1.1, recover: 1.5, weight: 3 }, { kind: 'roar', range: 12, windup: 1.0, recover: 1.4, weight: 1 }, { kind: 'summon', range: 18, windup: 1.2, recover: 1.6, weight: 1 }],
    drops: [{ itemId: 'horned-glaive', chance: 1 }, { itemId: 'demon-horn', chance: 1 }, { itemId: 'star-chart', chance: 0.5 }],
  },
  hollowking: {
    // (25 m seated: a king the size of a hill.)
    throws: { model: 'giant-skull', size: 1.1, trail: 'witchfire', burst: 'witchfire', spin: 'face' },
    kind: 'hollowking', name: 'The Hollow King', title: 'Whose Heart Is a Kingdom', maxHp: 12000, def: 110, atk: 180, speed: 0, element: 'astral', hover: 0, bodyRadius: 6.2, height: 25, boss: true, leash: 1, reach: 26,
    brain: { aggroRange: 34, attackRange: 34, windup: 1.2, recover: 1.6, attackCooldown: 1.0 }, respawn: 400, shards: [320, 460],
    attacks: [{ kind: 'volley', range: 34, windup: 1.2, recover: 1.4, weight: 3 }, { kind: 'summon', range: 34, windup: 1.4, recover: 1.8, weight: 2 }, { kind: 'roar', range: 26, windup: 1.2, recover: 1.6, weight: 1 }],
    drops: [{ itemId: 'hollow-crown', chance: 1 }, { itemId: 'king-rib', chance: 1 }, { itemId: 'star-chart', chance: 1 }],
  },
  croc: {
    kind: 'croc', name: 'Mire Crocodile', maxHp: 900, def: 45, atk: 95, speed: 4.2, element: 'tide', hover: 0, floatAt: 0.9 /* the river's water line (Terrain RIVER_LEVEL) */, lurk: { eyes: 0.2 }, bodyRadius: 1.2, height: 0.7, leash: 16,
    brain: { aggroRange: 10, attackRange: 3.6, windup: 0.5, recover: 1.0, attackCooldown: 0.6 }, respawn: 60, shards: [8, 14], drops: [{ itemId: 'croc-hide', chance: 0.6 }],
  },
  // Decorative flyers you can shoot: they circle their pools and never fight back.
  // The Sunken City's boss: Big Gerald, a massive octopus floating round the drowned church (the playtest of
  // 2026-11-14: "make a massive octapus as the boss and make his attacks look very cool and animated (not just circles
  // flying out of it)"). He lifts an arm and slams it where you stand, jets ink, spins the water into a whirlpool that
  // drags you in, and hurls the barrels he juggles; his anglers come when he calls.
  octopus: {
    kind: 'octopus', summons: 'angler', name: 'Big Gerald', title: 'The Octopus Who Stole the Church Bell', maxHp: 8200, def: 60, atk: 145, speed: 4.2, element: 'tide', hover: 0, bodyRadius: 5, height: 3.9, boss: true,
    flying: true, flyAbove: 3.2, leash: 30, arms: 'gerald-tentacle', glow: 0.2,
    brain: { aggroRange: 20, attackRange: 15, windup: 0.9, recover: 1.0, attackCooldown: 0.8, preferredRange: 9 }, respawn: 240, shards: [170, 240],
    attacks: [
      // Tentacles and ink only (the playtest of 2026-11-22: no barrels, no whirlpool, no summons): the whip,
      { kind: 'tentacle', range: 15, windup: 0.9, recover: 0.8, weight: 5 },
      // the grab: whoever is within 9 m is lifted, swung and thrown (from his second phase inked first: seizeInks),
      { kind: 'seize', range: 9, windup: 1.0, recover: 1.2, weight: 3 },
      // and from two thirds down his ink cloud and arms bursting up from the floor round whom he fights.
      { kind: 'ink', range: 12, windup: 0.9, recover: 1.1, weight: 2, from: 2 },
      { kind: 'erupt', range: 18, windup: 1.0, recover: 1.3, weight: 3, from: 2 },
      // The last third, enraged: he grabs far more often, and throws at the church.
      { kind: 'seize', range: 9, windup: 0.7, recover: 0.8, weight: 6, from: 3 },
    ],
    drops: [{ itemId: 'church-bell', chance: 1 }, { itemId: 'tide-hook', chance: 0.5 }],
  },

  // The Pit's frogs (2026-11-21): never fight, never die of a blow, there to be grabbed and thrown at a rival (PitFrogs).
  'pit-frog': {
    kind: 'pit-frog', name: 'Pit Frog', maxHp: 1e6, def: 0, atk: 0, speed: 0.8, element: 'tide', hover: 0, bodyRadius: 0.35, height: 0.6,
    passive: true, neutral: true, leash: 30, prop: true,
    brain: { aggroRange: 0, attackRange: 0, windup: 0.5, recover: 0.5, attackCooldown: 1 }, respawn: 1e9, shards: [0, 0],
  },
  // The barrels on Big Gerald's seabed (the playtest of 2026-11-22): he no longer juggles them; they lie about his
  // arena for Orlan to lift and throw at him (or Aldric to pick up). Never fight, never move, never break.
  'sea-barrel': {
    kind: 'sea-barrel', name: 'Barrel', maxHp: 1e6, def: 0, atk: 0, speed: 0, element: 'tide', hover: 0, bodyRadius: 0.6, height: 1.4,
    passive: true, neutral: true, leash: 1e4, prop: true,
    brain: { aggroRange: 0, attackRange: 0, windup: 0.5, recover: 0.5, attackCooldown: 1 }, respawn: 1e9, shards: [0, 0],
  },
  koi: {
    kind: 'koi', name: 'Flying Koi', maxHp: 80, def: 5, atk: 0, speed: 3.2, element: 'tide', hover: 0, bodyRadius: 0.55, height: 0.6,
    flying: true, flyAbove: 1.9, passive: true, neutral: true, leash: 40,
    brain: { aggroRange: 0, attackRange: 0, windup: 0.5, recover: 0.5, attackCooldown: 1 }, respawn: 45, shards: [2, 5],
  },
  jellyfish: {
    kind: 'jellyfish', name: 'Dream Jelly', maxHp: 60, def: 0, atk: 0, speed: 1.4, element: 'astral', hover: 0, bodyRadius: 0.7, height: 1.2,
    flying: true, flyAbove: 8, passive: true, neutral: true, leash: 80, scale: 3,
    brain: { aggroRange: 0, attackRange: 0, windup: 0.5, recover: 0.5, attackCooldown: 1 }, respawn: 50, shards: [2, 4],
  },
};

/** A stretch of the great river around (x, z), `half` metres each way along its line: a croc's cruise. */
function reach(x: number, z: number, half = 6): Array<readonly [number, number]> {
  let best: { d: number; a: readonly [number, number]; b: readonly [number, number] } = { d: Infinity, a: [x, z], b: [x, z] };
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i];
    const [bx, bz] = RIVER[i + 1];
    const l = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / l, uz = (bz - az) / l;
    const t = Math.max(0, Math.min(l, (x - ax) * ux + (z - az) * uz));
    const d = Math.hypot(x - (ax + ux * t), z - (az + uz * t));
    // (Kept on its own reach of the line, so a bend never sends it up the bank.)
    const t0 = Math.max(0, t - half), t1 = Math.min(l, t + half);
    if (d < best.d) best = { d, a: [ax + ux * t0, az + uz * t0], b: [ax + ux * t1, az + uz * t1] };
  }
  return [best.a, best.b];
}

/** A closed circle of waypoints for a flyer that drifts around a pool. */
function ring(cx: number, cz: number, r: number, n = 8): Array<readonly [number, number]> {
  const out: Array<readonly [number, number]> = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return out;
}

/**
 * Where every enemy lives. Rules of the layout: nothing hostile within ~45 m of the spawn and the village; bosses
 * hold their own arenas off the roads, apart from each other; small mobs come in pairs at camps. Every enemy is
 * leashed to its spot and walks home (healing) once the player leaves (Enemy.update).
 */
/**
 * `yaw`: facing at the spot (seated mobs face their fire); `exact`: placed exactly there (a seat), not at the nearest
 * free ground; `patrol`: a route walked while not fighting (its home moves along it).
 */
/** `sitY`: a seated mob's feet height while it sits (a seat higher than its legs are long: they dangle). */
export interface EnemySpawn { kind: EnemyKind; x: number; z: number; yaw?: number; exact?: boolean; patrol?: ReadonlyArray<readonly [number, number]>; sitY?: number }

export const ENEMY_SPAWNS: ReadonlyArray<EnemySpawn> = [
  // Bosses
  { kind: 'yeti', x: 72, z: -94 },          // frozen grove, north-east
  { kind: 'shade', x: 68, z: -17, exact: true },  // in the cathedral's nave, under the candles
  { kind: 'warden', x: 68, z: 38 },         // the clearing in the east forest, under the rain
  { kind: 'wyrm', x: 106, z: 22 },          // circling the lonely wizard tower
  { kind: 'rivershade', x: -67, z: 38 },    // rising from the witch stream, upstream of the bridge and Old Moss
  { kind: 'passbeast', x: -36, z: -140 },
  // The spider chapel walks its loop in the sky over the west cliffs (it used to be scenery).
  { kind: 'spiderchapel', x: 974.3, z: 91.25, exact: true, patrol: [[974.3, 91.25], [980.9, 86.85], [979.8, 101.15], [968.9, 97.85]] },   // the kingdom's snowfield past the graves (off its old perch over the void)
  { kind: 'troll', x: -64, z: -133, exact: true }, // on the gorge floor under the stone bridge
  { kind: 'lurker', x: -26, z: -18, exact: true, patrol: ring(-18, -18, 8, 10) },       // round the lily pond (west of the whirlpool)
  { kind: 'marshdemon', x: 106, z: -13, exact: true },   // waist-deep in his mud pool, east of the cathedral
  { kind: 'hollowking', x: 36, z: -146 },   // seated on the north shore, east of the head
  { kind: 'emberrider', x: 16, z: -122 },   // the dead wood east of the causeway's end
  // The log giant walks the old haul road by the skeleton camp, minding his own business until someone hits him.
  { kind: 'moonsnail', x: 84, z: -90, exact: true },
  { kind: 'loggiant', x: -38, z: 32, patrol: [[-38, 32], [-46, 30], [-52, 36], [-46, 30]] },
  // Round 5: the cyclops wading at the eye pool's east tip (#28), the Blood Eye over the chasm (01.32.26), the grave
  // cyclops at the end of the Alley of Graves (01.16.54) and its skeleton guards, the Prism Wizard in the dream.
  { kind: 'cyclops', x: 32, z: 4, exact: true, yaw: Math.PI },
  { kind: 'blood-eye', x: -14, z: -56, exact: true, patrol: [[-40, -56], [-14, -54], [12, -60], [-14, -54]] },
  // (The Grave Cyclops no longer waits at the alley's end: the candle ring raises him, Adventures / GRAVE_RING.)
  { kind: 'skeleton', x: -6, z: -945, yaw: -Math.PI / 2 }, { kind: 'skeleton', x: 6, z: -945, yaw: -Math.PI / 2 },
  { kind: 'trip-wizard', x: 62, z: 2628, exact: true },   // over the mushroom grove's edge, east of where you wake
  // The skeletons around the campfire by the village (DdjlyzyOcnK): seated on their barrels, facing the fire at (-24, 52).
  { kind: 'skeleton', x: -21.6, z: 53.4, yaw: Math.atan2(52 - 53.4, -24 + 21.6), exact: true },
  { kind: 'skeleton', x: -26.4, z: 53.4, yaw: Math.atan2(52 - 53.4, -24 + 26.4), exact: true },
  { kind: 'skeleton', x: -24, z: 49.2, yaw: Math.atan2(52 - 49.2, 0), exact: true },
  // Camps (pairs)
  { kind: 'beast', x: -57, z: 44 }, { kind: 'beast', x: -63, z: 47 },      // west meadow, by the stream (not in it, and off Old Moss's bank)
  // More to meet on the island (2026-11-10: it had ten roaming hostiles): risen dead in the dead wood and by the ruined
  // nave, fog beasts at the gorge's head, crocodiles along the river and in the Marsh Sovereign's mud (DeJj8CDhL2f).
  { kind: 'grave-skeleton', x: 8, z: -108 }, { kind: 'grave-skeleton', x: 28, z: -112 }, { kind: 'grave-skeleton', x: -14, z: -108 },
  { kind: 'beast', x: -61, z: -112 }, { kind: 'beast', x: -65, z: -115 }, // (on the gorge floor below the gorge-head hoard; the head's step and the west wall are cliffs)
  // Crocodiles in the river itself, on its channel's centre line from the spring pool down the east reach, swimming at
  // the water line (the playtest of 2026-11-21: two lay in the Marsh Sovereign's mud, the rest on the banks).
  { kind: 'croc', x: 99.5, z: 12.3, exact: true, patrol: reach(99.5, 12.3) }, { kind: 'croc', x: 94, z: 10.8, exact: true, patrol: reach(94, 10.8) },   // the spring pool
  { kind: 'croc', x: 87, z: 9, exact: true, patrol: reach(87, 9) }, { kind: 'croc', x: 69, z: 5.5, exact: true, patrol: reach(69, 5.5) },
  { kind: 'croc', x: 59, z: 4.7, exact: true, patrol: reach(59, 4.7) }, { kind: 'croc', x: 44, z: 5.5, exact: true, patrol: reach(44, 5.5) }, { kind: 'croc', x: 34, z: 8, exact: true, patrol: reach(34, 8) },
  // Round 9: the archway shades in the dead wood and on the gorge's east rim, the brazier hermits in the kingdom, the
  // vale's knights on its street's far side.
  { kind: 'archway-shade', x: 20, z: -92 }, { kind: 'archway-shade', x: -50, z: -118 },
  // (The hermits behind the Void Monk's ring portals on the kingdom's plaza: their reel is the galaxy cave, not the island.)
  { kind: 'brazier-hermit', x: 1012, z: 46 }, { kind: 'brazier-hermit', x: 980, z: 44 },
  { kind: 'vale-knight', x: 1035, z: 945 }, { kind: 'vale-knight', x: 960, z: 955 },
  // The Glyph Gorge: the dokkaebi on the church street, by the railings and the dark pond (data/world ASCII).
  { kind: 'dokkaebi', x: -1007, z: 3044 }, { kind: 'dokkaebi', x: -993, z: 3038 }, { kind: 'dokkaebi', x: -1000, z: 3050 },
  // ...and the typos: five shambling about the west field, each on a round of its own (off the pond and the street).
  { kind: 'typo', x: -1030, z: 3008, patrol: [[-1030, 3008], [-1037, 3004], [-1040, 3011], [-1033, 3014]] },
  { kind: 'typo-teal', x: -1044, z: 3018, patrol: [[-1044, 3018], [-1050, 3023], [-1045, 3028]] },
  { kind: 'typo', x: -1034, z: 3026, patrol: [[-1034, 3026], [-1028, 3022], [-1027, 3029]] },
  { kind: 'typo-gold', x: -1048, z: 3036, patrol: [[-1048, 3036], [-1042, 3040], [-1050, 3042]] },
  { kind: 'typo', x: -1030, z: 3041, patrol: [[-1030, 3041], [-1036, 3044], [-1026, 3044]] },
  { kind: 'crystalsentry', x: 74, z: 52 }, { kind: 'crystalsentry', x: 70, z: 59 }, // the desert's east end, off the Pale Bride's walk
  // Yung Lune's kingdom: Styro-Ghouls on the moonsap cups and round the plaza; the Sap-Chucker on the pavilion's throne.
  // (Off the cups: by the Sap-Chucker's pavilion and along the plaza; the cups belong to the moonsap bubbles. Since the
  // compaction of 2026-11-14 each stands 12 m or more from anyone you talk to and from the plaza's skeletons.)
  { kind: 'styro-ghoul', x: 1024.5, z: -27 }, { kind: 'styro-ghoul', x: 1026.5, z: -34 }, { kind: 'styro-ghoul', x: 1019, z: -40 },
  { kind: 'styro-ghoul', x: 1030.5, z: -27.5 },
  // Bubbles bobbing in the lean of each giant cup.
  { kind: 'lean-bubble', x: 1050.5, z: 5.25, exact: true }, { kind: 'lean-bubble', x: 1054.5, z: 1.25, exact: true },
  { kind: 'lean-bubble', x: 1063.5, z: -6.85, exact: true }, { kind: 'lean-bubble', x: 1067.5, z: -10.85, exact: true }, { kind: 'lean-bubble', x: 1065.5, z: -5.85, exact: true },
  { kind: 'lean-bubble', x: 1078, z: 3.45, exact: true }, { kind: 'lean-bubble', x: 1082, z: 7.45, exact: true },
  // The Star Sea (1000, -900): magma trolls walking the street between the river and the lamps, lava blobs on the
  // shore they hopped out at, down both long edges between the towers. (None within sight of the realm's middle, where
  // who fell in the lava is put back, or of the potion shop: the first troll walked 10 m from one and 12 from the other.)
  { kind: 'magma-troll', x: 992, z: -862, exact: true, patrol: [[992, -862], [992, -876]] },
  { kind: 'magma-troll', x: 1020, z: -940, exact: true, patrol: [[1020, -940], [1020, -928]] },
  { kind: 'magma-troll', x: 982, z: -950, exact: true, patrol: [[982, -950], [982, -962]] },
  { kind: 'lava-blob', x: 968, z: -890, exact: true }, { kind: 'lava-blob', x: 968, z: -906, exact: true }, { kind: 'lava-blob', x: 968, z: -962, exact: true },
  { kind: 'lava-blob', x: 1032, z: -850, exact: true }, { kind: 'lava-blob', x: 1032, z: -896, exact: true }, { kind: 'lava-blob', x: 1032, z: -938, exact: true },
  // The Frog God waits in the middle of the dream.
  { kind: 'dmt-entity', x: 0, z: 2570, exact: true, yaw: Math.PI / 2 },
  { kind: 'styro-ghoul', x: 979, z: -23 }, { kind: 'styro-ghoul', x: 1010.5, z: 19 }, { kind: 'styro-ghoul', x: 1000, z: 14 },
  { kind: 'styro-ghoul', x: 990, z: 20.3 }, { kind: 'styro-ghoul', x: 990, z: 33 },
  // On the front of the pavilion's throne: its seat (x 1018.64–1020.64) is 0.82 m above the dais and his hips sit 0.58 m
  // above his feet, so a small imp on a big throne sits with his legs dangling over the edge.
  { kind: 'lean-chucker', x: 1018.44, z: -32.5, yaw: Math.PI, exact: true, sitY: 24.56 },
  // Bucket Street in the kingdom's west quarter (LEAN_QUARTER in data/world.ts): the mimics and the chain-mail knights.
  // (Up and down the street's ends: the stalls and their keepers stand clear of them.)
  { kind: 'bucket', x: 981.96, z: 30.75 }, { kind: 'bucket', x: 973.21, z: 34.05 }, { kind: 'bucket', x: 961.18, z: 29.65 },
  { kind: 'bucket', x: 936, z: -20.5 }, { kind: 'bucket', x: 966.5, z: -19.5 }, { kind: 'bucket', x: 934.94, z: 31.85 },
  { kind: 'mail-knight', x: 967.74, z: 25.25 }, { kind: 'mail-knight', x: 941.5, z: 25.25 }, { kind: 'mail-knight', x: 941, z: -21 },
  { kind: 'diamond-wizard', x: 963.37, z: 7.65, exact: true, yaw: 0 },  // mid-street, where Old Hollowstaff stood
  // The Dragon's Vale's fields (it stood empty): fog beasts roaming the east meadow and the river's far bank, crystal
  // sentries in the stones under the crowned head, a pack by the floating castle's cliff.
  { kind: 'beast', x: 1045, z: 960 }, { kind: 'beast', x: 1052, z: 966 }, { kind: 'beast', x: 1060, z: 900 },
  { kind: 'beast', x: 1072, z: 860 }, { kind: 'beast', x: 1066, z: 856.4 }, { kind: 'beast', x: 930, z: 990 },
  { kind: 'crystalsentry', x: 930, z: 905 }, { kind: 'crystalsentry', x: 922, z: 940 },
  // Round the vale's new places (Pois.ts): the wolves in the north wood, the dead at their graves and their fire, sentries
  // at the fallen gate.
  { kind: 'beast', x: 880, z: 848.8 }, { kind: 'beast', x: 892, z: 851.9 }, { kind: 'beast', x: 870, z: 853.7 },
  { kind: 'beast', x: 1045, z: 842.9 }, { kind: 'beast', x: 1056, z: 846.5 },
  { kind: 'beast', x: 1012, z: 1019 }, { kind: 'beast', x: 988, z: 1022 }, // the vale's south meadow
  { kind: 'grave-skeleton', x: 890, z: 860 }, { kind: 'grave-skeleton', x: 874, z: 876 },
  { kind: 'grave-skeleton', x: 911, z: 833 }, { kind: 'grave-skeleton', x: 922, z: 842 }, { kind: 'grave-skeleton', x: 908, z: 842 },
  { kind: 'crystalsentry', x: 1008, z: 850.1 }, { kind: 'crystalsentry', x: 992, z: 842.9 },
  // The kingdom's margins: imps in the purple wood, the dead at their graves.
  { kind: 'styro-ghoul', x: 952.43, z: -33.05 }, { kind: 'styro-ghoul', x: 963.37, z: -29.75 }, { kind: 'styro-ghoul', x: 972.66, z: -35.25 },
  { kind: 'mail-knight', x: 926.19, z: -28.65 }, { kind: 'grave-skeleton', x: 998.91, z: 58.6 }, { kind: 'grave-skeleton', x: 928.37, z: 46.15 },
  // The drowned land beyond the city: anglers among the wrecks.
  { kind: 'angler', x: -1062, z: -52 }, { kind: 'angler', x: -938, z: -92 }, { kind: 'angler', x: -1066, z: 42 }, { kind: 'angler', x: -942, z: 50 },
  // Beyond the alley's walls.
  { kind: 'grave-skeleton', x: -21, z: -1090 }, { kind: 'grave-skeleton', x: 26, z: -1034 }, { kind: 'grave-skeleton', x: -27, z: -978 }, { kind: 'grave-skeleton', x: 27, z: -918 },
  // The castle at the alley's end (GRAVE_CASTLE): necromancers round its foot and behind it, witches on its rock (two on
  // the lower slope, a jump up; one on the ledge 12 m up), risen skeletons either side.
  { kind: 'necromancer', x: -10, z: -1084 }, { kind: 'necromancer', x: 10, z: -1084 }, { kind: 'necromancer', x: 0, z: -1110 },
  { kind: 'grave-witch', x: -4.5, z: -1083, exact: true, yaw: Math.PI / 2 }, { kind: 'grave-witch', x: 4.5, z: -1083, exact: true, yaw: Math.PI / 2 }, { kind: 'grave-witch', x: 0, z: -1088.5, exact: true, yaw: Math.PI / 2 },
  { kind: 'grave-skeleton', x: -12, z: -1081 }, { kind: 'grave-skeleton', x: 12, z: -1081 }, { kind: 'grave-skeleton', x: -15, z: -1097 }, { kind: 'grave-skeleton', x: 15, z: -1097 },
  // The snow quarter of the Lune Quarter: skeletons stalking the graves round the chapel.
  { kind: 'grave-skeleton', x: 946.5, z: 78 }, { kind: 'grave-skeleton', x: 980, z: 88 }, { kind: 'grave-skeleton', x: 985.24, z: 52.25 }, { kind: 'grave-skeleton', x: 949.7, z: 88.5 },
  // The Skeleton Court's treasury.
  { kind: 'galaxy-knight', x: 977.04, z: -88.65 }, { kind: 'galaxy-knight', x: 982.5, z: -95.25 },
  // The sea king's castle (Sunken.ts): two guards at its gate, two anglers in the lane behind the throne, two more by
  // the courtyard's walls.
  { kind: 'fish-guard', x: -1006, z: -60.5, exact: true, yaw: Math.PI / 2 }, { kind: 'fish-guard', x: -994, z: -60.5, exact: true, yaw: Math.PI / 2 },
  { kind: 'angler', x: -1000, z: -80, exact: true, yaw: Math.PI / 2 }, { kind: 'angler', x: -1000, z: -88, exact: true, yaw: Math.PI / 2 },
  // The Endless Halls: something hooded walks its dark room and its graffiti room (round 2 of the co-op playtest).
  ...HALLS_HAUNTS.map((h) => ({ kind: 'archway-shade' as const, x: h.x, z: h.z, exact: true })),
  // Big Gerald circles the drowned church behind the castle (Sunken.ts: the church at (-1000, -116)), 18 m out so his
  // arms (5 m) stay clear of its walls.
  // His barrels, lying on the seabed round the arena (the playtest of 2026-11-22).
  ...[[-1008, -108], [-992, -110], [-1006, -126], [-994, -124], [-1000, -100], [-1000, -132]].map(([x, z], i) => ({ kind: 'sea-barrel' as const, x, z, yaw: i * 1.1, exact: true })),
  { kind: 'octopus', x: -1018, z: -116, exact: true, patrol: [[-1018, -116], [-1012.7, -128.7], [-1000, -134], [-987.3, -128.7], [-982, -116], [-987.3, -103.3], [-1000, -98], [-1012.7, -103.3]] },
  // Flying koi over the lily pond and the heart's middle tier; dream koi and jellies over the Frog King's dream.
  ...[5, 7, 9, 11, 5, 7, 9].map((r, i) => ({ kind: 'koi' as const, x: -18 + Math.cos(i) * r, z: -18 + Math.sin(i) * r, exact: true, patrol: ring(-18, -18, r) })),
  ...[4, 6.5, 9, 4, 7].map((r, i) => ({ kind: 'koi' as const, x: -22 + Math.cos(i * 1.3) * r, z: 35 + Math.sin(i * 1.3) * r, exact: true, patrol: ring(-22, 35, r) })),
  ...[20, 35, 50, 28, 42, 18, 55, 30, 45, 22].map((r, i) => ({ kind: 'koi' as const, x: Math.cos(i * 0.7) * r, z: 2600 + Math.sin(i * 0.7) * r, exact: true, patrol: ring(0, 2600, r) })),
  ...[25, 40, 55, 30, 48, 35, 60, 22, 50, 38].map((r, i) => ({ kind: 'jellyfish' as const, x: Math.cos(i * 0.9 + 1) * r, z: 2600 + Math.sin(i * 0.9 + 1) * r, exact: true, patrol: ring(0, 2600, r, 6) })),
];
