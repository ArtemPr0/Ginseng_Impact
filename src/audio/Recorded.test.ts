import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Audio } from './Audio';
import { CombatSfx } from './CombatSfx';
import type { SampleBank } from './SampleBank';

/**
 * The sound overhaul of 2026-11-19 ("all the other sounds that aren't music should be actual realistic sounds"):
 * every game sound plays a recorded CC0 take of its kind when the takes have loaded, and its synthesis only until
 * then (or with no files at all).
 */
const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {}, setValueCurveAtTime() {} });
const node = () => ({ connect: (n: unknown) => n, disconnect() {} });
let oscillators = 0;
class FakeContext {
  currentTime = 10;
  state = 'running';
  sampleRate = 48000;
  destination = {};
  listener = { positionX: param(), positionY: param(), positionZ: param(), forwardX: param(), forwardY: param(), forwardZ: param(), upX: param(), upY: param(), upZ: param() };
  resume() { return Promise.resolve(); }
  createGain() { return { ...node(), gain: param() }; }
  createDynamicsCompressor() { return { ...node(), threshold: param(), ratio: param() }; }
  createBiquadFilter() { return { ...node(), type: '', frequency: param(), Q: param() }; }
  createBuffer(_c: number, len: number) { const d = new Float32Array(len); return { duration: 1, getChannelData: () => d }; }
  createBufferSource() { return { ...node(), buffer: null, loop: false, playbackRate: param(), start() {}, stop() {}, onended: null }; }
  createOscillator() { oscillators++; return { ...node(), type: 'sine', frequency: param(), detune: param(), start() {}, stop() {} }; }
  createPanner() { return { ...node(), positionX: param(), positionY: param(), positionZ: param(), panningModel: '', distanceModel: '', refDistance: 1, maxDistance: 1, rolloffFactor: 1 }; }
  createStereoPanner() { return { ...node(), pan: param() }; }
  decodeAudioData() { return Promise.resolve({ duration: 1 }); }
}

/** An engine whose sample bank records what it was asked to play (and has every take loaded unless `loaded` is false). */
function engine(loaded = true) {
  const played: string[] = [];
  const looped: string[] = [];
  const a = new Audio();
  a.unlock();
  a.samples = {
    play: (cat: string) => { played.push(cat); return loaded; },
    loop: (cat: string) => { looped.push(cat); return loaded; },
    preload() {},
    urls: () => [],
  } as unknown as SampleBank;
  return { a, played, looped };
}

beforeEach(() => {
  oscillators = 0;
  vi.stubGlobal('window', { AudioContext: FakeContext, setTimeout: globalThis.setTimeout.bind(globalThis) });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('every sound has a recorded take', () => {
  const cases: Array<[string, (a: Audio) => void, string]> = [
    ['a death', (a) => a.kill(false), 'body-fall'],
    ['loot dropping', (a) => a.loot(2), 'loot'],
    ['an item taken', (a) => a.absorb(1), 'pickup'],
    ['bones clattering', (a) => a.clatter(), 'bone-clatter'],
    ['a roar', (a) => a.roar(), 'roar'],
    ['a stomp', (a) => a.stomp(), 'stomp'],
    ['a big collapse', (a) => a.crumble(1, 1), 'collapse-stone'],
    ['a little crumble', (a) => a.crumble(0.2, 1), 'debris'],
    ['a limb severed', (a) => a.sever(), 'sever'],
    ['a thud', (a) => a.thud(), 'thud'],
    ['a fire spell', (a) => a.spell('whoomph'), 'fire-whoosh'],
    ['a fire spell landing', (a) => a.spell('crackle'), 'fire-impact'],
    ['a frost spell', (a) => a.spell('frost'), 'ice-freeze'],
    ['lightning', (a) => a.spell('zap'), 'lightning'],
    ['a gust', (a) => a.spell('wind'), 'wind-gust'],
    ['the earth rumbling', (a) => a.spell('rumble'), 'earth-rumble'],
    ['a vortex', (a) => a.spell('vortex'), 'vortex'],
    ['a growth spell', (a) => a.spell('grow'), 'grow'],
    ['a chain', (a) => a.spell('chain'), 'chain'],
    ['a charge', (a) => a.spell('charge'), 'charge'],
    ['the moon spell', (a) => a.spell('moon'), 'shimmer'],
    ['a whoosh', (a) => a.spell('whoosh'), 'whoosh'],
    ['a cast', (a) => a.cast(), 'staff-cast'],
    ['a burst', (a) => a.burst(), 'explosion'],
    ['a dodge', (a) => a.dodge(), 'dodge'],
    ['a click', (a) => a.click(), 'ui-click'],
    ['a combo step', (a) => a.comboUp(2), 'combo'],
    ['a chest', (a) => a.chest(), 'chest-open'],
    ['a level up', (a) => a.levelUp(), 'level-up'],
    ['a jackpot', (a) => a.jackpot(), 'jackpot'],
    ['a quest done', (a) => a.tada(), 'quest'],
    ['a fanfare', (a) => a.fanfare(), 'fanfare'],
    ['a heal', (a) => a.heal(), 'heal'],
    ['a talk', (a) => a.talk(), 'ui-open'],
    ['a sip', (a) => a.slurp(1), 'sip'],
    ['a rustle', (a) => a.rustle(), 'rustle'],
    ['a munch', (a) => a.munch(), 'munch'],
    ['the hero hurt', (a) => a.hurt('knight'), 'hurt-male'],
    ['Wren hurt (a man: the user, 2026-11-22)', (a) => a.hurt('archer'), 'hurt-male'],
    ['a jump', (a) => a.jump(), 'jump'],
    ['a hard landing', (a) => a.land(9), 'land'],
    ['a dive into water', (a) => a.splash(), 'water-splash'],
    ['a step through shallow water', (a) => a.footstep('water'), 'splash-step'],
    ['a swim stroke', (a) => a.swim(), 'swim'],
    ['a frozen body shattering', (a) => a.shatter(), 'ice-shatter'],
    ['a wooden thing coming down', (a) => a.crumble(1, 1, 'wood'), 'collapse-wood'],
    ['wood splintering', (a) => a.crumble(0.2, 1, 'wood'), 'wood-break'],
    ['a stone wall grinding up', (a) => a.spell('grind'), 'stone-grind'],
    ['a door', (a) => a.door(), 'creak'],
    ['a panel closing', (a) => a.close(), 'ui-close'],
    ['Sir Aldric drawing his sword', (a) => a.draw(), 'blade-draw'],
  ];
  it.each(cases)('%s', (_name, call, cat) => {
    const { a, played } = engine();
    call(a);
    expect(played).toContain(cat);
  });

  it('a recorded take plays instead of the synthesis, not on top of it', () => {
    const { a } = engine();
    for (const [, call] of cases) call(a);
    expect(oscillators).toBe(0);
  });

  it('until the takes have loaded the synthesis plays instead', () => {
    const { a } = engine(false);
    a.roar();
    a.levelUp();
    expect(oscillators).toBeGreaterThan(0);
  });

  it('a tornado, a fire and a black hole loop their recorded beds', () => {
    const { a, looped } = engine();
    a.bed('tornado', 4);
    a.bed('fire', 4);
    a.bed('hole', 4);
    expect(looped).toEqual(['loop-tornado', 'fire-loop', 'suction-drone']);
  });
});

describe('landings', () => {
  it('a step down or a short hop lands quietly: only a real fall thumps', () => {
    const { a, played } = engine();
    a.land(2);
    expect(played).toEqual([]);
    a.land(8);
    expect(played).toEqual(['land']);
  });
});

describe('the fight\'s sounds are recorded too', () => {
  const cases: Array<[string, (s: CombatSfx) => void, string]> = [
    ['a light swing', (s) => s.swing('blade'), 'swing-light'],
    ['a heavy swing', (s) => s.swing('blade', true), 'swing-heavy'],
    ['a bowshot', (s) => s.swing('bow'), 'bow-release'],
    ['a staff', (s) => s.swing('staff'), 'staff-cast'],
    ['a blow on flesh', (s) => s.hit('flesh'), 'hit-flesh'],
    ['a blow on bone', (s) => s.hit('bone'), 'hit-bone'],
    ['a blow on stone', (s) => s.hit('stone'), 'hit-stone'],
    ['a blow through a ghost', (s) => s.hit('ghost'), 'hit-ghost'],
    ['a blow on armour', (s) => s.hit('metal'), 'hit-metal'],
    ['a crit', (s) => s.crit(), 'crit'],
    ['Sir Aldric\'s effort', (s) => s.effort('knight'), 'effort-male'],
    ['Wren\'s effort (a man)', (s) => s.effort('archer'), 'effort-male'],
  ];
  it.each(cases)('%s', (_name, call, cat) => {
    const { a, played } = engine();
    call(new CombatSfx(a));
    expect(played).toContain(cat);
  });

  it('grunts are rationed: not one on every swing', () => {
    const { a, played } = engine();
    const s = new CombatSfx(a);
    for (let i = 0; i < 10; i++) s.effort('knight');
    expect(played.filter((c) => c.startsWith('effort')).length).toBe(1);
  });
});
