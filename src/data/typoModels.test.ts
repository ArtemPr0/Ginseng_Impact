import { describe, expect, it } from 'vitest';
import { MODELS, TYPO_CLIP_FILES } from './models';
import { ENEMY_DEFS, ENEMY_SPAWNS, modelOf, TYPO_KINDS } from './enemies';
import { ASCII } from './world';
import { matchClip, strideRate } from '../models/ModelRig';
import { attackClips } from '../combat/Enemy';
import { canKnockDown, KNOCKDOWN_AT } from '../combat/Knockdown';
import { attackOf, gaitOf } from '../combat/Stance';

/** (No node typings in this project: the two calls these checks need, typed by hand.) */
const fs = (await import('node:fs' as string)) as { existsSync(path: string): boolean; readFileSync(path: string, enc?: string): Uint8Array | string };
const existsSync = (file: string): boolean => fs.existsSync(`public/models/${file}`);

const BODIES = ['typo-stripe', 'pilgrim-red', 'pilgrim-blue'] as const;
/** What a Meshy biped's own rig export carries (the gaits every rig gets, and one idle). */
const BODY = ['Idle', 'Walking', 'Running'];
/** The shared moves: a clip from a file is named by its key (ModelRig.loadModel). */
const SHARED = Object.keys(TYPO_CLIP_FILES);
const MANIFEST = [...BODY, ...SHARED];
/** Keys a body plays only if its own file carries that preset (a flinch, a death with its hips' fall in it). */
const OPTIONAL = new Set(['hit', 'death']);

const resolve = (id: string, names: string[], keys: string[]) => {
  for (const k of keys) { const hit = matchClip(MODELS[id].clips?.[k as never] ?? k, names); if (hit) return hit; }
  return null;
};

/** A GLB's JSON chunk (its animations, by name, with what each channel moves). */
function glbJson(file: string): { animations?: Array<{ name?: string; channels: Array<{ target: { path: string } }> }>; meshes?: unknown[] } {
  const b = fs.readFileSync(`public/models/${file}`) as Uint8Array;
  const len = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + len)));
}

describe('the typos\' bodies (round 11: DhGcxAGzOlX, Dg-6zsGzvl-)', () => {
  it('three bodies are registered, each named for its reel', () => {
    expect(MODELS['typo-stripe'].file).toBe('typo-stripe.glb');
    expect(MODELS['pilgrim-red'].file).toBe('pilgrim-red.glb');
    expect(MODELS['pilgrim-blue'].file).toBe('pilgrim-blue.glb');
    expect(MODELS['typo-stripe'].label).toMatch(/striped.*\(DhGcxAGzOlX\)$/);
    expect(MODELS['pilgrim-red'].label).toMatch(/red.*\(Dg-6zsGzvl-\)$/);
    expect(MODELS['pilgrim-blue'].label).toMatch(/blue.*\(Dg-6zsGzvl-\)$/);
    for (const id of BODIES) expect(MODELS[id].height, id).toBeCloseTo(1.75, 6);
  });

  it('every body borrows the same eight moves, one clip a file', () => {
    expect(TYPO_CLIP_FILES).toEqual({
      walk: 'typo-walk.glb', run: 'typo-run.glb', grab: 'typo-grab.glb', bite: 'typo-bite.glb',
      fall: 'typo-fall.glb', lie: 'typo-lie.glb', stand: 'typo-rise.glb', roar: 'typo-scream.glb',
    });
    for (const id of BODIES) expect(MODELS[id].clipFiles, id).toEqual(TYPO_CLIP_FILES);
  });

  it('every clip key a body names resolves in the manifest (its own idle and gaits, the eight borrowed)', () => {
    for (const id of BODIES) {
      const keys = Object.keys(MODELS[id].clips ?? {});
      expect(keys.length, id).toBeGreaterThan(8);
      for (const k of keys) {
        if (OPTIONAL.has(k)) continue;
        expect(resolve(id, MANIFEST, [k]), `${id} ${k}`).not.toBeNull();
      }
      for (const k of SHARED) expect(resolve(id, MANIFEST, [k]), `${id} ${k}`).toBe(k);
    }
  });

  it('a typo shambles and runs in the borrowed gaits, never its rig\'s own walk; it bites with the bite and lunges with the grab', () => {
    for (const id of BODIES) {
      expect(resolve(id, MANIFEST, ['walk'])).toBe('walk');
      expect(resolve(id, MANIFEST, ['run'])).toBe('run');
      expect(resolve(id, MANIFEST, ['idle'])).toBe('Idle');
      expect(resolve(id, MANIFEST, attackClips('bite'))).toBe('bite');
      expect(resolve(id, MANIFEST, attackClips('grab'))).toBe('grab');
      expect(resolve(id, MANIFEST, attackClips(undefined))).toBe('bite');
      expect(resolve(id, MANIFEST, ['stand'])).toBe('stand');
      expect(resolve(id, MANIFEST, ['roar'])).toBe('roar');
      // (The body's own gaits stay within reach by their preset names: a pilgrim still alive runs as a man does.)
      expect(resolve(id, MANIFEST, ['walking'])).toBe('Walking');
      expect(resolve(id, MANIFEST, ['running'])).toBe('Running');
    }
  });

  it('the bite of a move list still falls back to the plain swing on a body with no bite clip', () => {
    expect(attackClips('bite')).toEqual(['bite', 'heavy', 'attack']);
    expect(resolve('dokkaebi', ['Right_Hand_Sword_Slash', 'Sword_Judgment'], attackClips('bite'))).toBe('Sword_Judgment');
  });

  it('with the clip files still to make, the gaits fall back to the rig\'s own and nothing else is asked for', () => {
    expect(resolve('typo-stripe', BODY, ['walk'])).toBe('Walking');
    expect(resolve('typo-stripe', BODY, ['run'])).toBe('Running');
    expect(resolve('typo-stripe', BODY, attackClips('bite'))).toBeNull();
    // No idle of its own either: it shambles on the spot rather than stand in its bind pose.
    expect(resolve('typo-stripe', SHARED, ['idle'])).toBe('walk');
  });

  it('it topples when it dies (the borrowed fall has no hips\' drop in it) unless its own file carries a death', () => {
    expect(resolve('typo-stripe', MANIFEST, ['death'])).toBeNull();
    expect(resolve('typo-stripe', [...MANIFEST, 'dying_backwards'], ['death'])).toBe('dying_backwards');
    expect(resolve('typo-stripe', [...MANIFEST, 'Hit_Reaction'], ['hit'])).toBe('Hit_Reaction');
  });

  it('a borrowed gait\'s pace comes from the body\'s own table: the lookup never sees the preset\'s name', () => {
    for (const id of BODIES) {
      const d = MODELS[id];
      expect(d.stride?.walk, id).toBeGreaterThan(0);
      expect(d.stride?.run, id).toBeGreaterThan(d.stride!.walk!);
      expect(strideRate(d, 'walk', 'walk')).toBe(d.stride!.walk);
      expect(strideRate(d, 'run', 'run')).toBe(d.stride!.run);
      // (Only the gaits it lists: its rig's own Walking is not how a typo moves.)
      expect(strideRate(d, 'walking', 'walking')).toBe(0);
      expect(strideRate(d, 'running', 'running')).toBe(0);
    }
    // At its own pace each gait plays at about 1x: the shamble at a typo's walk, the run at a runner's.
    const s = MODELS['typo-stripe'];
    expect(ENEMY_DEFS.typo.speed / (s.stride!.walk! * s.height)).toBeCloseTo(1, 1);
  });

  it('every other body keeps the preset table (by its clip\'s name), and a missing clip has no pace', () => {
    expect(strideRate(MODELS.dokkaebi, 'walk', 'walking')).toBeCloseTo(0.877, 6);
    expect(strideRate(MODELS.dokkaebi, 'run', 'running')).toBeCloseTo(1.56, 6);
    expect(strideRate(MODELS.dokkaebi, 'walk', '')).toBe(0);
    expect(strideRate(MODELS['typo-stripe'], 'walk', '')).toBe(0);
  });
});

describe('the typos (the mob)', () => {
  it('five kinds: the striped body in three shades; the two pilgrims turned', () => {
    expect([...TYPO_KINDS]).toEqual(['typo', 'typo-teal', 'typo-gold', 'typo-red', 'typo-blue']);
    expect(modelOf(ENEMY_DEFS.typo)).toBe('typo-stripe');
    expect(modelOf(ENEMY_DEFS['typo-teal'])).toBe('typo-stripe');
    expect(modelOf(ENEMY_DEFS['typo-gold'])).toBe('typo-stripe');
    expect(modelOf(ENEMY_DEFS['typo-red'])).toBe('pilgrim-red');
    expect(modelOf(ENEMY_DEFS['typo-blue'])).toBe('pilgrim-blue');
    // (The reel's shirts since 2026-12-27: the body's own black and white, and a teal and a gold of it: Typos.test.)
    expect(ENEMY_DEFS.typo.tint).toBeUndefined();
    expect(ENEMY_DEFS['typo-teal'].tint).toBeDefined();
    expect(ENEMY_DEFS['typo-gold'].tint).toBeDefined();
    expect(ENEMY_DEFS['typo-teal'].tint).not.toBe(ENEMY_DEFS['typo-gold'].tint);
    for (const k of TYPO_KINDS) expect(MODELS[modelOf(ENEMY_DEFS[k])], k).toBeDefined();
    // (Every other mob wears the body named for its kind.)
    expect(modelOf(ENEMY_DEFS.dokkaebi)).toBe('dokkaebi');
  });

  it('slow, frail, bright enough to read as glyphs, flammable, one of a horde', () => {
    for (const k of TYPO_KINDS) {
      const d = ENEMY_DEFS[k];
      expect(d.kind).toBe(k);
      expect([d.maxHp, d.def, d.atk, d.speed, d.element], k).toEqual([240, 10, 46, 0.7, 'rot']);
      expect(d.brain.aggroRange).toBe(16);
      expect(d.leash).toBe(60);
      expect(d.glow).toBe(0.85);
      expect(d.shards).toEqual([1, 3]);
      expect(d.flammable).toBe(true);
      expect(d.horde).toBe(true);
      expect(d.boss).toBeFalsy();
    }
  });

  it('lunges to grab from 2.6 m and bites from 1.8 m, the bite the likelier', () => {
    const a = ENEMY_DEFS.typo.attacks!;
    expect(a.find((x) => x.kind === 'grab')).toMatchObject({ range: 2.6, windup: 0.5, weight: 2 });
    expect(a.find((x) => x.kind === 'bite')).toMatchObject({ range: 1.8, windup: 0.45, weight: 3 });
    expect(a.length).toBe(2);
  });

  it('falls under the limb rules: knocked down by a heavy blow, hopping on one leg, crawling and biting on none', () => {
    const d = ENEMY_DEFS.typo;
    expect(canKnockDown(d, KNOCKDOWN_AT)).toBe(true);
    // (A rigged biped on foot: no body of another kind, nothing that keeps its parts on.)
    expect([d.body, d.flying, d.collapse, d.seated, d.eye, d.floatAt]).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
    expect(gaitOf(new Set(['leftLeg']))).toBe('hop');
    expect(gaitOf(new Set(['leftLeg', 'rightLeg']))).toBe('crawl');
    expect(attackOf(new Set(['leftLeg', 'rightLeg', 'leftArm', 'rightArm']))).toBe('bite');
  });

  it('five roam the west field outside the event, clear of the arrival, the pond and the church street', () => {
    const typos = ENEMY_SPAWNS.filter((s) => (TYPO_KINDS as readonly string[]).includes(s.kind));
    expect(typos.length).toBe(5);
    for (const s of typos) {
      expect(modelOf(ENEMY_DEFS[s.kind])).toBe('typo-stripe');
      const spots = [[s.x, s.z] as const, ...(s.patrol ?? [])];
      for (const [x, z] of spots) {
        expect(x, `${s.kind} x`).toBeGreaterThanOrEqual(ASCII.x - 55);
        expect(x, `${s.kind} x`).toBeLessThanOrEqual(ASCII.x - 20);
        expect(z, `${s.kind} z`).toBeGreaterThanOrEqual(ASCII.z - 2);
        expect(z, `${s.kind} z`).toBeLessThanOrEqual(ASCII.z + 45);
        // (Out of sight of where you arrive, off the dark pond's water, inside the realm's wall.)
        expect(Math.hypot(x - ASCII.x, z - (ASCII.z + 14))).toBeGreaterThan(ENEMY_DEFS.typo.brain.aggroRange + 4);
        expect(Math.hypot(x - (ASCII.x - 14), z - (ASCII.z + 36))).toBeGreaterThan(4.5 + 1.5);
        expect(Math.hypot(x - ASCII.x, z - ASCII.z)).toBeLessThan(ASCII.bound! - 2);
      }
      expect(s.patrol?.length ?? 0, 'each walks a round').toBeGreaterThan(1);
    }
  });
});

describe('the typos\' place in the model pipeline', () => {
  const lod = fs.readFileSync('scripts/lod-pass.mjs', 'utf8') as string;
  it('each body is cut to about 8,000 triangles; the pilgrims keep 1024 px textures, the striped body 512', () => {
    for (const id of BODIES) expect(lod, id).toContain(`'${MODELS[id].file}': 8000`);
    const keep = lod.slice(lod.indexOf('const KEEP_1024'), lod.indexOf(']);', lod.indexOf('const KEEP_1024')));
    expect(keep).toContain("'pilgrim-red.glb'");
    expect(keep).toContain("'pilgrim-blue.glb'");
    expect(keep).not.toContain("'typo-stripe.glb'");
  });

  it('reads a clip file as the game\'s other borrowed clips are made: one animation, rotations only', () => {
    const j = glbJson('npc-cheer.glb');
    expect(j.animations?.length).toBe(1);
    expect(new Set(j.animations![0].channels.map((c) => c.target.path))).toEqual(new Set(['rotation']));
    expect(j.meshes ?? []).toEqual([]);
  });

  for (const id of BODIES) {
    it.skipIf(!existsSync(MODELS[id].file))(`${MODELS[id].file} is a rigged body with an idle of its own`, () => {
      const j = glbJson(MODELS[id].file);
      expect((j.meshes ?? []).length).toBeGreaterThan(0);
      const names = (j.animations ?? []).map((a) => a.name ?? '');
      expect(matchClip('idle', names), names.join(', ')).not.toBeNull();
    });
  }

  for (const [key, file] of Object.entries(TYPO_CLIP_FILES)) {
    it.skipIf(!existsSync(file))(`${file} is one clip (the ${key}), rotations only, no mesh`, () => {
      const j = glbJson(file);
      expect(j.animations?.length).toBe(1);
      expect(new Set(j.animations![0].channels.map((c) => c.target.path))).toEqual(new Set(['rotation']));
      expect(j.meshes ?? []).toEqual([]);
    });
  }
});
