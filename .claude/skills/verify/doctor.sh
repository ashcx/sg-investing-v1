#!/usr/bin/env bash
# Read-only health check for a locally served SG / Invest instance.
# Usage: doctor.sh [base-url]   (default http://127.0.0.1:8000)
# Exit 0 when the instance is worth driving, 1 otherwise. Freshness is a
# warning, never a failure: stale data still drives, it just dates the proof.
set -u
BASE="${1:-http://127.0.0.1:8000}"
BASE="${BASE%/}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
fail=0

get() { # url outfile -> http status code
  curl -s -o "$2" -w '%{http_code}' "$1" 2>/dev/null || echo 000
}
py() { # file, python expression over variable d -> stdout or empty
  python3 -c "
import json,sys
try:
    d=json.load(open(sys.argv[1]))
    print($2)
except Exception as e:
    print('')
" "$1" 2>/dev/null
}

code="$(get "$BASE/" "$TMP/index.html")"
if [ "$code" = 200 ] && grep -q '<title>SG / Invest' "$TMP/index.html"; then
  echo "PASS page: $BASE/ serves SG / Invest"
else
  echo "FAIL page: $BASE/ returned $code or wrong title"
  fail=1
fi

code="$(get "$BASE/data/catalog.json" "$TMP/catalog.json")"
count="$(py "$TMP/catalog.json" "len(d.get('securities', []))")"
if [ "$code" = 200 ] && [ "${count:-0}" -ge 3000 ] 2>/dev/null; then
  echo "PASS catalog: $count securities"
else
  echo "FAIL catalog: status $code, securities ${count:-unknown}"
  fail=1
fi

code="$(get "$BASE/data/packs/manifest.json" "$TMP/manifest.json")"
if [ "$code" = 200 ]; then
  info="$(py "$TMP/manifest.json" "'%s %s %d' % (d.get('data_snapshot_id','?'), d.get('generated_at','?'), len(d.get('securities', [])))")"
  echo "PASS packs: snapshot $info"
else
  echo "FAIL packs: manifest status $code. Local compute needs built packs; Tier-2 R2 is CORS-locked to the deployed origin. Build (SKILL.md Launch): PYTHONPATH=src python scripts/build_data_packs.py"
  fail=1
fi

code="$(get "$BASE/engine/worker.js" "$TMP/worker.js")"
if [ "$code" = 200 ]; then
  echo "PASS worker: engine/worker.js reachable"
else
  echo "FAIL worker: engine/worker.js returned $code"
  fail=1
fi

code="$(get "$BASE/data/data-status.json" "$TMP/status.json")"
asof="$(py "$TMP/status.json" "d.get('backfill', {}).get('as_of', '')")"
if [ "$code" = 200 ] && [ -n "$asof" ]; then
  age="$(python3 -c "
import datetime,sys
try:
    d=datetime.date.fromisoformat(sys.argv[1])
    print((datetime.date.today()-d).days)
except Exception:
    print('?')
" "$asof" 2>/dev/null)"
  if [ "$age" != "?" ] && [ "$age" -gt 7 ] 2>/dev/null; then
    echo "WARN freshness: data as of $asof ($age days ago). Drivable; report the age in the proof."
  else
    echo "PASS freshness: data as of $asof"
  fi
else
  echo "FAIL status: data/data-status.json status $code"
  fail=1
fi

exit "$fail"
