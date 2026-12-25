#!/usr/bin/env node
/**
 * Performance pass over public/models (2026-10-14): triangle budgets for repeated models and texture sizes by role.
 * Re-runnable: each file is simplified toward its budget (normal simplifier, then sloppy mode when texture seams stall
 * it) and its textures resized. Files not listed keep their geometry and get 512 px textures unless they are in KEEP_1024.
 *   node scripts/lod-pass.mjs [file ...]
 */
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
// Paths below are relative to the repository root, wherever the script is run from.
process.chdir(fileURLToPath(new URL('..', import.meta.url)));

/** Triangle budgets: instanced flora/props are drawn dozens to hundreds of times. */
const BUDGET = {
  'pine.glb': 3500, 'flower.glb': 400, 'chasm-bridge.glb': 2500, 'giant-mushroom.glb': 3000, 'causeway-segment.glb': 5000,
  'village-house.glb': 12000, 'brazier.glb': 2500, 'jellyfish.glb': 2500, 'purple-crystal.glb': 2000, 'coin-block.glb': 5000,
  'checker-road.glb': 2000, 'stepping-stone.glb': 600, 'candle.glb': 500, 'torch-post.glb': 1200, 'lantern-post.glb': 1500,
  'mushroom-lamp.glb': 1500, 'hanging-lantern.glb': 2000, 'purple-mushroom.glb': 2500, 'round-tower.glb': 10000,
  'purple-house.glb': 12000, 'barrel.glb': 3000, 'flying-koi.glb': 3000, 'snake.glb': 6000, 'stone-throne.glb': 5000,
  'crystal-ball.glb': 2000, 'market-stall.glb': 10000, 'causeway-stairs.glb': 12000, 'archer-bow.glb': 6000, 'lean-cup.glb': 3000, 'croak-bag.glb': 3000, 'stone-lotus.glb': 3000, 'treehouse-door.glb': 2500, 'styro-ghoul.glb': 20000,
  'mossy-cliff.glb': 5000, 'iron-fence.glb': 3000, 'gnarled-tree.glb': 3800, 'cypress.glb': 3500, 'palm.glb': 3500, 'rose-bush.glb': 2500, 'snow-pine.glb': 3500, 'birch.glb': 3500, 'willow.glb': 3500, 'mushroom.glb': 1500, 'lily-pad.glb': 1200, 'sunflower.glb': 800, 'grave.glb': 1500, 'rune-grave.glb': 1500, 'grave-cross.glb': 1500, 'stone-wall.glb': 3700, 'dead-forest-tree.glb': 3800, 'whale.glb': 8000, 'giant-skull.glb': 8600,
  'blood-eye.glb': 30000, 'moon-laugh.glb': 12000, 'moon-grin.glb': 12000, 'floating-island.glb': 30000, 'cyclops.glb': 14000,
  // single but far too dense
  'straw-hut.glb': 25000,
  // The typos (round 11): up to two dozen of them drawn at once, each its own skinned mesh.
  'typo-stripe.glb': 8000, 'pilgrim-red.glb': 8000, 'pilgrim-blue.glb': 8000,
  'rail-bridge.glb': 6000, 'monster-hut.glb': 25000, 'sky-galleon.glb': 14000, 'marsh-demon.glb': 40000, 'lake-lurker.glb': 40000, 'cathedral.glb': 50000, 'cup-gnome.glb': 30000,
};
/** Seen big and close: heroes, bosses, landmarks. Everything else gets 512 px textures. */
const KEEP_1024 = new Set(['goblin-merchant.glb', 'monster-hut.glb', 'goggle-wizard.glb', 'sky-galleon.glb', 'mossy-cliff.glb', 'straw-hut.glb', 'dokkaebi.glb', 'straw-hat-traveller.glb', 'candle-gate.glb', 'drowned-church.glb', 'spire-castle.glb', 'archway-shade.glb', 'brazier-hermit.glb', 'vale-knight.glb', 'knight.glb', 'archer.glb', 'wizard.glb', 'cathedral.glb', 'castle.glb', 'giant-head.glb', 'wizard-tower.glb',
  'yeti.glb', 'rock-troll.glb', 'antlered-warden.glb', 'horned-shade.glb', 'lake-lurker.glb', 'marsh-demon.glb', 'hollow-king.glb',
  'frog-king.glb', 'spider-chapel.glb', 'log-giant.glb', 'demon-church.glb', 'tree-house.glb', 'world-tree.glb', 'galaxy-hall.glb', 'cup-gnome.glb', 'rift-king.glb', 'gnome-brother.glb', 'treehouse-interior.glb', 'galaxy-wizard.glb', 'cyclops.glb', 'blood-eye.glb', 'moon-laugh.glb', 'moon-grin.glb', 'floating-island.glb',
  // Round 6 (@returndark): the rigged characters and the big landmarks.
  'bucket-mimic.glb', 'mail-knight.glb', 'galaxy-knight.glb', 'dwarf.glb', 'skeleton-red.glb', 'skeleton-witch.glb', 'gold-knight.glb',
  'candle-head.glb', 'diver.glb', 'crypt-bar.glb', 'yeti.glb', 'fish-guard.glb', 'angler.glb', 'sea-castle.glb', 'grave-cyclops.glb', 'plague-doctor.glb', 'lean-dragon.glb', 'green-dragon.glb', 'dragon-throne.glb', 'sky-bar.glb',
  'snow-chapel.glb', 'crowned-head.glb', 'floating-castle.glb', 'drowned-house.glb', 'carriage.glb', 'dragon-fountain.glb',
  // The pilgrims are seen close and in full colour in the "Typos infect" scene (the striped body, a horde's, keeps 512).
  'pilgrim-red.glb', 'pilgrim-blue.glb']);

const only = process.argv.slice(2);
const files = (only.length ? only : readdirSync('public/models').filter((f) => f.endsWith('.glb'))).map((f) => f.replace(/^.*\//, ''));
for (const f of files) {
  const path = `public/models/${f}`;
  const tex = KEEP_1024.has(f) ? '1024' : '512';
  const tris = String(BUDGET[f] ?? 0);
  const out = execFileSync('node', ['scripts/model-tools.mjs', 'optimize', path, path, tex, tris], { encoding: 'utf8', env: { ...process.env, SIMPLIFY_ERROR: process.env.SIMPLIFY_ERROR ?? '0.02' } });
  const info = execFileSync('node', ['scripts/model-tools.mjs', 'info', path], { encoding: 'utf8' }).split('\n');
  console.log(`${f.padEnd(24)} tex ${tex.padStart(4)}  ${info[1].trim().replace('meshes 1, ', '')}  ${info[0].split(': ')[1]}${/sloppy/.test(out) ? '  (sloppy)' : ''}`);
}
