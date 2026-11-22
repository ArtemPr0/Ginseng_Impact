import { describe, expect, it } from 'vitest';
import { BLEED_OUT, COUNTDOWN, Match, ROUND_BREAK, ROUND_TIME, ROUNDS, STORM_CLOSE, STORM_MIN } from './Match';

const run = (m: Match, s: number) => { for (let t = 0; t < s; t += 0.05) m.update(0.05); };

describe('a free-for-all match in rounds, one life each (playtest 2026-11-20)', () => {
  it('counts down, then fights; nobody can be hurt before FIGHT', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1, 2], teams: {} });
    expect(m.s.phase).toBe('countdown');
    expect(m.canHurt(0, 1)).toBe(false);
    run(m, COUNTDOWN + 0.1);
    expect(m.s.phase).toBe('live');
    expect(m.canHurt(0, 1)).toBe(true);
    expect(m.canHurt(1, 1)).toBe(false);
  });

  it('the dead stay out for the round (no respawn): they watch', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1, 2], teams: {} });
    run(m, COUNTDOWN + 0.1);
    const back: number[] = [];
    m.onRespawn = (slot) => back.push(slot);
    m.kill(1, 0, 'fireball');
    expect(m.s.p[0].kills).toBe(1);
    expect(m.s.p[1].deaths).toBe(1);
    expect(m.s.p[1].alive).toBe(false);
    run(m, 10);
    expect(back).toEqual([]);
    expect(m.s.p[1].alive).toBe(false);
    expect(m.canHurt(0, 1)).toBe(false);
    expect(m.s.phase).toBe('live');
  });

  it('the last one standing takes the round; first to ROUNDS wins; everyone is back each round', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1, 2], teams: {} });
    expect(m.s.roundsToWin).toBe(ROUNDS);
    for (let r = 0; r < ROUNDS; r++) {
      run(m, COUNTDOWN + 0.1);
      const back: number[] = [];
      m.onRespawn = (slot) => back.push(slot);
      m.kill(1, 0, 'x');
      m.kill(2, 0, 'x');
      expect(m.s.lastRound).toBe(0);
      expect(m.s.p[0].score).toBe(r + 1);
      if (r < ROUNDS - 1) {
        expect(m.s.phase).toBe('round-over');
        run(m, ROUND_BREAK + 0.1);
        expect(back.sort()).toEqual([0, 1, 2]);
        expect(Object.values(m.s.p).every((p) => p.alive)).toBe(true);
      }
    }
    expect(m.s.phase).toBe('over');
    expect(m.s.winner).toEqual([0]);
  });

  it('a death to the world (the storm, a fall) still ends that life', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1], teams: {} });
    run(m, COUNTDOWN + 0.1);
    m.kill(0, -1, 'storm');
    expect(m.s.p[0].deaths).toBe(1);
    expect(m.s.lastRound).toBe(1);
  });

  it('when the round runs out the one with the most health left takes it', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1, 2], teams: {} });
    run(m, COUNTDOWN + 0.1);
    m.setHp(0, 0.3); m.setHp(1, 0.8); m.setHp(2, 0.5);
    run(m, ROUND_TIME + 0.1);
    expect(m.s.lastRound).toBe(1);
  });

  it('the storm closes in late in a round: full size first, the last ring by the end', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1], teams: {} });
    run(m, COUNTDOWN + 0.1);
    expect(m.stormR(20)).toBe(20);
    run(m, STORM_CLOSE + 0.5);
    expect(m.stormR(20)).toBeLessThan(20);
    run(m, ROUND_TIME - STORM_CLOSE - 1);
    expect(m.stormR(20)).toBeCloseTo(STORM_MIN, 0);
  });

  it('spawns where the enemies are farthest away', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1], teams: {} });
    const spawns = [{ x: 0, z: 0 }, { x: 50, z: 0 }, { x: 25, z: 25 }];
    const at = m.spawnFor(1, spawns, new Map([[0, { x: 2, z: 1 }]]));
    expect(at).toEqual({ x: 50, z: 0 });
  });

  it('a late joiner watches until the next round', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1], teams: {} });
    run(m, COUNTDOWN + 1);
    m.join(2);
    expect(m.s.p[2].spectator).toBe(true);
    expect(m.s.p[2].alive).toBe(false);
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
    const m = new Match({ mode: 'ffa', slots: [0, 1, 2], teams: {}, roundsToWin: 1 });
    run(m, COUNTDOWN + 0.1);
    m.damage(0, 1, 300, { fire: true });
    m.damage(2, 1, 500);
    m.stat(2, 'houses', 3);
    m.stat(1, 'longestThrow', 41);
    m.kill(1, 0, 'x');
    m.kill(2, 0, 'x');
    expect(m.s.phase).toBe('over');
    const pod = m.podium();
    expect(pod.order[0]).toBe(0);
    const by = (id: string) => pod.awards.find((a) => a.id === id)?.slot;
    expect(by('damage')).toBe(2);
    expect(by('homewrecker')).toBe(2);
    expect(by('airmail')).toBe(1);
    expect(by('pyro')).toBe(0);
    expect(by('participation')).toBeDefined();
  });

  it('round-trips through a snapshot (the host sends it whole)', () => {
    const m = new Match({ mode: 'duo', slots: [0, 1], teams: { 0: 0, 1: 1 } });
    run(m, COUNTDOWN + 0.1);
    m.kill(1, 0, 'x');
    const copy = Match.from(JSON.parse(JSON.stringify(m.s)));
    expect(copy.s).toEqual(m.s);
  });
});

describe('a shutdown is worth a bonus point (review 2026-11-22: the bounty paid nothing)', () => {
  it('the bonus point ranks right after round wins, before kills', () => {
    const m = new Match({ mode: 'ffa', slots: [0, 1], teams: {} });
    m.stat(0, 'bonus', 1);
    m.s.p[1].kills = 3;
    expect(m.s.p[0].bonus).toBe(1);
    expect(m.podium().order[0]).toBe(0);
  });
});

describe('a side emptied during the countdown (review 2026-11-22: the round ran its full 90 s)', () => {
  it('ends the round as soon as it goes live, for the side still standing', () => {
    const m = new Match({ mode: 'duo', slots: [0, 1, 2], teams: { 0: 0, 1: 1, 2: 0 } });
    expect(m.s.phase).toBe('countdown');
    m.leave(1);
    run(m, COUNTDOWN + 0.2);
    expect(m.s.phase).not.toBe('live');
    expect(m.s.lastRound).toBe(0);
  });
});
