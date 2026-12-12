"""Seeded scenario generator for the engine-versus-oracle differential test.

`generate(dataset_dir, seed, count)` returns `count` scenarios, each
{"family", "kind": "replay"|"simulate"|"adjusted", "trades"|"plan"|"symbol"+"from"+"to",
"options"?}, drawn against the
securities and date ranges of a serving-layout dataset.
"""

from __future__ import annotations

import json
import random
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

Scenario = dict[str, object]


@dataclass(frozen=True)
class Listing:
    symbol: str
    dates: list[str]
    closes: list[float]


def _listings(directory: Path) -> list[Listing]:
    universe = json.loads((directory / "universe.json").read_text(encoding="utf-8"))
    listings = []
    for entry in universe:
        path = directory / "prices" / f"{entry['symbol']}.csv"
        rows = [line.split(",") for line in path.read_text(encoding="utf-8").splitlines()[1:]]
        listings.append(Listing(entry["symbol"], [d for d, _ in rows], [float(c) for _, c in rows]))
    return listings


class Draw:
    """Random choices over one dataset."""

    def __init__(self, listings: list[Listing], rng: random.Random) -> None:
        self.listings = listings
        self.rng = rng

    def listing(self) -> Listing:
        return self.rng.choice(self.listings)

    def day(self, listing: Listing, before: int = 0, after: int = 0) -> str:
        """A date in the listing's range, widened by `before`/`after` calendar days."""
        first = date.fromisoformat(listing.dates[0]) - timedelta(days=before)
        last = date.fromisoformat(listing.dates[-1]) + timedelta(days=after)
        return (first + timedelta(days=self.rng.randint(0, (last - first).days))).isoformat()

    def later(self, day: str, most: int) -> str:
        return (date.fromisoformat(day) + timedelta(days=self.rng.randint(0, most))).isoformat()

    def amount(self, low: int = 1, high: int = 50_000) -> str:
        whole = self.rng.randint(low, high)
        return str(whole) if self.rng.random() < 0.4 else f"{whole}.{self.rng.randint(0, 99):02d}"

    def shares(self) -> str:
        return f"{self.rng.uniform(0.001, 500):.{self.rng.choice([0, 2, 6])}f}".rstrip(".") or "1"

    def price_near(self, listing: Listing, day: str) -> str | None:
        if self.rng.random() < 0.5:
            return None
        index = min(range(len(listing.dates)), key=lambda i: abs(i - _index(listing, day)))
        return f"{listing.closes[index] * self.rng.uniform(0.9, 1.1):.4f}"

    def options(self, end: str | None) -> dict[str, object]:
        options: dict[str, object] = {} if end is None else {"end": end}
        for key in ("reinvestDividends", "applyWithholding"):
            if self.rng.random() < 0.8:
                options[key] = self.rng.random() < 0.5
        return options


def _index(listing: Listing, day: str) -> int:
    return sum(1 for d in listing.dates if d < day)


def one_time(draw: Draw) -> Scenario:
    listing = draw.listing()
    start = draw.day(listing, before=90, after=5)
    plan = {"symbol": listing.symbol, "start": start, "end": draw.later(start, 900)}
    plan["initialSgd"] = draw.amount()
    return {"kind": "simulate", "plan": plan, "options": draw.options(None)}


def recurring(draw: Draw) -> Scenario:
    listing = draw.listing()
    start = draw.day(listing, before=120)
    plan: dict[str, object] = {"symbol": listing.symbol, "start": start}
    plan["end"] = draw.later(start, 1000)
    plan["initialSgd"] = "0" if draw.rng.random() < 0.4 else draw.amount()
    every = draw.rng.choice(["month", "quarter", "year"])
    plan["recurring"] = {"amountSgd": draw.amount(1, 3000), "every": every}
    return {"kind": "simulate", "plan": plan, "options": draw.options(None)}


def _buy(draw: Draw, listing: Listing, explicit: bool) -> dict[str, object]:
    trade: dict[str, object] = {"date": draw.day(listing, before=10), "symbol": listing.symbol}
    trade["side"] = "buy"
    if not explicit:
        trade["amountSgd"] = draw.amount(1, 20_000)
        return trade
    trade["shares"] = draw.shares()
    price = draw.price_near(listing, str(trade["date"]))
    if price is not None:
        trade["price"] = price
    if draw.rng.random() < 0.5:
        trade["fees"] = draw.amount(0, 30)
    return trade


def _sell(draw: Draw, buy: dict[str, object]) -> dict[str, object]:
    fraction = draw.rng.choice([0.25, 0.5, 1.0, draw.rng.random()])
    shares = float(str(buy.get("shares", "10"))) * fraction
    trade = {"date": draw.later(str(buy["date"]), 400), "symbol": buy["symbol"], "side": "sell"}
    trade["shares"] = f"{max(shares, 0.000001):.6f}"
    if draw.rng.random() < 0.3:
        trade["fees"] = draw.amount(0, 20)
    return trade


def ledger(draw: Draw, explicit_share: float) -> Scenario:
    listings = draw.rng.sample(draw.listings, draw.rng.randint(1, min(4, len(draw.listings))))
    trades = []
    for _ in range(draw.rng.randint(1, 8)):
        buy = _buy(draw, draw.rng.choice(listings), draw.rng.random() < explicit_share)
        trades.append(buy)
        if "shares" in buy and draw.rng.random() < 0.5:
            trades.append(_sell(draw, buy))
    draw.rng.shuffle(trades)
    last = max(str(t["date"]) for t in trades)
    end = draw.later(last, 500) if draw.rng.random() < 0.9 else draw.day(listings[0], after=60)
    return {"kind": "replay", "trades": trades, "options": draw.options(end)}


def explicit_ledger(draw: Draw) -> Scenario:
    return ledger(draw, 1.0)


def amount_ledger(draw: Draw) -> Scenario:
    return ledger(draw, 0.0)


def mixed_ledger(draw: Draw) -> Scenario:
    return ledger(draw, 0.5)


ADJUSTED_BREAKS: list[tuple[str, object]] = [
    ("symbol", "ZZZ.UNKNOWN"),
    ("symbol", 7),
    ("from", "2021-02-29"),
    ("to", "20210301"),
    ("from", "2099-01-01"),
    ("to", "1990-01-01"),
    ("from", None),
]


def adjusted(draw: Draw) -> Scenario:
    listing = draw.listing()
    start = draw.day(listing, before=60)
    end = draw.later(start, draw.rng.choice([5, 40, 400, 1500]))
    scenario: Scenario = {"kind": "adjusted", "symbol": listing.symbol, "from": start, "to": end}
    if draw.rng.random() < 0.15:
        key, value = draw.rng.choice(ADJUSTED_BREAKS)
        scenario[key] = value
    return scenario


def _break_plan(draw: Draw) -> Scenario:
    scenario = draw.rng.choice([one_time, recurring])(draw)
    plan = dict(scenario["plan"])
    mutation = draw.rng.choice(
        [
            ("end", str(date.fromisoformat(plan["start"]) - timedelta(days=3))),
            ("start", "1990-01-01"),
            ("start", "2099-01-01"),
            ("end", "1990-06-30"),
            ("symbol", "ZZZ.UNKNOWN"),
            ("initialSgd", "0"),
            ("initialSgd", "-5"),
            ("initialSgd", "1e3"),
            ("start", "2021-02-29"),
            ("recurring", {"amountSgd": "0", "every": "month"}),
            ("recurring", {"amountSgd": "10", "every": "week"}),
            ("recurring", None),
        ]
    )
    plan[mutation[0]] = mutation[1]
    if mutation == ("initialSgd", "0"):
        plan.pop("recurring", None)
    scenario["plan"] = plan
    if draw.rng.random() < 0.1:
        scenario["options"] = {"reinvestDividends": "yes"}
    return scenario


TRADE_BREAKS: list[tuple[str, object]] = [
    ("amountSgd", "0"),
    ("amountSgd", 100),
    ("shares", "-1"),
    ("shares", "0"),
    ("price", "0"),
    ("fees", "abc"),
    ("date", "2021-13-01"),
    ("date", "1980-01-01"),
    ("date", "2099-12-31"),
    ("side", "short"),
    ("symbol", "NOPE"),
    ("symbol", 42),
    ("price", None),
]


def _break_ledger(draw: Draw) -> Scenario:
    scenario = ledger(draw, 0.5)
    trades = [dict(t) for t in scenario["trades"]]
    choice = draw.rng.randint(0, 5)
    if choice == 0:
        scenario["trades"] = []
    elif choice == 1:
        scenario["options"] = {k: v for k, v in scenario["options"].items() if k != "end"}
    elif choice == 2:
        trades.insert(0, {**trades[0], "side": "sell", "shares": "999999"})
        trades[0].pop("amountSgd", None)
        scenario["trades"] = trades
    else:
        key, value = draw.rng.choice(TRADE_BREAKS)
        trades[draw.rng.randrange(len(trades))][key] = value
        scenario["trades"] = trades
    return scenario


def adversarial(draw: Draw) -> Scenario:
    return _break_plan(draw) if draw.rng.random() < 0.4 else _break_ledger(draw)


FAMILIES: list[tuple[str, int, Callable[[Draw], Scenario]]] = [
    ("one_time_plan", 3, one_time),
    ("recurring_plan", 3, recurring),
    ("amount_ledger", 2, amount_ledger),
    ("explicit_ledger", 3, explicit_ledger),
    ("mixed_ledger", 2, mixed_ledger),
    ("adversarial", 3, adversarial),
    ("adjusted_return", 3, adjusted),
]


def generate(directory: Path, seed: int, count: int) -> list[Scenario]:
    draw = Draw(_listings(directory), random.Random(seed))
    names = [name for name, weight, _ in FAMILIES for _ in range(weight)]
    builders = {name: build for name, _, build in FAMILIES}
    scenarios = []
    for _ in range(count):
        name = draw.rng.choice(names)
        scenarios.append({"family": name, **builders[name](draw)})
    return scenarios
