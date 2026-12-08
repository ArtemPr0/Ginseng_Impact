import { describe, expect, it } from 'vitest';
import { MODELS } from './models';
import { matchClip } from '../models/ModelRig';
import { attackClips } from '../combat/Enemy';
import { MATRIX } from '../combat/MatrixDash';

/** The clips in public/models/dokkaebi.glb (Meshy presets, round 9 Df_JH2FhK_G). */
const DOKKAEBI = ['Running', 'Walking', 'Charged_Spell_Cast', 'Combat_Stance', 'Hit_Reaction', 'Right_Hand_Sword_Slash', 'Sword_Judgment', 'Sword_Shout', 'dying_backwards'];
const TRAVELLER = ['Running', 'Walking', 'Idle_03'];

const resolve = (id: string, names: string[], keys: string[]) => {
  for (const k of keys) { const hit = matchClip(MODELS[id].clips?.[k as never] ?? k, names); if (hit) return hit; }
  return null;
};

describe('the Glyph Gorge bodies play their own clips', () => {
  it('the dokkaebi swings his sword, casts Matrix vision, stands guard, flinches and falls', () => {
    expect(resolve('dokkaebi', DOKKAEBI, attackClips('sweep'))).toMatch(/sword/i);
    expect(resolve('dokkaebi', DOKKAEBI, ['attack'])).toBe('Right_Hand_Sword_Slash');
    expect(resolve('dokkaebi', DOKKAEBI, attackClips('matrix'))).toBe('Charged_Spell_Cast');
    expect(resolve('dokkaebi', DOKKAEBI, ['idle'])).toBe('Combat_Stance');
    expect(resolve('dokkaebi', DOKKAEBI, ['roar'])).toBe('Sword_Shout');
    expect(resolve('dokkaebi', DOKKAEBI, ['hit'])).toBe('Hit_Reaction');
    expect(resolve('dokkaebi', DOKKAEBI, ['death'])).toBe('dying_backwards');
  });

  it('each Matrix dash lands with a sword cut, not the held cast', () => {
    expect(resolve('dokkaebi', DOKKAEBI, [MATRIX.swing])).toBe('Right_Hand_Sword_Slash');
  });

  it('the traveller idles', () => {
    expect(resolve('straw-hat-traveller', TRAVELLER, ['idle'])).toBe('Idle_03');
  });
});
