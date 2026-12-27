//#include ../perf/play/lib.js
// Studio renders of raw Meshy GLBs (as generated, no game lighting or grading): each model alone on a dark grey studio
// backdrop, three-quarter view, posted as studio/<id>.png to scripts/video/receiver.mjs on :4190. They are the "in
// Meshy" half of the entry's pairs and the stills of the Build in Public clips (scripts/video/cuts.py).
//   node scripts/video/receiver.mjs <workDir>/raw &
//   node scripts/perf/run.mjs "http://127.0.0.1:4173/?at=-2,50" 8 scripts/video/studio.js
// `window.__ids` (set by a line put before this file's body) picks the models; the default is this round's list.
await sleep(4000);
const R = G.renderer.gl;
const S = G.scene.constructor, Cam = G.camera.constructor;
let Hemi = null, Dir = null;
G.scene.traverse((o) => { if (o.isHemisphereLight && !Hemi) Hemi = o.constructor; if (o.isDirectionalLight && !Dir) Dir = o.constructor; });
// (The second line is the trailer's grid of what it shows, scripts/video/meshygrid.py: the heroes, the bosses, the places.)
const ids = window.__ids ?? ['octopus', 'gerald-tentacle', 'halls-wall', 'village-house', 'skeleton', 'drowned-church', 'gang-moon', 'mossy-cliff', 'typo-stripe', 'pilgrim-red',
  'knight', 'wizard', 'archer', 'cyclops', 'loggiant', 'skeleton-king', 'colossus', 'spiderchapel', 'head', 'lowrider', 'sky-galleon', 'castle'];
const out = [];
for (const id of ids) {
  const g = await G.models.load(id);
  if (!g) { out.push([id, 'missing']); continue; }
  const sc = new S();
  sc.background = new (G.scene.fog?.color?.constructor ?? Object)(0x2b2d33);
  const obj = g.scene.clone(true);
  sc.add(obj);
  const tilt = { 'gerald-tentacle': [0.35, 0, -0.75], 'whip-branch': [0.5, 0.9, 0.55] }[id];
  if (tilt) obj.rotation.set(...tilt);
  sc.add(new Hemi(0xffffff, 0x50505a, 2.6));
  const d = new Dir(0xffffff, 2.2); d.position.set(3, 5, 4); sc.add(d);
  // Fit: the bounding box from the world matrices.
  obj.updateWorldMatrix(true, true);
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  obj.traverse((o) => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); mn = mn.map((v, i) => Math.min(v, b.min.getComponent(i))); mx = mx.map((v, i) => Math.max(v, b.max.getComponent(i))); o.frustumCulled = false; });
  const c = mn.map((v, i) => (v + mx[i]) / 2), size = Math.max(...mx.map((v, i) => v - mn[i]));
  const cam = new Cam(35, 1.1, size / 100, size * 20);
  const r = size * (tilt ? 1.6 : 1.75);
  cam.position.set(c[0] + r * 0.62, c[1] + r * 0.32, c[2] + r * 0.72);
  cam.lookAt(c[0], c[1], c[2]);
  const W = 960, H = 872;
  const can = R.domElement, w0 = can.width, h0 = can.height;
  R.setSize(W, H, false);
  const tm = R.toneMapping; R.toneMapping = 0;
  R.setRenderTarget(null);
  R.render(sc, cam);
  const k = document.createElement('canvas'); k.width = W; k.height = H;
  k.getContext('2d').drawImage(can, 0, 0, W, H);
  R.toneMapping = tm;
  R.setSize(w0, h0, false);
  const blob = await new Promise((res) => k.toBlob(res, 'image/png'));
  await fetch(`http://127.0.0.1:4190/studio/${id}.png`, { method: 'POST', body: blob });
  out.push([id, +size.toFixed(2)]);
}
return out;
