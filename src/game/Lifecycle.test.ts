import { describe, expect, it } from 'vitest';
import { afterHeroSwitch, afterRestore } from './Lifecycle';
import { Quests } from './Quests';
import { SpellBuffer } from '../combat/Aim';

function parts(stages: Record<string, string>) {
  const log: string[] = [];
  const quests = new Quests();
  quests.restore(stages);
  return {
    log,
    p: {
      quests,
      adventures: { restored: () => { log.push('adventures'); } },
      ending: { restore: (ended: boolean) => { log.push(`ending:${ended}`); } },
    },
  };
}

describe('afterRestore (review G4 + G5, round 10)', () => {
  it('hands the loaded quests to Adventures (Croak stays in the sack) and tells the Ending whether it was seen', () => {
    const { p, log } = parts({ croak: 'bagged', silence: 'open' });
    afterRestore(p);
    expect(log).toEqual(['adventures', 'ending:false']);
  });

  it('a save from after the Hollow King keeps the ending\'s after-look', () => {
    const { p, log } = parts({ silence: 'ended' });
    afterRestore(p);
    expect(log).toContain('ending:true');
  });
});

describe('afterHeroSwitch (review N7, round 10)', () => {
  it('drops a spell the old hero buffered, so the new hero never casts it', () => {
    const buffer = new SpellBuffer();
    buffer.push(3);
    afterHeroSwitch({ spellBuffer: buffer });
    expect(buffer.peek(0.016)).toBeNull();
  });
});
