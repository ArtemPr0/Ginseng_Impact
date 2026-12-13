/**
 * Every structure and creature in the world is "a Meshy model at a spot": this module places one by its
 * registry id, keeps its colliders, and stands a glowing placeholder there until the GLB exists.
 */
import { chaseDrift, settleSpin, steerHeading } from './Drift';
import { AdditiveBlending, CircleGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { PALETTE } from '../render/palette';
import { MODELS } from '../data/models';
import { loadModelOrWarn, ModelRig, yawToRotation } from '../models/ModelRig';
import { MissingModelPlaceholder, SHOW_PLACEHOLDERS } from '../models/Placeholder';
import { PRESENT_MODELS } from '../data/colliderGrids';
import { gridFootprint, type Footprint } from './Colliders';
import type { Landmark } from './Landmarks';
import { EYE, RIVER_LEVEL } from './Terrain';
import { riverPoint, riverTotal } from './Water';

type HeightAt = (x: number, z: number) => number;

export interface ModelLandmarkOptions {
  /**
   * Colliders. By default ('grid') the model's baked collider (scripts/collider-grids.mjs) makes it exactly as solid
   * as it looks, and a model whose file is missing collides with nothing. 'manual' keeps `footprints` as given
   * (walkway decks); 'none' for things that move or float.
   */
  collider?: 'grid' | 'manual' | 'none';
  footprints?: Footprint[];
  /** Placement scale on top of the registry height. */
  scale?: number;
  /** Clip to play once loaded (walkers want 'walk'); static exports breathe instead. */
  clip?: string;
  yaw?: number;
  /** Placeholder colour. */
  color?: number;
  /** Per-frame hook with the landmark root and the model once it has loaded. */
  update?: (dt: number, root: Group, model: ModelRig | null, player: Vector3) => void;
  /** Called once when the GLB has loaded (hide a stand-in, align props). */
  onLoad?: (model: ModelRig) => void;
}

export interface ModelLandmark extends Landmark {
  root: Group;
  /** Set once the GLB has loaded. */
  model: ModelRig | null;
}

/** Places model `id` at (x, y, z). Missing file → placeholder marker (and one console warning per id). */
export function modelLandmark(id: string, x: number, z: number, y: number, opts: ModelLandmarkOptions = {}): ModelLandmark {
  const root = new Group();
  root.name = 'lm:' + id;
  root.position.set(x, y, z);
  root.rotation.y = opts.yaw ?? 0;
  if (opts.scale) root.scale.setScalar(opts.scale);
  const placeholder = new MissingModelPlaceholder(opts.color ?? PALETTE.rune);
  placeholder.group.visible = false;
  root.add(placeholder.group);
  const mode = opts.collider ?? 'grid';
  let footprints: Footprint[] = [];
  if (mode === 'manual') footprints = opts.footprints ?? [];
  else if (mode === 'grid' && PRESENT_MODELS.has(id)) {
    const g = gridFootprint(id, x, y, z, opts.yaw ?? 0, opts.scale ?? 1);
    footprints = g ? [g] : opts.footprints ?? [];
  }
  const lm: ModelLandmark = {
    object: root, root, model: null, footprints, clip: opts.clip,
    update(dt, player) {
      if (lm.model) {
        lm.model.update(dt);
        // Breathe on top of the pose onLoad left (the drowned houses' lean, a squat scale), never over it.
        if (!lm.model.playing) { breathe += dt; lm.model.root.scale.y = baseScaleY * (1 + Math.sin(breathe * 0.8) * 0.015); lm.model.root.rotation.z = baseTiltZ + Math.sin(breathe * 0.5) * 0.01; }
      } else placeholder.update(dt);
      opts.update?.(dt, root, lm.model, player);
    },
  };
  let breathe = Math.random() * 10;
  let baseTiltZ = 0;
  let baseScaleY = 1;
  void loadModelOrWarn(id, MODELS[id]?.label).then((gltf) => {
    if (!gltf) { placeholder.group.visible = SHOW_PLACEHOLDERS; return; }
    lm.model = new ModelRig(id, gltf);
    root.add(lm.model.root);
    if (opts.clip) lm.model.play(opts.clip);
    opts.onLoad?.(lm.model);
    baseTiltZ = lm.model.root.rotation.z;
    baseScaleY = lm.model.root.scale.y;
  });
  return lm;
}

/** Moves a group along a closed path at `speed`, facing the next waypoint (+x forward), feet on the ground. */
export function pathWalker(g: Group, path: Array<[number, number]>, speed: number, heightAt: HeightAt, lift = 0): (dt: number) => void {
  let seg = 0;
  let along = 0;
  const pos = new Vector3(path[0][0], 0, path[0][1]);
  g.position.copy(pos);
  return (dt) => {
    const a = path[seg];
    const b = path[(seg + 1) % path.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    along += dt * speed;
    if (along >= len) { along = 0; seg = (seg + 1) % path.length; }
    const t = Math.min(1, along / len);
    pos.set(a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t);
    pos.y = Math.max(heightAt(pos.x, pos.z), -20) + lift;
    g.position.lerp(pos, Math.min(1, dt * 3));
    const yaw = Math.atan2(b[0] - g.position.x, b[1] - g.position.z); // local +z (the model's front) toward the next waypoint
    g.rotation.y += Math.atan2(Math.sin(yaw - g.rotation.y), Math.cos(yaw - g.rotation.y)) * Math.min(1, dt * 1.5);
  };
}

/** A model that walks a loop (log giant, spider chapel, colossus, horse and rider). `trail` leaves glowing discs. */
export function walkerLandmark(id: string, path: Array<[number, number]>, speed: number, heightAt: HeightAt, opts: { lift?: number; clip?: string; trail?: boolean; color?: number } = {}): ModelLandmark {
  const lm = modelLandmark(id, path[0][0], path[0][1], 0, { clip: opts.clip ?? 'walk', color: opts.color, collider: 'none' });
  const step = pathWalker(lm.root, path, speed, heightAt, opts.lift ?? 0);
  const base = lm.update!;
  // A ring of 24 discs reused oldest-first (one shared shape; each disc has its own fade).
  const discs: Mesh[] = [];
  const discGeo = new CircleGeometry(4.5, 16);
  const trailMat = new MeshBasicMaterial({ color: PALETTE.electric, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, forceSinglePass: true });
  let sinceDrop = 0;
  lm.update = (dt, player) => {
    step(dt);
    base(dt, player);
    if (!opts.trail) return;
    sinceDrop += dt;
    if (sinceDrop > 4) {
      sinceDrop = 0;
      const disc = discs.length >= 24 ? discs.shift()! : new Mesh(discGeo, trailMat.clone());
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(lm.root.position.x, lm.root.position.y + 0.55, lm.root.position.z);
      if (!disc.parent) lm.root.parent?.add(disc);
      discs.push(disc);
    }
    for (let i = 0; i < discs.length; i++) (discs[i].material as MeshBasicMaterial).opacity = 0.05 + (i / discs.length) * 0.3;
  };
  return lm;
}

/** A model carried down the river (boats). */
/** A drifter's place on the river: read by the host, followed by its friends (co-op, Drift.chaseDrift). */
export interface DriftPlace { s(): number; follow(target: number): void }

export function riverDrifter(id: string, startS: number, speed: number): ModelLandmark & { drift: DriftPlace } {
  // Downstream, bow first (the polyline runs with the current; riverPoint's yaw is the way it flows).
  const p0 = riverPoint(startS);
  const lm = modelLandmark(id, p0.x, p0.z, RIVER_LEVEL + 0.05, { clip: 'idle', collider: 'none' });
  let s = startS;
  let t = 0;
  let spin = 0;
  let heading = p0.yaw;
  let target: number | null = null;
  const base = lm.update!;
  lm.update = (dt, player) => {
    t += dt;
    s += dt * speed;
    if (target !== null) { target += dt * speed; s = chaseDrift(s, target, riverTotal(), dt); }
    const p = riverPoint(s);
    // The river wraps from its west end back to its source: a boat put back there starts bow-on again.
    if (Math.hypot(p.x - lm.root.position.x, p.z - lm.root.position.z) > 5) { heading = p.yaw; spin = 0; }
    lm.root.position.set(p.x, RIVER_LEVEL + 0.05 + Math.sin(t * 1.4) * 0.06, p.z);
    // Bow along the current, swinging round at the bends like a hull; over the eye pool the vortex takes hold and
    // spins it, and once past the pupil it swings back to the current (Drift.ts).
    heading = steerHeading(heading, p.yaw, dt);
    const pupil = Math.max(0, 1 - Math.hypot(p.x - EYE.x, p.z - EYE.z) / 14);
    spin = settleSpin(spin, pupil, dt);
    lm.root.rotation.y = yawToRotation(heading) + spin;
    lm.root.rotation.z = Math.sin(t * 1.1) * 0.03;
    base(dt, player);
  };
  return Object.assign(lm, { drift: { s: () => s, follow: (v: number) => { target = v; } } });
}
