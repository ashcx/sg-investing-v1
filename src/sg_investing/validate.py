"""Structural checks from architecture section 4. Each returns a plain reason or None."""

from __future__ import annotations

import itertools
from datetime import date, timedelta
from decimal import Decimal
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Sequence

    from sg_investing.models import Point

MIN_TRADING_DAYS = 20
MAX_GAP_DAYS = 30
SPLIT_DAY_BAND = Decimal("1.7")
MAX_DROPPED_SPIKES = 3
MIN_FX_ROWS = 20
SPIKE_FACTOR = Decimal(3)
SPIKE_REVERSION = Decimal("0.15")
SPIKE_PRICE_FLOOR = Decimal("0.1")
MAX_FX_DAILY_MOVE = Decimal("0.25")
MAX_STALE_WEEKDAYS = 5


def weekdays_between(earlier: date, later: date) -> int:
    """Monday to Friday days after `earlier` up to and including `later`."""
    days = (later - earlier).days
    return sum(
        1 for offset in range(1, days + 1) if (earlier + timedelta(days=offset)).weekday() < 5
    )


def _ascending_and_positive(points: Sequence[Point], label: str) -> str | None:
    for before, after in itertools.pairwise(points):
        if after.date <= before.date:
            return f"dates not strictly ascending at {after.date}"
    for point in points:
        if point.value <= 0:
            return f"non-positive {label} on {point.date}"
    return None


def _split_between(splits: Sequence[Point], before: date, after: date) -> Decimal:
    """Product of the split ratios dated in (before, after]."""
    factor = Decimal(1)
    for split in splits:
        if before < split.date <= after:
            factor *= split.value
    return factor


def _is_isolated_spike(previous: Decimal, current: Decimal, following: Decimal) -> bool:
    """A close at least SPIKE_FACTOR times away from its neighbours that the next close undoes."""
    if max(previous, current) < SPIKE_PRICE_FLOOR:
        return False
    jump = current / previous
    wild = jump >= SPIKE_FACTOR or jump <= 1 / SPIKE_FACTOR
    return wild and abs(following / previous - 1) <= SPIKE_REVERSION


def _series_problem(closes: Sequence[Point]) -> str | None:
    if not closes:
        return "no data from provider"
    if len(closes) < MIN_TRADING_DAYS:
        return f"fewer than {MIN_TRADING_DAYS} trading days"
    return _ascending_and_positive(closes, "close")


def _step_problem(closes: Sequence[Point], splits: Sequence[Point], index: int) -> str | None:
    before, after = closes[index - 1], closes[index]
    gap = (after.date - before.date).days
    if gap > MAX_GAP_DAYS:
        return f"gap of {gap} days before {after.date}"
    factor = _split_between(splits, before.date, after.date)
    if factor != 1:
        if not 1 / SPLIT_DAY_BAND <= after.value / before.value * factor <= SPLIT_DAY_BAND:
            return f"split of {factor} on {after.date} is not reflected in the prices"
        return None
    following = closes[index + 1].value if index + 1 < len(closes) else None
    if following is not None and _is_isolated_spike(before.value, after.value, following):
        return f"isolated price spike on {after.date}"
    return None


def without_spikes(
    closes: Sequence[Point], splits: Sequence[Point]
) -> tuple[list[Point], list[Point]]:
    """Split `closes` into the rows to keep and the isolated-spike rows to drop."""
    kept: list[Point] = []
    dropped: list[Point] = []
    for index, point in enumerate(closes):
        previous = kept[-1] if kept else None
        following = closes[index + 1] if index + 1 < len(closes) else None
        spike = (
            previous is not None
            and following is not None
            and _split_between(splits, previous.date, point.date) == 1
            and _is_isolated_spike(previous.value, point.value, following.value)
        )
        (dropped if spike else kept).append(point)
    return kept, dropped


def validate_prices(closes: Sequence[Point], splits: Sequence[Point]) -> str | None:
    """Reason the unadjusted close series is unfit to publish, or None when it is sound.

    Ordinary large moves are real (a profit warning, a bid) and pass. What fails is a move on
    a split date that the split does not explain, and a bad tick that reverses the next day.
    """
    problem = _series_problem(closes)
    for index in range(1, len(closes)):
        if problem:
            break
        problem = _step_problem(closes, splits, index)
    return problem


def validate_fx(rates: Sequence[Point]) -> str | None:
    if not rates:
        return "no data from provider"
    if len(rates) < MIN_FX_ROWS:
        return f"fewer than {MIN_FX_ROWS} rate rows"
    structural = _ascending_and_positive(rates, "rate")
    if structural:
        return structural
    for before, after in itertools.pairwise(rates):
        if abs(after.value / before.value - 1) > MAX_FX_DAILY_MOVE:
            return f"unexplained rate move on {after.date}"
    return None


def is_stale(last_date: date, last_price_date: date) -> bool:
    return weekdays_between(last_date, last_price_date) > MAX_STALE_WEEKDAYS
