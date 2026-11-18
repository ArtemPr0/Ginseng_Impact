#!/usr/bin/env node
// node scripts/video/receiver.mjs <outDir> [port=4190]: accepts POST /<sub/path.ext> from the headless game page (CORS
// open, localhost only) and writes the body to <outDir>/<sub/path.ext>. The trailer probes stream frames and audio here.
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
const [out, port = '4190'] = process.argv.slice(2);
if (!out) { console.error('usage: receiver.mjs <outDir> [port]'); process.exit(2); }
createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.end(); return; }
  const rel = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '').replace(/^\/+/, '');
  if (req.method !== 'POST' || !rel || rel.includes('..')) { res.statusCode = 400; res.end(); return; }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const file = join(out, rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.concat(chunks));
    res.end('ok');
  });
}).listen(Number(port), '127.0.0.1', () => console.log(`receiver on ${port} → ${out}`));
