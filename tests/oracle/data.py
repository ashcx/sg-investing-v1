"""Serving-layout dataset reader (docs/architecture.md 1.3) for the oracle."""

from __future__ import annotations

import csv
import json
from dataclasses import dataclass, field
from decimal import Decimal
from pathlib import Path


@dataclass(frozen=True)
class Event:
    date: str
    kind: str
    value: Decimal


@dataclass
class Security:
    symbol: str
    currency: str
    withholding: Decimal
    dates: list[str]
    closes: list[Decimal]
    close_texts: list[str]
    events: list[Event]
    isin: str | None = None
    close_by_date: dict[str, int] = field(default_factory=dict)

    def __post_init__(self) -> None:
        self.close_by_date = {day: index for index, day in enumerate(self.dates)}


@dataclass
class Rates:
    dates: list[str]
    rates: list[Decimal]


@dataclass
class Market:
    securities: dict[str, Security]
    fx: dict[str, Rates]


def _rows(path: Path) -> list[list[str]]:
    if not path.exists():
        return []
    with path.open(encoding="utf-8", newline="") as handle:
        return list(csv.reader(handle))[1:]


def load_dataset(directory: Path, symbols: set[str] | None = None) -> Market:
    """Reads the securities in `symbols` (all when None) and their currencies."""
    universe = json.loads((directory / "universe.json").read_text(encoding="utf-8"))
    securities: dict[str, Security] = {}
    fx: dict[str, Rates] = {}
    for entry in universe:
        symbol = entry["symbol"]
        price_path = directory / "prices" / f"{symbol}.csv"
        if (symbols is not None and symbol not in symbols) or not price_path.exists():
            continue
        prices = _rows(price_path)
        events = [
            Event(d, k, Decimal(v)) for d, k, v in _rows(directory / "events" / f"{symbol}.csv")
        ]
        securities[symbol] = Security(
            symbol=symbol,
            currency=entry["currency"],
            withholding=Decimal(entry["withholding"]),
            dates=[d for d, _ in prices],
            closes=[Decimal(c) for _, c in prices],
            close_texts=[c for _, c in prices],
            events=events,
            isin=entry.get("isin"),
        )
        currency = entry["currency"]
        fx_path = directory / "fx" / f"{currency}.csv"
        if currency != "SGD" and currency not in fx and fx_path.exists():
            rows = _rows(fx_path)
            fx[currency] = Rates([d for d, _ in rows], [Decimal(r) for _, r in rows])
    return Market(securities, fx)
