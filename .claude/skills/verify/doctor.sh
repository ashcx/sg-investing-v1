#!/usr/bin/env bash
# Read-only health check for a locally served integrated SG / Invest instance.
# Usage: doctor.sh [base-url]  (default http://127.0.0.1:4173/sg-investing-v1/)
# Exit 0 when the instance is worth driving. Freshness is a warning, never a
# failure: stale fixture data still drives, it just dates the proof.
set -u
BASE="${1:-http://127.0.0.1:4173/sg-investing-v1/}"
BASE="${BASE%/}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
fail=0

get() { # url outfile -> http status code
  local code
  code="$(curl -s --connect-timeout 3 --max-time 15 -o "$2" -w '%{http_code}' "$1" 2>/dev/null || true)"
  if [ -n "$code" ]; then echo "$code"; else echo 000; fi
}
py() { # file, python expression over variable d -> stdout or empty
  python3 -c "
import json,sys
try:
    d=json.load(open(sys.argv[1]))
    print($2)
except Exception:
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

code="$(get "$BASE/data/status.json" "$TMP/status.json")"
last="$(py "$TMP/status.json" "d.get('last_price_date', '') if isinstance(d.get('last_price_date'), str) else ''")"
published="$(py "$TMP/status.json" "d.get('securities', '')")"
generated="$(py "$TMP/status.json" "d.get('generated_at', '') if isinstance(d.get('generated_at'), str) else ''")"
date_ok=""
case "$last" in
  [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9])
    if python3 -c "
import datetime,sys
try:
    ok=datetime.datetime.strptime(sys.argv[1], '%Y-%m-%d').date().isoformat() == sys.argv[1]
except Exception:
    ok=False
sys.exit(0 if ok else 1)
" "$last" 2>/dev/null; then
      date_ok=1
    fi
    ;;
esac
case "$published" in
  ''|*[!0-9]*) published_ok="" ;;
  *) published_ok=1 ;;
esac
if [ "$code" = 200 ] && [ -n "$date_ok" ] && [ -n "$published_ok" ] && [ -n "$generated" ]; then
  echo "PASS status: last_price_date $last, published securities $published"
else
  echo "FAIL status: data/status.json status $code, last_price_date '${last:-unknown}', published securities '${published:-unknown}', generated_at '${generated:-missing}'"
  fail=1
fi

code="$(get "$BASE/data/universe.json" "$TMP/universe.json")"
count="$(py "$TMP/universe.json" "len(d) if isinstance(d, list) else len(d.get('securities', []))")"
if [ "$code" = 200 ] && [ "${count:-0}" -ge 1 ] 2>/dev/null; then
  echo "PASS universe: $count securities (fixture dataset has 10; real dataset has far more)"
else
  echo "FAIL universe: status $code, securities ${count:-unknown}"
  fail=1
fi
if [ -n "$published_ok" ] && [ -n "$count" ] && [ "$published" != "$count" ]; then
  echo "FAIL count: status.json publishes $published but universe.json holds $count"
  fail=1
fi

if [ -n "$last" ]; then
  age="$(python3 -c "
import datetime,sys
try:
    d=datetime.datetime.strptime(sys.argv[1], '%Y-%m-%d').date()
    if d.isoformat() != sys.argv[1]:
        raise ValueError('not YYYY-MM-DD')
    today=datetime.date.today()
    weekdays=sum(1 for i in range(1, (today-d).days+1) if (d+datetime.timedelta(days=i)).weekday() < 5)
    print(weekdays)
except Exception:
    print('?')
" "$last" 2>/dev/null)"
  if [ "$age" = "?" ]; then
    echo "FAIL freshness: last_price_date '$last' is not a parseable YYYY-MM-DD date"
    fail=1
  elif [ "$age" -gt 5 ] 2>/dev/null; then
    echo "WARN freshness: prices up to $last ($age weekdays ago). Drivable; report the age in the proof."
  else
    echo "PASS freshness: prices up to $last"
  fi
fi

exit "$fail"
