/**
 * Sir Bonesworth, the skeleton keeping the castle hall's throne warm (the playtest of 2026-11-14: the hall was "just a
 * big crown on top of empty throne ... add something hilarious and funny to surprise the player"). Round 2 of the co-op
 * playtest (2026-11-21): asked for the throne he rises from it and defends it, one hit breaks him into bones, and his
 * crown drops as a real item (`bonesworth-crown`, worn in the head slot). Sit in the throne wearing it and it answers
 * (CastleHall: a whoopee cushion and a launch, the moon laughing).
 */
import type { DialogueChoice, DialogueNode } from '../game/Dialogue';

export type KeeperState = 'seated' | 'rising' | 'up' | 'beaten';

export const TAKE_IT = "You're gonna have to take it from me.";
const OCCUPIED = 'Occupied.';
const SITS = [
  'The throne remembers its king. Loudly.',
  'Every king gets that. Every single one.',
  'It does that. We do not talk about it.',
];

/** What he opens with while the crown is still his (the playtest of 2026-11-22: F talks to him). */
const HELLO = [
  'A visitor! Do not look at the crown. Everyone looks at the crown. You are looking at the crown.',
  'Welcome to the throne room. I am the throne room. Well, the bit of it that talks.',
  'Ah. A living person. Mind the floor, it is mostly my relatives.',
];
/** Small talk: what you can ask him, and his answer. */
const CHAT: ReadonlyArray<readonly [string, string]> = [
  ['Whose throne is this?', 'The king\'s. He rode out. I am keeping it warm. It is not warm. I am bones.'],
  ['How long have you sat here?', 'Three hundred years. My legs fell asleep in the first one. They never woke up.'],
  ['Nice crown.', 'It is not a crown, it is a commitment. Also a crown. Mostly a crown.'],
  ['Are you okay?', 'I am a skeleton on a throne in the dark. I am thriving.'],
];
/** With his crown gone: still sitting, crownless, sad (the playtest of 2026-11-22: "make it really funny"). */
const HATLESS = [
  'You already got my hat. What else do you want? My ribs? I have twenty-four. Pick one.',
  'Oh look, the hat thief. Back for my dignity? It is on the floor. Next to my femur.',
  'You took my hat. My skull is cold. My throne is cold. I have no heart and somehow it is cold.',
  'Unless you brought my hat back, I am not home. I am a pile of sad. Leave a message.',
];
const MOPE: ReadonlyArray<readonly [string, string]> = [
  ['Sorry about the crown.', 'Sorry does not warm a skull. Three centuries I polished it. With my own ulna.'],
  ['Want it back?', '...Really? No. You would only take it again. I know your type. Hat people.'],
  ['Cheer up.', 'I am cheering up. This is me cheering up. Look. Look at my face. It is a skull.'],
  ['You look good without it.', 'Do not. I see my reflection in the moon. Bald. Three hundred years bald.'],
];

/** The rise, as he gets up to fight for his crown (seconds from asking): the playtest of 2026-11-22. */
export const RISE = {
  /** His eyes kindle while he still sits. */
  eyes: [0, 0.7] as const,
  /** Up off the seat (CastleHall blends his seated clip into his combat stance by this beat: menace takes its time). */
  stand: [0.7, 2.4] as const,
  /** Standing tall: his head cracks to one side and back. */
  neck: [2.4, 3.0] as const,
  /**
   * Down off the throne's step at a walk, to where he fights. (The playtest of 2026-12-26: "the skeleton king does a
   * weird jump, instead he should walk towards the knight". It was a lunge: half a second in the air, feet together.)
   */
  walk: [3.0, 4.0] as const,
  len: 4.0,
  /** How far forward of his seat he stands on the step, off the seat's front (m). */
  off: 0.3,
  /** How far forward of the seat he has walked by its end (m): on the floor, clear of the step's edge (STEP.front). */
  reach: 1.6,
} as const;

/** The throne's stone step under his feet, from where he sits: how far ahead of them its front edge is (m; HallShell.THRONE). */
export const STEP = { front: 0.75 } as const;

/**
 * How he looks at `t` seconds into the rise: eyes 0..1, stand 0..1 through the clip, neck twist (rad), and where his feet
 * are: `forward` of his seat (m), `drop` 0..1 from the step's top down to the floor before it, `lift` over that (m;
 * none: he walks), and `walk`, how much of his stride shows (0..1).
 * He stands up ONTO the step, a stride off the seat, and comes down only once past its edge: he was lowered to the floor
 * where he sat, through the stone, his legs in it to the knee (the playtest of 2026-12-26).
 */
export function risePose(t: number): { eyes: number; stand: number; neck: number; forward: number; drop: number; lift: number; walk: number; shake: number } {
  const k = (r: readonly [number, number]) => Math.max(0, Math.min(1, (t - r[0]) / (r[1] - r[0])));
  const ease = (x: number) => x * x * (3 - 2 * x);
  const eyes = ease(k(RISE.eyes));
  const stand = ease(k(RISE.stand));
  const n = k(RISE.neck);
  // (A crack to the side and back: two quick jerks.)
  const neck = n > 0 && n < 1 ? Math.sin(n * Math.PI * 2) * 0.45 : 0;
  const l = k(RISE.walk);
  // (A walk's pace, eased only into its first stride and out of its last.)
  const gone = l < 0.2 ? 3.125 * l * l : l > 0.8 ? 1 - 3.125 * (1 - l) * (1 - l) : 1.25 * (l - 0.1);
  const forward = stand * RISE.off + gone * (RISE.reach - RISE.off);
  // (Down as he steps off its edge: one stride's length past it, his foot on the floor by the end.)
  const edge = STEP.front + 0.15;
  const drop = ease(Math.max(0, Math.min(1, (forward - edge) / (RISE.reach - edge))));
  // The floor answers him: a rumble while he stands, a footfall as he comes off the step.
  const shake = t >= RISE.stand[0] && t < RISE.stand[1] ? 0.12 : l >= 1 && t < RISE.len + 0.2 ? 0.2 : 0;
  return { eyes, stand, neck, forward, drop, lift: 0, walk: ease(Math.min(1, l / 0.3)), shake };
}

export class ThroneKeeper {
  state: KeeperState = 'seated';
  private sat = 0;
  /** Seconds into his rise. */
  private riseT = 0;
  /** Broken into bones (here, or the host says so): his crown fell off, whoever's bag it is in now. */
  private lost = false;

  /** What pressing F at the throne does now (`worn`: his crown is on this hero's head). */
  prompt(worn: boolean): string {
    return worn ? 'Sit on the throne' : 'Talk to Sir Bonesworth';
  }

  /**
   * The conversation F opens (`owns`: his crown is this player's already). With his crown on: small talk, or "I want
   * your crown", which closes the talk and runs `fight` (the game raises him: here, or by the host). Without it: his
   * sad, hatless lines, and nothing to fight for.
   */
  talk(owns: boolean, fight: () => void, pick: () => number = Math.random): DialogueNode {
    const one = <T>(list: readonly T[]) => list[Math.min(list.length - 1, Math.floor(pick() * list.length))];
    const leave: DialogueChoice = { label: 'Leave' };
    if (owns || this.lost) {
      const answers = (asked: string): DialogueChoice[] => MOPE.filter(([q]) => q !== asked).slice(0, 2).map(([q, a]) => ({ label: q, run: () => ({ line: a, choices: [leave] }) }));
      return { line: one(HATLESS), choices: [...MOPE.slice(0, 2).map(([q, a]) => ({ label: q, run: (): DialogueNode => ({ line: a, choices: [...answers(q), leave] }) })), leave] };
    }
    const want: DialogueChoice = { label: 'I want your crown.', run: () => { if (this.state === 'seated') fight(); return 'close'; } };
    const chat = (from: number): DialogueChoice[] => [0, 1].map((i) => CHAT[(from + i) % CHAT.length]).map(([q, a], i) => ({
      label: q, run: (): DialogueNode => ({ line: a, choices: [...chat(from + i + 2), want, leave] }),
    }));
    const start = Math.floor(pick() * CHAT.length);
    return { line: one(HELLO), choices: [{ label: 'Just came to talk.', run: (): DialogueNode => ({ line: 'Talk? To me? Nobody talks to me. They talk AT the crown.', choices: [...chat(start), want, leave] }) }, want, leave] };
  }

  /** Up off the throne to fight for it: first the rise (RISE), then `fight`. */
  rise(): void {
    if (this.state === 'up' || this.state === 'rising') return;
    this.state = 'rising';
    this.riseT = 0;
  }

  /** Seconds into the rise (0 when not rising). */
  get riseAt(): number { return this.state === 'rising' ? this.riseT : 0; }

  /** The rise has played out: time for him to fight. */
  get risen(): boolean { return this.state === 'rising' && this.riseT >= RISE.len; }

  tick(dt: number): void { if (this.state === 'rising') this.riseT += dt; }

  /** On his feet and fighting (an enemy now). */
  fight(): void { this.state = 'up'; }

  /** His crown on his own skull: seated (or getting up), and not already yours. */
  skullCrown(owns: boolean): boolean {
    return (this.state === 'seated' || this.state === 'rising') && !owns && !this.lost;
  }

  /** Slumped on his throne, sad, his crown gone (the playtest of 2026-11-22). */
  sad(owns: boolean): boolean {
    return this.state === 'seated' && (owns || this.lost);
  }

  /** One hit and he is a heap of bones. */
  beaten(): void { this.state = 'beaten'; this.lost = true; }

  /** His crown is gone (a host's word to a late joiner): he sits without it and has nothing to fight for. */
  loseCrown(): void { this.lost = true; }

  get crownLost(): boolean { return this.lost; }

  /** Back on his throne (pulled together again, or the fight was left). */
  seated(): void { this.state = 'seated'; }

  /** Sitting down: only a hero wearing his crown may; the keeper comments every time. */
  sit(worn: boolean): { ok: boolean; line: string } {
    if (!worn) return { ok: false, line: OCCUPIED };
    const line = SITS[this.sat % SITS.length];
    this.sat++;
    return { ok: true, line };
  }
}

/** How far beside his throne he stands while a hero wears his crown (m, along the hall's width). */
const ASIDE = 2.4;

/** Where Sir Bonesworth is: on his throne's `seat`, or, his crown on a hero's head (`worn`), standing on the `floor` beside it. */
export function keeperSpot(seat: { x: number; y: number; z: number }, floor: number, worn: boolean): { x: number; y: number; z: number } {
  return worn ? { x: seat.x - ASIDE, y: floor, z: seat.z } : seat;
}

/** The brooding cycle (s): bowed most of it, the skull lifted toward the door for a moment near its end. */
export const BROOD = { cycle: 9, liftAt: 6.2, liftFor: 2.0, bow: 0.34 } as const;

/**
 * Crowned on his throne (the playtest of 2026-11-28: "sitting in a cool mysterious way"): bend angles (rad, forward)
 * for his spine, neck and skull, and how bright his eyes burn (0-1). Bowed under the crown, the eyes two faint embers;
 * once a cycle he lifts his skull to the door and they flare, then he sinks back.
 */
export function brood(t: number): { spine: number; neck: number; head: number; eyes: number } {
  const c = ((t % BROOD.cycle) + BROOD.cycle) % BROOD.cycle;
  const u = (c - BROOD.liftAt) / BROOD.liftFor;
  // 0 → 1 → 0 over the lift, eased at both ends (no snap).
  const up = u > 0 && u < 1 ? Math.sin(Math.PI * u) ** 2 : 0;
  const breath = Math.sin(t * 0.8) * 0.03;
  const head = BROOD.bow * (1 - up) + breath;
  return { spine: 0.12 * (1 - up) + breath, neck: 0.18 * (1 - up), head: Math.max(0, head), eyes: Math.min(1, 0.25 + 0.75 * up + Math.abs(breath)) };
}
