import type { Actor } from '../data/memories';
import { cinematicLength, sampleCinematic, type CineFrame, type Cinematic } from './Cinematic';

/** Seconds the memory's title card stays up at the start of its flashback. */
export const TITLE_SECONDS = 3.5;

export interface Reel {
  id: string;
  title: string;
  actors: readonly Actor[];
  scene: Cinematic;
  /** Called once it has played to its end (the finale hands over to the ending). */
  onEnd?: () => void;
}

export interface FlashFrame {
  /** This update began a reel (the caller sets out its actors and freezes the world). */
  started?: Reel;
  /** This update finished one (the caller clears the stage and gives the world back). */
  ended?: Reel;
  frame?: CineFrame;
  title?: string | null;
}

/**
 * The flashbacks waiting to be played (v15, "Who We Were"): one at a time, in the order they came (a friend's shard
 * picked up during one of yours waits its turn). Pure: main.ts moves the camera and the HUD from what `update` says.
 */
export class Flashbacks {
  private readonly queue: Reel[] = [];
  private current: Reel | null = null;
  private t = 0;

  play(reel: Reel): void {
    this.queue.push(reel);
  }

  /** Forgets the reels still waiting (the one playing plays on). */
  drop(): void {
    this.queue.length = 0;
  }

  get active(): boolean {
    return this.current !== null || this.queue.length > 0;
  }

  update(dt: number): FlashFrame {
    if (!this.current) {
      const next = this.queue.shift();
      if (!next) return {};
      this.current = next;
      this.t = 0;
      return { started: next, frame: sampleCinematic(next.scene, 0), title: next.title };
    }
    this.t += dt;
    const reel = this.current;
    if (this.t >= cinematicLength(reel.scene)) {
      this.current = null;
      return { ended: reel, frame: sampleCinematic(reel.scene, this.t), title: null };
    }
    return { frame: sampleCinematic(reel.scene, this.t), title: this.t < TITLE_SECONDS ? reel.title : null };
  }
}
