//#include lib.js
// The Cobalt Reverie trailer (Z-Axis Awards, 2026-11-18): reel-style slow push-ins over the island, then gameplay.
// The game runs on a virtual 30 fps clock (requestAnimationFrame's timestamp and performance.now), one captured frame
// per tick, each streamed as a 1920x1080 JPEG to scripts/video/receiver.mjs on :4190 (<shot>/<n>.jpg). Headless renders
// slowly; the video is smooth regardless. `window.__only = ['g1-limbs']` records just those shots.
const FPS = 30, DT = 1000 / FPS, W = 1920, H = 1080;
const rNow = performance.now.bind(performance);
const rRAF = window.requestAnimationFrame.bind(window);
let V = rNow();
performance.now = () => V;
window.requestAnimationFrame = (cb) => rRAF(() => cb(V));
let pending = 0, rec = null, n = 0, capNext = false;
(function drive() { if (pending < 6) { V += DT; capNext = true; } rRAF(drive); })();
const R = G.renderer, render0 = R.render.bind(R);
let pins = [];
R.render = (s, c) => {
  for (const [e, x, z] of pins) if (e.alive && !e.held && !e.thrown) { e.pos.x += (x - e.pos.x) * 0.5; e.pos.z += (z - e.pos.z) * 0.5; if (Math.hypot(e.pos.x - x, e.pos.z - z) > 1.5) { e.pos.x = x; e.pos.z = z; e.pos.y = G.world.heightAt(x, z, hero().y + 3); } }
  render0(s, c);
  if (!rec || !capNext) return;
  capNext = false;
  const k = document.createElement('canvas'); k.width = W; k.height = H;
  k.getContext('2d').drawImage(R.gl.domElement, 0, 0, W, H);
  const name = `${rec}/${String(n++).padStart(5, '0')}.jpg`;
  pending++;
  k.toBlob((b) => fetch(`http://127.0.0.1:4190/${name}`, { method: 'POST', body: b }).catch(() => {}).finally(() => pending--), 'image/jpeg', 0.92);
};
const vsleep = async (ms) => { const t = V + ms; while (V < t) await new Promise((r) => rRAF(r)); };
const drain = async () => { while (pending > 0) await new Promise((r) => setTimeout(r, 50)); };

await sleep(6000);
const C = G.combat, cam = G.camera;
const ease = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const gy = (x, z) => G.world.heightAt(x, z, 200);
const log = [];

/** The nearest living mob of `kind` (or any fighter), set down at (x, z) facing the hero. */
function mob(kind, x, z) {
  const used = new Set(pins.map((q) => q[0]));
  const kinds = Array.isArray(kind) ? kind : kind ? [kind] : null;
  const e = C.enemies.filter((m) => m.alive && m.model && !used.has(m) && (kinds ? kinds.includes(m.def.kind) : !m.def.boss && !m.def.collapse) && dist2(m.pos, { x, z }) < 150)
    .sort((a, b) => dist2(a.pos, { x, z }) - dist2(b.pos, { x, z }))[0];
  if (!e) return null;
  e.pos.x = x; e.pos.z = z; e.pos.y = G.world.heightAt(x, z, hero().y + 3);
  if (e.home) { e.home.x = x; e.home.z = z; }
  pins.push([e, x, z]);
  return e;
}

async function shoot(s) {
  if (window.__only && !window.__only.includes(s.name)) return;
  try {
    pins = [];
    await s.setup?.();
    const t0 = V;
    const T = () => (V - t0) / 1000;
    G.tpc.update = () => { const k = Math.min(1, T() / s.dur); s.cam(k, T()); };
    const ev = [...(s.events ?? [])].sort((a, b) => a[0] - b[0]);
    await new Promise((r) => rRAF(r)); await new Promise((r) => rRAF(r));
    log.push({ at: s.name, hero: [hero().x, hero().y, hero().z].map((v) => +v.toFixed(1)), cam: cam.position.toArray().map((v) => +v.toFixed(1)), foe: foe && [foe.def.kind, +foe.pos.x.toFixed(1), +foe.pos.y.toFixed(1), +foe.pos.z.toFixed(1)] });
    rec = s.name; n = 0;
    while (T() < s.dur) {
      while (ev.length && ev[0][0] <= T()) { const [, fn] = ev.shift(); try { await fn(); } catch (err) { log.push({ shot: s.name, err: String(err) }); } }
      await new Promise((r) => rRAF(r));
    }
    rec = null;
    await drain();
    log.push({ shot: s.name, frames: n });
  } catch (err) { rec = null; log.push({ shot: s.name, err: String(err) }); }
}

/** A reel push-in: from `a` to `b`, looking from `la` to `lb`, after `settle` virtual ms for the fog and look to blend. */
const vista = (name, dur, stand, a, b, la, lb, settle = 3500) => ({
  name, dur,
  setup: async () => { await tp(stand[0], stand[1]); G.tpc.update = () => { cam.position.set(...a); cam.lookAt(...la); }; await vsleep(settle); },
  cam: (k) => { const e = ease(k); cam.position.set(...mix(a, b, e)); cam.lookAt(...mix(la, lb, e)); },
});

/** A camera orbiting `c()` (a point that may move) at `r` metres and `h` up, sweeping `from`→`to` radians. */
const orbit = (c, r, h, from, to, lookUp = 1) => (k) => {
  const p = c(), a = from + (to - from) * ease(k);
  cam.position.set(p.x + Math.cos(a) * r, p.y + h, p.z + Math.sin(a) * r);
  cam.lookAt(p.x, p.y + lookUp, p.z);
};

/**
 * Orlan (hero 3) lifts a vale-knight with Telekinesis and throws him at `to`: `plan()` (run once the place has loaded)
 * gives where Orlan stands, where the knight is set down, where the throw lands and the camera.
 */
const throwThrough = (name, plan) => ({
  name, dur: 5.5,
  setup: async () => {
    await hero_(2);
    let P = plan();
    await tp(P.from.x, P.from.z, undefined, P.tx, P.tz);
    await waitFor(() => C.enemies.some((m) => m.def.kind === 'vale-knight' && m.model && m.alive), 20000);
    P = plan();
    window.__P = P;
    foe = mob('vale-knight', P.knight.x, P.knight.z);
    face(P.tx, P.tz);
    const H = C.carry.h, aim0 = H.aimAt.bind(H), look0 = H.lookDir.bind(H);
    window.__aim = new THREE_V(P.knight.x, gy(P.knight.x, P.knight.z), P.knight.z);
    H.aimAt = () => window.__aim;
    const L = Math.hypot(P.tx - P.from.x, P.tz - P.from.z);
    H.lookDir = () => new THREE_V((P.tx - P.from.x) / L, 0, (P.tz - P.from.z) / L);
    window.__unaim = () => { H.aimAt = aim0; H.lookDir = look0; };
    await press('Digit7', 60);
    G.renderer.gl.toneMappingExposure = 1.6;
    await vsleep(700);
  },
  cam: (k) => window.__P.cam(k),
  events: [
    [0.2, () => mouseDown(2)],
    [0.4, () => { if (!C.carry.mind) mouseUp(2); }],
    [0.5, () => { if (!C.carry.mind) mouseDown(2); }],
    [0.9, () => { pins = []; }],
    [0.95, () => log.push({ lt: C.carry.liftTarget()?.kind, mind: !!C.carry.mind, slot: G.combat.barSlot, hero: G.party.active.id, foe: foe && [foe.def.kind, +foe.pos.x.toFixed(1), +foe.pos.z.toFixed(1), foe.held], aim: [window.__aim.x, window.__aim.z] })],
    [1.7, async () => { const P = window.__P; window.__aim = new THREE_V(P.to.x, G.world.groundAt(P.to.x, P.to.z) + (P.aimY ?? 0), P.to.z); mouseDown(0); await frames(2); mouseUp(0); await vsleep(150); mouseUp(2); }],
    [2.4, () => log.push({ shot: name, foe: foe && [+foe.pos.x.toFixed(1), +foe.pos.y.toFixed(1), +foe.pos.z.toFixed(1), !!foe.thrown, foe.through] })],
    [5.3, () => window.__unaim()],
  ],
});

const ARENA = { x: 1000, z: -8 };
const GRAVE = { x: 0, z: -112 };
let foe = null, crowd = [];
const SHOTS = [
  vista('s1-vortex', 5, [-2, 50], [-2, 21, 44], [3, 16, 31], [24, 1, -8], [20, 2, -10]),
  vista('s2-falls', 3.6, [12, -58], [12, 6, -56], [11, 5, -70], [10, 14, -96], [10, 18, -96]),
  vista('s3-cathedral', 3.6, [28, 18], [28, 8, 18], [38, 6.5, 8], [68, 26, -17], [68, 30, -17]),
  vista('s4-village', 3.6, [-64, 6], [-62, 8, 8], [-70, 7, 0], [-94, 15, -12], [-94, 17, -12]),
  vista('s5-lune', 3.6, [1000, 14], [1000, 33, 26], [1000, 31.5, 14], [1000, 30, -26], [1000, 31, -26], 5000),
  {
    // Sir Aldric among the graveyard's skeletons: arms come off, then the head, the skeleton still swinging.
    name: 'g1-limbs', dur: 7,
    setup: async () => {
      await hero_(0);
      // (Their models load by the graveyard: stand there first, then bring three out onto open ground.)
      await tp(10, -100, 8);
      await waitFor(() => C.enemies.filter((m) => m.def.kind === 'grave-skeleton' && m.model && dist2(m.pos, { x: 10, z: -105 }) < 30).length >= 3, 20000);
      await tp(GRAVE.x, GRAVE.z, 8);
      log.push({ skels: C.enemies.filter((m) => m.def.kind === 'grave-skeleton' && dist2(m.pos, GRAVE) < 60).map((m) => [!!m.model, Math.round(dist2(m.pos, GRAVE))]) });
      foe = mob('grave-skeleton', GRAVE.x + 2.4, GRAVE.z);
      crowd = [mob('grave-skeleton', GRAVE.x + 3.4, GRAVE.z + 2.2), mob('grave-skeleton', GRAVE.x + 3.6, GRAVE.z - 2)].filter(Boolean);
      face(foe.pos.x, foe.pos.z);
      G.renderer.gl.toneMappingExposure = 1.35;
      await vsleep(1500);
    },
    cam: orbit(() => ({ x: GRAVE.x + 1.6, y: hero().y, z: GRAVE.z }), 3.8, 1.3, -Math.PI * 0.58, -Math.PI * 0.4, 1.0),
    events: [
      ...[0.5, 1.9, 3.3].map((t, i) => [t, async () => {
        face(foe.pos.x, foe.pos.z);
        mouseDown(0); await frames(2); mouseUp(0);
        await vsleep(250);
        const max = foe.def.maxHp * foe.hpScale;
        foe.hp = max * ([0.75, 0.5, 0.15][i] + 0.04);
        C.hitEnemy(foe, 400, 0.3, null, 0.3, 0.02, { blow: 'combo' });
      }]),
      [4.7, async () => {
        const e = crowd[0] ?? foe; face(e.pos.x, e.pos.z);
        mouseDown(0); await frames(2); mouseUp(0); await vsleep(250);
        e.hp = e.def.maxHp * e.hpScale * 0.78; C.hitEnemy(e, 400, 0.3, null, 0.3, 0.02, { blow: 'combo' });
      }],
      [5.8, async () => {
        const e = crowd[0] ?? foe; face(e.pos.x, e.pos.z);
        mouseDown(0); await frames(2); mouseUp(0); await vsleep(250);
        e.hp = e.def.maxHp * e.hpScale * 0.18; C.hitEnemy(e, 400, 0.3, null, 0.3, 0.02, { blow: 'combo' });
      }],
    ],
  },
  {
    // Earthsplitter through a line of the Lune Quarter's knights: they fly out of the spikes.
    name: 'g2-earth', dur: 5.5,
    setup: async () => {
      await hero_(0);
      await tp(ARENA.x, ARENA.z, undefined, ARENA.x + 12, ARENA.z);
      const K = ['mail-knight', 'galaxy-knight', 'bucket'];
      log.push({ near: C.enemies.filter((m) => ['mail-knight', 'galaxy-knight'].includes(m.def.kind)).map((m) => [m.def.kind, m.alive, !!m.model, Math.round(dist2(m.pos, ARENA))]) });
      await waitFor(() => C.enemies.filter((m) => ['mail-knight', 'galaxy-knight'].includes(m.def.kind) && m.model && m.alive).length >= 5, 25000);
      const pick = (x, z) => mob(['mail-knight', 'galaxy-knight'], x, z) ?? mob(K, x, z);
      crowd = [3.5, 5.5, 7.5, 9.5, 11].flatMap((d, i) => [pick(ARENA.x + d, ARENA.z + (i % 2 ? 0.7 : -0.7)), i > 2 ? pick(ARENA.x + d + 0.6, ARENA.z + (i % 2 ? -1.6 : 1.6)) : null]).filter(Boolean);
      log.push({ earthCrowd: crowd.map((e) => e.def.kind) });
      await vsleep(900);
    },
    cam: orbit(() => ({ x: ARENA.x + 7, y: gy(ARENA.x, ARENA.z), z: ARENA.z }), 7, 3.6, Math.PI * 0.6, Math.PI * 0.47, 1.5),
    events: [
      [0.4, () => C.caster.cast('knight', 0, new THREE_V(ARENA.x + 11, gy(ARENA.x + 11, ARENA.z), ARENA.z))],
      [2.2, () => log.push({ flying: crowd.filter((e) => e.thrown).length, of: crowd.length })],
    ],
  },
  {
    // Orlan opens a black hole in a castle and it tears the castle apart block by block.
    name: 'g3-castle', dur: 7,
    setup: async () => {
      await hero_(2);
      await tp(-66, 4, undefined, -94, -12);
      await vsleep(1200);
    },
    cam: (k) => { const e = ease(k); cam.position.set(-64 - e * 2, 14 + e * 2, 6 - e * 2); cam.lookAt(-93, 12 + e * 3, -12); },
    events: [
      [0.3, () => C.caster.cast('wizard', 1, new THREE_V(-93, gy(-93, -12) - 4, -12))],
      [5.5, () => log.push({ castle: G.area.breakables.near(-94, -12, 4).map((b) => [b.target.id, b.state]) })],
    ],
  },
  {
    // Orlan's fire tornado through a pack of fog beasts by the lily pool under the falls (the user's frame 03.38.24).
    name: 'g8-tornado', dur: 6,
    setup: async () => {
      await hero_(2);
      await tp(-2, -3, 6, -12, -10);
      crowd = [[-7, -6], [-8.5, -4.5], [-9, -7.5], [-10.5, -5.5], [-11, -8.5], [-8, -9.5], [-12, -7]].map(([x, z]) => mob('beast', x, z)).filter(Boolean);
      log.push({ beasts: crowd.map((e) => [e.pos.x, +e.pos.y.toFixed(1), e.pos.z]) });
      await vsleep(1000);
    },
    cam: (k) => { const e = ease(k), h = hero(); cam.position.set(3 + e, h.y + 5 - e, 3 - e * 2); cam.lookAt(-10, h.y + 1.5, -8); },
    events: [[0.3, () => C.caster.cast('wizard', 2, new THREE_V(-12, G.world.heightAt(-12, -9, hero().y + 3), -9))]],
  },
  {
    // The Spider Chapel walks the snow at Wren (the user's frame 03.39.30): she shoots, it comes on.
    name: 'g9-spider', dur: 7,
    setup: async () => {
      await hero_(1);
      const sp = C.enemies.find((e) => e.def.kind === 'spiderchapel');
      window.__sp = sp;
      await tp(sp.pos.x - 14, sp.pos.z - 22, undefined, sp.pos.x, sp.pos.z);
      if (sp.brain) sp.brain.p.aggroRange = 60;
      await vsleep(1200);
    },
    cam: (k) => { const h = hero(), sp = window.__sp, e = ease(k); cam.position.set(h.x - 3.5 + e, h.y + 1.6 + e * 0.6, h.z - 4.5); cam.lookAt((h.x + sp.pos.x) / 2, sp.pos.y + 6, (h.z + sp.pos.z) / 2 + 4); },
    events: [0.4, 1.6, 2.8, 4.0, 5.2].map((t) => [t, () => { const sp = window.__sp; face(sp.pos.x, sp.pos.z); C.caster.cast('archer', 1, new THREE_V(sp.pos.x, sp.pos.y + 3, sp.pos.z)); }]),
  },
  {
    // Telekinesis: a whole house lifted and thrown.
    name: 'g4-house', dur: 6.5,
    setup: async () => {
      await hero_(2);
      const p0 = hero();
      const b = G.area.breakables.entries.filter((x) => x.state === 'intact' && !x.target.tree && x.target.size >= 4 && x.target.size <= 11)
        .sort((a, c) => Math.hypot(a.x - p0.x, a.z - p0.z) - Math.hypot(c.x - p0.x, c.z - p0.z))[0];
      window.__house = b;
      const sx = b.x - 9, sz = b.z;
      await tp(sx, sz, undefined, b.x, b.z); face(b.x, b.z);
      window.__aim = { x: b.x, y: gy(b.x, b.z) + 1.5, z: b.z };
      const H = C.carry.h, aim0 = H.aimAt.bind(H);
      H.aimAt = () => new THREE_V(window.__aim.x, window.__aim.y - 1.5, window.__aim.z);
      window.__unaim = () => { H.aimAt = aim0; };
      await press('Digit7', 60);
      await vsleep(500);
    },
    cam: (k, t) => {
      const h = hero(), a = window.__aim;
      if (t > 3.1) { a.x += (window.__house.x - 9 + 4 - a.x) * 0.06; a.z += (window.__house.z + 14 - a.z) * 0.06; }
      cam.position.set(h.x - 6.5, h.y + 3.4, h.z + 1.2 + k * 1.5);
      cam.lookAt(a.x, a.y, a.z);
    },
    events: [
      [0.3, () => mouseDown(2)],
      [0.5, () => { if (!C.carry.mind) mouseUp(2); }],
      [0.6, () => { if (!C.carry.mind) mouseDown(2); }],
      [2.4, () => log.push({ lt: C.carry.liftTarget(), hb: (() => { const b = window.__house; return { st: b.state, pend: b.pending.length, brief: b.target.brief, hide: b.target.hide, par: !!b.target.object.parent, r: b.r }; })(), hero: G.party.active.id, slot: G.combat.barSlot, ready: G.combat.spells?.ready?.('wizard', 4), target: C.carry.liftTarget()?.kind, mind: !!C.carry.mind, lifted: G.area.breakables.lifted.size, whole: !!C.carry.mind?.whole, house: window.__house && { x: window.__house.x, z: window.__house.z, size: window.__house.target.size } })],
      [3.6, async () => { mouseDown(0); await frames(2); mouseUp(0); await vsleep(150); mouseUp(2); }],
      [6.3, () => window.__unaim()],
    ],
  },
  // Orlan lifts a vale-knight with Telekinesis and throws him: he punches through a village house and out the far side.
  throwThrough('g10-knight-house', () => {
    const b = G.area.breakables.entries.filter((x) => x.state === 'intact' && /village-house/.test(x.target.id ?? '') && Math.hypot(x.x - 1018, x.z - 941) < 6)[0];
    const y = G.world.groundAt(b.x, b.z);
    return { tx: b.x, tz: b.z, from: { x: b.x + 15, z: b.z }, knight: { x: b.x + 8.5, z: b.z }, to: { x: b.x - 14, z: b.z }, aimY: -5,
      cam: (k) => { cam.position.set(b.x + 1.5 - k * 3, y + 5.5, b.z + 12); cam.lookAt(b.x - k * 3, y + 2.4, b.z); } };
  }),
  // ...and into the giant crowned head in the Dragon's Vale.
  throwThrough('g11-knight-head', () => ({ tx: 915, tz: 920, from: { x: 938, z: 927.7 }, knight: { x: 932.5, z: 925.8 }, to: { x: 915, z: 920 }, aimY: 5,
    cam: (k) => { cam.position.set(935 - k * 1.5, 10, 938.5 - k * 1.5); cam.lookAt(922.5 - k, 9.5 + k * 1.5, 922); } })),
  {
    // Sir Aldric before the moon-shell snail in the Frost March: it fires its green rings, he rolls aside and splits
    // the ground at it.
    name: 'g12-snail', dur: 6.5,
    setup: async () => {
      await hero_(0);
      let sn = null;
      G.scene.traverse((o) => { if (o.name === 'lm:colossus') sn = o; });
      window.__sn = sn;
      const th = sn.rotation.y, dx = Math.sin(th), dz = Math.cos(th);
      const px = sn.position.x + dx * 19, pz = sn.position.z + dz * 19;
      await tp(px, pz, undefined, sn.position.x, sn.position.z);
      face(sn.position.x, sn.position.z);
      window.__snP = { x: px, z: pz, dx, dz };
      await vsleep(1500);
    },
    cam: (k) => {
      const P = window.__snP, h = hero(), sn = window.__sn.position;
      const sx = -P.dz, sz = P.dx;
      cam.position.set(h.x + sx * 6 + P.dx * (4 - k * 1.5), h.y + 2.2 + k * 0.6, h.z + sz * 6 + P.dz * (4 - k * 1.5));
      cam.lookAt((h.x + sn.x) / 2, h.y + 3.5, (h.z + sn.z) / 2);
    },
    events: [
      [1.9, () => { const P = window.__snP; face(hero().x - P.dz * 5, hero().z + P.dx * 5); press('KeyR', 60); }],
      [3.4, () => { const sn = window.__sn.position; face(sn.x, sn.z); C.caster.cast('knight', 0, new THREE_V(sn.x, gy(sn.x, sn.z), sn.z)); }],
    ],
  },
  {
    // Wren: Moonbomb, then an ice wall rising.
    name: 'g5-ice', dur: 5.5,
    setup: async () => {
      await hero_(1);
      await tp(ARENA.x, ARENA.z, undefined, ARENA.x + 11, ARENA.z);
      crowd = [0, 1, 2].map((i) => mob(null, ARENA.x + 11, ARENA.z - 1.5 + i * 1.5)).filter(Boolean);
      await vsleep(800);
    },
    cam: orbit(() => ({ x: ARENA.x + 5, y: gy(ARENA.x, ARENA.z), z: ARENA.z }), 6.4, 2, -Math.PI * 0.66, -Math.PI * 0.5, 1.4),
    events: [
      [0.3, () => C.caster.cast('archer', 0, new THREE_V(ARENA.x + 11, gy(ARENA.x + 11, ARENA.z), ARENA.z))],
      [2.3, () => C.caster.cast('archer', 10, new THREE_V(ARENA.x + 6, gy(ARENA.x + 6, ARENA.z), ARENA.z))],
    ],
  },
  {
    // Wren grows mushrooms under her feet and rises.
    name: 'g6-mushrooms', dur: 5.5,
    setup: async () => { await hero_(1); await tp(ARENA.x - 6, ARENA.z + 6, undefined, ARENA.x - 6, ARENA.z - 10); await vsleep(600); },
    cam: orbit(() => hero(), 7, 0.8, -Math.PI * 0.45, -Math.PI * 0.15, -0.2),
    events: [[0.3, () => keyDown('Space')], [2.8, () => keyDown('KeyW')], [5.3, () => { keyUp('Space'); keyUp('KeyW'); }]],
  },
  {
    // Sir Aldric grabs a mob in his sword hand, swings it, throws it.
    name: 'g7-grab', dur: 5,
    setup: async () => {
      await hero_(0);
      await tp(ARENA.x, ARENA.z + 8, undefined, ARENA.x + 2, ARENA.z + 8);
      foe = mob(null, ARENA.x + 1.4, ARENA.z + 8);
      crowd = [mob(null, ARENA.x + 3.2, ARENA.z + 9.2)].filter(Boolean);
      face(foe.pos.x, foe.pos.z);
      await vsleep(800);
    },
    cam: orbit(() => ({ x: ARENA.x + 1, y: gy(ARENA.x, ARENA.z + 8), z: ARENA.z + 8 }), 3.3, 1.3, -Math.PI * 0.62, -Math.PI * 0.4, 1.2),
    events: [
      [0.3, () => press('KeyG', 60)],
      [1.6, async () => { mouseDown(0); await frames(2); mouseUp(0); }],
      [2.8, async () => { mouseDown(0); await frames(2); mouseUp(0); }],
      [3.9, () => press('KeyG', 60)],
    ],
  },
  vista('s6-outro', 6, [-2, 50], [-30, 40, 70], [-10, 46, 90], [10, 0, -10], [10, 2, -20], 2500),
];

const THREE_V = G.camera.position.constructor;
for (const e of C.enemies) if (e.brain) e.brain.p.aggroRange = 0;
for (const s of SHOTS) await shoot(s);
return { log };
