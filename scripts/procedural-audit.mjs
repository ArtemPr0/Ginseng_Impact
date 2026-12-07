#!/usr/bin/env node
/**
 * Fails when procedural mesh geometry sneaks back into the world or character code. Only the allow-listed
 * files may construct Three.js geometry: terrain, water, grass, cloud sea, sky and VFX, the walkway slabs,
 * the placeholder marker, and Flora's InstancedMesh wrapper around loaded GLBs.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../src/', import.meta.url));
const ALLOW = new Set([
  'world/Terrain.ts', 'world/Water.ts', 'world/Grass.ts', 'world/CloudSea.ts', 'world/Walkways.ts', 'world/ModelLandmark.ts', 'world/Falls.ts', 'world/Stream.ts', 'world/ToxicBubbles.ts', 'world/Fire.ts', 'world/Portal.ts',
  'models/Placeholder.ts', 'models/ModelRig.ts', 'combat/Vfx.ts', 'combat/Loot.ts', 'combat/CombatSystem.ts',
  'characters/Rig.ts', // the weapon-trail ribbon only; the humanoid body comes from a GLB
  'world/Dream.ts', // the dream's sky dome and fractal floor (sky and terrain); everything in it is a GLB
  'world/StoneHead.ts', // the glowing irises over the stone head's carved eyes (VFX); the head is a GLB
  'world/Graveyard.ts', // the alley's floor and plot tops (a terrain shader); walls, graves, trees and towers are GLBs
  'world/Fracture.ts', 'world/SolidFracture.ts', 'world/FractureObject.ts', 'world/Breakables.ts', 'world/Flora.ts', 'combat/Gore.ts', 'combat/Sever.ts', 'combat/SpellCast.ts', 'render/RuneCircle.ts', 'render/Spray.ts', // chunks, torn-off parts and stumps cut from the Meshy models themselves when they break (2026-11-15)
  'net/RemotePlayers.ts', // the glowing ring under each other player's feet (VFX); their heroes are the same GLBs
  'combat/Cleave.ts', 'combat/CleaveSystem.ts', // Cleave's two halves, cut from the Meshy model itself (2026-12-07)
  'world/Kingdom.ts', // the kingdom's sky (aurora, horizon grid, line-drawn computers, moons), floor, tea, lean surfaces and waves, fog, snow; cups, lotus and buildings are GLBs
]);
const ALLOW_PREFIX = ['render/'];
const PATTERNS = [/\bnew\s+[A-Z]\w*Geometry\s*\(/, /\bnew\s+Mesh\s*\(/, /\bmergeGeometries\b/, /\brockify\b|\btintRock\b/];
const INSTANCED_ONLY = new Set(['world/Flora.ts']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.ts') && !p.endsWith('.test.ts') && !p.endsWith('.fixture.ts')) out.push(p);
  }
  return out;
}

const offenders = [];
for (const file of walk(ROOT)) {
  const rel = relative(ROOT, file);
  if (ALLOW.has(rel) || ALLOW_PREFIX.some((p) => rel.startsWith(p))) continue;
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (line.trimStart().startsWith('//') || line.trimStart().startsWith('*')) return;
    const patterns = INSTANCED_ONLY.has(rel) ? [/\bnew\s+[A-Z]\w*Geometry\s*\(/, /\bnew\s+Mesh\s*\(/] : PATTERNS;
    for (const re of patterns) if (re.test(line)) offenders.push(`${rel}:${i + 1}: ${line.trim()}`);
  });
}
if (offenders.length) {
  console.error('Procedural geometry outside the allow-list (everything else must be a Meshy model):');
  for (const o of offenders) console.error('  ' + o);
  process.exit(1);
}
console.log('procedural audit: clean');
