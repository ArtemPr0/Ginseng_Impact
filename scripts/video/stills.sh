#!/bin/bash
# scripts/video/stills.sh <workDir>: everything a cut needs besides the takes. The caption cards of
# <workDir>/cards.js (written by scripts/video/cuts.py) into <workDir>/raw/cards, the studio renders of the raw
# Meshy models (scripts/video/studio.js) into <workDir>/raw/studio, and the trailer's grid of them
# (scripts/video/meshygrid.py). Needs the preview (PORT, default 4173) and headless Chrome on :9333 with one page;
# starts its own receiver. Run cuts.py first.
set -u
cd "$(dirname "$0")/../.."
WORK=$1
[ -f "$WORK/cards.js" ] || { echo "no $WORK/cards.js: run scripts/video/cuts.py first"; exit 2; }
pkill -f "scripts/video/receiver.mjs" 2>/dev/null; sleep 0.5
node scripts/video/receiver.mjs "$WORK/raw" >/dev/null 2>&1 &
RECV=$!
trap 'kill $RECV 2>/dev/null' EXIT
sleep 1
URL="http://127.0.0.1:${PORT:-4173}/?at=-2,50"
{ echo '//#include lib.js'; cat "$WORK/cards.js"; tail -n +2 scripts/perf/play/trailer-cards.js; } > scripts/perf/play/_cards.js
echo "cards: $(node scripts/perf/run.mjs "$URL" 8 scripts/perf/play/_cards.js 2>&1 | tr -d '\n ' | head -c 200)"
echo "studio: $(node scripts/perf/run.mjs - 0 scripts/video/studio.js 2>&1 | tr -d '\n ' | head -c 600)"
python3 scripts/video/meshygrid.py "$WORK"
ls "$WORK/raw/cards" | wc -l; ls "$WORK/raw/studio"
