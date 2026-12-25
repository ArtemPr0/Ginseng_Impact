/**
 * The scene's driver against the real mob (combat/Enemy): what it sets is what Enemy.script reads, and what it reads
 * (a death, a blow, a hero's hands) is what a real typo does. The fight itself is still a stand-in: callUp makes real
 * Enemies on flat ground and they are stepped as CombatSystem steps them (update, then animate).
 */
import { describe, expect, it } from 'vitest';
import type { Object3D } from 'three';
import { Enemy } from '../combat/Enemy';
import { ENEMY_DEFS } from '../data/enemies';
import { BITE_S, CATCH_S, FALL_S, POND, TURN_S, infectAt } from './TypoInfect';
import { GROUNDED, TypoInfectScene, type InfectBody, type TypoInfectDeps } from './TypoInfectScene';

const NEAR = { x: POND.x + 9, z: POND.z - 6 };

function setup() {
  const world = { heightAt: () => 0 };
  const mobs: Enemy[] = [];
  const hero = { x: NEAR.x, y: 0, z: NEAR.z };
  const players = [{ x: hero.x, z: hero.z, down: false }];
  const paid: number[] = [];
  let now = 50;
  const body = (): InfectBody => ({ root: {} as Object3D, place() {}, play() {}, update() {}, dispose() {} });
  const deps: TypoInfectDeps = {
    combat: {
      // (A proxy body: nothing to load. Otherwise the typo as the game has it.)
      callUp(def, x, z, hunt) { const e = new Enemy({ ...def, body: 'proxy' as const }, { x, z } as never, world as never); e.brain.p.aggroRange = hunt; e.brain.state = 'chase'; mobs.push(e); return e; },
      despawn: (e) => { const i = mobs.findIndex((m) => m === e); if (i < 0) return false; mobs.splice(i, 1); return true; },
      present: (e) => mobs.some((m) => m === e),
      enemyByNet: () => undefined,
    },
    mask: { add: () => () => {} },
    tiles: { burst() {}, fade() {}, update() {}, setQuality() {} },
    body, groundAt: () => 0, hud: { announce() {} }, has: () => true, players: () => players, quality: () => 'high',
    waveRunning: () => false, guest: () => false, versus: () => false, now: () => now, send() {}, pay: (n) => { paid.push(n); }, rnd: () => 0.5,
  };
  const scene = new TypoInfectScene(deps);
  /** One step of the game: the mobs think (or follow their scripts) and are drawn, then the scene. */
  const frame = (dt = 1 / 60) => {
    now += dt;
    for (const e of mobs) { e.update(dt, [hero]); e.animate(dt); }
    scene.update(dt);
  };
  const step = (seconds: number) => { for (let t = 0; t < seconds - 1e-9; t += 1 / 60) frame(); };
  return { scene, mobs, hero, players, paid, frame, step };
}

describe('the scene\'s typos are real ones', () => {
  it('held to the scene: each stands where its pose is, facing its way, striking nobody, though a hero stands beside it', () => {
    const s = setup();
    expect(s.scene.start()).toBe(true);
    expect(s.mobs.length).toBe(3);
    s.step(CATCH_S + 2);
    // The hero walks right up to A's biter: it goes on biting.
    const p = infectAt(s.scene.t).biters[0].pose!;
    s.hero.x = p.x + 1; s.hero.z = p.z;
    for (let i = 0; i < 120; i++) {
      s.frame();
      const st = infectAt(s.scene.t);
      s.mobs.forEach((e, k) => {
        const q = st.biters[k].pose!;
        // (The mob was stepped just before the scene moved on a frame: it stands at the pose of a frame ago or this one.)
        expect(Math.hypot(e.pos.x - q.x, e.pos.z - q.z)).toBeLessThan(0.1);
        expect(e.state).toBe('idle');
        expect(e.aggro).toBe(false);
      });
    }
    expect(s.mobs[0].script!.clip).toBe('bite');
    expect(s.mobs[0].yaw).toBe(p.yaw);
  });

  it('the one crouched over A is drawn sunk to the ground; the two holding B stand', () => {
    const s = setup();
    s.scene.start();
    s.step(CATCH_S + FALL_S + 1.5);
    expect(s.mobs[0].object.position.y).toBeCloseTo(GROUNDED.bite!, 3);
    expect(s.mobs[0].pos.y).toBe(0);
    expect(s.mobs[1].object.position.y).toBe(0);
    expect(s.mobs[2].object.position.y).toBe(0);
  });

  it('a real blow lets a biter go and counts against the scene; a killing one too; both of B\'s gone in time and he is saved', () => {
    const s = setup();
    s.scene.start();
    s.step(CATCH_S + 1);
    s.mobs[1].takeDamage(20, { x: 1, z: 0 }, 2);
    s.mobs[2].takeDamage(1e6, { x: 1, z: 0 }, 2);
    expect(s.mobs[2].alive).toBe(false);
    s.frame();
    expect(s.mobs[1].script).toBeNull();
    expect(s.scene.state()!.biters.map((b) => b.out)).toEqual([null, 'provoked', 'down']);
    // Its own mind again: it turns on the hero beside it.
    s.hero.x = s.mobs[1].pos.x + 1.2; s.hero.z = s.mobs[1].pos.z;
    let struck = false;
    for (let i = 0; i < 400 && !struck; i++) { s.frame(); struck = s.mobs[1].state === 'windup' || s.mobs[1].state === 'attack'; }
    expect(struck).toBe(true);
    for (let i = 0; i < 60 * 30 && s.scene.running; i++) s.frame();
    expect(s.paid.length).toBe(1);
  });

  it('carried off in a hero\'s hand it is the hand\'s, and the scene lets it go for good', () => {
    const s = setup();
    s.scene.start();
    s.step(CATCH_S + 1);
    s.mobs[0].held = true;
    s.mobs[0].pos.x += 9;
    s.frame();
    expect(s.mobs[0].script).toBeNull();
    expect(s.scene.state()!.biters[0].out).toBe('provoked');
    s.mobs[0].held = false;
    s.step(1);
    expect(s.mobs[0].script).toBeNull();
  });

  it('the bite over, all three are their own again; nobody stopped it, and the two turned stand as typos too', () => {
    const s = setup();
    s.scene.start();
    s.step(CATCH_S + BITE_S + 0.2);
    for (const e of s.mobs) expect(e.script).toBeNull();
    // Drawn standing again, out of the crouch.
    s.step(1.5);
    expect(s.mobs[0].object.position.y).toBe(s.mobs[0].pos.y);
    s.step(TURN_S - (CATCH_S + BITE_S + 1.7) + 0.2);
    expect(s.scene.running).toBe(false);
    expect(s.mobs.map((e) => e.def.kind)).toEqual(['typo', 'typo-teal', 'typo-gold', 'typo-red', 'typo-blue']);
    expect(ENEMY_DEFS['typo-red'].model).toBe('pilgrim-red');
  });
});
