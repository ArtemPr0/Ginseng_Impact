import { describe, expect, it } from 'vitest';
import { HeightWorld, type GridFootprint } from './Colliders';
import { HALL, THRONE, hallRoof, hallShell, throneSolid } from './HallShell';
import { CONTROLLER, createControllerState, stepController, type WorldQuery } from '../player/CharacterController';

/**
 * The pillared hall from the inside (the playtest of 2026-12-26: "the skeleton's legs are inside the floor mesh ... the
 * crown and loot is also kind of stuck inside the floor mesh"). Its floor was a hand-made box 0.27 m under the floor one
 * sees, its rock banks were air, and the throne's stone step stood 0.25 m over its collider: now all three are the mesh's.
 * The numbers below were measured in the running game from the hall's and the throne's own triangles.
 */
describe('the pillared hall is as solid as it looks', () => {
  const X = -1000, Y = 0, Z = 1600;
  const world = new HeightWorld({ heightAt: () => -200 } as never);
  world.add(...hallShell(X, Y, Z));
  const at = (dx: number, dz: number, y?: number) => world.heightAt(X + dx, Z + dz, y);

  it('has its floor where one sees it, all down the aisle', () => {
    for (let dz = -6; dz <= 12; dz += 0.5) for (let dx = -1.5; dx <= 1.5; dx += 0.5) {
      const h = at(dx, dz, Y + 1);
      expect(h, `aisle ${dx},${dz}`).toBeGreaterThan(Y + 0.15);
      expect(h, `aisle ${dx},${dz}`).toBeLessThan(Y + 0.45);
    }
    expect(HALL.floor).toBeGreaterThan(0.2);
    expect(HALL.floor).toBeLessThan(0.35);
  });

  it('does not take its vault for a floor (from just under it, the floor is still the floor)', () => {
    expect(at(0, 3, Y + 9)).toBeLessThan(Y + 0.45);
    expect(at(-2, 9, Y + 9)).toBeLessThan(Y + 0.45);
  });

  it('has solid rock beside the aisle: the banks by the throne, the blocks the pillars stand in', () => {
    // (The 0.8 m banks either side of the aisle before the throne: the crown fell inside the west one.)
    expect(at(-3.0, -5.2, Y + 1)).toBeGreaterThan(Y + 0.6);
    expect(at(3.0, -5.2, Y + 1)).toBeGreaterThan(Y + 0.6);
    // (The rock the pillars rise from.)
    expect(at(-7.5, -5, Y + 1)).toBeGreaterThan(Y + 1.5);
    expect(at(7.5, 4, Y + 1)).toBeGreaterThan(Y + 1.5);
  });

  it('keeps the cross aisle open', () => {
    for (let dx = -9; dx <= 9; dx += 1) expect(at(dx, 0.2, Y + 1), `cross ${dx}`).toBeLessThan(Y + 0.5);
  });

  it('has a vault overhead and walls', () => {
    expect(world.ceilingAt(X, Z + 3, Y + 1)).toBeCloseTo(Y + HALL.vault, 6);
    expect(at(HALL.half + 0.3, 0, Y + 1)).toBeGreaterThan(Y + 50);
  });
});

/**
 * Played in Yung Lune's hall, 2026-12-26: the hero walked up the rock a pillar stands in, dropped into a gap in it and
 * could not walk out. A cell of steep rock had no surface of its own (only faces that look sideways), so under it lay
 * the box below the floor: a pit 2-6 m deep and a quarter of a metre wide, between the rock and the pillar.
 */
describe('the pillared hall has no traps', () => {
  const Y = 0;
  const world = new HeightWorld({ heightAt: () => -200 } as never);
  const shell = hallShell(0, Y, 0);
  world.add(...shell);
  // (Its sixteen pillars, as both rooms built in it stand them.)
  for (const px of [-11.5, -7.5, 7.5, 11.5]) for (const pz of [-11.5, -5, 4, 10.5]) world.add({ kind: 'cyl', x: px, z: pz, r: 1.2, top: Y + 11 });
  const g = shell.find((f) => f.kind === 'grid') as GridFootprint;
  const at = (i: number, k: number) => world.heightAt(g.minX + (i + 0.5) * g.cell, g.minZ + (k + 0.5) * g.cell, Y + 7);
  const h = new Float32Array(g.nx * g.nz);
  for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) h[k * g.nx + i] = at(i, k);
  const inside = (i: number, k: number) => Math.abs(g.minX + (i + 0.5) * g.cell) < HALL.half - 0.4 && Math.abs(g.minZ + (k + 0.5) * g.cell) < HALL.half - 0.4;

  it('has no hole under the floor one sees', () => {
    const holes: string[] = [];
    for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) if (inside(i, k) && h[k * g.nx + i] < Y + 0.1) holes.push(`${i},${k}`);
    expect(holes.length, `cells with no surface: ${holes.slice(0, 8).join(' ')}`).toBe(0);
  });

  it('lets one walk back from wherever one can walk to', () => {
    // A walker steps onto the next cell when it stands no more than a step over his own; he may drop any height.
    const STEP = CONTROLLER.stepHeight - 0.02;
    const seed = Math.floor((3 - g.minZ) / g.cell) * g.nx + Math.floor((0 - g.minX) / g.cell);
    const flood = (ok: (from: number, to: number) => boolean) => {
      const seen = new Uint8Array(h.length); seen[seed] = 1;
      const q = [seed];
      while (q.length) {
        const c = q.pop() as number, i = c % g.nx, k = (c - i) / g.nx;
        for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = i + di, nk = k + dk;
          if (ni < 0 || nk < 0 || ni >= g.nx || nk >= g.nz) continue;
          const n = nk * g.nx + ni;
          if (!seen[n] && ok(c, n)) { seen[n] = 1; q.push(n); }
        }
      }
      return seen;
    };
    const reached = flood((from, to) => h[to] - h[from] <= STEP);
    const back = flood((from, to) => h[from] - h[to] <= STEP);
    const traps: string[] = [];
    for (let c = 0; c < h.length; c++) if (reached[c] && !back[c]) traps.push(`${c % g.nx},${Math.floor(c / g.nx)}@${h[c].toFixed(2)}`);
    expect(traps.length, `cells one can walk into and not out of: ${traps.slice(0, 8).join(' ')}`).toBe(0);
  });
});

/**
 * Played in Yung Lune's hall, 2026-12-26: the hero walked into a pillar, climbed it to its top under the vault, and
 * stood 80 m up on the box that is the vault, outside the hall. A pillar and a wall run up into the roof: there is
 * nothing on top of them to climb onto (as in the Endless Halls), once the hall says where its roof is.
 */
describe('the pillared hall cannot be climbed out of', () => {
  const Y = 0;
  const world = new HeightWorld({ heightAt: () => -200 } as never);
  world.add(...hallShell(0, Y, 0));
  for (const px of [-11.5, -7.5, 7.5, 11.5]) for (const pz of [-11.5, -5, 4, 10.5]) world.add({ kind: 'cyl', x: px, z: pz, r: 1.2, top: Y + 11 });
  world.addCeiling(...hallRoof(0, Y, 0));
  const walk = (from: { x: number; z: number }, to: { x: number; z: number }, seconds: number) => {
    const s = createControllerState({ x: from.x, y: world.heightAt(from.x, from.z, Y + 1), z: from.z });
    let top = s.pos.y;
    for (let i = 0; i < seconds * 60; i++) {
      const dx = to.x - s.pos.x, dz = to.z - s.pos.z, d = Math.hypot(dx, dz) || 1;
      stepController(s, { move: { x: dx / d, z: dz / d }, sprint: false, jump: false, jumpHeld: false, fly: false }, world as unknown as WorldQuery, 1 / 60);
      s.stamina = 100;
      top = Math.max(top, s.pos.y);
    }
    return top;
  };

  it('a pillar is not climbed (it ends in the vault)', () => {
    expect(walk({ x: 3, z: 0.2 }, { x: 7.5, z: 4 }, 14)).toBeLessThan(Y + HALL.vault - 1);
    expect(walk({ x: -3, z: 0.2 }, { x: -7.5, z: -5 }, 14)).toBeLessThan(Y + HALL.vault - 1);
  });

  it('a wall is not climbed', () => {
    expect(walk({ x: 0, z: 0.2 }, { x: 20, z: 0.2 }, 14)).toBeLessThan(Y + HALL.vault - 1);
  });

  it('the rock banks still are (there is room to stand on them)', () => {
    expect(walk({ x: 3, z: 0.2 }, { x: 7.5, z: 4 }, 14)).toBeGreaterThan(Y + 1);
  });
});

describe('the marble throne is as solid as it looks', () => {
  const BASE = 0.45, TX = -1000, TZ = 1593.4;
  const world = new HeightWorld({ heightAt: () => 0 } as never);
  world.add(...throneSolid(TX, BASE, TZ));
  const at = (dx: number, dz: number) => world.heightAt(TX + dx, TZ + dz, BASE + 3);

  it('has its step where the stone is: a quarter of a metre over its base, 1.3 m to the front, 1.2 m to each side', () => {
    expect(THRONE.step.top).toBeCloseTo(0.25, 2);
    expect(at(0, 1.2)).toBeCloseTo(BASE + 0.25, 6);
    expect(at(1.1, 1.0)).toBeCloseTo(BASE + 0.25, 6);
    // (Past its edges: the floor. It was a box 1.8 m to the front and 2.6 m to the sides, 0.25 m too low.)
    expect(at(0, 1.45)).toBe(0);
    expect(at(1.4, 0.5)).toBe(0);
  });

  it('has its seat where the stone is', () => {
    expect(at(0, 0)).toBeCloseTo(BASE + THRONE.seat.top, 6);
    expect(THRONE.seat.top).toBeCloseTo(0.67, 2);
    // (In front of the seat, on the step.)
    expect(at(0, THRONE.seat.front + 0.2)).toBeCloseTo(BASE + 0.25, 6);
  });
});
