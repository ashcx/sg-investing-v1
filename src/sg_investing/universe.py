"""Universe configuration and the derivation of each Security entry (architecture section 1.4)."""

from __future__ import annotations

import csv
import re
from typing import TYPE_CHECKING

from sg_investing.canonical import dividend_points
from sg_investing.models import ConfigEntry, Country, Exclusion, Security, SecurityType

if TYPE_CHECKING:
    from collections.abc import Sequence
    from pathlib import Path

    from sg_investing.models import Check, Event, Meta, Point

SYMBOL_PATTERN = re.compile(r"^[A-Z0-9][A-Z0-9.\-]*$")
_REIT_NAME = re.compile(r"\b(reit|trust)\b", re.IGNORECASE)
_ETF_GROUPS = frozenset({"us_etf", "ucits_etf", "sgx_etf"})
_LISTING: dict[str, tuple[Country, str, str]] = {"SI": ("SG", "SGX", "0"), "L": ("GB", "LSE", "0")}
_US_WITHHOLDING = "0.30"
_QUOTE_TYPES: dict[str, SecurityType] = {"EQUITY": "stock", "ETF": "etf", "MUTUALFUND": "fund"}


def load_config(path: Path) -> list[ConfigEntry]:
    """Read config/universe.csv, dropping malformed symbols and duplicates."""
    entries: dict[str, ConfigEntry] = {}
    with path.open(newline="", encoding="utf-8") as handle:
        for row in csv.DictReader(handle):
            symbol = (row.get("symbol") or "").strip().upper()
            if not SYMBOL_PATTERN.match(symbol) or symbol in entries:
                continue
            groups = tuple((row.get("groups") or "").split())
            entries[symbol] = ConfigEntry(symbol, (row.get("name") or "").strip(), groups)
    return list(entries.values())


def listing(symbol: str) -> tuple[Country, str | None, str] | None:
    """Country, fixed exchange label and dividend withholding for a symbol's listing."""
    if "." not in symbol:
        return "US", None, _US_WITHHOLDING
    return _LISTING.get(symbol.rsplit(".", 1)[1])


def classify(meta: Meta, entry: ConfigEntry, country: Country) -> SecurityType | None:
    kind = _QUOTE_TYPES.get(meta.quote_type.upper())
    if kind is None:
        return None
    if kind == "stock" and _ETF_GROUPS.intersection(entry.groups):
        return "etf"
    if kind == "stock" and country == "SG" and _REIT_NAME.search(meta.name or entry.name):
        return "reit"
    return kind


def build_security(
    entry: ConfigEntry,
    meta: Meta,
    currency: str,
    closes: Sequence[Point],
    events: Sequence[Event],
    check: Check | None,
) -> Security | Exclusion:
    place = listing(entry.symbol)
    if place is None:
        suffix = entry.symbol.rsplit(".", 1)[1]
        return Exclusion(entry.symbol, f"listing country not supported (.{suffix})")
    country, exchange, withholding = place
    kind = classify(meta, entry, country)
    if kind is None:
        return Exclusion(entry.symbol, f"unsupported quote type {meta.quote_type or 'unknown'}")
    if len(currency) != 3 or not currency.isalpha():
        return Exclusion(entry.symbol, f"unsupported currency {currency or 'unknown'}")
    return Security(
        symbol=entry.symbol,
        name=meta.name or entry.name or entry.symbol,
        type=kind,
        currency=currency.upper(),
        exchange=exchange or meta.exchange or "UNKNOWN",
        country=country,
        groups=entry.groups,
        withholding=withholding,
        distribution="distributing" if dividend_points(events) else "accumulating",
        first_date=closes[0].date,
        last_date=closes[-1].date,
        check=check,
        isin=meta.isin,
    )
