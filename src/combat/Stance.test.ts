import { describe, expect, it } from 'vitest';
import { CRAWL, HOP, crawlArm, crawlPitch, gaitOf, hopLift, hopRate } from './Stance';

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

describe('hop: bouncing along on one leg', () => {
  it('leaves the ground between landings and touches it at each landing', () => {
    expect(hopLift(0, 2)).toBeCloseTo(0, 5);
    expect(hopLift(Math.PI / 2, 2)).toBeCloseTo(HOP.height, 2);
    expect(hopLift(Math.PI, 2)).toBeCloseTo(0, 5);
  });
  it('still bounces in place (small hops), higher when it travels', () => {
    expect(hopLift(Math.PI / 2, 0)).toBeGreaterThan(0.05);
    expect(hopLift(Math.PI / 2, 0)).toBeLessThan(hopLift(Math.PI / 2, 2.5));
    expect(hopRate(0)).toBeGreaterThan(0);
    expect(hopRate(2)).toBeGreaterThan(hopRate(0));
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
