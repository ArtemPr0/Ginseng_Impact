//#include lib.js
// How many typos the Glyph Gorge carries (round 11): N live typos on the church street, all in view and chasing, and
// what a frame costs with each N. The typo wave's live caps (game/TypoWave TYPO_CAP) come from this table.
//   node scripts/perf/run.mjs "http://127.0.0.1:4173/?at=-1000,3014&quality=high" 14 scripts/perf/play/typo-horde.js
await sleep(6000);
const C = G.combat, cam = G.camera;
const typos = () => C.enemies.filter((e) => e.def.kind.startsWith('typo') && e.alive);
const def = C.enemies.find((e) => e.def.kind === 'typo')?.def;
if (!def) return JSON.stringify({ error: 'no typo in the realm (are the bodies in public/models?)' });
const keep = setInterval(() => { if (C.active) C.hp.set(C.active.id, C.maxOf(C.active)); }, 200);
await tp(-1000, 3024, undefined, -1000, 3046);
G.tpc.update = () => { cam.position.set(-1000, 9, 3012); cam.lookAt(-1000, 0.5, 3034); };
// (The ambient ones are sent off so only the counted horde is on the street.)
for (const e of typos()) { e.pos.x = -1050; e.pos.z = 2990; if (e.home) { e.home.x = -1050; e.home.z = 2990; } }
const measure = async (ms = 3000) => {
  const d = []; let last = performance.now(); const t0 = last;
  while (last - t0 < ms) { await new Promise((r) => requestAnimationFrame(r)); const n = performance.now(); d.push(n - last); last = n; }
  d.sort((a, b) => a - b);
  const info = G.renderer.gl.info.render;
  return { ms: +d[Math.floor(d.length / 2)].toFixed(2), p95: +d[Math.floor(d.length * 0.95)].toFixed(2), calls: info.calls, tris: info.triangles };
};
const rows = [];
let made = [];
for (const n of [0, 8, 16, 24, 32, 48]) {
  while (made.filter((e) => e.alive).length < n) {
    const i = made.length;
    const e = C.callUp(def, -1004 + (i % 5) * 2, 3030 + Math.floor(i / 5) * 1.6, 90);
    if (!e) break;
    made.push(e);
  }
  await sleep(2500);
  rows.push({ n, alive: made.filter((e) => e.alive).length, ...(await measure()) });
}
clearInterval(keep);
const base = rows[0].ms;
return JSON.stringify({ quality: new URLSearchParams(location.search).get('quality') ?? 'auto', px: [G.renderer.gl.domElement.width, G.renderer.gl.domElement.height], rows: rows.map((r) => ({ ...r, over: +(r.ms - base).toFixed(2) })), errors: consoleErrors.slice(0, 5) });
