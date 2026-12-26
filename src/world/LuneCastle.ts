/**
 * Yung Lune's throne room, inside the Lune Quarter's moonsap castle (playtest 2026-11-20: "i need you to be able to
 * click F and enter the lean castle that has lean river next to it ... create something inside the castle. Maybe put
 * yung lean in there"). Press F on the castle's front landing, between the two falls pouring off its face.
 *
 * The pillared vault (galaxy-hall.glb from Dd0wR9Jh2lH, as in the island castle's Moon Throne Hall, but violet here)
 * with the castle's moonsap running through it: two falls pour from high on the back wall either side of the dais,
 * their streams run past the marble throne where Yung Lune sits and join in a river down the aisle to the door. His
 * court lines the river (DeXn5rSPxR8, DeldocTvFiB): gold-grilled skeletons sipping double cups, blue knights raising
 * goblets; two of the kingdom's black dragons lie at the foot of the dais (Den1ausBXai); purple braziers between the
 * pillars, tables heaped with gold in the side aisles, purple crystals along the walls.
 *
 * galaxy-hall.glb at 15 m (CastleHall.ts measured it): 27 × 27 m, its floor 0.1–0.3 m up, the vault from about 11 m;
 * a clear aisle 8 m wide; pillars at x ±7.5 and ±11.5 from its middle and z −11.5, −5, 4 and 10.5, 2.4 m through; the
 * model's own pedestal throne 2.1 m high at z −10.4.
 */
import { Color, Group, type Mesh, type MeshStandardMaterial, PointLight, Vector3 } from 'three';
import { GALAXY, LEAN_QUARTER, LUNE_CASTLE } from '../data/world';
import { MODELS } from '../data/models';
import { darkHollow } from '../render/Floors';
import { glowSprite } from '../render/Glow';
import { patchRetint } from '../render/Materials';
import type { ModelRig } from '../models/ModelRig';
import type { Footprint } from './Colliders';
import { hallFloor, hallShell, throneSolid } from './HallShell';
import { cascade } from './Falls';
import { fire, PURPLE_FIRE } from './Fire';
import type { Placement } from './Flora';
import type { Interactable, Teleport } from './Interact';
import { modelLandmark } from './ModelLandmark';
import type { RealmApi } from './Realms';
import { waterRibbon } from './Water';

/**
 * The landing at the top of the castle's front stairs, before its door (castle.glb at LEAN_QUARTER.castle faces east:
 * its stairs climb 6.56 m from the quarter's floor to a landing 10 m east of its middle, measured headless).
 */
export const LUNE_CASTLE_DOOR = { x: LEAN_QUARTER.castle.x + 10, z: LEAN_QUARTER.castle.z, y: GALAXY.y + 6.56 } as const;

const face = (yaw: number) => Math.PI / 2 - yaw;
const PILLAR_X = [-11.5, -7.5, 7.5, 11.5];
const PILLAR_Z = [-11.5, -5, 4, 10.5];
/** The castle's own moonsap (LeanQuarter.ts LEAN_FALL). */
const MOONSAP = new Color(0.62, 0.22, 1.25);
const RIVER: [number, number, number] = [0x2a0a5a, 0xa64dff, 0xf0d0ff];

function restyle(model: ModelRig, fn: (mat: MeshStandardMaterial) => void): void {
  model.root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const mat = (m.material as MeshStandardMaterial).clone();
    fn(mat);
    m.material = mat;
  });
}

export function buildLuneCastle(api: RealmApi, teleport: Teleport): Interactable[] {
  const R = LUNE_CASTLE;
  const x = R.x, z = R.z, y = R.y;
  api.realm(R.id);
  const glow = (color: number, size: number, gx: number, gy: number, gz: number, opacity = 0.5) => {
    const s = glowSprite(color, size, opacity, true);
    s.position.set(gx, gy, gz);
    api.group.add(s);
  };
  api.group.add(darkHollow(x, y, z, 40, R.fog.color));
  api.place(modelLandmark('galaxy-hall', x, z, y, { collider: 'none', onLoad: (m) => restyle(m, (mat) => { patchRetint(mat, new Color(0.6, 0.36, 1.0)); mat.roughness = Math.max(0.85, mat.roughness); mat.metalness = 0; }) }));
  const floor = y + 0.15;
  // (The hall's floor and rock by its mesh, HallShell: a hand-made floor stood 0.27 m under the one one sees.)
  const solid: Footprint[] = hallShell(x, y, z);
  for (const px of PILLAR_X) for (const pz of PILLAR_Z) solid.push({ kind: 'cyl', x: x + px, z: z + pz, r: 1.2, top: y + 11 });
  // The model's pedestal throne at the far end, solid.
  const DAIS = { x, z: z - 10.4 };
  solid.push({ kind: 'box', x, z: DAIS.z - 0.3, hw: 2.6, hd: 2.0, top: y + 2.1 }, { kind: 'box', x, z: DAIS.z - 0.6, hw: 3, hd: 0.5, top: y + 5.6 });

  // Yung Lune's marble throne before the pedestal, on a step, facing the door (ANCHORS.yunglean sits him on it).
  const T = { x, z: z - 6.6 };
  api.place(modelLandmark('marble-throne', T.x, T.z, floor + 0.3, { yaw: face(Math.PI / 2), collider: 'manual', footprints: throneSolid(T.x, floor + 0.3, T.z) }));

  // The moonsap: two falls from high on the back wall either side of the pedestal, their streams past the throne,
  // joining before it in one river down the aisle to the door.
  for (const side of [-1, 1]) {
    const fx = x + side * 4.2, fz = DAIS.z + 0.4;
    api.place(cascade({ x: fx, z: fz, top: y + 9.5, height: 9.35, width: 1.3, yaw: 0, curve: 0.5, color: MOONSAP }));
    api.place(waterRibbon([[fx, fz + 0.6, floor + 0.12], [x + side * 3.6, T.z, floor + 0.12], [x + side * 1.6, T.z + 2.6, floor + 0.12], [x, T.z + 4.4, floor + 0.12]], 0.6, RIVER, 1.4));
    const l = new PointLight(0xb070ff, 22, 14, 1.5);
    l.position.set(fx, y + 3, fz + 1.5);
    api.group.add(l);
    glow(0xc890ff, 4, fx, y + 8.5, fz + 0.3, 0.3);
  }
  const river: Array<[number, number, number]> = [];
  for (let k = T.z - z + 4.4; k <= 12.5; k += 2) river.push([x, z + k, floor + 0.12]);
  api.place(waterRibbon(river, 1.2, RIVER, 1.2));

  // His court along the river, facing it: skeletons sipping double cups, blue knights raising goblets.
  const court: Array<[string, number, number, number]> = [
    ['skeleton-red', -3.4, 0.6, 0], ['skeleton-red', 3.4, -1.6, Math.PI],
    ['blue-knight', -3.4, 6.2, 0], ['blue-knight', 3.4, 4.8, Math.PI],
  ];
  // (Each of these stands on the rock one sees under it: set on the hand-made floor they stood knee-deep in the
  // banks, and their colliders ended a step over the rock, so a hero walked onto them: the review of 2026-12-26.)
  const at = hallFloor(x, y, z);
  for (const [id, dx, dz, yaw] of court) {
    const t0 = api.rnd() * 4;
    const on = at(x + dx, z + dz);
    api.place(modelLandmark(id, x + dx, z + dz, on, { yaw: face(yaw), clip: 'drink', collider: 'manual',
      footprints: [{ kind: 'cyl', x: x + dx, z: z + dz, r: 0.4, top: on + 1.8 }], onLoad: (m) => m.update(t0) }));
  }
  // Two black dragons lying at the foot of the dais, either side of the falls' streams, watching the door.
  const DRAGON = 0.5;
  for (const side of [-1, 1]) {
    const dx = x + side * 5.6, dz = z - 8.2;
    const on = at(dx, dz);
    api.place(modelLandmark('lean-dragon', dx, dz, on, { yaw: face(Math.PI / 2), scale: DRAGON, collider: 'manual',
      footprints: [{ kind: 'cyl', x: dx, z: dz, r: 1.3, top: on + MODELS['lean-dragon'].height * DRAGON * 0.8 }] }));
  }

  // Purple braziers between the inner pillars, two chandeliers over the river.
  for (const side of [-1, 1]) for (const pz of [-0.5, 7.2]) {
    const bx = x + side * 5.2, bz = z + pz;
    const on = at(bx, bz);
    api.place(modelLandmark('brazier', bx, bz, on, { footprints: [{ kind: 'cyl', x: bx, z: bz, r: 0.55, top: on + 1.2 }], collider: 'manual' }));
    api.vfx(fire(bx, on + 1.35, bz, 0.5, 8, PURPLE_FIRE));
  }
  for (const cz of [-2.5, 5.5]) {
    api.place(modelLandmark('chandelier', x, z + cz, y + 6.8, { collider: 'none' }));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; glow(0xe0a8ff, 0.7, x + Math.cos(a) * 0.75, y + 7.35, z + cz + Math.sin(a) * 0.75, 0.55); }
    const l = new PointLight(0xc89aff, 16, 13, 1.5);
    l.position.set(x, y + 6.6, z + cz);
    api.group.add(l);
  }
  // The side aisles: tables heaped with gold, purple crystals growing along the walls.
  for (const side of [-1, 1]) for (const pz of [-1.5, 7.2]) {
    const tx = x + side * 9.5, tz = z + pz;
    const on = at(tx, tz);
    api.place(modelLandmark('coin-table', tx, tz, on, { collider: 'manual', footprints: [{ kind: 'cyl', x: tx, z: tz, r: 0.8, top: on + 0.9 }] }));
    glow(0xffd070, 1.4, tx, on + 1.1, tz, 0.3);
  }
  const crystals: Placement[] = [];
  for (const side of [-1, 1]) for (let k = 0; k < 7; k++) crystals.push({ x: x + side * 12.9, y: floor, z: z - 11 + k * 3.6 + (api.rnd() - 0.5), yaw: api.rnd() * 6, scale: 0.8 + api.rnd() * 0.9 });
  api.flora('purple-crystal', crystals);

  // The door out, at the near end.
  const exitZ = z + 12.6;
  api.place(modelLandmark('treehouse-door', x, exitZ + 0.6, floor, { yaw: face(-Math.PI / 2), collider: 'none', scale: 3 / MODELS['treehouse-door'].height }));
  glow(0xc8a0ff, 1.8, x, floor + 3.2, exitZ + 0.9, 0.18);
  api.place({ object: new Group(), footprints: solid });
  api.realm(null);

  const D = LUNE_CASTLE_DOOR;
  const exitAt = new Vector3(x, floor, exitZ - 0.6);
  return [
    { pos: new Vector3(D.x, D.y, D.z), range: 3, zone: GALAXY.id, label: () => 'Enter the castle', act: () => teleport(x, floor, exitZ - 4.5, -Math.PI / 2, R.name) },
    { pos: exitAt, range: 1.6, zone: R.id, label: () => 'Leave the castle', act: () => teleport(D.x + 0.4, D.y, D.z, 0) },
  ];
}
