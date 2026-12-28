import { describe, expect, it, vi } from 'vitest';
import { Group, Matrix4, Quaternion, Vector3, type InstancedMesh, type Mesh, type MeshStandardMaterial, type Object3D, type ShaderMaterial } from 'three';
import { SpellCast, type SpellHost } from './SpellCast';
import { fakeHost } from './spellHost.fixture';
import { createControllerState } from '../player/CharacterController';
import { SPELLS, PAGE1, PAGE2, PAGE3 } from './Spells';
import { BAR } from './SpellBar';
import { EARTH_DUST } from './ReelMoves';
import { AZURE, CONVERGENCE, CRUST, DOMAIN, EXPLOSION, GATHER, HOLLOW, RIFT, SPEAR, WORLDBREAK, ZENITH, convergenceScreen, crustDir, worldbreakScreen } from './SmallMagic';
import { shatterCue } from '../render/ShatterPass';

function mob(x: number, z: number, y = 0) {
  return {
    id: Math.random(), alive: true, pos: new Vector3(x, y, z), def: { height: 1.8, speed: 3, bodyRadius: 0.4 } as Record<string, unknown>,
    held: false, thrown: null as unknown, rival: -1, netId: 1,
    object: new Group(), leaps: 0, shove() {}, afflict() {}, leap() { this.leaps++; }, dodge() {},
  };
}
type M = ReturnType<typeof mob>;

interface Asked {
  grades: Array<[string, number]>; smash: Array<{ x: number; y: number; z: number; r: number; t: number }>; tear: number; blink: Array<[number, number, number]>; peeks: number;
  dig: Array<{ x: number; z: number; r: number; depth: number; t: number }>; shake: Array<{ n: number; t: number }>;
}

/**
 * Casts round-10 (or round-11) spell `id` of `hero` from the origin facing +z at `aim`; steps `seconds` in ticks of
 * 0.05 s, recording each hit's time (the time the tick began; `each` runs after the tick).
 */
function cast(hero: string, id: string, aim: Vector3, mobs: M[], seconds: number, o: { each?: (t: number, host: SpellHost, scene: Object3D, sc: SpellCast) => void; host?: Partial<SpellHost>; dt?: number } = {}) {
  const hits: Array<{ t: number; e: M; mult: number }> = [];
  const asked: Asked = { grades: [], smash: [], tear: 0, blink: [], peeks: 0, dig: [], shake: [] };
  const cue = shatterCue();
  let t = 0;
  const { host, scene, log } = fakeHost({
    enemies: mobs as never,
    reachable: (e, r, at) => Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= r + 0.4 && Math.abs(e.pos.y - at.y) < 4,
    hit: (e, mult) => { hits.push({ t, e: e as unknown as M, mult }); },
    smash: (x, y, z, r) => { asked.smash.push({ x, y, z, r, t }); },
    dig: (x, z, r, depth) => { asked.dig.push({ x, z, r, depth, t }); },
    shake: (n) => { asked.shake.push({ n, t }); },
    tear: () => { asked.tear++; return 1; },
    grade: (look, s) => { asked.grades.push([look, s]); },
    blink: (x, y, z) => { asked.blink.push([x, y, z]); },
    peek: () => { asked.peeks++; },
    shatter: () => cue,
    ...o.host,
  });
  host.controller.yaw = Math.PI / 2;
  const sc = new SpellCast(host);
  const slot = SPELLS[hero].findIndex((s) => s.id === id);
  expect(slot).toBeGreaterThanOrEqual(12);
  sc.cast(hero, slot, aim);
  const dt = o.dt ?? 0.05;
  for (; t < seconds; t += dt) { sc.update(dt); o.each?.(t, host, scene, sc); }
  return { hits, asked, sc, scene, host, cue, log };
}
const hitsOf = (r: { hits: Array<{ e: M }> }, e: M) => r.hits.filter((h) => h.e === e).length;
const named = (scene: Object3D, prefix: string) => { const out: Object3D[] = []; scene.traverse((o) => { if (o.name.startsWith(prefix)) out.push(o); }); return out; };

describe('round 10: the Small Magic reels on the new keys (8, 9, 0 and Alt)', () => {
  it('no spell moved: the old ones keep their slots, the new ones come after', () => {
    expect(SPELLS.knight.findIndex((s) => s.id === 'moonfall')).toBe(14);
    expect(SPELLS.archer.findIndex((s) => s.id === 'ice-surf')).toBe(14);
    expect(SPELLS.wizard.slice(12, 16).map((s) => s.id)).toEqual(['zenith', 'explosion', 'hollow', 'rift']);
  });
  it('they sit on keys 8, 9 and 0 of the first page; the Rift is Orlan\'s Alt+1', () => {
    expect(PAGE1.knight.slice(5, 7)).toEqual(['crimson-domain', 'gather']);
    expect(PAGE1.archer.slice(5)).toEqual(['azure-pull', 'thunder-spear']);
    expect(PAGE1.wizard.slice(5)).toEqual(['zenith', 'explosion', 'hollow']);
    expect(PAGE3.wizard).toEqual(['rift']);
    const at = (hero: string, k: number) => { const a = BAR[hero][k]?.action; return a?.kind === 'spell' ? SPELLS[hero][a.slot].id : null; };
    expect([at('knight', 7), at('knight', 8)]).toEqual(['crimson-domain', 'gather']);
    expect([at('wizard', 7), at('wizard', 8), at('wizard', 9)]).toEqual(['zenith', 'explosion', 'hollow']);
    expect(at('wizard', 20)).toBe('rift');
    for (const hero of ['knight', 'archer', 'wizard']) for (const s of SPELLS[hero]) expect(s.icon).toMatch(/<(path|circle|polygon|line|ellipse|rect)/);
  });
});

describe('round 11: the quake reels and the twin-orb reels, appended after round 10', () => {
  const at = (hero: string, k: number) => { const a = BAR[hero][k]?.action; return a?.kind === 'spell' ? SPELLS[hero][a.slot].id : null; };
  it("Worldbreaker is Sir Aldric's slot 17, Convergence Orlan's 16; no older slot moved", () => {
    expect(SPELLS.knight.findIndex((s) => s.id === 'worldbreak')).toBe(17);
    expect(SPELLS.wizard.findIndex((s) => s.id === 'convergence')).toBe(16);
    expect([SPELLS.knight.length, SPELLS.archer.length, SPELLS.wizard.length]).toEqual([18, 17, 17]);
    expect(SPELLS.knight.findIndex((s) => s.id === 'gather')).toBe(16);
    expect(SPELLS.wizard.findIndex((s) => s.id === 'rift')).toBe(15);
  });
  it("Worldbreaker is on Sir Aldric's key 0, Convergence on Orlan's Shift+8; Hollow keeps Orlan's key 0", () => {
    expect(at('knight', 9)).toBe('worldbreak');
    expect(at('wizard', 17)).toBe('convergence');
    expect(at('wizard', 9)).toBe('hollow');
    expect(PAGE1.knight[7]).toBe('worldbreak');
    expect(PAGE2.wizard[7]).toBe('convergence');
    expect(PAGE2.knight).toHaveLength(7);
    // (Wren got nothing this round: his first page still ends at key 9.)
    expect(at('archer', 9)).toBeNull();
  });
  it('their numbers', () => {
    const w = SPELLS.knight[17], c = SPELLS.wizard[16];
    expect([w.name, w.cooldown, w.color, w.mult, w.radius, w.aimed]).toEqual(['Worldbreaker', 50, 0xfff0c8, 4.2, 6, true]);
    expect([c.name, c.cooldown, c.color, c.mult, c.radius, c.aimed]).toEqual(['Convergence', 55, 0xb45cff, 5, 4, true]);
    expect(WORLDBREAK).toEqual({ build: 2.13, length: 26, width: 12, wave: 60, step: 3, slabsAt: 1.1, slabs: 12, dig: 4.2, depth: 1.5, leash: 1.5, rest: 8, dust: { color: 0x8f89ad, smoke: 0.4, r: 2.2, life: 2.8 } });
    expect(CONVERGENCE).toEqual({ blue: 0.25, dusk: 0.8, merge: 1.25, black: 1.6, fire: 1.9, speed: 34, reach: 60, radius: 4, step: 2.5, dig: 4, depth: 1.6, glow: 6, fade: 1.5 });
  });
  it("Worldbreaker is the two-handed cast (1.95 s of it at 0.65): its blade ribbon is drawn only as his arms sweep down, never over the breaking frame; the older slams keep theirs", async () => {
    const { spellMove } = await import('./CombatSystem');
    const m = spellMove('knight', 'worldbreak')!;
    expect(m.duration).toBeCloseTo(1.95 / 0.65, 6);
    // (The cast's own window, as his other bar spells have it: over by 0.8 s, and the frame starts to give at 1.08.)
    expect(m.blade![0]).toBe(0);
    expect(m.blade![1] * m.duration).toBeLessThan(WORLDBREAK.build - 1.05);
    const old = spellMove('knight', 'stone-wall')!.blade!;
    expect(Math.abs(old[0] - 0.18)).toBeLessThan(0.01);
    expect(Math.abs(old[1] - 0.62)).toBeLessThan(0.01);
  });
});

describe('Sir Aldric: Crimson Domain (DgbdLRHAOSs)', () => {
  it('the world goes red and black; slashes cut every mob inside again and again, none outside', () => {
    const a = mob(2, 3), b = mob(-4, -5), far = mob(0, DOMAIN.radius + 5);
    const r = cast('knight', 'crimson-domain', new Vector3(0, 0, 6), [a, b, far], DOMAIN.open + DOMAIN.last + 1);
    expect(r.asked.grades.some(([g, s]) => g === 'crimson' && s >= DOMAIN.last - 0.1)).toBe(true);
    for (const e of [a, b]) {
      expect(hitsOf(r, e)).toBeGreaterThanOrEqual(4);
      expect(r.hits.filter((h) => h.e === e).every((h) => h.t >= DOMAIN.open - 0.06)).toBe(true);
    }
    expect(hitsOf(r, far)).toBe(0);
  });
  it('what stands inside is cut down, and nothing of it is left in the scene after', () => {
    const r = cast('knight', 'crimson-domain', new Vector3(0, 0, 6), [], DOMAIN.open + DOMAIN.last + 1.5);
    expect(r.asked.smash.length).toBeGreaterThan(5);
    expect(r.asked.smash.every((s) => Math.hypot(s.x, s.z) <= DOMAIN.radius + 0.5)).toBe(true);
    expect(named(r.scene, 'crimson').filter((o) => o.visible)).toHaveLength(0);
  });
});

describe('Sir Aldric: Gather (DgUujBBOdyv)', () => {
  it('a bead rises over the crosshair; mobs under it are drawn up to it, then it falls and bursts on them', () => {
    const a = mob(0.5, 12), far = mob(0, 12 + GATHER.radius + 6);
    let top = 0, heldUp = false;
    const T = GATHER.rise + GATHER.pull + GATHER.fall;
    const r = cast('knight', 'gather', new Vector3(0, 0, 12), [a, far], T + 1.5, { each: (t) => { if (t < T - 0.1) { top = Math.max(top, a.pos.y); heldUp ||= a.held; } } });
    expect(heldUp).toBe(true);
    expect(top).toBeGreaterThan(GATHER.up * 0.5);
    const late = r.hits.filter((h) => h.e === a && h.t >= T - 0.1);
    expect(late.length).toBeGreaterThan(0);
    expect(Math.max(...late.map((h) => h.mult))).toBeGreaterThanOrEqual(SPELLS.knight.find((s) => s.id === 'gather')!.mult);
    expect(a.held).toBe(false);
    expect(hitsOf(r, far)).toBe(0);
    expect(r.asked.tear).toBeGreaterThan(0);
  });
  it('a boss is struck but never lifted', () => {
    const boss = mob(0, 12); boss.def.boss = true;
    let up = false;
    cast('knight', 'gather', new Vector3(0, 0, 12), [boss], GATHER.rise + GATHER.pull, { each: () => { up ||= boss.held || boss.pos.y > 0.5; } });
    expect(up).toBe(false);
  });

  /**
   * The ball as the scene holds it, seen from afar along `eye` (a unit vector): parallel rays `px` apart over its
   * face, each ending on a rock (the mesh's own icosahedra, as placed), on the glow inside, on the bead, or on nothing.
   * `bright`: the share of the face that is light at full strength (the glow itself, or rock deeper in a crevice than
   * the seam's full-light radius); `warm`: that plus the rock in the seam's soft band; `crack`: how broad the
   * broadest bright patch is (m); `far`: the outermost rock's centre from the ball's; `ember`: the glow's radius.
   */
  function faceOf(scene: Object3D, eye: Vector3, px = 0.025) {
    const rocks = named(scene, 'gather-rocks')[0] as InstancedMesh;
    const glow = named(scene, 'gather-glow')[0] as Mesh | undefined;
    const bead = named(scene, 'gather-bead')[0] as Object3D | undefined;
    const seam = rocks.userData.seam as { core: Vector3; band: Vector3 } | undefined;      // band: full light inside x, none outside y, strength z
    // (The rock: a convex solid, so a ray is inside it between its last entry and its first exit of the face planes.)
    const pos = rocks.geometry.getAttribute('position');
    const planes: Array<{ n: Vector3; d: number }> = [];
    for (let i = 0; i < pos.count; i += 3) {
      const a = new Vector3().fromBufferAttribute(pos, i), b = new Vector3().fromBufferAttribute(pos, i + 1), c = new Vector3().fromBufferAttribute(pos, i + 2);
      const nrm = b.clone().sub(a).cross(c.clone().sub(a)).normalize(), d = nrm.dot(a);
      planes.push(d < 0 ? { n: nrm.negate(), d: -d } : { n: nrm, d });
    }
    const m = new Matrix4(), sc = new Vector3(), at = new Vector3(), q = new Quaternion();
    const placed: Array<{ inv: Matrix4; at: Vector3; r: number; pu: number; pv: number }> = [];
    for (let i = 0; i < rocks.count; i++) {
      rocks.getMatrixAt(i, m);
      m.decompose(at, q, sc);
      if (Math.max(sc.x, sc.y, sc.z) < 1e-3) continue;
      placed.push({ inv: m.clone().invert(), at: at.clone(), r: 0.5 * Math.max(sc.x, sc.y, sc.z), pu: 0, pv: 0 });
    }
    const centre = (glow ?? bead)!.getWorldPosition(new Vector3());
    const glowR = glow && glow.visible ? glow.scale.x : 0;
    let beadR = 0;
    if (bead?.parent && bead.visible) for (const c of bead.children) if (c.visible) beadR = Math.max(beadR, c.scale.x * bead.scale.x);
    const lit = seam && seam.band.z > 0 ? seam.band : null;
    const sphere = (o: Vector3, r: number) => {      // (a ray along `eye` from o: how far to the ball of radius r round the centre)
      const oc = o.clone().sub(centre), b = oc.dot(eye), disc = b * b - (oc.lengthSq() - r * r);
      return disc < 0 ? Infinity : -b - Math.sqrt(disc);
    };
    const u = new Vector3().crossVectors(eye, Math.abs(eye.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)).normalize(), v = new Vector3().crossVectors(eye, u);
    const far = Math.max(0, ...placed.map((k) => k.at.distanceTo(centre)));
    // (The picture is of the ball, not of the rocks still on their way up to it; one of those in front of it still hides it.)
    const half = GATHER.ball + 1, N = Math.ceil((2 * half) / px);
    for (const k of placed) { k.pu = k.at.clone().sub(centre).dot(u); k.pv = k.at.clone().sub(centre).dot(v); }
    const seen = new Uint8Array(N * N), o = new Vector3(), lo = new Vector3(), ld = new Vector3(), rel = new Vector3(), zero = new Vector3();
    const n = { all: 0, bright: 0, warm: 0, bead: 0 };
    for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
      const pu = -half + (ix + 0.5) * px, pv = -half + (iy + 0.5) * px;
      o.copy(centre).addScaledVector(u, pu).addScaledVector(v, pv).addScaledVector(eye, -20);
      let rock = Infinity;
      for (const k of placed) {
        if ((k.pu - pu) ** 2 + (k.pv - pv) ** 2 > k.r * k.r) continue;
        lo.copy(o).applyMatrix4(k.inv);
        ld.copy(eye).applyMatrix4(k.inv).sub(zero.set(0, 0, 0).applyMatrix4(k.inv));
        const stretch = ld.length();
        ld.normalize();
        let t0 = -Infinity, t1 = Infinity, out = false;
        for (const f of planes) {
          const den = f.n.dot(ld), gap = f.d - f.n.dot(lo);
          if (Math.abs(den) < 1e-12) { if (gap < 0) { out = true; break; } continue; }
          if (den < 0) t0 = Math.max(t0, gap / den); else t1 = Math.min(t1, gap / den);
        }
        if (!out && t0 <= t1 && t1 > 0) rock = Math.min(rock, t0 / stretch);
      }
      const g = glowR ? sphere(o, glowR) : Infinity, b = beadR ? sphere(o, beadR) : Infinity;
      const first = Math.min(rock, g, b);
      if (first === Infinity) continue;
      n.all++;
      if (first === b && b < Math.min(rock, g)) { n.bead++; continue; }
      const deep = first === rock ? rel.copy(o).addScaledVector(eye, rock).distanceTo(centre) : 0;
      const full = first !== rock || (!!lit && deep < lit.x);
      if (full) { n.bright++; seen[iy * N + ix] = 1; }
      if (full || (!!lit && deep < lit.y)) n.warm++;
    }
    // (How broad the broadest bright patch is: how many times it can be shaved by a ray all round before it is gone.)
    let mask = Array.from(seen, (w) => w === 1), wide = 0;
    while (mask.some(Boolean)) {
      wide++;
      mask = mask.map((on, i) => on && !!mask[i - 1] && !!mask[i + 1] && !!mask[i - N] && !!mask[i + N]);
    }
    const all = Math.max(1, n.all);
    return { rocks: placed.length, bead: n.bead / all, bright: n.bright / all, warm: n.warm / all, crack: wide ? (2 * wide - 1) * px : 0, far, ember: glowR };
  }
  const EYES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 1, 1], [-1, 0.5, -0.7], [0.6, -0.7, 0.4]].map(([x, y, z]) => new Vector3(x, y, z).normalize());
  /** `run` with Math.random drawn from `seed` (the crust's rocks are sized, leant and turned at random: a test of what it looks like must see the same crust every time). */
  function seeded<T>(seed: number, run: () => T): T {
    let k = seed >>> 0;
    const spy = vi.spyOn(Math, 'random').mockImplementation(() => { k = (k * 1664525 + 1013904223) >>> 0; return k / 4294967296; });
    try { return run(); } finally { spy.mockRestore(); }
  }
  const T1 = GATHER.rise, T2 = T1 + GATHER.pull;
  /** Casts Gather with no mobs and looks at the ball from every side at each of `times` (s since the cast). */
  function faces(times: number[], px?: number, eyes = EYES) {
    const out: Array<Array<ReturnType<typeof faceOf>>> = times.map(() => []);
    cast('knight', 'gather', new Vector3(0, 0, 12), [], Math.max(...times) + 0.1, { each: (t, _h, scene) => {
      const i = times.findIndex((at) => Math.abs(t + 0.05 - at) < 0.024);     // (`each` runs after the tick that began at t)
      if (i >= 0) for (const eye of eyes) out[i].push(faceOf(scene, eye, px));
    } });
    return out;
  }

  it('the ball is a closed crust of rock before it falls: the bead is hidden, and the light inside shows only in thin cracks', () => {
    // (User, 2026-12-28: "should be fully filled with rocks so the light bulb that gets rocks attached to it isn't
    // visible and you can only see some light coming off the tiny cracks inbetween rocks".)
    for (const seed of [1, 2, 3]) {
      const seen = seeded(seed, () => faces([T2 - 0.4, T2 - 0.05, T2 + GATHER.fall * 0.5]));
      for (const at of seen) {
        expect(at.length).toBe(EYES.length);
        for (const f of at) {
          expect(f.rocks).toBe(GATHER.rocks);                 // every rock is out of the ground
          expect(f.far).toBeLessThan(GATHER.ball + 0.3);      // and on the ball, none still on its way
          expect(f.bead).toBe(0);                             // the bead is never seen
          // (Three crusts, each from a seed. Over 40 others seen from these sides: 2.3 to 9.6% of the face had some
          // light, at most 0.9% full light, and the broadest patch of that was 0.225 m.)
          expect(f.warm).toBeGreaterThan(0.01);               // some light gets out, down in the crevices
          expect(f.warm).toBeLessThan(0.15);                  // but little of the face has any
          expect(f.bright).toBeLessThan(0.02);                // far less of it is light at full strength
          expect(f.crack).toBeLessThanOrEqual(0.3);           // and no crack is broad (the ball is 4.4 m across)
        }
      }
    }
  }, 30000);
  it('the ball grows as the rocks reach it, closed at every size: once the first are on, the bead is not seen again', () => {
    const times = [0.25, 0.5, 0.75, 1, 1.25, 1.5].map((s) => T1 + CRUST.fly + s);
    expect(times[times.length - 1]).toBeLessThan(T2);
    const seen = seeded(4, () => faces(times, 0.04));
    for (const at of seen) for (const f of at) {
      expect(f.bead).toBe(0);
      expect(f.bright).toBeLessThan(0.04);                    // (the newest rocks are still closing on the bottom, where the beam comes in)
    }
    const size = seen.map((at) => at[0].ember);
    for (let i = 1; i < size.length; i++) expect(size[i]).toBeGreaterThan(size[i - 1]);
    expect(size[0]).toBeGreaterThan(0);
    expect(size[0]).toBeLessThan(GATHER.ball * 0.7);
  }, 30000);
  it('a mob drawn up rides the crust as it grows: it is never left hanging in the air off a ball still small', () => {
    const a = mob(0.5, 12);
    const centre = new Vector3(0, GATHER.up, 12);
    const off: number[] = [];
    cast('knight', 'gather', new Vector3(0, 0, 12), [a], T2, { each: (t, _h, scene) => {
      if (t < T1 + 1.25) return;                                  // (it has reached the ball 1.1 s into the pull)
      const ember = named(scene, 'gather-glow')[0];
      off.push(a.pos.distanceTo(centre) - ember.scale.x);         // how far outside the light under the rocks it is held
    } });
    expect(off.length).toBeGreaterThan(20);
    expect(a.held).toBe(true);
    for (const d of off) { expect(d).toBeGreaterThan(0.2); expect(d).toBeLessThan(0.7); }
  });
  it('one rock in three leaves a pit where it came out of the ground, and when the ball bursts every boulder flies: none is left lying under it', () => {
    const T3 = T2 + GATHER.fall;
    let low = Infinity, flying = 0, looked = false;
    // (At 240 frames a second, on a floor the burst cannot dig: the ball is all but down on its last frame, and its
    // lowest rocks were taken for landed the moment they were thrown.)
    const r = seeded(5, () => cast('knight', 'gather', new Vector3(0, 0, 12), [], T3 + 0.3, { dt: 1 / 240, each: (t, _h, scene) => {
      if (looked || t < T3 + 0.2) return;
      looked = true;
      const rocks = named(scene, 'gather-rocks')[0] as InstancedMesh;
      const m = new Matrix4(), at = new Vector3(), q = new Quaternion(), sc = new Vector3();
      for (let i = 0; i < rocks.count; i++) { rocks.getMatrixAt(i, m); m.decompose(at, q, sc); if (sc.x > 0.1) { flying++; low = Math.min(low, at.y); } }
    } }));
    expect(r.asked.dig.filter((d) => d.r === 0.6 && d.t < T2).length).toBe(Math.ceil(GATHER.rocks / CRUST.pits));
    expect(flying).toBe(GATHER.rocks);
    expect(low).toBeGreaterThan(0.6);                             // (thrown up at 5 m/s or more a quarter of a second ago)
  });
  it('when it bursts the light inside is gone with the bead, the rocks lie as cold boulders, and at the end nothing of it is left', () => {
    const T3 = T2 + GATHER.fall;
    let seam = -1, ember = true, bead = true, lying = 0;
    const heat: number[] = [];
    const r = cast('knight', 'gather', new Vector3(0, 0, 12), [], T3 + GATHER.rest + 0.5, { each: (t, _h, scene) => {
      // (How hot the stone is drawn 0.1 s after the burst, and once `cool` s have gone by.)
      for (const at of [T3 + 0.1, T3 + GATHER.cool + 0.1]) if (Math.abs(t - at) <= 0.024) heat.push(((named(scene, 'gather-rocks')[0] as InstancedMesh).material as MeshStandardMaterial).emissiveIntensity);
      if (Math.abs(t - (T3 + 3)) > 0.024) return;
      const rocks = named(scene, 'gather-rocks')[0] as InstancedMesh;
      seam = (rocks.userData.seam as { band: Vector3 }).band.z;
      ember = named(scene, 'gather-glow').some((o) => o.visible);
      bead = named(scene, 'gather-bead').length > 0;
      const m = new Matrix4(), at = new Vector3(), q = new Quaternion(), sc = new Vector3();
      for (let i = 0; i < rocks.count; i++) { rocks.getMatrixAt(i, m); m.decompose(at, q, sc); if (sc.x > 0.1 && at.y < 1.5) lying++; }
    } });
    expect(seam).toBe(0);
    expect(ember).toBe(false);
    expect(bead).toBe(false);
    expect(lying).toBe(GATHER.rocks);
    // (2026-12-28: ninety boulders flying out orange for three seconds crossed the camera as flat orange shapes. They
    // leave the fireball hot and are dark rock a little over a second later, as the reel's lie among its fires.)
    expect(heat.length).toBe(2);
    expect(heat[0]).toBeGreaterThan(1);
    expect(heat[1]).toBe(0);
    expect(named(r.scene, 'gather-')).toEqual([]);
  });
  it('the crust is a sunflower of however many rocks are on it: the first at the top, the newest at the bottom, evenly spread', () => {
    const d = new Vector3();
    for (const n of [1, 2, 7, 30, GATHER.rocks]) {
      const pts = Array.from({ length: n }, (_, j) => crustDir(j, n, new Vector3()));
      for (const p of pts) expect(p.length()).toBeCloseTo(1, 6);
      if (n < 7) continue;
      expect(pts[0].y).toBeGreaterThan(0.8);
      expect(pts[n - 1].y).toBeLessThan(-0.8);
      // (Evenly: no two closer than 0.6 of the spacing of a perfect packing, none further from its nearest than 1.3 of it.)
      const even = Math.sqrt((8 * Math.PI) / (Math.sqrt(3) * n));
      for (const p of pts) {
        const near = Math.min(...pts.filter((o) => o !== p).map((o) => o.distanceTo(p)));
        expect(near).toBeGreaterThan(even * 0.6);
        expect(near).toBeLessThan(even * 1.3);
      }
    }
    // (A rock not yet on the ball heads for the bottom, where the beam comes in; and the ball spreads smoothly as one more comes on.)
    expect(crustDir(40, 12, d).y).toBe(-1);
    expect(crustDir(5, 30, new Vector3()).distanceTo(crustDir(5, 30.2, new Vector3()))).toBeLessThan(0.02);
  });
});

describe('Wren: Azure Pull (DgxYfTJySSi)', () => {
  it('a blue orb rolls toward the crosshair under a night-blue sky, dragging the mobs it passes in, then spits them out', () => {
    const a = mob(1.5, 9), far = mob(0, 40);
    const zs: number[] = [];
    let wasHeld = false;
    const r = cast('archer', 'azure-pull', new Vector3(0, 0, 14), [a, far], AZURE.life + 0.6, {
      each: (_t, _h, scene) => { const o = scene.getObjectByName('azure-orb'); if (o?.visible) zs.push(o.position.z); wasHeld ||= a.held; },
    });
    expect(r.asked.grades.some(([g]) => g === 'azure')).toBe(true);
    expect(zs[0]).toBeLessThan(4);
    expect(zs.at(-1)!).toBeGreaterThan(10);
    expect(zs.at(-1)!).toBeLessThan(14.5);
    expect(wasHeld).toBe(true);
    expect(a.held).toBe(false);
    expect(a.thrown).not.toBeNull();
    expect(hitsOf(r, a)).toBeGreaterThan(1);
    expect(hitsOf(r, far)).toBe(0);
    expect(r.asked.tear).toBeGreaterThan(0);
  });
});

describe('Wren: Thunder Spear (DgiMwGhKfYd)', () => {
  it('a charge in the hand, then the spear flies and bursts into a web of bolts where aimed', () => {
    const a = mob(1, 16), side = mob(SPEAR.radius - 1, 16), far = mob(0, 16 + SPEAR.radius + 6);
    const r = cast('archer', 'thunder-spear', new Vector3(0, 0, 16), [a, side, far], 2);
    const first = r.hits.find((h) => h.e === a);
    expect(first!.t).toBeGreaterThanOrEqual(SPEAR.charge);
    expect(hitsOf(r, side)).toBeGreaterThan(0);
    expect(hitsOf(r, far)).toBe(0);
  });
  it('after the throw, bolts rain under him while he is in the air, not while he walks', () => {
    const under = mob(0, 0);
    const air = cast('archer', 'thunder-spear', new Vector3(0, 0, 20), [under], SPEAR.rain, { each: (_t, h) => { h.controller.mode = 'air'; } });
    expect(hitsOf(air, under)).toBeGreaterThan(0);
    const walk = cast('archer', 'thunder-spear', new Vector3(0, 0, 20), [mob(0, 0)], SPEAR.rain);
    expect(walk.hits).toHaveLength(0);
  });
});

describe('Orlan: Zenith (DgW6VFjhHy_)', () => {
  it('a sun swells over his staff, is hurled down on the golden circle, and leaves the ground burning', () => {
    const a = mob(1, 14), far = mob(0, 14 + ZENITH.radius + 5);
    let sunMax = 0;
    const r = cast('wizard', 'zenith', new Vector3(0, 0, 14), [a, far], ZENITH.grow + ZENITH.fly + 1, {
      each: (_t, _h, scene) => { const o = scene.getObjectByName('zenith-sun'); if (o) sunMax = Math.max(sunMax, o.scale.x); },
    });
    expect(sunMax).toBeGreaterThan(ZENITH.size * 0.8);
    const first = r.hits.find((h) => h.e === a)!;
    expect(first.t).toBeGreaterThanOrEqual(ZENITH.grow + ZENITH.fly - 0.1);
    expect(hitsOf(r, far)).toBe(0);
    expect(r.sc.fires.live).toBeGreaterThan(0);
    expect(r.scene.getObjectByName('zenith-sun')).toBeUndefined();
  });
  // The playtest of 2026-12-26, the third: "the sun spell doesn't look realistic and after it explodes it leaves a
  // circle mark in the middle of the air which looks off". The sun was three see-through balls one in another (flat
  // discs of orange with their edges showing); aimed at a hut, its circle and its dome of fire hung at the roof's height.
  it('the sun is a ball of fire (a boiling surface of its own, a corona round it), not see-through shells', () => {
    let sun: Object3D | undefined;
    cast('wizard', 'zenith', new Vector3(0, 0, 14), [], ZENITH.grow * 0.5, { each: (_t, _h, scene) => { sun ??= scene.getObjectByName('zenith-sun'); } });
    const surface = sun!.getObjectByName('sun-surface') as Mesh, corona = sun!.getObjectByName('sun-corona') as Mesh;
    expect((surface.material as ShaderMaterial).isShaderMaterial).toBe(true);
    expect((surface.material as ShaderMaterial).fragmentShader).toMatch(/fbm\(/);
    expect((surface.material as ShaderMaterial).transparent).toBe(false);
    expect((corona.material as ShaderMaterial).isShaderMaterial).toBe(true);
    let shells = 0;
    sun!.traverse((o) => { const m = (o as Mesh).material as { isMeshBasicMaterial?: boolean; transparent?: boolean } | undefined; if (m?.isMeshBasicMaterial && m.transparent) shells++; });
    expect(shells).toBe(0);
  });
  it('aimed at a roof, its circle lies on the ground round the house; and nothing is left hanging in the air once it has burst', () => {
    const roof = (x: number, z: number) => (Math.hypot(x, z - 14) < 2.5 ? 4 : 0);
    const circles: number[] = [];
    let domes = 0, late = 0;
    cast('wizard', 'zenith', new Vector3(0, 4, 14), [], ZENITH.grow + ZENITH.fly + 1.2, {
      host: { heightAt: (x, z) => roof(x, z) },
      each: (t, _h, scene) => {
        if (t < 1) for (const o of named(scene, 'rune')) if (o.visible && o.name === 'rune') circles.push(o.position.y);
        if (scene.getObjectByName('zenith-dome')) domes++;
        if (t > ZENITH.grow + ZENITH.fly + 0.7 && (scene.getObjectByName('zenith-sun') || scene.getObjectByName('zenith-burst'))) late++;
      },
    });
    expect(circles.length).toBeGreaterThan(0);
    expect(Math.max(...circles)).toBeLessThan(0.5);
    expect(domes).toBe(0);
    expect(late).toBe(0);
  });
  // The review of 2026-12-27 (the second): the sun itself swells into the burst now, and it burst wherever the last
  // frame of its flight had left it, short of the target: a metre short at 60 frames a second, a third of the way
  // back on a slow frame, while the blast and the fire landed on the target.
  it('the sun bursts on the target, not where its last frame of flight left it', () => {
    let burstAt: Vector3 | null = null, short = 0;
    cast('wizard', 'zenith', new Vector3(0, 0, 14), [], ZENITH.grow + ZENITH.fly + 0.3, {
      dt: 0.07,
      each: (_t, _h, scene) => {
        const sun = scene.getObjectByName('zenith-sun'), b = scene.getObjectByName('zenith-burst');
        if (sun) short = Math.hypot(sun.position.x, sun.position.z - 14);
        if (b && !burstAt) burstAt = b.position.clone();
      },
    });
    // (A step that does not divide the flight leaves it short at its last frame, as any real frame does in play.)
    expect(short).toBeGreaterThan(0.05);
    expect(burstAt).not.toBeNull();
    expect(Math.hypot(burstAt!.x, burstAt!.z - 14)).toBeLessThan(0.01);
    expect(burstAt!.y).toBeCloseTo(ZENITH.size * 0.4, 2);
  });
  // The review of 2026-12-27: the circle went to the middle height of the ground about the target whatever that was,
  // so with roofs on both sides of a street it lay on the roofs, and beside a narrow bridge it lay down in the void.
  const circlesOf = (heightAt: (x: number, z: number) => number, aim: Vector3) => {
    const ys: number[] = [];
    cast('wizard', 'zenith', aim, [], 0.6, { host: { heightAt: (x, z) => heightAt(x, z) }, each: (_t, _h, scene) => { for (const o of named(scene, 'rune')) if (o.visible && o.name === 'rune') ys.push(o.position.y); } });
    expect(ys.length).toBeGreaterThan(0);
    return ys;
  };
  it('aimed at someone in a narrow street, its circle lies in the street: never up on the roofs either side', () => {
    const ys = circlesOf((x) => (Math.abs(x) > 2 ? 7 : 0), new Vector3(0, 0, 14));
    expect(Math.max(...ys)).toBeLessThan(0.5);
  });
  it('aimed at someone on a narrow bridge, its circle lies on the deck: never down in the void beside it', () => {
    const ys = circlesOf((x) => (Math.abs(x) < 1.1 ? 20 : -80), new Vector3(0, 20, 14));
    expect(Math.min(...ys)).toBeGreaterThan(19.5);
  });
});

describe('Orlan: Explosion (DgaeJYgTh5V)', () => {
  it('circles stack over the target; only then the blast, which breaks what stands there', () => {
    const a = mob(0, 12), far = mob(0, 12 + EXPLOSION.radius + 4);
    const r = cast('wizard', 'explosion', new Vector3(0, 0, 12), [a, far], EXPLOSION.lead + 1);
    expect(r.hits.find((h) => h.e === a)!.t).toBeGreaterThanOrEqual(EXPLOSION.lead - 0.06);
    expect(hitsOf(r, far)).toBe(0);
    expect(r.asked.smash.some((s) => Math.hypot(s.x, s.z - 12) < 1)).toBe(true);
  });
});

describe('Orlan: Hollow (DgaeJYgTh5V)', () => {
  it('a charged orb bores straight on through what is in its line, at the height it was fired', () => {
    const a = mob(0.3, 8), b = mob(-0.4, 20), off = mob(4, 14);
    const r = cast('wizard', 'hollow', new Vector3(0, 0, 12), [a, b, off], HOLLOW.charge + HOLLOW.reach / HOLLOW.speed + 0.5);
    expect(hitsOf(r, a)).toBe(1);
    expect(hitsOf(r, b)).toBe(1);
    expect(hitsOf(r, off)).toBe(0);
    expect(r.hits.every((h) => h.t >= HOLLOW.charge - 0.06)).toBe(true);
    const bored = r.asked.smash.filter((s) => s.z > 5);
    expect(bored.length).toBeGreaterThan(5);
    expect(Math.max(...bored.map((s) => s.z))).toBeGreaterThan(HOLLOW.reach * 0.8);
  });
});

describe('Orlan: Rift (Dgnxo3hu1f4)', () => {
  it('a tear opens before him showing the aimed spot; he walks through and is there', () => {
    const r = cast('wizard', 'rift', new Vector3(0, 0, 30), [], 3, {
      each: (t, h) => { if (t > RIFT.open + 0.2) h.controller.pos.z += 0.25; },
    });
    expect(r.asked.peeks).toBeGreaterThan(3);
    expect(r.asked.blink).toHaveLength(1);
    const [x, , z] = r.asked.blink[0];
    expect(Math.hypot(x, z - 30)).toBeLessThan(2);
    expect(r.hits).toHaveLength(0);
  });
  it('left alone it closes; stepping round its side does nothing', () => {
    const r = cast('wizard', 'rift', new Vector3(0, 0, 30), [], RIFT.life + 1, {
      each: (t, h) => { if (t > RIFT.open + 0.2) { h.controller.pos.x = 4; h.controller.pos.z += 0.25; } },
    });
    expect(r.asked.blink).toHaveLength(0);
    expect(named(r.scene, 'rift').filter((o) => o.visible)).toHaveLength(0);
  });
  it("a friend's rift (replayed) never moves this screen's hero", () => {
    const r = cast('wizard', 'rift', new Vector3(0, 0, 30), [], 3, {
      host: { moveOnly: true },
      each: (t, h) => { if (t > RIFT.open + 0.2) h.controller.pos.z += 0.25; },
    });
    expect(r.asked.blink).toHaveLength(0);
  });
});

describe('Sir Aldric: Worldbreaker (DhEHHzEOGeE, DhGN75ANhdA, DhI91CLu9oh)', () => {
  const W = WORLDBREAK;
  /** He faces +z: the lane runs from the origin to z = 26, x within 6. */
  const AIM = new Vector3(0, 0, 20);
  /** The front has run its lane. */
  const RUN = W.build + W.length / W.wave;
  /** The slabs standing in the scene now: each one's tilt off level, radians. */
  const slabsUp = (scene: Object3D): number[] => {
    const mesh = scene.getObjectByName('worldbreak-slabs') as InstancedMesh | undefined;
    if (!mesh) return [];
    const out: number[] = [], m = new Matrix4(), p = new Vector3(), q = new Quaternion(), s = new Vector3();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      if (m.elements[0] === 0 && m.elements[5] === 0 && m.elements[10] === 0) continue;
      m.decompose(p, q, s);
      out.push(Math.acos(Math.min(1, Math.abs(new Vector3(0, 1, 0).applyQuaternion(q).y))));
    }
    return out;
  };

  it('nothing is struck while the air cracks; then the front runs the lane and strikes each mob in it once, the near before the far', () => {
    const near = mob(1, 5), mid = mob(-3, 14), far = mob(2, 25);
    const r = cast('knight', 'worldbreak', AIM, [far, mid, near], RUN + 0.5);
    for (const e of [near, mid, far]) expect(hitsOf(r, e)).toBe(1);
    expect(r.hits.every((h) => h.t >= W.build - 0.06)).toBe(true);
    expect(r.hits.map((h) => h.e)).toEqual([near, mid, far]);
    expect(r.hits[0].t).toBeLessThan(r.hits[2].t);
    expect(r.hits.every((h) => h.mult === SPELLS.knight[17].mult)).toBe(true);
    // They are thrown on down the lane.
    for (const e of [near, mid, far]) expect((e.thrown as { vz: number } | null)?.vz).toBeGreaterThan(3);
  });
  it('none beside the lane, behind him or past its end', () => {
    const edge = mob(5.5, 10), beside = mob(7.5, 10), behind = mob(0, -1.5), atHisBack = mob(3, -0.8), past = mob(0, W.length + 3);
    const r = cast('knight', 'worldbreak', AIM, [edge, beside, behind, atHisBack, past], RUN + 0.5);
    expect(hitsOf(r, edge)).toBe(1);
    for (const e of [beside, behind, atHisBack, past]) expect(hitsOf(r, e)).toBe(0);
  });
  it('the whole lane the preview shows, its four corners too: 26 m by 12 m from his feet', () => {
    const corners = [mob(6.2, 0.1), mob(-6.2, 0.1), mob(6.2, W.length - 0.1), mob(-6.2, W.length - 0.1)];
    const justOut = [mob(6.6, 0.3), mob(-6.6, W.length - 0.3)];
    const r = cast('knight', 'worldbreak', AIM, [...corners, ...justOut], RUN + 0.5);
    for (const e of corners) expect(hitsOf(r, e)).toBe(1);
    for (const e of justOut) expect(hitsOf(r, e)).toBe(0);
  });
  it('the lane runs the way he aimed, his body turned to it', () => {
    const on = mob(7, 7), off = mob(0, 10);
    const r = cast('knight', 'worldbreak', new Vector3(10, 0, 10), [on, off], RUN + 0.5);
    expect(r.host.controller.yaw).toBeCloseTo(Math.PI / 4, 5);
    expect(hitsOf(r, on)).toBe(1);
    expect(hitsOf(r, off)).toBe(0);
  });
  it('what the front cannot reach (behind a wall, on another storey) is never hit', () => {
    const open = mob(-2, 9), walled = mob(2, 9), upstairs = mob(0, 15, 9);
    const r = cast('knight', 'worldbreak', AIM, [open, walled, upstairs], RUN + 0.5, {
      host: { reachable: (e, rr, at) => (e as unknown) !== walled && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= rr + 0.4 && Math.abs(e.pos.y - at.y) < 4 },
    });
    expect(hitsOf(r, open)).toBe(1);
    expect(hitsOf(r, walled)).toBe(0);
    expect(hitsOf(r, upstairs)).toBe(0);
  });
  it('a boss is struck but never flung', () => {
    const boss = mob(0, 12); boss.def.boss = true;
    const grunt = mob(2, 12);
    const r = cast('knight', 'worldbreak', AIM, [boss, grunt], RUN + 0.5);
    expect(hitsOf(r, boss)).toBe(1);
    expect(boss.thrown).toBeNull();
    expect(grunt.thrown).not.toBeNull();
  });
  it('what stands in the lane is broken from his feet to its end: nothing behind him, nothing while he builds', () => {
    const r = cast('knight', 'worldbreak', AIM, [], RUN + 0.5);
    const s = r.asked.smash;
    expect(s.length).toBe(2 * Math.floor((W.length - 0.01) / W.step));
    expect(s.every((b) => b.t >= W.build - 0.06)).toBe(true);
    expect(Math.min(...s.map((b) => b.z))).toBeLessThanOrEqual(W.step + 0.01);
    expect(Math.max(...s.map((b) => b.z))).toBeGreaterThanOrEqual(W.length - W.step - 0.01);
    // Its reach, blow by blow: never behind where he stands, never more than a metre past the lane's end, never wider than the lane.
    for (const b of s) {
      expect(b.z - b.r).toBeGreaterThanOrEqual(-0.01);
      expect(b.z + b.r).toBeLessThanOrEqual(W.length + 1.01);
      expect(Math.abs(b.x) + b.r).toBeLessThanOrEqual(W.width / 2 + 0.01);
    }
    // Low and high: a wall's foot and its top.
    expect(s.some((b) => b.y < 2)).toBe(true);
    expect(s.some((b) => b.y > 4)).toBe(true);
    expect(Math.max(...s.map((b) => b.r))).toBeCloseTo(5.5, 5);
    expect(r.asked.tear).toBeGreaterThanOrEqual(8);
  });
  // The playtest of 2026-12-26, the third (the trailer's take in the purple street): for five seconds after the blast
  // a cream cloud the size of a house hid everything the spell had broken. It was Earthsplitter's sand-coloured dust,
  // a burst at every step of the front and three more clouds 4 m round at the end.
  it('its dust is thin and the night\'s own colour: what it broke is seen, not a cream cloud over it', () => {
    const shocks: number[] = [], clouds: Array<{ r: number; color: number; life: number }> = [];
    const fx = new Proxy({}, { get: (_t, k) => (...a: unknown[]) => { if (k === 'shock') shocks.push(a[1] as number); } });
    cast('knight', 'worldbreak', AIM, [], RUN + 1.5, { host: { fx: fx as never, smoke: (_at, r, color, life) => { clouds.push({ r, color, life }); } } });
    expect(shocks).toContain(W.dust.color);
    expect(shocks).not.toContain(EARTH_DUST);
    expect(clouds.length).toBeGreaterThan(0);
    for (const c of clouds) {
      expect(c.color).toBe(W.dust.color);
      expect(c.r).toBeLessThanOrEqual(2.5);
      expect(c.life).toBeLessThanOrEqual(3);
    }
    // Cool and dim: not a sand colour (red its strongest channel), and well under white.
    const [r, g, b] = [(W.dust.color >> 16) & 255, (W.dust.color >> 8) & 255, W.dust.color & 255];
    expect(b).toBeGreaterThanOrEqual(r);
    expect(Math.max(r, g, b)).toBeLessThan(190);
    expect(W.dust.smoke).toBeLessThanOrEqual(0.5);
  });
  it('the trench is dug behind the front: only after the build, one dig a tick at most, each where the lane was just broken, never under his own feet', () => {
    const r = cast('knight', 'worldbreak', AIM, [], RUN + 1);
    const d = r.asked.dig;
    expect(d.length).toBe(Math.floor((W.length - 0.01) / W.step));
    expect(d.every((g) => g.t >= W.build - 0.06)).toBe(true);
    for (let i = 1; i < d.length; i++) expect(d[i].t).toBeGreaterThan(d[i - 1].t);
    for (const g of d) {
      // (Smashed first, dug after: a crater is refused beside anything still standing.)
      const broke = r.asked.smash.find((b) => Math.abs(b.z - g.z) < 0.01);
      expect(broke).toBeDefined();
      expect(broke!.t).toBeLessThan(g.t);
      expect(g.depth).toBe(W.depth);
      expect(g.r).toBeLessThanOrEqual(W.dig);
      // (A crater's raised rim runs half its radius past its bowl: even that stops short of where he stands.)
      expect(g.z - g.r * 1.5).toBeGreaterThanOrEqual(0.2);
      expect(g.z + g.r).toBeLessThanOrEqual(W.length + 1.01);
    }
    expect(Math.max(...d.map((g) => g.r))).toBe(W.dig);
  });
  it('twelve slabs of turf tilt up in the lane at 0.9 s, 20 to 50 degrees, and lie about as rubble after', () => {
    const seen: Array<{ t: number; tilts: number[] }> = [];
    const r = cast('knight', 'worldbreak', AIM, [], RUN + 3, { each: (t, _h, scene) => seen.push({ t, tilts: slabsUp(scene) }) });
    expect(seen.filter((s) => s.t < W.slabsAt - 0.06).every((s) => s.tilts.length === 0)).toBe(true);
    const up = seen.find((s) => s.t >= W.build - 0.15)!;
    expect(up.tilts).toHaveLength(W.slabs);
    for (const a of up.tilts) { expect(a).toBeGreaterThan((19 * Math.PI) / 180); expect(a).toBeLessThan((51 * Math.PI) / 180); }
    // Still there, on the ground, seconds after the blast.
    expect(seen.at(-1)!.tilts).toHaveLength(W.slabs);
    const mesh = r.scene.getObjectByName('worldbreak-slabs') as InstancedMesh;
    const m = new Matrix4(), p = new Vector3();
    for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); p.setFromMatrixPosition(m); expect(p.y).toBeLessThan(1.6); expect(p.y).toBeGreaterThan(-0.5); }
  });
  it('the cracks in the air only grow, and are gone with the blow', () => {
    const live: Array<{ t: number; n: number }> = [];
    cast('knight', 'worldbreak', AIM, [], W.build + 0.8, {
      each: (t, _h, scene) => {
        const cuts = scene.getObjectByName('worldbreak-cracks') as unknown as { geometry: { attributes: { aA: { array: Float32Array } } } } | undefined;
        let n = 0;
        if (cuts) for (let i = 0; i < cuts.geometry.attributes.aA.array.length; i += 6) if (cuts.geometry.attributes.aA.array[i] > 0.5) n++;
        live.push({ t, n });
      },
    });
    const build = live.filter((l) => l.t < W.build - 0.11);
    for (let i = 1; i < build.length; i++) expect(build[i].n).toBeGreaterThanOrEqual(build[i - 1].n);
    expect(build.at(-1)!.n).toBeGreaterThan(30);
    expect(live.at(-1)!.n).toBe(0);
  });
  it('the screen: its cracks only grow through the build, the frame breaks at the release, and the cue is let go by 0.9 s after', () => {
    const seen: Array<{ t: number; crack: number; shard: number; flash: number; lines: number; done: boolean; apart: number; near: number }> = [];
    const r = cast('knight', 'worldbreak', AIM, [], W.build + 1, {
      each: (t, h) => { const c = h.shatter!(); seen.push({ t, crack: c.crack, shard: c.shard, flash: c.flash, lines: c.lines, done: c.done, apart: c.a.distanceTo(c.b), near: Math.hypot(c.a.x, c.a.z) }); },
    });
    expect(r.cue.tint).toBe(SPELLS.knight[17].color);
    const build = seen.filter((s) => s.t < W.build - 0.06);
    for (let i = 1; i < build.length; i++) expect(build[i].crack).toBeGreaterThanOrEqual(build[i - 1].crack);
    expect(build[0].crack).toBeLessThan(0.1);
    expect(build.at(-1)!.crack).toBeGreaterThan(0.85);
    expect(build.every((s) => s.flash === 0 && !s.done)).toBe(true);
    // The two fists: two points, apart, on him.
    expect(build.every((s) => s.apart > 0.3 && s.apart < 2.5 && s.near < 1.2)).toBe(true);
    expect(seen.some((s) => s.flash > 0.5 && s.shard > 0.5)).toBe(true);
    expect(seen.filter((s) => s.t >= W.build + 0.9).every((s) => s.done)).toBe(true);
    expect(seen.filter((s) => s.t < W.build + 0.8).every((s) => !s.done)).toBe(true);
  });
  it('worldbreakScreen is that timeline (the reel\'s): cracks struck out as his fists come down and growing; the frame giving into shards and the wedge of night opening through the last second; one beat of line art; the flash; the shards falling away', () => {
    let last = 0, lastShard = 0;
    for (let t = 0; t < W.build - 1e-6; t += 0.01) {
      const s = worldbreakScreen(t);
      expect(s.crack).toBeGreaterThanOrEqual(last);
      expect(s.shard).toBeGreaterThanOrEqual(lastShard);
      last = s.crack; lastShard = s.shard;
      expect(s.flash).toBe(0);
      expect(s.black).toBe(0);
      expect(s.fall).toBe(0);
      expect(s.done).toBe(false);
      for (const v of [s.crack, s.shard, s.wedge, s.lines, s.ink]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    }
    expect(worldbreakScreen(0).crack).toBe(0);
    // (Struck, not drawn: a third of their length in the first tenth of a second.)
    expect(worldbreakScreen(0.3).crack).toBeGreaterThan(0.3);
    expect(worldbreakScreen(W.build - 0.2).crack).toBeGreaterThan(0.95);
    // The frame is whole for the first second, plainly broken for most of the last one, and not yet flown apart.
    expect(worldbreakScreen(W.build - 1.1).shard).toBe(0);
    expect(worldbreakScreen(W.build - 0.5).shard).toBeGreaterThan(0.3);
    expect(worldbreakScreen(W.build - 0.01).shard).toBeLessThan(0.8);
    expect(worldbreakScreen(W.build - 0.8).wedge).toBe(0);
    expect(worldbreakScreen(W.build - 0.12).wedge).toBeGreaterThan(0.6);
    // The impact frame: the last tenth of a second before the blast (six frames at sixty a second), and no more.
    expect(worldbreakScreen(W.build - 0.15).ink).toBe(0);
    expect(worldbreakScreen(W.build - 0.05).ink).toBe(1);
    expect(worldbreakScreen(W.build - 0.05).lines).toBeGreaterThan(0.9);
    expect(worldbreakScreen(W.build + 0.01).ink).toBe(0);
    // On the release it is in pieces and white.
    const at = worldbreakScreen(W.build + 0.01);
    expect(at.shard).toBeGreaterThan(0.9);
    expect(at.flash).toBeGreaterThan(0.85);
    expect(at.wedge).toBeGreaterThan(0.5);
    expect(at.fall).toBeLessThan(0.1);
    // (The world, split, does not close up again: the split stays as it is to the end, and falls away with the shards.)
    expect(worldbreakScreen(W.build + 0.1).wedge).toBe(1);
    expect(worldbreakScreen(W.build + 0.85).wedge).toBe(1);
    expect(worldbreakScreen(W.build + 0.5).flash).toBeLessThan(0.2);
    // Then the shards fall away, and nothing is left 0.9 s after.
    let fell = 0;
    for (let t = W.build; t < W.build + 0.9 - 1e-6; t += 0.01) { const f = worldbreakScreen(t).fall; expect(f).toBeGreaterThanOrEqual(fell); fell = f; }
    expect(worldbreakScreen(W.build + 0.5).fall).toBeGreaterThan(0.4);
    expect(worldbreakScreen(W.build + 0.84).fall).toBeGreaterThan(0.95);
    const gone = worldbreakScreen(W.build + 0.9);
    expect(gone).toEqual({ crack: 0, shard: 0, wedge: 0, lines: 0, flash: 0, black: 0, ink: 0, fall: 0, done: true });
    expect(worldbreakScreen(W.build + 0.89).done).toBe(false);
  });
  it('the ground shakes harder as he builds, and hardest at the release', () => {
    const r = cast('knight', 'worldbreak', AIM, [], RUN + 0.3);
    // The camera's own rule (ThirdPersonCamera.shake): each call adds to its trauma, which drains 1.4 a second.
    const level = (until: number) => {
      let trauma = 0;
      for (let t = 0; t < until; t += 0.05) {
        trauma = Math.max(0, trauma - 1.4 * 0.05);
        for (const s of r.asked.shake) if (s.t === t) trauma = Math.min(1, trauma + s.n);
      }
      return trauma;
    };
    expect(level(0.3)).toBeGreaterThan(0.08);
    expect(level(0.3)).toBeLessThan(0.2);
    expect(level(1.6)).toBeGreaterThan(level(0.3) + 0.1);
    expect(level(1.6)).toBeLessThan(0.35);
    expect(Math.max(...r.asked.shake.map((s) => s.n))).toBe(1.4);
    expect(r.asked.shake.find((s) => s.n === 1.4)!.t).toBeGreaterThanOrEqual(W.build - 0.06);
    expect(r.log).toContain('shatter');
  });
  it('when its rubble has lain its time, nothing of it is left in the scene', () => {
    const r = cast('knight', 'worldbreak', AIM, [mob(0, 9)], W.build + W.rest + 2.5);
    expect(named(r.scene, 'worldbreak')).toHaveLength(0);
    expect(r.sc.magic.running).toBe(0);
    expect(r.cue.done).toBe(true);
  });
  it('but it lies there until then', () => {
    const r = cast('knight', 'worldbreak', AIM, [], W.build + W.rest - 0.5);
    expect(named(r.scene, 'worldbreak-slabs')).toHaveLength(1);
    expect(named(r.scene, 'worldbreak-rocks')).toHaveLength(1);
    // (What was only for the build is gone: the knots at his fists, the cracks in the air.)
    expect(named(r.scene, 'worldbreak-knot')).toHaveLength(0);
  });
  it('his turn ending while he builds calls it off: everything is taken away and there is no blast', () => {
    const a = mob(0, 8);
    const r = cast('knight', 'worldbreak', AIM, [a], RUN + 1, { each: (t, _h, _s, sc) => { if (t >= 1.2 && t < 1.25) sc.magic.endSelf(); } });
    expect(r.hits).toHaveLength(0);
    expect(r.asked.smash).toHaveLength(0);
    expect(r.asked.dig).toHaveLength(0);
    expect(named(r.scene, 'worldbreak')).toHaveLength(0);
    expect(r.sc.magic.running).toBe(0);
    expect(r.cue.done).toBe(true);
    expect(r.log).not.toContain('shatter');
  });
  it('rolling out of it calls it off too (a dodge ends the cast without ending his turn): past the leash, no blast', () => {
    const a = mob(0, 8);
    const r = cast('knight', 'worldbreak', AIM, [a], RUN + 1, { each: (t, h) => { if (t >= 1 && t < 1.05) h.controller.pos.x += W.leash + 0.6; } });
    expect(r.hits).toHaveLength(0);
    expect(r.asked.smash).toHaveLength(0);
    expect(named(r.scene, 'worldbreak')).toHaveLength(0);
    expect(r.sc.magic.running).toBe(0);
    expect(r.cue.done).toBe(true);
  });
  it('a roll that a wall stops short of the leash still calls it off: the roll itself is enough', () => {
    const a = mob(0, 8);
    const r = cast('knight', 'worldbreak', AIM, [a], RUN + 1, { each: (t, h) => { if (t >= 1 && t < 1.05) h.controller.dashLeft = 0.2; } });
    expect(r.hits).toHaveLength(0);
    expect(named(r.scene, 'worldbreak')).toHaveLength(0);
    expect(r.cue.done).toBe(true);
  });
  it('only a roll begun after the cast: one still ending as he casts, or a blow that only shoves him a step (a lunge), leaves it be', () => {
    const a = mob(0, 8);
    // Cast in the last of a roll (the cast is taken mid-roll; the roll runs out a tick later).
    const midRoll = cast('knight', 'worldbreak', AIM, [a], RUN + 0.5, { host: { controller: Object.assign(createControllerState({ x: 0, y: 0, z: 0 }), { dashLeft: 0.06 }) }, each: (t, h) => { if (t >= 0.05) h.controller.dashLeft = 0; } });
    expect(hitsOf(midRoll, a)).toBe(1);
    // Shoved, planted (CharacterController.startLunge), half a metre: inside the leash.
    const b = mob(0, 8);
    const shoved = cast('knight', 'worldbreak', AIM, [b], RUN + 0.5, { each: (t, h) => { if (t >= 1 && t < 1.05) { h.controller.dashLeft = 0.1; h.controller.dashPlant = true; h.controller.pos.x += 0.5; } else h.controller.dashLeft = 0; } });
    expect(hitsOf(shoved, b)).toBe(1);
  });
  it("a friend's roll is judged by the leash alone here (their dash state is not kept on this screen, and a stale one must not call their cast off)", () => {
    let slabs = 0;
    cast('knight', 'worldbreak', AIM, [], RUN + 0.5, {
      host: { moveOnly: true, reachable: () => false, shatter: undefined, controller: Object.assign(createControllerState({ x: 0, y: 0, z: 0 }), { dashLeft: 0.45 }) },
      each: (t, _h, scene) => { if (t > W.build - 0.2) slabs = Math.max(slabs, slabsUp(scene).length); },
    });
    expect(slabs).toBe(W.slabs);
  });
  it('a shuffle inside the leash does not: the blast still comes, down the lane from where he cast', () => {
    const a = mob(0, 8);
    const r = cast('knight', 'worldbreak', AIM, [a], RUN + 0.5, { each: (t, h) => { if (t >= 1 && t < 1.05) h.controller.pos.x += W.leash - 0.5; } });
    expect(hitsOf(r, a)).toBe(1);
    expect(Math.max(...r.asked.smash.map((b) => Math.abs(b.x)))).toBeLessThan(0.01);
  });
  it('once the blast is away it is no longer his to call back: a switch after the release leaves it running', () => {
    const far = mob(0, 24);
    const r = cast('knight', 'worldbreak', AIM, [far], RUN + 0.5, { each: (t, _h, _s, sc) => { if (t >= W.build + 0.1 && t < W.build + 0.15) sc.magic.endSelf(); } });
    expect(hitsOf(r, far)).toBe(1);
  });
  it("a friend's cast replayed here still raises the slabs and breaks the air, but strikes nothing, breaks nothing and leaves this screen whole", () => {
    const a = mob(0, 8);
    let slabs = 0;
    const r = cast('knight', 'worldbreak', AIM, [a], RUN + 0.5, {
      // (CombatSystem.replayCaster: moveOnly, nothing reachable, no hit, no grade, no screen.)
      host: { moveOnly: true, reachable: () => false, shatter: undefined, grade: undefined, pulse: undefined, lights: undefined, smoke: undefined, tear: undefined },
      each: (_t, _h, scene) => { slabs = Math.max(slabs, slabsUp(scene).length); },
    });
    expect(slabs).toBe(W.slabs);
    expect(r.hits).toHaveLength(0);
    expect(a.thrown).toBeNull();
    // (The cue this screen would have handed out was never asked for.)
    expect(r.cue.crack).toBe(0);
    expect(r.cue.done).toBe(false);
  });
});

describe('Orlan: Convergence (DhDfL5aPBKW, DhGU7qWOhUU)', () => {
  const C = CONVERGENCE;
  /** He faces +z: the sphere runs from him to z = 60. */
  const AIM = new Vector3(0, 0, 30);
  /** The sphere has run its reach. */
  const END = C.fire + C.reach / C.speed;
  const seen = (scene: Object3D, name: string) => { const o = scene.getObjectByName(name); return !!o && o.visible; };
  /** How brightly the scars on the ground glow, each 0..1 (none: no scars in the scene). */
  const scarGlow = (scene: Object3D): number[] => {
    const m = scene.getObjectByName('convergence-scars') as unknown as { geometry: { attributes: { aGlow: { array: Float32Array } } } } | undefined;
    return m ? Array.from(m.geometry.attributes.aGlow.array).filter((g) => g > 0) : [];
  };

  it('a red orb alone on his left; the blue joins it at 0.25 s; they are one core at 1.25 s; the sphere is away at 1.9 s', () => {
    const at: Array<{ t: number; red: boolean; blue: boolean; core: boolean; sphere: boolean; bolts: number; redX: number; blueX: number; apart: number; high: number }> = [];
    const r = cast('wizard', 'convergence', AIM, [], C.fire + 0.4, {
      each: (t, _h, scene, sc) => {
        const red = scene.getObjectByName('convergence-red'), blue = scene.getObjectByName('convergence-blue');
        at.push({
          t, red: seen(scene, 'convergence-red'), blue: seen(scene, 'convergence-blue'), core: seen(scene, 'convergence-core'), sphere: seen(scene, 'convergence-sphere'),
          bolts: sc.magic.lightning.live, redX: red?.position.x ?? 0, blueX: blue?.position.x ?? 0,
          apart: red && blue ? red.position.distanceTo(blue.position) : 0, high: red?.position.y ?? 0,
        });
      },
    });
    // (A tick's `t` is its start: the spell is 0.05 s further on.)
    const before = at.filter((a) => a.t < C.blue - 0.06);
    expect(before.length).toBeGreaterThan(2);
    expect(before.every((a) => a.red && !a.blue && !a.core && !a.sphere)).toBe(true);
    // (Facing +z his left is +x.)
    expect(before.every((a) => a.redX > 0.4)).toBe(true);
    const spiral = at.filter((a) => a.t >= C.blue && a.t < C.merge - 0.06);
    expect(spiral.every((a) => a.red && a.blue && !a.core)).toBe(true);
    expect(spiral[0].blueX).toBeLessThan(-0.4);
    // They close on each other and rise over his head, lightning between them.
    expect(spiral.at(-1)!.apart).toBeLessThan(spiral[0].apart * 0.4);
    expect(spiral.at(-1)!.high).toBeGreaterThan(spiral[0].high + 0.8);
    expect(Math.max(...spiral.map((a) => a.bolts))).toBeGreaterThan(1);
    const one = at.filter((a) => a.t >= C.merge && a.t < C.fire - 0.06);
    expect(one.every((a) => a.core && !a.red && !a.blue && !a.sphere)).toBe(true);
    const away = at.filter((a) => a.t >= C.fire);
    expect(away.every((a) => a.sphere && !a.core)).toBe(true);
    // (Played 2026-12-25: under the violet grade both orbs washed to pink. The world keeps its own colours while the red
    // orb and the blue one appear; the violet comes as they close, at `dusk`.)
    expect(C.dusk).toBeGreaterThan(C.blue + 0.4);
    expect(C.dusk).toBeLessThan(C.merge);
    expect(r.asked.grades[0]).toEqual(['violet', 2.6 - C.dusk]);
    expect(r.log).toContain('bed');
  });
  it('the beat of black: the screen is dark only from 1.6 s to 1.9 s, and in the world the core shrinks to a point', () => {
    const at: Array<{ t: number; black: number; flash: number; size: number; done: boolean }> = [];
    cast('wizard', 'convergence', AIM, [], C.fire + 0.8, {
      each: (t, h, scene) => { const c = h.shatter!(); at.push({ t: t + 0.05, black: c.black, flash: c.flash, size: scene.getObjectByName('convergence-core')?.scale.x ?? 0, done: c.done }); },
    });
    for (const a of at) if (a.black > 0.9) { expect(a.t).toBeGreaterThanOrEqual(C.black); expect(a.t).toBeLessThan(C.fire); }
    expect(at.filter((a) => a.black > 0.9).length).toBeGreaterThanOrEqual(4);
    const full = at.find((a) => a.t > C.black - 0.12 && a.t < C.black)!, point = at.filter((a) => a.t < C.fire).at(-1)!;
    expect(full.size).toBeGreaterThan(0.3);
    expect(point.size).toBeLessThan(full.size * 0.25);
    // Let go with a flash, and the cue handed back half a second after.
    expect(at.find((a) => a.t >= C.fire)!.flash).toBeGreaterThan(0.5);
    expect(at.filter((a) => a.t < C.fire + 0.4).every((a) => !a.done)).toBe(true);
    expect(at.at(-1)!.done).toBe(true);
  });
  it('convergenceScreen is that timeline', () => {
    for (let t = 0; t < C.fire + 1; t += 0.005) {
      const s = convergenceScreen(t);
      expect(s.crack + s.shard + s.wedge).toBe(0);
      if (s.black > 0.9) { expect(t).toBeGreaterThanOrEqual(C.black); expect(t).toBeLessThan(C.fire); }
      if (t < C.black) expect(s.black + s.flash + s.lines).toBe(0);
      if (t < C.fire) expect(s.done).toBe(false);
    }
    expect(convergenceScreen(C.black + 0.1).black).toBe(1);
    expect(convergenceScreen(C.fire - 0.01).black).toBe(1);
    const fired = convergenceScreen(C.fire + 0.01);
    expect(fired.black).toBe(0);
    expect(fired.flash).toBeGreaterThan(0.85);
    expect(fired.lines).toBeGreaterThan(0.8);
    expect(convergenceScreen(C.fire + 0.5)).toEqual({ crack: 0, shard: 0, wedge: 0, lines: 0, flash: 0, black: 0, ink: 0, fall: 0, done: true });
  });
  it('nothing is struck before it is let go; then each mob on its lane once, none beside it, none behind him', () => {
    const a = mob(0.5, 10), b = mob(-0.5, 45), c = mob(0, 58), side = mob(6, 30), behind = mob(0, -1);
    const r = cast('wizard', 'convergence', AIM, [c, side, behind, b, a], END + 0.4);
    for (const e of [a, b, c]) expect(hitsOf(r, e)).toBe(1);
    expect(hitsOf(r, side)).toBe(0);
    expect(hitsOf(r, behind)).toBe(0);
    expect(r.hits.every((h) => h.t >= C.fire - 0.06)).toBe(true);
    expect(r.hits.map((h) => h.e)).toEqual([a, b, c]);
    expect(r.hits.every((h) => h.mult === SPELLS.wizard[16].mult)).toBe(true);
    // (About 34 m/s: the far one a second and more after the near.)
    expect(r.hits[2].t - r.hits[0].t).toBeGreaterThan(1.2);
  });
  it('at its end it bursts: what stands within 7 m of there is struck, but nothing twice', () => {
    const rode = mob(0, 58.5), past = mob(0, 65.5), far = mob(0, 69);
    const r = cast('wizard', 'convergence', AIM, [rode, past, far], END + 0.4);
    expect(hitsOf(r, rode)).toBe(1);
    expect(hitsOf(r, past)).toBe(1);
    expect(hitsOf(r, far)).toBe(0);
    expect(r.hits.find((h) => h.e === past)!.t).toBeGreaterThanOrEqual(END - 0.2);
  });
  it('what the sphere cannot reach is never hit', () => {
    const walled = mob(0, 20), open = mob(0.5, 30);
    const r = cast('wizard', 'convergence', AIM, [walled, open], END + 0.4, {
      host: { reachable: (e, rr, p) => (e as unknown) !== walled && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) <= rr + 0.4 },
    });
    expect(hitsOf(r, walled)).toBe(0);
    expect(hitsOf(r, open)).toBe(1);
  });
  it('it ploughs its whole reach: everything in its way broken low and high, a crater every step behind it, never under his feet', () => {
    const r = cast('wizard', 'convergence', AIM, [], END + 1);
    const steps = Math.round(C.reach / C.step);
    expect(r.asked.smash).toHaveLength(2 * steps);
    expect(r.asked.smash.every((b) => b.t >= C.fire - 0.06 && Math.abs(b.x) < 0.01)).toBe(true);
    expect(Math.max(...r.asked.smash.map((b) => b.z))).toBeCloseTo(C.reach, 3);
    expect(r.asked.smash.some((b) => b.y < 2.5) && r.asked.smash.some((b) => b.y > 4)).toBe(true);
    for (const b of r.asked.smash) expect(b.z - b.r).toBeGreaterThanOrEqual(-0.01);
    const d = r.asked.dig;
    expect(d.length).toBeGreaterThanOrEqual(20);
    expect(d).toHaveLength(steps);
    expect(d.every((g) => g.t >= C.fire - 0.06 && g.depth === C.depth && g.r <= C.dig)).toBe(true);
    for (let i = 1; i < d.length; i++) expect(d[i].t).toBeGreaterThan(d[i - 1].t);
    for (const g of d) {
      const broke = r.asked.smash.find((b) => Math.abs(b.z - g.z) < 0.01)!;
      expect(broke.t).toBeLessThan(g.t);
      expect(g.z - g.r * 1.5).toBeGreaterThanOrEqual(0.2);
    }
    expect(d.filter((g) => g.r === C.dig).length).toBeGreaterThanOrEqual(steps - 3);
    expect(r.asked.tear).toBeGreaterThanOrEqual(steps);
  });
  it('the sphere hugs the ground: over a rise and down a dip, always the same height over it', () => {
    const ground = (_x: number, z: number) => 1.5 * Math.sin(z / 7);
    const over: number[] = [], ys: number[] = [], zs: number[] = [];
    cast('wizard', 'convergence', AIM, [], END + 0.2, {
      host: { heightAt: (x, z) => ground(x, z) },
      each: (_t, _h, scene) => {
        const s = scene.getObjectByName('convergence-sphere');
        if (!s?.visible) return;
        over.push(s.position.y - ground(s.position.x, s.position.z)); ys.push(s.position.y); zs.push(s.position.z);
      },
    });
    expect(zs.length).toBeGreaterThan(25);
    expect(Math.max(...zs)).toBeGreaterThan(C.reach - 2);
    expect(Math.max(...over) - Math.min(...over)).toBeLessThan(0.05);
    expect(over[0]).toBeGreaterThan(0.5);
    expect(over[0]).toBeLessThan(C.radius);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(2.5);
  });
  it('it leaves a glowing scar the length of its run: still there 5 s on, gone when it has glowed and faded', () => {
    const glows: Array<{ t: number; n: number; max: number }> = [];
    const r = cast('wizard', 'convergence', AIM, [], END + C.glow + C.fade + 0.6, {
      each: (t, _h, scene) => { const g = scarGlow(scene); glows.push({ t, n: g.length, max: Math.max(0, ...g) }); },
    });
    const at = (t: number) => glows.find((g) => g.t >= t)!;
    expect(at(C.fire - 0.2).n).toBe(0);
    expect(at(END + 0.2).n).toBe(Math.round(C.reach / C.step));
    expect(at(END + 5).n).toBeGreaterThan(10);
    expect(at(END + 5).max).toBeCloseTo(1, 5);
    expect(glows.at(-1)!.n).toBe(0);
    expect(named(r.scene, 'convergence')).toHaveLength(0);
    expect(r.sc.magic.running).toBe(0);
    expect(r.cue.done).toBe(true);
  });
  it('the heading is locked when it is cast, but he is not rooted: the sphere leaves from where he stands when it is let go', () => {
    const on = mob(8, 30), off = mob(0, 30);
    const r = cast('wizard', 'convergence', AIM, [on, off], END + 0.4, {
      each: (t, h) => { if (t < C.fire - 0.1) { h.controller.pos.x = Math.min(8, h.controller.pos.x + 0.3); h.controller.yaw = 0; } },
    });
    expect(hitsOf(r, on)).toBe(1);
    expect(hitsOf(r, off)).toBe(0);
    expect(r.asked.smash.every((b) => Math.abs(b.x - 8) < 0.01)).toBe(true);
  });
  it('the world keeps its colours while the two orbs appear: no violet before `dusk`', () => {
    const r = cast('wizard', 'convergence', AIM, [], C.dusk - 0.1);
    expect(r.asked.grades).toHaveLength(0);
    const later = cast('wizard', 'convergence', AIM, [], C.dusk + 0.15);
    expect(later.asked.grades).toEqual([['violet', 2.6 - C.dusk]]);
  });
  it('his turn ending before it is let go takes the orbs away, gives the world its colour back and the screen its picture; nothing is fired', () => {
    const a = mob(0, 10);
    const r = cast('wizard', 'convergence', AIM, [a], END + 0.5, { each: (t, _h, _s, sc) => { if (t >= 1.7 && t < 1.75) sc.magic.endSelf(); } });
    expect(r.asked.grades).toEqual([['violet', 2.6 - C.dusk], ['violet', 0]]);
    expect(r.hits).toHaveLength(0);
    expect(r.asked.smash).toHaveLength(0);
    expect(named(r.scene, 'convergence')).toHaveLength(0);
    expect(r.sc.magic.running).toBe(0);
    expect(r.cue.done).toBe(true);
  });
  it('once let go the sphere is no longer his: a switch after that leaves it running', () => {
    const far = mob(0, 50);
    const r = cast('wizard', 'convergence', AIM, [far], END + 0.4, { each: (t, _h, _s, sc) => { if (t >= C.fire + 0.2 && t < C.fire + 0.25) sc.magic.endSelf(); } });
    expect(hitsOf(r, far)).toBe(1);
    expect(r.asked.grades).toEqual([['violet', 2.6 - C.dusk]]);
  });
  it("a friend's cast replayed here shows the orbs and the sphere, strikes nothing and leaves this screen alone", () => {
    const a = mob(0, 10);
    let sphere = false, red = false;
    const r = cast('wizard', 'convergence', AIM, [a], END + 0.4, {
      host: { moveOnly: true, reachable: () => false, shatter: undefined, grade: undefined, pulse: undefined, tear: undefined },
      each: (_t, _h, scene) => { sphere ||= seen(scene, 'convergence-sphere'); red ||= seen(scene, 'convergence-red'); },
    });
    expect(red && sphere).toBe(true);
    expect(r.hits).toHaveLength(0);
    expect(r.cue.black).toBe(0);
    expect(r.cue.done).toBe(false);
  });
  it('Hollow is as it was: a thin bore at the height it was fired, 40 m, on his key 0', () => {
    expect(HOLLOW).toEqual({ charge: 0.6, speed: 28, reach: 40, bore: 1.7, step: 0.6 });
    expect(SPELLS.wizard[14]).toMatchObject({ id: 'hollow', cooldown: 14, color: 0xa64dff, mult: 3, radius: 1.7 });
    // The two are not alike: Convergence is more than twice as wide, half as far again, and it digs.
    expect(C.radius).toBeGreaterThan(HOLLOW.bore * 2);
    expect(C.reach).toBe(HOLLOW.reach * 1.5);
    const hollow = cast('wizard', 'hollow', new Vector3(0, 0, 12), [], HOLLOW.charge + HOLLOW.reach / HOLLOW.speed + 0.5);
    expect(hollow.asked.dig).toHaveLength(0);
    expect(hollow.asked.grades).toHaveLength(0);
  });
});

describe('their aim previews', () => {
  it('the domain rings him; Hollow and Azure Pull show their lanes; the Rift reaches far and marks one spot', async () => {
    const { aimShape, spellRange } = await import('./Aim');
    expect(aimShape('crimson-domain', DOMAIN.radius)).toEqual({ kind: 'ring', radius: DOMAIN.radius, self: true });
    expect(aimShape('hollow', HOLLOW.bore)).toMatchObject({ kind: 'lane', length: HOLLOW.reach });
    expect(aimShape('azure-pull', AZURE.radius)).toMatchObject({ kind: 'lane', length: AZURE.speed * AZURE.life });
    expect(aimShape('rift')).toMatchObject({ kind: 'marker' });
    expect(spellRange('rift')).toBe(RIFT.reach);
    expect(spellRange('azure-pull')).toBe(AZURE.speed * AZURE.life);
  });
  it('round 11: Worldbreaker and Convergence show the whole lane they will run, sized by their tables', async () => {
    const { aimShape, spellRange } = await import('./Aim');
    expect(aimShape('worldbreak', SPELLS.knight[17].radius)).toEqual({ kind: 'lane', length: WORLDBREAK.length, width: WORLDBREAK.width, full: true });
    expect(aimShape('convergence', SPELLS.wizard[16].radius)).toEqual({ kind: 'lane', length: CONVERGENCE.reach, width: 2 * CONVERGENCE.radius, full: true });
    expect(spellRange('worldbreak')).toBe(WORLDBREAK.length);
    expect(spellRange('convergence')).toBe(CONVERGENCE.reach);
  });
});

describe('nothing through walls (code review, round 10)', () => {
  const walled = (e: { pos: Vector3 }) => e.pos.x > 2.5;
  it('the domain never cuts a mob behind a wall', () => {
    const open = mob(-2, 3), behind = mob(4, 3);
    const r = cast('knight', 'crimson-domain', new Vector3(0, 0, 6), [open, behind], DOMAIN.open + DOMAIN.last + 1, {
      host: { reachable: (e, rr, at) => !walled(e as never) && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= rr + 0.4 },
    });
    expect(hitsOf(r, open)).toBeGreaterThan(0);
    expect(hitsOf(r, behind)).toBe(0);
  });
  it('the azure orb never drags a mob through a wall', () => {
    const behind = mob(4, 9);
    let held = false;
    cast('archer', 'azure-pull', new Vector3(0, 0, 14), [behind], AZURE.life + 0.6, {
      host: { reachable: (e) => !walled(e as never) }, each: () => { held ||= behind.held; },
    });
    expect(held).toBe(false);
  });
});
