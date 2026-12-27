/**
 * The typos' mark in the text world (PlainMask, mark 'typo'): AsciiPass draws a marked body's glyphs in the infected's
 * green, bright, whatever the night makes of the body itself. (The playtest of 2026-12-26, the third: "this zombie
 * scene isn't very clear that they are zombies". They were the dim grey of the Gorge's bystanders.) One alight is
 * left to its fire's orange.
 */
import type { Object3D } from 'three';
import { burning, isTypo } from '../combat/Typos';
import type { PlainMask } from '../render/PlainMask';

export interface MarkedMob {
  readonly def: { readonly kind: string; readonly flammable?: boolean };
  readonly alive: boolean;
  readonly object: Object3D;
  readonly aura: { element: string } | null;
  readonly pos: { readonly x: number; readonly z: number };
}

/** A typo this near the hero is upon him: the text world drains of its colour while one is (main.ts). */
export const TYPO_DRAIN_REACH = 16;

export class TypoMarks {
  private readonly on = new Map<MarkedMob, () => void>();

  constructor(private readonly mask: PlainMask) {}

  /**
   * `mobs`: every mob there is now. Marks the living typos among them, and takes the mark off those dead or gone.
   * Returns how many are about the hero at `hero`, within TYPO_DRAIN_REACH of him. (Not how many there are: five
   * shamble about the Gorge's west field for good, and the whole Gorge was grey for it wherever he stood.)
   */
  sync(mobs: readonly MarkedMob[], hero: { readonly x: number; readonly z: number }): number {
    for (const [e, off] of this.on) if (!e.alive || !mobs.includes(e)) { off(); this.on.delete(e); }
    let near = 0;
    for (const e of mobs) {
      if (!e.alive || !isTypo(e.def.kind)) continue;
      if (Math.hypot(e.pos.x - hero.x, e.pos.z - hero.z) <= TYPO_DRAIN_REACH) near++;
      if (!this.on.has(e)) this.on.set(e, this.mask.add(e.object, { amount: () => (burning(e) ? 0 : 1), mark: 'typo', reach: 2 }));
    }
    return near;
  }
}
