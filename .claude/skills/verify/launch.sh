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
alive() {
  kill -0 "$1" 2>/dev/null && [ "$(ps -o stat= -p "$1" 2>/dev/null | cut -c1)" != "Z" ]
}
if [ -f "$PIDFILE" ]; then
  OLD="$(cat "$PIDFILE" 2>/dev/null || true)"
  if [ -n "$OLD" ] && alive "$OLD"; then
    echo "already running: pid $OLD on port $PORT (see .audit/verify/server.pid)"
    exit 0
  fi
fi
nohup node tools/serve.mjs --root frontend --data tests/fixtures/dataset \
  --port "$PORT" --base /sg-investing-v1/ > .audit/verify/server.log 2>&1 &
SERVER_PID=$!
echo "$SERVER_PID" > "$PIDFILE"
for _ in $(seq 1 40); do
  if ! alive "$SERVER_PID"; then
    echo "FAIL server pid $SERVER_PID died; see .audit/verify/server.log" >&2
    rm -f "$PIDFILE"
    exit 1
  fi
  if "$SKILL_DIR/doctor.sh" "http://127.0.0.1:$PORT/sg-investing-v1/" >/dev/null 2>&1; then
    if ! alive "$SERVER_PID"; then
      echo "FAIL server pid $SERVER_PID died; see .audit/verify/server.log" >&2
      rm -f "$PIDFILE"
      exit 1
    fi
    echo "ready: http://127.0.0.1:$PORT/sg-investing-v1/ (pid $SERVER_PID)"
    exit 0
  fi
  sleep 0.5
done
echo "FAIL server did not become ready; see .audit/verify/server.log" >&2
exit 1
