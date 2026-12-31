//#include lib.js
// The Cobalt Reverie trailer (Z-Axis Awards, 2026-11-18): reel-style slow push-ins over the island, then gameplay.
// The game runs on a virtual 60 fps clock (requestAnimationFrame's timestamp and performance.now), one captured frame
// per tick, each streamed as a 1920x1080 JPEG to scripts/video/receiver.mjs on :4190 (<shot>/<n>.jpg). Headless renders
// slowly; the video is smooth regardless. `window.__only = ['g1-limbs']` records just those shots. `window.__vertical`
// records the reel natively at 1080x1920 (the playtest of 2026-11-18, round 4: "full 9:16, framed on the action", not a
// crop or a letterbox of the wide frame): a portrait canvas, a wider lens, each camera pulled back from what it looks
// at (`vert: { fov, pull, lift }` per shot).
const VERT = !!window.__vertical;
// 60 fps: exactly one fixed game step per frame. The canvas renders supersampled (?capture=2 locks a 2x pixel ratio)
// and each frame is drawn down to the output size with high-quality smoothing (the anti-aliasing), near-lossless.
// (`window.__draft`: half-size frames at 30 fps, for a quick look at a shot before the real take: DRAFT=1 record.sh.)
const DRAFT = !!window.__draft;
const FPS = window.__fps ?? (DRAFT ? 30 : 60), DT = 1000 / FPS, W = (VERT ? 1080 : 1920) / (DRAFT ? 2 : 1), H = (VERT ? 1920 : 1080) / (DRAFT ? 2 : 1);
// A shot's `speed` (0.5 = real slow motion) shrinks the game time per frame: every video frame is a new frame.
let STEP = DT;
const rNow = performance.now.bind(performance);
const rRAF = window.requestAnimationFrame.bind(window);
let V = rNow();
performance.now = () => V;
window.requestAnimationFrame = (cb) => rRAF(() => cb(V));
let pending = 0, rec = null, n = 0, capNext = false, lost = 0;
(function drive() { if (pending < 6) { V += STEP; capNext = true; } rRAF(drive); })();
const R = G.renderer, render0 = R.render.bind(R);
// A take's exposure. The game is graded for a dark room, and its darkest places (the halls, the gorge, a castle at
// night) came out near black in the videos of 2026-12-25. A shot's `expo` multiplies the place's own exposure for
// that take. (The game sets the look every frame: writing the renderer's exposure by hand, as older shots do in
// their setup, never did anything.)
let EXPO = 1;
{ const set0 = R.setLook.bind(R); R.setLook = (l) => set0(EXPO === 1 ? l : { ...l, exposure: l.exposure * EXPO }); }
// A take's glyph size in the text world (`cell`, in pixels of the frame). The game draws a letter 7.5 CSS pixels wide,
// which on a laptop is about 190 columns; a 1920-pixel frame at that size has 256, and a video's compression turns
// letters that small to grey mush. A shot in the Gorge asks for a letter the size a player sees.
let CELL = 0;
// (A shot may still name a cell's width in device px, `cell`: none does since the game's own became the reels' size, 2026-12-27.)
if (R.ascii?.set) { const set0 = R.ascii.set.bind(R.ascii); R.ascii.set = (mix, green, tear, time, cell) => set0(mix, green, tear, time, CELL ? { w: CELL, h: Math.round(CELL * 1.6) } : cell); }
let pins = [], mute = [], muting = false, scan = 0, hide = [], each = [];
// A picture's brightest value (read at 16 by 9: every pixel of it averaged in; an empty picture is 0).
// (Averaged in only at the high quality: the default takes some four pixels a cell, and a dark picture with a few
// small lights in it read as empty, and the frame before it was saved in its place. The review of 2026-12-27.)
let blanks = [], lastK = null;
const tiny = document.createElement('canvas'); tiny.width = 16; tiny.height = 9;
const tinyG = tiny.getContext('2d', { willReadFrequently: true });
tinyG.imageSmoothingEnabled = true; tinyG.imageSmoothingQuality = 'high';
const peak = (src) => { tinyG.clearRect(0, 0, 16, 9); tinyG.drawImage(src, 0, 0, 16, 9); const d = tinyG.getImageData(0, 0, 16, 9).data; let m = 0; for (let i = 0; i < d.length; i += 4) m = Math.max(m, d[i], d[i + 1], d[i + 2]); return m; };
const isBubble = (o) => { const im = o.isSprite && o.renderOrder === 20 && o.material?.map?.image; return !!im && im.width === 512 && im.height === 112; };
R.render = (s, c) => {
  // (An NPC that loads in mid-shot brings its own speech bubble: look again every 20 frames.)
  if (muting && ++scan % 20 === 0) { mute = []; G.scene.traverse((o) => { if (isBubble(o)) mute.push(o); }); }
  for (const b of mute) b.visible = false;
  for (const o of hide) o.visible = false;
  // (A shot's own word on the scene, after the game has moved everything and before the picture is drawn.)
  for (const f of each) f();
  const C0 = G.combat;
  if (C0?.active) { C0.hp.set(C0.active.id, C0.maxOf(C0.active)); C0.poisonLeft = 0; }
  for (const [e, x, z] of pins) if (e.alive && !e.held && !e.thrown) { e.pos.x += (x - e.pos.x) * 0.5; e.pos.z += (z - e.pos.z) * 0.5; if (Math.hypot(e.pos.x - x, e.pos.z - z) > 1.5) { e.pos.x = x; e.pos.z = z; e.pos.y = G.world.heightAt(x, z, hero().y + 3); } }
  render0(s, c);
  if (!rec || !capNext) return;
  capNext = false;
  // A frame the game drew empty with no blackout asked for (found 2026-12-27: frame 101 of the Lune vista in every
  // take of it, one of the slow house throw): the take's log says what it takes to draw it and where the scene's own
  // picture holds a value that is no number; it is drawn again, and if it is empty still the frame before it is saved.
  let empty = false;
  if (n > 0 && !R.shatter?.enabled && peak(R.gl.domElement) < 2) {
    let why = 'no bloom pass', bad = '';
    const bl = R.bloom;
    if (bl) { const on = bl.enabled; bl.enabled = false; render0(s, c); why = peak(R.gl.domElement) < 2 ? 'empty without bloom too' : 'fine without bloom'; bl.enabled = on; }
    try {
      const rt = R.composer.renderTarget1.clone(), gl = R.gl, w = rt.width, h = rt.height, buf = new Uint16Array(w * h * 4);
      gl.setRenderTarget(rt); gl.clear(); gl.render(s, c); gl.readRenderTargetPixels(rt, 0, 0, w, h, buf); gl.setRenderTarget(null); rt.dispose();
      let cnt = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let i = 0; i < buf.length; i += 4) if ((buf[i] & 0x7c00) === 0x7c00 || (buf[i + 1] & 0x7c00) === 0x7c00 || (buf[i + 2] & 0x7c00) === 0x7c00) { const q = i / 4, x = q % w, y = (q / w) | 0; cnt++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      bad = `${cnt} px no number of ${w}x${h}, x ${x0}-${x1}, y up ${y0}-${y1}`;
    } catch (err) { bad = String(err); }
    render0(s, c);
    empty = peak(R.gl.domElement) < 2;
    blanks.push(`${n}: ${why}; ${bad}; drawn again ${empty ? 'empty' : 'fine'}`);
  }
  const k = empty && lastK ? lastK : document.createElement('canvas');
  if (k !== lastK) {
    k.width = W; k.height = H;
    const g = k.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(R.gl.domElement, 0, 0, W, H);
    lastK = k;
  }
  const name = `${rec}/${String(n++).padStart(5, '0')}.jpg`;
  pending++;
  // (A failed upload is tried again: a missing frame would end ffmpeg's image sequence there.)
  const post = (b, left) => fetch(`http://127.0.0.1:4190/${name}`, { method: 'POST', body: b }).then((r) => { if (!r.ok) throw new Error(r.status); })
    .catch(() => (left > 0 ? new Promise((res) => setTimeout(res, 200)).then(() => post(b, left - 1)) : (lost++, null)));
  k.toBlob((b) => post(b, 6).finally(() => pending--), 'image/jpeg', 0.97);
};
// Assets still loading (models, textures, sounds): a shot waits for them, so nothing pops in on camera.
let inflight = 0;
const fetch0 = window.fetch.bind(window);
window.fetch = (u, o) => {
  const asset = !String(u).includes('127.0.0.1:4190');
  if (asset) inflight++;
  return fetch0(u, o).finally(() => { if (asset) inflight--; });
};
const settled = async (max = 20000) => { const t0 = rNow(); let calm = 0; while (rNow() - t0 < max && calm < 6) { calm = inflight === 0 ? calm + 1 : 0; await new Promise((r) => setTimeout(r, 100)); } return inflight; };
const vsleep = async (ms) => { const t = V + ms; while (V < t) await new Promise((r) => rRAF(r)); };
// A left click the game is sure to see: held for three steps of the game's clock. (Held for two frames of the page,
// as it was, a click was lost whenever the frames waiting to be saved held the clock still for those two frames: the
// game reads the button once per step. Found 2026-12-26: a skeleton fell with no swing at it.)
const click = async (button = 0) => { mouseDown(button); await vsleep(STEP * 3); mouseUp(button); };
const drain = async () => { while (pending > 0) await new Promise((r) => setTimeout(r, 50)); };

await sleep(6000);
const C = G.combat, cam = G.camera;
// Portrait: the game's own resize is held off (it would put the wide canvas back), the lens widened, and every lookAt
// remembered so the camera can be drawn back along its line of sight.
let looked = null;
if (VERT) {
  window.addEventListener('resize', (e) => e.stopImmediatePropagation(), true);
  G.renderer.resize(W, H);
  const look0 = cam.lookAt.bind(cam);
  cam.lookAt = (x, y, z) => { looked = typeof x === 'number' ? [x, y, z] : [x.x, x.y, x.z]; look0(x, y, z); };
}
// (No pull by default: drawn back, trees, roofs and pillars kept coming between the camera and the action.)
const VERT_FOV = 74, VERT_PULL = 1;
const verticalize = (s) => {
  if (!VERT) return;
  const v = s.vert ?? {};
  cam.aspect = 9 / 16; cam.fov = v.fov ?? VERT_FOV; cam.updateProjectionMatrix();
  if (!looked) return;
  const [x, y, z] = looked, k = v.pull ?? VERT_PULL;
  cam.position.set(x + (cam.position.x - x) * k, y + (cam.position.y - y) * k + (v.lift ?? 0), z + (cam.position.z - z) * k);
  cam.lookAt(x, y + (v.lift ?? 0) * 0.3, z);
};
const FOV0 = cam.fov;
const ease = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const gy = (x, z) => G.world.heightAt(x, z, 200);
const log = [];

/** The plants (every instanced set but the grass) within `r` of (x, z) taken away: what stood between a camera and its subject. */
function thin(x, z, r) {
  const M4 = cam.matrixWorld.constructor, V3 = cam.position.constructor;
  const m = new M4(), p = new V3(), none = new M4().makeScale(0, 0, 0);
  let n = 0;
  G.scene.traverse((o) => {
    if (!o.isInstancedMesh || o === G.area.grass?.mesh) return;
    o.updateWorldMatrix(true, false);
    let changed = false;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m);
      p.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld);
      if (Math.hypot(p.x - x, p.z - z) < r) { o.setMatrixAt(i, none); changed = true; n++; }
    }
    if (changed) o.instanceMatrix.needsUpdate = true;
  });
  return n;
}

/**
 * Where a blow goes. The game aims a swing where the camera looks, and a shot's camera looks at the scene from the
 * side: so the hero swung past his mark (the playtest of 2026-12-26: "when the soldier attacks he should be facing
 * the skeleton"). `aim(e)` points the game's aim from the hero at `e` (a mob, or any { x, z }) for as long as the
 * shot lasts; `aim(null)` gives it back to the camera.
 */
const aimRay0 = C.d.aimRay;
function aim(e) {
  if (!e) { C.d.aimRay = aimRay0; return; }
  C.d.aimRay = () => {
    const h = hero(), t = e.pos ?? e, o = cam.position.clone().set(h.x, h.y + 1.4, h.z);
    const d = cam.position.clone().set(t.x - h.x, 0, t.z - h.z);
    if (d.lengthSq() < 1e-6) return aimRay0();
    return { o, d: d.normalize() };
  };
}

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
    pins = []; hide = []; each = []; aim(null);
    EXPO = (window.__expo ?? 1) * (s.expo ?? 1);
    // (A draft is half the size with no supersampling: its glyph cells are a quarter of the take's device pixels.)
    CELL = (s.cell ?? 0) * (DRAFT ? 0.25 : 1);
    if (!VERT) { cam.fov = s.fov ?? FOV0; cam.updateProjectionMatrix(); }
    await s.setup?.();
    mute = [];
    G.scene.traverse((o) => { if (isBubble(o)) mute.push(o); });
    muting = !s.bubbles;
    if (s.bubbles) mute = [];
    // (The shot's clock starts with its first frame. It used to start before the wait for loading assets, which runs
    // on while virtual time does: a take began a second or two into its own timeline, its early events all at once.)
    let t0 = V;
    const T = () => (V - t0) / 1000;
    G.tpc.update = () => { const k = Math.min(1, T() / s.dur); looked = null; (VERT && s.vcam ? s.vcam : s.cam)(k, T()); verticalize(s); };
    const ev = [...(s.events ?? [])].sort((a, b) => a[0] - b[0]);
    await new Promise((r) => rRAF(r)); await new Promise((r) => rRAF(r));
    const still = await settled();
    if (still) log.push({ shot: s.name, stillLoading: still });
    log.push({ at: s.name, hero: [hero().x, hero().y, hero().z].map((v) => +v.toFixed(1)), cam: cam.position.toArray().map((v) => +v.toFixed(1)), foe: foe && [foe.def.kind, +foe.pos.x.toFixed(1), +foe.pos.y.toFixed(1), +foe.pos.z.toFixed(1)] });
    t0 = V;
    rec = s.name + (window.__suffix ?? ''); n = 0; lost = 0; blanks = []; lastK = null; STEP = DT * (window.__speed ?? s.speed ?? 1);
    while (T() < s.dur) {
      while (ev.length && ev[0][0] <= T()) { const [, fn] = ev.shift(); try { await fn(); } catch (err) { log.push({ shot: s.name, err: String(err) }); } }
      await new Promise((r) => rRAF(r));
    }
    rec = null; STEP = DT;
    await drain();
    log.push(blanks.length ? { shot: s.name, frames: n, lost, black: blanks } : { shot: s.name, frames: n, lost });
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
 * Orlan (hero 3) lifts a mob (`more.kind`, a vale-knight unless said) with Telekinesis and throws him at `to`: `plan()`
 * (run once the place has loaded) gives where Orlan stands, where the mob is set down, where the throw lands and the
 * camera.
 */
const throwThrough = (name, plan, more = {}) => ({
  name, dur: 5.5, ...more,
  setup: async () => {
    await hero_(2);
    let P = plan();
    await tp(P.from.x, P.from.z, undefined, P.tx, P.tz);
    const kind = more.kind ?? 'vale-knight';
    await waitFor(() => C.enemies.some((m) => m.def.kind === kind && m.model && m.alive), 20000);
    P = plan();
    window.__P = P; window.__g11hit = false;
    foe = mob(kind, P.knight.x, P.knight.z);
    face(P.tx, P.tz);
    const H = C.carry.h, aim0 = H.aimAt.bind(H), look0 = H.lookDir.bind(H);
    window.__aim = new THREE_V(P.knight.x, gy(P.knight.x, P.knight.z), P.knight.z);
    H.aimAt = () => window.__aim;
    const L = Math.hypot(P.tx - P.from.x, P.tz - P.from.z);
    H.lookDir = () => new THREE_V((P.tx - P.from.x) / L, 0, (P.tz - P.from.z) / L);
    window.__unaim = () => { H.aimAt = aim0; H.lookDir = look0; };
    // (No pointers in the picture, the playtest of 2026-12-26, the third: the ring where a throw would land and the
    // glow under what Telekinesis would lift next are the player's aids, and lay on the grass with nobody in them.)
    C.carry.throwPreview = () => null;
    C.carry.glowTarget = () => null;
    await press('Digit7', 60);
    G.renderer.gl.toneMappingExposure = 1.6;
    more.after?.(P);
    await vsleep(700);
  },
  cam: (k) => window.__P.cam(k),
  events: [
    [0.2, () => mouseDown(2)],
    [0.4, () => { if (!C.carry.mind) mouseUp(2); }],
    [0.5, () => { if (!C.carry.mind) mouseDown(2); }],
    [0.9, () => { pins = []; }],
    [0.95, () => log.push({ lt: C.carry.liftTarget()?.kind, mind: !!C.carry.mind, slot: G.combat.barSlot, hero: G.party.active.id, foe: foe && [foe.def.kind, +foe.pos.x.toFixed(1), +foe.pos.z.toFixed(1), foe.held], aim: [window.__aim.x, window.__aim.z] })],
    // (After the throw he picks another slot: Telekinesis lays a glow under whatever it would lift next while it is
    // the picked one, and that ring lay on the ground through the rest of the take.)
    [1.7, async () => { const P = window.__P; window.__aim = new THREE_V(P.to.x, G.world.groundAt(P.to.x, P.to.z) + (P.aimY ?? 0), P.to.z); await click(); await vsleep(150); mouseUp(2); await press('Digit1', 60); }],
    [2.4, () => log.push({ shot: name, foe: foe && [+foe.pos.x.toFixed(1), +foe.pos.y.toFixed(1), +foe.pos.z.toFixed(1), !!foe.thrown, foe.through] })],
    // (Where he came down, from the middle of what he was thrown at: beyond a house, at the foot of the stone head.)
    [4.6, () => log.push({ shot: name, landed: foe && [+(foe.pos.x - window.__P.tx).toFixed(1), +(foe.pos.z - window.__P.tz).toFixed(1)], y: foe && +foe.pos.y.toFixed(1), alive: foe?.alive, head: window.__head && [window.__head.state, window.__head.chunks?.filter((c) => c.standing).length, window.__head.chunks?.length] })],
    [5.3, () => window.__unaim()],
  ],
});

const ARENA = { x: 1000, z: -8 };
const LANE = { x: 984, z: -19 };
const GRAVE = { x: 0, z: -112 };
let foe = null, crowd = [];
const SHOTS = [
  vista('s1-vortex', 5, [-2, 50], [-2, 21, 44], [3, 16, 31], [24, 1, -8], [20, 2, -10]),
  vista('s2-falls', 3.6, [12, -58], [12, 6, -56], [11, 5, -70], [10, 14, -96], [10, 18, -96]),
  { ...vista('s3-cathedral', 3.6, [28, 18], [28, 8, 18], [38, 6.5, 8], [68, 26, -17], [68, 30, -17]), expo: 1.5 },
  // (The push stops short: since the round-4 scatter a giant mushroom stands 3 m past the old end, and the camera flew
  // into its cap. Same start and aim as the cut the user approved, the castle and aurora framed the same way.)
  // (The coven by the stream throws green orbs at a hero within 14 m: one burst on Wren beside the camera and filled
  // the frame with green, playtest 2026-11-19 round 7. They hold their fire for this shot.)
  ((v) => ({ ...v, setup: async () => { G.area.hooks.shoot = () => {}; await v.setup(); } }))(
    vista('s4-village', 3.6, [-64, 6], [-62, 8, 8], [-65.6, 7.5, 4.4], [-94, 15, -12], [-94, 17, -12])),
  vista('s5-lune', 3.6, [1000, 14], [1000, 33, 26], [1000, 31.5, 14], [1000, 30, -26], [1000, 31, -26], 5000),
  // Round 11: the places added since the first trailer (December 2026), none of them in any earlier cut.
  // The Bone Quarter: the moon in sunglasses over the lowrider and its crowd.
  vista('s7-bones', 4.2, [1010, -1836], [1016, 1.3, -1844], [1010, 1.25, -1842.5], [1000, 7.5, -1840], [1000, 6, -1840], 4500),
  // The Glyph Gorge: the falls, the hut's fire and the river, all drawn as text.
  // (The fourth look, 2026-12-27: "every single animation and pixel is an ascii character". The text world's takes are
  // drawn in cells of 16 device pixels, 8 in the finished 1080p frame: at 12 the letters were specks after the video's
  // compression, and the world read as noise, not as writing.)
  { ...vista('s8-gorge', 4.2, [-1004, 2985], [-1001, 3.5, 2984], [-1000.5, 3.2, 2972], [-1000, 6.5, 2934], [-1000, 7.5, 2934], 4500), expo: 3 },
  {
    // The Star Sea (the fifth look, 2026-12-27 evening): "the lava looks more like fire, and the lava should also go
    // to the end of the shot so you can't see it breaking. on this video shot we shouldn't see end of the map so it
    // looks like a bigger biome ... there should be a few mobs around there like lava mobs". The land stands in a sea
    // of lava now (render/Lava.ts), so the shot is taken from its east shore, looking down it: the lava to the horizon
    // on the right under a galleon, the towers on their crags on the left, and the shore's own mobs between them: a
    // magma troll walking up to the camera, two lava blobs hopping on the shelf, another troll behind.
    name: 's9-starsea', dur: 5,
    setup: async () => {
      await tp(1000, -840);
      G.tpc.update = () => { cam.position.set(1045.5, 2.6, -872); cam.lookAt(1046.5, 2.6, -900); };
      await vsleep(4500);
    },
    events: [[0, () => {
      // (Each set off on a walk of its own with the take's first frame: a calm mob walks its patrol, a blob hops it.
      // Wren waits at the street's north end, out of the frame and of their sight.)
      const used = new Set();
      const walk = (kind, from, to) => {
        const e = C.enemies.filter((m) => m.alive && m.def.kind === kind && !used.has(m)).sort((p, q) => dist2(p.pos, { x: from[0], z: from[1] }) - dist2(q.pos, { x: from[0], z: from[1] }))[0];
        if (!e) return;
        used.add(e);
        e.pos.x = from[0]; e.pos.z = from[1]; e.pos.y = G.world.heightAt(from[0], from[1], 3);
        e.spawn = { ...e.spawn, x: from[0], z: from[1], patrol: [from, to] }; e.leg = 1;
        e.yaw = Math.atan2(to[1] - from[1], to[0] - from[0]);
      };
      walk('magma-troll', [1040.4, -893], [1042.8, -883.8]);
      walk('lava-blob', [1043, -886], [1043.5, -893]);
      walk('lava-blob', [1045, -899], [1044.5, -892]);
      walk('magma-troll', [1034, -905], [1036, -894]);
    }]],
    cam: (k) => { const e = ease(k); cam.position.set(...mix([1045.5, 2.6, -872], [1044.5, 2.0, -879], e)); cam.lookAt(...mix([1046.5, 2.6, -900], [1046.5, 2.9, -902], e)); },
    // (Upright the frame is a third as wide: the troll walked its left edge, half out of it. The camera stands in his
    // road instead, so he comes up the middle with the blobs either side.)
    vcam: (k) => { const e = ease(k); cam.position.set(...mix([1044.6, 2.6, -872], [1043.4, 2.0, -879], e)); cam.lookAt(...mix([1043.2, 2.6, -900], [1043.0, 2.9, -902], e)); },
  },
  // Goblin Hollow: the dragon fountain under the violet moon.
  vista('s10-goblins', 4.2, [-1006, -872], [-1011, 2.4, -870], [-1008.5, 2.6, -874], [-996, 3, -900], [-996, 3.6, -900], 4500),
  {
    // Sir Aldric in the graveyard (playtest 2026-11-29): he takes a sip, and cuts the skeletons that come at him down
    // into heaps of bones. The camera stays on his side: no skeleton turns its back to us.
    // (The playtest of 2026-12-26, the first: "the skeletons are running on one place ... also when the soldier
    // attacks he should be facing the skeleton". They were held on their marks with their hunt on; now each stands off
    // in the dark until its cue and comes in on its own feet, and each blow is aimed at the ones it is for.)
    // (The playtest of 2026-12-26, the second: "there should be a few of them running at him instead of one at a time
    // so that there are many bones getting broken at once and looks like the player also take a bit of damage". Five
    // come at once; the first to reach him lands its own blow (the game's: he flinches, the number pops); his answer
    // breaks every one in reach together, and the stragglers fall to the next.)
    name: 'g1-limbs', dur: 8,
    setup: async () => {
      await hero_(0);
      // (Their models load by the graveyard: stand there first, then bring them out onto open ground.)
      await tp(10, -100, 8);
      const ready = () => C.enemies.filter((m) => m.alive && m.def.kind === 'grave-skeleton' && m.model && dist2(m.pos, { x: 10, z: -105 }) < 150);
      await waitFor(() => ready().length >= 3, 20000);
      // (Three lie in this graveyard. Two more are raised as the graves raise them: the game's own spawn, their own def.)
      const def = ready()[0]?.def;
      for (let i = ready().length; def && i < 5; i++) C.spawnEnemy(def, 12 + i * 1.5, -104, true);
      await waitFor(() => ready().length >= 5, 15000);
      await tp(GRAVE.x, GRAVE.z, 8, GRAVE.x + 3, GRAVE.z);
      const MARKS = window.__marks ?? [[7.4, 0.5], [8.2, -2.3], [8.5, 2.9], [10.4, -1.0], [10.9, 1.9]];
      const pack = MARKS.map(([dx, dz]) => mob('grave-skeleton', GRAVE.x + dx, GRAVE.z + dz)).filter(Boolean);
      foe = pack[0]; crowd = pack.slice(1);
      // (At rest until their cue: no hunt, so they stand and do not run on the spot. On the cue a skeleton's home
      // becomes this ground: its leash is measured from where it rose, and the far ones stopped at the end of it.)
      for (const e of pack) { e.brain.p.aggroRange = 0; e.yaw = Math.atan2(GRAVE.z - e.pos.z, GRAVE.x - e.pos.x); }
      window.__walkIn = (e) => { if (!e?.alive) return; pins = pins.filter((q) => q[0] !== e); e.brain.p.aggroRange = 30; e.spawn.x = GRAVE.x; e.spawn.z = GRAVE.z; };
      C.rnd = () => 0.999;
      // (Two times in five a skeleton leaves an old bone, a skull in a green glow that fills this frame: not in this take.)
      if (!C.loot.__noBone) { const spawn0 = C.loot.spawn.bind(C.loot); C.loot.spawn = (drops, ...rest) => spawn0(drops.filter((d) => (d.itemId ?? d.item ?? d.id) !== 'old-bone'), ...rest); C.loot.__noBone = true; }
      face(GRAVE.x + 3, GRAVE.z);
      aim(foe);
      // The blows that land on him (the game's own damagePlayer: the flinch, the number, the flash), counted.
      window.__hurt = [];
      if (!C.__counted) { const dp = C.damagePlayer.bind(C); C.damagePlayer = (...a) => { const was = C.iframes; dp(...a); if (was <= 0) window.__hurt?.push(V); }; C.__counted = true; }
      // His answer: the player's own click, facing the middle of those in reach, then the blow made sure of on every
      // one of them (struck when they have come to him, not at a second on the clock).
      window.__struck = [];
      const REACH = 3.3;
      let busy = false;
      const strike = async () => {
        busy = true;
        const h = hero(), inReach = () => pack.filter((e) => e.alive && dist2(e.pos, hero()) < REACH);
        const now = inReach();
        const mx = now.reduce((t, e) => t + e.pos.x, 0) / now.length, mz = now.reduce((t, e) => t + e.pos.z, 0) / now.length;
        face(mx, mz); aim({ pos: { x: mx, z: mz } });
        window.__struck.push({ v: V, n: now.length, d: now.map((e) => +dist2(e.pos, h).toFixed(1)) });
        await click();
        await vsleep(260);
        for (const e of inReach()) { e.hp = 1; C.hitEnemy(e, 900, 1, null, 0.5 + Math.random() * 0.5, 0.08, { blow: 'heavy', heavy: true }); }
        await vsleep(520);
        busy = false;
      };
      let first = 0;
      each.push(() => {
        if (busy) return;
        const h = hero(), near = pack.filter((e) => e.alive && dist2(e.pos, h) < REACH - 0.5);
        if (!near.length) return;
        if (!window.__struck.length) {
          // The first blow waits for one of theirs to land on him, with three of them on him (or a second and a half
          // with them at his throat, if none will swing).
          first ||= V;
          if ((window.__hurt.length && near.length >= Math.min(3, pack.length)) || V - first > 2600) void strike();
        } else void strike();
      });
      // Key lights on the camera's side (the moon behind them left the knight a silhouette).
      let PL = null; G.scene.traverse((o) => { if (!PL && o.isPointLight) PL = o.constructor; });
      if (PL) {
        const k1 = new PL(0xd6e2ff, 45, 9, 1.4); k1.position.set(GRAVE.x + 1.2, hero().y + 2.6, GRAVE.z + 2.6); G.scene.add(k1);
        const k2 = new PL(0x9fb8ff, 14, 12, 1.4); k2.position.set(GRAVE.x + 5.5, hero().y + 3, GRAVE.z + 3.4); G.scene.add(k2);
      }
      if (G.rigs[0]) G.rigs[0].sipIn = 99;
      await vsleep(500);
    },
    // (From behind his left shoulder, sweeping round: the skeletons face him, so they face us.)
    cam: orbit(() => { const h = hero(); return { x: h.x + 1.6, y: h.y, z: h.z + 0.2 }; }, 4.9, 1.3, Math.PI * 0.6, Math.PI * 0.5, 0.85),
    // (Upright: closer and level with them. From 4.8 m through a wide lens, looking down, they were small figures in
    // the top of a frame that was half ground.)
    vert: { fov: 74 },
    vcam: orbit(() => { const h = hero(); return { x: h.x + 0.7, y: h.y, z: h.z + 0.3 }; }, 4.5, 1.35, Math.PI * 0.6, Math.PI * 0.52, 1.25),
    events: [
      // A sip first, eyes on the five coming out of the dark together; they are on him as the cup comes down.
      [0.2, () => { window.__v02 = V; if (G.rigs[0]) G.rigs[0].sipIn = 0; }],
      [0.5, () => { for (const e of [foe, ...crowd].slice(0, 3)) window.__walkIn(e); }],
      [1.3, () => { for (const e of crowd.slice(2)) window.__walkIn(e); }],
      [7.8, () => { const t = (v) => +((v - window.__v02) / 1000 + 0.2).toFixed(2); log.push({ g1: 'struck', pack: [foe, ...crowd].length, hurt: window.__hurt.map(t), at: window.__struck.map((k) => [t(k.v), k.n, k.d]), alive: [foe, ...crowd].map((e) => !!e?.alive) }); }],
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
    // Round 10, Sir Aldric's Crimson Domain (DgbdLRHAOSs): the world goes red and black, slashes cut everything inside.
    // (The playtest of 2026-12-26, the third: "it seems like we're using similar locations for some scenes, do this
    // scene in another biome location ... show more bosses and fights". It was the Lune arena, where Earthsplitter is
    // shown. Now in the cathedral's nave, on the Horned Shade who haunts it and the dead he raises.)
    name: 'g14-domain', dur: 7, expo: 1.5,
    setup: async () => {
      await hero_(0);
      await tp(60, 0, undefined, 68, -17);
      const sh = await (async () => { await waitFor(() => C.enemies.some((m) => m.def.kind === 'shade' && m.model && m.alive), 25000); return C.enemies.find((m) => m.def.kind === 'shade' && m.alive); })();
      window.__sh = sh; foe = sh;
      const A = window.__g14 ?? { dx: 9.5, dz: 0.6 };
      await tp(sh.pos.x + A.dx, sh.pos.z + A.dz, sh.pos.y + 2, sh.pos.x, sh.pos.z); face(sh.pos.x, sh.pos.z);
      if (sh.brain) sh.brain.p.aggroRange = 40;
      window.__g14h = { x: hero().x, y: hero().y, z: hero().z };
      log.push({ shade: [+sh.pos.x.toFixed(1), +sh.pos.y.toFixed(1), +sh.pos.z.toFixed(1)], hero: [+hero().x.toFixed(1), +hero().y.toFixed(1), +hero().z.toFixed(1)] });
      await vsleep(900);
    },
    // Down the nave from behind him, the Shade before him; it comes in and up and crosses from his one shoulder to
    // the other as the nave turns red. (Kept between the pillars: an arc out to his side went through one of them,
    // and the picture was a red wall for a second and a half.)
    cam: (k) => {
      const h = window.__g14h, sh = window.__sh, e = ease(k), A = window.__g14cam ?? { back: 5.2, push: 1.7, side: 1.3, cross: 2.4, up: 2.1, rise: 0.9 };
      const dx = sh.pos.x - h.x, dz = sh.pos.z - h.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
      const b = A.back - e * A.push, sd = A.side - e * A.cross;
      cam.position.set(h.x - ux * b - uz * sd, h.y + A.up + e * A.rise, h.z - uz * b + ux * sd);
      cam.lookAt(h.x + ux * L * 0.62, h.y + 2.0, h.z + uz * L * 0.62);
    },
    events: [
      [0.5, () => { const sh = window.__sh; face(sh.pos.x, sh.pos.z); C.caster.cast('knight', 15, new THREE_V(sh.pos.x, G.world.heightAt(sh.pos.x, sh.pos.z, hero().y + 2), sh.pos.z)); }],
      [3.0, () => log.push({ domain: !!C.casting, shadeHp: Math.round(window.__sh.hp) })],
    ],
  },
  {
    // Round 10, Sir Aldric's Gather (DgUujBBOdyv): a bead lifts the ground and a house into a ball of rock, which falls burning.
    name: 'g15-gather', dur: 8.5, expo: 1.5,
    setup: async () => {
      await hero_(0);
      const p0 = hero();
      const every = G.area.breakables.entries.filter((x) => x.state === 'intact');
      const all = every.filter((x) => !x.target.tree && x.target.size >= 4 && x.target.size <= 11);
      const near = all.slice().sort((a, c) => Math.hypot(a.x - p0.x, a.z - p0.z) - Math.hypot(c.x - p0.x, c.z - p0.z)).slice(0, 6);
      // He stands 13 m before a house on open ground, with nothing (a house, a tree) between them or round the camera
      // behind him: the first cut of this shot looked at its house from behind another one and a row of pines.
      let best = null;
      for (const b of near) for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a), from = { x: b.x - ux * 13, z: b.z - uz * 13 };
        if (all.some((o) => Math.hypot(o.x - from.x, o.z - from.z) < o.target.size * 0.5 + 6.5)) continue;
        const inWay = every.filter((o) => { if (o === b) return false; const dx = o.x - from.x, dz = o.z - from.z, along = dx * ux + dz * uz; return along > -10 && along < 12 && Math.abs(dx * uz - dz * ux) < 6.5; }).length;
        const score = -inWay * 3 - Math.abs(gy(from.x, from.z) - gy(b.x, b.z)) * 0.3;
        if (!best || score > best.score) best = { b, from, ux, uz, inWay, score };
      }
      window.__gat = { ...best, y: gy(best.from.x, best.from.z) };
      await tp(best.from.x, best.from.z, undefined, best.b.x, best.b.z);
      face(best.b.x, best.b.z);
      G.renderer.gl.toneMappingExposure = 1.5;
      await vsleep(900);
      log.push({ gather: { inWay: best.inWay, at: [best.from.x, best.from.z].map((v) => +v.toFixed(1)), house: [best.b.x, best.b.z].map((v) => +v.toFixed(1)) } });
    },
    // Behind his right shoulder: he and the house in frame, the ground rising over it and coming down.
    // (It holds its place and only tilts: drawn back and up, a roof behind him came into the right of the frame.)
    cam: (k) => { const g = window.__gat, e = ease(k); cam.position.set(g.from.x - g.ux * 6.5 - g.uz * 2.8, g.y + 3.2, g.from.z - g.uz * 6.5 + g.ux * 2.8); cam.lookAt(g.b.x, g.y + 9.5 - e * 4.5, g.b.z); },
    events: [[0.4, () => { const g = window.__gat; C.caster.cast('knight', 16, new THREE_V(g.b.x, gy(g.b.x, g.b.z), g.b.z)); }]],
  },
  {
    // Round 10, Orlan's Zenith (DgW6VFjhHy_): a sun swells over his staff and is hurled down on the fog beasts.
    // (The playtest of 2026-12-26, the third: every scene in its own place, and more bosses. It was the lily pool,
    // where the fire tornado is shown. Now in the snow of the kingdom's far quarter, hurled at the Spider Chapel.)
    // (The fourth look, 2026-12-27: "the spider house boss should be facing our direction and should throw spider webs
    // at the same time as we throw the sun at him". It stood calmed, its back to Orlan. Now it has seen him: it turns
    // on him, holds its ground, and spits its three webs as the sun leaves his staff; they cross in the air, and the
    // webs catch him as the sun bursts on it.)
    name: 'g16-zenith', dur: 7.5, expo: 1.3, fov: 64,
    setup: async () => {
      await hero_(2);
      await waitFor(() => C.enemies.some((e) => e.def.kind === 'spiderchapel' && e.model), 25000);
      const sp = C.enemies.find((e) => e.def.kind === 'spiderchapel');
      window.__sp = sp;
      const A = window.__g16 ?? { dx: -10, dz: -15 };
      await tp(sp.pos.x + A.dx, sp.pos.z + A.dz, undefined, sp.pos.x, sp.pos.z); face(sp.pos.x, sp.pos.z);
      window.__g16h = { x: hero().x, y: hero().y, z: hero().z, sx: sp.pos.x, sy: sp.pos.y, sz: sp.pos.z };
      // (It holds its ground for the take: a walker that strode off left the sun nothing to fall on. It keeps the
      // range it stands at, and waits with its webs for the sun: `cooldown` is the brain's own wait between attacks.)
      const d0 = Math.hypot(hero().x - sp.pos.x, hero().z - sp.pos.z);
      sp.brain.p.aggroRange = 60; sp.brain.p.preferredRange = d0; sp.brain.p.attackRange = 40;
      sp.brain.cooldown = 99;
      for (const a of sp.def.attacks) a.weight = a.kind === 'web' ? 10 : 0.001;
      sp.provoked = true; if (sp.brain.state === 'idle') { sp.brain.state = 'chase'; sp.brain.stateTime = 0; }
      pins = [[sp, sp.pos.x, sp.pos.z]];
      log.push({ chapel: [+sp.pos.x.toFixed(1), +sp.pos.y.toFixed(1), +sp.pos.z.toFixed(1)], hero: [+hero().x.toFixed(1), +hero().y.toFixed(1), +hero().z.toFixed(1)], h: sp.def.height });
      await vsleep(1000);
    },
    // Low on the snow, back and well off to his left: he at the frame's right with the sun over him, the Chapel whole
    // and face on at the left, and the air between them clear for the webs. (It was at his back: the sun, swelling
    // over his staff, hid the Chapel and its webs behind it.)
    cam: (k) => {
      const h = window.__g16h, e = ease(k), A = window.__g16cam ?? { back: 3.2, side: -5.6, up: 0.55, look: 0.58, lookY: 7.6 };
      const dx = h.sx - h.x, dz = h.sz - h.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
      cam.position.set(h.x - ux * (A.back + e * 1.0) - uz * (A.side - e * 1.2), h.y + A.up + e * 0.5, h.z - uz * (A.back + e * 1.0) + ux * (A.side - e * 1.2));
      cam.lookAt(h.x + ux * L * A.look, h.y + A.lookY, h.z + uz * L * A.look);
    },
    // (Upright the frame is narrow: nearer his back, the Chapel over him.)
    vcam: (k) => {
      const h = window.__g16h, e = ease(k), A = window.__g16vcam ?? { back: 8, side: -5, up: 0.7, look: 0.6, lookY: 12 };
      const dx = h.sx - h.x, dz = h.sz - h.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
      cam.position.set(h.x - ux * (A.back + e * 1.0) - uz * A.side, h.y + A.up + e * 0.5, h.z - uz * (A.back + e * 1.0) + ux * A.side);
      cam.lookAt(h.x + ux * L * A.look, h.y + A.lookY, h.z + uz * L * A.look);
    },
    events: [
      [0.3, () => { const h = window.__g16h; C.caster.cast('wizard', 12, new THREE_V(h.sx, G.world.heightAt(h.sx, h.sz, hero().y + 3), h.sz)); }],
      [window.__g16web ?? 0.7, () => { window.__sp.brain.cooldown = 0; }],
      [5.5, () => log.push({ chapelHp: Math.round(window.__sp.hp), of: window.__sp.def.maxHp })],
    ].concat([0.2, 1.0, 1.6, 2.2, 2.6, 3.0, 3.4, 4.0, 5.0].map((t) => [t, () => { const sp = window.__sp; log.push({ t, st: sp.brain.state, atk: sp.currentAttack?.kind ?? null, yaw: +(sp.yaw ?? 0).toFixed(2), webs: C.projectiles.filter((q) => q.kind === 'web').length, at: [+(sp.pos.x - window.__g16h.sx).toFixed(1), +(sp.pos.z - window.__g16h.sz).toFixed(1)], snared: !!(C.snared > 0 || C.webbed > 0) }); }])),
  },
  {
    // Sir Aldric's Moonfall: a red moon comes down on the graveyard with its meteors, and he splits it.
    name: 'g17-moonfall', dur: 7, expo: 1.2,
    setup: async () => {
      await hero_(0);
      await tp(10, -100, 8);
      await waitFor(() => C.enemies.filter((m) => m.def.kind === 'grave-skeleton' && m.model && dist2(m.pos, { x: 10, z: -105 }) < 30).length >= 2, 20000);
      await tp(GRAVE.x, GRAVE.z, 8, GRAVE.x + 8, GRAVE.z);
      crowd = [[7, 0.5], [8.5, -1.8], [9.5, 1.6]].map(([dx, dz]) => mob('grave-skeleton', GRAVE.x + dx, GRAVE.z + dz)).filter(Boolean);
      face(GRAVE.x + 8, GRAVE.z);
      G.renderer.gl.toneMappingExposure = 1.4;
      await vsleep(900);
    },
    cam: (k) => { const e = ease(k), y = hero().y; cam.position.set(GRAVE.x - 5.5 + e, y + 1.5 + e * 0.6, GRAVE.z + 3.2); cam.lookAt(GRAVE.x + 7, y + 10 - e * 7, GRAVE.z); },
    events: [[0.4, () => C.caster.cast('knight', 14, new THREE_V(GRAVE.x + 8, gy(GRAVE.x + 8, GRAVE.z), GRAVE.z))]],
  },
  {
    // Round 11, Sir Aldric's Worldbreaker (DhGN75ANhdA, the village): both fists crack the air, the street ahead tilts in
    // shards under a starry wedge, and a white-gold blast leaves its houses rubble in a trench. Cast through the game's own
    // path: key 0, then the release of the right mouse (the spell buffer's push), so he plays his cut and is rooted.
    name: 'g20-worldbreak', dur: 8.5, expo: 1.5, fov: 44,
    setup: async () => {
      await hero_(0);
      // Among houses, as the reel has it (DhGN75ANhdA). (The playtest of 2026-12-26, the third: "its in a similar
      // location as other scenes so change up the location here". It was the island's village, where Convergence
      // tears its trench. Now the purple street of the Lune kingdom: he stands at its east end and breaks the world
      // west across its north row, the kingdom's castle and the sky's vortex beyond. There is no digging a canyon
      // out here: the houses go down and the scars glow.)
      const A = window.__wbAt ?? { x: 978, z: 7.5, tx: 945, tz: -4 };
      const L = Math.hypot(A.tx - A.x, A.tz - A.z), best = { from: { x: A.x, z: A.z }, ux: (A.tx - A.x) / L, uz: (A.tz - A.z) / L, n: 1 };
      window.__wb = { ...best, y: gy(best.from.x, best.from.z) };
      await tp(best.from.x, best.from.z, undefined, A.tx, A.tz);
      face(A.tx, A.tz);
      await press('Digit0', 60);
      // (The playtest of 2026-12-26: "this animation looks terrible and nothing like the spell from instagram reel".
      // The reel is seen from close behind the caster, the buildings filling the frame over him; ours was a small
      // dark figure by a campfire from ten metres off. A cold key on his back and shoulders, the camera at his back.)
      let PL = null; G.scene.traverse((o) => { if (!PL && o.isPointLight) PL = o.constructor; });
      if (PL) {
        const w = window.__wb;
        const k1 = new PL(0xd6e2ff, 16, 5.5, 1.3); k1.position.set(w.from.x - w.ux * 3 - w.uz * 1.6, w.y + 3.2, w.from.z - w.uz * 3 + w.ux * 1.6); G.scene.add(k1);
        const k2 = new PL(0x9fb8ff, 7, 5, 1.3); k2.position.set(w.from.x - w.ux * 2.2 + w.uz * 2.4, w.y + 1.8, w.from.z - w.uz * 2.2 - w.ux * 2.4); G.scene.add(k2);
      }
      // (The tall grass at the lens hid his legs and the cracks' foot.)
      thin(best.from.x - best.ux * 3, best.from.z - best.uz * 3, 5);
      await vsleep(1200);
      log.push({ worldbreak: { houses: best.n, at: [best.from.x, window.__wb.y, best.from.z].map((v) => +v.toFixed(1)), slot: C.barSlot } });
    },
    // At his back, a little to his right and over his shoulder, the houses over him; drawn back and up as the frame
    // breaks (the reel's own move), then up over the trench once the blast has gone down it.
    cam: (k, t) => {
      const w = window.__wb, A = window.__wbCam ?? { back: 5.2, side: 0.5, up: 1.75, look: 11, lookUp: 2.9 };
      const e = ease(Math.min(1, Math.max(0, (t - 1.2) / 1.8))), f = ease(Math.min(1, Math.max(0, (t - 3.6) / 2.6)));
      const back = A.back + e * 1.1 + f * 1.5, up = A.up + e * 0.5 + f * 4.2, side = A.side + f * 1.2;
      cam.position.set(w.from.x - w.ux * back - w.uz * side, w.y + up, w.from.z - w.uz * back + w.ux * side);
      cam.lookAt(w.from.x + w.ux * (A.look + f * 3), w.y + A.lookUp - f * 2.4, w.from.z + w.uz * (A.look + f * 3));
    },
    events: [[0.5, () => G.spellBuffer.push(C.barSlot)], [1.2, () => log.push({ worldbreakCast: C.casting?.spellId ?? null })]],
  },
  {
    // Round 11, Orlan's Convergence (DhDfL5aPBKW, DhGU7qWOhUU): a red orb and a blue one spiral into a violet sphere,
    // the screen goes black for a beat, and the sphere tears a glowing trench through the village. Shift+8, then the
    // right mouse's release.
    name: 'g21-convergence', dur: 9.5, expo: 1.5,
    setup: async () => {
      await hero_(2);
      const all = G.area.breakables.entries.filter((x) => x.state === 'intact' && !x.target.tree && x.target.size >= 4);
      // He stands on the green and fires along the heading that passes the most houses.
      const from = { x: -30, z: 62 };
      let best = null;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a);
        const n = all.filter((b) => { const dx = b.x - from.x, dz = b.z - from.z, along = dx * ux + dz * uz; return along > 8 && along < 58 && Math.abs(dx * uz - dz * ux) < 6; }).length;
        if (!best || n > best.n) best = { ux, uz, n };
      }
      window.__cv = { from, ...best, y: gy(from.x, from.z) };
      await tp(from.x, from.z, undefined, from.x + best.ux * 30, from.z + best.uz * 30);
      face(from.x + best.ux * 30, from.z + best.uz * 30);
      keyDown('ShiftLeft'); await press('Digit8', 60); keyUp('ShiftLeft');
      G.renderer.gl.toneMappingExposure = 1.5;
      await vsleep(1000);
      log.push({ convergence: { houses: best.n, slot: C.barSlot } });
    },
    cam: (k, t) => {
      // Behind his shoulder while the orbs close; once the sphere is away, up and along its trench.
      const c = window.__cv, e = ease(Math.min(1, Math.max(0, (t - 2.6) / 3.5)));
      cam.position.set(c.from.x - c.ux * (6 - e * 12) - c.uz * (2.2 + e * 5), c.y + 3 + e * 9, c.from.z - c.uz * (6 - e * 12) + c.ux * (2.2 + e * 5));
      cam.lookAt(c.from.x + c.ux * (12 + e * 22), c.y + 3.2 - e * 4, c.from.z + c.uz * (12 + e * 22));
    },
    events: [[0.5, () => G.spellBuffer.push(C.barSlot)], [1.0, () => log.push({ convergence: C.casting?.spellId ?? null })]],
  },
  {
    // The three heroes, each close for three seconds in the Lune Quarter's light, at work: no cut showed one near
    // enough to know (the review of the videos, 2026-12-25).
    name: 'h1-heroes', dur: 9.6, expo: 1.15,
    setup: async () => {
      await hero_(0);
      // (He faces away from the moon, the camera between: the first try was three small backs against the light.)
      await tp(ARENA.x, ARENA.z + 6, undefined, ARENA.x, ARENA.z - 30);
      face(ARENA.x, ARENA.z - 30);
      window.__fov0 = cam.fov;
      // Key and fill on the camera's side (the sky is the brightest thing in the Quarter: without them, three silhouettes).
      let PL = null; G.scene.traverse((o) => { if (!PL && o.isPointLight) PL = o.constructor; });
      if (PL) {
        const h0 = hero();
        const k1 = new PL(0xfff1e0, 36, 12, 1.3); k1.position.set(h0.x + 1.8, h0.y + 2.6, h0.z - 3.0); G.scene.add(k1);
        const k2 = new PL(0xc8d8ff, 18, 12, 1.3); k2.position.set(h0.x - 2.4, h0.y + 1.6, h0.z - 2.4); G.scene.add(k2);
      }
      await vsleep(1200);
    },
    cam: (k, t) => {
      const h = hero(), part = Math.min(2, Math.floor(t / 3.2)), e = ease(Math.min(1, (t - part * 3.2) / 3.2));
      const a = -Math.PI / 2 + (part % 2 ? 0.5 : -0.5) * (1 - 2 * e) * 0.8, r = 3.4 - e * 0.5;
      if (!VERT) { cam.fov = 30; cam.updateProjectionMatrix(); }
      cam.position.set(h.x + Math.cos(a) * r, h.y + 1.3, h.z + Math.sin(a) * r);
      cam.lookAt(h.x, h.y + 1.05, h.z);
    },
    vert: { fov: 40 },
    // (No blows: a hero swings where the camera looks, which turned all three of them away from it. Each does what he
    // does at rest instead, facing us: Sir Aldric sips, Wren eats his mushroom, Orlan blows a ring.)
    events: [
      [0.0, () => { const r = G.rigs[0]; if (r) { r.sipIn = 99; r.snackIn = 99; if (r.smoke) r.smoke.ringIn = 99; } }],
      [0.5, () => { if (G.rigs[0]) G.rigs[0].sipIn = 0; }],
      [3.2, async () => { await hero_(1); face(ARENA.x, ARENA.z - 30); if (G.rigs[0]) G.rigs[0].snackIn = 0.3; }],
      [6.4, async () => { await hero_(2); face(ARENA.x, ARENA.z - 30); const r = G.rigs[0]; if (r?.smoke) r.smoke.ringIn = 0.3; }],
      [9.4, () => { log.push({ h1: G.party.active.id }); cam.fov = window.__fov0; cam.updateProjectionMatrix(); }],
    ],
  },
  {
    // Round 11, the Glyph Gorge as it is made: the church street drawn plainly, then the frame is rewritten into text
    // and Orlan walks on down it, his fire drawn in letters too. (In the game the place is always text: the plain
    // beginning is held for this shot only, to show what is under the letters.)
    name: 'g24-glyphs', dur: 10, expo: 3.0,
    setup: async () => {
      await hero_(2);
      await tp(-1000, 3024, undefined, -1000, 3047);
      face(-1000, 3047);
      const R = G.renderer, set0 = R.setLook.bind(R);
      window.__plain = true;
      R.setLook = (l) => set0(window.__plain ? { ...l, ascii: 0, exposure: l.exposure * 0.6 } : l);
      // (The Gorge in its own colours: the scene by the pond plays within seconds of his coming, and while it does
      // the text world is drained of them for the typos' sake. The take waits it out, and for the colours to come
      // back; the two it has turned are calmed like every other mob.)
      for (let i = 0; i < 60 && G.typoInfect?.running; i++) await vsleep(1000);
      for (const e of C.enemies) if (e.brain) e.brain.p.aggroRange = 0;
      await vsleep(4500);
      log.push({ g24: 'start', infect: !!G.typoInfect?.running, drain: +R.ascii.uniforms.uDrain.value.toFixed(2) });
    },
    cam: (k) => { const h = hero(), e = ease(k); cam.position.set(h.x - 1.7 - e * 0.5, h.y + 2.4 + e * 0.4, h.z - 4.8 - e * 0.6); cam.lookAt(h.x + 0.3, h.y + 1.5, h.z + 8); },
    events: [
      [1.8, () => { window.__plain = false; }],
      // (He stops short of his own fire: walking on, the second blast filled the whole frame.)
      [3.4, () => keyDown('KeyW')], [5.0, () => keyUp('KeyW')],
      [5.3, () => { const h = hero(); C.caster.cast('wizard', 0, new THREE_V(h.x + 0.5, gy(h.x, h.z + 13) + 1.2, h.z + 13)); }],
      [7.5, () => { const h = hero(); C.caster.cast('wizard', 0, new THREE_V(h.x - 2.5, gy(h.x, h.z + 11) + 1.2, h.z + 11)); }],
      [9.8, () => log.push({ g24: [hero().x, hero().z].map((v) => +v.toFixed(1)), ascii: +(G.renderer.look?.ascii ?? -1).toFixed(2), infect: !!G.typoInfect?.running, drain: +G.renderer.ascii.uniforms.uDrain.value.toFixed(2) })],
    ],
  },
  {
    // Round 11: Convergence fired down the church street of the Glyph Gorge, the orbs, the blackout and the scarred
    // trail all drawn in letters. (The realm is sealed: nothing breaks and nothing is dug here.)
    name: 'g25-glyph-spell', dur: 9, expo: 3.0,
    setup: async () => {
      await hero_(2);
      await tp(-1000, 3041, undefined, -1000, 2990);
      face(-1000, 2990);
      keyDown('ShiftLeft'); await press('Digit8', 60); keyUp('ShiftLeft');
      await vsleep(1500);
      log.push({ g25: { slot: C.barSlot } });
    },
    cam: (k, t) => {
      const h = hero(), e = ease(Math.min(1, Math.max(0, (t - 2.6) / 3.5)));
      cam.position.set(h.x + 2.0 + e * 3, h.y + 2.8 + e * 6, h.z + 5.5 + e * 3);
      cam.lookAt(h.x - 0.4, h.y + 2.6 - e * 2.5, h.z - 10 - e * 16);
    },
    events: [[0.5, () => G.spellBuffer.push(C.barSlot)], [1.0, () => log.push({ g25cast: C.casting?.spellId ?? null })]],
  },
  {
    // Round 11, "The typo wave" (DhGcxAGzOlX): the third wave pours down the church street at Sir Aldric, his blade
    // sets alight the ones it hits, and the fire passes from typo to typo. (Orlan's fire spells were tried first: one
    // cast filled the frame with a single yellow haze for the rest of the take, the horde gone behind it.)
    // (The fifth look, 2026-12-27 evening: "very hard to tell what's going on ... copy exactly how it is on the reels".
    // The reel looks down the road from high up through a long lens, the swordsman at the foot of the frame and the
    // horde filling the rest of it, every body a few dozen letters: so does this, at 28 degrees from 7 m up. The street's
    // own three dokkaebi are stood away behind the camera: the take is the horde against him.)
    name: 'g22-typo-wave', dur: 14, expo: 3.0, fov: 28, vert: { fov: 46 },
    setup: async () => {
      await hero_(0);
      await tp(-1000, 3030, undefined, -1000, 3047);
      face(-1000, 3047);
      for (const [x, z] of [[-1004, 2986], [-1001, 2983], [-1007, 2983]]) mob('dokkaebi', x, z);
      const typos = () => C.enemies.filter((e) => e.def.kind.startsWith('typo') && e.alive && e.summoned);
      window.__typos = typos;
      G.typoWave.knock();
      // The first two waves are cut down as they come; the take begins with the third filling the street.
      await waitFor(() => { const w = G.typoWave.wave; if (w.wave < 2) for (const e of typos()) e.takeDamage(1e6, { x: 0, z: 0 }, 0); return w.wave >= 2 && w.phase === 'wave'; }, 90000, 100);
      await waitFor(() => typos().length >= 22, 40000, 100);
      await vsleep(300);
      log.push({ wave: G.typoWave.wave.wave, alive: typos().length });
    },
    // (He cannot fall under it: the take is the horde and the fire, not his health bar.)
    // (It goes up the road with him, eased: he cuts his way toward the church, and a camera left where he began showed
    // the fight in the top fifth of the frame over an empty road.)
    cam: (k, t) => {
      const e = ease(k), h = hero(), W = window;
      C.iframes = 5;
      if (W.__g22 === undefined || t < W.__g22.t) W.__g22 = { z: h.z, t };
      W.__g22.z += (h.z - W.__g22.z) * Math.min(1, (t - W.__g22.t) * 2.5); W.__g22.t = t;
      const z = W.__g22.z;
      cam.position.set(-1000.5, 7 - e * 0.5, z - 9 + e * 1.0); cam.lookAt(-1000, 0, z + 5);
    },
    events: [
      ...[3.2, 4.1, 5.0, 5.9, 6.8, 7.7, 8.6, 9.5, 10.4, 11.3, 12.2, 13.1].map((t) => [t, async () => {
        const h = hero(), near = window.__typos().sort((p, q) => dist2(p.pos, h) - dist2(q.pos, h))[0];
        if (near) face(near.pos.x, near.pos.z);
        await click();
      }]),
      [13.5, () => log.push({ left: window.__typos().length, alight: window.__typos().filter((e) => e.status?.aura === 'blood' || e.aura === 'blood').length })],
    ],
  },
  {
    // Round 11, "Typos infect" (Dg-6zsGzvl-): full-colour pilgrims run into the yard by the dark pond, the typos pull
    // them down, red letters spill, and they are overwritten into text and get up as typos.
    name: 'g23-infect', dur: 21, expo: 3.0, fov: 40, vert: { fov: 52 },
    setup: async () => {
      await hero_(0);
      await tp(-1002, 3028, undefined, -1014, 3040);
      await vsleep(1500);
      log.push({ infect: G.typoInfect.start() });
      // (The Gorge plays this scene by itself to whoever comes by the pond, and a take's set-up can outlast its first
      // bites: what that one spilled is dried at once, or it lies fading by the pond while this one begins. Seen in
      // the landscape take of 2026-12-28: red letters at the pond's edge for the first three seconds.)
      const left = G.typoInfect.d?.spill;
      if (left?.live) { log.push({ leftover: left.live }); left.fade(0.001); }
    },
    // (Over the pond, as the reel: the black water in the foreground, the yard's south bank six metres off. A long
    // lens, or the people are specks: it follows the two in from the left, then closes on where they fall. Upright
    // there is room for one: the one tackled.)
    // (The playtest of 2026-12-26, the third: "this zombie scene isn't very clear that they are zombies and that
    // there is blood coming out". Seven metres off and low, the one pulled down was a few cells of text. Once he is
    // down the camera comes in over him from the pond's side, as the reel's does: the typos on him, the red letters
    // spreading under him, his colours going to text, fill the picture.)
    cam: (k, t) => {
      const st = G.typoInfect.state?.()?.victims ?? [], v = st.filter((q) => q.x !== null);
      const both = v.length ? [v.reduce((a, q) => a + q.x, 0) / v.length, v.reduce((a, q) => a + q.z, 0) / v.length] : [-1013.75, 3042];
      const one = st[0] && st[0].x !== null ? [st[0].x, st[0].z] : both;
      const A = window.__g23cam ?? { from: 3.4, over: 1.8, side: 1.5, up: 3.1, back: 3.7 };
      const b = ease(Math.max(0, Math.min(1, (t - A.from) / A.over)));
      // (Once he is a typo the scene has no victim to give: the camera stays where he rose.)
      const held = window.__g23 && !v.length;
      const to = held ? [window.__g23.x, window.__g23.z] : [both[0] + (one[0] - both[0]) * b, both[1] + (one[1] - both[1]) * b];
      const L = (window.__g23 ??= { x: to[0], z: to[1], t });
      const f = 1 - Math.exp(-Math.max(0, t - L.t) * 4); L.x += (to[0] - L.x) * f; L.z += (to[1] - L.z) * f; L.t = t;
      const m = (p, q) => p + (q - p) * b;
      cam.position.set(m(-1013.2, L.x + A.side), m(2.4, A.up), m(3034.6, L.z - A.back)); cam.lookAt(L.x, m(0.9, 0.45), L.z);
    },
    vcam: (k, t) => {
      const e = ease(Math.min(1, t / 14)), a = G.typoInfect.state?.()?.victims?.[0];
      const to = a && a.x !== null ? [a.x, a.z] : [-1016.5, 3042.5];
      const L = (window.__g23 ??= { x: to[0], z: to[1], t });
      const f = 1 - Math.exp(-Math.max(0, t - L.t) * 4); L.x += (to[0] - L.x) * f; L.z += (to[1] - L.z) * f; L.t = t;
      cam.position.set(-1015.6 - e * 0.3, 2.4 - e * 0.4, 3036.2 + e * 0.6); cam.lookAt(L.x, 0.9, L.z);
    },
    events: [[8, () => log.push({ infectAt8: G.typoInfect.state?.()?.victims?.map((v) => [v.phase, +v.k.toFixed(2)]) })], [20, () => log.push({ infectEnd: G.typoInfect.state?.()?.phase })]],
  },
  {
    // Orlan opens a black hole in a castle and it tears the castle apart block by block: the whole castle in frame, the
    // hole over it, to the end (playtest 2026-11-18: the crush was cut off and the camera sat too far right).
    name: 'g3-castle', dur: 8.5, expo: 1.7,
    setup: async () => {
      await hero_(2);
      await tp(-66, 4, undefined, -94, -12);
      G.renderer.gl.toneMappingExposure = 1.85;
      await vsleep(1200);
    },
    cam: (k) => { const e = ease(k); cam.position.set(-61 - e * 8, 25 - e * 2.5, 24 - e * 10); cam.lookAt(-94.5, 19.5 + e * 1.5, -12); },
    events: [
      [0.3, () => C.caster.cast('wizard', 1, new THREE_V(-93, gy(-93, -12) - 4, -12))],
      [7.5, () => log.push({ castle: G.area.breakables.near(-94, -12, 4).map((b) => [b.target.id, b.state]) })],
    ],
  },
  {
    // Orlan's fire tornado through a pack of fog beasts by the lily pool under the falls (the user's frame 03.38.24).
    name: 'g8-tornado', dur: 6, expo: 1.2,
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
    // The Spider Chapel walks the snow at Wren (the user's frame 03.39.30): he shoots, it comes on.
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
    // The Log Giant, who carries the forest ("show more bosses and fights", the third look).
    // (The fourth look, 2026-12-27: "the log thrower boss should throw the log from further distance and the log should
    // break what it hits, so if we're behind a ruin or a building it should hit that object and break it (to show the
    // entire world is destructable)". He stood eight metres from the knight by the stream and his log came down on the
    // grass. Now he throws from his bank, twenty metres off, at Sir Aldric behind the mushroom observatory: the log
    // comes down on its dome and the dome breaks; then the knight comes out round it at him. Two pictures: the giant
    // from near by as he heaves the log up and lets go, then, the log in the air, from behind the knight and off to
    // his left: he at the right in the hut's lee, the hut over him, the giant beyond its other side at the left, the
    // log coming over the dome at us. (Square on to the throw from the west, as first taken, the three were twenty
    // metres apart across the frame and the knight a dark speck; from behind the knight alone the giant was small.)
    name: 'b2-giant', dur: 6.5, expo: 1.4, fov: 48,
    setup: async () => {
      await hero_(0);
      await waitFor(() => C.enemies.some((e) => e.def.kind === 'loggiant' && e.model && e.alive), 25000);
      const gi = C.enemies.find((e) => e.def.kind === 'loggiant' && e.alive);
      window.__gi = gi; foe = gi;
      const B = G.area.breakables, hut = B.entries.find((e) => e.target.id === 'observatory');
      const A = window.__b2 ?? { north: 15.5, west: 6, back: 5.4, side: -0.8 };
      // (The hut's own gnome and the street's watchman stand where the knight shelters, and two beasts graze on the
      // open ground beside it: out of the picture for the take.)
      for (const n of G.area.npcs) if (Math.hypot(n.pos.x - hut.x, n.pos.z - hut.z) < 13) hide.push(n.object);
      for (const e of C.enemies) if (e.def.kind === 'beast' && Math.hypot(e.pos.x - hut.x, e.pos.z - hut.z) < 30) hide.push(e.object);
      // (He holds his bank: gone a few strides to either side as he made ready, the hut hid him or his log missed it.)
      const gx = hut.x - A.west, gz = hut.z - A.north;
      gi.pos.x = gx; gi.pos.z = gz; gi.pos.y = gy(gx, gz); if (gi.home) { gi.home.x = gx; gi.home.z = gz; }
      gi.patrol = null;
      pins.push([gi, gx, gz]);
      await tp(hut.x + A.side, hut.z + A.back, undefined, hut.x, hut.z); face(hut.x, hut.z);
      await vsleep(400);
      // (The hut cut into its blocks before the take: a blow on a building not yet cut waits for the cut, and the log
      // would land a moment before anything fell.)
      for (let i = 0; i < 150 && !B.cut.get(hut); i++) { B.prefetch({ x: hut.x, z: hut.z }, 30); await vsleep(100); }
      window.__b2h = { x: hero().x, y: hero().y, z: hero().z, gx, gz, gy: gi.pos.y, ux: hut.x, uz: hut.z };
      window.__b2cut = null; window.__b2seen = false; window.__b2hit = null;
      gi.brain.p.aggroRange = 34;
      for (const a of gi.def.attacks) a.weight = a.kind === 'logthrow' ? 10 : 0.001;
      // (The graves and toadstools of the plot beside the hut, between the camera and the knight.)
      // (And the white crystal tree by the giant's bank: under his key it burned out a quarter of the frame, he a
      // shadow before it.)
      const cut = thin(hut.x - 7, hut.z + 8, 8.5) + thin(hut.x - 8, hut.z - 9, 4.5);
      let PL = null; G.scene.traverse((o) => { if (!PL && o.isPointLight) PL = o.constructor; });
      if (PL) {
        // (At night he was a dark shape: a cold key on him, one on the hut's dome and one on the knight, as the moon would give.)
        const k1 = new PL(0xcfdcff, window.__b2key ?? 200, 22, 1.3); k1.position.set(gx + 2.5, gi.pos.y + 5.5, gz + 6.5); G.scene.add(k1);
        const k2 = new PL(0xd6e2ff, 60, 20, 1.3); k2.position.set(hut.x - 7, hero().y + 8, hut.z + 3); G.scene.add(k2);
        const k3 = new PL(0xd6e2ff, 60, 11, 1.4); k3.position.set(hero().x - 2.6, hero().y + 2.6, hero().z + 3.0); G.scene.add(k3);
      }
      // (Where his log ends, and what of the hut is left standing after it.)
      const left = () => hut.chunks?.filter((c) => c.standing).length ?? -1;
      each.push(() => {
        const lg = C.projectiles.find((q) => q.kind === 'log' && q.owner === 'enemy');
        if (lg) { window.__b2seen = true; window.__b2last = [+lg.pos.x.toFixed(1), +lg.pos.y.toFixed(1), +lg.pos.z.toFixed(1)]; window.__b2lz = lg.pos.z; }
        else if (window.__b2seen && !window.__b2hit) { window.__b2hit = window.__b2last; log.push({ b2: 'log ended', at: window.__b2last, v: Math.round(V), hut: [+hut.x.toFixed(1), +hut.z.toFixed(1)], state: hut.state, left: left(), of: hut.chunks?.length }); }
      });
      log.push({ giant: [+gi.pos.x.toFixed(1), +gi.pos.y.toFixed(1), +gi.pos.z.toFixed(1)], hero: [+hero().x.toFixed(1), +hero().y.toFixed(1), +hero().z.toFixed(1)], hut: [+hut.x.toFixed(1), +hut.z.toFixed(1), hut.state, !!B.cut.get(hut)], thinned: cut, d: +Math.hypot(hero().x - gx, hero().z - gz).toFixed(1) });
      await vsleep(600);
    },
    cam: (k, t) => {
      const h = window.__b2h, A = window.__b2cam ?? { west: 6.5, south: 9.8, up: 2.3, in: 1.4, look: [1.95, 3.5, -6.1], cutAt: 2.5, near: [3.6, 1.5, 7.8, 3.0, 0.9] };
      // (The cut: once the log is two strides out of his hands.)
      if (window.__b2cut === null && window.__b2seen && window.__b2lz > h.gz + A.cutAt) window.__b2cut = t;
      if (window.__b2cut === null) {
        const n = A.near, e = ease(Math.min(1, t / 1.4));
        cam.position.set(h.gx + n[0], h.gy + n[1], h.gz + n[2] - e * n[4]);
        cam.lookAt(h.gx, h.gy + n[3], h.gz);
        return;
      }
      const e = ease(Math.min(1, (t - window.__b2cut) / 4));
      const px = h.ux - A.west, pz = h.uz + A.south, lx = h.ux + A.look[0], lz = h.uz + A.look[2], L = Math.hypot(lx - px, lz - pz);
      // (A slow push toward the hut as the log comes.)
      cam.position.set(px + ((lx - px) / L) * A.in * e, h.y + A.up + e * 0.3, pz + ((lz - pz) / L) * A.in * e);
      cam.lookAt(lx, h.y + A.look[1], lz);
    },
    events: [
      // (Struck already, as a fight under way: he throws.)
      [0.1, () => { const gi = window.__gi; gi.provoked = true; if (gi.brain.state === 'idle') { gi.brain.state = 'chase'; gi.brain.stateTime = 0; } }],
      // (The dome broken over him, the knight comes out round the hut on the camera's side and goes for the giant.)
      [3.4, () => { const h = window.__b2h; face(h.ux - 6.5, h.uz + 1.5); keyDown('KeyW'); }],
      [4.3, () => { const gi = window.__gi; face(gi.pos.x - 2, gi.pos.z); }],
      [6.4, () => keyUp('KeyW')],
      [6.45, () => log.push({ b2: 'cut at', t: window.__b2cut })],
    ].concat([0.6, 1.2, 1.8, 2.4, 3.0, 3.6, 4.4, 5.4, 6.2].map((t) => [t, () => { const gi = window.__gi, hut = G.area.breakables.entries.find((e) => e.target.id === 'observatory'); log.push({ t, st: gi.brain?.state, atk: gi.currentAttack?.kind ?? null, log: window.__b2last ?? null, hut: hut?.state, left: hut?.chunks?.filter((c) => c.standing).length, h: [+hero().x.toFixed(1), +hero().z.toFixed(1)] }); }])),
  },
  {
    name: 'b1-cyclops', dur: 8.5, expo: 1.5, fov: 46,
    setup: async () => {
      await hero_(1);
      await waitFor(() => C.enemies.some((e) => e.def.kind === 'cyclops' && e.model && e.alive), 25000);
      const cy = C.enemies.find((e) => e.def.kind === 'cyclops' && e.alive);
      window.__cy = cy; foe = cy;
      // (Every mob is calmed before the takes begin, the pool's crocodiles with them: he alone has his eyes back.
      // He minds his own business until he is hit, as in the game.)
      cy.brain.p.aggroRange = 30;
      // On the bank, not in the pool: eleven metres out to the north-east a hero swims, and only his head shows.
      const A = window.__b1 ?? { x: 40, z: 16.5 };
      await tp(A.x, A.z, undefined, cy.pos.x, cy.pos.z); face(cy.pos.x, cy.pos.z);
      await vsleep(500);
      window.__b1h = { x: hero().x, y: hero().y, z: hero().z };
      // (His eye first: of his four moves the beam is the one nobody else has.)
      for (const a of cy.def.attacks) a.weight = a.kind === 'eyebeam' ? 10 : 0.001;
      let PL = null; G.scene.traverse((o) => { if (!PL && o.isPointLight) PL = o.constructor; });
      if (PL) {
        // (At night he was a dark shape on a dark hill: a cold key on his chest and head, as the moon would give.)
        const k1 = new PL(0xcfdcff, window.__b1key ?? 160, 26, 1.3); k1.position.set(cy.pos.x + (hero().x - cy.pos.x) * 0.55 + 3, cy.pos.y + 12, cy.pos.z + (hero().z - cy.pos.z) * 0.55); G.scene.add(k1);
        const k2 = new PL(0xd6e2ff, 22, 8, 1.4); k2.position.set(hero().x + 2.2, hero().y + 2.8, hero().z - 1.6); G.scene.add(k2);
      }
      log.push({ cyclops: [+cy.pos.x.toFixed(1), +cy.pos.y.toFixed(1), +cy.pos.z.toFixed(1)], hero: [+hero().x.toFixed(1), +hero().y.toFixed(1), +hero().z.toFixed(1)] });
      await vsleep(600);
    },
    // From the bank above and behind Wren, the Cyclops in his pool beyond him and the falls behind; it goes sideways
    // along the bank as the beam comes.
    cam: (k) => {
      const h = window.__b1h, cy = window.__cy, e = ease(k), A = window.__b1cam ?? { back: 4.6, side: 2.0, up: 2.1, slide: -1.2, lookY: -0.7 };
      const dx = cy.pos.x - h.x, dz = cy.pos.z - h.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
      const sd = A.side - e * A.slide;
      cam.position.set(h.x - ux * A.back - uz * sd, h.y + A.up + e * 0.6, h.z - uz * A.back + ux * sd);
      cam.lookAt(h.x + ux * L * 0.7, h.y + A.lookY, h.z + uz * L * 0.7);
    },
    // (His moonbomb, then plain arrows: the storm arrow's strike is a white burst a quarter of the frame wide, and
    // the Cyclops lit his eye under it, unseen.)
    events: [0.4, 1.6, 5.4, 6.8].map((t, i) => [t, async () => { const cy = window.__cy; face(cy.pos.x, cy.pos.z); if (i % 2) await click(); else C.caster.cast('archer', 0, new THREE_V(cy.pos.x, cy.pos.y + 3.5, cy.pos.z)); }])
      .concat([2.6, 4.0, 6.0].map((t) => [t, () => { const cy = window.__cy; log.push({ t, cyState: cy.brain?.state, hp: Math.round(cy.hp), atk: cy.currentAttack?.kind ?? null }); }])),
  },
  {
    // The Marsh Sovereign in his mud pool east of the cathedral, his Fog Beasts round him, and Wren's burst: the Trip
    // Volley, ten arrows that go up in a fan and wander in swaying and changing colour, each on a mob of its own.
    // (The fourth look, 2026-12-27: "here instead of fighting the cyclops, show the fight of the boss that is under
    // the mud pond with other creatures around it, and make it fight it with the archers multi arrow ultimate ability
    // of psychodelic arrows". The beasts are his own: he summons them, two at a cast, before the take.)
    name: 'b3-marsh', dur: 8, expo: 1.4, fov: 50,
    setup: async () => {
      await hero_(1);
      await waitFor(() => C.enemies.some((e) => e.def.kind === 'marshdemon' && e.model && e.alive), 25000);
      const md = C.enemies.find((e) => e.def.kind === 'marshdemon' && e.alive);
      window.__md = md; foe = md;
      // On the pool's rim, the mud and its lord below him.
      const A = window.__b3 ?? { dx: 7.6, dz: -7.6 };
      await tp(md.pos.x + A.dx, md.pos.z + A.dz, undefined, md.pos.x, md.pos.z); face(md.pos.x, md.pos.z);
      await vsleep(500);
      const h = window.__b3h = { x: hero().x, y: hero().y, z: hero().z };
      const d0 = Math.hypot(h.x - md.pos.x, h.z - md.pos.z), th = Math.atan2(h.z - md.pos.z, h.x - md.pos.x);
      // (He has seen Wren, and keeps to his mud: the range he stands at is the range he likes.)
      md.brain.p.aggroRange = 30; md.brain.p.preferredRange = d0;
      md.provoked = true; if (md.brain.state === 'idle') { md.brain.state = 'chase'; md.brain.stateTime = 0; }
      pins = [[md, md.pos.x, md.pos.z]];
      for (const a of md.def.attacks) a.weight = a.kind === 'summon' ? 10 : 0.001;
      const pack = () => (C.summoned.get(md.id) ?? []).filter((m) => m.alive);
      const calm = (m) => { m.brain.p.aggroRange = 0; m.provoked = false; if (m.brain.state !== 'idle') { m.brain.state = 'idle'; m.brain.stateTime = 0; } };
      for (let i = 0; i < 220 && pack().length < 4; i++) { if (md.brain.cooldown > 0.15) md.brain.cooldown = 0.15; pack().forEach(calm); await vsleep(100); }
      // (His breath next, and not before its cue.)
      for (const a of md.def.attacks) a.weight = a.kind === 'breath' ? 10 : 0.001;
      for (let i = 0; i < 40 && md.brain.state !== 'chase'; i++) { md.brain.cooldown = 99; pack().forEach(calm); await vsleep(100); }
      md.brain.cooldown = 99;
      // The beasts at the mud's edge round him, ankle-deep: two before him, two at his sides.
      const P = window.__b3pack = pack();
      const B = window.__b3at ?? [[52, 0], [-52, 0], [112, 0], [-112, 0]];
      P.forEach((m, i) => {
        const a = th + (B[i % B.length][0] * Math.PI) / 180;
        let r = 3.5; while (r < 8 && G.world.heightAt(md.pos.x + Math.cos(a) * r, md.pos.z + Math.sin(a) * r, h.y + 3) < (window.__b3deep ?? 3.1)) r += 0.2;
        const x = md.pos.x + Math.cos(a) * r, z = md.pos.z + Math.sin(a) * r;
        m.pos.x = x; m.pos.z = z; m.pos.y = G.world.heightAt(x, z, h.y + 3); if (m.home) { m.home.x = x; m.home.z = z; }
        m.yaw = Math.atan2(h.z - z, h.x - x); calm(m);
      });
      await press('Digit2', 60);
      let PL = null; G.scene.traverse((o) => { if (!PL && o.isPointLight) PL = o.constructor; });
      if (PL) {
        // (A rainy night in a hollow: a cold key over the pool, and one on Wren's back.)
        const k1 = new PL(0xcfdcff, window.__b3key ?? 90, 26, 1.3); k1.position.set(md.pos.x + Math.cos(th) * 4.5, md.pos.y + 8.5, md.pos.z + Math.sin(th) * 4.5); G.scene.add(k1);
        const k2 = new PL(0xd6e2ff, 22, 8, 1.4); k2.position.set(h.x + Math.cos(th) * 2.4, h.y + 2.8, h.z + Math.sin(th) * 2.4); G.scene.add(k2);
      }
      log.push({ others: C.enemies.filter((e) => e.alive && e !== md && !P.includes(e) && Math.hypot(e.pos.x - h.x, e.pos.z - h.z) < 40).map((e) => [e.def.kind, +e.pos.x.toFixed(0), +e.pos.y.toFixed(0), +e.pos.z.toFixed(0), +Math.hypot(e.pos.x - h.x, e.pos.z - h.z).toFixed(0)]) });
      log.push({ marsh: [+md.pos.x.toFixed(1), +md.pos.y.toFixed(1), +md.pos.z.toFixed(1)], hero: [+h.x.toFixed(1), +h.y.toFixed(1), +h.z.toFixed(1)], d: +d0.toFixed(1), pack: P.map((m) => [m.def.kind, +m.pos.x.toFixed(1), +m.pos.y.toFixed(1), +m.pos.z.toFixed(1)]), slot: C.barSlot });
      await vsleep(600);
    },
    // Over Wren's shoulder from the rim, the pool below, as the breath comes; then out to his right and up the bank,
    // the whole pool and the sky over it in frame for the arrows' fan and their way down.
    cam: (k, t) => {
      const h = window.__b3h, md = window.__md;
      const A = window.__b3cam ?? { back: 4.3, side: 1.9, up: 2.0, look: 0.8, lookY: 3.2, back2: 6.2, side2: 6.0, up2: 3.2, look2: 0.62, lookY2: 5.6, from: 1.45, over: 1.3 };
      const dx = md.pos.x - h.x, dz = md.pos.z - h.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
      const e = ease(Math.min(1, Math.max(0, (t - A.from) / A.over))), f = ease(Math.min(1, Math.max(0, (t - 3.4) / 3)));
      const back = A.back + (A.back2 - A.back) * e, side = A.side + (A.side2 - A.side) * e + f * 0.8, up = A.up + (A.up2 - A.up) * e - f * 0.7;
      const look = A.look + (A.look2 - A.look) * e, lookY = A.lookY + (A.lookY2 - A.lookY) * e - f * 1.6;
      cam.position.set(h.x - ux * back - uz * side, h.y + up, h.z - uz * back + ux * side);
      cam.lookAt(h.x + ux * L * look, md.pos.y + lookY, h.z + uz * L * look);
    },
    events: [
      // His breath on Wren first; then the volley, down on him and his beasts in the mud; then they come up the bank.
      [0.25, () => { window.__md.brain.cooldown = 0; }],
      [window.__b3go ?? 3.7, () => { for (const m of window.__b3pack) { m.brain.p.aggroRange = 40; m.provoked = true; m.brain.state = 'chase'; m.brain.stateTime = 0; } }],
      [window.__b3q ?? 1.95, () => { const md = window.__md; C.burstEnergy = 100; face(md.pos.x, md.pos.z); G.spellBuffer.push(C.barSlot); }],
    ].concat([0.2, 1.0, 1.5, 1.9, 2.4, 3.0, 3.6, 4.2, 5.0, 6.0, 7.0].map((t) => [t, () => { const md = window.__md; log.push({ t, st: md.brain.state, atk: md.currentAttack?.kind ?? null, hp: Math.round(md.hp), trip: C.projectiles.filter((q) => q.kind === 'trip').length, burst: C.burstCast?.kind ?? null, pack: window.__b3pack.map((m) => (m.alive ? Math.round(m.hp) : 'x') + ':' + +Math.hypot(m.pos.x - hero().x, m.pos.z - hero().z).toFixed(0)).join(' '), h: [+hero().x.toFixed(1), +hero().z.toFixed(1)] }); }])),
  },
  {
    // Telekinesis: a whole house lifted and thrown.
    // (The camera never moves, the playtest of 2026-11-19: it used to turn after the aim as the house flew, so the
    // collapse came in from the side. It stands where the lift began, framed on both houses: the one lifted and the
    // one it is thrown into.)
    // (Thrown 2 s in, not 3.6: the house hung in its bubble for two and a half seconds with nothing going on.)
    name: 'g4-house', dur: 5.2, expo: 1.5,
    // (Portrait: from beyond the row too, as the landscape take, and farther off: the upright frame is narrow, and
    // both houses are to be in it. No pull.)
    vert: { fov: 70, pull: 1 },
    vcam: (k, t) => {
      const h = window.__g4h, a = window.__aim, L = window.__g4look, T = window.__g4t;
      if (t > 1.5) { a.x += (T.x - a.x) * 0.06; a.z += (T.z - a.z) * 0.06; a.y += (T.y - a.y) * 0.06; }
      const A = window.__g4vcam ?? { dist: 30, up: 6 };
      cam.position.set(L.x + h.fx * A.dist, L.y + A.up, L.z + h.fz * A.dist);
      cam.lookAt(L.x, L.y + 2.5, L.z);
    },
    setup: async () => {
      await hero_(2);
      const p0 = hero();
      const all = G.area.breakables.entries.filter((x) => x.state === 'intact' && !x.target.tree && x.target.size >= 4 && x.target.size <= 11);
      const b = all.slice().sort((a, c) => Math.hypot(a.x - p0.x, a.z - p0.z) - Math.hypot(c.x - p0.x, c.z - p0.z))[0];
      // Thrown into the nearest house (playtest 2026-11-29: it went over a near one to a far one), one far enough off
      // that it flies (not the shed beside it).
      // (The playtest of 2026-12-26, the third: every scene in its own place. It was the island's village, where
      // Convergence tears its trench; now the Bone Quarter's row of houses, under its palms. The house goes into
      // the big drowned house next along the row: the pavilion on the other side is a dome on pillars, and a house
      // thrown at it went through between them.)
      const near = (x) => Math.hypot(x.x - b.x, x.z - b.z);
      const big = G.area.breakables.entries.filter((x) => x !== b && x.state === 'intact' && /drowned-house/.test(x.target.id ?? '') && near(x) > 8 && near(x) < 24).sort((a, c) => near(a) - near(c))[0];
      const t = big ?? all.filter((x) => x !== b && x.target.size >= 5.5 && near(x) > 8).sort((a, c) => near(a) - near(c))[0];
      window.__house = b; window.__target = t;
      // He stands off to the side of the line between them, both houses in front of him.
      const mx = (b.x + t.x) / 2, mz = (b.z + t.z) / 2, lx = t.x - b.x, lz = t.z - b.z, ll = Math.hypot(lx, lz);
      let nx = -lz / ll, nz = lx / ll;
      if (Math.hypot(mx + nx * 10 - p0.x, mz + nz * 10 - p0.z) > Math.hypot(mx - nx * 10 - p0.x, mz - nz * 10 - p0.z)) { nx = -nx; nz = -nz; }
      const sx = mx + nx * 6.5, sz = mz + nz * 6.5;
      await tp(sx, sz, undefined, b.x, b.z); face(b.x, b.z);
      window.__aim = { x: b.x, y: gy(b.x, b.z) + 1.5, z: b.z };
      // (Aimed at its foot and a little short: a throw aimed at its middle carried over it into the next.)
      window.__g4t = { x: t.x - (lx / ll) * 2.5, y: gy(t.x, t.z) - 1, z: t.z - (lz / ll) * 2.5 };
      { const h = hero(); window.__g4h = { x: h.x, y: h.y, z: h.z, fx: -nx, fz: -nz }; }
      window.__g4look = { x: mx, y: gy(mx, mz) + 2.5, z: mz, lx: lx / ll, lz: lz / ll };
      log.push({ g4: 'stage', house: [b.x, b.z], target: [t.x, t.z], hero: [+sx.toFixed(1), +sz.toFixed(1)] });
      G.renderer.gl.toneMappingExposure = 1.5;
      const H = C.carry.h, aim0 = H.aimAt.bind(H);
      H.aimAt = () => new THREE_V(window.__aim.x, window.__aim.y - 1.5, window.__aim.z);
      window.__unaim = () => { H.aimAt = aim0; };
      // (No pointers in the picture: the ring where the throw would land lay on the ground where the house had stood.)
      C.carry.throwPreview = () => null;
      C.carry.glowTarget = () => null;
      await press('Digit7', 60);
      await vsleep(500);
    },
    cam: (k, t) => {
      const h = window.__g4h, a = window.__aim, L = window.__g4look, T = window.__g4t;
      if (t > 1.5) { a.x += (T.x - a.x) * 0.06; a.z += (T.z - a.z) * 0.06; a.y += (T.y - a.y) * 0.06; }
      // (The playtest of 2026-12-26, the third: throws are seen from the side. From behind him in the Bone Quarter a
      // palm stood before the house it was thrown into, and the throw left the picture.) From beyond the row, square
      // on to the throw: the house he lifts at the one side, the house it goes into at the other, he between them in
      // the street; the camera goes along the row with the house as it flies.
      const A = window.__g4cam ?? { dist: 20, up: 4.5, drift: 3 }, e = ease(Math.max(0, Math.min(1, (t - 1.0) / 2.6))) - 0.5;
      cam.position.set(L.x + h.fx * A.dist + L.lx * e * A.drift, L.y + A.up, L.z + h.fz * A.dist + L.lz * e * A.drift);
      cam.lookAt(L.x + L.lx * e * A.drift * 0.8, L.y + 1.5, L.z + L.lz * e * A.drift * 0.8);
    },
    events: [
      [0.3, () => mouseDown(2)],
      [0.5, () => { if (!C.carry.mind) mouseUp(2); }],
      [0.6, () => { if (!C.carry.mind) mouseDown(2); }],
      [1.6, () => log.push({ lt: C.carry.liftTarget(), hb: (() => { const b = window.__house; return { st: b.state, pend: b.pending.length, brief: b.target.brief, hide: b.target.hide, par: !!b.target.object.parent, r: b.r }; })(), hero: G.party.active.id, slot: G.combat.barSlot, ready: G.combat.spells?.ready?.('wizard', 4), target: C.carry.liftTarget()?.kind, mind: !!C.carry.mind, lifted: G.area.breakables.lifted.size, whole: !!C.carry.mind?.whole, house: window.__house && { x: window.__house.x, z: window.__house.z, size: window.__house.target.size } })],
      // (The playtest of 2026-12-26, the third: "after we break the house, the spell circle pointer is still there".
      // It was the glow Telekinesis lays under whatever it would lift next, while its slot is the picked one: once the
      // house has left his mind he picks another slot, and nothing is marked.)
      [2.0, async () => { await click(); await vsleep(150); mouseUp(2); await press('Digit1', 60); }],
      [5.0, () => window.__unaim()],
    ],
  },
  // Orlan lifts a vale-knight with Telekinesis and throws him: he punches through a village house and out the far side.
  throwThrough('g10-knight-house', () => {
    const b = G.area.breakables.entries.filter((x) => x.state === 'intact' && /village-house/.test(x.target.id ?? '') && Math.hypot(x.x - 1018, x.z - 941) < 6)[0];
    const y = G.world.groundAt(b.x, b.z);
    // (The playtest of 2026-12-26: "we don't see the person being thrown at the house from the start, we just see how
    // the house breaks". The camera stood on the house, 12 m off, and the knight was a dark speck that crossed it in
    // a third of a second. Now from beside Orlan: he at the right with the knight held up before him, large, the
    // house beyond; as the knight is thrown the camera goes along with him toward the house, and stays on it.)
    // (The playtest of 2026-12-26, the third: "we throw the mob into the middle of the house, but for some reason the
    // top of the house breaks. also we should see this scene from side view like we had before". The hole is cut
    // where the body flies, and the throw was aimed past the house and under the ground: from three metres up in
    // Orlan's mind the knight was still at the eaves when he reached it, and went through the roof. Aimed at the
    // middle of the wall, as a player's crosshair would be, he comes down to it. And seen from the side, square on to
    // his flight: Orlan at the right with the knight held up before him and the house's wall already in the frame;
    // the camera goes along with him, sideways, and the house ends in its middle as he bursts out of the far wall.)
    // (And after the game's own fix, 2026-12-27: aimed at the ground a metre past the house's middle. A throw brings
    // its body down on the point aimed at: he goes in through the near wall at chest height, across the room, and out
    // by the foot of the far wall onto the grass beyond. Until the fix he stopped inside whatever the aim, a wall
    // taking his speed on every frame, and what he knocked loose was blasted up over the roof on every frame too.)
    let cxs = null;
    return { tx: b.x, tz: b.z, from: { x: b.x + 15, z: b.z }, knight: { x: b.x + 8.5, z: b.z }, to: { x: b.x - 1.0, z: b.z }, aimY: 0,
      cam: (k) => {
        if (VERT) { cam.position.set(b.x + 1.5 - k * 3, y + 5.5, b.z + 12); cam.lookAt(b.x - k * 3, y + 2.4, b.z); return; }
        // (Both ends of the throw in the first picture: Orlan and the knight in his hold at the right, the whole house
        // at the left. The camera went along with the knight in a whip, the house cut off at the frame's edge until
        // he was in it. Now it drifts toward the house as he flies and comes a little nearer, never faster than the
        // eye follows.)
        const A = window.__g10 ?? { cx0: 7.2, cx1: -1.6, lead: 1.0, cz0: 14.5, cz1: 12.5, up: 2.6, look: 2.6, ease: 0.93 };
        const want = Math.max(A.cx1, Math.min(A.cx0, (foe?.thrown || foe?.through ? foe.pos.x - b.x : 99) + A.lead));
        cxs = cxs === null ? A.cx0 : Math.min(cxs, cxs + (want - cxs) * (1 - Math.pow(A.ease, STEP / (1000 / 60))));
        const u = (A.cx0 - cxs) / (A.cx0 - A.cx1), cz = A.cz0 + (A.cz1 - A.cz0) * u;
        cam.position.set(b.x + cxs, y + A.up, b.z + cz);
        cam.lookAt(b.x + cxs, y + A.look, b.z);
      } };
  }, {
    fov: 50, expo: 1.5,
    // (A cold key that goes with the knight: dark plate at night, he was lost against the grass.)
    after: (P) => {
      if (VERT) return;
      let PL = null; G.scene.traverse((o) => { if (!PL && o.isPointLight) PL = o.constructor; });
      if (!PL || !foe) return;
      const k1 = new PL(0xe6dcff, 26, 9, 1.4); G.scene.add(k1);
      // (Out as he goes in: inside the house it turned the breaking roof white.)
      // (And on again as he comes out of its far wall: he and what he brings out with him are seen.)
      each.push(() => { k1.position.set(foe.pos.x + 0.6, foe.pos.y + 2.2, foe.pos.z + 3.2); const dx = foe.pos.x - window.__P.tx; if (dx < 5 && dx > -3.2) k1.intensity *= Math.pow(0.7, STEP / (1000 / 60)); else if (dx <= -3.2) k1.intensity = Math.min(11, k1.intensity + 1.2 * (STEP / (1000 / 60))); });
    },
  }),
  // ...and into the giant crowned head in the Dragon's Vale.
  // (Back in the trailer, the playtest of 2026-12-26, the third: "we had a scene before where we throw a mob into a
  // stone head, bring that scene back".)
  // (The fourth look, 2026-12-27: "the camera should be facing the stone head and the mob that we throw should be
  // another mob from that biome. it should clearly show how when we throw them in the statue, the area of where it hit
  // the statue breaks and the mob goes inside the statue as if it went through it and created a hole". It was a
  // vale-knight, seen from the side with the head in profile at the frame's edge, and he stopped in a shallow crater.
  // Now a Crystal Sentry of the Vale, from behind Orlan with the king's face before us whole; the camera goes in after
  // the sentry and ends on the hole it went in by. In the game a thrown body bores on into the stone now.)
  throwThrough('g11-sentry-head', () => {
    const H = { x: 915, z: 920 }, K = { x: 932.5, z: 925.8 }, F = { x: 938, z: 927.7 };
    const L = Math.hypot(H.x - K.x, H.z - K.z), ux = (H.x - K.x) / L, uz = (H.z - K.z) / L;
    // (Off to Orlan's north side: the face looks east-north-east, and from there it is seen nearly square on.)
    const sx = -uz, sz = ux;
    let cs = null, hit = null;
    return { tx: H.x, tz: H.z, from: F, knight: K, to: H, aimY: window.__g11aim ?? 7,
      cam: () => {
        const A = window.__g11 ?? { back: 5.6, side: 2.3, up: 1.25, look: [923.6, 11.0, 922.7], near: 11.5, reach: 9, ease: 0.95 };
        const y0 = gy(F.x, F.z);
        if (!hit && foe && foe.through > 0) { hit = [foe.pos.x, foe.pos.y + 1, foe.pos.z]; window.__g11hit = true; log.push({ g11: 'in at', at: hit.map((v) => +v.toFixed(1)), v: Math.round(V) }); }
        const at = hit ?? A.look;
        const fu = foe ? (foe.pos.x - K.x) * ux + (foe.pos.z - K.z) * uz : 0;
        const want = hit ? 1 : foe?.thrown ? Math.max(0, Math.min(1, fu / A.reach)) * 0.8 : 0;
        cs = cs === null ? 0 : Math.max(cs, cs + (want - cs) * (1 - Math.pow(A.ease, STEP / (1000 / 60))));
        const e = ease(cs);
        const p0 = [F.x - ux * A.back + sx * A.side, y0 + A.up, F.z - uz * A.back + sz * A.side];
        const p1 = [at[0] - ux * A.near + sx * 1.2, at[1] - 0.6, at[2] - uz * A.near + sz * 1.2];
        const l0 = A.look;
        cam.position.set(p0[0] + (p1[0] - p0[0]) * e, p0[1] + (p1[1] - p0[1]) * e, p0[2] + (p1[2] - p0[2]) * e);
        cam.lookAt(l0[0] + (at[0] - l0[0]) * e, l0[1] + (at[1] - l0[1]) * e, l0[2] + (at[2] - l0[2]) * e);
      } };
  }, {
    kind: 'crystalsentry', fov: 50, expo: 2.0, vert: { fov: 74, pull: 1 },
    after: () => {
      let PL = null; G.scene.traverse((o) => { if (!PL && o.isPointLight) PL = o.constructor; });
      if (!PL || !foe) return;
      // (A cold key that goes with the sentry, and one on the king's face: at night it was a dark shape, and nobody
      // could tell what was thrown into what.)
      const k1 = new PL(0xe6dcff, 30, 10, 1.4); G.scene.add(k1);
      // (Out as it goes in: inside the head it lit the bore's end as a flat pale patch.)
      each.push(() => { k1.position.set(foe.pos.x + 1.6, foe.pos.y + 2.4, foe.pos.z + 0.4); if (window.__g11hit) k1.intensity *= Math.pow(0.6, STEP / (1000 / 60)); });
      const k2 = new PL(0xcfdcff, window.__g11key ?? 150, 34, 1.3); k2.position.set(934, 17, 918); G.scene.add(k2);
      // (The head cut into its blocks before the take: a blow on stone not yet cut waits for the cut.)
      const B = G.area.breakables, head = B.entries.find((e) => e.target.id === 'crowned-head');
      window.__head = head;
      let tries = 0;
      each.push(() => { if (head && !B.cut.get(head) && tries++ < 600) B.prefetch({ x: head.x, z: head.z }, 40); });
      const line = []; for (let d = 0; d <= 12; d += 1.5) line.push(+G.world.heightAt(932.5 + (915 - 932.5) * d / 18.44, 925.8 + (920 - 925.8) * d / 18.44, 200).toFixed(1));
      log.push({ g11: 'plan', head: head && [head.state, !!B.cut.get(head), head.target.solid], line, sentry: foe && [foe.def.kind, +foe.pos.x.toFixed(1), +foe.pos.y.toFixed(1), +foe.pos.z.toFixed(1)] });
    },
  }),
  {
    // Sir Aldric before the moon-shell snail (playtest 2026-11-18, round 4: "the snail shoots first, then the wall blocks
    // its rings, then the wall is thrown back"): its first volley flies at him, he raises a Stone Wall, the next volley
    // breaks on it, and he throws the wall into the snail.
    name: 'g12-snail', dur: 8, fov: 41,
    // (Portrait: from above and behind his shoulder, off to the side the landscape camera stands on. He is low in
    // the frame, the wall across the middle seen at an angle, the snail over its top. Straight behind him, as it was
    // until 2026-12-26, the wall hid the snail it faces.)
    vert: { fov: 76, pull: 1 },
    vcam: (k) => {
      const h = hero(), P = window.__snP, e = ease(k);
      const sx = -P.dz, sz = P.dx;
      const A = window.__snVCam ?? { back: 5.5, side: 5.0, up: 5.6, look: 5.5, lookUp: 2.3 };
      cam.position.set(h.x + P.dx * (A.back - e * 0.8) + sx * A.side, h.y + A.up - e * 0.4, h.z + P.dz * (A.back - e * 0.8) + sz * A.side);
      cam.lookAt(h.x - P.dx * A.look, h.y + A.lookUp, h.z - P.dz * A.look);
      window.__rings = Math.max(window.__rings ?? 0, C.projectiles.filter((p) => p.kind === 'ring').length);
    },
    setup: async () => {
      await hero_(0);
      let sn = null;
      G.scene.traverse((o) => { if (o.name === 'lm:colossus') sn = o; });
      window.__sn = sn;
      // (It crawls a loop over the cliff's edge: held still here, on the rise of its path clear of the pines, facing
      // north down an open lane to him.)
      const fix = { x: 88, z: -110, ry: -0.105 };
      fix.y = G.world.groundAt(fix.x, fix.z) - 0.5;
      const L = G.area.landmarks.find((l) => l.root === sn), up0 = L.update;
      L.update = (dt, p) => { up0(dt, p); sn.position.set(fix.x, fix.y, fix.z); sn.rotation.y = fix.ry; };
      sn.position.set(fix.x, fix.y, fix.z); sn.rotation.y = fix.ry;
      const th = fix.ry, dx = Math.sin(th), dz = Math.cos(th);
      // (17 m: out from beside the big pine at (89, -88), so he stands against the snow.)
      const px = sn.position.x + dx * 17, pz = sn.position.z + dz * 17;
      await tp(px, pz, undefined, sn.position.x, sn.position.z);
      face(sn.position.x, sn.position.z);
      window.__snP = { x: px, z: pz, dx, dz };
      // Its volleys are fired by the shot (its own come every 2.6 s, out of step with the cut): two green rings from its
      // eye stalks, as World.snailBehaviour shoots them.
      window.__volley = () => {
        sn.updateWorldMatrix(true, false);
        for (const t of [[2.1, 6.4, 10], [-2.1, 6.4, 10]]) G.area.hooks.shoot(sn.localToWorld(new THREE_V(...t)), { speed: 14, color: 0x5dff3a, atk: 85, kind: 'ring', size: 1.4, radius: 0.9 });
      };
      // A soft key light on the snail's head and shell, and one on the knight: their shapes read against the night.
      let PL = null; G.scene.traverse((o) => { if (!PL && o.isPointLight) PL = o.constructor; });
      if (PL) {
        const k1 = new PL(0xbfd4ff, 60, 30, 1.4); k1.position.set(sn.position.x + dx * 8 - dz * 6, sn.position.y + 9, sn.position.z + dz * 8 + dx * 6); G.scene.add(k1);
        const k2 = new PL(0xbfd4ff, VERT ? 18 : 9, 10, 1.6); k2.position.set(px - dz * 3, hero().y + 3, pz + dx * 3); G.scene.add(k2);
      }
      await vsleep(1200);
      for (const p of C.projectiles) if (p.kind === 'ring') p.life = 0;
      window.__rings = 0;
    },
    // (The playtest of 2026-11-28: "you can't even tell that it's a snail behind the wall".) Low, three-quarters from
    // the side: the snail's head and eye stalks at the right, the wall in the middle, the knight at the left.
    cam: (k) => {
      const h = hero(), sn = window.__sn.position, P = window.__snP, e = ease(k);
      const sx = -P.dz, sz = P.dx;
      // (The playtest of 2026-12-26: "have a better angle so we can clearly see that it's a wall facing the snail".
      // From the side the wall was seen on its edge, a post. Now from behind his shoulder and well off to one side:
      // the wall's face is wide in the picture, he stands before it, and the snail rises beyond it.)
      const A = window.__snCam ?? { back: 5.5, side: 7.5, up: 2.6, look: 7.0, lookUp: 2.7 };
      cam.position.set(h.x + P.dx * (A.back - e * 0.9) + sx * A.side, h.y + A.up - e * 0.2, h.z + P.dz * (A.back - e * 0.9) + sz * A.side);
      cam.lookAt(h.x - P.dx * A.look, h.y + A.lookUp, h.z - P.dz * A.look);
      const n = C.projectiles.filter((p) => p.kind === 'ring').length;
      window.__rings = Math.max(window.__rings ?? 0, n);
    },
    events: [
      // It shoots first: a volley at him (on him by ~1.1 s).
      [0.4, () => { window.__volley(); log.push({ g12: 'volley', n: C.projectiles.filter((p) => p.kind === 'ring').length, all: C.projectiles.length }); }],
      [0.7, () => log.push({ g12: 'volley+0.3', n: C.projectiles.filter((p) => p.kind === 'ring').map((p) => [+p.pos.x.toFixed(1), +p.pos.y.toFixed(1), +p.pos.z.toFixed(1), +p.life.toFixed(2)]) })],
      // Then the wall, 3.5 m before him toward the snail, and the next volley breaks on it.
      [1.3, () => { const P = window.__snP, h = hero(); face(window.__sn.position.x, window.__sn.position.z); C.caster.cast('knight', 4, new THREE_V(h.x - P.dx * 3.5, gy(h.x - P.dx * 3.5, h.z - P.dz * 3.5), h.z - P.dz * 3.5)); }],
      [2.6, () => log.push({ g12: 'first', rings: window.__rings })],
      [2.9, () => window.__volley()],
      [4.6, () => log.push({ g12: 'wall', up: C.caster.wallUp(), rings: window.__rings })],
      // At its head, at body height (a height query there stands on its 8 m shell, and the wall flew over it).
      [5.0, () => { const sn = window.__sn.position, P = window.__snP; face(sn.x, sn.z); C.caster.kickWall(new THREE_V(sn.x + P.dx * 5.6, G.world.groundAt(sn.x, sn.z) + 0.4, sn.z + P.dz * 5.6)); }],
      [7.5, () => log.push({ g12: 'end', rings: window.__rings, hp: C.hp.get(C.active.id) })],
    ],
  },
  {
    // Down in the Sunken City: Wren walks the drowned street under the big blue fish and their jellyfish lanterns.
    name: 'g13-sunken', dur: 7, expo: 1.2,
    setup: async () => {
      await hero_(1);
      // (The playtest of 2026-12-26: "here we are running through an NPC. Instead we should be running near him but
      // not physically going through him". Bubbles the fishguard walks this street down x -1001 and back up x -997;
      // Wren ran down -1001.2, through him. The folk are solid now, and he runs between the two, two metres from each.)
      await tp(-999, 22, undefined, -999, -10);
      G.renderer.gl.toneMappingExposure = 1.5;
      await vsleep(2500);
    },
    cam: (k) => { const h = hero(), e = ease(k); cam.position.set(h.x + 0.6 - e * 0.3, h.y + 0.9 + e * 0.3, h.z + 4.6 - e * 0.4); cam.lookAt(h.x - 0.3, h.y + 4.6 + e * 1.2, h.z - 12); },
    events: [[0.2, () => { face(-999, -40); keyDown('KeyW'); }], [6.8, () => keyUp('KeyW')]],
  },
  {
    // Wren's fungus walk (playtest 2026-11-18): Space held grows a wall of tiny mushrooms under him; he climbs, runs
    // along its top and climbs again on the run.
    name: 'g6-mushrooms', dur: 7,
    // (The playtest of 2026-12-26, the third: "here also have another location and also try going sideways too
    // instead of just straight". It was the Lune plaza. Now the green of the Goblin Hollow under its moon: the column
    // rises under him, then he rides north and weaves, the wall of mushrooms snaking behind him.)
    setup: async () => {
      await hero_(1);
      const A = window.__g6 ?? { x: -1006, z: -862, tz: -900 };
      await tp(A.x, A.z, undefined, A.x, A.tz); face(A.x, A.tz);
      window.__g6g = gy(A.x, A.z); window.__g6x = A.x;
      await vsleep(800);
    },
    cam: (k) => {
      const h = hero(), g = window.__g6g, X = window.__g6x, e = ease(k), top = Math.max(0, h.y - g);
      const A = window.__g6cam ?? { side: 5.0, back: 5.0, up: 1.2, with: 0.74, look: 0.9 };
      cam.position.set(X + A.side + top * 0.22 - e * 2.5, g + A.up + top * A.with, h.z + A.back + e * 1.0);
      cam.lookAt(X + (h.x - X) * 0.6, g + top * A.look + 1.2, h.z - 2.0);
    },
    events: [
      [0.3, () => keyDown('Space')], [1.6, () => keyUp('Space')],
      [1.9, () => keyDown('KeyW')],
      [2.3, () => keyDown('KeyA')], [3.2, () => { keyUp('KeyA'); keyDown('KeyD'); }], [4.6, () => { keyUp('KeyD'); keyDown('KeyA'); }], [5.6, () => keyUp('KeyA')],
      [3.6, () => keyDown('Space')], [4.4, () => keyUp('Space')],
      [6.4, () => keyUp('KeyW')],
    ],
  },
  // ---- v15 shots (Z-Axis entry refresh, 2026-11-27): co-op, the new bosses, the memories, the Halls ----
  {
    // The three heroes online (the page hosts two loopback guests, ?mpbots=2&mode=coop: Wren and Orlan beside the
    // host's Sir Aldric) before the inn.
    name: 'n1-coop', dur: 6.5, expo: 1.25,
    // (The playtest of 2026-11-28: the bots walked backwards and it was too dark.) The squad at rest, side by side,
    // facing the camera, lit: Sir Aldric sips, Orlan blows a pipe ring, Wren eats his mushroom, the camera easing in.
    // (The playtest of 2026-12-26: "don't have a circle under the characters, and why is the archer standing weirdly,
    // they should be standing near each other straight". They stood on the slope before the inn, each foot planted on
    // its own ground: Wren with a boot on a mushroom, in a squat. Now on the level flagstones of the square, the inn
    // behind them, shoulder to shoulder in one row, the co-op rings under the friends not drawn.)
    setup: async () => {
      await hero_(0);
      await waitFor(() => G.mp?.playing, 20000);
      for (const b of G.mp.bots ?? []) b.n.cast = () => {};
      const P = window.__coopAt ?? { x: 12.5, z: 59.75 }, C0 = window.__coopCam ?? { x: 7.9, z: 57.76 };
      const L = Math.hypot(C0.x - P.x, C0.z - P.z), fx = (C0.x - P.x) / L, fz = (C0.z - P.z) / L;
      window.__cd = { x: P.x, z: P.z, fx, fz };
      await tp(P.x, P.z, undefined, C0.x, C0.z);
      const yaw = Math.atan2(fz, fx);
      // Wren on the hero's right, Orlan on the left (from the camera), a step back: a squad shot.
      // (Four of them: until 2026-12-25 the third friend was set down inside the second, and "up to four friends" showed three.)
      // (Upright too they stand in one row since 2026-12-26, closer together and seen from further back: with one
      // behind a shoulder the fourth was hidden, and "they should be standing near each other straight".)
      // (The playtest of 2026-12-26: "say something like 'select your character' and show only the 3 characters ... or
      // maybe better to say play with friends and show 3 characters". Four stood here, two of them Sir Aldric. Now the
      // three heroes, one of each: the knight in the middle, a friend at either shoulder.)
      const spots = VERT ? [[-0.95, 0], [0.95, 0]] : [[-1.2, 0], [1.2, 0]];
      (G.mp.bots ?? []).forEach((b, i) => { const [off, back] = spots[i] ?? [4.6, 1.8]; b.w.hold(P.x - fz * off - fx * back, P.z + fx * off - fz * back, yaw); });
      // (A bot stands at its host's height, not on its own ground (a real friend sends his own): a hand's breadth
      // under the turf, its feet are planted up from there and its knees bend. Each on the ground under it.)
      for (const b of G.mp.bots ?? []) { const step0 = b.w.step.bind(b.w); b.w.step = (dt, n) => { step0(dt, n); b.w.y = G.world.heightAt(b.w.x, b.w.z, hero().y + 1.2); }; }
      let PL = null; G.scene.traverse((o) => { if (!PL && o.isPointLight) PL = o.constructor; });
      if (PL) {
        const k1 = new PL(0xdde6ff, 70, 14, 1.3); k1.position.set(P.x + fx * 4 - fz * 3, hero().y + 3.5, P.z + fz * 4 + fx * 3); G.scene.add(k1);
        const k2 = new PL(0x9fb8ff, 30, 12, 1.3); k2.position.set(P.x + fx * 3.5 + fz * 4, hero().y + 2.2, P.z + fz * 3.5 - fx * 4); G.scene.add(k2);
        const rim = new PL(0x8fd0ff, 40, 10, 1.4); rim.position.set(P.x - fx * 3, hero().y + 3, P.z - fz * 3); G.scene.add(rim);
      }
      // (No passer-by: the frog who wanders by the inn walked through two takes on 2026-12-25, close to the lens.)
      hide = (G.area.npcs ?? []).filter((n) => Math.hypot(n.pos.x - P.x, n.pos.z - P.z) < 40).map((n) => n.object);
      for (const r of G.mp.remotes?.values() ?? []) if (r.ring) hide.push(r.ring);
      window.__fov0 = cam.fov;
      // (The tall grass in front hid their legs and hands: not in this shot.)
      if (G.area.grass?.mesh) G.area.grass.mesh.visible = false;
      G.renderer.gl.toneMappingExposure = 1.7;
      await vsleep(2500);
      // Nobody idles before the shot starts.
      const rs = [G.rigs[0], ...[...(G.mp.remotes?.values() ?? [])].map((r) => r.shown)].filter(Boolean);
      for (const r of rs) { r.sipIn = 99; r.snackIn = 99; if (r.smoke) r.smoke.ringIn = 99; }
      window.__squad = rs;
      log.push({ n1: 'squad', rigs: rs.map((r) => r.def?.id), bots: (G.mp.bots ?? []).length });
    },
    cam: (k) => {
      const d = window.__cd, h = hero(), e = ease(k);
      const dist = VERT ? 5.3 - e * 0.5 : 4.9 - e * 0.6;
      // (A longer lens from further back: nobody at the edge of a wide one stands straight.)
      if (!VERT) { cam.fov = 46; cam.updateProjectionMatrix(); }
      // (The row's middle. Upright the camera looks above their heads: they stand in the lower half, the inn over them.)
      const side = 0;
      cam.position.set(d.x + d.fx * dist - d.fz * side, h.y + 1.5 - e * 0.1, d.z + d.fz * dist + d.fx * side);
      cam.lookAt(d.x - d.fx * 0.3 - d.fz * side, h.y + (VERT ? 2.3 : 1.05), d.z - d.fz * 0.3 + d.fx * side);
    },
    vert: { fov: 62 },
    events: [
      [0.3, () => { for (const r of window.__squad) if (r.def?.id === 'knight') r.sipIn = 0; }],
      [1.6, () => { for (const r of window.__squad) if (r.smoke) r.smoke.ringIn = 0; }],
      [2.6, () => { for (const r of window.__squad) if (r.def?.id === 'archer') r.snackIn = 0; }],
      [4.4, () => { for (const r of window.__squad) if (r.smoke) r.smoke.ringIn = 0; }],
      [6.3, () => { log.push({ n1: 'end', hero: [hero().x, hero().y, hero().z].map((v) => +v.toFixed(1)) }); cam.fov = window.__fov0; cam.updateProjectionMatrix(); }],
    ],
  },
  {
    // Big Gerald, enraged, seizes Sir Aldric with a tentacle, swings him and throws him (at the drowned church).
    name: 'n2-gerald', dur: 10, expo: 1.15,
    setup: async () => {
      await hero_(0);
      const g = C.enemies.find((e) => e.def.kind === 'octopus');
      window.__g = g;
      await waitFor(() => g.model && g.octo, 25000);
      // Out on the open sand north of his church, held there (2026-12-26: left to his patrol he was wherever the load
      // had let him drift to, once up over the church's roof, once through it: it stood in ruins before the take), the
      // knight a few strides off to one side of him and the camera square to the two of them, the church behind.
      const GX = -1000, GZ = -134, gy0 = G.world.heightAt(GX, GZ, -40);
      g.pos.x = GX; g.pos.z = GZ; g.pos.y = gy0 + 3.2;
      if (g.home) { g.home.x = GX; g.home.z = GZ; }
      pins.push([g, GX, GZ]);
      window.__gf = { x: GX, y: gy0, z: GZ };
      G.teleport(GX + 7.5, G.world.heightAt(GX + 7.5, GZ + 1, -40), GZ + 1, Math.PI);
      await frames(4);
      g.hp = g.def.maxHp * g.hpScale * 0.28;
      // (Calm until the take is running: with his temper up through the wait he had seized and thrown the knight before it.)
      g.brain.p.aggroRange = 0;
      // (The kelp between the camera and the two of them.)
      log.push({ n2: 'kelp out', n: thin(GX + 4, GZ - 12, 9) });
      // Until he takes the knight he looks at him (a flyer faces the way it circles, which here was away from us).
      each.push(() => { if (C.seized || !g.alive) return; g.yaw = Math.atan2(hero().z - g.pos.z, hero().x - g.pos.x); g.object.rotation.y = Math.PI / 2 - g.yaw; });
      // A key light from the camera's side on him (the deep water left him a dark shape).
      { let PL = null; G.scene.traverse((o) => { if (!PL && o.isPointLight) PL = o.constructor; });
        if (PL) { const k1 = new PL(0xbfe0ff, 120, 36, 1.2); k1.position.set(GX + 6, gy0 + 13, GZ - 11); G.scene.add(k1); } }
      await vsleep(1500);
    },
    // (Playtest 2026-11-29: side-on and still, so the grab, the arm winding round him, the swing and the throw all play
    // in one frame; a slow push in. The follow camera lost him behind the arms.)
    cam: (k) => {
      const F = window.__gf, e = ease(k), d = 18 - e * 2;
      cam.position.set(F.x + Math.sin(0.32) * d, F.y + 6.6 - e * 0.6, F.z - Math.cos(0.32) * d);
      cam.lookAt(F.x + 1, F.y + 7.2, F.z);
    },
    vert: { fov: 80 },
    events: [
      ...[0.4, 1.2, 2.0].map((t) => [t, async () => { const g = window.__g.pos; face(g.x, g.z); await click(); }]),
      [2.3, () => { window.__g.brain.p.aggroRange = 40; }],
      [3.2, () => { if (!C.seized) { C.seizeBy(window.__g, 3); log.push({ n2: 'forced seize' }); } else log.push({ n2: 'natural seize' }); }],
      [4.5, () => log.push({ n2: 'mid', seized: !!C.seized, hero: [hero().x, hero().y, hero().z].map((v) => +v.toFixed(1)), g: [window.__g.pos.x, window.__g.pos.y, window.__g.pos.z].map((v) => +v.toFixed(1)) })],
      [9.0, () => log.push({ n2: 'after', hero: [hero().x, hero().y, hero().z].map((v) => +v.toFixed(1)) })],
    ],
  },
  {
    // (n2-coil: the same grab, close on the knight in the coil: his kicks, the arm winding round him, the squeeze.)
    // Big Gerald, enraged, seizes Sir Aldric with a tentacle, swings him and throws him (at the drowned church).
    name: 'n2-coil', dur: 7, expo: 1.5,
    setup: async () => {
      await hero_(0);
      const g = C.enemies.find((e) => e.def.kind === 'octopus');
      window.__g = g;
      await waitFor(() => g.model && g.octo, 25000);
      // Staged as n2-gerald is (2026-12-26): on the open sand north of his church, held there and calm until the take
      // runs. Left to himself with his temper up he seized the knight when he pleased, once before the take began, and
      // the part the cuts use (3.4 to 6 s) showed the throw and the ink instead of the coil.
      const GX = -1000, GZ = -134, gy0 = G.world.heightAt(GX, GZ, -40);
      g.pos.x = GX; g.pos.z = GZ; g.pos.y = gy0 + 3.2;
      if (g.home) { g.home.x = GX; g.home.z = GZ; }
      pins.push([g, GX, GZ]);
      G.teleport(GX + 7.5, G.world.heightAt(GX + 7.5, GZ + 1, -40), GZ + 1, Math.PI);
      await frames(4);
      g.hp = g.def.maxHp * g.hpScale * 0.28;
      g.brain.p.aggroRange = 0;
      // (The camera stands east of the knight and looks west along the church's front: he is held against open
      // water. With the church behind him he was a blue-grey figure on a blue-grey wall.)
      window.__gf = { nx: 1, nz: 0 };
      log.push({ n2: 'kelp out', n: thin(GX + 8, GZ + 3, 10) });
      each.push(() => { if (C.seized || !g.alive) return; g.yaw = Math.atan2(hero().z - g.pos.z, hero().x - g.pos.x); g.object.rotation.y = Math.PI / 2 - g.yaw; });
      // A key light from the camera's side on him (the deep water left him a dark shape).
      { let PL = null; G.scene.traverse((o) => { if (!PL && o.isPointLight) PL = o.constructor; });
        if (PL) { const k1 = new PL(0xbfe0ff, 140, 36, 1.2); k1.position.set(GX + 6, gy0 + 13, GZ - 11); G.scene.add(k1); } }
      G.renderer.gl.toneMappingExposure = 1.8;
      await vsleep(1500);
    },
    // (Playtest 2026-11-29: side-on and still, so the grab, the arm winding round him, the ink from the siphon and the
    // throw all play in one frame; a slow push in. The follow camera lost him behind the arms.)
    cam: (k) => {
      const g = window.__g.pos, h = hero();
      const F = window.__gf ?? (() => { const L = Math.hypot(h.x - g.x, h.z - g.z) || 1; return (window.__gf = { nx: -(h.z - g.z) / L, nz: (h.x - g.x) / L }); })();
      // Close off his side, following him up into the coil (eased: the hold sways). Eased by the take's own time, so
      // a draft at 30 fps follows as a take at 60 does; upright the frame is narrow, so from further and held tighter
      // (he swung out of it to either side).
      const dt = Math.max(0, (k - (window.__gk ?? k)) * 7); window.__gk = k;
      const back = VERT ? 6.4 : 5.2, ap = 1 - Math.exp(-dt * (VERT ? 10 : 6.3)), at = 1 - Math.exp(-dt * (VERT ? 18 : 9.75));
      const want = [h.x + F.nx * back, h.y + 1.4, h.z + F.nz * back];
      const c = window.__gc ?? (window.__gc = want.slice());
      for (let i = 0; i < 3; i++) c[i] += (want[i] - c[i]) * ap;
      cam.position.set(...c);
      const t = window.__gt ?? (window.__gt = [h.x, h.y + 1, h.z]);
      for (const [i, v] of [h.x, h.y + 1, h.z].entries()) t[i] += (v - t[i]) * at;
      cam.lookAt(t[0], t[1], t[2]);
    },
    vert: { fov: 80 },
    events: [
      ...[0.4, 1.2, 2.0].map((t) => [t, async () => { const g = window.__g.pos; face(g.x, g.z); await click(); }]),
      [2.3, () => { window.__g.brain.p.aggroRange = 40; }],
      [3.2, () => { if (!C.seized) { C.seizeBy(window.__g, 3); log.push({ n2: 'forced seize' }); } else log.push({ n2: 'natural seize' }); }],
      [4.5, () => log.push({ n2: 'mid', seized: !!C.seized, hero: [hero().x, hero().y, hero().z].map((v) => +v.toFixed(1)) })],
      [9.0, () => log.push({ n2: 'after', hero: [hero().x, hero().y, hero().z].map((v) => +v.toFixed(1)) })],
    ],
  },
  {
    // A memory comes back (v15, "Who We Were"): the flashback plays on the memory stage. (The letterbox and subtitles are
    // the DOM HUD: the edit draws the bars.)
    name: 'n3-memory', dur: 16,
    setup: async () => { await hero_(0); G.winMemory('crown', true, true); },
    cam: () => {},
    events: [[0.5, () => log.push({ n3: G.flashbacks.active, cam: cam.position.toArray().map((v) => +v.toFixed(1)) })]],
  },
  {
    // The Endless Halls: Wren walks the looping cobalt corridors.
    name: 'n4-halls', dur: 9, expo: 2.4,
    setup: async () => {
      await hero_(1);
      // (A corridor: the longest clear run from the realm's middle, tried along the four axes.)
      const H0 = { x: -1000, z: 2600 };
      let best = null;
      for (const [ox, oz] of [[0, 0], [4, 0], [0, 4], [-4, 0], [0, -4], [4, 4], [-4, -4]]) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x0 = H0.x + ox, z0 = H0.z + oz, y0 = G.world.heightAt(x0, z0, 2);
        let L = 0;
        for (; L < 40; L += 0.5) if (Math.abs(G.world.heightAt(x0 + dx * L, z0 + dz * L, y0 + 0.5) - y0) > 0.3) break;
        if (!best || L > best.L) best = { x0, z0, dx, dz, L };
      }
      window.__hb = best;
      await tp(best.x0, best.z0, 2, best.x0 + best.dx, best.z0 + best.dz);
      G.renderer.gl.toneMappingExposure = 2.1;
      await vsleep(2500);
    },
    cam: (k) => { const h = hero(), b = window.__hb; cam.position.set(h.x - b.dx * 3.4 + b.dz * 0.6, h.y + 1.7, h.z - b.dz * 3.4 - b.dx * 0.6); cam.lookAt(h.x + b.dx * 6, h.y + 1.3, h.z + b.dz * 6); },
    events: [[0.3, () => { const b = window.__hb; face(hero().x + b.dx, hero().z + b.dz); keyDown('KeyW'); }], [8.8, () => keyUp('KeyW')], [8.9, () => log.push({ n4: window.__hb })]],
  },
  {
    // Sir Bonesworth (playtest 2026-11-29): he broods on his throne in the dark, then, asked for it, rises ("You're
    // gonna have to take it from me."), and one blow breaks him into his bones; the crown falls.
    // (The playtest of 2026-12-26: his legs were in the floor and his bones, crown and loot fell into it: the hall's
    // floor is the hall's own mesh now, and he sits on the seat, stands on its step, and falls on the floor. A longer
    // lens and a cold key on him: bone-brown on dark stone, he was hard to find in the frame.)
    // (The playtest of 2026-12-26, the third: "the skeleton king does a weird jump, instead he should walk towards the
    // knight and try to punch him but the knight breaks him in one swing". The game's rise ends in a walk down off the
    // step now; the knight waits six metres off, the king comes to him on his own feet and draws his fist back, and
    // the blow lands in his wind-up. Seen from their side once he walks: both in profile, the hall's length between.)
    // (The fourth look, 2026-12-27: "the skeleton walks too far, he should make a few steps after standing up from
    // the throne and then the knight breaks him". The knight waited 6.2 m from the seat and the king crossed four of
    // them; now he waits 4.7 m off, and the king is down off his step and three strides on when the blow lands.)
    // (The playtest of 2026-12-28: "the skeleton takes too many steps. as soon as he steps of the throne and tries to
    // punch the knight should strike and break him". The knight waits 3.4 m from the seat, inside the king's reach of
    // where he comes down off his step: his kick starts there and then, and the blow lands with his knee up.)
    name: 'n5-bones', dur: 11, bubbles: true, expo: 1.2, fov: 42, vert: { fov: 50 },
    // (Upright: from between the knight and the throne while the king rises, the knight behind the camera; then back
    // past the knight's right shoulder and out to their side as the king comes down, so neither hides the other.
    // From behind the knight, as it was when he stood further off, his back covered the king and the blow.)
    vcam: (k, t) => {
      const s = window.__seat, b = ease(Math.max(0, Math.min(1, (t - 3.1) / 1.5))), m = (p, q) => p + (q - p) * b;
      const V2 = window.__n5vcam ?? { x: 3.4, y: 1.6, z: 5.6, lz: 2.3 };
      // (Once he is broken the view drifts to where his crown comes down: at the frame's edge it was half out of it.)
      const c = ease(Math.max(0, Math.min(1, (t - 5.5) / 1.6)));
      cam.position.set(m(s.x + 0.9, s.x + V2.x), m(s.y + 1.3, s.y + V2.y), m(s.z + 2.9, s.z + V2.z));
      cam.lookAt(m(s.x, s.x - 0.1 + c * 0.45), m(s.y + 1.0, s.y + 1.0 - c * 0.15), m(s.z, s.z + V2.lz - c * 0.45));
    },
    setup: async () => {
      await hero_(0);
      await tp(-1000, 1600, 2);
      await waitFor(() => G.area.crown?.seat && G.area.crown.keeper, 15000);
      const s = G.area.crown.seat;
      window.__seat = s;
      await tp(s.x, s.z + (window.__n5stand ?? 3.4), s.y + 1, s.x, s.z);
      let PL = null; G.scene.traverse((o) => { if (!PL && o.isPointLight) PL = o.constructor; });
      if (PL) { const k1 = new PL(0xd6e2ff, 26, 8, 1.4); k1.position.set(s.x + 1.3, s.y + 2.3, s.z + 2.4); G.scene.add(k1); }
      // (His crown is thrown off him any way round, as loot is: here it comes down on the floor before his throne,
      // in the picture, and not behind it.)
      // (And it lies there for the take: a hero standing within a stride of where it lands takes it at once, and its
      // memory then fills the screen. That is the game's way, and chance in a take: the blow's lunge decides how near
      // he ends. The upright take of 2026-12-26 cut to the memory 0.9 s after he broke.)
      const touching = C.loot.touching.bind(C.loot);
      C.loot.touching = (at, reach) => touching(at, reach).filter((q) => q !== window.__crown);
      let sent = false;
      each.push(() => {
        const p = !sent && C.loot.pickups.find((q) => q.drop.itemId === 'bonesworth-crown');
        if (!p) return;
        sent = true;
        const to = window.__crownTo ?? [1.0, 1.9];
        p.vel.x = (s.x + to[0] - p.pos.x) / 0.85; p.vel.z = (s.z + to[1] - p.pos.z) / 0.85; p.vel.y = 7;
        window.__crown = p;
      });
      // (Four seconds after he breaks he pulls himself together on his throne. Not in this take: it holds on his
      // bones and his crown, and he broke most of a second sooner than he did, so he would be back before its end.)
      each.push(() => { const kf = G.adventures.keeperFight; if (kf && !kf.e.alive) kf.beatenFor = Math.min(kf.beatenFor, 1); });
      await vsleep(2500);
    },
    // (A slow push in on him brooding and rising, low off his right; then round to their side as he walks.)
    cam: (k, t) => {
      const s = window.__seat, a = ease(Math.min(1, t / 3.6)), b = ease(Math.max(0, Math.min(1, (t - 3.4) / 1.6))), m = (p, q) => p + (q - p) * b;
      // (Where it stood for the longer walk, turned toward the throne: a stride nearer the seat it is inside a pillar.)
      const B = window.__n5cam ?? { x: 4.8, z: 4.4, lz: 2.9 };
      // (The knight stands 3.4 m off now: the push-in ends nearer the throne than his sword's point, which poked into
      // the picture from the left.)
      cam.position.set(m(s.x + 2.7 - a * 0.6, s.x + B.x), m(s.y + 0.95 - a * 0.1, s.y + 1.25), m(s.z + 4.6 - a * 1.9, s.z + B.z));
      cam.lookAt(m(s.x - 0.4, s.x - 0.3), m(s.y + 0.85, s.y + 1.0), m(s.z + 0.4, s.z + B.lz));
    },
    events: [
      [0.8, () => G.adventures.challengeKeeper()],
      [4.2, () => log.push({ n5: G.area.crown.keeper.state, fighter: !!G.area.crown.fighter })],
      // One blow, in his wind-up (early enough that his bones lie a while before the take ends).
      [4.2, async () => {
        // (He may still be getting up: wait for the fighter, or a half-speed take swings at nothing and he lives.)
        for (let i = 0; i < 180 && !G.area.crown.fighter?.alive; i++) await vsleep(DT);
        // He is down off his step and within his reach of the knight: his kick winds up, his knee comes up; then the blow.
        const f0 = G.area.crown.fighter;
        for (let i = 0; i < 300 && f0?.alive && f0.brain?.state !== 'windup'; i++) await vsleep(DT);
        log.push({ n5: 'windup', v: Math.round(V), st: f0?.brain?.state, d: f0 && +Math.hypot(f0.pos.x - hero().x, f0.pos.z - hero().z).toFixed(2) });
        for (let i = 0; i < 120 && f0?.alive && f0.brain?.state === 'windup' && f0.brain.stateTime < (window.__n5wind ?? 0.66); i++) await vsleep(DT);
        const f = G.area.crown.fighter, s = window.__seat;
        face(f?.alive ? f.pos.x : s.x, f?.alive ? f.pos.z : s.z);
        aim(f?.alive ? f : s);
        await click();
        await vsleep(260);
        if (f?.alive) { f.hp = 1; C.hitEnemy(f, 900, 1, null, 0.6, 0.08, { blow: 'heavy', heavy: true }); }
        log.push({ n5: 'blow', alive: f?.alive, at: f && [+(f.pos.x - s.x).toFixed(2), +(f.pos.y - s.y).toFixed(2), +(f.pos.z - s.z).toFixed(2)], hero: [+(hero().x - s.x).toFixed(2), +(hero().y - s.y).toFixed(2), +(hero().z - s.z).toFixed(2)] });
      }],
      [9.5, () => { const p = window.__crown, s = window.__seat; log.push({ n5: 'end', alive: G.area.crown.fighter?.alive, state: G.area.crown.keeper.state, crown: p && [+(p.pos.x - s.x).toFixed(2), +(p.pos.y - s.y).toFixed(2), +(p.pos.z - s.z).toFixed(2), p.landed] }); }],
    ],
  },
  {
    // A second Endless Halls corridor, from another corner of the maze.
    name: 'n6-halls', dur: 9, expo: 2.4,
    setup: async () => {
      await hero_(1);
      const H0 = { x: -1012, z: 2612 };
      let best = null;
      for (const [ox, oz] of [[0, 0], [4, 0], [0, 4], [-4, 0], [0, -4], [8, 8]]) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x0 = H0.x + ox, z0 = H0.z + oz, y0 = G.world.heightAt(x0, z0, 2);
        let L = 0;
        for (; L < 40; L += 0.5) if (Math.abs(G.world.heightAt(x0 + dx * L, z0 + dz * L, y0 + 0.5) - y0) > 0.3) break;
        if (!best || L > best.L) best = { x0, z0, dx, dz, L };
      }
      window.__hb = best;
      await tp(best.x0, best.z0, 2, best.x0 + best.dx, best.z0 + best.dz);
      G.renderer.gl.toneMappingExposure = 2.1;
      await vsleep(2500);
    },
    cam: (k) => { const h = hero(), b = window.__hb; cam.position.set(h.x - b.dx * 3.4 - b.dz * 0.6, h.y + 1.7, h.z - b.dz * 3.4 + b.dx * 0.6); cam.lookAt(h.x + b.dx * 6, h.y + 1.3, h.z + b.dz * 6); },
    events: [[0.3, () => { const b = window.__hb; face(hero().x + b.dx, hero().z + b.dz); keyDown('KeyW'); }], [8.8, () => keyUp('KeyW')], [8.9, () => log.push({ n6: window.__hb })]],
  },
  {
    // Wren's mushroom walk, a long take down the Lune plaza's open lane: climb, run along the top, climb again.
    name: 'n7-fungus', dur: 14,
    setup: async () => {
      await hero_(1);
      await tp(962, -19, undefined, 1040, -19); face(1040, -19);
      window.__g6g = gy(962, -19);
      await vsleep(800);
    },
    cam: (k) => {
      const h = hero(), g = window.__g6g, e = ease(k), top = Math.max(0, h.y - g);
      cam.position.set(h.x - 4.5 - e * 1.5, g + 1 + top * 0.5, h.z - 6.5 - top * 0.3);
      cam.lookAt(h.x + 2, g + top * 0.75 + 1.2, h.z);
    },
    events: [
      [0.3, () => keyDown('Space')], [1.8, () => keyUp('Space')],
      [2.1, () => keyDown('KeyW')],
      [3.6, () => keyDown('Space')], [4.6, () => keyUp('Space')],
      [7.0, () => keyDown('Space')], [8.2, () => keyUp('Space')],
      [10.4, () => keyDown('Space')], [11.2, () => keyUp('Space')],
      [13.5, () => keyUp('KeyW')],
      [13.8, () => log.push({ n7: [hero().x, hero().y, hero().z].map((v) => +v.toFixed(1)) })],
    ],
  },
  vista('s6-outro', 6, [-2, 50], [-30, 40, 70], [-10, 46, 90], [10, 0, -10], [10, 2, -20], 2500),
];

/**
 * The song clips (2026-12-31): silent 16 s portrait clips the user posts with a sound added in the app, each four
 * tableaux of 4 s with hard cuts, built like the reference reels they sent (scripts/video/song.py cuts them). A
 * tableau is one subject in the middle of the frame under the sky, the camera near still: it pushes from `a` to `b`
 * looking from `la` to `lb`, at one steady speed (an eased push starts and ends still, and a part cut hard into the
 * next would slow down just before the cut). The hero is taken out of the picture: these are places, not play.
 * `more.stage()` sets the scene (a mob stood where the camera looks), `more.fov` is the lens (50 unless said).
 */
const tableau = (name, stand, a, b, la, lb, more = {}) => ({
  name, dur: 4.2, expo: more.expo, fov: more.fov ?? 50, vert: { fov: more.fov ?? 50 },
  setup: async () => {
    await tp(stand[0], stand[1], stand[2]);
    G.tpc.update = () => { cam.position.set(...a); cam.lookAt(...la); };
    await more.stage?.();
    for (const r of G.rigs) { hide.push(r.root); if (r.trailObject) hide.push(r.trailObject); }
    await vsleep(more.settle ?? 3500);
  },
  events: more.events,
  cam: (k) => { cam.position.set(...mix(a, b, k)); cam.lookAt(...mix(la, lb, k)); },
});
/**
 * A tableau beside a body that may walk (a mob by its kind, the one nearest `who.near`, or one of the folk by id):
 * the camera keeps its place by it, `p.r` metres off at `p.deg` (counted from the body's own facing with `p.front`,
 * read once so a turn of its head does not swing the picture), `p.camH` up, looking `p.lookUp` above its feet. A
 * camera stood on the ground instead would find a patrolling mob anywhere along its beat, or gone from the frame.
 * For a take that must look the same every time: `who.put` stands a mob on a mark, `p.hold` stops it there (below).
 */
const beside = (name, stand, who, p, more = {}) => {
  let body = null, ang = (p.deg * Math.PI) / 180;
  const at = (k) => {
    const o = body?.pos ?? { x: who.near[0], y: stand[2] ?? 0, z: who.near[1] }, r = p.r * (1 - (p.push ?? 0.07) * k);
    cam.position.set(o.x + Math.cos(ang) * r, o.y + p.camH, o.z + Math.sin(ang) * r);
    cam.lookAt(o.x, o.y + p.lookUp + (p.tilt ?? 0) * k, o.z);
  };
  return {
    name, dur: 4.2, expo: more.expo, fov: more.fov ?? 68, vert: { fov: more.fov ?? 68 },
    setup: async () => {
      await tp(stand[0], stand[1], stand[2]);
      G.tpc.update = () => at(0);
      for (const r of G.rigs) { hide.push(r.root); if (r.trailObject) hide.push(r.trailObject); }
      await vsleep(more.settle ?? 3500);
      const far = (m) => Math.hypot(m.pos.x - who.near[0], m.pos.z - who.near[1]);
      body = who.npc ? G.area.npcs.find((n) => n.def.id === who.npc) : C.enemies.filter((m) => m.alive && m.def.kind === who.kind).sort((x, y) => far(x) - far(y))[0];
      if (!body) throw new Error(`${name}: no ${who.npc ?? who.kind} here`);
      // (`who.put` [x, z, facing in degrees], a mob: it is stood on that mark facing that way before the camera reads its
      // facing. A mob on its beat is somewhere else in every take, with something else behind it.)
      if (who.put && !who.npc) {
        const [px, pz, deg] = who.put;
        body.pos.x = body.spawn.x = px; body.pos.z = body.spawn.z = pz;
        if (!body.def.flying) body.pos.y = G.world.heightAt(px, pz, body.pos.y + 3);
        body.yaw = (deg * Math.PI) / 180; body.object.rotation.y = Math.PI / 2 - body.yaw;
      }
      if (p.front) ang += body.yaw ?? Math.PI / 2 - (body.object?.rotation.y ?? 0);
      // (`p.hold`, a mob: it stops on its beat and keeps its facing, so the face the camera came round to stays turned
      // to it for the whole part; left to walk, the blood eye showed its back two seconds in.)
      if (p.hold && !who.npc) {
        const yaw0 = body.yaw;
        body.spawn.patrol = undefined;
        each.push(() => { if (!body.alive) return; body.yaw = yaw0; body.object.rotation.y = Math.PI / 2 - yaw0; });
      }
      log.push({ beside: name, who: who.npc ?? who.kind, at: [body.pos.x, body.pos.y, body.pos.z].map((v) => +v.toFixed(1)), deg: Math.round((ang * 180) / Math.PI) });
      await vsleep(p.hold ? 1500 : 500); // (a stopped mob's walk has to blend out)
    },
    cam: (k) => at(k),
  };
};
const SONG = [
  tableau('md-avenue', [-42, 2545, 3], [-42, 2.4, 2566], [-42, 2.7, 2559], [-42, 7, 2480], [-42, 8, 2480], { fov: 62 }),
  tableau('md-island', [-40, 2530, 3], [-30.63, 6.5, 2536.37], [-32.7, 6.5, 2534.3], [-65, 27, 2502], [-65, 27.0, 2502], { fov: 68 }),
  beside('md-wizard', [66, 2640, 8], { kind: 'trip-wizard', near: [62, 2628] }, { r: 5.4, deg: 60, camH: 0.7, lookUp: 1.05, push: 0.1 }, { fov: 50 }),
  tableau('md-frog', [30, 2520, 3], [37.48, 2.0, 2509.48], [34.85, 2.0, 2506.85], [0, 17, 2472], [0, 18.0, 2472], { fov: 68 }),
  tableau('md-facetree', [84, 2614, 3], [77.34, 3.1, 2607.34], [78.94, 3.1, 2608.94], [104, 13, 2634], [104, 13.0, 2634], { fov: 68 }),
  tableau('ms-street', [-1000, 60, -46], [-1000, -45, 50], [-1000, -44.8, 44], [-1000, -40, -60], [-1000, -39, -60], { fov: 58 }),
  tableau('ms-skull', [-930, -55, -46], [-922.48, -46.8, -51.0], [-924.28, -46.8, -49.96], [-945, -43, -38], [-945, -43.0, -38], { expo: 1.15 }),
  beside('ms-guard', [-990, -52, -46], { kind: 'fish-guard', near: [-994, -60.5] }, { r: 4.0, deg: 60, camH: 0.7, lookUp: 1.5, push: 0.08, tilt: 0.2 }, { fov: 68 }),
  beside('ms-octopus', [-985, -133, -46], { kind: 'octopus', near: [-998.8, -132.9], put: [-998.8, -132.9, -90] }, { r: 21, deg: 0, camH: 2.8, lookUp: 4.4, push: 0.07, front: true, hold: true }, { fov: 68 }),
  tableau('ms-nave', [-1020, -136, -46], [-1026.66, -44.9, -142.66], [-1025.33, -44.9, -141.33], [-1000, -35, -116], [-1000, -35.0, -116], { fov: 68 }),
  tableau('mg-alley', [0, -940, 3], [0, 3, -948], [0, 3.2, -956], [0, 10, -1095], [0, 11, -1095], { fov: 60 }),
  beside('mg-witch', [0, -1070, 3], { kind: 'grave-witch', near: [4.5, -1083] }, { r: 5.2, deg: 120, camH: 0.65, lookUp: 1.0, push: 0.1 }, { fov: 50, expo: 1.15 }),
  beside('mg-necro', [-18, -1076, 3], { kind: 'necromancer', near: [-10, -1084] }, { r: 3.8, deg: 180, camH: 0.8, lookUp: 1.15, push: 0.08 }, { fov: 68, expo: 1.35 }),
  tableau('mg-tower', [-20, -1110, 3], [-32.81, 3.84, -1127.81], [-30.84, 3.84, -1125.84], [0, 16, -1095], [0, 17.0, -1095], { fov: 68 }),
  beside('mg-skeleton', [4, -1072, 3], { kind: 'grave-skeleton', near: [12, -1081] }, { r: 4.8, deg: 180, camH: 1.2, lookUp: 1.05, push: 0.1 }, { fov: 50, expo: 1.2 }),
  tableau('mb-moon', [990, -1800, 3], [972, 3, -1786], [968.5, 3.2, -1786.5], [830, 36, -1812], [830, 38, -1812], { fov: 68 }),
  tableau('mb-lowrider', [1004, -1828, 3], [998.34, 1.2, -1833.82], [998.48, 1.2, -1834.31], [1000, 1.0, -1840], [1000, 1.0, -1840], { fov: 68 }),
  beside('mb-slim', [994, -1776, 3], { npc: 'bones-slim', near: [985, -1781] }, { r: 4.6, deg: 8, camH: 1.3, lookUp: 1.6, push: 0.08, tilt: 0.2 }, { fov: 68 }),
  beside('mb-boss', [1018, -1806, 3], { npc: 'bones-boss', near: [1009, -1810] }, { r: 5.4, deg: 0, camH: 1.3, lookUp: 1.1, push: 0.08, tilt: 0.2 }, { fov: 68, expo: 1.15 }),
  tableau('mk-castle', [925, 30, 26], [930.7, 27.4, 37.7], [928.92, 27.4, 35.92], [901, 38, 8], [901, 38.0, 8], { fov: 68 }),
  tableau('mk-carriage', [940, 10, 26], [935.5, 26.1, 6.83], [935.3, 26.1, 6.48], [933, 26.05, 2.5], [933, 26.05, 2.5], { fov: 62 }),
  beside('mk-cups', [972, 12, 26], { kind: 'diamond-wizard', near: [963.4, 7.7] }, { r: 4.0, deg: 0, camH: 1.0, lookUp: 0.45, push: 0.08 }, { fov: 68, expo: 1.3 }),
  tableau('mk-king', [1006, -84, 26], [1002.8, 26.1, -89.45], [1002.58, 26.1, -89.84], [1000, 26.0, -94.3], [1000, 26.3, -94.3], { fov: 68, expo: 1.1 }),
  tableau('mk-dragon', [1002, -84, 26], [999.07, 26.0, -87.93], [998.51, 26.0, -88.49], [992, 26.0, -95], [992, 26.0, -95], { fov: 68 }),
  beside('mk-spider', [1000, 96, 30], { kind: 'spiderchapel', near: [978.4, 100.1] }, { r: 37, deg: 52, camH: 2.2, lookUp: 15.4, push: 0.05 }, { fov: 68 }),
  tableau('mk-plague', [976, 60, 28], [980.9, 27.2, 64.9], [981.27, 27.2, 64.9], [985.5, 27.0, 64.9], [985.5, 27.0, 64.9], { fov: 62, expo: 1.15 }),
  tableau('mk-monk', [1002, 24, 26], [1005.7, 25.3, 28.52], [1005.88, 25.3, 28.83], [1008, 25.1, 32.5], [1008, 25.1, 32.5], { fov: 62 }),
  beside('mk-hermit', [986, 52, 26], { kind: 'brazier-hermit', near: [980, 44] }, { r: 4.0, deg: 60, camH: 0.67, lookUp: 1.05, push: 0.08, tilt: 0.2 }, { fov: 68 }),
  tableau('mv-village', [1010, 975, 3], [1006, 2.2, 992], [1005.8, 2.4, 986], [1004, 4, 930], [1004, 5, 930], { fov: 68 }),
  tableau('mv-head', [935, 915, 3], [944.94, 7.5, 911.98], [943.15, 7.5, 912.46], [915, 15.5, 920], [915, 15.5, 920], { fov: 68, expo: 1.6 }),
  tableau('mv-castle', [1085, 940, 3], [1088.99, 7.8, 951.01], [1091.04, 7.8, 948.96], [1130, 20, 910], [1130, 20.0, 910], { fov: 68 }),
  tableau('mv-dragon', [1006, 925, 3], [1000, 2, 931], [1000, 2.2, 927.5], [1000, 8, 892], [1000, 8.6, 892], { fov: 68 }),
  tableau('mt-tower', [1004, -846, 3], [1002, 4, -849], [998.5, 4.2, -850.3], [946, 16, -870], [946, 17, -870], { fov: 68, expo: 1.15 }),
  tableau('mt-galleon', [975, -860, 3], [920.54, 5.9, -844.54], [922.07, 5.9, -846.07], [946, 15, -870], [946, 15.0, -870], { fov: 68, expo: 1.25 }),
  beside('mt-wizard', [996, -900, 3], { npc: 'star-wizard', near: [988, -906] }, { r: 4.6, deg: 0, camH: 1.3, lookUp: 1.15, push: 0.08, tilt: 0.3 }, { fov: 68, expo: 1.3 }),
  tableau('mt-troll', [1004, -862, 3], [1001.5, 0.9, -869], [1000.6, 0.95, -869], [985, 1.7, -869], [985, 1.8, -869], { expo: 1.3, events: [[0, () => { const e = C.enemies.filter((m) => m.alive && m.def.kind === 'magma-troll').sort((p, q) => Math.hypot(p.pos.x - 986, p.pos.z - -869) - Math.hypot(q.pos.x - 986, q.pos.z - -869))[0]; if (e) { e.pos.x = 986; e.pos.z = -869; e.pos.y = G.world.heightAt(986, -869, 3); e.spawn = { ...e.spawn, x: 986, z: -869, patrol: [[986, -869], [998, -869]] }; e.leg = 1; e.yaw = Math.atan2(-869 - -869, 998 - 986); } }]] }),
  beside('mt-blob', [976, -884, 3], { kind: 'lava-blob', near: [968, -890] }, { r: 3.4, deg: 0, camH: 0.5, lookUp: 0.75, push: 0.08 }, { fov: 68, expo: 1.15 }),
  tableau('mm-hall', [-1004, 1608, 3], [-1000, 2.6, 1606.5], [-1000, 2.7, 1604.6], [-1000, 4.2, 1593], [-1000, 4.6, 1593], { fov: 68, expo: 1.25 }),
  tableau('mi-eye', [-2, 50, 2], [-10, 22, 40], [-8.4, 20.8, 37], [16, 3, -10], [16, 3.5, -10], { fov: 68 }),
  tableau('mi-eye2', [-2, 50, 2], [12, 4, 30], [12, 4.2, 28.4], [12, 2, 5], [12, 2.6, 5], { fov: 68 }),
  beside('mi-cyclops', [37, 9, 2.9], { kind: 'cyclops', near: [32, 4] }, { r: 17.1, deg: 180, camH: 3.15, lookUp: 4.95, push: 0.07 }, { fov: 68, expo: 1.25 }),
  beside('mi-bloodeye', [-20, -26, 6], { kind: 'blood-eye', near: [-18, -57], put: [-34, -55.6, 5] }, { r: 14.4, deg: 0, camH: 0.8, lookUp: 3.3, push: 0.07, front: true, hold: true }, { fov: 68, expo: 1.6 }),
  tableau('mi-falls', [-20, -26, 6], [8.5, 26.5, -70], [7.0, 26.7, -67.4], [-21.5, 28, -18], [-21.5, 28.6, -18], { fov: 68, expo: 1.15 }),
  tableau('mi-facetree', [-42, 3, 4], [-44.74, 3.0, -14.8], [-44.88, 3.0, -14.03], [-47, 7.6, -2], [-47, 7.6, -2], { fov: 68, expo: 1.7 }),
  tableau('mi-facetree2', [-42, 3, 4], [-59.73, 3.2, -14.73], [-58.96, 3.2, -13.96], [-47, 7, -2], [-47, 7.0, -2], { fov: 68 }),
  tableau('mi-hollowking', [41, -141, 4], [68.5, 4.5, -146.0], [66.88, 4.5, -146.0], [36, 15.75, -146], [36, 15.75, -146], { fov: 68, expo: 1.3 }),
  beside('mi-yeti', [77, -89, 3.1], { kind: 'yeti', near: [72, -94] }, { r: 6.08, deg: 0, camH: 1.12, lookUp: 1.76, push: 0.07 }, { fov: 68, expo: 1.3 }),
  tableau('mi-worldtree', [49, -99, 3], [66.56, 3.64, -81.44], [65.43, 3.64, -82.57], [44, 12, -104], [44, 12.0, -104], { fov: 68, expo: 1.15 }),
  beside('mi-wyrm', [111, 27, 21.3], { kind: 'wyrm', near: [106, 22] }, { r: 5.7, deg: 60, camH: 1.05, lookUp: 1.65, push: 0.07 }, { fov: 68, expo: 1.5 }),
  tableau('mi-spire', [-80, -110, 80], [-84.73, 21, -104.73], [-87.34, 21.0, -107.34], [-150, 2.6, -170], [-150, 2.6, -170], { fov: 68, expo: 1.5 }),
  beside('mi-standard', [-49, -88, 63], { npc: 'standard', near: [-54, -93] }, { r: 4.2, deg: 60, camH: 1.3, lookUp: 1.9, push: 0.07 }, { fov: 68, expo: 1.35 }),
  beside('mi-demon', [111, -8, 4], { kind: 'marshdemon', near: [106, -13] }, { r: 7.4, deg: 60, camH: 1.3, lookUp: 3.4, push: 0.07 }, { fov: 68, expo: 1.35 }),
  tableau('mi-head', [5, -141, 6], [26.66, 7.12, -119.34], [25.33, 7.12, -120.67], [0, 21, -146], [0, 21.0, -146], { fov: 68, expo: 1.25 }),
  tableau('mi-cathedral', [73, -12, 6], [103.89, 8.2, 18.89], [102.09, 8.2, 17.09], [68, 21.5, -17], [68, 21.5, -17], { fov: 68 }),
  tableau('mi-colossus', [15, -91, 6], [-2.3, 5.44, -83.7], [-1.57, 5.44, -84.43], [10, 10, -96], [10, 10.0, -96], { fov: 68, expo: 1.1 }),
  tableau('mi-colossus2', [15, -91, 6], [22.3, 5.44, -108.3], [21.57, 5.44, -107.57], [10, 10, -96], [10, 10.0, -96], { fov: 68, expo: 1.4 }),
  beside('mi-king', [-89, 13.3, 6.7], { npc: 'king', near: [-94, 8.3] }, { r: 4.2, deg: 60, camH: 1.3, lookUp: 1.1, push: 0.07 }, { fov: 68, expo: 2.0 }),
  tableau('mi-gate', [4, -98, 5], [-12.46, 4.08, -91.54], [-11.77, 4.08, -92.23], [-1, 7.5, -103], [-1, 7.5, -103], { fov: 68 }),
  beside('mi-loggiant', [-42, 38, 6], { kind: 'loggiant', near: [-47, 33], put: [-47, 33, 23] }, { r: 8.0, deg: 16, camH: 1.5, lookUp: 2.6, push: 0.07, front: true, hold: true }, { fov: 68, expo: 1.7 }),
  beside('mi-snail', [93, -101, 5], { kind: 'moonsnail', near: [88, -106] }, { r: 17.1, deg: 240, camH: 3.15, lookUp: 4.95, push: 0.07 }, { fov: 68 }),
];

const THREE_V = G.camera.position.constructor;
for (const e of C.enemies) if (e.brain) e.brain.p.aggroRange = 0;
for (const s of [...SHOTS, ...SONG]) await shoot(s);
return { log };
