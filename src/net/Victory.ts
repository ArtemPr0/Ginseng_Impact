/**
 * The winner's moment (the playtest of 2026-11-20: "make a cool animation of victory for the guy that won"): when a
 * match is won every machine swoops its camera in on the winner and circles them while they cheer, then dance
 * (the shared emotes; Orlan, who has no clips, rises and floats in his glow), then the podium comes up.
 */
type Pt = { x: number; y: number; z: number };

export const VICTORY_LEN = 6.5;
const SWOOP = 1;
const CHEER_UNTIL = 3.2;
const DIST = 5.2;
const HEIGHT = 1.9;
const SPIN = 0.55;

export type VictoryPhase = 'swoop' | 'cheer' | 'dance' | 'done';

export class Victory {
  t = 0;

  /** `at` the winner's feet, `yaw` the way they face (the camera starts in front of them), `hero` their roster id. */
  constructor(public at: Pt, private readonly yaw: number, readonly hero: string) {}

  update(dt: number): void { this.t += dt; }

  get phase(): VictoryPhase {
    return this.t >= VICTORY_LEN ? 'done' : this.t < SWOOP ? 'swoop' : this.t < CHEER_UNTIL ? 'cheer' : 'dance';
  }

  get done(): boolean { return this.t >= VICTORY_LEN; }

  /** The winner's emote now, or null (the swoop; Orlan, who floats instead). */
  get emote(): 'cheer' | 'dance' | null {
    if (this.hero === 'wizard') return null;
    const p = this.phase;
    return p === 'cheer' ? 'cheer' : p === 'dance' ? 'dance' : null;
  }

  /** Orlan's float, metres up (eased in, bobbing). */
  get lift(): number {
    if (this.hero !== 'wizard') return 0;
    const k = Math.min(1, Math.max(0, this.t - SWOOP * 0.5) / 1.2);
    return k * (0.6 + Math.sin(this.t * 2.4) * 0.12);
  }

  /** The camera: in from far during the swoop, then circling at DIST, looking at the winner's chest. */
  camera(): { pos: Pt; look: Pt } {
    const a = this.yaw + this.t * SPIN;
    const k = Math.min(1, this.t / SWOOP);
    const ease = 1 - (1 - k) * (1 - k) * (1 - k);
    const r = DIST + (1 - ease) * 9;
    const h = HEIGHT + (1 - ease) * 6;
    const chest = this.at.y + 1.3 + this.lift;
    return {
      pos: { x: this.at.x + Math.cos(a) * r, y: this.at.y + h, z: this.at.z + Math.sin(a) * r },
      look: { x: this.at.x, y: chest, z: this.at.z },
    };
  }
}
