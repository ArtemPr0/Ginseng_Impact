import { AnimationAction, AnimationClip, AnimationMixer, AnimationUtils, Box3, DoubleSide, Group, LoopOnce, LoopRepeat, Mesh, type MeshStandardMaterial, Object3D, PropertyBinding, Quaternion, QuaternionKeyframeTrack, type SkinnedMesh, Vector3, VectorKeyframeTrack } from 'three';
import { warnMissing } from './Placeholder';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MODELS, type ModelDef } from '../data/models';
import type { ClipCut } from '../characters/heroClips';
import { emotesFor, withoutHead } from './Emotes';
import { keepOnDispose } from '../render/dispose';

const loader = new GLTFLoader();
const files = new Map<string, Promise<GLTF | null>>();
const models = new Map<string, Promise<GLTF | null>>();
/** The shared emote clips still on their way per model id: they land in the model's animations when this resolves. */
const lateClips = new Map<string, Promise<void>>();

/** Fetches one GLB once; null when it is missing (the dev server answers 404 or an HTML fallback). */
function fetchGlb(file: string): Promise<GLTF | null> {
  let p = files.get(file);
  if (!p) {
    // One request: a missing file comes back as 404 (or the dev server's HTML page), anything else is the GLB.
    const root = `${import.meta.env.BASE_URL}models/`;
    p = fetch(`${root}${file}`)
      .then(async (r) => {
        const ct = (r.headers.get('content-type') ?? '').toLowerCase();
        if (!r.ok || ct.includes('text/html')) return null;
        return loader.parseAsync(await r.arrayBuffer(), root);
      })
      .catch(() => null);
    files.set(file, p);
  }
  return p;
}

/**
 * Loads a model once; resolves null when its file is missing so callers keep the procedural fallback.
 * Clips that live in their own files (`clipFiles`, one animation per GLB as Meshy exports them) are
 * appended to the base model's animation list under their clip key, so `play('walk')` finds them.
 */
export function loadModel(id: string): Promise<GLTF | null> {
  const def = MODELS[id];
  if (!def) return Promise.resolve(null);
  let p = models.get(id);
  if (!p) {
    p = fetchGlb(def.file).then(async (base) => {
      if (!base) return null;
      const fetchClips = (byKey: Record<string, string>) => Promise.all(Object.entries(byKey).map(([key, file]) => fetchGlb(file).then((g) => ({ key, g }))));
      const append = (extra: Array<{ key: string; g: GLTF | null }>, shared = false) => {
        for (const { key, g } of extra) {
          if (!g) continue;
          for (const clip of g.animations) { const c = shared && def.emoteHead === false ? withoutHead(clip) : clip.clone(); c.name = key; base.animations.push(c); }
        }
      };
      // The model's own extra clips (a borrowed sit) come with it; the shared emotes (~7 MB, played only on rare
      // moments) follow when they arrive, so no body waits for them (ModelRig adds them to rigs already built).
      const own = (def.clipFiles ?? {}) as Record<string, string>;
      if (Object.keys(own).length) append(await fetchClips(own));
      const emotes = emotesFor(def, base.animations.map((a) => a.name));
      if (Object.keys(emotes).length) lateClips.set(id, fetchClips(emotes).then((e) => append(e, true)));
      return base;
    });
    models.set(id, p);
  }
  return p;
}

/**
 * Rotation about y that points a model at world direction (cos yaw, sin yaw). Every body in the game is a
 * Meshy export whose front is local +z (after the registry `yaw` correction), so this is the one formula.
 */
export function yawToRotation(yaw: number): number {
  return Math.PI / 2 - yaw;
}

/** `loadModel` that also logs a missing file once (the console is the Meshy to-do list). */
export function loadModelOrWarn(id: string, label?: string): Promise<GLTF | null> {
  return loadModel(id).then((g) => { if (!g) warnMissing(id, label); return g; });
}

export type ClipKey = keyof NonNullable<ModelDef['clips']>;

/**
 * Ground covered per second by Meshy's locomotion presets at normal speed, in heights of the body (measured from
 * the foot bones of the in-place clips). Playing a walk at speed × v / (rate × height) keeps the feet planted.
 */
const STRIDE_RATE: Array<[RegExp, number]> = [
  [/slow_orc_walk/, 0.127], [/monster_walk/, 0.179], [/crawl/, 0.2], [/running|run/, 1.56], [/walking|walk/, 0.877],
];

/**
 * Body heights a second the gait `key` covers at speed 1, playing the clip named `clipName` ('' when the body has
 * none): the body's own table when it has one (ModelDef.stride: its listed gaits only, for clips borrowed through
 * clipFiles, which are named by their keys), else the preset table by the clip's name. 0: not a gait of this body.
 */
export function strideRate(def: Pick<ModelDef, 'stride'> | undefined, key: string, clipName: string): number {
  if (!clipName) return 0;
  if (def?.stride) return def.stride[key as keyof NonNullable<ModelDef['stride']>] ?? 0;
  for (const [re, rate] of STRIDE_RATE) if (re.test(clipName)) return rate;
  return 0;
}

/**
 * Where in an action clip the blow lands (fraction of its length), from the hand bones' fastest swing / lowest
 * reach: Meshy's Attack swings at ~38%, the ground slam lands at ~60%, casts release around 45%, the over-shoulder
 * throw lets go at ~78% (the hands come over the head and down in front), the Spartan kick's leg is straight at ~42% (measured on the keeper, frames at 0.36, 0.44, 0.52).
 */
const STRIKE_AT: Array<[RegExp, number]> = [
  [/charged_ground_slam|slam/, 0.6], [/charged_spell_cast/, 0.45], [/mage_s\w*_cast|spell/, 0.32], [/zombie_scream|scream/, 0.3],
  [/shouting|shout|roar/, 0.2], [/over_shoulder_throw|throw/, 0.78], [/kick/, 0.42], [/attack|punch|slash|bite/, 0.38],
];

/** Where the blow of a clip named `name` lands, 0..1 (STRIKE_AT; 0.4 for a name it does not know). */
export function strikeFraction(name: string): number {
  const n = name.toLowerCase();
  for (const [re, f] of STRIKE_AT) if (re.test(n)) return f;
  return 0.4;
}

/** Clips that are not fighting (see ModelDef.faceForward): sitting, standing up, talking, drinking, kneeling. */
const CALM_CLIP = /sit|stand_up|talk|drink|kneel|bow|lantern|torch/i;

/** Clips whose hips wander off sideways (Meshy's Hit_Reaction drifts half a body): their root is pinned in place. */
const PIN_ROOT = /hit_reaction|hit/i;
const pinned = new WeakSet<AnimationClip>();

/** Each source clip's faceForward copies, by `keep` (ids sharing a file share the source, never the copy). */
const faced = new WeakMap<AnimationClip, Map<number, AnimationClip>>();
const _q = new Quaternion();
const _y = new Quaternion();
const UP = new Vector3(0, 1, 0);

/** A bone's rest rotation and the world's up direction in its parent's frame (both at bind, before any clip). */
export interface BoneRest { q: Quaternion; up: Vector3 }

const _d = new Quaternion();
const _ri = new Quaternion();

/**
 * Keeps only `keep` of the hips' and spine's twist about the vertical in every key of the clip (see
 * ModelDef.faceForward). The twist is measured as the turn from the bone's rest rotation about the world's up axis in
 * its parent's frame: reading a "forward" off the bone itself went wrong for a body whose hips lean at rest (the rock
 * troll's tilt 68°: an attack's pitch read as a 114° turn, and the correction swung its chest away from its target).
 */
function facedClip(src: AnimationClip, keep: number, rest: Map<string, BoneRest>): AnimationClip {
  let byKeep = faced.get(src);
  if (!byKeep) faced.set(src, (byKeep = new Map()));
  let clip = byKeep.get(keep);
  if (!clip) { clip = src.clone(); faceForward(clip, keep, rest); byKeep.set(keep, clip); }
  return clip;
}

function faceForward(clip: AnimationClip, keep: number, rest: Map<string, BoneRest>): void {
  for (const t of clip.tracks) {
    // The hips carry most of the turn; the spine adds its own twist on top.
    if (!/(hips|spine\d?)\.quaternion$/i.test(t.name)) continue;
    const r = rest.get(t.name.slice(0, -'.quaternion'.length));
    const up = r?.up ?? UP;
    if (r) _ri.copy(r.q).invert(); else _ri.identity();
    const v = t.values;
    for (let i = 0; i < v.length; i += 4) {
      _q.set(v[i], v[i + 1], v[i + 2], v[i + 3]);
      // The turn from rest (in the parent's frame), and its twist about the up axis (swing-twist decomposition).
      _d.copy(_q).multiply(_ri);
      let twist = 2 * Math.atan2(_d.x * up.x + _d.y * up.y + _d.z * up.z, _d.w);
      if (twist > Math.PI) twist -= Math.PI * 2;
      if (twist < -Math.PI) twist += Math.PI * 2;
      _y.setFromAxisAngle(up, (keep - 1) * twist);
      _q.premultiply(_y);
      v[i] = _q.x; v[i + 1] = _q.y; v[i + 2] = _q.z; v[i + 3] = _q.w;
    }
  }
}

function pinRoot(clip: AnimationClip): void {
  if (pinned.has(clip)) return;
  pinned.add(clip);
  for (const t of clip.tracks) {
    if (!/hips\.position$/i.test(t.name)) continue;
    const v = t.values;
    for (let i = 3; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; }
  }
}

/**
 * A window cut out of a clip drops every track whose keys all lie outside it (a bone keyed only at the clip's ends):
 * those bones would keep whatever the last clip left them. They get one key, the source posed at the window's start.
 */
function fillMissing(src: AnimationClip, out: AnimationClip, at: number): void {
  const have = new Set(out.tracks.map((t) => t.name));
  for (const t of src.tracks) {
    if (have.has(t.name) || !t.times.length) continue;
    // (Every track makes its own interpolant; the typings leave the factory out.)
    const sampler = (t as unknown as { createInterpolant(): { evaluate(time: number): ArrayLike<number> } }).createInterpolant();
    const value = sampler.evaluate(Math.min(at, t.times[t.times.length - 1]));
    const one = t.clone();
    one.times = new Float32Array([0]);
    one.values = Float32Array.from(value);
    out.tracks.push(one);
  }
}

/**
 * The hips never wander on x/z (held at the source clip's first key: the controller owns every step, lunge and leap;
 * Sword_Judgment travels a metre, Hit_Reaction nearly as much) and, with `ground`, never rise above their rest either:
 * a jump clip's leap is the controller's business, its crouches (below rest) stay.
 */
function pinHips(src: AnimationClip, out: AnimationClip, ground: boolean): void {
  const rest = src.tracks.find((t) => /hips\.position$/i.test(t.name));
  const t = out.tracks.find((x) => /hips\.position$/i.test(x.name));
  if (!rest || !t) return;
  const v = t.values as Float32Array;
  const r = rest.values;
  for (let i = 0; i < v.length; i += 3) { v[i] = r[0]; if (ground) v[i + 1] = Math.min(v[i + 1], r[1]); v[i + 2] = r[2]; }
}

export interface PlayOptions {
  /** A one-shot (attacks, hits, deaths): clamps on its last frame. */
  once?: boolean;
  /** Playback rate (ignored when `fitTo` is set). */
  speed?: number;
  /** Play the whole clip in this many seconds, at a rate within `rate`. */
  fitTo?: number;
  /**
   * Bounds on the fitted rate, [min, max]. The options form (the heroes' cuts, which are already windowed to the
   * move) defaults to 0.5–2.5×; the positional form keeps its old 0.3× floor and no ceiling, so a 6.2 s
   * Sit_to_Stand still fits a mob's 1.4 s rise at 4.4×.
   */
  rate?: [number, number];
  /** Crossfade seconds from whatever is playing (0.18 by default). */
  fade?: number;
  /**
   * Asking again for the one-shot that is already playing starts it over on a twin action, crossfaded over the old
   * swing's tail, instead of popping the same action back to its first frame.
   */
  restart?: boolean;
  /** Start this far into the clip, 0..1. */
  at?: number;
}

/** The fitted-rate bounds: the options form's, and the positional form's (its old floor, no ceiling). */
const FIT_RATE: [number, number] = [0.5, 2.5];
const LEGACY_RATE: [number, number] = [0.3, Infinity];

const mirrored = new WeakMap<AnimationClip, AnimationClip>();

/**
 * The clip played left for right (ModelDef.mirror): each bone takes its mirror twin's turn away from the rest pose,
 * reflected across the body's centre plane (x = 0 in `frame`, the registry-yawed holder whose front is +z). Works on
 * the bones' frame-space rotations, so it does not care how the rig's left and right local axes are set up; it needs
 * a symmetric rest pose (Meshy rigs come from an A-pose). Baked once per clip by sampling it at 30 fps.
 */
function mirrorClip(clip: AnimationClip, scene: Object3D, frame: Object3D): AnimationClip {
  const done = mirrored.get(clip);
  if (done) return done;
  const bones: Object3D[] = [];
  scene.traverse((o) => { if ((o as { isBone?: boolean }).isBone) bones.push(o); });
  const byName = new Map(bones.map((b) => [b.name, b]));
  const twin = (b: Object3D): Object3D => byName.get(b.name.replace(/Left|Right/g, (m) => (m === 'Left' ? 'Right' : 'Left'))) ?? b;
  const restLocal = bones.map((b) => ({ q: b.quaternion.clone(), p: b.position.clone() }));
  const frameQ = new Quaternion();
  const toFrame = (o: Object3D, out: Quaternion): Quaternion => out.copy(frameQ).invert().multiply(o.getWorldQuaternion(new Quaternion()));
  frame.updateWorldMatrix(true, true);
  frame.getWorldQuaternion(frameQ);
  const rest = new Map(bones.map((b) => [b, toFrame(b, new Quaternion())]));
  const parentRest = new Map(bones.map((b) => [b, b.parent ? toFrame(b.parent, new Quaternion()) : new Quaternion()]));
  const hips = bones.find((b) => /hips$/i.test(b.name)) ?? null;
  const hasHipsPos = clip.tracks.some((t) => /hips\.position$/i.test(t.name));
  const mixer = new AnimationMixer(scene);
  const action = mixer.clipAction(clip);
  action.play();
  const n = Math.max(2, Math.round(clip.duration * 30) + 1);
  const times = new Float32Array(n);
  const quats = new Map(bones.map((b) => [b, new Float32Array(n * 4)]));
  const hipsPos = new Float32Array(n * 3);
  const delta = new Quaternion();
  const want = new Map<Object3D, Quaternion>();
  for (let i = 0; i < n; i++) {
    const t = (clip.duration * i) / (n - 1);
    times[i] = t;
    mixer.setTime(Math.min(t, clip.duration - 1e-4));
    frame.updateWorldMatrix(true, true);
    const posed = new Map(bones.map((b) => [b, toFrame(b, new Quaternion())]));
    // Frame-space target of each bone: its twin's turn from rest, reflected (x, y, z, w) → (x, -y, -z, w).
    for (const b of bones) {
      const tw = twin(b);
      delta.copy(posed.get(tw)!).multiply(rest.get(tw)!.clone().invert());
      delta.set(delta.x, -delta.y, -delta.z, delta.w);
      want.set(b, delta.clone().multiply(rest.get(b)!));
    }
    for (const b of bones) {
      const parentQ = b.parent && want.has(b.parent) ? want.get(b.parent)! : parentRest.get(b)!;
      const local = parentQ.clone().invert().multiply(want.get(b)!);
      quats.get(b)!.set([local.x, local.y, local.z, local.w], i * 4);
    }
    if (hips && hasHipsPos && hips.parent) {
      const w = hips.getWorldPosition(new Vector3());
      const f = frame.worldToLocal(w);
      f.x = -f.x;
      const back = hips.parent.worldToLocal(frame.localToWorld(f));
      hipsPos.set([back.x, back.y, back.z], i * 3);
    }
  }
  action.stop();
  mixer.uncacheRoot(scene);
  bones.forEach((b, i) => { b.quaternion.copy(restLocal[i].q); b.position.copy(restLocal[i].p); });
  const animated = new Set(clip.tracks.map((t) => t.name.split('.')[0]));
  const tracks = bones
    .filter((b) => animated.has(b.name) || animated.has(twin(b).name))
    .map((b) => new QuaternionKeyframeTrack(`${b.name}.quaternion`, times, quats.get(b)!) as QuaternionKeyframeTrack | VectorKeyframeTrack);
  if (hips && hasHipsPos) tracks.push(new VectorKeyframeTrack(`${hips.name}.position`, times, hipsPos));
  const out = new AnimationClip(clip.name, clip.duration, tracks);
  mirrored.set(clip, out);
  return out;
}

/** The scale, offset and yaw that put a file at `def.height`, centred on x/z with its feet at y = 0. */
export function normaliseTransform(scene: Object3D, def: ModelDef): { scale: number; offset: Vector3; yaw: number } {
  const box = new Box3().setFromObject(scene);
  const size = new Vector3();
  box.getSize(size);
  const scale = def.height / Math.max(0.001, size[def.fit ?? 'y']);
  const centre = new Vector3();
  box.getCenter(centre);
  return { scale, offset: new Vector3(-centre.x * scale, -(box.min.y * scale) + (def.yOffset ?? 0), -centre.z * scale), yaw: def.yaw ?? 0 };
}

/** Every mesh of a scene in traversal order (flora instancing reads geometry + material from these). */
export function firstMeshes(scene: Object3D): Mesh[] {
  const out: Mesh[] = [];
  scene.traverse((o) => { if ((o as Mesh).isMesh) out.push(o as Mesh); });
  return out;
}

export interface ModelRigOptions {
  /** Give this instance its own material copies (enemies flash on hit without lighting up their siblings). */
  cloneMaterials?: boolean;
}

/**
 * A loaded glTF character: scaled to its target height, feet on the ground, with crossfaded clip playback.
 * Attach `root` where the procedural rig's root used to be.
 */
export class ModelRig {
  readonly root = new Group();
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<string, AnimationAction>();
  private readonly layers = new Map<string, AnimationAction>();
  /** Windows cut out of the clips (cut), by id, and what they were cut from. */
  private readonly cuts = new Map<string, AnimationAction | null>();
  private readonly cutSrcs = new Map<string, ClipCut>();
  /** A second action per clip, so a re-triggered one-shot can crossfade over its own tail (play's `restart`). */
  private readonly twins = new Map<AnimationAction, AnimationAction>();
  /** Every bone's rest, before any clip: the symmetric pose a mirror is solved from. */
  private readonly bindPose: Array<{ bone: Object3D; q: Quaternion; p: Vector3 }> = [];
  private current: AnimationAction | null = null;
  private currentKey = '';
  /** A resumed wind-up fitted to its blow (resumeStrike): past `at` seconds of the clip it plays at `rate`. */
  private strikeFit: { action: AnimationAction; at: number; rate: number } | null = null;
  readonly height: number;
  /** Bounding-box height of the file before scaling (model units), for shader effects in local space. */
  readonly rawHeight: number;
  /** Materials of the loaded meshes (for per-model shader patches). */
  readonly materials: MeshStandardMaterial[] = [];

  private readonly scene: Group;
  /** The registry-yawed group around the file: anchors (pipe smoke, a held staff) live here, in the file's own frame. */
  readonly frame: Group;

  constructor(readonly id: string, gltf: GLTF, opts: ModelRigOptions = {}) {
    const def = MODELS[id];
    // Each rig gets its own copy (skinned meshes need SkeletonUtils so bones and skeletons are duplicated together).
    const scene = cloneSkinned(gltf.scene) as Group;
    scene.traverse((o) => {
      if (!(o as Mesh).isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      const mesh = o as Mesh;
      // Welded drafts ship without normals (scripts/model-tools drops per-face ones): smooth them here, once per file.
      if (!mesh.geometry.attributes.normal) mesh.geometry.computeVertexNormals();
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      // Off-screen models are skipped. Animated bodies get a padded bind-pose sphere so a swinging arm or a crawl
      // never pops out at the screen edge (computing a skinned sphere per frame would cost more than it saves).
      if ((o as SkinnedMesh).isSkinnedMesh) {
        const sphere = mesh.geometry.boundingSphere!.clone();
        sphere.radius *= 1.6;
        (o as SkinnedMesh).boundingSphere = sphere;
      }
      o.frustumCulled = true;
      // (A tint goes on this id's own copy: one file can serve several ids, and a shared material would take them all.)
      const own = !!opts.cloneMaterials || def.tint !== undefined;
      if (own) mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => m.clone()) : mesh.material.clone();
      // (A copy without its own materials wears the file's, as every other copy does: disposeObject leaves those, and
      // the geometry is always the file's.)
      keepOnDispose(mesh.geometry);
      if (!own) keepOnDispose(mesh.material);
      // Meshy textures are unlit and often near-black; a faint cobalt self-light keeps the silhouette readable at night.
      const mats = Array.isArray(mesh.material) ? (mesh.material as MeshStandardMaterial[]) : [mesh.material as MeshStandardMaterial];
      for (const m of mats) {
        if (!m || !('emissive' in m)) continue;
        // A file without a material gets glTF's default (fully metallic → near black at night): make it matte clay.
        if (!m.map) { m.metalness = 0; if (def.tint !== undefined) m.color.setHex(def.tint); }
        // A textured body shared with another id (the Sap-Chucker wears the ghouls' file) is tinted on its own copy.
        else if (def.tint !== undefined && opts.cloneMaterials) m.color.setHex(def.tint);
        if (m.emissive.getHex() === 0) { m.emissive.setHex(0x16224e); m.emissiveIntensity = 0.42; }
        m.roughness = Math.max(m.roughness ?? 1, 0.6);
        if (def.doubleSided) m.side = DoubleSide;
        m.userData.baseEmissive = m.emissive.getHex();
        m.userData.baseIntensity = m.emissiveIntensity;
        this.materials.push(m);
      }
    });
    // Normalise: scale to height, centre on x/z, feet at y = 0.
    const box = new Box3().setFromObject(scene);
    const size = new Vector3();
    box.getSize(size);
    this.rawHeight = size.y;
    const s = def.height / Math.max(0.001, size[def.fit ?? 'y']);
    scene.scale.setScalar(s);
    box.setFromObject(scene);
    const centre = new Vector3();
    box.getCenter(centre);
    scene.position.x -= centre.x;
    scene.position.z -= centre.z;
    scene.position.y -= box.min.y - (def.yOffset ?? 0);
    const holder = new Group();
    holder.rotation.y = def.yaw ?? 0;
    holder.add(scene);
    this.root.add(holder);
    this.scene = scene;
    this.frame = holder;
    this.height = def.height;
    this.mixer = new AnimationMixer(scene);
    scene.traverse((o) => { if ((o as { isBone?: boolean }).isBone) this.bindPose.push({ bone: o, q: o.quaternion.clone(), p: o.position.clone() }); });
    // Clips played left for right (Sir Aldric's idle: the forward, bent arm holds his cup in the left hand).
    const flip = new Set((def.mirror ?? []).flatMap((k) => (def.clips?.[k] ?? k).toLowerCase().split('|')));
    let flipped = false;
    // The hips' and spine's rest rotations and the up axis in their parents' frames, for faceForward.
    const rest = new Map<string, BoneRest>();
    if (def.faceForward !== undefined) {
      scene.updateMatrixWorld(true);
      scene.traverse((o) => {
        if (!/(hips|spine\d?)$/i.test(o.name) || !o.parent) return;
        const pq = o.parent.getWorldQuaternion(new Quaternion()).invert();
        rest.set(o.name, { q: o.quaternion.clone(), up: new Vector3(0, 1, 0).applyQuaternion(pq).normalize() });
      });
    }
    // Tracks for bones this body lacks (a clip borrowed from another rig: finger joints, Meshy's extra chains) would
    // only warn on every bind.
    const nodes = new Set<string>();
    scene.traverse((o) => { nodes.add(PropertyBinding.sanitizeNodeName(o.name)); nodes.add(o.uuid); });
    for (let clip of gltf.animations) {
      clip.tracks = clip.tracks.filter((t) => nodes.has(t.name.slice(0, t.name.lastIndexOf('.'))));
      if (PIN_ROOT.test(clip.name)) pinRoot(clip);
      // (Only the fighting clips: a sit or a talk keeps its own body turn, or the hips spin away from the legs.)
      // (On this id's own copy: ids sharing a file share its clips, and the others must not take this correction.)
      if (def.faceForward !== undefined && !CALM_CLIP.test(clip.name)) clip = facedClip(clip, def.faceForward, rest);
      if (!flipped && flip.has(clip.name.toLowerCase())) { clip = mirrorClip(clip, scene, holder); flipped = true; }
      this.actions.set(clip.name.toLowerCase(), this.mixer.clipAction(clip));
    }
    // The shared emotes, once they arrive (loadModel appends them to the model's animations).
    lateClips.get(id)?.then(() => {
      for (const clip of gltf.animations) {
        const key = clip.name.toLowerCase();
        if (this.actions.has(key)) continue;
        clip.tracks = clip.tracks.filter((t) => nodes.has(t.name.slice(0, t.name.lastIndexOf('.'))));
        this.actions.set(key, this.mixer.clipAction(clip));
      }
      // Lookups that missed before these landed (a cheer asked for too early) must look again, not stay missing.
      this.found.clear();
      for (const [k, v] of this.cuts) if (v === null) this.cuts.delete(k);
    });
    if (def.armDamp || def.legDamp) {
      // Rest pose of the arms and legs, captured before any clip runs (see ModelDef.armDamp, legDamp).
      scene.traverse((o) => {
        if (def.armDamp && /(left|right)(shoulder|arm|forearm)$/i.test(o.name)) this.damped.push({ bone: o, rest: o.quaternion.clone(), k: def.armDamp });
        else if (def.legDamp && /(left|right)(upleg|leg|thigh|calf)$/i.test(o.name)) this.damped.push({ bone: o, rest: o.quaternion.clone(), k: def.legDamp });
      });
    }
    this.play('idle');
  }

  private readonly damped: Array<{ bone: Object3D; rest: Quaternion; k: number }> = [];

  /** Clip key → action, once looked up (play() and has() run for every body every frame). */
  private readonly found = new Map<string, AnimationAction | null>();

  private find(key: ClipKey | string): AnimationAction | null {
    const cut = this.cuts.get(key);
    if (cut) return cut;
    let hit = this.found.get(key);
    if (hit === undefined) { hit = this.lookup(key); this.found.set(key, hit); }
    return hit;
  }

  private lookup(key: ClipKey | string): AnimationAction | null {
    const def = MODELS[this.id];
    // A clip entry may list alternatives ("slam|attack|punch"); the first alternative with a match wins.
    const name = matchClip(def.clips?.[key as ClipKey] ?? key, [...this.actions.keys()]);
    return name === null ? null : this.actions.get(name) ?? null;
  }

  /**
   * Crossfades to a clip (or a cut). `once` clips (attacks, hits) clamp on their last frame. `fitTo` plays the whole
   * clip in that many seconds, so a swing finishes exactly when the game's attack window does. The positional form
   * `play(key, once, speed, fitTo)` and the options form `play(key, { once, speed, fitTo, fade, restart, at })` do the
   * same thing, except for the fitted rate's bounds (PlayOptions.rate). (The fade never warps: a warped crossfade
   * would throw the fitted rate away and end the clip at 1×.)
   */
  play(key: ClipKey | string, onceOrOpts: boolean | PlayOptions = false, speed = 1, fitTo?: number): boolean {
    const o: PlayOptions = typeof onceOrOpts === 'object' ? onceOrOpts : { once: onceOrOpts, speed, fitTo, rate: LEGACY_RATE };
    let action = this.find(key);
    if (!action) return false;
    const once = !!o.once;
    const [lo, hi] = o.rate ?? FIT_RATE;
    const rate = (a: AnimationAction): number => (o.fitTo ? Math.min(hi, Math.max(lo, a.getClip().duration / Math.max(0.05, o.fitTo))) : o.speed ?? 1);
    const same = !!this.current && this.current.getClip() === action.getClip();
    // Asking again for the clip that is playing keeps it going (and lets go of a holdAt freeze).
    if (same && !once) { this.current!.timeScale = rate(this.current!); this.current!.paused = false; return true; }
    if (same && once) action = o.restart ? this.twin(this.current!) : this.current!;
    action.reset();
    action.setLoop(once ? LoopOnce : LoopRepeat, Infinity);
    action.clampWhenFinished = once;
    action.timeScale = rate(action);
    action.enabled = true;
    action.weight = key === 'idle' ? MODELS[this.id]?.idleBlend ?? 1 : 1;
    if (o.at) action.time = action.getClip().duration * Math.max(0, Math.min(0.999, o.at));
    if (this.current && this.current !== action) action.crossFadeFrom(this.current, o.fade ?? 0.18, false);
    action.play();
    this.current = action;
    this.currentKey = key;
    this.strikeFit = null;
    return true;
  }

  /** The other action of this clip (made once): two can crossfade into each other. */
  private twin(a: AnimationAction): AnimationAction {
    let t = this.twins.get(a);
    if (!t) {
      t = new AnimationAction(this.mixer, a.getClip());
      this.twins.set(a, t);
      this.twins.set(t, a);
    }
    return t;
  }

  /** The action playing now (tools read its time and rate). */
  get action(): AnimationAction | null {
    return this.current;
  }

  get playing(): string {
    return this.currentKey;
  }

  /** True when `key` resolves to a clip on this body. */
  has(key: ClipKey | string): boolean {
    return this.find(key) !== null;
  }

  /** Name of the clip `key` resolves to (lower case), or ''. */
  clipName(key: ClipKey | string): string {
    return this.find(key)?.getClip().name.toLowerCase() ?? '';
  }

  /** Metres per second the locomotion clip `key` covers at speed 1 on this body (0 when it is not a locomotion clip). */
  strideSpeed(key: ClipKey | string): number {
    return strideRate(MODELS[this.id], key, this.clipName(key)) * this.height;
  }

  /**
   * Plays a one-shot so that its blow (STRIKE_AT) lands `seconds` from now: the wind-up of the clip fills the
   * wind-up of the move, and the follow-through plays out at the same pace afterwards.
   */
  playStrike(key: ClipKey | string, seconds: number): boolean {
    const action = this.find(key);
    if (!action) return false;
    const at = this.strikeOf(key);
    const speed = Math.min(4, Math.max(0.35, (action.getClip().duration * at) / Math.max(0.05, seconds)));
    return this.play(key, true, speed);
  }

  /** Where the blow of `key` lands, 0..1: a cut's measured strike, else the STRIKE_AT guess for the clip's name. */
  strikeOf(key: ClipKey | string): number {
    const src = this.cutSrcs.get(key);
    if (src?.strike !== undefined) return src.strike;
    return strikeFraction(this.clipName(key));
  }

  /**
   * A window of a clip as its own action under `id` (made once): `src.from`–`src.to` seconds of the source clip
   * (30 fps frames, AnimationUtils.subclip), mirrored first when asked, every bone keyed (fillMissing), the hips held
   * in place on x/z unless `keepRoot`, and kept on the ground for a jump (pinHips). Null when the source clip is not on
   * this body.
   */
  cut(id: string, src: ClipCut): AnimationAction | null {
    const had = this.cuts.get(id);
    if (had !== undefined) return had;
    const base = this.find(src.key);
    if (!base) { this.cuts.set(id, null); return null; }
    let clip = base.getClip();
    if (src.mirror) clip = this.mirrored(clip);
    const from = Math.max(0, src.from ?? 0);
    const to = Math.max(from + 1 / 30, Math.min(clip.duration, src.to ?? clip.duration));
    const fps = 30;
    // (Half a frame either side: a key at exactly `from` or `to` is kept whatever the float rounding of time × fps.)
    const out = AnimationUtils.subclip(clip, `${clip.name}#${id}`, Math.round(from * fps) - 0.5, Math.round(to * fps) + 0.5, fps);
    fillMissing(clip, out, from);
    if (!src.keepRoot) pinHips(clip, out, !!src.groundHips);
    out.resetDuration();
    const a = this.mixer.clipAction(out);
    this.cuts.set(id, a);
    this.cutSrcs.set(id, src);
    return a;
  }

  /** The clip played left for right, registered as `<name>#m` (made once; the registry's own mirrors are reused). */
  private mirrored(clip: AnimationClip): AnimationClip {
    const key = `${clip.name}#m`.toLowerCase();
    const had = this.actions.get(key);
    if (had) return had.getClip();
    // The mirror is solved from the symmetric rest pose: put the bones back for the solve, then restore the posed state.
    const posed = this.bindPose.map((b) => ({ bone: b.bone, q: b.bone.quaternion.clone(), p: b.bone.position.clone() }));
    for (const b of this.bindPose) { b.bone.quaternion.copy(b.q); b.bone.position.copy(b.p); }
    const m = mirrorClip(clip, this.scene, this.frame);
    for (const b of posed) { b.bone.quaternion.copy(b.q); b.bone.position.copy(b.p); }
    this.actions.set(key, this.mixer.clipAction(m));
    return m;
  }

  /**
   * Poses the playing clip at each of `fractions` of its length in turn, calling `fn` with the body posed (world
   * matrices updated), then puts the clip back where it was. Measures a clip once (which hand a drink lifts).
   */
  sampleClip(fractions: number[], fn: (f: number) => void): void {
    const a = this.current;
    if (!a) return;
    const t0 = a.time;
    for (const f of fractions) {
      a.time = a.getClip().duration * f;
      this.mixer.update(0);
      this.root.updateWorldMatrix(true, true);
      fn(f);
    }
    a.time = t0;
    this.mixer.update(0);
    this.root.updateWorldMatrix(true, true);
  }

  /** Freezes the current clip once it reaches `fraction` of its length (a jump's apex, a charge's wind-up). */
  holdAt(fraction: number): void {
    const a = this.current;
    if (a && !a.paused && a.time >= a.getClip().duration * fraction) a.paused = true;
  }

  /**
   * A layer: clip `key` cut down to the rotations of the bones matching `bones`, as its own action (stopped). Played
   * with a large weight it takes those bones over from the base clip (the mixer averages by weight) and leaves the
   * rest of the body alone: a sip of lean while walking.
   */
  layer(key: ClipKey | string, bones: RegExp): AnimationAction | null {
    const base = this.find(key);
    if (!base) return null;
    const clip = base.getClip();
    const id = `${clip.name}#${bones.source}`;
    let a = this.layers.get(id);
    if (!a) {
      const tracks = clip.tracks.filter((t) => t.name.endsWith('.quaternion') && bones.test(t.name.slice(0, -'.quaternion'.length)));
      a = this.mixer.clipAction(new AnimationClip(id, clip.duration, tracks));
      this.layers.set(id, a);
    }
    return a;
  }

  /**
   * A layer that holds a pose: the bones matching `bones` where clip `key` has them at `at` of its length (stillClip),
   * as its own action (stopped). Played with a large weight it sets those bones whatever the base clip does with them:
   * the legs of a body whose idle stands it badly.
   */
  still(key: ClipKey | string, bones: RegExp, at = 0): AnimationAction | null {
    const base = this.find(key);
    if (!base) return null;
    const id = `${base.getClip().name}#${bones.source}@${at}`;
    let a = this.layers.get(id);
    if (!a) {
      a = this.mixer.clipAction(stillClip(base.getClip(), bones, at, id));
      this.layers.set(id, a);
    }
    return a;
  }

  /**
   * A layer played once from its start: `key` cut down to the bones matching `bones` (see layer), at `weight` against
   * the base clip's 1 (30 all but replaces those bones), fitted to `fitTo` seconds when given. It switches itself off
   * when it ends; the caller may ease its weight meanwhile (setEffectiveWeight). Null when the clip is not on this body.
   */
  layerOnce(key: ClipKey | string, bones: RegExp, weight = 30, fitTo?: number): AnimationAction | null {
    const a = this.layer(key, bones);
    if (!a) return null;
    a.reset();
    a.setLoop(LoopOnce, 1);
    a.clampWhenFinished = false;
    a.timeScale = fitTo ? Math.min(2.5, Math.max(0.5, a.getClip().duration / Math.max(0.05, fitTo))) : 1;
    a.setEffectiveWeight(weight);
    a.play();
    return a;
  }

  /** Stops every clip: the bones keep the pose they have (the caller moves them by hand). */
  stopAll(): void {
    this.mixer.stopAllAction();
    this.current = null;
    this.currentKey = '';
  }

  /** Shows the current clip frozen at `fraction` of its length (a held pose). */
  freezeAt(fraction: number): void {
    const a = this.current;
    if (!a) return;
    a.time = a.getClip().duration * fraction;
    a.paused = true;
  }

  /** Unfreezes the current clip and plays what is left of it in `seconds`. */
  resumeFit(seconds: number): void {
    const a = this.current;
    if (!a) return;
    a.paused = false;
    a.timeScale = Math.max(0.3, (a.getClip().duration - a.time) / Math.max(0.05, seconds));
  }

  /**
   * Unfreezes the current clip (a held wind-up) so that `strike` (0..1 of the clip) lands `seconds` from now, within
   * 0.5–4×; past the blow it plays on at `afterRate` (the cut's own speed), which update() switches to. A charge let go
   * before the hold frame was reached catches up to the blow instead of trailing the damage (resumeFit spread the
   * whole rest of the clip over the rest of the move, which put the blow late).
   */
  resumeStrike(strike: number, seconds: number, afterRate = 1): void {
    const a = this.current;
    if (!a) return;
    a.paused = false;
    const at = a.getClip().duration * Math.max(0, Math.min(1, strike));
    const left = at - a.time;
    if (left <= 0) { a.timeScale = afterRate; this.strikeFit = null; return; }
    a.timeScale = Math.min(4, Math.max(0.5, left / Math.max(0.05, seconds)));
    this.strikeFit = { action: a, at, rate: afterRate };
  }

  /** First node whose name matches (bone lookups: `bone(/right.?hand/i)`), or null. */
  bone(pattern: RegExp): Object3D | null {
    let found: Object3D | null = null;
    this.scene.traverse((o) => { if (!found && pattern.test(o.name)) found = o; });
    return found;
  }

  /** False for static exports (no animation clips at all). */
  get hasClips(): boolean {
    return this.actions.size > 0;
  }

  /** 0..1 position in the current clip (sync sounds to a looping action). */
  get clipPhase(): number {
    const a = this.current;
    if (!a) return 0;
    const d = a.getClip().duration;
    return d > 0 ? (a.time % d) / d : 0;
  }

  /** True when a one-shot clip has finished. */
  get finished(): boolean {
    return !!this.current && this.current.loop === LoopOnce && !this.current.isRunning();
  }

  update(dt: number): void {
    this.mixer.update(dt);
    const sf = this.strikeFit;
    if (sf && (sf.action !== this.current || sf.action.time >= sf.at)) {
      if (sf.action === this.current) sf.action.timeScale = sf.rate;
      this.strikeFit = null;
    }
    for (const d of this.damped) d.bone.quaternion.slerp(d.rest, d.k);
  }

  get object(): Object3D {
    return this.root;
  }
}

/**
 * The weight a layer needs to take `share` (0..1) of its bones from a base clip weighing 1 (the mixer averages by
 * weight), never more than `cap`: easing the share, not the weight, moves the bones evenly (a weight eased down from
 * 30 still holds three quarters of them at 3).
 */
export function layerWeight(share: number, cap: number): number {
  const s = Math.max(0, Math.min(1, share));
  return s >= 1 ? cap : Math.min(cap, s / (1 - s));
}

/**
 * A held pose for some of a body's bones: the tracks of `clip` whose bone matches `bones` (turns and positions, never
 * scale), each as a single key at what the clip has at `at` (0..1 of its length). Played as a layer over another clip
 * it sets those bones and leaves the rest of the body to that clip.
 */
export function stillClip(clip: AnimationClip, bones: RegExp, at: number, name: string): AnimationClip {
  const t = clip.duration * Math.max(0, Math.min(1, at));
  const tracks = clip.tracks
    .filter((k) => /\.(quaternion|position)$/.test(k.name) && bones.test(k.name.slice(0, k.name.lastIndexOf('.'))))
    .map((k) => {
      const Track = k.constructor as new (name: string, times: number[], values: number[]) => typeof k;
      // (Every track has this method at run time: three's typings leave it out.)
      const value = (k as unknown as { createInterpolant(): { evaluate(t: number): ArrayLike<number> } }).createInterpolant().evaluate(t);
      return new Track(k.name, [0], Array.from(value));
    });
  return new AnimationClip(name, 1, tracks);
}

/**
 * Which clip a registry entry picks: alternatives ("slam|attack|punch") tried in order, each first by exact
 * name, then by substring (case-insensitive). `names` are the clip names as the rig keys them.
 */
export function matchClip(pattern: string, names: string[]): string | null {
  for (const w of pattern.toLowerCase().split('|')) {
    for (const n of names) if (n.toLowerCase() === w) return n;
    for (const n of names) if (n.toLowerCase().includes(w)) return n;
  }
  return null;
}
