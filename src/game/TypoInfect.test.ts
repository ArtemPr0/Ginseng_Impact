import { describe, expect, it } from 'vitest';
import {
  BITE_S, CATCH_S, FALL_S, INFECT_CLIPS, INFECT_EVERY, INFECT_NEAR, LEAVE_S, LIE_S, POND, RECEDE_S, RISE_S, RUN_S, SAVE_COINS, SAVE_K, SPOTS, START, THANKS_S,
  SPILL_BURST, TURN_S, VICTIM_BODIES, biterDown, biterProvoked, infectAt, infectEnd, infectNear, infectOutputs, nextAt, saveCoins,
  type InfectInput, type InfectOutput, type Pose,
  infectSeen,
} from './TypoInfect';

const BITE_END = CATCH_S + BITE_S;
const LIE_END = BITE_END + LIE_S;
const EPS = 1e-6;
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const pose = (p: Pose | null): Pose => { expect(p).not.toBeNull(); return p!; };
/** Everything the scene puts out between 0 and `until`, asked for a frame at a time as the driver does. */
function play(inputs: readonly InfectInput[], until = 40, dt = 1 / 30, from = 0): InfectOutput[] {
  const out: InfectOutput[] = [];
  for (let t = from; t < until; t += dt) out.push(...infectOutputs(t, t + dt, inputs));
  return out;
}

describe('the scene\'s clock (Dg-6zsGzvl-: run in, tackled, bitten, a heap, up again as a zombie)', () => {
  it('the brief\'s numbers', () => {
    expect(RUN_S).toBe(4);
    expect(CATCH_S).toBe(5.2);
    expect(BITE_S).toBe(8);
    expect(BITE_END).toBeCloseTo(13.2, 9);
    expect(LIE_S).toBe(3);
    expect(RISE_S).toBe(2.4);
    expect(TURN_S).toBeCloseTo(18.6, 9);
    expect(SAVE_K).toBe(0.65);
    expect(RECEDE_S).toBe(2);
    expect(START).toEqual({ x: -1034, z: 3046 });
    expect(SPOTS).toEqual([{ x: -1016.5, z: 3042.5 }, { x: -1011, z: 3041.5 }]);
    expect(POND).toEqual({ x: -1014, z: 3036 });
    expect(INFECT_EVERY).toEqual([75, 110]);
    expect(INFECT_NEAR).toBe(45);
    expect(SPILL_BURST).toEqual({ n: 9, every: 0.5 });
    expect(SAVE_COINS).toEqual({ first: 25, again: 8 });
  });

  it('every phase boundary', () => {
    const at = (t: number) => infectAt(t).phase;
    expect(at(0)).toBe('run');
    expect(at(RUN_S - EPS)).toBe('run');
    expect(at(RUN_S)).toBe('chase');
    expect(at(CATCH_S - EPS)).toBe('chase');
    expect(at(CATCH_S)).toBe('bite');
    expect(at(BITE_END - EPS)).toBe('bite');
    expect(at(BITE_END)).toBe('lie');
    expect(at(LIE_END - EPS)).toBe('lie');
    expect(at(LIE_END)).toBe('rise');
    expect(at(TURN_S - EPS)).toBe('rise');
    expect(at(TURN_S)).toBe('after');
    expect(infectAt(TURN_S - EPS).done).toBe(false);
    expect(infectAt(TURN_S).done).toBe(true);
    expect(infectEnd([])).toBeCloseTo(TURN_S, 9);
    // (Before it starts: as at its start.)
    expect(infectAt(-3)).toEqual(infectAt(0));
  });

  it('a pure function of the time and what happened: a late guest lands in the same place, whatever order the news came in', () => {
    const inputs = [biterDown(1, 7), biterProvoked(2, 8.5), biterDown(0, 11)];
    for (const t of [0, 3, 5.2, 7.5, 9.9, 12, 14, 17, 22, 40]) {
      expect(infectAt(t, inputs)).toEqual(infectAt(t, [...inputs].reverse()));
      expect(infectAt(t, inputs)).toEqual(infectAt(t, inputs));
    }
    expect(infectOutputs(0, 40, inputs)).toEqual(infectOutputs(0, 40, [...inputs].reverse()));
  });
});

describe('victim A: tackled, bitten on the ground', () => {
  it('runs in from the yard\'s edge and is at his spot as he is tackled', () => {
    const a0 = infectAt(0).victims[0];
    expect(a0.phase).toBe('run');
    expect(pose(a0.pose)).toMatchObject({ x: START.x, z: START.z, clip: 'run' });
    const mid = pose(infectAt(2.6).victims[0].pose);
    expect(mid.x).toBeCloseTo((START.x + SPOTS[0].x) / 2, 6);
    // Facing the way he runs.
    expect(mid.yaw).toBeCloseTo(Math.atan2(SPOTS[0].z - START.z, SPOTS[0].x - START.x), 6);
    expect(pose(infectAt(CATCH_S - EPS).victims[0].pose).clip).toBe('run');
    expect(dist(pose(infectAt(CATCH_S - EPS).victims[0].pose), SPOTS[0])).toBeLessThan(1e-3);
  });

  it('goes down, lies bitten while the overwrite goes 0 to 1, lies a heap 3 s, gets up 2.4 s, and is turned', () => {
    const A = (t: number) => infectAt(t).victims[0];
    expect(A(CATCH_S)).toMatchObject({ phase: 'fall', k: 0, fate: 'open' });
    expect(pose(A(CATCH_S).pose)).toMatchObject({ x: SPOTS[0].x, z: SPOTS[0].z, clip: 'fall', once: true });
    expect(A(CATCH_S + FALL_S - EPS).phase).toBe('fall');
    expect(A(CATCH_S + FALL_S)).toMatchObject({ phase: 'bitten' });
    expect(pose(A(CATCH_S + FALL_S).pose).clip).toBe('lie');
    expect(A(CATCH_S + BITE_S / 2).k).toBeCloseTo(0.5, 9);
    expect(A(BITE_END - EPS).phase).toBe('bitten');
    expect(A(BITE_END - EPS).k).toBeCloseTo(1, 5);
    expect(A(BITE_END)).toMatchObject({ phase: 'lie', k: 1 });
    expect(pose(A(BITE_END).pose).clip).toBe('lie');
    expect(A(LIE_END - EPS).phase).toBe('lie');
    expect(A(LIE_END)).toMatchObject({ phase: 'rise', k: 1 });
    expect(pose(A(LIE_END).pose)).toMatchObject({ clip: 'stand', once: true });
    expect(A(TURN_S - EPS)).toMatchObject({ phase: 'rise', fate: 'open' });
    // Turned: the driver puts a real zombie there; the victim is no longer posed.
    expect(A(TURN_S)).toMatchObject({ phase: 'turned', k: 1, fate: 'turned', pose: null });
    expect(A(60)).toMatchObject({ phase: 'turned', pose: null });
  });

  it('the bite is on the ground, by his spot', () => {
    const b = infectAt(8).victims[0].bite;
    expect(b.h).toBeLessThan(0.6);
    expect(dist(b, SPOTS[0])).toBeLessThan(0.9);
  });
});

describe('victim B: caught and held upright between two', () => {
  it('runs in ahead of A, is held standing while he turns, then drops, lies, gets up, and is turned', () => {
    const B = (t: number) => infectAt(t).victims[1];
    expect(B(0).phase).toBe('run');
    expect(dist(pose(B(0).pose), START)).toBeLessThan(3);
    expect(dist(pose(B(0).pose), pose(infectAt(0).victims[0].pose))).toBeGreaterThan(1.2);
    expect(dist(pose(B(CATCH_S - EPS).pose), SPOTS[1])).toBeLessThan(1e-3);
    expect(B(CATCH_S)).toMatchObject({ phase: 'held', k: 0 });
    expect(pose(B(CATCH_S).pose)).toMatchObject({ x: SPOTS[1].x, z: SPOTS[1].z, clip: 'idle' });
    expect(B(CATCH_S + BITE_S * 0.25).k).toBeCloseTo(0.25, 9);
    expect(B(BITE_END - EPS).phase).toBe('held');
    expect(B(BITE_END)).toMatchObject({ phase: 'fall', k: 1 });
    expect(pose(B(BITE_END).pose)).toMatchObject({ clip: 'fall', once: true });
    expect(B(BITE_END + FALL_S)).toMatchObject({ phase: 'lie' });
    expect(pose(B(BITE_END + FALL_S).pose).clip).toBe('lie');
    expect(B(LIE_END)).toMatchObject({ phase: 'rise' });
    expect(pose(B(LIE_END).pose)).toMatchObject({ clip: 'stand', once: true });
    expect(B(TURN_S)).toMatchObject({ phase: 'turned', fate: 'turned', pose: null });
  });

  it('the bite is at his neck', () => {
    const b = infectAt(8).victims[1].bite;
    expect(b.h).toBeGreaterThan(1.2);
    expect(dist(b, SPOTS[1])).toBeLessThan(0.5);
  });
});

describe('the three biters', () => {
  it('one runs A down from behind and crouches over him biting', () => {
    const run = Math.atan2(SPOTS[0].z - START.z, SPOTS[0].x - START.x);
    const along = (p: { x: number; z: number }) => (p.x - START.x) * Math.cos(run) + (p.z - START.z) * Math.sin(run);
    let gap = Infinity;
    for (let t = 0; t < CATCH_S - 0.3; t += 0.2) {
      const s = infectAt(t);
      const g = along(pose(s.victims[0].pose)) - along(pose(s.biters[0].pose));
      // Behind him all the way, and gaining.
      expect(g).toBeGreaterThan(0);
      expect(g).toBeLessThan(gap);
      gap = g;
      expect(pose(s.biters[0].pose).clip).toBe('run');
      expect(s.biters[0]).toMatchObject({ victim: 0, out: null });
    }
    // The tackle: it has him by the back as he goes down, and comes round to his side.
    const tackle = pose(infectAt(CATCH_S).biters[0].pose);
    expect(tackle.clip).toBe('grab');
    expect(dist(tackle, SPOTS[0])).toBeLessThan(0.6);
    expect(pose(infectAt(CATCH_S + FALL_S - EPS).biters[0].pose).clip).toBe('grab');
    // Then crouched over him, biting, facing the bite.
    const b = pose(infectAt(CATCH_S + FALL_S).biters[0].pose);
    expect(b.clip).toBe('bite');
    expect(dist(b, SPOTS[0])).toBeGreaterThan(0.4);
    expect(dist(b, SPOTS[0])).toBeLessThan(1.1);
    const bite = infectAt(CATCH_S).victims[0].bite;
    expect(Math.cos(b.yaw - Math.atan2(bite.z - b.z, bite.x - b.x))).toBeGreaterThan(0.95);
    expect(pose(infectAt(BITE_END - EPS).biters[0].pose)).toEqual(b);
  });

  it('two wait ahead of B, step in as he comes, and hold him between them, one on each side', () => {
    const s0 = infectAt(1);
    for (const i of [1, 2]) {
      expect(s0.biters[i]).toMatchObject({ victim: 1, out: null });
      expect(pose(s0.biters[i].pose).clip).toBe('idle');
      expect(pose(infectAt(RUN_S - EPS).biters[i].pose)).toEqual(pose(s0.biters[i].pose));
      expect(pose(infectAt(RUN_S + 0.5).biters[i].pose).clip).toBe('walk');
      // (Not standing in the pond.)
      expect(dist(pose(s0.biters[i].pose), POND)).toBeGreaterThan(5);
    }
    const s = infectAt(CATCH_S + 1);
    const p1 = pose(s.biters[1].pose), p2 = pose(s.biters[2].pose);
    for (const p of [p1, p2]) {
      expect(p.clip).toBe('grab');
      expect(dist(p, SPOTS[1])).toBeGreaterThan(0.4);
      expect(dist(p, SPOTS[1])).toBeLessThan(1);
      expect(Math.cos(p.yaw - Math.atan2(SPOTS[1].z - p.z, SPOTS[1].x - p.x))).toBeGreaterThan(0.95);
    }
    // Either side of him.
    expect((p1.x - SPOTS[1].x) * (p2.x - SPOTS[1].x) + (p1.z - SPOTS[1].z) * (p2.z - SPOTS[1].z)).toBeLessThan(0);
  });

  it('once the bite is done they are let go to their own minds', () => {
    for (const b of infectAt(BITE_END).biters) expect(b).toMatchObject({ pose: null, out: null });
    for (const b of infectAt(BITE_END - EPS).biters) expect(b.pose).not.toBeNull();
  });
});

describe('rescue: a victim all of whose biters are gone before the overwrite is 0.65 of the way is saved', () => {
  it('A\'s biter killed in time: the overwrite recedes to nothing over 2 s, then he is saved, gets up, thanks, and runs off', () => {
    const inputs = [biterDown(0, 9)];
    const A = (t: number) => infectAt(t, inputs).victims[0];
    expect(A(9 - EPS)).toMatchObject({ phase: 'bitten', fate: 'open' });
    expect(A(9).k).toBeCloseTo((9 - CATCH_S) / BITE_S, 9);
    expect(A(9)).toMatchObject({ phase: 'freed', fate: 'open' });
    expect(pose(A(9).pose).clip).toBe('lie');
    expect(A(10).k).toBeCloseTo(((9 - CATCH_S) / BITE_S) / 2, 9);
    expect(A(11 - EPS).fate).toBe('open');
    expect(A(11)).toMatchObject({ phase: 'thanks', k: 0, fate: 'saved' });
    expect(pose(A(11).pose)).toMatchObject({ clip: 'stand', once: true, x: SPOTS[0].x, z: SPOTS[0].z });
    expect(pose(A(11 + RISE_S).pose).clip).toBe('idle');
    const leave = 11 + RISE_S + THANKS_S;
    expect(A(leave - EPS).phase).toBe('thanks');
    expect(A(leave)).toMatchObject({ phase: 'leave', k: 0 });
    expect(pose(A(leave + LEAVE_S / 2).pose).clip).toBe('run');
    expect(pose(A(leave + LEAVE_S / 2).pose).x).toBeCloseTo((START.x + SPOTS[0].x) / 2, 6);
    // (Running back the way he came, facing it.)
    expect(Math.cos(pose(A(leave + 1).pose).yaw - Math.atan2(START.z - SPOTS[0].z, START.x - SPOTS[0].x))).toBeCloseTo(1, 6);
    expect(A(leave + LEAVE_S)).toMatchObject({ phase: 'gone', pose: null, fate: 'saved' });
    // The scene runs until he is gone; the other victim still turns.
    expect(infectEnd(inputs)).toBeCloseTo(leave + LEAVE_S, 9);
    expect(infectAt(leave + LEAVE_S - EPS, inputs).done).toBe(false);
    expect(infectAt(leave + LEAVE_S, inputs).done).toBe(true);
    expect(infectAt(TURN_S, inputs).victims[1]).toMatchObject({ phase: 'turned', fate: 'turned' });
    // The dead biter is out from that moment; the others bite on.
    expect(infectAt(9 - EPS, inputs).biters[0]).toMatchObject({ out: null });
    expect(infectAt(9, inputs).biters[0]).toMatchObject({ out: 'down', pose: null });
    expect(pose(infectAt(9, inputs).biters[1].pose).clip).toBe('grab');
  });

  it('too late (0.65 or more): he turns all the same, the overwrite going on to 1 by itself', () => {
    const late = CATCH_S + BITE_S * SAVE_K;
    for (const t of [late, late + 0.4, BITE_END - 0.1]) {
      const inputs = [biterDown(0, t)];
      const A = (at: number) => infectAt(at, inputs).victims[0];
      expect(A(t + 1).k).toBeGreaterThan(A(t).k - 1e-9);
      expect(A(BITE_END).k).toBe(1);
      expect(A(t + 0.1).phase).toBe('lie');
      expect(pose(A(t + 0.1).pose).clip).toBe('lie');
      expect(A(TURN_S)).toMatchObject({ phase: 'turned', fate: 'turned' });
      expect(play(inputs).filter((o) => o.kind === 'saved')).toHaveLength(0);
      expect(infectEnd(inputs)).toBeCloseTo(TURN_S, 9);
    }
    // Just in time, a breath before:
    expect(infectAt(40, [biterDown(0, late - 0.01)]).victims[0].fate).toBe('saved');
  });

  it('B needs both his holders gone', () => {
    const one = [biterDown(1, 7)];
    expect(infectAt(8, one).victims[1]).toMatchObject({ phase: 'held', fate: 'open' });
    expect(infectAt(8, one).biters[1]).toMatchObject({ out: 'down', pose: null });
    expect(pose(infectAt(8, one).biters[2].pose).clip).toBe('grab');
    expect(infectAt(TURN_S, one).victims[1].fate).toBe('turned');

    const both = [biterDown(1, 7), biterProvoked(2, 8)];
    const B = (t: number) => infectAt(t, both).victims[1];
    expect(B(8).k).toBeCloseTo((8 - CATCH_S) / BITE_S, 9);
    expect(B(8)).toMatchObject({ phase: 'freed' });
    expect(pose(B(8).pose).clip).toBe('idle');
    expect(B(9).k).toBeCloseTo(((8 - CATCH_S) / BITE_S) / 2, 9);
    expect(B(10)).toMatchObject({ phase: 'thanks', k: 0, fate: 'saved' });
    expect(pose(B(10).pose).clip).toBe('idle');
    expect(B(10 + THANKS_S)).toMatchObject({ phase: 'leave' });
    expect(B(10 + THANKS_S + LEAVE_S)).toMatchObject({ phase: 'gone', pose: null });

    // The second holder gone too late: nobody holds him up, he drops there and then, and still turns.
    const late = [biterDown(1, 7), biterDown(2, 11)];
    const L = (t: number) => infectAt(t, late).victims[1];
    expect(L(11 - EPS).phase).toBe('held');
    expect(L(11)).toMatchObject({ phase: 'fall' });
    expect(L(11 + FALL_S)).toMatchObject({ phase: 'lie' });
    expect(L(12).k).toBeCloseTo((12 - CATCH_S) / BITE_S, 9);
    expect(L(TURN_S).fate).toBe('turned');
  });

  it('the overwrite is exactly gone at the saved event and exactly whole at the bite\'s end, whatever the times', () => {
    for (const t of [5.3, 6.117, 7.016, 8.3333, 9.999, 10.39]) {
      const inputs = [biterProvoked(0, t), biterDown(1, t), biterDown(2, t)];
      for (const v of infectAt(t + RECEDE_S, inputs).victims) expect(v).toMatchObject({ k: 0, fate: 'saved' });
      const [saved] = infectOutputs(t, t + RECEDE_S, inputs).filter((o) => o.kind === 'saved');
      expect(infectAt(saved.t, inputs).victims[saved.victim].k).toBe(0);
    }
    for (const v of infectAt(BITE_END).victims) expect(v.k).toBe(1);
  });

  it('a provoked biter (hit, it turns on the player) leaves the scene like a dead one', () => {
    const inputs = [biterProvoked(0, 7)];
    expect(infectAt(7, inputs).biters[0]).toMatchObject({ out: 'provoked', pose: null });
    expect(infectAt(6.9, inputs).biters[0]).toMatchObject({ out: null });
    expect(infectAt(40, inputs).victims[0].fate).toBe('saved');
  });

  it('a biter stopped before it ever caught him: he runs on to his spot unharmed, and is saved', () => {
    const inputs = [biterDown(0, 2)];
    const A = (t: number) => infectAt(t, inputs).victims[0];
    expect(pose(A(3).pose).clip).toBe('run');
    expect(A(CATCH_S)).toMatchObject({ k: 0, fate: 'saved' });
    expect(pose(A(CATCH_S).pose)).toMatchObject({ clip: 'idle', x: SPOTS[0].x, z: SPOTS[0].z });
    expect(A(CATCH_S + THANKS_S)).toMatchObject({ phase: 'leave' });
    expect(infectAt(2, inputs).biters[0].pose).toBeNull();
    // No bite, no spill.
    expect(play(inputs).filter((o) => o.kind === 'spill' && o.victim === 0)).toHaveLength(0);
    const saved = play(inputs).filter((o) => o.kind === 'saved');
    expect(saved).toHaveLength(1);
    expect(saved[0].t).toBeCloseTo(2 + RECEDE_S, 9);
  });

  it('only the first word on a biter counts, and none once the bite is over or about nobody', () => {
    const base = infectAt(12, [biterDown(0, 9)]);
    expect(infectAt(12, [biterDown(0, 9), biterProvoked(0, 9.5), biterDown(0, 11)])).toEqual(base);
    expect(infectAt(30, [biterDown(0, BITE_END + 1), biterDown(7, 6), biterDown(-1, 6), biterDown(1.5, 6)])).toEqual(infectAt(30));
    expect(infectAt(30, [biterDown(0, BITE_END + 1)]).biters[0].out).toBeNull();
  });
});

describe('what the scene puts out', () => {
  it('turned: once for each victim, with his body and where he stands', () => {
    const out = play([]);
    const turned = out.filter((o) => o.kind === 'turned');
    expect(turned).toHaveLength(2);
    expect(turned[0]).toEqual({ kind: 'turned', t: TURN_S, victim: 0, body: VICTIM_BODIES[0], x: SPOTS[0].x, z: SPOTS[0].z, yaw: Math.atan2(SPOTS[0].z - START.z, SPOTS[0].x - START.x) });
    expect(turned[1]).toMatchObject({ victim: 1, body: VICTIM_BODIES[1], x: SPOTS[1].x, z: SPOTS[1].z });
    expect(out.filter((o) => o.kind === 'saved')).toHaveLength(0);
    // The driver's own bodies:
    const mine = infectOutputs(TURN_S - 0.1, TURN_S, [], ['knight', 'maid']).filter((o) => o.kind === 'turned');
    expect(mine.map((o) => o.kind === 'turned' && o.body)).toEqual(['knight', 'maid']);
  });

  it('saved: once, when the overwrite has gone, and that victim is never turned', () => {
    const inputs = [biterDown(0, 9), biterDown(1, 6), biterProvoked(2, 6.5)];
    const out = play(inputs);
    const saved = out.filter((o) => o.kind === 'saved');
    expect(saved).toHaveLength(2);
    expect(saved.map((o) => o.victim).sort()).toEqual([0, 1]);
    const a = saved.find((o) => o.victim === 0)!;
    expect(a).toEqual({ kind: 'saved', t: 9 + RECEDE_S, victim: 0, body: VICTIM_BODIES[0], x: SPOTS[0].x, z: SPOTS[0].z });
    expect(saved.find((o) => o.victim === 1)!.t).toBeCloseTo(6.5 + RECEDE_S, 9);
    expect(out.filter((o) => o.kind === 'turned')).toHaveLength(0);
    // In the order it happens.
    for (let i = 1; i < out.length; i++) expect(out[i].t).toBeGreaterThanOrEqual(out[i - 1].t);
  });

  it('a window takes what happens after its start up to its end: nothing twice, nothing lost, nothing from before a late guest joined', () => {
    expect(infectOutputs(TURN_S - 0.01, TURN_S, []).filter((o) => o.kind === 'turned')).toHaveLength(2);
    expect(infectOutputs(TURN_S, TURN_S + 0.01, []).filter((o) => o.kind === 'turned')).toHaveLength(0);
    expect(play([], 40, 1 / 30, 19).filter((o) => o.kind === 'turned')).toHaveLength(0);
    expect(play([], 40, 0.137)).toEqual(infectOutputs(-1, 40, []));
    expect(infectOutputs(30, 31, [])).toHaveLength(0);
    // (An idle frame hands back the same empty list: nothing built.)
    expect(infectOutputs(30, 31, [])).toBe(infectOutputs(31, 32, []));
  });

  it('the spill: a spurt every half second from each victim\'s bite while he is bitten', () => {
    const spurts = play([]).filter((o) => o.kind === 'spill');
    const per = BITE_S / SPILL_BURST.every;
    expect(spurts).toHaveLength(per * 2);
    for (const v of [0, 1] as const) {
      const mine = spurts.filter((o) => o.victim === v);
      expect(mine).toHaveLength(per);
      expect(mine[0].t).toBeCloseTo(CATCH_S, 9);
      expect(mine[per - 1].t).toBeCloseTo(BITE_END - SPILL_BURST.every, 9);
      const bite = infectAt(8).victims[v].bite;
      for (const o of mine) expect(o).toMatchObject({ n: SPILL_BURST.n, x: bite.x, z: bite.z, h: bite.h });
    }
    // None before the catch, none after the bite.
    expect(infectOutputs(-1, CATCH_S - EPS, [])).toHaveLength(0);
    expect(infectOutputs(BITE_END - EPS, TURN_S - EPS, [])).toHaveLength(0);
  });

  it('the spurts stop the moment a victim\'s last biter is gone', () => {
    const spurts = play([biterDown(0, 9), biterDown(1, 7)]).filter((o) => o.kind === 'spill');
    const a = spurts.filter((o) => o.victim === 0), b = spurts.filter((o) => o.victim === 1);
    expect(Math.max(...a.map((o) => o.t))).toBeLessThan(9);
    expect(a).toHaveLength(Math.ceil((9 - CATCH_S) / SPILL_BURST.every));
    // (B still has one holder: his go on.)
    expect(b).toHaveLength(BITE_S / SPILL_BURST.every);
  });
});

describe('poses', () => {
  const stories: Array<[string, InfectInput[]]> = [
    ['nobody helps', []],
    ['A saved on the ground', [biterDown(0, 9)]],
    ['A saved while still falling', [biterProvoked(0, CATCH_S + 0.2)]],
    ['A saved before the tackle', [biterDown(0, 2)]],
    ['B saved', [biterDown(1, 6), biterProvoked(2, 9.5)]],
    ['B dropped too late', [biterDown(1, 7), biterDown(2, 11)]],
    ['everyone saved at once', [biterDown(0, 5.3), biterDown(1, 5.3), biterDown(2, 5.3)]],
  ];

  it('are continuous: nobody is moved further than a fast run covers in a step', () => {
    const dt = 1 / 30, fast = 6.5;
    for (const [name, inputs] of stories) {
      let prev = infectAt(0, inputs);
      for (let t = dt; t < infectEnd(inputs) + 2; t += dt) {
        const now = infectAt(t, inputs);
        const pairs: Array<[Pose | null, Pose | null]> = [...now.victims.map((v, i): [Pose | null, Pose | null] => [prev.victims[i].pose, v.pose]), ...now.biters.map((b, i): [Pose | null, Pose | null] => [prev.biters[i].pose, b.pose])];
        for (const [a, b] of pairs) if (a && b) expect(dist(a, b), `${name} at ${t.toFixed(2)}`).toBeLessThanOrEqual(fast * dt + 1e-9);
        prev = now;
      }
    }
  });

  it('use only the clips the scene has, with real numbers, and the overwrite stays within 0..1', () => {
    expect([...INFECT_CLIPS].sort()).toEqual(['bite', 'fall', 'grab', 'idle', 'lie', 'run', 'stand', 'walk']);
    for (const [, inputs] of stories) {
      for (let t = 0; t < infectEnd(inputs) + 1; t += 0.11) {
        const s = infectAt(t, inputs);
        for (const p of [...s.victims.map((v) => v.pose), ...s.biters.map((b) => b.pose)]) {
          if (!p) continue;
          expect(INFECT_CLIPS).toContain(p.clip);
          expect(Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.yaw)).toBe(true);
          // (One-shots: the fall and the getting up. Everything else loops.)
          expect(!!p.once).toBe(p.clip === 'fall' || p.clip === 'stand');
        }
        for (const v of s.victims) { expect(v.k).toBeGreaterThanOrEqual(0); expect(v.k).toBeLessThanOrEqual(1); }
      }
    }
  });

  it('once a victim is no longer posed he never is again (the driver has taken him away)', () => {
    for (const [, inputs] of stories) {
      const gone = [false, false];
      for (let t = 0; t < infectEnd(inputs) + 5; t += 0.05) {
        infectAt(t, inputs).victims.forEach((v, i) => { if (gone[i]) expect(v.pose).toBeNull(); if (!v.pose) gone[i] = true; });
      }
      expect(gone).toEqual([true, true]);
    }
  });
});

describe('when the next scene comes', () => {
  it('75 to 110 seconds on', () => {
    expect(nextAt(1000, () => 0)).toBe(1075);
    expect(nextAt(1000, () => 1)).toBe(1110);
    expect(nextAt(1000, () => 0.5)).toBeCloseTo(1092.5, 9);
    for (let i = 0; i < 200; i++) { const t = nextAt(40); expect(t).toBeGreaterThanOrEqual(40 + INFECT_EVERY[0]); expect(t).toBeLessThanOrEqual(40 + INFECT_EVERY[1]); }
    // (A random source out of range cannot push it out of range.)
    expect(nextAt(0, () => -3)).toBe(75);
    expect(nextAt(0, () => 9)).toBe(110);
  });

  it('only while a player is within 45 m of the pond', () => {
    expect(infectNear(POND.x, POND.z)).toBe(true);
    expect(infectNear(POND.x + 44.9, POND.z)).toBe(true);
    expect(infectNear(POND.x + 32, POND.z + 32)).toBe(false);
    expect(infectNear(0, 0)).toBe(false);
    // (The whole scene is inside that ring.)
    expect(infectNear(START.x, START.z)).toBe(true);
  });

  it('the reward: 25 coins the first time, 8 after', () => {
    expect(saveCoins(0)).toBe(25);
    expect(saveCoins(1)).toBe(8);
    expect(saveCoins(12)).toBe(8);
  });
});

// The review of 2026-12-27: the text world drained of its colour while the scene ran wherever the hero was, and it
// runs on once begun: at the falls, fifty metres off and out of its sight, the Gorge went grey for half a minute.
describe('the scene drains the world only for one who can see it', () => {
  it('within the reach it plays for, yes; beyond it, or with no scene running, no', () => {
    expect(infectSeen(true, { x: POND.x + 10, z: POND.z - 15 })).toBe(true);
    expect(infectSeen(true, { x: POND.x, z: POND.z - INFECT_NEAR + 0.5 })).toBe(true);
    expect(infectSeen(true, { x: POND.x, z: POND.z - INFECT_NEAR - 0.5 })).toBe(false);
    // (The falls at the Gorge's gate.)
    expect(infectSeen(true, { x: -1004, z: 2985 })).toBe(false);
    expect(infectSeen(false, POND)).toBe(false);
  });
});
