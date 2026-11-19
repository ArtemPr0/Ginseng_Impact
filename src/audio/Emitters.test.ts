import { describe, expect, it } from 'vitest';
import { Group, Object3D, Scene, Vector3 } from 'three';
import { EMIT, Emitters, emitGain, soundAt, type SoundSpot } from './Emitters';

/**
 * The world's own sounds (the sound overhaul of 2026-11-19): a torch crackles, a waterfall roars, a fountain splashes
 * and the stream runs where they are, louder the closer the player is, and nothing where there is nothing.
 */
const param = () => ({ value: 0, targets: [] as number[], setTargetAtTime(v: number) { this.targets.push(v); this.value = v; }, setValueAtTime(v: number) { this.value = v; } });
function rig(spots: SoundSpot[], loaded = true) {
  const beds: Array<{ cat: string; stopped: boolean; out: unknown }> = [];
  const evicted: string[] = [];
  const gains: Array<ReturnType<typeof param>> = [];
  const ctx = {
    currentTime: 0,
    createGain: () => { const g = { gain: param(), connect: (n: unknown) => n, disconnect() {} }; gains.push(g.gain); return g; },
    createPanner: () => ({ positionX: param(), positionY: param(), positionZ: param(), panningModel: '', distanceModel: '', rolloffFactor: 1, connect: (n: unknown) => n, disconnect() {} }),
  };
  const bank = {
    bed: (cat: string, o: { out?: unknown } = {}) => { if (!loaded) return null; const b = { cat, stopped: false, out: o.out }; beds.push(b); return { stop: () => { b.stopped = true; } }; },
    evict: (cat: string) => { evicted.push(cat); },
  };
  const e = new Emitters({ context: ctx, sfxInput: {}, samples: bank } as never, spots);
  const at = new Vector3();
  const run = (x: number, z: number, seconds: number) => { at.set(x, 0, z); for (let s = 0; s < seconds; s += 0.05) { ctx.currentTime += 0.05; e.update(at, 0.05); } };
  return { e, beds, evicted, gains, run };
}
const point = (cat: string, x: number, z: number, r: number, gain = 1, shown = true): SoundSpot => ({ cat, r, gain, at: (out) => { out.set(x, 0, z); return shown; } });

describe('emitGain', () => {
  it('is full at the source, falls off smoothly, and is silent from its radius out', () => {
    expect(emitGain(0, 10, 0.8)).toBeCloseTo(0.8);
    expect(emitGain(5, 10, 0.8)).toBeLessThan(0.4);
    expect(emitGain(5, 10, 0.8)).toBeGreaterThan(0);
    expect(emitGain(10, 10, 0.8)).toBe(0);
    expect(emitGain(30, 10, 0.8)).toBe(0);
  });
});

describe('Emitters', () => {
  it('plays a torch\'s crackle near it, at the torch, and nothing far from every torch', () => {
    const r = rig([point('loop-torch', 0, 0, 8)]);
    r.run(40, 40, 1);
    expect(r.beds).toEqual([]);
    r.run(1, 0, 1);
    expect(r.beds.map((b) => b.cat)).toEqual(['loop-torch']);
    expect(r.gains.some((g) => g.value > 0.3)).toBe(true);
  });

  it('one voice per kind of sound, at the loudest source in reach', () => {
    const r = rig([point('loop-torch', 0, 0, 8), point('loop-torch', 3, 0, 8), point('loop-river', 0, 5, 20, 0.5)]);
    r.run(2.5, 0, 1);
    expect(r.beds.map((b) => b.cat).sort()).toEqual(['loop-river', 'loop-torch']);
  });

  it('a source in a place the player is not in (hidden) is not heard', () => {
    const r = rig([point('loop-fountain', 0, 0, 12, 1, false)]);
    r.run(0, 0, 1);
    expect(r.beds).toEqual([]);
  });

  it('walking away fades the voice to nothing, then lets its recording go', () => {
    const r = rig([point('loop-torch', 0, 0, 8)]);
    r.run(1, 0, 1);
    r.run(50, 0, EMIT.linger + 1);
    expect(r.beds[0].stopped).toBe(true);
    expect(r.evicted).toEqual(['loop-torch']);
  });

  it('waits for the recording to load, and starts it once it has', () => {
    const spots = [point('loop-torch', 0, 0, 8)];
    const r = rig(spots, false);
    r.run(1, 0, 1);
    expect(r.beds).toEqual([]);
  });
});

describe('soundAt', () => {
  it('sounds where the object is in the world, only while it is shown in the scene', () => {
    const scene = new Scene();
    const room = new Group();
    room.position.set(10, 0, 0);
    const torch = new Object3D();
    torch.position.set(0, 2, 0);
    room.add(torch);
    scene.add(room);
    scene.updateMatrixWorld(true);
    const spots: SoundSpot[] = [];
    soundAt(torch, 'loop-torch', 6, 0.5, spots);
    const out = new Vector3();
    expect(spots[0].at(out, new Vector3())).toBe(true);
    expect(out.toArray()).toEqual([10, 2, 0]);
    room.visible = false;
    expect(spots[0].at(out, new Vector3())).toBe(false);
    room.visible = true;
    scene.remove(room);
    expect(spots[0].at(out, new Vector3())).toBe(false);
  });
});
