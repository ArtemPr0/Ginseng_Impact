import { describe, expect, it } from 'vitest';
import { ThroneKeeper, TAKE_IT } from './ThroneKeeper';

// The castle hall's keeper. 2026-11-14: "add something hilarious and funny ... the crown". 2026-11-21 (round 2 of the
// co-op playtest): asked for the throne he rises and defends it ("You're gonna have to take it from me."), one hit
// breaks him into bones and his crown drops as a real item, worn on the head.
describe('Sir Bonesworth, keeper of the throne', () => {
  it('rises to defend it the first time you ask, with his line', () => {
    const k = new ThroneKeeper();
    expect(k.state).toBe('seated');
    expect(k.prompt(false)).toMatch(/ask/i);
    const r = k.ask(false);
    expect(r.fight).toBe(true);
    expect(r.line).toBe(TAKE_IT);
    expect(TAKE_IT).toBe("You're gonna have to take it from me.");
    // (Asking is only asking: he rises when the fight is raised, by this game or the host's; review of v14.3.)
    expect(k.state).toBe('seated');
    k.rise();
    expect(k.state).toBe('up');
    // (Already up: asking again starts nothing.)
    expect(k.ask(false).fight).toBe(false);
  });

  it('wears his crown on his skull only while seated and you do not have it', () => {
    const k = new ThroneKeeper();
    expect(k.skullCrown(false)).toBe(true);
    expect(k.skullCrown(true)).toBe(false);
    k.rise();
    expect(k.skullCrown(false)).toBe(false);
  });

  it('broken into bones, then back on his throne; with his crown in your bag he will not fight again', () => {
    const k = new ThroneKeeper();
    k.ask(false);
    k.beaten();
    expect(k.state).toBe('beaten');
    k.seated();
    expect(k.state).toBe('seated');
    const r = k.ask(true);
    expect(r.fight).toBe(false);
    expect(r.line.length).toBeGreaterThan(0);
  });

  it('a fight left unfinished: he sits back down with his crown and can be asked again', () => {
    const k = new ThroneKeeper();
    k.ask(false);
    k.seated();
    expect(k.skullCrown(false)).toBe(true);
    expect(k.ask(false).fight).toBe(true);
  });

  it('only a hero wearing his crown may sit, and the throne answers every sitting', () => {
    const k = new ThroneKeeper();
    expect(k.sit(false).ok).toBe(false);
    expect(k.prompt(true)).toMatch(/sit/i);
    const a = k.sit(true), b = k.sit(true);
    expect(a.ok && b.ok).toBe(true);
    expect(a.line).not.toBe(b.line);
  });

  it('keeps every line short enough to read at a glance', () => {
    const k = new ThroneKeeper();
    const lines = [k.ask(false).line, k.sit(false).line, k.sit(true).line];
    k.seated();
    lines.push(k.ask(true).line);
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(80);
  });
});

describe('his seat is free for the crowned (review of v14.3, 2026-11-21: the hero sat inside him)', () => {
  it('with his crown on a hero\'s head he stands on the floor beside the throne, clear of the seat; else sits on it', async () => {
    const { keeperSpot } = await import('./ThroneKeeper');
    const seat = { x: 10, y: 5, z: 20 }, floor = 4.2;
    expect(keeperSpot(seat, floor, false)).toEqual(seat);
    const s = keeperSpot(seat, floor, true);
    expect(Math.hypot(s.x - seat.x, s.z - seat.z)).toBeGreaterThan(2);
    expect(s.y).toBe(floor);
  });
});
