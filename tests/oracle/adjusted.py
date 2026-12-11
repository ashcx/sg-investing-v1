"""Adjusted-close return (docs/architecture.md 2.6), written independently of the JS engine."""

from __future__ import annotations

from bisect import bisect_left, bisect_right
from decimal import Decimal, localcontext

from tests.oracle.data import Market
from tests.oracle.numbers import CONTEXT, fail, is_date, ratio


def _day_events(dates: list[str], events: list) -> dict[int, list]:
    """Events by the index of the trading day they apply on, in file order."""
    by_index: dict[int, list] = {}
    for event in events:
        index = bisect_left(dates, event.date)
        if index < len(dates):
            by_index.setdefault(index, []).append(event)
    return by_index


def _inputs_ok(symbol: object, start: object, end: object) -> bool:
    return isinstance(symbol, str) and is_date(start) and is_date(end) and str(start) <= str(end)


def adjusted_close_return(
    market: Market, symbol: object, start: object, end: object
) -> dict[str, object]:
    with localcontext(CONTEXT):
        if not _inputs_ok(symbol, start, end):
            return fail("invalid_input", "adjusted-close return input")
        assert isinstance(symbol, str)
        security = market.securities.get(symbol)
        if security is None:
            return fail("unknown_symbol", "unknown", symbol=symbol)
        first = bisect_left(security.dates, str(start))
        last = bisect_right(security.dates, str(end)) - 1
        if first >= len(security.dates) or last <= first:
            return fail("no_price_data", "no prices", symbol=symbol)
        events = _day_events(security.dates, security.events)
        level = Decimal(1)
        for index in range(first + 1, last + 1):
            split, paid = Decimal(1), Decimal(0)
            for event in events.get(index, []):
                if event.kind == "split":
                    split = split * event.value
                else:
                    paid = paid + event.value
            prior = security.closes[index - 1] / split
            kept = Decimal(1) - paid / prior
            if kept <= 0:
                return fail("invalid_data", "dividend", symbol=symbol, date=security.dates[index])
            level = level * (security.closes[index] / prior / kept)
        return {"ok": True, "totalReturn": ratio(level - 1)}
