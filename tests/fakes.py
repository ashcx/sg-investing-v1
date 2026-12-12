"""A deterministic stand-in for Yahoo that behaves like it: it returns split-adjusted history."""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from typing import TYPE_CHECKING

from sg_investing.models import ConfigEntry, FetchFailure, Meta, Point, RawHistory, Security

if TYPE_CHECKING:
    from collections.abc import Collection, Sequence

NOW = datetime(2026, 12, 5, 23, 0, tzinfo=UTC)
LAST_DAY = date(2026, 12, 4)


def weekdays(start: date, end: date) -> list[date]:
    days = (end - start).days + 1
    return [d for d in (start + timedelta(days=i) for i in range(days)) if d.weekday() < 5]


def wavy_closes(days: Sequence[date], base: str = "100") -> list[Point]:
    """Unadjusted closes that wander gently, far below any 40% daily move."""
    start = Decimal(base)
    return [
        Point(day, start + Decimal(i % 9) * Decimal("0.5") + Decimal(i) / 100)
        for i, day in enumerate(days)
    ]


def with_split(closes: Sequence[Point], day: date, ratio: Decimal) -> tuple[Point, ...]:
    """What actually traded when a `ratio`-for-1 split happens on `day`: later prices shrink."""
    return tuple(Point(p.date, p.value / ratio if p.date >= day else p.value) for p in closes)


@dataclass(frozen=True)
class Truth:
    """What a security really traded at, unadjusted, in the quote unit."""

    closes: tuple[Point, ...]
    splits: tuple[Point, ...] = ()
    dividends: tuple[Point, ...] = ()
    meta: Meta = field(default_factory=lambda: Meta("USD", "EQUITY", "NasdaqGS", "Test Corp"))


def adjusted(points: Sequence[Point], splits: Sequence[Point]) -> tuple[Point, ...]:
    """Divide each value by every split ratio dated after it, the way Yahoo does."""
    result = []
    for point in points:
        factor = Decimal(1)
        for split in splits:
            if split.date > point.date:
                factor *= split.value
        result.append(Point(point.date, point.value / factor))
    return tuple(result)


class FakeProvider:
    batch_size = 3

    def __init__(
        self, truths: dict[str, Truth], fx: dict[str, tuple[Point, ...]] | None = None
    ) -> None:
        self.truths = dict(truths)
        self.fx_rates = dict(fx or {})
        self.history_calls: list[tuple[tuple[str, ...], date]] = []
        self.fx_calls: list[tuple[tuple[str, ...], date]] = []
        self.failing: set[str] = set()

    def history(
        self, symbols: Sequence[str], start: date, meta_for: Collection[str] = ()
    ) -> dict[str, RawHistory | FetchFailure]:
        self.history_calls.append((tuple(symbols), start))
        results: dict[str, RawHistory | FetchFailure] = {}
        for symbol in symbols:
            truth = self.truths.get(symbol)
            if truth is None or symbol in self.failing:
                results[symbol] = FetchFailure("no data from provider")
                continue
            closes = adjusted(truth.closes, truth.splits)
            dividends = adjusted(truth.dividends, truth.splits)
            keep = lambda points: tuple(p for p in points if p.date >= start)  # noqa: E731
            results[symbol] = RawHistory(
                closes=keep(closes),
                adjcloses=keep(closes),
                dividends=keep(dividends),
                splits=keep(truth.splits),
                meta=truth.meta if symbol in meta_for else None,
            )
        return results

    def fx(
        self, currencies: Sequence[str], start: date
    ) -> dict[str, tuple[Point, ...] | FetchFailure]:
        self.fx_calls.append((tuple(currencies), start))
        return {
            ccy: tuple(p for p in self.fx_rates[ccy] if p.date >= start)
            if ccy in self.fx_rates
            else FetchFailure("no data from provider")
            for ccy in currencies
        }

    def restate(self, symbol: str, factor: Decimal) -> None:
        truth = self.truths[symbol]
        scaled = tuple(Point(p.date, p.value * factor) for p in truth.closes)
        self.truths[symbol] = replace(truth, closes=scaled)


def entry(symbol: str, name: str = "", groups: tuple[str, ...] = ()) -> ConfigEntry:
    return ConfigEntry(symbol, name, groups)


def flat_fx(days: Sequence[date], rate: str = "1.3") -> tuple[Point, ...]:
    return tuple(Point(day, Decimal(rate)) for day in days)


def sample_security(**overrides) -> Security:
    base = Security(
        symbol="AAA",
        name="Test Corp",
        type="stock",
        currency="USD",
        exchange="NasdaqGS",
        country="US",
        groups=(),
        withholding="0.30",
        distribution="accumulating",
        first_date=date(2026, 1, 5),
        last_date=date(2026, 3, 27),
        check=None,
    )
    return replace(base, **overrides)
