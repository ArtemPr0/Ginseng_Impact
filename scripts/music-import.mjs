#!/usr/bin/env node
/**
 * Installs the game's licensed music (the sound overhaul of 2026-11-19) from src/data/music-tracks.json: each
 * track is loudness-normalised (two-pass EBU R128 to its `lufs`, true peak -1.5 dBTP, so no world is louder than
 * another and nothing clips), encoded as stereo AAC (.m4a plays in every browser) into src/assets/music/licensed/
 * as `<slot>.m4a`, and given its line in that folder's LICENSES.md (scripts/music-audit.mjs checks them).
 *
 *   node scripts/music-import.mjs <dir with the downloaded tracks, as `source` paths in music-tracks.json>
 *
 * Only CC0 and CC BY tracks are listed (no NC, ND or SA; no Content ID registered artists): see music-tracks.json.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const src = process.argv[2];
if (!src) { console.error('usage: node scripts/music-import.mjs <source dir>'); process.exit(1); }
const TRACKS = JSON.parse(readFileSync('src/data/music-tracks.json', 'utf8'));
const OUT = 'src/assets/music/licensed';
const LICENSES = join(OUT, 'LICENSES.md');

for (const t of TRACKS) if (!/^CC0|^CC BY \d/.test(t.licence)) { console.error(`${t.slot}: licence "${t.licence}" is not CC0 or CC BY`); process.exit(1); }

const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-nostdin', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });

for (const t of TRACKS) {
  const input = join(src, t.source);
  if (!existsSync(input)) { console.error(`${t.slot}: ${input} is missing`); process.exit(1); }
  const target = `I=${t.lufs}:TP=-1.5:LRA=11`;
  // Pass 1: measure (ffmpeg prints the loudnorm report on stderr).
  const res = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-i', input, '-af', `loudnorm=${target}:print_format=json`, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 }).stderr;
  const m = JSON.parse(res.slice(res.lastIndexOf('{'), res.lastIndexOf('}') + 1));
  // Pass 2: normalise (linear, so the music keeps its own dynamics) and encode.
  const af = `loudnorm=${target}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=44100`;
  ff(['-y', '-i', input, '-map', '0:a:0', '-vn', '-af', af, '-ac', '2', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-map_metadata', '-1', join(OUT, `${t.slot}.m4a`)]);
  console.log(`${t.slot}.m4a  ${t.title} — ${t.artist}  (${m.input_i} LUFS -> ${t.lufs})`);
}

// LICENSES.md: the header kept, the tracks section rewritten.
const head = readFileSync(LICENSES, 'utf8').split('\n## Tracks')[0];
const lines = TRACKS.map((t) => `- ${t.slot}.m4a — ${t.licence} — ${t.url} — ${t.credit}`);
writeFileSync(LICENSES, `${head}\n## Tracks\n\nInstalled by scripts/music-import.mjs from src/data/music-tracks.json.\n\n${lines.join('\n')}\n`);
console.log(`${TRACKS.length} tracks installed; LICENSES.md updated`);
