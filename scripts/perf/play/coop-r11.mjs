// Round 11 over real PeerJS/WebRTC, two pages and then a third that joins late.
//   node scripts/perf/play/coop-r11.mjs            (PLAY_BASE=http://127.0.0.1:4173 by default; Chrome on :9333)
// A (Alice, Sir Aldric) hosts co-op; B (Bob, Orlan) joins.
//  1. A casts Worldbreaker at the village: B draws it (a live small-magic task), B's own screen is neither graded nor
//     broken, B is not moved, and the same houses are down (rubble) on both. What is only chipped can differ from
//     screen to screen (each machine fractures a model when its own worker has it ready): listed under `differ`,
//     not failed.
//  2. B casts Convergence: the same the other way round.
//  3. Both stand in the Glyph Gorge; A starts the infect scene: B runs the same scene as a guest.
//  4. A knocks on the church door: B sees the typos of the wave and its row on the HUD; A cuts them down and they
//     fall for B.
//  5. C (Cara) joins while a wave is up: she has the same typos as the host, by net id.
// Steps 3 to 5 need the typos' bodies (public/models/typo-stripe.glb and the rest): without them they are reported as
// skipped, not failed. Prints one JSON object; exits 1 if a check that ran came out false.
const port = process.env.CDP_PORT ?? 9333, origin = process.env.PLAY_BASE ?? 'http://127.0.0.1:4173';
const base = `${origin}/?at=-30,62`;
const j = async (p, o) => (await fetch(`http://127.0.0.1:${port}${p}`, o)).json();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(u) {
  const t = await j(`/json/new?${encodeURIComponent(u)}`, { method: 'PUT' });
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const send = (method, params) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = (expr) => send('Runtime.evaluate', { expression: `(async()=>{const G=window.__ginseng;const sleep=(ms)=>new Promise((r)=>setTimeout(r,ms));${expr}})()`, awaitPromise: true, returnByValue: true })
    .then((d) => d.result?.result?.value ?? d.result?.exceptionDetails?.exception?.description);
  const evT = (expr, ms = 25000) => Promise.race([ev(expr), new Promise((r) => setTimeout(() => r('TIMEOUT'), ms))]);
  return { ev: evT, close: () => fetch(`http://127.0.0.1:${port}/json/close/${t.id}`).catch(() => {}) };
}
const t0 = Date.now();
const out = { checks: {} };
const log = (k) => process.stderr.write(`[${Math.round((Date.now() - t0) / 1000)}s] ${k} ${JSON.stringify(out[k] ?? '').slice(0, 700)}\n`);
setTimeout(() => { out.error = 'hard cap 9 min'; console.log(JSON.stringify(out, null, 1)); process.exit(2); }, 540000);
const trap = `window.__errs = []; addEventListener('error', (e) => __errs.push(String(e.message).slice(0, 160))); addEventListener('unhandledrejection', (e) => __errs.push(String(e.reason).slice(0, 160))); return true;`;
const waitFor = async (P, expr, n = 60, ms = 500) => { for (let i = 0; i < n; i++) { const v = await P.ev(expr); if (v === true) return true; await sleep(ms); } return false; };
const go = (x, z, fx, fz) => `const y = G.world.heightAt(${x}, ${z}, 200); const yaw = Math.atan2(${fz} - ${z}, ${fx} - ${x}); G.teleport(${x}, y, ${z}, yaw); await sleep(400); G.controller.yaw = yaw; G.tpc.yaw = Math.atan2(-Math.cos(yaw), -Math.sin(yaw)); return true;`;
// What a page knows of the spell a friend casts (drawn here by that friend's replay caster, RemotePlayer.caster) and
// of its own screen: sampled while the other casts.
const watch = `window.__w = { tasks: 0, look: [], shatter: false, pos: [G.controller.pos.x, G.controller.pos.z] };
  window.__wi = setInterval(() => { const w = window.__w; for (const r of G.mp.remotes.values()) w.tasks = Math.max(w.tasks, r.caster?.magic?.tasks?.length ?? 0); if (G.combat.spellLook && !w.look.includes(G.combat.spellLook)) w.look.push(G.combat.spellLook); if (G.renderer.shatter?.enabled) w.shatter = true; }, 50); return true;`;
const watched = `clearInterval(window.__wi); const w = window.__w; return { tasks: w.tasks, look: w.look, shatter: w.shatter, moved: +Math.hypot(G.controller.pos.x - w.pos[0], G.controller.pos.z - w.pos[1]).toFixed(2) };`;
const down = `return G.area.breakables.entries.filter((b) => b.state !== 'intact' && Math.hypot(b.x + 30, b.z - 62) < 90).map((b) => Math.round(b.x) + ',' + Math.round(b.z) + (b.target.tree ? ' tree' : ' ' + Math.round(b.target.size) + 'm') + ' ' + b.state + ' ' + (b.target.object?.name || b.target.id || b.home || '')).sort();`;
const differ = (a, b) => ({ onlyA: a.filter((k) => !b.includes(k)), onlyB: b.filter((k) => !a.includes(k)) });
const rubble = (l) => l.filter((k) => k.includes(' rubble ')).map((k) => k.split(' ')[0]);
const cast = (key, shift) => `const k = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  ${shift ? `k('keydown', 'ShiftLeft');` : ''} k('keydown', '${key}'); await sleep(80); k('keyup', '${key}'); ${shift ? `k('keyup', 'ShiftLeft');` : ''}
  await sleep(150); const slot = G.combat.barSlot; G.spellBuffer.push(slot); await sleep(700); return { slot, spell: G.combat.casting?.spellId ?? null, tasks: G.combat.caster.magic.tasks.length };`;
const typos = `return G.combat.enemies.filter((e) => e.alive && e.def.kind.startsWith('typo')).length;`;

const pages = [];
try {
  const A = await open(base), B = await open(base);
  pages.push(A, B);
  await sleep(15000);
  await A.ev(trap); await B.ev(trap);
  let invite = null;
  await A.ev(`G.mp.hud.openLobby(); G.mp.hud.onHost('Alice');`);
  for (let i = 0; i < 40 && !invite; i++) { await sleep(500); invite = await A.ev(`const m = G.mp; return m.session && m.session.phase === 'lobby' && m.session.members.length ? m.invite : null;`); }
  if (!invite) throw new Error('no room');
  await A.ev(`G.mp.session.setHero(0)`);
  await B.ev(`G.mp.hud.openLobby(); G.mp.hud.onJoin(${JSON.stringify(invite)}, 'Bob');`);
  if (!(await waitFor(A, `return G.mp.session.members.length === 2`))) throw new Error('no join');
  await B.ev(`G.mp.session.setHero(2)`);
  await sleep(1000);
  await A.ev(`G.mp.session.setMode('coop')`); await sleep(800); await A.ev(`G.mp.session.start()`);
  await sleep(8000);
  out.heroes = { A: await A.ev(`return G.party.active.id`), B: await B.ev(`return G.party.active.id`), bGuest: await B.ev(`return G.mp.coopGuest`) };
  log('heroes');

  // 1. Worldbreaker, cast by the host at the houses north of the green.
  await A.ev(go(-30, 62, -34, 40)); await B.ev(go(-22, 66, -34, 40));
  await sleep(1500);
  const d0 = { A: await A.ev(down), B: await B.ev(down) };
  await B.ev(watch);
  const c1 = await A.ev(cast('Digit0', false));
  await sleep(6500);
  const w1 = await B.ev(watched);
  await sleep(2000);
  const d1 = { A: await A.ev(down), B: await B.ev(down) };
  out.worldbreak = { cast: c1, friend: w1, downBefore: [d0.A.length, d0.B.length], downAfter: [d1.A.length, d1.B.length], differ: differ(d1.A, d1.B) };
  out.checks.worldbreakCast = c1?.tasks > 0;
  out.checks.worldbreakDrawnForFriend = w1.tasks > 0;
  out.checks.worldbreakLeavesFriendAlone = w1.look.length === 0 && !w1.shatter && w1.moved < 0.5;
  out.checks.worldbreakSameHousesDown = d1.A.length > d0.A.length && rubble(d1.A).join() === rubble(d1.B).join();
  log('worldbreak');

  // 2. Convergence, cast by the guest down the same street.
  await A.ev(go(-22, 66, -60, 80)); await B.ev(go(-30, 62, -60, 80));
  await sleep(1500);
  await A.ev(watch);
  const c2 = await B.ev(cast('Digit8', true));
  await sleep(8000);
  const w2 = await A.ev(watched);
  await sleep(2000);
  const d2 = { A: await A.ev(down), B: await B.ev(down) };
  out.convergence = { cast: c2, friend: w2, downAfter: [d2.A.length, d2.B.length], differ: differ(d2.A, d2.B) };
  out.checks.convergenceCast = c2?.tasks > 0;
  out.checks.convergenceDrawnForFriend = w2.tasks > 0;
  out.checks.convergenceLeavesFriendAlone = w2.look.length === 0 && !w2.shatter && w2.moved < 0.5;
  out.checks.convergenceSameHousesDown = rubble(d2.A).join() === rubble(d2.B).join();
  log('convergence');

  // 3 to 5 need the typos' bodies.
  await A.ev(go(-1000, 3030, -1000, 3047)); await B.ev(go(-998, 3028, -1000, 3047));
  await sleep(9000);
  const bodies = await A.ev(`return !!G.models.MODELS['typo-stripe'] && await G.models.load('typo-stripe').then((g) => !!g, () => false);`);
  out.typoBodies = bodies;
  if (bodies !== true) out.skipped = 'the typos have no bodies in this build: steps 3 to 5 not run';
  else {
    // 3. The infect scene: the host's, replayed by the guest. (Before the wave: it does not play while one runs.)
    const started = await A.ev(`return G.typoInfect.start()`);
    await sleep(7000);
    // (Picked out in the page: the whole view does not cross the wire.)
    const view = `const v = G.typoInfect.state(); return v ? { phase: v.phase, guest: v.guest, victims: v.victims.map((x) => x.phase), bodies: v.victims.filter((x) => x.body).length, biters: v.biters.length } : null;`;
    const scene = { started, A: await A.ev(view), B: await B.ev(view) };
    out.infect = scene;
    out.checks.infectRunsForGuest = started === true && !!scene.A && !!scene.B && scene.B.guest === true && scene.B.victims.length === scene.A.victims.length && scene.B.bodies === scene.A.bodies;
    log('infect');
    await A.ev(`G.typoInfect.cancel(); return true`);
    await sleep(1500);

    // 4. The typo wave, shared. (Nobody here fights back: the two are kept on their feet so the wave is not lost.)
    const safe = `window.__safe = setInterval(() => { G.combat.iframes = 5; }, 500); return true`;
    await A.ev(safe); await B.ev(safe);
    await A.ev(`G.typoWave.knock(); return true`);
    const up = await waitFor(A, `const w = G.typoWave.wave; ${typos.replace('return', 'const n =')} return w.phase === 'wave' && n >= 3;`, 80, 500);
    await sleep(2500);
    const seen = { A: await A.ev(typos), B: await B.ev(typos), bRow: await B.ev(`return G.typoWave.tracker()`), bLabel: await B.ev(`return G.typoWave.label()`) };
    await A.ev(`for (const e of [...G.combat.enemies]) if (e.alive && e.def.kind.startsWith('typo')) G.combat.hitEnemy(e, 1e6, 1, null, 0, 0, { blow: 'heavy', heavy: true }); return true`);
    await sleep(2500);
    const after = { A: await A.ev(typos), B: await B.ev(typos) };
    out.wave = { up, seen, afterKill: after };
    out.checks.waveSharedWithGuest = up && seen.B >= 3 && Math.abs(seen.A - seen.B) <= 1;
    out.checks.waveRowOnGuestHud = Array.isArray(seen.bRow) && seen.bRow.length > 0;
    out.checks.waveKillsReachGuest = after.B <= after.A + 1;
    log('wave');

    // 5. A third player joins while the next wave is up.
    await waitFor(A, `const w = G.typoWave.wave; ${typos.replace('return', 'const n =')} return w.phase === 'wave' && n >= 6;`, 80, 500);
    const C = await open(base);
    pages.push(C);
    await sleep(15000);
    await C.ev(trap);
    await C.ev(`G.mp.hud.openLobby(); G.mp.hud.onJoin(${JSON.stringify(invite)}, 'Cara');`);
    const joined = await waitFor(A, `return G.mp.session.members.length === 3`, 60, 500);
    await sleep(6000);
    await C.ev(go(-1002, 3028, -1000, 3047));
    await sleep(7000);
    const ids = `return G.combat.enemies.filter((e) => e.alive && e.def.kind.startsWith('typo')).map((e) => e.netId + (e.summoned ? 's' : '') + ':' + Math.round(e.pos.x) + ',' + Math.round(e.pos.z));`;
    const [ia, ic] = [await A.ev(ids), await C.ev(ids)];
    const key = (k) => k.split(':')[0];
    const late = { joined, A: ia.length, C: ic.length, onlyHost: ia.filter((k) => !ic.some((q) => key(q) === key(k))), onlyJoiner: ic.filter((k) => !ia.some((q) => key(q) === key(k))), cGuest: await C.ev(`return G.mp.coopGuest`) };
    out.lateJoin = late;
    // (Agreement is the check: with nobody fighting, the wave may be lost and gone by now, and then both have none.)
    late.waveStillUp = late.A >= 1;
    out.checks.lateJoinerHasTheHostsTypos = joined && late.onlyHost.length + late.onlyJoiner.length <= 2;
    log('lateJoin');
    await A.ev(`for (const e of [...G.combat.enemies]) if (e.alive && e.def.kind.startsWith('typo')) G.combat.hitEnemy(e, 1e6, 1, null, 0, 0, { blow: 'heavy', heavy: true }); return true`);

  }
  out.errors = {};
  for (const [n, P] of [['A', A], ['B', B], ['C', pages[2]]]) if (P) out.errors[n] = await P.ev(`return window.__errs`);
  out.checks.noPageErrors = Object.values(out.errors).every((e) => Array.isArray(e) && e.length === 0);
} catch (e) { out.error = String(e).slice(0, 300); }
for (const P of pages) await P.close();
console.log(JSON.stringify(out, null, 1));
const failed = Object.entries(out.checks).filter(([, v]) => v !== true).map(([k]) => k);
if (out.error || failed.length) { process.stderr.write(`FAILED: ${out.error ?? failed.join(', ')}\n`); process.exit(1); }
// (The pages' sockets and the hard cap's timer would keep the process up.)
process.exit(0);
