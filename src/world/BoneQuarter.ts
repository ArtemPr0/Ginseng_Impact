/**
 * The Bone Quarter (data/world BONES; higgsfield's "Grove Street in another universe", Dgsyfypzjri). The reel, shot by shot:
 * - 0-1 s: the moon has a face: black sunglasses, a lit cigar puffing smoke, a gold chain round it ("Even the moon is
 *   gang affiliated."), over a gothic castle-town of orange windows on the water; three skeletons and a lowrider on the quay;
 * - 2-3 s: a green goblin in a gold chain smoking purple smoke over a table of cash and dice;
 * - 4-5 s: the skeleton crew in white tank tops, baggy jeans, bandanas and gold chains, a boombox, palms, torches, a church;
 * - 6 s: knights and goblins round a green card table under a gothic window, a purple full moon outside;
 * - 7-8 s: the goblin boss in a paisley shirt and gold chains, purple smoke, the crew behind him;
 * - 9-10 s: a skeleton dances on a lowrider's hood before a crowd.
 *
 * Here: one street of cobbles along a quay, the bay to the west with the castle-town across it and the gang moon over it,
 * gothic houses down the east side; you arrive at the south end. The crew stands by its lowrider on the quay, the boss
 * at his cash table mid-street, the card game in front of a gothic pavilion, and at the north end, under the church, the
 * block party round a lowrider hopping on its hydraulics. North is -z. Every structure and body is a Meshy model by id.
 */
import { Color, Group, PointLight, Sprite, SpriteMaterial, Vector3, type Mesh, type MeshStandardMaterial } from 'three';
import { BONES } from '../data/world';
import { cobbleFloor } from '../render/Floors';
import { groundGlow } from '../render/Glow';
import { mistLayers } from '../render/LeanFx';
import { patchLitWindows } from '../render/Materials';
import { purpleMoon } from '../render/PurpleMoon';
import { PipeSmoke, puffTexture } from '../render/Smoke';
import type { ModelRig } from '../models/ModelRig';
import { fire } from './Fire';
import type { Placement } from './Flora';
import { modelLandmark } from './ModelLandmark';
import { portal, type PortalLink } from './Portal';
import type { RealmApi } from './Realms';
import { waterSheet } from './Water';

const C = BONES;
/** A model's yaw for facing heading `dir` (atan2(dz, dx)): Meshy models look down their local +z. */
const face = (dir: number) => Math.PI / 2 - dir;
const toward = (x: number, z: number, tx: number, tz: number) => Math.atan2(tz - z, tx - x);

/** The cobbled street on the quay (world bounds); its west edge is the quay wall over the bay. */
export const BONE_STREET = { x0: C.x - 20, x1: C.x + 20, z0: C.z - 75, z1: C.z + 75 } as const;
/** All the dry ground: the street and the strip behind it that the houses stand on. */
export const BONE_GROUND = { x0: C.x - 20, x1: C.x + 52, z0: C.z - 75, z1: C.z + 75 } as const;
/** The bay's surface, a step down from the quay. */
const BAY = C.y - 1.3;
/** Stone landings a step under the quay at its edges (top y - 0.48): a swimmer climbs out onto one, then steps up. */
export const BONE_LANDINGS: ReadonlyArray<{ x: number; z: number; hw: number; hd: number; top: number }> = [
  ...[-40, 0, 40].map((dz) => ({ x: BONE_GROUND.x0 - 0.8, z: C.z + dz, hw: 0.8, hd: 2, top: C.y - 0.48 })),
  { x: C.x, z: BONE_GROUND.z0 - 0.8, hw: 3, hd: 0.8, top: C.y - 0.48 },
  { x: C.x, z: BONE_GROUND.z1 + 0.8, hw: 3, hd: 0.8, top: C.y - 0.48 },
  { x: BONE_GROUND.x1 + 0.8, z: C.z, hw: 0.8, hd: 3, top: C.y - 0.48 },
];
/** The bay: all round the quay out past the realm's edge, so whoever steps or swims off anywhere is in water over a bed, never the void. */
export const BONE_BAY = { x0: C.x - C.radius - 10, x1: C.x + C.radius + 10, z0: C.z - C.radius - 10, z1: C.z + C.radius + 10, y: BAY } as const;
/** Where you arrive: the street's south end, looking up it. */
export const BONE_ARRIVAL = { x: C.x - 2, z: C.z + 62 } as const;
/** The way back, beside where you arrive. */
export const BONE_BACK = { x: C.x + 9, z: C.z + 66 } as const;
/** Where the island's way in stands: the west coast (free, level ground found by a headless sweep, 47 m from any gate). */
export const BONE_GATE = { x: -94, z: -34 } as const;

/** The gothic houses down the east side (model, place, footprint radius), every one facing the street. */
export const BONE_HOUSES: ReadonlyArray<{ id: string; x: number; z: number; r: number }> = [
  { id: 'drowned-church', x: C.x + 37, z: C.z - 57, r: 12 },
  { id: 'drowned-house', x: C.x + 30, z: C.z - 34, r: 6 },
  { id: 'purple-house', x: C.x + 28, z: C.z - 18, r: 5 },
  // (The card game's gothic window, 6 s: the pavilion's arches behind the table.)
  { id: 'gothic-pavilion', x: C.x + 27, z: C.z, r: 3.8 },
  { id: 'drowned-house', x: C.x + 30, z: C.z + 17, r: 6 },
  { id: 'purple-house', x: C.x + 28, z: C.z + 34, r: 5 },
  { id: 'drowned-house', x: C.x + 30, z: C.z + 52, r: 6 },
];

/** A parked or hopping lowrider: centre and the way its nose points (heading, atan2(dz, dx)). */
interface Car { x: number; z: number; heading: number }

/** The crew on the quay (0-1 s, 4-5 s): its lowrider nose north, three skeletons between it and the water, the boombox. */
export const BONE_CREW: { car: Car; skeletons: ReadonlyArray<{ x: number; z: number }>; box: { x: number; z: number } } = {
  car: { x: C.x - 12, z: C.z + 24, heading: -Math.PI / 2 },
  // (The first is Slim, who talks: data/folk.)
  skeletons: [{ x: C.x - 15.3, z: C.z + 18.8 }, { x: C.x - 15.6, z: C.z + 22 }, { x: C.x - 15.9, z: C.z + 25.4 }],
  box: { x: C.x - 16.9, z: C.z + 17.4 },
};

/** The cash table (2-3 s, 7-8 s): the boss behind it (Big Velvet, data/folk), two goblins at it. */
export const BONE_CASH = {
  table: { x: C.x + 8, z: C.z - 10 },
  boss: { x: C.x + 9.2, z: C.z - 10 },
  goblins: [{ x: C.x + 6.9, z: C.z - 10.9 }, { x: C.x + 7.6, z: C.z - 8.8 }],
} as const;

/** The green card table (6 s) in front of the pavilion: knights and goblins round it, each looking at the table. */
export const BONE_CARDS: { table: { x: number; z: number }; players: ReadonlyArray<{ id: string; x: number; z: number; heading: number }> } = {
  table: { x: C.x + 20, z: C.z },
  players: [
    { id: 'knight-npc', x: C.x + 20, z: C.z - 1.5, heading: Math.PI / 2 },
    { id: 'goblin', x: C.x + 20, z: C.z + 1.5, heading: -Math.PI / 2 },
    { id: 'goblin', x: C.x + 18.4, z: C.z, heading: 0 },
    { id: 'knight-npc', x: C.x + 21.6, z: C.z, heading: Math.PI },
  ],
};

/** The block party (9-10 s): the lowrider mid-street, nose south at the crowd, a speaker (a big boombox) each side. */
export const BONE_PARTY: { car: Car; speakers: ReadonlyArray<{ x: number; z: number }> } = {
  car: { x: C.x, z: C.z - 40, heading: Math.PI / 2 },
  speakers: [{ x: C.x - 5.5, z: C.z - 42.5 }, { x: C.x + 5.5, z: C.z - 42.5 }],
};

/** More lowriders parked along the east kerb (4-5 s), noses up and down the street. */
export const BONE_PARKED: ReadonlyArray<Car> = [
  { x: C.x + 15, z: C.z + 44, heading: Math.PI / 2 },
  { x: C.x + 15, z: C.z - 22, heading: -Math.PI / 2 },
];

/** The crowd in a half ring south of the party car, all facing it: skeletons and goblins, two skeletons dancing. */
export function boneCrowd(): Array<{ id: string; x: number; z: number; heading: number; dance: boolean }> {
  const n = 9, r = 7.5, { x: cx, z: cz } = BONE_PARTY.car;
  return Array.from({ length: n }, (_, k) => {
    const a = 0.18 * Math.PI + (k * 0.64 * Math.PI) / (n - 1);
    const id = k % 2 === 0 ? 'skeleton-gangster' : 'goblin';
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    return { id, x, z, heading: toward(x, z, cx, cz), dance: k === 2 || k === 6 };
  });
}

/** The hydraulics (9-10 s): a big hop, a little one, a rest; `lift` metres off the wheels, `pitch` the nose up. */
export function hopAt(t: number): { lift: number; pitch: number } {
  const p = ((t % 3.2) + 3.2) % 3.2;
  const lift = p < 0.5 ? Math.sin((p / 0.5) * Math.PI) * 0.7 : p < 0.9 ? Math.sin(((p - 0.5) / 0.4) * Math.PI) * 0.35 : 0;
  return { lift: Math.max(0, lift), pitch: lift * 0.25 };
}

/**
 * The gang moon in the sky: its height (the model's), and its cigar's tip from the sphere's centre in heights: forward
 * toward the street, up, and to the side (+z, south).
 */
// (The tip: measured in game as the sphere's farthest vertex on its street side, 1.25 radii out.)
export const GANG_MOON = { height: 80, tip: { forward: 0.37, up: -0.44, side: -0.21 } } as const;

/** The busy spots no palm or torch may stand on (with how much room each needs). */
function busy(): Array<{ x: number; z: number; r: number }> {
  return [
    { ...BONE_ARRIVAL, r: 3 }, { ...BONE_BACK, r: 3 },
    { ...BONE_CREW.car, r: 4.5 }, ...BONE_CREW.skeletons.map((s) => ({ ...s, r: 2 })), { ...BONE_CREW.box, r: 2 },
    { ...BONE_CASH.table, r: 3 }, { ...BONE_CARDS.table, r: 3.5 },
    { ...BONE_PARTY.car, r: 9.5 }, ...BONE_PARTY.speakers.map((s) => ({ ...s, r: 2 })), ...BONE_PARKED.map((c) => ({ ...c, r: 4 })),
  ];
}
const clear = (x: number, z: number) => !busy().some((b) => Math.hypot(b.x - x, b.z - z) < b.r) && !BONE_HOUSES.some((h) => Math.hypot(h.x - x, h.z - z) < h.r + 1);

/** The palms down both sides of the street (4-5 s): the quay side and the house side, staggered. */
export function bonePalms(): Array<{ x: number; z: number }> {
  const out: Array<{ x: number; z: number }> = [];
  for (let z = -63; z <= 63; z += 14) out.push({ x: C.x - 18, z: C.z + z });
  for (let z = -56; z <= 56; z += 14) out.push({ x: C.x + 18, z: C.z + z });
  return out.filter((p) => clear(p.x, p.z));
}

/** The torches between the palms. */
export function boneTorches(): Array<{ x: number; z: number }> {
  const out: Array<{ x: number; z: number }> = [];
  for (let z = -56; z <= 56; z += 14) out.push({ x: C.x - 18, z: C.z + z });
  for (let z = -49; z <= 49; z += 14) out.push({ x: C.x + 18, z: C.z + z });
  return out.filter((p) => clear(p.x, p.z));
}

/** Where the way home sets you down: in front of the island gate (it faces +x), walking out of it, the camera behind. */
export function boneReturn(): { x: number; z: number; yaw: number; cameraYaw: number } {
  return { x: BONE_GATE.x + 4, z: BONE_GATE.z, yaw: 0, cameraYaw: -Math.PI / 2 };
}

/** Orange-lit windows on a building: its materials cloned (not every copy of the model), walls darkened. */
function orangeWindows(model: ModelRig, strength = 2.2): void {
  model.root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const mat = (m.material as MeshStandardMaterial).clone();
    mat.color.multiplyScalar(0.6);
    patchLitWindows(mat, strength, new Color(1.0, 0.5, 0.12));
    m.material = mat;
  });
}

/** A sky object: lit by its own texture, never fogged (it hangs hundreds of metres off). */
function skyLit(model: ModelRig, glow: number): void {
  model.root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const mat = (m.material as MeshStandardMaterial).clone();
    mat.fog = false;
    if (mat.map) { mat.emissiveMap = mat.map; mat.emissive = new Color(0xffffff); mat.emissiveIntensity = glow; }
    m.material = mat;
  });
}

/** The gang moon's cigar smoke (0-1 s): big soft puffs rising and spreading off the tip, fog-free like the moon. */
class CigarSmoke {
  readonly group = new Group();
  private readonly puffs: Array<{ s: Sprite; age: number }> = [];
  constructor(private readonly tip: Vector3, private readonly size: number) {
    for (let i = 0; i < 7; i++) {
      const s = new Sprite(new SpriteMaterial({ map: puffTexture(), color: 0xc8c0dc, transparent: true, opacity: 0, depthWrite: false, fog: false }));
      this.group.add(s);
      this.puffs.push({ s, age: (i / 7) * 6 });
    }
  }
  update(dt: number): void {
    for (const p of this.puffs) {
      p.age = (p.age + dt) % 6;
      const k = p.age / 6;
      // (Up and off to his left, the street's right, as in the reel: out past the pale disc into the dark sky where it reads.)
      p.s.position.set(this.tip.x + k * this.size * 0.6, this.tip.y + k * this.size * 2.6 + Math.sin(p.age * 0.9) * this.size * 0.15, this.tip.z - k * this.size * 3.4);
      p.s.scale.setScalar(this.size * (0.4 + k * 1.6));
      (p.s.material as SpriteMaterial).opacity = Math.min(1, k * 8) * (1 - k) * 0.85;
    }
  }
}

export function buildBoneQuarter(api: RealmApi): PortalLink[] {
  const links: PortalLink[] = [];
  const y = C.y;
  const GANG: [number, number] = [0x2a0a3a, 0xffb02a];

  // ===== The way in, on the island: the west coast =====
  const gx = BONE_GATE.x, gz = BONE_GATE.z, gy = api.h(gx, gz);
  api.place(portal(gx, gy + 2.6, gz, 2.2, { vertical: true, facing: 0, colors: GANG }));
  links.push({ at: new Vector3(gx, gy + 1, gz), radius: 1.7, height: 3, to: { x: BONE_ARRIVAL.x, z: BONE_ARRIVAL.z, yaw: -Math.PI / 2, cameraYaw: 0 }, name: C.name });

  api.realm(C.id);
  // ===== The ground: the street's cobbles on the quay, darker cobbles behind it under the houses =====
  const G = BONE_GROUND, S = BONE_STREET;
  // (Dark wet stone: the torches and windows do the lighting, 4-5 s.)
  api.group.add(cobbleFloor((S.x0 + S.x1) / 2, (S.z0 + S.z1) / 2, S.x1 - S.x0, S.z1 - S.z0, y, 0, 0.5));
  api.group.add(cobbleFloor((S.x1 + G.x1) / 2, (G.z0 + G.z1) / 2, G.x1 - S.x1, G.z1 - G.z0, y - 0.01, 0, 0.35));
  api.place({ object: new Group(), footprints: [{ kind: 'box', x: (G.x0 + G.x1) / 2, z: (G.z0 + G.z1) / 2, hw: (G.x1 - G.x0) / 2, hd: (G.z1 - G.z0) / 2, top: y }] });
  api.group.add(mistLayers(C.x + 10, C.z, 90, 160, y + 0.3, 0x5a26b0, 0.16));

  // ===== The bay (0-1 s): dark water a step down from the quay, a stone quay wall, the castle-town across it =====
  // (Round the whole quay: the street's ends and the back of the houses drop into it too. Under the quay it is hidden.)
  const bay = BONE_BAY;
  api.place(waterSheet((bay.x0 + bay.x1) / 2, (bay.z0 + bay.z1) / 2, bay.x1 - bay.x0, bay.z1 - bay.z0, BAY, [0x0a0a3a, 0x4a3ac8, 0xffb070]));
  api.water?.(bay.x0, bay.x1, bay.z0, bay.z1, BAY);
  // (A bed far under the surface: nobody who swims off sinks into the void.)
  api.place({ object: new Group(), footprints: [{ kind: 'box', x: (bay.x0 + bay.x1) / 2, z: (bay.z0 + bay.z1) / 2, hw: (bay.x1 - bay.x0) / 2, hd: (bay.z1 - bay.z0) / 2, top: BAY - 6 }] });
  const wall: Placement[] = [];
  // (Broken where a landing comes up to the quay.)
  for (let z = S.z0 + 1.3; z < S.z1; z += 2.5) if (!BONE_LANDINGS.some((l) => l.x < S.x0 && Math.abs(l.z - z) < l.hd + 1.3)) wall.push({ x: S.x0 - 0.55, y: BAY - 0.15, z, yaw: Math.PI / 2, scale: 1 });
  for (const l of BONE_LANDINGS) {
    api.group.add(cobbleFloor(l.x, l.z, l.hw * 2, l.hd * 2, l.top, 0, 0.35));
    api.place({ object: new Group(), footprints: [{ kind: 'box', x: l.x, z: l.z, hw: l.hw, hd: l.hd, top: l.top }] });
  }
  api.flora('stone-wall', wall, { shadows: false });
  // (Low enough that the gang moon clears its spires seen from the quay.)
  api.place(modelLandmark('spire-city', C.x - 170, C.z - 30, BAY - 3, { scale: 0.5, yaw: face(0), onLoad: (m) => orangeWindows(m, 2.6) }));
  api.place(modelLandmark('castle', C.x - 95, C.z + 45, BAY - 2.5, { yaw: face(0), onLoad: (m) => orangeWindows(m) }));

  // ===== The gang moon over the bay (0-1 s): sunglasses, a lit cigar puffing, a gold chain; fog-free, self-lit =====
  const moonAt = { x: C.x - 240, y: y + 120, z: C.z - 20 };
  const H = GANG_MOON.height;
  api.place(modelLandmark('gang-moon', moonAt.x, moonAt.z, moonAt.y - H / 2, { yaw: face(0), collider: 'none', onLoad: (m) => {
    skyLit(m, 0.55);
    // (The file's face looks up its +y: tipped forward a quarter turn about the sphere's centre to look down +z.)
    m.root.rotation.x = Math.PI / 2;
    m.root.position.set(0, H / 2, -H / 2);
  } }));
  const tip = new Vector3(moonAt.x + GANG_MOON.tip.forward * H, moonAt.y + GANG_MOON.tip.up * H, moonAt.z + GANG_MOON.tip.side * H);
  // (No ember glow: added over the pale moon it vanishes, and the cigar's own tip is lit in its texture.)
  const smoke = new CigarSmoke(tip, H * 0.14);
  api.vfx({ group: smoke.group, update: (dt) => smoke.update(dt) });
  // The purple full moon outside the card game's gothic window (6 s), north over the church.
  const purple = purpleMoon(40);
  purple.position.set(C.x + 40, y + 85, C.z - 420);
  api.group.add(purple);

  // ===== The houses down the east side, windows burning orange =====
  for (const hs of BONE_HOUSES) {
    api.place(modelLandmark(hs.id, hs.x, hs.z, y, { yaw: face(Math.PI), onLoad: (m) => { if (hs.id !== 'gothic-pavilion') orangeWindows(m); } }));
  }

  // ===== Palms and torches down both sides (4-5 s) =====
  api.flora('palm', bonePalms().map((p, i) => ({ x: p.x, y, z: p.z, yaw: i * 1.7, scale: 0.9 + (i % 3) * 0.1 })), { trunk: 0.03 });
  const torchTop = 2.4 * 0.86;
  boneTorches().forEach((t, i) => {
    api.place(modelLandmark('torch-post', t.x, t.z, y, { collider: 'manual', footprints: [{ kind: 'cyl', x: t.x, z: t.z, r: 0.25, top: y + 2.4 }] }));
    api.vfx(fire(t.x, y + torchTop, t.z, 0.24, 1.2));
    // (Its warm pool on the cobbles: the light budget drives the nearest few.)
    const lamp = new PointLight(0xff8a3a, i % 2 === 0 ? 26 : 18, 13, 1.3);
    lamp.position.set(t.x, y + torchTop + 0.3, t.z);
    api.group.add(lamp);
    // (The cobbles' shader takes no point lights: the pool is laid on them.)
    const pool = groundGlow(0xff7a2a, 5.5, 0.32);
    pool.position.set(t.x, y + 0.03, t.z);
    api.group.add(pool);
  });

  // ===== The crew on the quay (0-1 s, 4-5 s) =====
  const car = (c: Car, opts: Parameters<typeof modelLandmark>[4] = {}) => modelLandmark('lowrider', c.x, c.z, y, {
    yaw: face(c.heading), collider: 'manual',
    // (5.2 m by 2.1 m along its heading: the cars stand square to the street, along z.)
    footprints: [{ kind: 'box', x: c.x, z: c.z, hw: 1.05, hd: 2.6, top: y + 1.3 }], ...opts,
  });
  const Q = BONE_CREW;
  api.place(car(Q.car));
  for (const c of BONE_PARKED) api.place(car(c));
  // (Slim, the first, is a talking NPC: data/folk.)
  for (const s of Q.skeletons.slice(1)) {
    api.place(modelLandmark('skeleton-gangster', s.x, s.z, y, { clip: 'idle', yaw: face(0), collider: 'manual', footprints: [{ kind: 'cyl', x: s.x, z: s.z, r: 0.35, top: y + 1.8 }] }));
  }
  api.place(modelLandmark('boombox', Q.box.x, Q.box.z, y, { yaw: face(0), collider: 'manual', footprints: [{ kind: 'box', x: Q.box.x, z: Q.box.z, hw: 0.2, hd: 0.5, top: y + 0.45 }] }));

  // ===== The cash table (2-3 s, 7-8 s): coins heaped on it, the boss's purple smoke =====
  const K = BONE_CASH;
  api.place(modelLandmark('coin-table', K.table.x, K.table.z, y));
  for (const g of K.goblins) {
    api.place(modelLandmark('goblin', g.x, g.z, y, { clip: 'idle', yaw: face(toward(g.x, g.z, K.table.x, K.table.z)), collider: 'manual', footprints: [{ kind: 'cyl', x: g.x, z: g.z, r: 0.35, top: y + 1.1 }] }));
  }
  const puff = new PipeSmoke(0xb36bff);
  puff.emitter.position.set(K.boss.x - 0.3, y + 1.22, K.boss.z);
  api.group.add(puff.emitter);
  api.vfx({ group: puff.particles, update: (dt) => puff.update(dt) });

  // ===== The card game (6 s): a green table in front of the pavilion's arches, knights and goblins round it =====
  const T = BONE_CARDS;
  api.place(modelLandmark('tavern-table', T.table.x, T.table.z, y, { onLoad: (m) => m.root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const mat = (mesh.material as MeshStandardMaterial).clone();
    mat.color.set(0x1f6a3a);
    mesh.material = mat;
  }) }));
  for (const p of T.players) {
    api.place(modelLandmark(p.id, p.x, p.z, y, { clip: 'idle', yaw: face(p.heading), collider: 'manual', footprints: [{ kind: 'cyl', x: p.x, z: p.z, r: 0.35, top: y + (p.id === 'goblin' ? 1.1 : 1.9) }] }));
  }

  // ===== The block party (9-10 s): the lowrider hopping, a skeleton dancing on its hood, speakers, the crowd =====
  const P = BONE_PARTY;
  let t = 0;
  const nose = { x: Math.cos(P.car.heading), z: Math.sin(P.car.heading) };
  const dancer = modelLandmark('skeleton-gangster', P.car.x + nose.x * 1.3, P.car.z + nose.z * 1.3, y + 0.95, { clip: 'dance', yaw: face(P.car.heading), collider: 'none' });
  api.place(car(P.car, {
    update: (dt, root) => {
      t += dt;
      const h = hopAt(t);
      root.position.y = y + h.lift;
      // (Nose up as it leaves the ground: a turn about the car's own side axis.)
      root.rotation.x = -h.pitch * Math.sin(P.car.heading);
      root.rotation.z = h.pitch * Math.cos(P.car.heading);
      dancer.root.position.y = y + 0.95 + h.lift + h.pitch * 1.3;
    },
  }));
  api.place(dancer);
  for (const s of P.speakers) {
    api.place(modelLandmark('boombox', s.x, s.z, y, { scale: 3, yaw: face(Math.PI / 2), collider: 'manual', footprints: [{ kind: 'box', x: s.x, z: s.z, hw: 1.5, hd: 0.45, top: y + 1.35 }] }));
  }
  for (const c of boneCrowd()) {
    api.place(modelLandmark(c.id, c.x, c.z, y, { clip: c.dance ? 'dance' : 'idle', yaw: face(c.heading), collider: 'manual', footprints: [{ kind: 'cyl', x: c.x, z: c.z, r: 0.35, top: y + (c.id === 'goblin' ? 1.1 : 1.8) }] }));
  }

  // ===== The way back =====
  api.place(portal(BONE_BACK.x, y + 2.6, BONE_BACK.z, 2.2, { vertical: true, facing: Math.PI / 2, colors: GANG }));
  links.push({ at: new Vector3(BONE_BACK.x, y + 1, BONE_BACK.z), radius: 1.7, height: 3, to: boneReturn(), name: 'The Island' });

  api.realm(null);
  return links;
}
