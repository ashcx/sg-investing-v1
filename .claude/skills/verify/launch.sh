#!/usr/bin/env bash
# Start a locally served SG / Invest instance for verification.
# Usage: launch.sh [port]   (default 8000)
# Requires built packs (frontend/data/packs/manifest.json); see SKILL.md Launch.
set -u
PORT="${1:-8000}"
SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SKILL_DIR/../../.." && pwd)"
cd "$REPO_ROOT" || exit 1
mkdir -p .audit/verify
if [ ! -f frontend/data/packs/manifest.json ]; then
  echo "FAIL packs missing: frontend/data/packs/manifest.json not found." >&2
  echo "Build them first (SKILL.md, Launch): pip install -e \".[dev,market-data]\" && PYTHONPATH=src python scripts/build_data_packs.py" >&2
  exit 1
fi
PIDFILE=.audit/verify/server.pid
if [ -f "$PIDFILE" ]; then
  OLD="$(cat "$PIDFILE" 2>/dev/null || true)"
  if [ -n "$OLD" ] && kill -0 "$OLD" 2>/dev/null; then
    echo "already running: pid $OLD on port $PORT (see .audit/verify/server.pid)"
    exit 0
  fi
fi
nohup python3 -m http.server "$PORT" --bind 127.0.0.1 --directory frontend > .audit/verify/server.log 2>&1 &
echo $! > "$PIDFILE"
for _ in $(seq 1 40); do
  if "$SKILL_DIR/doctor.sh" "http://127.0.0.1:$PORT" >/dev/null 2>&1; then
    echo "ready: http://127.0.0.1:$PORT/ (pid $(cat "$PIDFILE"))"
    exit 0
  fi
  sleep 0.5
done
echo "FAIL server did not become ready; see .audit/verify/server.log" >&2
exit 1
