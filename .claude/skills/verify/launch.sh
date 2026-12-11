#!/usr/bin/env bash
# Start the integrated app locally on the fixture dataset for verification.
# Usage: launch.sh [port]  (default 4173)
# Serves frontend/ under /sg-investing-v1/ with tests/fixtures/dataset mounted
# at data/, exactly as playwright.config.js does. Records its PID for cleanup.
set -u
PORT="${1:-4173}"
SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SKILL_DIR/../../.." && pwd)"
cd "$REPO_ROOT" || exit 1
mkdir -p .audit/verify
PIDFILE=.audit/verify/server.pid
if [ -f "$PIDFILE" ]; then
  OLD="$(cat "$PIDFILE" 2>/dev/null || true)"
  if [ -n "$OLD" ] && kill -0 "$OLD" 2>/dev/null; then
    echo "already running: pid $OLD on port $PORT (see .audit/verify/server.pid)"
    exit 0
  fi
fi
nohup node tools/serve.mjs --root frontend --data tests/fixtures/dataset \
  --port "$PORT" --base /sg-investing-v1/ > .audit/verify/server.log 2>&1 &
echo $! > "$PIDFILE"
for _ in $(seq 1 40); do
  if "$SKILL_DIR/doctor.sh" "http://127.0.0.1:$PORT/sg-investing-v1/" >/dev/null 2>&1; then
    echo "ready: http://127.0.0.1:$PORT/sg-investing-v1/ (pid $(cat "$PIDFILE"))"
    exit 0
  fi
  sleep 0.5
done
echo "FAIL server did not become ready; see .audit/verify/server.log" >&2
exit 1
