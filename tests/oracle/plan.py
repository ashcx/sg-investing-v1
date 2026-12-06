"""Plan expansion and simulation (docs/architecture.md 2.5)."""

from __future__ import annotations

from bisect import bisect_right
from collections.abc import Callable
from datetime import date
from decimal import Decimal

from tests.oracle.data import Market, Security
from tests.oracle.numbers import fail, is_date, is_decimal, is_positive, make_note, ordered_notes
from tests.oracle.replay import replay
from tests.oracle.validate import ABSENT, toggles

MONTHS = {"month": 1, "quarter": 3, "year": 12}


def _recurring_ok(plan: dict[str, object]) -> bool:
    recurring = plan.get("recurring", ABSENT)
    if recurring is ABSENT:
        return True
    return (
        isinstance(recurring, dict)
        and is_positive(recurring.get("amountSgd"))
        and recurring.get("every") in MONTHS
    )


PLAN_CHECKS: list[tuple[str, Callable[[dict[str, object]], bool]]] = [
    ("symbol", lambda p: isinstance(p.get("symbol"), str)),
    ("dates", lambda p: is_date(p.get("start")) and is_date(p.get("end"))),
    ("start after end", lambda p: str(p["start"]) <= str(p["end"])),
    ("initialSgd", lambda p: is_decimal(p.get("initialSgd"))),
    ("recurring", _recurring_ok),
    ("nothing invested", lambda p: "recurring" in p or Decimal(str(p["initialSgd"])) > 0),
]


def _plan_problem(plan: object) -> str | None:
    if not isinstance(plan, dict):
        return "plan"
    return next((name for name, ok in PLAN_CHECKS if not ok(plan)), None)


def _later_periods(start: str, end: str, every: str) -> list[str]:
    step = MONTHS[every]
    first = date.fromisoformat(start)
    month = (first.month - 1) // step * step + step
    year = first.year
    out = []
    while True:
        year, month = year + month // 12, month % 12
        day = date(year, month + 1, 1).isoformat()
        if day > end:
            return out
        out.append(day)
        month += step


def _has_rate(market: Market, security: Security, day: str) -> bool:
    if security.currency == "SGD":
        return True
    series = market.fx.get(security.currency)
    return series is not None and bisect_right(series.dates, day) > 0


def expand_plan(market: Market, plan: object) -> dict[str, object]:
    problem = _plan_problem(plan)
    if problem:
        return fail("invalid_input", problem)
    assert isinstance(plan, dict)
    symbol, start, end = plan["symbol"], plan["start"], plan["end"]
    security = market.securities.get(symbol)
    if security is None:
        return fail("unknown_symbol", "unknown", symbol=symbol)
    if not security.dates or security.dates[0] > end:
        return fail("no_price_data", "no prices", symbol=symbol)
    eligible = next((d for d in security.dates if _has_rate(market, security, d)), None)
    if eligible is None or eligible > end:
        return fail("no_fx_data", "no rates", symbol=symbol)
    notes = []
    if start < eligible:
        start = eligible
        notes.append(make_note("start_adjusted", "moved", symbol=symbol, date=eligible))
    if "recurring" in plan:
        amount, every = plan["recurring"]["amountSgd"], plan["recurring"]["every"]
        first = format(Decimal(plan["initialSgd"]) + Decimal(amount), "f")
        buys = [(start, first)] + [(day, amount) for day in _later_periods(start, end, every)]
    else:
        buys = [(start, plan["initialSgd"])]
    trades = [{"date": d, "symbol": symbol, "side": "buy", "amountSgd": a} for d, a in buys]
    return {"ok": True, "trades": trades, "notes": notes}


def simulate(market: Market, plan: object, options: object = ABSENT) -> dict[str, object]:
    settings = toggles(options)
    if settings["ok"] is False:
        return settings
    expanded = expand_plan(market, plan)
    if expanded["ok"] is False:
        return expanded
    assert isinstance(plan, dict)
    replay_options = {
        "end": plan["end"],
        "reinvestDividends": settings["reinvest"],
        "applyWithholding": settings["withholding"],
    }
    result = replay(market, expanded["trades"], replay_options)
    if result["ok"] is False:
        return result
    result["notes"] = ordered_notes(list(expanded["notes"]) + list(result["notes"]))  # type: ignore[arg-type]
    return result
