import { describe, expect, it } from 'vitest';
import { Color, Group, Mesh, Object3D, PerspectiveCamera, RGBAFormat, Scene, Vector3, WebGLRenderTarget, type Camera, type WebGLRenderer } from 'three';
import { MARKS, markOut, PLAIN_FEATHER, PLAIN_REACH, PLAIN_SCALE, PLAIN_SKIN, PlainMask, PlainMaskPass, plainAt, plainEnabled, readableDepth } from './PlainMask';

describe('plainAt: the overwrite spreading from the bite (Dg-6zsGzvl-)', () => {
  it('nothing overwritten yet (k 0): plain everywhere, the bite point too', () => {
    for (const d of [0, 0.1, 0.9, 2, 30]) expect(plainAt(d, 0, 2)).toBe(1);
  });

  it('all overwritten (k 1): glyphs everywhere within the body\'s reach', () => {
    for (const d of [0, 0.5, 1.2, 2]) expect(plainAt(d, 1, 2)).toBe(0);
    // (Past the reach it feathers back to plain: the reach must cover the body.)
    expect(plainAt(2 + PLAIN_FEATHER, 1, 2)).toBe(1);
  });

  it('half way: glyphs near the bite, plain far from it, a feathered front between', () => {
    const front = 0.5 * (2 + PLAIN_FEATHER) - PLAIN_FEATHER;
    expect(plainAt(front - 0.01, 0.5, 2)).toBe(0);
    expect(plainAt(front + PLAIN_FEATHER / 2, 0.5, 2)).toBeCloseTo(0.5, 6);
    expect(plainAt(front + PLAIN_FEATHER + 0.01, 0.5, 2)).toBe(1);
  });

  it('never goes backwards: further from the bite is plainer, later is less plain', () => {
    for (let k = 0; k <= 1.0001; k += 0.1) {
      let last = 0;
      for (let d = 0; d <= 2.6; d += 0.05) { const a = plainAt(d, k, 2); expect(a).toBeGreaterThanOrEqual(last); last = a; }
    }
    for (let d = 0; d <= 2; d += 0.25) {
      let last = 1;
      for (let k = 0; k <= 1.0001; k += 0.05) { const a = plainAt(d, k, 2); expect(a).toBeLessThanOrEqual(last); last = a; }
    }
  });

  it('takes its own feather', () => {
    expect(plainAt(1, 0.5, 2, 1)).toBeCloseTo((1 - (0.5 * 3 - 1)) / 1, 6);
  });
});

describe('PlainMask: who stays plain', () => {
  it('add, any, remove', () => {
    const m = new PlainMask();
    expect(m.any()).toBe(false);
    const a = new Object3D(), b = new Object3D();
    const offA = m.add(a, { amount: () => 1 });
    const offB = m.add(b, { amount: () => 0.5, reach: 3 });
    expect(m.any()).toBe(true);
    expect(m.entries.map((e) => e.root)).toEqual([a, b]);
    expect(m.entries[0].reach).toBe(PLAIN_REACH);
    expect(m.entries[1].reach).toBe(3);
    offA();
    expect(m.entries.map((e) => e.root)).toEqual([b]);
    // (Removing twice does nothing more.)
    offA();
    expect(m.any()).toBe(true);
    offB();
    expect(m.any()).toBe(false);
  });

  it('a body added again takes its new settings, and its old remover no longer touches it', () => {
    const m = new PlainMask();
    const a = new Object3D();
    const off1 = m.add(a, { amount: () => 1 });
    const off2 = m.add(a, { amount: () => 0.25 });
    expect(m.entries).toHaveLength(1);
    expect(m.entries[0].amount()).toBe(0.25);
    off1();
    expect(m.any()).toBe(true);
    off2();
    expect(m.any()).toBe(false);
  });
});

/** A scene with a body 6 m in front of a camera looking down -z. */
function stage() {
  const scene = new Scene();
  const body = new Group();
  body.add(new Mesh());
  body.position.set(0, 0, -6);
  scene.add(body);
  scene.updateMatrixWorld(true);
  const camera = new PerspectiveCamera(65, 16 / 9, 0.3, 600);
  camera.position.set(0, 1.6, 0);
  return { scene, body, camera };
}

/** What the pass asks of the renderer, without a GPU. */
function fakeRenderer(pass: PlainMaskPass) {
  const drawn: Array<{ root: Object3D; camera: Camera; k: number; spread: number; from: Vector3; reach: number; target: unknown; autoClear: boolean; override: unknown }> = [];
  const log: string[] = [];
  const u = pass.material.uniforms;
  const r = {
    autoClear: true,
    shadowMap: { needsUpdate: true, autoUpdate: true },
    target: 'screen' as unknown,
    clearColor: new Color(0x123456),
    clearAlpha: 0.75,
    getRenderTarget() { return r.target; },
    setRenderTarget(t: unknown) { r.target = t; },
    getClearColor(c: Color) { return c.copy(r.clearColor); },
    getClearAlpha() { return r.clearAlpha; },
    setClearColor(c: Color | number, a = 1) { r.clearColor.set(c as number); r.clearAlpha = a; },
    // (The last thing the scene drew may have left colour writes off: a clear would then clear nothing.)
    state: { buffers: { color: { setMask(on: boolean) { log.push(`colour writes ${on}`); } } } },
    clear(color?: boolean, depth?: boolean, stencil?: boolean) { log.push(`clear ${r.target === pass.target ? 'mask' : 'other'} ${r.clearColor.getHex()} ${r.clearAlpha} ${color} ${depth} ${stencil}`); },
    render(scene: Scene, camera: Camera) {
      expect(r.shadowMap.needsUpdate).toBe(false);
      drawn.push({ root: scene.children[0], camera, k: u.uK.value, spread: u.uSpread.value, from: (u.uFrom.value as Vector3).clone(), reach: u.uReach.value, target: r.target, autoClear: r.autoClear, override: scene.overrideMaterial });
    },
  };
  return { r, gl: r as unknown as WebGLRenderer, drawn, log };
}

describe('marks: what the mask says a body is (the playtest of 2026-12-26: the spilled letters must read as blood)', () => {
  it('a body is plain unless it is marked blood; each mark has its own channel of the mask', () => {
    const m = new PlainMask();
    const { body } = stage();
    m.add(body, { amount: () => 1 });
    expect(m.entries[0].mark).toBe('plain');
    m.add(body, { amount: () => 1, mark: 'blood' });
    expect(m.entries.length).toBe(1);
    expect(m.entries[0].mark).toBe('blood');
    expect(MARKS.plain).toEqual([1, 0, 0]);
    expect(MARKS.blood).toEqual([0, 1, 0]);
    // (The spill's beads and their marks: the pool's channel, at a lower level. AsciiPass SPILL_LEVEL.)
    expect(MARKS.spray[0]).toBe(0);
    expect(MARKS.spray[2]).toBe(0);
    expect(MARKS.spray[1]).toBeGreaterThan(0.3);
    expect(MARKS.spray[1]).toBeLessThan(0.6);
    const pass = new PlainMaskPass();
    // (More than one channel to write them in.)
    expect(pass.target.texture.format).toBe(RGBAFormat);
    expect(MARKS.typo).toEqual([0, 0, 1]);
    // (Turning: plain by his amount, and a typo's where he is already text.)
    expect(MARKS.turning).toEqual([1, 0, 1]);
    expect(pass.material.fragmentShader).toMatch(/uMark\.r \* a, uMark\.g, uMark\.b \* \(1\.0 - uMark\.r \* a\)/);
  });

  it('a body turning into a typo stays in the mask when it is all text: it is a typo\'s green until the real one takes its place', () => {
    const pass = new PlainMaskPass();
    const { body, camera } = stage();
    let amount = 0.4;
    pass.mask.add(body, { amount: () => amount, mark: 'turning' });
    expect(pass.prepare(camera)).toBe(true);
    amount = 0;
    expect(pass.prepare(camera)).toBe(true);
  });

  it('a horde is one draw: bodies with the same mark and nothing of their own to say go into the mask together', () => {
    const pass = new PlainMaskPass();
    const { body, camera, scene } = stage();
    const more = [0, 1, 2].map(() => { const m = body.clone(); scene.add(m); return m; });
    scene.updateMatrixWorld(true);
    for (const m of [body, ...more]) pass.mask.add(m, { amount: () => 1, mark: 'typo' });
    // (One with a bite point is its own draw, and so is another mark.)
    const bitten = body.clone(); scene.add(bitten); scene.updateMatrixWorld(true);
    pass.mask.add(bitten, { amount: () => 0.5, mark: 'turning', from: () => new Vector3() });
    expect(pass.prepare(camera)).toBe(true);
    const calls: Object3D[][] = [];
    const { gl, r } = fakeRenderer(pass);
    r.render = (s: Scene) => { calls.push([...s.children]); };
    const read = new WebGLRenderTarget(64, 64);
    readableDepth(read);
    pass.render(gl, new WebGLRenderTarget(64, 64), read);
    expect(calls).toEqual([[body, ...more], [bitten]]);
  });
});

describe('PlainMaskPass: costs nothing until a plain body is in view', () => {
  it('nobody registered: off', () => {
    const pass = new PlainMaskPass();
    const { camera } = stage();
    expect(pass.enabled).toBe(false);
    expect(pass.prepare(camera)).toBe(false);
    expect(pass.enabled).toBe(false);
    expect(pass.needsSwap).toBe(false);
  });

  it('on while a registered body is plain and in view; off once it is all glyphs', () => {
    const pass = new PlainMaskPass();
    const { body, camera } = stage();
    let amount = 1;
    pass.mask.add(body, { amount: () => amount });
    expect(pass.prepare(camera)).toBe(true);
    expect(pass.enabled).toBe(true);
    amount = 0;
    expect(pass.prepare(camera)).toBe(false);
    expect(pass.enabled).toBe(false);
    amount = 0.3;
    expect(pass.prepare(camera)).toBe(true);
  });

  it('off for a body behind the camera, hidden, under something hidden, or not in a scene', () => {
    const pass = new PlainMaskPass();
    const { scene, body, camera } = stage();
    const off = pass.mask.add(body, { amount: () => 1 });
    body.position.set(0, 0, 40);
    scene.updateMatrixWorld(true);
    expect(pass.prepare(camera)).toBe(false);
    body.position.set(0, 0, -6);
    scene.updateMatrixWorld(true);
    expect(pass.prepare(camera)).toBe(true);
    body.visible = false;
    expect(pass.prepare(camera)).toBe(false);
    body.visible = true;
    scene.visible = false;
    expect(pass.prepare(camera)).toBe(false);
    scene.visible = true;
    scene.remove(body);
    expect(pass.prepare(camera)).toBe(false);
    off();
  });

  it('switched off from outside (the kill switch, a frame that is not text): never on', () => {
    const pass = new PlainMaskPass();
    const { body, camera } = stage();
    pass.mask.add(body, { amount: () => 1 });
    expect(pass.prepare(camera, false)).toBe(false);
    expect(pass.enabled).toBe(false);
  });

  it('draws each plain body once, alone, into its own target, and leaves the renderer as it found it', () => {
    const pass = new PlainMaskPass();
    pass.setSize(1600, 900);
    const { scene, body, camera } = stage();
    const other = new Group();
    other.position.set(1, 0, -8);
    const glyphs = new Group();
    glyphs.position.set(-1, 0, -8);
    scene.add(other, glyphs);
    scene.updateMatrixWorld(true);
    const bite = new Vector3(0.2, 1.4, -6);
    pass.mask.add(body, { amount: () => 0.25, from: () => bite, reach: 1.9 });
    pass.mask.add(other, { amount: () => 7 });
    pass.mask.add(glyphs, { amount: () => 0 });
    expect(pass.prepare(camera)).toBe(true);
    const { r, gl, drawn, log } = fakeRenderer(pass);
    const read = new WebGLRenderTarget(1600, 900);
    readableDepth(read);
    pass.render(gl, new WebGLRenderTarget(1600, 900), read);
    // Cleared to "all glyphs" once, colour only (it has no depth of its own).
    expect(log).toEqual(['colour writes true', 'clear mask 0 0 true false false']);
    expect(drawn.map((d) => d.root)).toEqual([body, other]);
    for (const d of drawn) {
      expect(d.camera).toBe(camera);
      expect(d.target).toBe(pass.target);
      expect(d.autoClear).toBe(false);
      expect(d.override).toBe(pass.material);
    }
    // The overwrite is k = 1 - amount; with a bite point it spreads from there, without one the whole body goes at once.
    expect(drawn[0].k).toBeCloseTo(0.75, 6);
    expect(drawn[0].spread).toBe(1);
    expect(drawn[0].from.toArray()).toEqual([0.2, 1.4, -6]);
    expect(drawn[0].reach).toBe(1.9);
    expect(drawn[1].k).toBe(0);
    expect(drawn[1].spread).toBe(0);
    const u = pass.material.uniforms;
    expect(u.tDepth.value).toBe(read.depthTexture);
    expect(u.uNear.value).toBe(0.3);
    expect(u.uFar.value).toBe(600);
    expect((u.uInv.value as { x: number; y: number }).x).toBeCloseTo(1 / 800, 9);
    expect(u.uSkin.value).toBe(PLAIN_SKIN);
    // As it was: the target, the clear colour, auto clear, the shadow map's turn.
    expect(r.target).toBe('screen');
    expect(r.clearColor.getHex()).toBe(0x123456);
    expect(r.clearAlpha).toBe(0.75);
    expect(r.autoClear).toBe(true);
    expect(r.shadowMap).toEqual({ needsUpdate: true, autoUpdate: true });
    // (And it keeps no hold on the bodies it drew.)
    expect((pass as unknown as { holder: Scene }).holder.children).toHaveLength(0);
    expect(body.parent).toBe(scene);
  });

  it('with no depth to read it draws nobody: an empty mask, never a body through a wall', () => {
    const pass = new PlainMaskPass();
    const { body, camera } = stage();
    pass.mask.add(body, { amount: () => 1 });
    pass.prepare(camera);
    const { gl, drawn, log } = fakeRenderer(pass);
    pass.render(gl, new WebGLRenderTarget(8, 8), new WebGLRenderTarget(8, 8));
    expect(drawn).toHaveLength(0);
    expect(log.filter((l) => l.startsWith('clear mask'))).toHaveLength(1);
  });

  it('half the frame\'s resolution, a quarter on Low', () => {
    expect(PLAIN_SCALE).toEqual({ high: 0.5, low: 0.25 });
    const pass = new PlainMaskPass();
    pass.setSize(1600, 900);
    expect([pass.target.width, pass.target.height]).toEqual([800, 450]);
    pass.setScale(PLAIN_SCALE.low);
    expect([pass.target.width, pass.target.height]).toEqual([400, 225]);
    pass.setSize(1001, 3);
    expect([pass.target.width, pass.target.height]).toEqual([250, 1]);
    expect(pass.texture).toBe(pass.target.texture);
  });

  it('the mask shader: skinned bodies, the depth check both ways, plainAt as tested above', () => {
    const { vertexShader: v, fragmentShader: f } = new PlainMaskPass().material;
    for (const chunk of ['skinning_pars_vertex', 'skinbase_vertex', 'skinning_vertex', 'morphtarget_vertex', 'batching_vertex', 'project_vertex']) expect(v).toContain(`#include <${chunk}>`);
    expect(f).toContain('clamp((dist - (k * (reach + feather) - feather)) / feather, 0.0, 1.0)');
    expect(f).toContain('abs(vDepth - seen) > uSkin');
    expect(f).toContain('perspectiveDepthToViewZ');
  });
});

describe('readableDepth: the composer\'s depth as a texture, on first need', () => {
  it('gives the target a depth texture once, and has it rebuilt as a resize would', () => {
    const t = new WebGLRenderTarget(640, 360);
    let disposed = 0;
    t.addEventListener('dispose', () => { disposed++; });
    expect(readableDepth(t)).toBe(true);
    expect(t.depthTexture?.isDepthTexture).toBe(true);
    expect(disposed).toBe(1);
    const tex = t.depthTexture;
    expect(readableDepth(t)).toBe(false);
    expect(t.depthTexture).toBe(tex);
    expect(disposed).toBe(1);
  });
});

describe('?plain=0: the kill switch', () => {
  it('on unless the URL says 0', () => {
    expect(plainEnabled('')).toBe(true);
    expect(plainEnabled('?quality=low')).toBe(true);
    expect(plainEnabled('?plain=1')).toBe(true);
    expect(plainEnabled('?at=1,2&plain=0')).toBe(false);
  });
});

// The review of 2026-12-27: one turning wrote a typo's mark over his whole body whatever was still plain of him, and
// the text pass inks a typo's cells whole, so a pilgrim not yet bitten wore a green fringe of ink round his outline.
describe('one turning is a typo\'s only where he is no longer plain', () => {
  it('whole, he is all plain and none of him a typo\'s; all text, all a typo\'s; between, each part is the one or the other', () => {
    expect(markOut('turning', 1)).toEqual([1, 0, 0]);
    expect(markOut('turning', 0)).toEqual([0, 0, 1]);
    for (const a of [0.2, 0.5, 0.8]) { const [r, , b] = markOut('turning', a); expect(r + b).toBeCloseTo(1, 9); }
  });
  it('the pass says whether any of the spill is drawn this frame (the text pass looks for it only then)', () => {
    const pass = new PlainMaskPass();
    const { body, camera, scene } = stage();
    const mask = pass.mask;
    mask.add(body, { amount: () => 1 });
    expect(pass.prepare(camera)).toBe(true);
    expect(pass.spill).toBe(false);
    let on = 1;
    const beads = body.clone(); scene.add(beads);
    const pool = body.clone(); scene.add(pool);
    scene.updateMatrixWorld(true);
    mask.add(beads, { amount: () => on, mark: 'spray', reach: 1e5 });
    pass.prepare(camera);
    expect(pass.spill).toBe(true);
    on = 0;
    pass.prepare(camera);
    expect(pass.spill).toBe(false);
    mask.add(pool, { amount: () => 1, mark: 'blood', reach: 1e5 });
    pass.prepare(camera);
    expect(pass.spill).toBe(true);
    // (Off altogether: nothing of it.)
    pass.prepare(camera, false);
    expect(pass.spill).toBe(false);
  });
  it('the others are as they were: a typo is a typo\'s at any amount, a plain body and spilled letters never are', () => {
    for (const a of [0, 0.5, 1]) {
      expect(markOut('typo', a)).toEqual([0, 0, 1]);
      expect(markOut('plain', a)).toEqual([a, 0, 0]);
      expect(markOut('blood', a)).toEqual([0, 1, 0]);
      expect(markOut('spray', a)).toEqual([0, MARKS.spray[1], 0]);
    }
  });
});
