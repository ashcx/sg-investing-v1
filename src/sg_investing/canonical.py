"""Pure functions that turn provider output into the canonical, unadjusted form."""

from __future__ import annotations

import re
from bisect import bisect_left
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import TYPE_CHECKING

from sg_investing.models import Check, Event, Point

if TYPE_CHECKING:
    from collections.abc import Callable, Iterable, Sequence

PRICE_PLACES = 6
SIGNIFICANT_DIGITS = 7
RATIO_PLACES = 10
RESTATEMENT_TOLERANCE = Decimal("0.005")
SETTLE_HOURS = 22
_MINOR_UNITS = {"GBp": "GBP", "GBX": "GBP"}
_ONE = Decimal(1)
ISIN_SHAPE = re.compile(r"^[A-Z]{2}[A-Z0-9]{9}[0-9]$")


def _isin_check_digit(first_eleven: str) -> int:
    digits = "".join(ch if ch.isdigit() else str(ord(ch) - 55) for ch in first_eleven)
    total = 0
    for index, ch in enumerate(reversed(digits)):
        digit = int(ch)
        if index % 2 == 0:
            digit *= 2
            if digit > 9:
                digit -= 9
        total += digit
    return (10 - total % 10) % 10


def valid_isin(value: object) -> bool:
    """True when `value` is an ISIN string with valid shape and check digit."""
    return (
        isinstance(value, str)
        and ISIN_SHAPE.match(value) is not None
        and _isin_check_digit(value[:11]) == int(value[11])
    )


def clean_isin(value: object) -> str | None:
    """Normalise a provider-supplied ISIN, or None when it is not a reliable one."""
    if not isinstance(value, str):
        return None
    text = value.strip().upper()
    return text if valid_isin(text) else None


def quantize(value: Decimal, places: int) -> Decimal:
    return value.quantize(Decimal(1).scaleb(-places))


def round_significant(value: Decimal, digits: int = SIGNIFICANT_DIGITS) -> Decimal:
    """Round away the digits Yahoo's float32 storage never carried."""
    if value == 0:
        return value
    return value.quantize(Decimal(1).scaleb(value.adjusted() - digits + 1))


def format_decimal(value: Decimal) -> str:
    """Plain decimal string, no exponent and no trailing zeros."""
    text = format(value.normalize(), "f")
    return "0" if text in {"-0", ""} else text


def major_currency(currency: str) -> tuple[str, Decimal]:
    """Return the major currency and the factor that converts a quote in `currency` into it."""
    major = _MINOR_UNITS.get(currency)
    if major is None:
        return currency, _ONE
    return major, Decimal("0.01")


def snap_split_ratio(ratio: Decimal) -> Decimal:
    """Rounds float noise out of a split ratio, keeping reverse splits as exact reciprocals."""
    if ratio <= 0:
        return ratio
    if ratio < 1:
        inverse = _ONE / ratio
        nearest = inverse.to_integral_value()
        if abs(inverse - nearest) < Decimal("0.001") and nearest > 0:
            return quantize(_ONE / nearest, RATIO_PLACES)
    return quantize(ratio, RATIO_PLACES)


def dedupe_by_date(points: Iterable[Point]) -> list[Point]:
    """Sort ascending and keep the first point seen for each date."""
    seen: dict[date, Point] = {}
    for point in points:
        seen.setdefault(point.date, point)
    return [seen[day] for day in sorted(seen)]


def unadjust(
    points: Sequence[Point], splits: Sequence[Point], scale: Decimal = _ONE
) -> list[Point]:
    """Multiply each value by every split ratio strictly after its date, then by `scale`.

    The provider divides history by each later split, so this restores what traded that day.
    """
    ordered = sorted(points, key=lambda point: point.date)
    later_first = sorted(splits, key=lambda split: split.date, reverse=True)
    result: list[Point] = []
    factor = _ONE
    pending = 0
    for point in reversed(ordered):
        while pending < len(later_first) and later_first[pending].date > point.date:
            factor *= later_first[pending].value
            pending += 1
        restored = round_significant(point.value * factor * scale)
        result.append(Point(point.date, quantize(restored, PRICE_PLACES)))
    result.reverse()
    return result


def snap_to_trading_days(
    points: Iterable[Point],
    trading_days: Sequence[date],
    combine: Callable[[Decimal, Decimal], Decimal],
) -> list[Point]:
    """Move each point to the first trading day on or after it, combining points that collide.

    A point after the last trading day is dropped. It is picked up once a later row exists.
    """
    snapped: dict[date, Decimal] = {}
    for point in points:
        index = bisect_left(trading_days, point.date)
        if index == len(trading_days):
            continue
        day = trading_days[index]
        snapped[day] = combine(snapped[day], point.value) if day in snapped else point.value
    return [Point(day, snapped[day]) for day in sorted(snapped)]


def merge_points(stored: Sequence[Point], new: Sequence[Point]) -> list[Point]:
    """Union by date. A stored row is never overwritten, so updates only append."""
    return dedupe_by_date([*stored, *new])


def sort_events(events: Iterable[Event]) -> list[Event]:
    """Ascending by date, splits before dividends on the same date."""
    return sorted(events, key=lambda event: (event.date, event.kind != "split"))


def merge_events(stored: Sequence[Event], new: Sequence[Event]) -> list[Event]:
    seen: dict[tuple[date, str], Event] = {}
    for event in [*stored, *new]:
        seen.setdefault((event.date, event.kind), event)
    return sort_events(seen.values())


def to_events(splits: Iterable[Point], dividends: Iterable[Point]) -> list[Event]:
    return sort_events(
        [Event(point.date, "split", point.value) for point in splits]
        + [Event(point.date, "dividend", point.value) for point in dividends]
    )


def split_points(events: Iterable[Event]) -> list[Point]:
    return [Point(event.date, event.value) for event in events if event.kind == "split"]


def dividend_points(events: Iterable[Event]) -> list[Point]:
    return [Point(event.date, event.value) for event in events if event.kind == "dividend"]


def _differs(stored: Decimal, new: Decimal) -> bool:
    if stored == new:
        return False
    if stored == 0:
        return True
    return abs(new / stored - _ONE) > RESTATEMENT_TOLERANCE


def first_mismatch(stored: Sequence[Point], new: Sequence[Point]) -> date | None:
    """The first date present in both series whose values differ by more than 0.5%."""
    stored_by_date = {point.date: point.value for point in stored}
    for point in sorted(new, key=lambda p: p.date):
        old = stored_by_date.get(point.date)
        if old is not None and _differs(old, point.value):
            return point.date
    return None


def settled_through(now: datetime, hours: int = SETTLE_HOURS) -> date:
    """The last calendar date whose daily bar is final at `now` (UTC)."""
    return (now - timedelta(hours=hours)).date()


def trim_after(points: Iterable[Point], cutoff: date) -> list[Point]:
    return [point for point in points if point.date <= cutoff]


def total_return(adjcloses: Sequence[Point], first: date, last: date) -> Check | None:
    """The provider's own total return over the covered window, or None when there is none.

    The check window is the part of [first, last] the adjcloses actually cover: the
    provider's adjclose series sometimes starts or ends inside the published window,
    and a check over exactly that covered window is honest about what it proves
    (architecture section 4).
    """
    inside = [p for p in adjcloses if first <= p.date <= last and p.value > 0]
    if len(inside) < 2:
        return None
    start, end = min(inside, key=lambda p: p.date), max(inside, key=lambda p: p.date)
    return Check(start.date, end.date, quantize(end.value / start.value - _ONE, PRICE_PLACES))


def extend_check(check: Check, adjcloses: Sequence[Point], last: date) -> Check:
    """Chain the stored total return forward using the ratio of adjcloses in a recent window.

    The ratio of two adjcloses before any later event is unchanged by that event, so it is
    safe to combine a long stored return with a short freshly fetched window.
    """
    by_date = {p.date: p.value for p in adjcloses}
    base, end = by_date.get(check.to_date), by_date.get(last)
    if base is None or end is None or base <= 0 or end <= 0 or last <= check.to_date:
        return check
    grown = (_ONE + check.provider_total_return) * end / base - _ONE
    return Check(check.from_date, last, quantize(grown, PRICE_PLACES))


def merge_fx_seed(seed: Sequence[Point], rates: Sequence[Point]) -> list[Point]:
    """Prepend seed rows that predate the provider's first rate."""
    first = rates[0].date if rates else None
    earlier = [Point(p.date, quantize(p.value, PRICE_PLACES)) for p in seed]
    return [p for p in earlier if first is None or p.date < first] + list(rates)
