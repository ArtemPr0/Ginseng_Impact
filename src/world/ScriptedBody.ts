/**
 * A body a scene moves by hand (the pilgrims of "Typos infect", game/TypoInfectScene; reel Dg-6zsGzvl-): a Meshy model
 * by its registry id, loaded as a landmark's is, that the scene puts somewhere, turns, and has play a clip. What was
 * asked of it before its file arrived is done when it does. It has no collider and no mind: the scene owns it, and
 * takes it away again (dispose).
 */
import { Color, Group, type MeshStandardMaterial, type Object3D } from 'three';
import { MODELS } from '../data/models';
import { loadModelOrWarn, ModelRig, yawToRotation } from '../models/ModelRig';
import { MissingModelPlaceholder } from '../models/Placeholder';
import { disposeObject } from '../render/dispose';

/** As much of a ModelRig as a scripted body uses (tests pass a stand-in). */
export interface BodyRig {
  root: Object3D;
  play(key: string, once?: boolean, speed?: number, fitTo?: number): boolean;
  update(dt: number): void;
  materials?: MeshStandardMaterial[];
}

export interface ScriptedBodyOptions {
  /**
   * The self-light the body has taken on once it is all text (glow(1)): a typo's own (EnemyDef.glow), so the text of
   * a man half overwritten reads as the typos' does and he does not jump brighter when a real typo takes his place.
   * 0 or absent: his materials are left as the file has them.
   */
  glow?: number;
  /**
   * The colour he has gone once he is all text: the typo's he becomes (EnemyDef.tint, the infected's green), both his
   * surface and his light, so the swap for a real typo is not seen. Absent: his own colours, lit white.
   */
  tint?: number;
  /** Loads the rig; null when its file is not there. */
  load?: (id: string) => Promise<BodyRig | null>;
}

/** How much of the full light a body `k` (0..1) of the way to text has: quick at first (the first glyphs must read), all of it at 1. */
export function glowShare(k: number): number {
  return Math.sqrt(Math.min(1, Math.max(0, k)));
}

const WHITE = new Color(0xffffff);
/** His own copy of the file (materials too: the light is his alone). */
const loadRig = (id: string): Promise<BodyRig | null> => loadModelOrWarn(id, MODELS[id]?.label).then((g) => (g ? new ModelRig(id, g, { cloneMaterials: true }) : null));

export class ScriptedBody {
  readonly root = new Group();
  private rig: BodyRig | null = null;
  /** The marker for a model that is not made yet (shown with `?placeholders`). */
  private placeholder: MissingModelPlaceholder | null = null;
  /** The clip last asked for (played when the file arrives). */
  private want: { clip: string; once: boolean; speed: number; fit: number | undefined } | null = null;
  /** His materials that take the light, each with what the file gave it. */
  private readonly lit: Array<{ m: MeshStandardMaterial; color: Color; intensity: number }> = [];
  private readonly dyed: Array<{ m: MeshStandardMaterial; base: Color }> = [];
  private readonly glowTo: number;
  private readonly tintTo: Color | null;
  private k = 0;
  private gone = false;

  constructor(readonly id: string, parent: Object3D, opts: ScriptedBodyOptions = {}) {
    this.root.name = 'body:' + id;
    this.glowTo = opts.glow ?? 0;
    this.tintTo = opts.tint !== undefined ? new Color(opts.tint) : null;
    parent.add(this.root);
    void (opts.load ?? loadRig)(id).then((rig) => {
      if (this.gone) { if (rig) disposeObject(rig.root, true); return; }
      if (!rig) {
        this.placeholder = new MissingModelPlaceholder();
        this.root.add(this.placeholder.group);
        return;
      }
      this.rig = rig;
      this.root.add(rig.root);
      // (Every part of him takes the tint, as the typo who takes his place has it on every material; only what has a
      // map takes the light.)
      if (this.tintTo) for (const m of rig.materials ?? []) this.dyed.push({ m, base: m.color.clone() });
      if (this.glowTo > 0) {
        for (const m of rig.materials ?? []) {
          if (!m.map) continue;
          this.lit.push({ m, color: m.emissive.clone(), intensity: m.emissiveIntensity });
          m.emissiveMap = m.map;
          m.needsUpdate = true;
        }
        this.light();
      }
      const w = this.want;
      if (w) this.start(w.clip, w.once, w.speed, w.fit);
    });
  }

  /** Puts him at (x, y, z) facing `yaw`: the way (cos, sin) points, as a mob's yaw is. */
  place(x: number, y: number, z: number, yaw: number): void {
    this.root.position.set(x, y, z);
    this.root.rotation.y = yawToRotation(yaw);
  }

  /**
   * Plays `clip` (a registry key, or alternatives: 'running|run'). A looped clip may be asked for every frame (it
   * keeps going; `speed` is taken up); a one-shot (`once`) starts over each time it is asked, so it is asked once,
   * and holds its last frame. `fit`: the whole clip in that many seconds. A clip he has not got: he stands idle.
   */
  play(clip: string, once = false, speed = 1, fit?: number): void {
    if (this.gone) return;
    const w = this.want ??= { clip, once, speed, fit };
    w.clip = clip; w.once = once; w.speed = speed; w.fit = fit;
    if (this.rig) this.start(clip, once, speed, fit);
  }

  private start(clip: string, once: boolean, speed: number, fit: number | undefined): void {
    if (!this.rig!.play(clip, once, speed, fit)) this.rig!.play('idle', false, 1, undefined);
  }

  /** How far he has gone to text, 0..1: he takes on that share of the light (ScriptedBodyOptions.glow). */
  glow(k: number): void {
    if (k === this.k) return;
    this.k = k;
    this.light();
  }

  private light(): void {
    const s = glowShare(this.k);
    for (const l of this.lit) {
      l.m.emissive.copy(l.color).lerp(this.tintTo ?? WHITE, s);
      l.m.emissiveIntensity = l.intensity + (this.glowTo - l.intensity) * s;
    }
    if (this.tintTo) for (const d of this.dyed) d.m.color.copy(d.base).lerp(this.tintTo, s);
  }

  update(dt: number): void {
    if (this.gone) return;
    if (this.rig) this.rig.update(dt);
    else this.placeholder?.update(dt);
  }

  /** Out of the world: his own material copies and his skeleton freed, the file's geometry kept for the next one. */
  dispose(): void {
    if (this.gone) return;
    this.gone = true;
    this.root.removeFromParent();
    if (this.placeholder) { this.root.remove(this.placeholder.group); disposeObject(this.placeholder.group); }
    disposeObject(this.root, true);
    this.rig = null;
    this.lit.length = 0;
    this.dyed.length = 0;
  }
}
