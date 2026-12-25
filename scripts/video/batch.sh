#!/bin/bash
# scripts/video/batch.sh <workDir> <shot...>: records many shots unattended, one after another, each through
# scripts/video/record.sh, with a watchdog. A take whose frames stop arriving (headless Chrome stalls when the display
# sleeps, or when a second page is left open) is stopped and tried again. Every take gets a new page (see fresh_page).
# Landscape takes go to <workDir>/raw, portrait ones (VERTICAL=1) to <workDir>/raw-v, slow ones (SLOW=1) beside them as
# <shot>-slow. It starts its own receiver for the folder it writes. Needs the preview (PORT, default 4173) and headless
# Chrome on :9333; keep the display awake (caffeinate -d). The log is <workDir>/batch.log.
set -u
export LOGC=${LOGC:-8000}
cd "$(dirname "$0")/../.."
WORK=$1; shift
OUT="$WORK/raw"; [ -n "${VERTICAL:-}" ] && OUT="$WORK/raw-v"
mkdir -p "$OUT"
LOG="$WORK/batch.log"
say() { echo "$(date +%H:%M:%S) $*" | tee -a "$LOG"; }
# A new page for every take, and the old ones closed. Every page of the game lives in one renderer process, and what a
# load leaves behind adds up: on the eleventh full-quality load in a row the renderer failed to allocate a texture and
# died (Skia: tryAllocPixels), and a dead page answers nothing, so every later take waited on it for ever. Closing the
# last page of a renderer ends its process; a new page starts a clean one. It prints the largest renderer's memory
# before the swap (MB), for the log.
fresh_page() {
  python3 - <<'EOF'
import json, subprocess, urllib.request
base = 'http://127.0.0.1:9333/json'
try: pages = [t for t in json.load(urllib.request.urlopen(base, timeout=5)) if t.get('type') == 'page']
except Exception as e: print('chrome not answering:', e); raise SystemExit(1)
ps = subprocess.run(['ps', '-Ao', 'rss,command'], capture_output=True, text=True).stdout.splitlines()
rss = [int(l.split()[0]) for l in ps if '--type=renderer' in l and 'Chrome for Testing' in l]
urllib.request.urlopen(urllib.request.Request(f'{base}/new?about:blank', method='PUT'), timeout=5).read()
for t in pages:
    try: urllib.request.urlopen(f"{base}/close/{t['id']}", timeout=5).read()
    except Exception: pass
print(max(rss) // 1024 if rss else 0)
EOF
}
pkill -f "scripts/video/receiver.mjs" 2>/dev/null; sleep 0.5
node scripts/video/receiver.mjs "$OUT" >/dev/null 2>&1 &
RECV=$!
trap 'kill $RECV 2>/dev/null' EXIT
sleep 1
suf=''; [ -n "${SLOW:-}" ] && suf='-slow'
for s in "$@"; do
  ok=''
  for try in 1 2 3; do
    mem=$(fresh_page) || { say "$s: no Chrome ($mem)"; break; }
    bash scripts/video/record.sh "$OUT" "$s" > "$WORK/.take.log" 2>&1 &
    pid=$!
    last=-1; still=0
    while kill -0 $pid 2>/dev/null; do
      sleep 15
      n=$(ls "$OUT/$s$suf" 2>/dev/null | wc -l | tr -d ' ')
      if [ "$n" = "$last" ]; then still=$((still + 15)); else still=0; last=$n; fi
      # (Loading and a shot's own lead-in take a while with no frames; four minutes of nothing is a stall.)
      if [ $still -ge 240 ]; then say "$s$suf: stalled at $n frames (try $try)"; pkill -f "scripts/video/record.sh" 2>/dev/null; pkill -f "perf/run.mjs" 2>/dev/null; break; fi
    done
    wait $pid 2>/dev/null
    line=$(tr -d '\n' < "$WORK/.take.log")
    took=$(echo "$line" | grep -o '"shot":"[^}]*' | tail -1)
    if [ -n "$took" ] && ! echo "$line" | grep -q '"err"'; then say "$s$suf: $took (renderer before: ${mem} MB)"; ok=1; break; fi
    say "$s$suf: no take (try $try): $(echo "$line" | head -c 300)"
  done
  [ -z "$ok" ] && say "$s$suf: FAILED"
done
say "batch done: $*"
