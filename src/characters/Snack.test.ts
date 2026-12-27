import { describe, expect, it } from 'vitest';
import { SNACK, snackPose, snackRest } from './Snack';

// The playtest of 2026-12-26, the third: "the archer should have the mushroom in his hand and eat it (instead of
// putting his hand in the bag)". He spent the snack's first second with his hand at the pouch on his hip, empty.
describe("Wren's snack: the mushroom is in his hand from the first, and he eats it", () => {
  it('is in his hand as soon as the hand moves, and stays in it until it is eaten', () => {
    expect(snackPose(0).shown).toBe(false);
    for (let t = 0.15; t < SNACK.gone; t += 0.05) expect(snackPose(t).shown, `at ${t.toFixed(2)} s`).toBe(true);
    expect(snackPose(SNACK.gone + 0.05).shown).toBe(false);
  });
  it('his hand never goes down to the pouch: it comes up before his chest, holds there a beat, then up to his mouth', () => {
    // (Body frame, metres: y up from his feet. His belt pouch is at 0.93.)
    expect(SNACK.held[1]).toBeGreaterThan(1.1);
    expect(SNACK.held[2]).toBeGreaterThan(0.18);
    expect(snackPose(SNACK.lift[0] - 0.05).up).toBe(0);
    expect(snackPose(SNACK.lift[1]).up).toBe(1);
    // The arm is all the way in the pose before the lift starts: he is seen holding it.
    expect(snackPose(SNACK.lift[0] - 0.2).w).toBe(1);
    let last = 0;
    for (let t = 0; t <= SNACK.lift[1] + 1e-9; t += 0.02) { const u = snackPose(t).up; expect(u).toBeGreaterThanOrEqual(last - 1e-9); last = u; }
  });
  it('bites it down at his mouth, chewing, and the arm lets go by the end', () => {
    expect(snackPose(SNACK.lift[1]).left).toBe(1);
    expect(snackPose(SNACK.gone - 0.02).left).toBeLessThan(0.5);
    let chewed = 0;
    for (let t = SNACK.chew[0]; t < SNACK.chew[1]; t += 0.02) chewed = Math.max(chewed, Math.abs(snackPose(t).chew));
    expect(chewed).toBeGreaterThan(0.8);
    expect(snackPose(SNACK.lift[0]).chew).toBe(0);
    expect(snackPose(SNACK.len).w).toBe(0);
    expect(snackPose(SNACK.len + 0.01).done).toBe(true);
    expect(snackPose(SNACK.len - 0.5).done).toBe(false);
  });
  // The review of 2026-12-27: the arm's hang came back by an older envelope (3.2 s, 0.55 s out) than the snack's
  // own (SNACK.len, 0.5 s out), so at its end the hang stood at 0.64 and the arm snapped down the frame after.
  it("his arm's hang takes back exactly what the snack lets go: whole again as the snack ends, no snap", () => {
    expect(snackRest(null)).toBe(1);
    for (let t = 0; t <= SNACK.len + 1e-9; t += 0.05) expect(snackRest(t) + snackPose(t).w).toBeCloseTo(1, 9);
    expect(snackRest(SNACK.len)).toBeCloseTo(1, 9);
    expect(snackRest(SNACK.len - 0.01)).toBeGreaterThan(0.97);
  });
});
