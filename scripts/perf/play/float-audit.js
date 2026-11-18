//#include lib.js
// Floating rubble audit (playtest 2026-11-18: "when things break, especially buildings, material floats in the air").
// Breaks things the way the player does — a house thrown into a house with Telekinesis (window.__scene = 'throw'),
// or sword, fireballs and Earthsplitter on a row of houses ('spells') — runs 12 s of game time, then looks under every
// resting piece and every chunk still standing in a broken building for what holds it up: the static ground (rubble
// colliders and broken buildings' colliders taken out first, so a stale collider cannot hide a gap) or another
// piece's or standing chunk's box just below. Anything with more than 0.3 m of air under all of its low corners floats.
await sleep(7000);
const C = G.combat, B = G.area.breakables, cam = G.camera, W = G.world;
const V3 = cam.position.constructor, Q = cam.quaternion.constructor;
for (const e of C.enemies) if (e.brain) e.brain.p.aggroRange = 0;
const out = { scene: window.__scene ?? 'throw' };
// (The rubble steps in the world's frame update, not the fixed systems: stepped here directly, 30 Hz.)
const run = (s) => { for (let t = 0; t < s; t += 1 / 30) B.update(1 / 30, hero(), () => true); };
const still = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => {
  const c = document.createElement('canvas'); c.width = 960; c.height = 540;
  c.getContext('2d').drawImage(G.renderer.gl.domElement, 0, 0, 960, 540); r(c.toDataURL('image/jpeg', 0.8));
})));

const p0 = hero();
const houses = B.entries.filter((b) => b.state === 'intact' && !b.target.tree && b.target.size >= 4 && b.target.size <= 11)
  .sort((a, b) => Math.hypot(a.x - p0.x, a.z - p0.z) - Math.hypot(b.x - p0.x, b.z - p0.z));
let focus = null;
if (out.scene === 'throw') {
  // The trailer's throw: the nearest house lifted and flung at the next one.
  const b = houses[0], tgt = houses.find((h) => h !== b && Math.hypot(h.x - b.x, h.z - b.z) < 22) ?? houses[1];
  await hero_(2);
  await tp(b.x - 9, b.z, undefined, b.x, b.z); face(b.x, b.z);
  const H = C.carry.h, aim0 = H.aimAt.bind(H);
  let aim = { x: b.x, y: G.world.heightAt(b.x, b.z, 200), z: b.z };
  H.aimAt = () => new V3(aim.x, aim.y, aim.z);
  await press('Digit7', 60);
  mouseDown(2); await sleep(2500);
  out.lifted = !!C.carry.mind?.whole;
  aim = { x: tgt.x, y: G.world.heightAt(tgt.x, tgt.z, 200), z: tgt.z };
  await sleep(800);
  mouseDown(0); await frames(3); mouseUp(0); await frames(3); mouseUp(2);
  await sleep(300);
  out.thrown = { flying: !!C.carry.house, mind: !!C.carry.mind };
  await waitFor(() => !C.carry.house, 15000);
  out.landed = { flying: !!C.carry.house };
  run(12);
  H.aimAt = aim0;
  out.target = { x: +tgt.x.toFixed(1), z: +tgt.z.toFixed(1), state: tgt.state };
  focus = tgt;
} else {
  // Sword, a fireball and Earthsplitter on the three nearest houses.
  const [a, b2, c] = houses;
  for (let k = 0; k < 6; k++) B.strike(a, a.x + (Math.random() - 0.5) * a.r, G.world.heightAt(a.x, a.z, 200) - 1 - k * 0.6, a.z - a.r * 0.8, 1, 'light');
  run(0.5);
  C.caster.cast('wizard', 0, new V3(b2.x, G.world.heightAt(b2.x, b2.z, 200) - 1, b2.z)); run(1.5);
  C.caster.cast('wizard', 0, new V3(b2.x + 1, G.world.heightAt(b2.x, b2.z, 200) - 2, b2.z)); run(1.5);
  await hero_(0);
  await tp(c.x - 10, c.z, undefined, c.x, c.z);
  C.caster.cast('knight', 0, new V3(c.x, G.world.heightAt(c.x, c.z, 200), c.z)); run(3);
  run(10);
  focus = b2;
}

// --- The audit ---------------------------------------------------------------------------------------------------
// Static ground: every rubble collider and every broken building's live collider out of the height field for the look.
const taken = [];
for (const b of B.entries) {
  for (const f of b.rubble.values()) taken.push(f);
  if (b.state !== 'intact') taken.push(...b.live);
}
W.remove(...taken);
const ground = (x, z, y) => W.heightAt(x, z, y);
// Boxes that can hold something up: pieces, and chunks still standing in broken buildings.
const boxes = [];
for (const p of B.sim.pieces) if (!p.dead && p.box) boxes.push({ who: p, x: p.x, y: p.y, z: p.z, h: [p.hx, p.hy, p.hz], q: new Q(p.qx, p.qy, p.qz, p.qw) });
for (const b of B.entries) if (b.state === 'broken') for (const c of b.chunks) if (c.standing) boxes.push({ who: c, b, x: c.x, y: c.y, z: c.z, h: [c.half.x, c.half.y, c.half.z], q: c.q });
const inv = new Q(), v = new V3();
const inside = (bx, x, y, z, pad) => {
  inv.copy(bx.q).invert(); v.set(x - bx.x, y - bx.y, z - bx.z).applyQuaternion(inv);
  return Math.abs(v.x) <= bx.h[0] + pad && Math.abs(v.y) <= bx.h[1] + pad && Math.abs(v.z) <= bx.h[2] + pad;
};
/** The four lowest corners of a box, in world space. */
const lows = (bx) => {
  const cs = [];
  for (let i = 0; i < 8; i++) {
    v.set(i & 1 ? bx.h[0] : -bx.h[0], i & 2 ? bx.h[1] : -bx.h[1], i & 4 ? bx.h[2] : -bx.h[2]).applyQuaternion(bx.q);
    cs.push([bx.x + v.x, bx.y + v.y, bx.z + v.z]);
  }
  const lo = cs.sort((a, b) => a[1] - b[1]).slice(0, 4);
  // The underside: its four low corners, the middles of their edges and its centre (a piece balanced on its middle).
  const [a0, a1, a2, a3] = lo;
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  return [...lo, mid(a0, a1), mid(a0, a2), mid(a1, a3), mid(a2, a3), mid(a0, a3), mid(a1, a2)];
};
const GAP = 0.3;
const held = (bx) => {
  for (const [x, y, z] of lows(bx)) {
    if (ground(x, z, y + 0.5) >= y - GAP) return true;
    for (const o of boxes) {
      if (o.who === bx.who || Math.abs(o.x - x) > 12 || Math.abs(o.z - z) > 12) continue;
      for (const d of [0.05, 0.15, GAP]) if (inside(o, x, y - d, z, 0.04)) return true;
    }
  }
  return false;
};
const floating = [];
for (const bx of boxes) {
  const resting = bx.b ? true : !bx.who.awake;
  if (!resting) continue;
  if (!held(bx)) {
    const lo = lows(bx)[0];
    floating.push({ kind: bx.b ? 'standing' : 'piece', x: +bx.x.toFixed(1), y: +bx.y.toFixed(1), z: +bx.z.toFixed(1), gap: +(lo[1] - ground(lo[0], lo[2], lo[1] + 0.5)).toFixed(2), size: +Math.max(...bx.h).toFixed(2) });
  }
}
// What the worst floaters rest on: the full ground there, and footprints whose top is at their bottom.
const why = floating.slice(0, 6).map((f) => {
  const p = B.sim.pieces.find((q) => Math.abs(q.x - f.x) < 0.06 && Math.abs(q.y - f.y) < 0.06 && Math.abs(q.z - f.z) < 0.06);
  const lo = f.y - (p ? Math.max(p.hx, p.hy, p.hz) : 0.5);
  W.add(...taken);
  const full = W.heightAt(f.x, f.z, f.y + 0.5);
  const fps = W.footprints.filter((fp) => Math.hypot(fp.x - f.x, fp.z - f.z) < (fp.r ?? Math.hypot(fp.hw ?? 1, fp.hd ?? 1)) + 1 && Math.abs(fp.top - full) < 0.4)
    .map((fp) => ({ kind: fp.kind, id: fp.id, top: +fp.top.toFixed(2), rubble: taken.includes(fp) && B.entries.some((b) => [...b.rubble.values()].includes(fp)), live: B.entries.some((b) => b.live.includes(fp)) , owner: (B.entries.find((b) => b.live.includes(fp) || b.target.footprints.includes(fp) || [...b.rubble.values()].includes(fp))?.state) }));
  W.remove(...taken);
  return { f: [f.kind, f.x, f.y, f.z], full: +full.toFixed(2), awake: p?.awake, cheap: p?.cheap, grounded: p?.grounded, fps };
});
out.why = why;
W.add(...taken);
out.audit = {
  pieces: B.sim.pieces.length, asleep: B.sim.pieces.filter((p) => !p.awake).length,
  standing: boxes.filter((b) => b.b).length, floating: floating.length,
  bigFloating: floating.filter((f) => f.size > 0.4).length,
  first: floating.sort((a, b) => b.gap - a.gap).slice(0, 8),
};
if (focus) {
  const f = floating[0] ?? focus;
  G.tpc.update = () => { cam.position.set(focus.x - 10, (f.y ?? 4) + 5, focus.z + 10); cam.lookAt(focus.x, (f.y ?? 2) - 1, focus.z); };
  await sleep(600);
  out.image = await still();
}
return out;
