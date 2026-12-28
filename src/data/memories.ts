import type { Cinematic, Shot, V3 } from '../game/Cinematic';
import { CROWN_HEIGHT } from '../world/Crown';

/**
 * "Who We Were" (v15, the user's story of 2026-11-21): the three heroes have forgotten who they are. Nine memories,
 * three each, are held by the bosses of the world; a slain memory boss drops a glowing shard (shared loot; Sir
 * Bonesworth's memory rides on his crown instead: `carrier`), and
 * whoever picks it up wins it back for the whole squad, in a flashback staged on the memory stage
 * (world/MemoryStage.ts). All nine move the Stone Head's chain on (silence told→five); after the Hollow King, the
 * homecoming (FINALE) plays before the credits.
 *
 * The scenes are staged round (0, 0) on the stage, in metres; actors are models from data/models.ts.
 */
export type MemoryId =
  | 'crown' | 'first-cup' | 'long-walk'
  | 'two-tadpoles' | 'forbidden-mushroom' | 'hood-in-fog'
  | 'moon-face' | 'drowned-city' | 'last-puff';

export type HeroId = 'knight' | 'archer' | 'wizard';

export interface Actor {
  model: string;
  x: number; z: number;
  /** Facing (radians, model front turned toward world (sin, cos) like `yaw` everywhere). */
  yaw: number;
  /** Height to scale to (defaults to the model's registry height). */
  height?: number;
  /** Raised off the floor (a crown on a throne). */
  y?: number;
  /** Worn on that actor's head (its index in the same list): the crown on Sir Aldric (MemoryStage follows the bone). */
  onHead?: number;
  clip?: string;
}

export interface Memory {
  id: MemoryId;
  hero: HeroId;
  title: string;
  /** The enemy kind that holds it. */
  boss: string;
  /**
   * The item that brings it back in place of a shard: that boss's own prize (Sir Bonesworth's crown: "he should only
   * drop the crown", the playtest of 2026-12-28). Its boss leaves no shard.
   */
  carrier?: string;
  /** What the hero says, in the journal, once it is back. */
  gist: string;
  /** What the hero says as the shard is picked up, before the flashback. */
  hint: string;
  actors: readonly Actor[];
  scene: Cinematic;
}

/** Three shots circling the stage: a wide arc, a close arc, then a slow pull back. */
function circle(look: V3, a: number, r = 8, h = 2.2): Shot[] {
  const at = (ang: number, rr: number, hh: number): V3 => [Math.sin(ang) * rr, hh, Math.cos(ang) * rr];
  return [
    { seconds: 8, from: { pos: at(a - 0.6, r + 3, h + 1.5), look }, to: { pos: at(a, r, h), look } },
    { seconds: 8, from: { pos: at(a + 0.9, r * 0.55, h - 0.6), look }, to: { pos: at(a + 1.3, r * 0.5, h - 0.7), look } },
    { seconds: 8, from: { pos: at(a - 0.2, r * 0.7, h), look }, to: { pos: at(a - 0.3, r * 1.6, h + 2.5), look } },
  ];
}

const said = (lines: Array<[string, string]>) => lines.map(([who, text], i) => ({ at: 1 + i * 5.6, seconds: 5.2, who, text }));

export const MEMORIES: readonly Memory[] = [
  // ----- Sir Aldric -----
  {
    id: 'crown', hero: 'knight', title: 'The Crown', boss: 'throne-keeper', carrier: 'bonesworth-crown',
    gist: 'The throne was mine. Bonesworth only kept it warm for me. For a very long time.',
    hint: "I'd swear I've sat on that throne...",
    actors: [
      { model: 'stone-throne', x: 0, z: -1.5, yaw: 0 },
      // (Before his throne: 0.4 m in front of its middle he stood inside the stone, crown and all; 2026-11-22.)
      { model: 'knight', x: 0, z: -0.2, yaw: 0, clip: 'idle' },
      { model: 'skeleton', x: 2.2, z: 0.6, yaw: -0.9, clip: 'idle' },
      // (On his head, head-sized: it was 0.6 m tall and hung over the throne, the playtest of 2026-11-22.)
      { model: 'giant-crown', x: 0, z: -0.2, yaw: 0, height: CROWN_HEIGHT, onHead: 1 },
    ],
    scene: {
      shots: circle([0, 1.4, -1], 0.3),
      lines: said([
        ['Sir Aldric', 'This chair. I know this chair. It knows the shape of me.'],
        ['Bonesworth', 'Long live the king. I will keep it warm while you ride out, my lord.'],
        ['Sir Aldric', 'I rode out. I never rode back. Someone forgot to come home.'],
        ['Bonesworth', 'I waited, sire. Three hundred years. Then I sat down.'],
      ]),
    },
  },
  {
    id: 'first-cup', hero: 'knight', title: 'The First Cup', boss: 'lean-chucker',
    gist: 'I poured the first cup of moonsap the kingdom ever drank. I was not proud of it then either.',
    hint: "Purple. Why does purple taste like regret?",
    actors: [
      { model: 'knight', x: -1, z: 0, yaw: 1.2, clip: 'idle' },
      { model: 'lean-chucker', x: 1.4, z: 0.2, yaw: -1.9, clip: 'idle' },
      { model: 'tavern-table', x: 0.2, z: -0.2, yaw: 0 },
      { model: 'lean-cup', x: 0.2, z: -0.2, yaw: 0, height: 0.4, y: 1.05 },
    ],
    scene: {
      shots: circle([0, 1.2, 0], -0.4, 7),
      lines: said([
        ['Sir Aldric', 'Purple. Glowing. Sweet as a broken promise. Drink, friend.'],
        ['The Sap-Chucker', 'Your Majesty, this is the best idea anyone has ever had.'],
        ['Sir Aldric', 'It was not. But it was the first. Everything after was my fault.'],
        ['The Sap-Chucker', 'I am keeping the cup. Forever. Nobody touch the cup.'],
      ]),
    },
  },
  {
    id: 'long-walk', hero: 'knight', title: 'The Long Walk', boss: 'cyclops-lord',
    gist: 'I walked out of my own kingdom past the graves and kept walking until I forgot why.',
    hint: "These graves. I know some of these names.",
    actors: [
      { model: 'knight', x: 0, z: 1.5, yaw: Math.PI, clip: 'walk' },
      { model: 'grave', x: -2, z: -1, yaw: 0.2 },
      { model: 'grave', x: 2.2, z: -2, yaw: -0.3 },
      { model: 'grave-cross', x: -1.4, z: -3.4, yaw: 0.1 },
      { model: 'cyclops-lord', x: 3.5, z: -6, yaw: -0.5, clip: 'idle' },
    ],
    scene: {
      shots: circle([0, 1.4, -1], 0.3, 9),
      lines: said([
        ['Sir Aldric', 'The alley of graves. Every stone a knight I sent somewhere first.'],
        ['The Grave Cyclops', 'Leaving, little king? Leave the crown. The dead get cold.'],
        ['Sir Aldric', 'Take it. I am tired of it. I am tired of being someone.'],
        ['Sir Aldric', 'So I walked. And by the end of the alley, I was nobody at all.'],
      ]),
    },
  },
  // ----- Wren -----
  {
    id: 'two-tadpoles', hero: 'archer', title: 'Two Tadpoles', boss: 'lurker',
    gist: 'There were two tadpoles in the pond under the castle. One of them was me.',
    hint: "The pond. Why do I want to sit in the pond?",
    actors: [
      { model: 'frogking', x: 0, z: -1, yaw: 0, clip: 'idle' },
      { model: 'pit-frog', x: -0.8, z: 0.9, yaw: 0.4 },
      { model: 'pit-frog', x: 0.7, z: 1.1, yaw: -0.5 },
      { model: 'lily-pad', x: -0.8, z: 0.9, yaw: 0, height: 0.1 },
      { model: 'lily-pad', x: 0.7, z: 1.1, yaw: 1, height: 0.1 },
    ],
    scene: {
      shots: circle([0, 0.9, 0], 0.1, 6, 1.6),
      lines: said([
        ['The Frog King', 'Two sons. Croak, the loud one. And the quiet one who watched the sky.'],
        ['Wren', 'The quiet one wanted to see over the reeds. Just once.'],
        ['The Frog King', 'Stay in the pond, little one. The world up there is big and has boots.'],
        ['Wren', 'He did not stay in the pond.'],
      ]),
    },
  },
  {
    id: 'forbidden-mushroom', hero: 'archer', title: 'The Forbidden Mushroom', boss: 'dmt-entity',
    gist: 'I ate the one mushroom every frog is told never to eat. I woke up with hands.',
    hint: "That glow. My stomach remembers it before I do.",
    actors: [
      { model: 'giant-mushroom', x: 0, z: -2, yaw: 0, height: 4 },
      { model: 'pit-frog', x: -0.6, z: 0.6, yaw: 0.6 },
      { model: 'archer', x: 1.2, z: 0.4, yaw: -1.2, clip: 'idle' },
    ],
    scene: {
      shots: circle([0, 1.2, -0.5], -0.6, 7),
      lines: said([
        ['Wren', 'It glowed. Everything that glows is either food or trouble.'],
        ['The Frog God', 'Eat, small one, and I will dream you a body that can climb.'],
        ['Wren', 'I ate. I grew. My legs went long and my croak went quiet.'],
        ['The Frog God', 'Do not tell your father. He will want one too.'],
      ]),
    },
  },
  {
    id: 'hood-in-fog', hero: 'archer', title: 'A Hood in the Fog', boss: 'warden',
    gist: 'I found my hood in the Warden\'s fog and hid my face in it, so no frog would know me.',
    hint: "My hood. Where did I get my hood?",
    actors: [
      { model: 'archer', x: 0, z: 0.5, yaw: Math.PI, clip: 'idle' },
      { model: 'warden', x: 0, z: -5, yaw: 0, clip: 'idle' },
      { model: 'pine', x: -3, z: -2, yaw: 0 },
      { model: 'pine', x: 3.2, z: -3, yaw: 1 },
    ],
    scene: {
      shots: circle([0, 1.6, -1.5], 2.8, 9),
      lines: said([
        ['Wren', 'A hood on a branch, in the fog. It fit as if it had waited for me.'],
        ['The Antlered Warden', 'The forest keeps what it finds, stranger. Even faces.'],
        ['Wren', 'Then keep the old one. I will wear the hood and be someone new.'],
        ['Wren', 'And for a long time, I was. I forgot there had been a pond at all.'],
      ]),
    },
  },
  // ----- Orlan -----
  {
    id: 'moon-face', hero: 'wizard', title: 'The Moon With a Face', boss: 'wyrm',
    gist: 'I painted the face on the moon. It laughed at me the first night, and every night after.',
    hint: "Funny, I feel like I painted that moon.",
    actors: [
      { model: 'wizard', x: 0, z: 1, yaw: Math.PI, clip: 'idle' },
      { model: 'moon-laugh', x: 0, z: -18, yaw: 0, height: 8, y: 6 },
    ],
    scene: {
      shots: circle([0, 4, -8], 0.15, 9, 1.8),
      lines: said([
        ['Orlan', 'A blank moon is a lonely thing. So I gave it a face.'],
        ['Orlan', 'Two eyes. A smile. Perhaps the smile was a little wide.'],
        ['The Moon', 'HA. HA. HA. Who are you, little painter? Who ARE you?'],
        ['Orlan', 'I did not know then either. Funny, that.'],
      ]),
    },
  },
  {
    id: 'drowned-city', hero: 'wizard', title: 'The Drowned City', boss: 'octopus',
    gist: 'I drowned the city myself, to keep it safe. Gerald was supposed to guard the bell, not steal it.',
    hint: "I know this sea. I told it where to stop.",
    actors: [
      { model: 'wizard', x: -1.5, z: 1.5, yaw: 2.4, clip: 'idle' },
      { model: 'drowned-church', x: 2, z: -9, yaw: 0, height: 12 },
      { model: 'octopus', x: 2.4, z: -1.5, yaw: -0.8, height: 3, clip: 'idle' },
    ],
    scene: {
      shots: circle([0.5, 2, -2], 0.6, 9),
      lines: said([
        ['Orlan', 'The sea came up because I asked it to. The city slept under it, safe.'],
        ['Big Gerald', 'And I guard the bell. Very carefully. In my arms. Where it is mine.'],
        ['Orlan', 'Guard, Gerald. Not keep.'],
        ['Big Gerald', 'Guard. Keep. Same thing, underwater.'],
      ]),
    },
  },
  {
    id: 'last-puff', hero: 'wizard', title: 'The Last Puff', boss: 'blood-eye',
    gist: 'I blew one last puff of smoke over the world, and it became the fog, and the fog took our names.',
    hint: "Smoke. Of course it was smoke.",
    actors: [
      { model: 'wizard', x: 0, z: 1, yaw: Math.PI, clip: 'idle' },
      { model: 'blood-eye', x: 0, z: -7, yaw: 0, height: 4, y: 3 },
    ],
    scene: {
      shots: circle([0, 2.5, -3], 3.2, 8),
      lines: said([
        ['Orlan', 'I was tired of making things. One last puff, I said, and then rest.'],
        ['The Blood Eye', 'The smoke rolled out over the island, and I opened, and watched it.'],
        ['Orlan', 'It went into every ear. Every name. Mine went first.'],
        ['The Blood Eye', 'You made me to watch, maker. I watched you forget.'],
      ]),
    },
  },
];

/** The homecoming, after the Hollow King and before the credits: who they are, all three. */
export const FINALE: { title: string; actors: readonly Actor[]; scene: Cinematic } = {
  title: 'Who We Are',
  actors: [
    { model: 'stone-throne', x: -4, z: -1.5, yaw: 0.3 },
    { model: 'knight', x: -4, z: -0.2, yaw: 0.3, clip: 'idle' },
    { model: 'giant-crown', x: -4, z: -0.2, yaw: 0.3, height: CROWN_HEIGHT, onHead: 1 },
    { model: 'skeleton', x: -2.4, z: 0.4, yaw: -0.6, clip: 'idle' },
    { model: 'frogking', x: 0.4, z: -1.4, yaw: 0, clip: 'idle' },
    { model: 'archer', x: 0.4, z: 0.4, yaw: Math.PI, clip: 'idle' },
    { model: 'wizard', x: 4.2, z: 0.6, yaw: Math.PI * 0.9, clip: 'idle' },
    { model: 'head', x: 5, z: -9, yaw: -0.3, height: 9 },
  ],
  scene: {
    shots: [
      { seconds: 10, from: { pos: [-6, 3.4, 8], look: [-4, 1.4, -1] }, to: { pos: [-4.5, 2.2, 4], look: [-4, 1.4, -1] } },
      { seconds: 10, from: { pos: [2.5, 1.8, 4.5], look: [0.4, 1, -0.5] }, to: { pos: [0.8, 1.6, 3.4], look: [0.4, 1, -0.5] } },
      { seconds: 10, from: { pos: [7, 2.2, 6], look: [4.6, 2.5, -3] }, to: { pos: [9, 4, 9], look: [4.6, 4, -6] } },
      { seconds: 8, from: { pos: [0, 6, 16], look: [0, 2, -2] }, to: { pos: [0, 9, 24], look: [0, 3, -3] } },
    ],
    lines: [
      { at: 1, seconds: 4.5, who: 'Bonesworth', text: 'You came back, sire. The chair is warm.' },
      { at: 5.5, seconds: 4.5, who: 'Sir Aldric', text: 'Keep it warm a while longer, old friend. I am king again tomorrow.' },
      { at: 11, seconds: 4.5, who: 'The Frog King', text: 'You smell like the pond. You smell like... my son?' },
      { at: 15.5, seconds: 4.5, who: 'Wren', text: 'Hello, father. I went to see over the reeds.' },
      { at: 21, seconds: 4.5, who: 'Orlan', text: 'And the Stone Head. My first, my oldest. Left to wake me if I ever forgot.' },
      { at: 25.5, seconds: 4.5, who: 'The Stone Head', text: 'Welcome home, maker. You took your time.' },
      { at: 31, seconds: 6, who: 'Orlan', text: 'A king, a frog, and the one who made it all. We remember now.' },
    ],
  },
};

/** The shard a memory drops: a key item named for it (items/Items.ts). */
export const shardItem = (id: MemoryId): string => `memory-${id}`;

/** The memory an item brings back when it is picked up: its shard, or the item that carries it. */
/** The items that bring a memory back themselves (a memory's `carrier`): kept on the ground like its shard was (Loot). */
export const MEMORY_CARRIERS: ReadonlySet<string> = new Set(MEMORIES.flatMap((m) => (m.carrier ? [m.carrier] : [])));

export function memoryOfItem(itemId: string): MemoryId | null {
  const m = MEMORIES.find((x) => shardItem(x.id) === itemId || x.carrier === itemId);
  return m ? m.id : null;
}

export function memoryForBoss(kind: string): Memory | null {
  return MEMORIES.find((m) => m.boss === kind) ?? null;
}

export function memoryById(id: string): Memory | undefined {
  return MEMORIES.find((m) => m.id === id);
}

/** Seconds of the held wide shot a memory's flashback opens on, while the hero says their hint. */
const PROLOGUE = 4;

/** A memory's flashback as it plays: a held opening shot with `hero`'s hint, then the scene, its lines after it. */
export function reelOf(m: Memory, hero: string): { id: string; title: string; actors: readonly Actor[]; scene: Cinematic } {
  const first = m.scene.shots[0];
  return {
    id: m.id,
    title: `Memory · ${m.title}`,
    actors: m.actors,
    scene: {
      shots: [{ seconds: PROLOGUE, from: first.from, to: first.from }, ...m.scene.shots],
      lines: [{ at: 0.3, seconds: 3.4, who: hero, text: m.hint }, ...m.scene.lines.map((l) => ({ ...l, at: l.at + PROLOGUE }))],
    },
  };
}
