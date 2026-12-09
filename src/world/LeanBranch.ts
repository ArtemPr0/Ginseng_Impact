/**
 * The lean sippers on the giant branch (lastchnk, Df0UF94x5FU 3-9 s): high on a huge tree's branch over a night city
 * of orange windows, goblins in gold chains and skeletons sip glowing purple cups, purple vapour curling off them, and
 * among them a glowing violet wireframe figure sits with his own cup. Here the city is Bucket Street (the Lune
 * Quarter's purple houses and the lean castle): the tree stands on free ground at the street's south end and its
 * branch reaches north over the roofs, 8 m up (fliers get there; the view from it is the reel's 9-15 s).
 * The tree is the world tree, the branch the whip branch laid flat and scaled up: both Meshy models by id.
 */
import { AdditiveBlending, Color, Group, type Mesh, type MeshStandardMaterial } from 'three';
import { GALAXY } from '../data/world';
import { PipeSmoke } from '../render/Smoke';
import { modelLandmark } from './ModelLandmark';
import type { RealmApi } from './Realms';

const face = (dir: number) => Math.PI / 2 - dir;

/**
 * The tree (its trunk's radius), the ground it stands on, the branch: how far out its tip reaches north, how high its
 * underside is over the ground, its half-width (the walkable top) and its thickness (the whip branch at scale 0.44:
 * 22 m long, 2.6 m thick).
 */
export const BRANCH = { tree: { x: 968, z: 36 }, trunk: 2.2, ground: 24, length: 22, under: 8, half: 1.2, thick: 2.4, scale: 0.44 } as const;

/** The branch's walkable top (world y). */
export function branchTop(): number { return BRANCH.ground + BRANCH.under + BRANCH.thick; }

/** Who sits or stands on it: model id, where (x, z), which way they look, seated or not, the wireframe one. */
export function branchSippers(): Array<{ id: string; x: number; z: number; yaw: number; seated: boolean; wire?: boolean }> {
  const { x, z } = BRANCH.tree;
  const edge = BRANCH.half - 0.1;
  // Goblins on its edges, legs over the drop, looking out over the city; skeletons standing on its crown, sipping.
  return [
    { id: 'wanderer', x, z: z - 4.5, yaw: face(-Math.PI / 2), seated: true, wire: true },
    { id: 'goblin', x: x - edge, z: z - 6.5, yaw: face(Math.PI), seated: true },
    { id: 'goblin', x: x + edge, z: z - 8.5, yaw: face(0), seated: true },
    { id: 'skeleton-red', x, z: z - 10.5, yaw: face(-Math.PI / 2 + 0.6), seated: false },
    { id: 'goblin', x: x - edge, z: z - 12.5, yaw: face(Math.PI), seated: true },
    { id: 'skeleton-witch', x, z: z - 15, yaw: face(Math.PI / 2 + 0.4), seated: false },
    { id: 'goblin', x: x + edge, z: z - 17, yaw: face(0), seated: true },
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
  const g = BRANCH.ground, top = branchTop();
  api.realm(GALAXY.id);
  api.place(modelLandmark('world-tree', x, z + 1.5, g - 0.5, { scale: 0.7 }));
  // The branch: laid along the street (its length is the file's x), its root end in the trunk; solid on top, open
  // underneath (people walk below it).
  api.place(modelLandmark('whip-branch', x, z - BRANCH.length / 2, g + BRANCH.under, { scale: BRANCH.scale, yaw: Math.PI / 2, collider: 'manual',
    footprints: [{ kind: 'box', x, z: z - BRANCH.length / 2, hw: BRANCH.half, hd: BRANCH.length / 2, top, bottom: g + BRANCH.under }] }));
  for (const s of branchSippers()) {
    // (Seated: hips on the bark, 0.35 m above the clip's chair height, legs over its side.)
    const y = s.seated ? top - 0.35 : top;
    const smoke = s.id === 'goblin' ? new PipeSmoke(0xb36bff) : null;
    api.place(modelLandmark(s.id, s.x, s.z, y, { clip: s.seated ? (s.wire ? 'sit' : 'drink') : 'drink', yaw: s.yaw, collider: 'none',
      onLoad: (m) => {
        if (s.wire) wireframe(m.root);
        const hand = smoke ? m.bone(/right.?hand$/i) : null;
        if (hand && smoke) { smoke.emitter.position.set(0, 0.12, 0.05); hand.add(smoke.emitter); }
      } }));
    if (smoke) api.vfx({ group: smoke.particles, update: (dt) => smoke.update(dt) });
  }
  api.realm(null);
}
