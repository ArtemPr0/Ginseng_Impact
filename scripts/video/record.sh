#!/bin/bash
# scripts/video/record.sh <outDir> [shot...]: records the trailer's shots (scripts/perf/play/trailer-shots.js), each in a
# fresh page load at its own spawn, into <outDir>/<shot>/NNNNN.jpg. Needs the preview on :4173 (or PORT=), headless Chrome on
# :9333 and scripts/video/receiver.mjs <outDir> on :4190. VERTICAL=1 records the 1080x1920 reel natively. SLOW=1 records
# each shot again at half the game step into <shot>-slow (real slow motion for the edit: no doubled frames).
set -u
cd "$(dirname "$0")/../.."
OUT=$1; shift
SHOTS=${*:-s1-vortex s2-falls s3-cathedral s4-village s5-lune g1-limbs g2-earth g3-castle g8-tornado g9-spider g4-house g10-knight-house g11-sentry-head g12-snail g13-sunken g6-mushrooms s6-outro}
for s in $SHOTS; do
  case $s in
    s5-lune|g2-*|h1-*) at=1000,-8 ;;
    g6-*) at=-1006,-866 ;;
    g14-*) at=60,0 ;;
    b2-*) at=-44,34 ;;
    b1-*) at=42,-3 ;;
    b3-*) at=113,-21 ;;
    s7-*) at=1010,-1836 ;;
    s8-*) at=-1004,2985 ;;
    g22-*|g24-*|g25-*) at=-1000,3030 ;;
    g23-*) at=-1002,3028 ;;
    s9-*) at=994,-836 ;;
    s10-*) at=-1006,-872 ;;
    g13-*) at=-1000.5,22 ;;
    g1-*|g17-*) at=0,-112 ;;
    g3-*) at=-66,4 ;;
    g8-*) at=-2,-3 ;;
    g9-*|g16-*) at=990,80 ;;
    g4-house) at=1021,-1824 ;;
    g20-*) at=978,7.5 ;;
    g15-*|g21-*) at=-30,62 ;;
    g10-*) at=1030,941 ;;
    g11-*) at=938,928 ;;
    g12-*) at=86,-93 ;;
    n1-*) at='-2,50&mpbots=2&mode=coop' ;;
    n2-*) at=-1000,-170 ;;
    n4-*|n6-*) at=-1000,2600 ;;
    n7-*) at=962,-19 ;;
    n5-*) at=-1000,1600 ;;
    # The song clips' tableaux (the m… shots): each biome's own spawn; the island's (mi-*) is the default.
    mk-*) at=1000,-8 ;;
    ms-*) at=-1000.5,22 ;;
    mv-*) at=1000,940 ;;
    mg-*) at=0,-930 ;;
    md-*) at=0,2560 ;;
    mb-*) at=1010,-1836 ;;
    mt-*) at=994,-836 ;;
    mm-*) at=-1000,1602 ;;
    *) at=-2,50 ;;
  esac
  suf=''; [ -n "${SLOW:-}" ] && suf='-slow'
  rm -rf "$OUT/$s$suf"
  view=1920x1080x1; [ -n "${VERTICAL:-}" ] && view=1080x1920x1
  cap='&capture=2'
  # DRAFT=1: half-size frames at 30 fps with no supersampling, to look at a shot before the real take.
  if [ -n "${DRAFT:-}" ]; then cap=''; view=960x540x1; [ -n "${VERTICAL:-}" ] && view=540x960x1; fi
  { echo '//#include lib.js'; echo "window.__only = ['$s'];"; [ -n "${VERTICAL:-}" ] && echo "window.__vertical = true;"; [ -n "${DRAFT:-}" ] && echo "window.__draft = true;"; [ -n "$suf" ] && echo "window.__speed = 0.5; window.__suffix = '$suf';"; tail -n +2 scripts/perf/play/trailer-shots.js; } > scripts/perf/play/_trailer-test.js
  echo "$s$suf: $(VIEW=$view node scripts/perf/run.mjs "http://127.0.0.1:${PORT:-4173}/?at=$at$cap&quality=high" 8 scripts/perf/play/_trailer-test.js 2>&1 | tr -d '\n ' | head -c ${LOGC:-300})"
done
