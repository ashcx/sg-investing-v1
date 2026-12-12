"""Builds tests/fixtures/synthetic, a small serving-layout dataset (docs/architecture.md 1.3).

Run `python tests/fixtures/build_synthetic.py` to rewrite it. The output is deterministic and
tests/test_synthetic_fixture.py fails when the committed files drift from this script.

Coverage: a forward split (AAA), a reverse split (BBB), a split and a dividend on one day (AAA),
US dividends under 30% withholding (AAA, EARLY), SGX dividends (S1A.SI), a GBP security (GBQ.L),
a GBP FX gap long enough to make rates stale, prices starting before the USD series (EARLY) and
after it (LATE), and a security with no events (LATE).
"""

from __future__ import annotations

import json
import random
from dataclasses import dataclass, field
from datetime import date, timedelta
from itertools import pairwise
from pathlib import Path

OUT = Path(__file__).parent / "synthetic"
LAST = date(2022, 6, 30)
HOLIDAYS = {
    "US": {"2020-01-20", "2020-07-03", "2020-12-25", "2021-01-01", "2021-07-05", "2022-01-17"},
    "SG": {"2020-01-24", "2020-05-01", "2020-08-10", "2021-02-12", "2021-08-09", "2022-02-01"},
    "GB": {"2020-04-10", "2020-12-28", "2021-04-02", "2022-04-15"},
}
GBP_GAP = (date(2021, 3, 8), date(2021, 3, 19))


@dataclass
class Spec:
    symbol: str
    name: str
    kind: str
    currency: str
    country: str
    first: date
    price: float
    splits: dict[str, float] = field(default_factory=dict)
    dividends: dict[str, float] = field(default_factory=dict)
    check: bool = True


SPECS = [
    Spec(
        "AAA",
        "Alpha Synthetic Inc",
        "stock",
        "USD",
        "US",
        date(2020, 1, 2),
        180.0,
        splits={"2021-08-02": 4.0, "2022-02-07": 2.0},
        dividends={
            "2020-05-11": 0.82,
            "2020-08-10": 0.82,
            "2020-11-09": 0.85,
            "2021-02-08": 0.85,
            "2021-05-10": 0.88,
            "2021-11-08": 0.23,
            "2022-02-07": 0.12,
            "2022-05-09": 0.12,
        },
    ),
    Spec(
        "BBB",
        "Beta Synthetic ETF",
        "etf",
        "USD",
        "US",
        date(2020, 1, 2),
        3.1,
        splits={"2021-04-12": 0.1},
    ),
    Spec(
        "S1A.SI",
        "Sigma Synthetic REIT",
        "reit",
        "SGD",
        "SG",
        date(2020, 1, 2),
        2.85,
        dividends={
            "2020-05-04": 0.061,
            "2020-11-03": 0.058,
            "2021-05-04": 0.063,
            "2021-11-02": 0.06,
        },
    ),
    Spec(
        "GBQ.L",
        "Gamma Synthetic UCITS ETF GBP (Dist)",
        "etf",
        "GBP",
        "GB",
        date(2020, 1, 2),
        42.5,
        dividends={"2020-06-18": 0.31, "2020-12-17": 0.29, "2021-06-17": 0.33, "2021-12-16": 0.3},
    ),
    Spec(
        "EARLY",
        "Early Synthetic Corp",
        "stock",
        "USD",
        "US",
        date(2019, 7, 1),
        55.0,
        dividends={"2019-09-16": 0.4, "2020-03-16": 0.4, "2020-09-14": 0.42, "2021-09-13": 0.45},
    ),
    Spec("LATE", "Late Synthetic Ltd", "stock", "USD", "US", date(2021, 3, 15), 24.0, check=False),
]
EXCHANGES = {"US": "NYSE", "SG": "SGX", "GB": "LSE"}
WITHHOLDING = {"US": "0.30", "SG": "0", "GB": "0"}


def trading_days(first: date, country: str) -> list[str]:
    days = []
    day = first
    while day <= LAST:
        iso = day.isoformat()
        if day.weekday() < 5 and iso not in HOLIDAYS[country]:
            days.append(iso)
        day += timedelta(days=1)
    return days


def price_rows(spec: Spec, rng: random.Random) -> list[tuple[str, str]]:
    """Unadjusted closes: a random walk per original share, divided by splits to date."""
    value = spec.price
    shares_per_original = 1.0
    rows = []
    for day in trading_days(spec.first, spec.country):
        shares_per_original *= spec.splits.get(day, 1.0)
        value *= 1 + rng.gauss(0.0004, 0.014)
        value -= spec.dividends.get(day, 0.0) * shares_per_original
        rows.append((day, f"{value / shares_per_original:.4f}"))
    return rows


def provider_total_return(spec: Spec, rows: list[tuple[str, str]]) -> str:
    """Yahoo-style adjclose(to) / adjclose(from) - 1 from unadjusted closes and events."""
    growth = 1.0
    for (_, before), (day, close) in pairwise(rows):
        ratio = spec.splits.get(day, 1.0)
        dividend = spec.dividends.get(day, 0.0)
        growth *= (float(close) * ratio) / (float(before) * (1 - dividend * ratio / float(before)))
    return f"{growth - 1:.6f}"


def event_rows(spec: Spec) -> list[str]:
    rows = [(day, 0, "split", ratio) for day, ratio in spec.splits.items()]
    rows += [(day, 1, "dividend", value) for day, value in spec.dividends.items()]
    return [f"{day},{kind},{value:g}" for day, _, kind, value in sorted(rows)]


def fx_rows(currency: str, rng: random.Random) -> list[str]:
    rate = {"USD": 1.3462, "GBP": 1.7581}[currency]
    rows = []
    day = date(2020, 1, 1)
    while day <= LAST:
        rate *= 1 + rng.gauss(0, 0.003)
        in_gap = currency == "GBP" and GBP_GAP[0] <= day <= GBP_GAP[1]
        if day.weekday() < 5 and not in_gap:
            rows.append(f"{day.isoformat()},{rate:.6f}")
        day += timedelta(days=1)
    return rows


def security_entry(spec: Spec, rows: list[tuple[str, str]]) -> dict[str, object]:
    first, last = rows[0][0], rows[-1][0]
    check = None
    if spec.check:
        check = {
            "from": first,
            "to": last,
            "provider_total_return": provider_total_return(spec, rows),
        }
    return {
        "symbol": spec.symbol,
        "name": spec.name,
        "type": spec.kind,
        "currency": spec.currency,
        "exchange": EXCHANGES[spec.country],
        "country": spec.country,
        "groups": ["synthetic"],
        "withholding": WITHHOLDING[spec.country],
        "distribution": "distributing" if spec.dividends else "accumulating",
        "first_date": first,
        "last_date": last,
        "check": check,
    }


def csv_text(header: str, rows: list[str]) -> str:
    return "\n".join([header, *rows]) + "\n"


def build() -> dict[str, str]:
    """Every dataset file as {relative path: text}."""
    rng = random.Random(20261206)
    files: dict[str, str] = {}
    universe = []
    for spec in SPECS:
        rows = price_rows(spec, rng)
        files[f"prices/{spec.symbol}.csv"] = csv_text("date,close", [f"{d},{c}" for d, c in rows])
        files[f"events/{spec.symbol}.csv"] = csv_text("date,type,value", event_rows(spec))
        universe.append(security_entry(spec, rows))
    currencies = {}
    for currency in ("USD", "GBP"):
        rows = fx_rows(currency, rng)
        files[f"fx/{currency}.csv"] = csv_text("date,rate", rows)
        currencies[currency] = {"first_date": rows[0][:10], "last_date": rows[-1][:10]}
    status = {
        "schema": 1,
        "generated_at": "2022-07-01T00:00:00Z",
        "last_price_date": LAST.isoformat(),
        "securities": len(universe),
        "currencies": currencies,
        "excluded": [],
    }
    files["universe.json"] = json.dumps(universe, indent=2) + "\n"
    files["status.json"] = json.dumps(status, indent=2) + "\n"
    return files


def main() -> None:
    for relative, text in build().items():
        path = OUT / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
