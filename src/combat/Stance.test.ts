import { describe, expect, it } from 'vitest';
import { CRAWL, HOP, attackOf, blowMult, biteHead, crawlArm, crawlPitch, gaitOf, hopPose, hopSpeed, kickLeg, wriggle } from './Stance';

const len = (v: readonly number[]) => Math.hypot(v[0], v[1], v[2]);

describe('gaitOf: how a mob gets about on the legs it has left (playtest 2026-11-18)', () => {
  it('walks on two, hops on one, crawls on none', () => {
    expect(gaitOf(new Set())).toBe('walk');
    expect(gaitOf(new Set(['leftArm']))).toBe('walk');
    expect(gaitOf(new Set(['leftLeg']))).toBe('hop');
    expect(gaitOf(new Set(['rightLeg', 'head']))).toBe('hop');
    expect(gaitOf(new Set(['leftLeg', 'rightLeg']))).toBe('crawl');
  });
});

describe('hop: a real one-legged hop (playtest 2026-11-18, third round: "way too fast ... as if he actually only had one leg")', () => {
  const at = (n: number) => Array.from({ length: n }, (_, i) => hopPose(i / n));
  it('slow: most of a second a hop, under a metre a second along the ground', () => {
    expect(HOP.cycle).toBeGreaterThanOrEqual(0.7);
    expect(hopSpeed()).toBeLessThan(1.1);
    expect(hopSpeed()).toBeGreaterThan(0.6);
  });
  it('crouches on its one leg (knee bent, body low, leaning in, arms back) before it pushes off', () => {
    const c = hopPose(0.3);
    expect(c.knee).toBeGreaterThan(0.6);
    expect(c.lift).toBeLessThan(-0.05);
    expect(c.pitch).toBeGreaterThan(0.15);
    expect(c.arms).toBeLessThan(-0.5);
  });
  it('flies only part of the cycle, a hand or so off the ground, arms thrown forward', () => {
    const p = at(200);
    const air = p.filter((x) => x.lift > 0.01).length / p.length;
    expect(air).toBeGreaterThan(0.25);
    expect(air).toBeLessThan(0.5);
    const top = Math.max(...p.map((x) => x.lift));
    expect(top).toBeGreaterThan(0.14);
    expect(top).toBeLessThan(0.32);
    expect(hopPose(0.5).arms).toBeGreaterThan(0.5);
  });
  it('travels only while in the air (its foot never slides on the ground), a stride a hop on average', () => {
    const p = at(400);
    for (const x of p) if (x.lift <= 0) expect(x.travel).toBe(0);
    const mean = p.reduce((t, x) => t + x.travel, 0) / p.length;
    expect(mean).toBeCloseTo(1, 1);
  });
  it('lands soft: the knee gives and comes back, the body dips, no snap', () => {
    const l = hopPose(0.9);
    expect(l.knee).toBeGreaterThan(0.3);
    expect(l.lift).toBeLessThan(0);
    for (let u = 0; u < 1; u += 0.01) expect(Math.abs(hopPose(u + 0.01).lift - hopPose(u).lift)).toBeLessThan(0.05);
  });
});

describe('what it strikes with, for the limbs it has left (playtest 2026-11-18, third round)', () => {
  it('arms: a blow; no arms: a kick; no arms and no legs: a bite; one arm lying down still claws', () => {
    expect(attackOf(new Set())).toBe('arm');
    expect(attackOf(new Set(['leftArm']))).toBe('arm');
    expect(attackOf(new Set(['leftArm', 'rightArm']))).toBe('kick');
    expect(attackOf(new Set(['leftHand', 'rightArm']))).toBe('kick');
    expect(attackOf(new Set(['leftArm', 'rightArm', 'leftLeg']))).toBe('butt');
    expect(attackOf(new Set(['leftArm', 'rightArm', 'leftLeg', 'rightLeg']))).toBe('bite');
    expect(attackOf(new Set(['leftLeg', 'rightLeg']))).toBe('arm');
  });
  it('a kick lands nearly as hard as a blow; a bite or a butt hurts too (an armless mob is still worth fearing)', () => {
    expect(blowMult(new Set())).toBe(1);
    expect(blowMult(new Set(['leftArm']))).toBeCloseTo(0.65);
    expect(blowMult(new Set(['leftArm', 'rightArm']))).toBeCloseTo(0.85);
    expect(blowMult(new Set(['leftArm', 'rightArm', 'leftLeg']))).toBeCloseTo(0.6);
    expect(blowMult(new Set(['leftArm', 'rightArm', 'leftLeg', 'rightLeg']))).toBeCloseTo(0.6);
  });
  it('a kick chambers the knee high, then snaps the shin out at the hero', () => {
    const w = kickLeg('windup', 1), a = kickLeg('attack', 1);
    // Chambered: the thigh up in front, the shin folded back under it.
    expect(w.thigh[0]).toBeGreaterThan(0.5);
    expect(w.thigh[1]).toBeGreaterThan(-0.6);
    expect(w.shin[0]).toBeLessThan(0.2);
    // Out: the whole leg straight forward.
    expect(a.shin[0]).toBeGreaterThan(0.85);
    expect(a.thigh[0]).toBeGreaterThan(0.75);
    // The body leans back to balance it.
    expect(w.lean).toBeLessThan(0);
  });
  it('a bite rears the head back, then darts it forward and down', () => {
    const w = biteHead('windup', 1), a = biteHead('attack', 1);
    expect(w[1]).toBeGreaterThan(a[1]);
    expect(a[0]).toBeGreaterThan(w[0]);
  });
  it('with no arms or legs it worms along: the chest lifts and drops, it slides forward only as it lunges', () => {
    const p = Array.from({ length: 200 }, (_, i) => wriggle((i / 200) * Math.PI * 2));
    const mean = p.reduce((t, x) => t + x.travel, 0) / p.length;
    expect(mean).toBeCloseTo(1, 1);
    expect(Math.min(...p.map((x) => x.travel))).toBe(0);
    expect(Math.max(...p.map((x) => x.rear)) - Math.min(...p.map((x) => x.rear))).toBeGreaterThan(0.2);
    expect(Math.max(...p.map((x) => Math.abs(x.roll)))).toBeGreaterThan(0.08);
  });
});

describe('crawl: legless, it falls on its front and drags itself with its arms', () => {
  it('falls forward under gravity (slow, then fast) and lies nearly flat', () => {
    expect(crawlPitch(0)).toBeCloseTo(0, 5);
    const q1 = crawlPitch(CRAWL.fall * 0.25), q2 = crawlPitch(CRAWL.fall * 0.5);
    expect(q2 - q1).toBeGreaterThan(q1); // accelerating
    expect(crawlPitch(5)).toBeCloseTo(CRAWL.pitch, 3);
    expect(CRAWL.pitch).toBeGreaterThan(1.3);
    expect(CRAWL.pitch).toBeLessThan(Math.PI / 2);
  });
  it('reaches ahead, then pulls the hand back under its shoulder (body frame: forward, up, its left)', () => {
    const reach = crawlArm(0, 1, null, 0), pull = crawlArm(Math.PI, 1, null, 0);
    expect(reach.upper[0]).toBeGreaterThan(0.6);
    expect(pull.upper[0]).toBeLessThan(0.1);
    expect(pull.upper[1]).toBeLessThan(-0.8);
    // Out to its own side, both ways.
    expect(reach.upper[2]).toBeGreaterThan(0);
    expect(crawlArm(0, -1, null, 0).upper[2]).toBeLessThan(0);
    for (const a of [reach, pull, crawlArm(1.3, 1, null, 0)]) { expect(len(a.upper)).toBeCloseTo(1, 5); expect(len(a.fore)).toBeCloseTo(1, 5); }
  });
  it('lifts the hand clear of the ground on the way forward, not on the pull', () => {
    expect(crawlArm(Math.PI * 1.5, 1, null, 0).upper[1]).toBeGreaterThan(crawlArm(Math.PI * 0.5, 1, null, 0).upper[1]);
  });
  it('strikes with one arm: raised high in the wind-up, slammed forward and down in the blow', () => {
    const up = crawlArm(0, 1, 'windup', 1), slam = crawlArm(0, 1, 'attack', 1);
    expect(up.upper[1]).toBeGreaterThan(0.7);
    expect(slam.upper[0]).toBeGreaterThan(0.75);
    expect(slam.upper[1]).toBeLessThan(0);
    expect(len(up.upper)).toBeCloseTo(1, 5);
  });
});
