import { describe, expect, it } from 'vitest';
import { ThroneKeeper, TAKE_IT } from './ThroneKeeper';

// The castle hall's keeper. 2026-11-14: "add something hilarious and funny ... the crown". 2026-11-21 (round 2 of the
// co-op playtest): asked for the throne he rises and defends it ("You're gonna have to take it from me."), one hit
// breaks him into bones and his crown drops as a real item, worn on the head.
describe('Sir Bonesworth, keeper of the throne', () => {
  const ask = (k: ThroneKeeper, owns: boolean) => { let fought = false; const n = k.talk(owns, () => { fought = true; }); n.choices.find((c) => /crown/i.test(c.label))?.run?.(); return fought; };
  it('rises to defend it the first time you ask, with his line', () => {
    const k = new ThroneKeeper();
    expect(k.state).toBe('seated');
    expect(TAKE_IT).toBe("You're gonna have to take it from me.");
    expect(ask(k, false)).toBe(true);
    // (Asking is only asking: he rises when the fight is raised, by this game or the host's; review of v14.3.)
    expect(k.state).toBe('seated');
    k.rise();
    expect(k.state).toBe('rising');
    // (Already up: asking again starts nothing.)
    expect(ask(k, false)).toBe(false);
  });

  it('wears his crown on his skull only while seated (or rising) and you do not have it', () => {
    const k = new ThroneKeeper();
    expect(k.skullCrown(false)).toBe(true);
    expect(k.skullCrown(true)).toBe(false);
    k.rise();
    k.fight();
    expect(k.skullCrown(false)).toBe(false);
  });

  it('broken into bones, then back on his throne; with his crown in your bag he will not fight again', () => {
    const k = new ThroneKeeper();
    k.rise(); k.fight();
    k.beaten();
    expect(k.state).toBe('beaten');
    k.seated();
    expect(k.state).toBe('seated');
    expect(ask(k, true)).toBe(false);
  });

  it('a fight left unfinished: he sits back down with his crown and can be asked again', () => {
    const k = new ThroneKeeper();
    k.rise(); k.fight();
    k.seated();
    expect(k.skullCrown(false)).toBe(true);
    expect(ask(k, false)).toBe(true);
  });

  it('only a hero wearing his crown may sit, and the throne answers every sitting', () => {
    const k = new ThroneKeeper();
    expect(k.sit(false).ok).toBe(false);
    expect(k.prompt(true)).toMatch(/sit/i);
    const a = k.sit(true), b = k.sit(true);
    expect(a.ok && b.ok).toBe(true);
    expect(a.line).not.toBe(b.line);
  });

  it('keeps every throne line short enough to read at a glance', () => {
    const k = new ThroneKeeper();
    const lines = [TAKE_IT, k.sit(false).line, k.sit(true).line];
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

// The playtest of 2026-11-22: F opens a conversation (talk, or ask for his crown); asked for it he says "You'll have to
// take it from me" and stands up "in a really cool way, as if he's really dangerous"; with his crown gone he sits
// without it, sad and slumped, and says something like "you already got my hat, what else do you want".
describe('a word with Sir Bonesworth (the playtest of 2026-11-22)', () => {
  const labels = (n: { choices: { label: string }[] }) => n.choices.map((c) => c.label);
  it('F talks to him: chat, or ask for his crown, which he answers by rising to fight', async () => {
    const { ThroneKeeper: K } = await import('./ThroneKeeper');
    const k = new K();
    expect(k.prompt(false)).toMatch(/talk/i);
    let fought = 0;
    const n = k.talk(false, () => { fought++; });
    expect(labels(n).some((l) => /crown/i.test(l))).toBe(true);
    // Small talk goes on to a line of his and never starts a fight.
    const chat = n.choices.find((c) => !/crown/i.test(c.label) && c.run)!;
    const next = chat.run!();
    expect(typeof next).toBe('object');
    expect(fought).toBe(0);
    // Asking for the crown: the talk closes and he gets up.
    const ask = n.choices.find((c) => /crown/i.test(c.label))!;
    expect(ask.run!()).toBe('close');
    expect(fought).toBe(1);
  });
  it('with his crown gone he has none to lose: a sad, funny line about his hat and no fight', async () => {
    const { ThroneKeeper: K } = await import('./ThroneKeeper');
    const k = new K();
    let fought = 0;
    const n = k.talk(true, () => { fought++; });
    expect(n.line).toMatch(/hat/i);
    for (const c of n.choices) { const s = c.run?.(); if (s && typeof s === 'object') for (const d of s.choices) d.run?.(); }
    expect(fought).toBe(0);
    expect(k.sad(true)).toBe(true);
    expect(k.sad(false)).toBe(false);
  });
  it('every line of his fits the dialogue box (100 characters)', async () => {
    const { ThroneKeeper: K } = await import('./ThroneKeeper');
    const seen: string[] = [];
    const walk = (n: { line: string; choices: { label: string; run?: () => unknown }[] }, depth = 0) => {
      seen.push(n.line);
      if (depth > 3) return;
      for (const c of n.choices) { seen.push(c.label); const s = c.run?.(); if (s && typeof s === 'object') walk(s as never, depth + 1); }
    };
    for (let i = 0; i < 6; i++) { const r = i / 6; walk(new K().talk(false, () => {}, () => r)); walk(new K().talk(true, () => {}, () => r)); }
    for (const l of seen) expect(l.length, l).toBeLessThanOrEqual(100);
  });
  it('rising takes a moment: crown still on his skull, then up to fight', async () => {
    const { ThroneKeeper: K, RISE } = await import('./ThroneKeeper');
    const k = new K();
    k.rise();
    expect(k.state).toBe('rising');
    expect(k.skullCrown(false)).toBe(true);
    k.tick(RISE.len * 0.5);
    expect(k.risen).toBe(false);
    k.tick(RISE.len);
    expect(k.risen).toBe(true);
    k.fight();
    expect(k.state).toBe('up');
    expect(k.skullCrown(false)).toBe(false);
  });
  // (The playtest of 2026-12-26, the third: "the skeleton king does a weird jump, instead he should walk towards the
  // knight". He left the step in a hop, half a second through the air with his feet together.)
  it('the rise: he stands at once (no eyes to light: the playtest of 2026-12-28), cracks his neck, then walks down off the throne\'s step: no hop', async () => {
    const { risePose, RISE } = await import('./ThroneKeeper');
    const a = risePose(0.1), b = risePose(RISE.stand[0] + 0.5), c = risePose(RISE.stand[1] + 0.05), d = risePose(RISE.len);
    expect('eyes' in a).toBe(false);
    expect('eyes' in RISE).toBe(false);
    expect(RISE.stand[0]).toBeLessThanOrEqual(0.3);
    expect(a.stand).toBe(0);
    expect(b.stand).toBeGreaterThan(0);
    expect(b.stand).toBeLessThan(1);
    expect(c.stand).toBe(1);
    expect(Math.abs(c.neck)).toBeGreaterThan(0);
    expect(d.forward).toBeGreaterThan(0.5);
    for (let t = 0; t <= RISE.len; t += 0.05) { const p = risePose(t); expect(p.stand).toBeGreaterThanOrEqual(0); expect(p.lift).toBe(0); }
    // He walks it: his stride shows from the moment he sets off, and he covers the ground at a walk (under 2 m/s).
    expect(risePose(RISE.walk[0] - 0.05).walk).toBe(0);
    expect(risePose(RISE.walk[0] + 0.3).walk).toBeGreaterThan(0.5);
    expect(d.walk).toBe(1);
    let fastest = 0;
    for (let t = RISE.walk[0]; t < RISE.len; t += 0.01) fastest = Math.max(fastest, (risePose(t + 0.01).forward - risePose(t).forward) / 0.01);
    expect(fastest).toBeGreaterThan(0.8);
    expect(fastest).toBeLessThan(2);
  });
});

describe('beaten, his crown is on the floor, not on his skull (the playtest of 2026-11-22)', () => {
  it('pulled back together before anyone picks it up, he sits crownless and sad', () => {
    const k = new ThroneKeeper();
    k.rise(); k.fight(); k.beaten(); k.seated();
    expect(k.skullCrown(false)).toBe(false);
    expect(k.sad(false)).toBe(true);
  });
});

// The playtest of 2026-11-28: "sitting in a cool mysterious way". Crowned on his throne he broods: skull bowed under the
// crown; now and then he lifts his skull toward the door, then sinks again. (No ember eyes: the playtest of 2026-12-28,
// "there is some red light bulb in the skeleton's head - remove it".)
describe('brood (the seated keeper, crowned)', () => {
  it('bows his skull most of the time, and lights nothing in it', async () => {
    const { brood } = await import('./ThroneKeeper');
    let bowed = 0, n = 0;
    for (let t = 0; t < 30; t += 0.1) {
      const b = brood(t); n++;
      if (b.head > 0.25) bowed++;
      expect('eyes' in b).toBe(false);
    }
    expect(bowed / n).toBeGreaterThan(0.6);
  });
  it('lifts his skull now and then (at least once in 12 s), smoothly', async () => {
    const { brood } = await import('./ThroneKeeper');
    let lifted = false, maxStep = 0, prev = brood(0).head;
    for (let t = 0; t < 12; t += 1 / 60) {
      const b = brood(t);
      if (b.head < 0.08) lifted = true;
      maxStep = Math.max(maxStep, Math.abs(b.head - prev)); prev = b.head;
    }
    expect(lifted).toBe(true);
    expect(maxStep).toBeLessThan(0.02);
  });
  it('gets up onto the step and walks down off it: never through the stone (the playtest of 2026-12-26)', async () => {
    const { risePose, RISE, STEP } = await import('./ThroneKeeper');
    // (He lands on the floor in front of the step, his feet clear of its edge.)
    expect(RISE.reach).toBeGreaterThanOrEqual(STEP.front + 0.6);
    // (He stands on the step, in front of the seat, with room behind his heels and before the edge.)
    expect(RISE.off).toBeGreaterThan(0.15);
    expect(RISE.off).toBeLessThan(STEP.front - 0.3);
    let last = -1;
    for (let t = 0; t <= RISE.len + 1e-9; t += 0.01) {
      const p = risePose(t);
      // Forward only, and not down off the step until he is past its edge.
      expect(p.forward).toBeGreaterThanOrEqual(last - 1e-9);
      last = p.forward;
      expect(p.drop).toBeGreaterThanOrEqual(0);
      expect(p.drop).toBeLessThanOrEqual(1);
      if (p.forward < STEP.front + 0.15) expect(p.drop, `over the step at ${t.toFixed(2)} s`).toBe(0);
    }
    const stood = risePose(RISE.stand[1] + 0.1), landed = risePose(RISE.len);
    expect(stood.forward).toBeCloseTo(RISE.off, 6);
    expect(stood.drop).toBe(0);
    expect(landed.forward).toBeCloseTo(RISE.reach, 6);
    expect(landed.drop).toBe(1);
    expect(landed.lift).toBeCloseTo(0, 6);
  });
});
