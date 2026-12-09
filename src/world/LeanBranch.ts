/**
 * The lean sippers on the giant branch (lastchnk, Df0UF94x5FU 3-9 s): high on a huge tree's branch over a night city
 * of orange windows, goblins in gold chains and skeletons sip glowing purple cups, purple vapour curling off them, and
 * among them a glowing violet wireframe figure sits with his own cup. Here the city is Bucket Street (the Lune
 * Quarter's purple houses and the lean castle): the tree stands on free ground at the street's south end and its
 * branch reaches north over the roofs, 9 m up (fliers get there; the view from it is the reel's 9-15 s).
 * The tree is the world tree, the branch the whip branch laid flat and scaled up: both Meshy models by id.
 */
import { AdditiveBlending, Color, Group, type Mesh, type MeshStandardMaterial } from 'three';
import { GALAXY } from '../data/world';
import { PipeSmoke } from '../render/Smoke';
import { modelLandmark } from './ModelLandmark';
import type { RealmApi } from './Realms';

const face = (dir: number) => Math.PI / 2 - dir;

/**
 * Where the branch leaves the tree (`tree`; the tree itself stands at `treeAt`, its crown clear of the beam), the trunk's
 * radius, the ground, the branch: how far out its tip reaches north, how high its
 * underside is over the ground, its half-width (the walkable top) and its thickness (the whip branch at scale 0.44:
 * 22 m long, 2.6 m thick).
 */
export const BRANCH = { tree: { x: 968, z: 36 }, trunk: 2.2, ground: 24, length: 22, under: 9, half: 1.2, thick: 2.4, scale: 0.44, treeAt: { x: 968, z: 46 } } as const;

/** The branch's walkable top (world y). */
export function branchTop(): number { return BRANCH.ground + BRANCH.under + BRANCH.thick; }

/**
 * Who sits or stands on it: model id, where (x, z) and the bark's top there (`y`, ray-probed over the whip branch's baked
 * grid: a ~1 m wide beam along x 967-968, 34.3-35.6 high), which way they look, seated or not, the wireframe one.
 */
export function branchSippers(): Array<{ id: string; x: number; z: number; y: number; yaw: number; seated: boolean; wire?: boolean }> {
  // Goblins sat astride it looking out over the city; skeletons standing on it, sipping.
  return [
    { id: 'wanderer', x: 967.25, z: 33, y: 34.4, yaw: face(Math.PI), seated: true, wire: true },
    { id: 'goblin', x: 967.5, z: 30.5, y: 34.4, yaw: face(0), seated: true },
    { id: 'goblin', x: 967.0, z: 28.5, y: 34.4, yaw: face(Math.PI), seated: true },
    { id: 'skeleton-red', x: 967.25, z: 26, y: 34.6, yaw: face(-Math.PI / 2 + 0.6), seated: false },
    { id: 'goblin', x: 967.25, z: 23.5, y: 34.55, yaw: face(0), seated: true },
    { id: 'skeleton-witch', x: 968, z: 20.5, y: 35, yaw: face(Math.PI / 2 + 0.4), seated: false },
    { id: 'goblin', x: 968, z: 16, y: 35.5, yaw: face(Math.PI), seated: true },
  ];
}

/** The violet wireframe glow (the reel's figure is all lit lines, no skin). */
function wireframe(root: Group): void {
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const mat = (m.material as MeshStandardMaterial).clone();
    mat.wireframe = true;
    mat.map = null;
    // (Dim, see-through lines: a 30k-triangle body at full glow blooms into a solid blob.)
    mat.color.set(0x3a1a8a);
    mat.emissive = new Color(0x7a3aff);
    mat.emissiveIntensity = 0.55;
    mat.transparent = true;
    mat.opacity = 0.5;
    mat.blending = AdditiveBlending;
    mat.depthWrite = false;
    m.material = mat;
  });
}

export function buildLeanBranch(api: RealmApi): void {
  const { x, z } = BRANCH.tree;
  const g = BRANCH.ground;
  api.realm(GALAXY.id);
  api.place(modelLandmark('world-tree', BRANCH.treeAt.x, BRANCH.treeAt.z, g - 0.5, { scale: 0.7 }));
  // The branch: laid along the street (its length is the file's x), its root end in the trunk; solid on top, open
  // underneath (people walk below it).
  api.place(modelLandmark('whip-branch', x, z - BRANCH.length / 2, g + BRANCH.under, { scale: BRANCH.scale, yaw: Math.PI / 2 }));
  for (const s of branchSippers()) {
    // (Seated: hips on the bark, 0.35 m above the clip's chair height, legs over its side.)
    const y = s.seated ? s.y - 0.35 : s.y;
    const smoke = s.id === 'goblin' ? new PipeSmoke(0xb36bff) : null;
    api.place(modelLandmark(s.id, s.x, s.z, y, { clip: s.seated ? (s.wire ? 'sit' : 'drink') : 'drink', yaw: s.yaw, collider: 'none',
      onLoad: (m) => {
        if (s.wire) wireframe(m.root);
        const hand = smoke ? m.bone(/right.?hand$/i) : null;
        if (hand && smoke) { smoke.emitter.position.set(0, 0.12, 0.05); hand.add(smoke.emitter); }
      } }));
    // (Puffing only once it is in his hand: before, its emitter sits at the world's origin.)
    if (smoke) api.vfx({ group: smoke.particles, update: (dt) => { if (smoke.emitter.parent) smoke.update(dt); } });
  }
  api.realm(null);
}
