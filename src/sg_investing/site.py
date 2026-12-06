"""Build the serving layout (architecture section 1.3) and trimmed test fixtures."""

from __future__ import annotations

import shutil
from dataclasses import replace
from typing import TYPE_CHECKING

from sg_investing.canonical import dividend_points
from sg_investing.dataset import (
    Dataset,
    events_text,
    series_text,
    status_text,
    universe_text,
    write_text_atomic,
)
from sg_investing.models import CurrencySpan, Event, Point, Security, Status

if TYPE_CHECKING:
    from collections.abc import Sequence
    from datetime import date
    from pathlib import Path


def concat_years(directory: Path) -> str:
    """Join per-year CSV files into one, keeping a single header."""
    files = sorted(directory.glob("*.csv"))
    header = files[0].read_text(encoding="utf-8").partition("\n")[0] + "\n"
    rows = "".join(f.read_text(encoding="utf-8").partition("\n")[2] for f in files)
    return header + rows


def build_site(data: Path, out: Path, frontend: Path) -> None:
    """Copy the frontend into `out`, then serve the dataset under `out/data`."""
    shutil.copytree(frontend, out, dirs_exist_ok=True)
    serving = out / "data"
    if serving.exists():
        shutil.rmtree(serving)
    dataset = Dataset(data)
    securities = dataset.read_universe()
    write_text_atomic(serving / "universe.json", universe_text(securities))
    status = dataset.read_status()
    if status is not None:
        write_text_atomic(serving / "status.json", status_text(status))
    for security in securities:
        symbol = security.symbol
        write_text_atomic(
            serving / "prices" / f"{symbol}.csv", concat_years(data / "prices" / symbol)
        )
        events = data / "events" / f"{symbol}.csv"
        write_text_atomic(serving / "events" / f"{symbol}.csv", events.read_text(encoding="utf-8"))
    for currency in dataset.fx_currencies():
        write_text_atomic(serving / "fx" / f"{currency}.csv", concat_years(data / "fx" / currency))


def trim_security(
    security: Security, closes: Sequence[Point], events: Sequence[Event], since: date
) -> tuple[Security, list[Point], list[Event]] | None:
    """Restrict one security to rows on or after `since`.

    The provider total return cannot be recomputed for the shorter window offline, so
    `check` becomes null.
    """
    kept_closes = [p for p in closes if p.date >= since]
    if not kept_closes:
        return None
    kept_events = [e for e in events if e.date >= since]
    trimmed = replace(
        security,
        first_date=kept_closes[0].date,
        distribution="distributing" if dividend_points(kept_events) else "accumulating",
        check=None,
    )
    return trimmed, kept_closes, kept_events


def _trim_fx(rates: Sequence[Point], since: date) -> list[Point]:
    """Rows on or after `since`, plus the last row before it so the first day has a rate."""
    before = [r for r in rates if r.date < since]
    return ([before[-1]] if before else []) + [r for r in rates if r.date >= since]


def make_fixture(data: Path, out: Path, symbols: Sequence[str], since: date) -> None:
    """Write a serving-layout dataset holding only `symbols`, from `since` onward."""
    dataset = Dataset(data)
    universe = {s.symbol: s for s in dataset.read_universe()}
    missing = [s for s in symbols if s not in universe]
    if missing:
        raise ValueError(f"not in the dataset: {', '.join(missing)}")
    status = dataset.read_status()
    if status is None:
        raise ValueError("dataset has no status.json")
    if out.exists():
        shutil.rmtree(out)
    kept: list[Security] = []
    for symbol in symbols:
        trimmed = trim_security(
            universe[symbol], dataset.read_prices(symbol), dataset.read_events(symbol), since
        )
        if trimmed is None:
            raise ValueError(f"{symbol} has no rows on or after {since}")
        security, closes, events = trimmed
        kept.append(security)
        write_text_atomic(out / "prices" / f"{symbol}.csv", series_text("date,close", closes))
        write_text_atomic(out / "events" / f"{symbol}.csv", events_text(events))
    spans: dict[str, CurrencySpan] = {}
    for currency in sorted({s.currency for s in kept} - {"SGD"}):
        rates = _trim_fx(dataset.read_fx(currency), since)
        write_text_atomic(out / "fx" / f"{currency}.csv", series_text("date,rate", rates))
        spans[currency] = CurrencySpan(rates[0].date, rates[-1].date)
    write_text_atomic(out / "universe.json", universe_text(kept))
    fixture_status = Status(
        generated_at=status.generated_at,
        last_price_date=status.last_price_date,
        securities=len(kept),
        currencies=spans,
        excluded=(),
    )
    write_text_atomic(out / "status.json", status_text(fixture_status))
