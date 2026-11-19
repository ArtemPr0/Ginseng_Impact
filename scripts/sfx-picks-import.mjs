#!/usr/bin/env node
/**
 * Adds the sound overhaul's recorded CC0 effects (2026-11-19: "all the other sounds that aren't music should be
 * actual realistic sounds") to public/audio/sfx/<category>/, beside the Kenney ones scripts/sfx-import.mjs wrote:
 * every category named in the picks file is replaced, the rest are kept. One-shots are cut to at most ONE_SHOT_MAX
 * seconds (faded at the cut), loudness-normalised like the Kenney takes (-16 LUFS, true peak -1.5) and stored as mono
 * AAC; loops (`amb-*`, `loop-*`, `suction-drone`) keep their full length, made seamless (their last LOOP_XF seconds
 * crossfaded, equal power, into their first: the end then runs straight on into the start, no click and no bump) and
 * levelled by one fixed gain (two-pass, so the level does not drift and jump at the seam) to a quieter level
 * (ambience beds -26 LUFS, effect loops -20, peaks under -3 dBTP). At most MAX_TAKES takes per category (MAX_LOOP_TAKES for loops: they are long and
 * decode on demand). Writes the manifest and a credits line per file (docs/reference/sfx-credits.md: source, CC0,
 * the sound's own page), which scripts/music-audit.mjs checks.
 *
 *   node scripts/sfx-picks-import.mjs <picks.json>
 * picks.json: [{ category, file, source, licence: 'CC0 1.0', sourceUrl, durationSec }], from the research pass.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';

const picksPath = process.argv[2];
if (!picksPath) { console.error('usage: node scripts/sfx-picks-import.mjs <picks.json>'); process.exit(1); }

/** Takes whose provenance the research pass could not confirm (old library material re-uploaded as CC0, mixes with
 * unnamed ingredients): left out. */
const DOUBTFUL = ['487142', '675900', '438845', '438307', '845932', '205938', '417994', '443288', '443293', '685253', '336023'];
const MAX_TAKES = 4;
const MAX_LOOP_TAKES = 2;
const ONE_SHOT_MAX = 4;
const isLoop = (cat) => cat.startsWith('amb-') || cat.startsWith('loop-') || cat === 'suction-drone';
/** Seconds of a loop's tail crossfaded into its head (ambience beds, effect loops). */
const LOOP_XF = { amb: 3, fx: 1.5 };

/** A loop made seamless and levelled to `lufs` (peaks under -3 dBTP), encoded to `out`. */
function seamless(file, out, cat, lufs) {
  const SR = 44100;
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-i', file, '-map', '0:a:0', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const src = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  const n = Math.round(Math.min(cat.startsWith('amb-') ? LOOP_XF.amb : LOOP_XF.fx, src.length / SR / 6) * SR);
  // The loop is src[n .. end), its last n samples mixed with the first n: the tail fading out (cos) under the head
  // fading in (sin). It ends on src[n - 1] and starts on src[n], neighbours in the recording.
  const len = src.length - n;
  const loop = new Float32Array(len);
  loop.set(src.subarray(n, src.length - n));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    loop[len - n + i] = src[src.length - n + i] * Math.cos((t * Math.PI) / 2) + src[i] * Math.sin((t * Math.PI) / 2);
  }
  const pcm = join(tmpdir(), `sfx-loop-${process.pid}.f32`);
  writeFileSync(pcm, Buffer.from(loop.buffer));
  const input = ['-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', pcm];
  const res = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', ...input, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 }).stderr;
  const m = JSON.parse(res.slice(res.lastIndexOf('{'), res.lastIndexOf('}') + 1));
  const gain = Math.min(lufs - Number(m.input_i), -3 - Number(m.input_tp));
  execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-y', ...input, '-af', `volume=${gain.toFixed(2)}dB`, '-c:a', 'aac', '-b:a', '80k', '-map_metadata', '-1', out]);
  rmSync(pcm, { force: true });
}

const OUT = 'public/audio/sfx';
const MANIFEST = join(OUT, 'manifest.json');
const CREDITS = 'docs/reference/sfx-credits.md';
const picks = JSON.parse(readFileSync(picksPath, 'utf8'));
for (const p of picks) if (!/^CC0/.test(p.licence)) { console.error(`${p.file}: licence "${p.licence}" is not CC0`); process.exit(1); }

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const byCat = new Map();
for (const p of picks) {
  if (DOUBTFUL.some((id) => p.sourceUrl.includes(`/${id}/`) || basename(p.file).includes(id))) continue;
  if (!byCat.has(p.category)) byCat.set(p.category, []);
  byCat.get(p.category).push(p);
}

const lines = readFileSync(CREDITS, 'utf8').split('\n');
const keep = lines.filter((l) => { const m = l.match(/^\|\s*([^/|]+)\//); return !(m && byCat.has(m[1].trim())); });
const credits = keep.filter((l) => l.trim() !== '');
let bytes = 0;
let n = 0;
for (const [cat, list] of byCat) {
  const loop = isLoop(cat);
  const dir = join(OUT, cat);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  manifest[cat] = [];
  for (const p of list.slice(0, loop ? MAX_LOOP_TAKES : MAX_TAKES)) {
    if (!existsSync(p.file)) { console.error(`${cat}: ${p.file} is missing`); process.exit(1); }
    const name = basename(p.file, extname(p.file)).replace(/[^a-z0-9_-]+/gi, '-').replace(/-+/g, '-').slice(0, 48).toLowerCase() + '.m4a';
    const out = join(dir, name);
    if (loop) seamless(p.file, out, cat, cat.startsWith('amb-') ? -26 : -20);
    else {
      const cut = p.durationSec > ONE_SHOT_MAX ? [`atrim=0:${ONE_SHOT_MAX}`, `afade=t=out:st=${ONE_SHOT_MAX - 0.35}:d=0.35`] : [];
      execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', p.file, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '44100',
        '-af', [...cut, 'loudnorm=I=-16:TP=-1.5:LRA=11', 'aresample=44100'].join(','), '-c:a', 'aac', '-b:a', '64k', '-map_metadata', '-1', out]);
    }
    bytes += readFileSync(out).length;
    manifest[cat].push(name);
    credits.push(`| ${cat}/${name} | ${p.source.replace(/\|/g, '/')} | CC0 1.0 | ${p.sourceUrl} |`);
    n++;
  }
}
writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + '\n');
writeFileSync(CREDITS, credits.join('\n') + '\n');
console.log(`sfx-picks-import: ${n} files in ${byCat.size} categories, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
