# ruff: noqa: T201
"""Sprint 19 entry probe: does the Yahoo provider supply a reliable ISIN per symbol?

Network-only script, run once for the entry baseline (2026-12-11). It is not part of
the test suite. Sample: the fixture symbols plus the first 10 symbols of each listing
class (US, .SI, .L) in config/universe.csv order. Sources checked per symbol:
history metadata, ticker info, and yfinance get_isin(). A value counts as reliable
only when it has ISIN shape and a valid check digit (Luhn). Separately, three
candidate ISINs taken from public issuer or exchange pages are probed in reverse:
Yahoo search by ISIN must return the same symbol (QQQ, AAPL) or the same fund name
(CSPX.L, where Yahoo returns another listing of the same share class).
"""

from __future__ import annotations

import csv
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import yfinance as yf

ROOT = Path(__file__).resolve().parents[3]
ISIN_SHAPE = re.compile(r"^[A-Z]{2}[A-Z0-9]{9}[0-9]$")
CANDIDATES = [
    (
        "QQQ",
        "US46090E1038",
        "https://www.invesco.com/us/financial-products/etfs/product-detail?audienceType=Retail",
    ),
    (
        "AAPL",
        "US0378331005",
        "https://www.fidelity.co.uk/factsheet-data/factsheet/US0378331005-apple-inc/key-statistics",
    ),
    (
        "CSPX.L",
        "IE00B5BMR087",
        "https://www.ishares.com/uk/individual/en/products/253743/ishares-core-s-p-500-ucits-etf-cspx",
    ),
]


def luhn_ok(isin: str) -> bool:
    digits = "".join(ch if ch.isdigit() else str(ord(ch) - 55) for ch in isin[:11])
    total = 0
    for index, ch in enumerate(reversed(digits)):
        digit = int(ch)
        if index % 2 == 0:
            digit *= 2
            if digit > 9:
                digit -= 9
        total += digit
    return (10 - total % 10) % 10 == int(isin[11])


def reliable(value: object) -> bool:
    return isinstance(value, str) and bool(ISIN_SHAPE.match(value)) and luhn_ok(value)


def sample() -> list[str]:
    fixture = [
        entry["symbol"]
        for entry in json.loads((ROOT / "tests/fixtures/dataset/universe.json").read_text())
    ]
    picked: list[str] = []
    counts = {"US": 0, "SI": 0, "L": 0}
    with (ROOT / "config/universe.csv").open(newline="", encoding="utf-8") as handle:
        rows = [row["symbol"].strip() for row in csv.DictReader(handle) if row.get("symbol")]
    for symbol in rows:
        klass = "SI" if symbol.endswith(".SI") else "L" if symbol.endswith(".L") else "US"
        if counts[klass] < 10:
            picked.append(symbol)
            counts[klass] += 1
    return list(dict.fromkeys([*fixture, *picked]))


def probe(symbol: str) -> dict:
    ticker = yf.Ticker(symbol)
    row: dict = {"symbol": symbol}
    for label, call in (
        ("history_metadata", ticker.get_history_metadata),
        ("info", lambda: ticker.info),
        ("get_isin", ticker.get_isin),
    ):
        try:
            raw = call()
        except Exception as error:  # noqa: BLE001 - probe records failures, never raises
            row[label] = f"ERROR {type(error).__name__}"
            continue
        if label == "get_isin":
            row[label] = raw
        elif isinstance(raw, dict):
            row[label] = raw.get("isin")
        else:
            row[label] = f"non-dict {type(raw).__name__}"
    return row


def present(value: object) -> bool:
    return value not in (None, "", "-", "non-dict HistoryMetadata") and not str(value).startswith(
        "ERROR"
    )


def main() -> int:
    assert reliable("US0378331005")
    assert reliable("US46090E1038")
    assert reliable("IE00B5BMR087")
    assert not reliable("US0378331006")
    symbols = sample()
    print(f"sample size: {len(symbols)}")
    print("sample:", ", ".join(symbols))
    with ThreadPoolExecutor(max_workers=4) as pool:
        rows = list(pool.map(probe, symbols))
    for label in ("history_metadata", "info", "get_isin"):
        values = [row[label] for row in rows]
        found = [v for v in values if present(v)]
        print(
            f"{label}: present={len(found)} reliable={sum(reliable(v) for v in values)} "
            f"absent={len(values) - len(found)}"
        )
        for row in rows:
            if present(row[label]):
                print(f"  {row['symbol']} {label}={row[label]!r} reliable={reliable(row[label])}")
    print("reverse probe (candidate ISIN -> Yahoo search top quote):")
    for symbol, isin, source in CANDIDATES:
        quotes = yf.Search(query=isin, max_results=3).quotes
        top = quotes[0] if quotes else {}
        print(
            f"  {symbol} {isin} reliable_shape={reliable(isin)} top={top.get('symbol')} "
            f"longname={top.get('longname')!r} source={source}"
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
