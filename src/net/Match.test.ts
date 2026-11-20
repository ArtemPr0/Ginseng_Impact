import { describe, expect, it } from 'vitest';
import { COUNTDOWN, Match, RESPAWN, ROUND_BREAK, SHIELD, BLEED_OUT } from './Match';

const run = (m: Match, s: number) => { for (let t = 0; t < s; t += 0.05) m.update(0.05); };

describe('a free-for-all match', () => {
  it('counts down, then fights; nobody can be hurt before FIGHT', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1, 2], teams: {} });
    expect(m.s.phase).toBe('countdown');
    expect(m.canHurt(0, 1)).toBe(false);
    run(m, COUNTDOWN + 0.1);
    expect(m.s.phase).toBe('live');
    expect(m.canHurt(0, 1)).toBe(true);
    expect(m.canHurt(1, 1)).toBe(false);
  });

  it('a kill scores, the dead respawn after a few seconds behind a short shield', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1], teams: {} });
    run(m, COUNTDOWN + 0.1);
    m.kill(1, 0, 'fireball');
    expect(m.s.p[0].kills).toBe(1);
    expect(m.s.p[0].score).toBe(1);
    expect(m.s.p[1].deaths).toBe(1);
    expect(m.s.p[1].alive).toBe(false);
    expect(m.canHurt(0, 1)).toBe(false);
    const respawned: number[] = [];
    m.onRespawn = (slot) => respawned.push(slot);
    run(m, RESPAWN + 0.1);
    expect(respawned).toEqual([1]);
    expect(m.s.p[1].alive).toBe(true);
    expect(m.canHurt(0, 1)).toBe(false);
    run(m, SHIELD + 0.1);
    expect(m.canHurt(0, 1)).toBe(true);
  });

  it('is won at the kill goal, or by the most kills when time runs out', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1], teams: {}, killGoal: 3 });
    run(m, COUNTDOWN + 0.1);
    for (let i = 0; i < 3; i++) { m.kill(1, 0, 'x'); run(m, RESPAWN + SHIELD + 0.2); }
    expect(m.s.phase).toBe('over');
    expect(m.s.winner).toEqual([0]);

    const t = new Match({ mode: 'ffa', slots: [0, 1, 2], teams: {}, timeLimit: 10 });
    run(t, COUNTDOWN + 0.1);
    t.kill(0, 2, 'x');
    run(t, 10.1);
    expect(t.s.phase).toBe('over');
    expect(t.s.winner).toEqual([2]);
  });

  it('a suicide (the storm, a fall) costs a point instead of giving one', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1], teams: {} });
    run(m, COUNTDOWN + 0.1);
    m.kill(0, -1, 'storm');
    expect(m.s.p[0].score).toBe(-1);
    expect(m.s.p[0].deaths).toBe(1);
  });

  it('respawns where the enemies are farthest away', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1], teams: {} });
    const spawns = [{ x: 0, z: 0 }, { x: 50, z: 0 }, { x: 25, z: 25 }];
    const at = m.spawnFor(1, spawns, new Map([[0, { x: 2, z: 1 }]]));
    expect(at).toEqual({ x: 50, z: 0 });
  });

  it('a late joiner fights straight away', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1], teams: {} });
    run(m, COUNTDOWN + 1);
    m.join(2);
    expect(m.s.p[2].alive).toBe(true);
    expect(m.s.p[2].spectator).toBe(false);
  });
});

describe('a 2v2 match in rounds', () => {
  const duo = () => new Match({ mode: 'duo', slots: [0, 1, 2, 3], teams: { 0: 0, 1: 1, 2: 0, 3: 1 }, roundsToWin: 2 });

  it('never lets teammates hurt each other', () => {
    const m = duo();
    run(m, COUNTDOWN + 0.1);
    expect(m.canHurt(0, 2)).toBe(false);
    expect(m.canHurt(0, 1)).toBe(true);
  });

  it('a downed player can be revived by a teammate before bleeding out; otherwise stays out until the round ends', () => {
    const m = duo();
    run(m, COUNTDOWN + 0.1);
    m.kill(1, 0, 'x');
    expect(m.s.p[1].down).toBe(true);
    expect(m.canRevive(3, 1)).toBe(true);
    expect(m.canRevive(0, 1)).toBe(false);
    m.revive(1, 3);
    expect(m.s.p[1].alive).toBe(true);
    expect(m.s.p[1].down).toBe(false);
    m.kill(1, 0, 'x');
    run(m, BLEED_OUT + 0.1);
    expect(m.s.p[1].down).toBe(false);
    expect(m.s.p[1].alive).toBe(false);
    expect(m.canRevive(3, 1)).toBe(false);
  });

  it('the last team standing takes the round; first to the round goal wins; everyone is back for each round', () => {
    const m = duo();
    run(m, COUNTDOWN + 0.1);
    m.kill(1, 0, 'x');
    m.kill(3, 2, 'x');
    expect(m.s.phase).toBe('round-over');
    expect(m.s.roundWins).toEqual([1, 0]);
    const reset: number[] = [];
    m.onRespawn = (slot) => reset.push(slot);
    run(m, ROUND_BREAK + 0.1);
    expect(m.s.phase).toBe('countdown');
    expect(reset.sort()).toEqual([0, 1, 2, 3]);
    expect(Object.values(m.s.p).every((p) => p.alive)).toBe(true);
    run(m, COUNTDOWN + 0.1);
    m.kill(1, 2, 'x');
    m.kill(3, 0, 'x');
    expect(m.s.phase).toBe('over');
    expect(m.s.winner).toEqual([0, 2]);
  });

  it('a late joiner watches until the next round', () => {
    const m = new Match({ mode: 'duo', slots: [0, 1], teams: { 0: 0, 1: 1 } });
    run(m, COUNTDOWN + 0.1);
    m.join(2, 0);
    expect(m.s.p[2].spectator).toBe(true);
    expect(m.s.p[2].alive).toBe(false);
    m.kill(1, 0, 'x');
    run(m, BLEED_OUT + ROUND_BREAK + 0.2);
    expect(m.s.p[2].spectator).toBe(false);
    expect(m.s.p[2].alive).toBe(true);
  });

  it('a player who leaves no longer holds the round open', () => {
    const m = duo();
    run(m, COUNTDOWN + 0.1);
    m.leave(3);
    m.kill(1, 0, 'x');
    expect(m.s.phase).toBe('round-over');
  });
});

describe('the match ledger and awards', () => {
  it('ranks the podium and hands out funny awards from what happened', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1, 2], teams: {}, killGoal: 2 });
    run(m, COUNTDOWN + 0.1);
    m.damage(0, 1, 300, { fire: true });
    m.damage(2, 1, 500);
    m.stat(2, 'houses', 3);
    m.stat(1, 'longestThrow', 41);
    m.kill(1, 0, 'x');
    run(m, RESPAWN + SHIELD + 0.2);
    m.kill(1, 0, 'x');
    expect(m.s.phase).toBe('over');
    const pod = m.podium();
    expect(pod.order[0]).toBe(0);
    const by = (id: string) => pod.awards.find((a) => a.id === id)?.slot;
    expect(by('damage')).toBe(2);
    expect(by('homewrecker')).toBe(2);
    expect(by('airmail')).toBe(1);
    expect(by('pyro')).toBe(0);
    expect(by('participation')).toBe(1);
  });

  it('round-trips through a snapshot (the host sends it whole)', () => {
    const m = new Match({ mode: 'duo', slots: [0, 1], teams: { 0: 0, 1: 1 } });
    run(m, COUNTDOWN + 0.1);
    m.kill(1, 0, 'x');
    const copy = Match.from(JSON.parse(JSON.stringify(m.s)));
    expect(copy.s).toEqual(m.s);
  });
});
