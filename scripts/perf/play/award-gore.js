//#include lib.js
// Award cut (2026-11-18): no blood; a mob loses an arm at 75 %, a leg at 50 %, its head at 15 % and fights on.
window.__kind = 'beast'; await sleep(8000);
const C = G.combat, cam = G.camera;
G.scene.fog = null; G.renderer.gl.toneMappingExposure = 2.4;
G.scene.traverse((o) => { if (o.isInstancedMesh && o.parent?.name?.startsWith('flora:')) o.visible = false; });
const out = { frames: {}, steps: [] };
const snap = (name) => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => {
  const c = document.createElement('canvas'); c.width = 480; c.height = 270;
  c.getContext('2d').drawImage(G.renderer.gl.domElement, 0, 0, 480, 270);
  out.frames[name] = c.toDataURL('image/jpeg', 0.8); r();
})));
const SPOT = { x: 24.9, z: 37.6 };
const e = C.enemies.filter((x) => x.alive && x.model?.hasClips && !x.def.boss && !x.def.collapse && (window.__kind ? x.def.kind === window.__kind : true) && C.gore.partsOf(x).some((p) => /Leg/.test(p.part)))
  .sort((a, b) => dist2(a.pos, hero()) - dist2(b.pos, hero()))[0];
out.kind = e?.def.kind;
out.counts = { all: C.enemies.length, alive: C.enemies.filter((x) => x.alive).length, clips: C.enemies.filter((x) => x.alive && x.model?.hasClips && !x.def.boss && !x.def.collapse).length };
if (e) {
  e.brain.p.aggroRange = 0;
  await tp(SPOT.x + 10, SPOT.z + 10);
  const p = e.pos; p.x = SPOT.x; p.z = SPOT.z; p.y = G.world.heightAt(p.x, p.z);
  const h = e.def.height * (e.def.scale ?? 1);
  G.tpc.update = () => { cam.position.set(p.x + h * 1.3, p.y + h * 0.9, p.z + h * 1.3); cam.lookAt(p.x, p.y + h * 0.45, p.z); };
  await sleep(800);
  await snap('0-whole');
  const max = e.def.maxHp * e.hpScale;
  for (const [name, to] of [['1-arm', 0.7], ['2-leg', 0.45], ['3-head', 0.12]]) {
    e.hp = max * (to + 0.06);
    C.hitEnemy(e, 400, 0.3, null, 0.3, 0.02, { blow: 'combo' });
    if (e.hp > max * to) { e.hp = max * (to + 0.06); C.hitEnemy(e, 2000, 0.3, null, 0.3, 0.02, { blow: 'combo' }); }
    await sleep(120); await snap(name + '-pop');
    await sleep(1200); await snap(name + '-after');
    out.steps.push({ name, hp: +(e.hp / max).toFixed(2), alive: e.alive, lost: [...e.lost], pace: +e.pace.toFixed(2) });
  }
}
return out;
