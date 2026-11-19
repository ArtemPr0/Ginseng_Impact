#!/bin/bash
# scripts/video/record.sh <outDir> [shot...]: records the trailer's shots (scripts/perf/play/trailer-shots.js), each in a
# fresh page load at its own spawn, into <outDir>/<shot>/NNNNN.jpg. Needs the preview on :4173, headless Chrome on
# :9333 and scripts/video/receiver.mjs <outDir> on :4190. VERTICAL=1 records the 1080x1920 reel natively.
set -u
cd "$(dirname "$0")/../.."
OUT=$1; shift
SHOTS=${*:-s1-vortex s2-falls s3-cathedral s4-village s5-lune g1-limbs g2-earth g3-castle g8-tornado g9-spider g4-house g10-knight-house g11-knight-head g12-snail g13-sunken g6-mushrooms s6-outro}
for s in $SHOTS; do
  case $s in
    s5-lune|g2-*|g6-*) at=1000,-8 ;;
    g13-*) at=-1000.5,22 ;;
    g1-*) at=0,-112 ;;
    g3-*) at=-66,4 ;;
    g8-*) at=-2,-3 ;;
    g9-*) at=990,80 ;;
    g4-house) at=-30,62 ;;
    g10-*) at=1030,941 ;;
    g11-*) at=938,928 ;;
    g12-*) at=86,-93 ;;
    *) at=-2,50 ;;
  esac
  rm -rf "$OUT/$s"
  { echo '//#include lib.js'; echo "window.__only = ['$s'];"; [ -n "${VERTICAL:-}" ] && echo "window.__vertical = true;"; tail -n +2 scripts/perf/play/trailer-shots.js; } > scripts/perf/play/_trailer-test.js
  echo "$s: $(node scripts/perf/run.mjs "http://127.0.0.1:4173/?at=$at" 8 scripts/perf/play/_trailer-test.js 2>&1 | tr -d '\n ' | head -c 300)"
done
