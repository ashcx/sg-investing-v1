"""Reads and writes the storage layout of architecture section 1.2.

Writes are atomic and skip files whose bytes would not change, so running the same
update twice leaves every file byte-identical.
"""

from __future__ import annotations

import json
import re
import shutil
from datetime import date
from decimal import Decimal
from itertools import groupby
from pathlib import Path
from typing import TYPE_CHECKING, Any

from sg_investing.canonical import format_decimal, sort_events, valid_isin
from sg_investing.models import Check, CurrencySpan, Event, Exclusion, Point, Security, Status

if TYPE_CHECKING:
    from collections.abc import Iterable, Sequence

_SYMBOL = re.compile(r"^[A-Z0-9][A-Z0-9.\-]*$")
_CURRENCY = re.compile(r"^[A-Z]{3}$")
SCHEMA = 1


def _safe(pattern: re.Pattern[str], name: str) -> str:
    if not pattern.match(name):
        raise ValueError(f"unsafe name for a dataset path: {name!r}")
    return name


def series_text(header: str, points: Iterable[Point]) -> str:
    rows = "".join(f"{p.date.isoformat()},{format_decimal(p.value)}\n" for p in points)
    return f"{header}\n{rows}"


def events_text(events: Iterable[Event]) -> str:
    rows = "".join(f"{e.date.isoformat()},{e.kind},{format_decimal(e.value)}\n" for e in events)
    return f"date,type,value\n{rows}"


def parse_series(text: str) -> list[Point]:
    lines = text.splitlines()[1:]
    points = []
    for line in lines:
        day, _, value = line.partition(",")
        points.append(Point(date.fromisoformat(day), Decimal(value)))
    return points


def parse_events(text: str) -> list[Event]:
    events = []
    for line in text.splitlines()[1:]:
        day, kind, value = line.split(",")
        if kind not in {"split", "dividend"}:
            raise ValueError(f"unknown event type {kind!r}")
        events.append(Event(date.fromisoformat(day), kind, Decimal(value)))
    return events


def _security_json(security: Security) -> dict[str, object]:
    check = security.check
    return {
        "symbol": security.symbol,
        "isin": security.isin,
        "name": security.name,
        "type": security.type,
        "currency": security.currency,
        "exchange": security.exchange,
        "country": security.country,
        "groups": list(security.groups),
        "withholding": security.withholding,
        "distribution": security.distribution,
        "first_date": security.first_date.isoformat(),
        "last_date": security.last_date.isoformat(),
        "check": None
        if check is None
        else {
            "from": check.from_date.isoformat(),
            "to": check.to_date.isoformat(),
            "provider_total_return": format_decimal(check.provider_total_return),
        },
    }


def _security_from_json(data: dict[str, Any]) -> Security:
    isin = data.get("isin")
    if isin is not None and not valid_isin(isin):
        raise ValueError(f"invalid isin {isin!r} for {data.get('symbol')!r}")
    raw_check = data["check"]
    check = None
    if isinstance(raw_check, dict):
        check = Check(
            date.fromisoformat(raw_check["from"]),
            date.fromisoformat(raw_check["to"]),
            Decimal(raw_check["provider_total_return"]),
        )
    return Security(
        symbol=data["symbol"],
        name=data["name"],
        type=data["type"],
        currency=data["currency"],
        exchange=data["exchange"],
        country=data["country"],
        groups=tuple(data["groups"]),
        withholding=data["withholding"],
        distribution=data["distribution"],
        first_date=date.fromisoformat(data["first_date"]),
        last_date=date.fromisoformat(data["last_date"]),
        check=check,
        isin=isin,
    )


def universe_text(securities: Iterable[Security]) -> str:
    ordered = sorted(securities, key=lambda s: s.symbol)
    return json.dumps([_security_json(s) for s in ordered], indent=2, ensure_ascii=False) + "\n"


def status_text(status: Status) -> str:
    body = {
        "schema": SCHEMA,
        "generated_at": status.generated_at,
        "last_price_date": status.last_price_date.isoformat() if status.last_price_date else None,
        "securities": status.securities,
        "currencies": {
            code: {
                "first_date": span.first_date.isoformat(),
                "last_date": span.last_date.isoformat(),
            }
            for code, span in sorted(status.currencies.items())
        },
        "excluded": [
            {"symbol": e.symbol, "reason": e.reason}
            for e in sorted(status.excluded, key=lambda e: e.symbol)
        ],
    }
    return json.dumps(body, indent=2, ensure_ascii=False) + "\n"


def parse_status(text: str) -> Status:
    body = json.loads(text)
    last = body["last_price_date"]
    return Status(
        generated_at=body["generated_at"],
        last_price_date=date.fromisoformat(last) if last else None,
        securities=body["securities"],
        currencies={
            code: CurrencySpan(
                date.fromisoformat(span["first_date"]), date.fromisoformat(span["last_date"])
            )
            for code, span in body["currencies"].items()
        },
        excluded=tuple(Exclusion(e["symbol"], e["reason"]) for e in body["excluded"]),
    )


def write_text_atomic(path: Path, text: str) -> bool:
    """Write `text` to `path` via a temporary file. Returns False when the bytes were unchanged."""
    data = text.encode("utf-8")
    if path.exists() and path.read_bytes() == data:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f".{path.name}.tmp")
    temporary.write_bytes(data)
    temporary.replace(path)
    return True


class Dataset:
    """A dataset directory. Tracks which files a run actually changed."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.written: dict[str, int] = {}
        self.removed: list[str] = []
        self._created: set[str] = set()

    def _write(self, path: Path, text: str) -> None:
        name = path.relative_to(self.root).as_posix()
        if not path.exists():
            self._created.add(name)
        if write_text_atomic(path, text):
            self.written[name] = len(text.encode("utf-8"))

    def _forget(self, name: str) -> None:
        """Record a removal, unless this run created the file, in which case nothing changed."""
        if name in self._created:
            self._created.discard(name)
            self.written.pop(name, None)
        else:
            self.removed.append(name)

    def _remove(self, path: Path) -> None:
        if path.is_dir():
            for child in path.rglob("*"):
                if child.is_file():
                    self._forget(child.relative_to(self.root).as_posix())
            shutil.rmtree(path)
        elif path.exists():
            self._forget(path.relative_to(self.root).as_posix())
            path.unlink()

    def _write_yearly(self, directory: Path, header: str, points: Sequence[Point]) -> None:
        by_year = {year: list(group) for year, group in groupby(points, key=lambda p: p.date.year)}
        for year, rows in by_year.items():
            self._write(directory / f"{year}.csv", series_text(header, rows))
        if directory.is_dir():
            for stale in directory.glob("*.csv"):
                if stale.stem not in {str(year) for year in by_year}:
                    self._remove(stale)

    @staticmethod
    def _read_yearly(directory: Path) -> list[Point]:
        points: list[Point] = []
        for file in sorted(directory.glob("*.csv")):
            points.extend(parse_series(file.read_text(encoding="utf-8")))
        return points

    def read_prices(self, symbol: str) -> list[Point]:
        return self._read_yearly(self.root / "prices" / _safe(_SYMBOL, symbol))

    def write_prices(self, symbol: str, points: Sequence[Point]) -> None:
        self._write_yearly(self.root / "prices" / _safe(_SYMBOL, symbol), "date,close", points)

    def read_events(self, symbol: str) -> list[Event]:
        path = self.root / "events" / f"{_safe(_SYMBOL, symbol)}.csv"
        return parse_events(path.read_text(encoding="utf-8")) if path.exists() else []

    def write_events(self, symbol: str, events: Sequence[Event]) -> None:
        path = self.root / "events" / f"{_safe(_SYMBOL, symbol)}.csv"
        self._write(path, events_text(sort_events(events)))

    def read_fx(self, currency: str) -> list[Point]:
        return self._read_yearly(self.root / "fx" / _safe(_CURRENCY, currency))

    def write_fx(self, currency: str, points: Sequence[Point]) -> None:
        self._write_yearly(self.root / "fx" / _safe(_CURRENCY, currency), "date,rate", points)

    def fx_currencies(self) -> list[str]:
        directory = self.root / "fx"
        return (
            sorted(p.name for p in directory.iterdir() if p.is_dir()) if directory.is_dir() else []
        )

    def remove_symbol(self, symbol: str) -> None:
        self._remove(self.root / "prices" / _safe(_SYMBOL, symbol))
        self._remove(self.root / "events" / f"{_safe(_SYMBOL, symbol)}.csv")

    def read_universe(self) -> list[Security]:
        path = self.root / "universe.json"
        if not path.exists():
            return []
        return [_security_from_json(item) for item in json.loads(path.read_text(encoding="utf-8"))]

    def write_universe(self, securities: Iterable[Security]) -> None:
        self._write(self.root / "universe.json", universe_text(securities))

    def read_status(self) -> Status | None:
        path = self.root / "status.json"
        return parse_status(path.read_text(encoding="utf-8")) if path.exists() else None

    def write_status(self, status: Status) -> None:
        self._write(self.root / "status.json", status_text(status))
