"""Sprint 17 T4: the Python legacy mapper mirror produces A-table trades the oracle replays."""

from __future__ import annotations

from tests.oracle import replay
from tests.oracle.legacy import (
    legacy_content_id,
    map_legacy_ledger,
    map_legacy_row,
    price_from_gross,
)
from tests.test_ledger17 import FIXTURE, OPTIONS, _market

RESOLVER = {entry["legacy_security_id"]: entry["symbol"] for entry in FIXTURE["securities"]}


def _normalise(trade: dict[str, object]) -> dict[str, object]:
    price = trade.get("price")
    if isinstance(price, str) and "." in price:
        price = price.rstrip("0").rstrip(".")
        return {**trade, "price": price}
    return trade


def test_mapping_matches_the_fixture() -> None:
    trades, skipped = map_legacy_ledger(FIXTURE["legacy_transactions"], RESOLVER.get)
    assert skipped == []
    assert [_normalise(t) for t in trades] == [_normalise(t) for t in FIXTURE["expected_trades"]]


def test_skip_reasons() -> None:
    rows = [
        {
            "transaction_type": "CASH_DEPOSIT",
            "security_id": "x",
            "transaction_date": "2024-01-15",
            "quantity": "0",
            "cash_amount": "100",
            "currency": "SGD",
            "fees": "0",
        },
        {
            "transaction_type": "BUY",
            "security_id": "missing",
            "transaction_date": "2024-01-15",
            "quantity": "10",
            "cash_amount": "100",
            "currency": "SGD",
            "fees": "0",
        },
    ]
    trades, skipped = map_legacy_ledger(rows, RESOLVER.get)
    assert trades == []
    assert skipped[0][0] == 1
    assert "must not name a security" in skipped[0][1]
    assert skipped[1][0] == 2
    assert "unknown security" in skipped[1][1]


def test_gross_price_fallback() -> None:
    assert price_from_gross("5000", "50") == "100"
    assert price_from_gross("3200", "1000") == "3.2"
    assert price_from_gross("100", "3") is None
    trade = map_legacy_row(
        {
            "transaction_type": "BUY",
            "security_id": "40000000-0000-0000-0000-000000000001",
            "transaction_date": "2024-01-15",
            "quantity": "3",
            "cash_amount": "100",
            "currency": "USD",
            "fees": "1",
        },
        RESOLVER.get,
    )
    assert trade["cashAmount"] == "100"
    assert "price" not in trade


def test_content_hash_id_matches_js() -> None:
    row = {
        "transaction_type": "BUY",
        "security_id": "40000000-0000-0000-0000-000000000001",
        "transaction_date": "2024-01-15",
        "quantity": "3",
        "cash_amount": "100",
        "currency": "USD",
        "fees": "1",
    }
    assert legacy_content_id(row) == "legacy-09161dede4675c31"
    trade = map_legacy_row(row, RESOLVER.get)
    assert trade["id"] == "legacy-09161dede4675c31"


def test_numeric_fees_skip_and_batch_continues() -> None:
    rows: list[object] = [
        {
            "transaction_type": "DIVIDEND",
            "security_id": "40000000-0000-0000-0000-000000000002",
            "transaction_date": "2024-01-15",
            "quantity": "0",
            "cash_amount": "55",
            "currency": "SGD",
            "fees": 5,
        },
        {
            "transaction_type": "CASH_DEPOSIT",
            "security_id": None,
            "transaction_date": "2024-01-15",
            "quantity": "0",
            "cash_amount": "100",
            "currency": "SGD",
            "fees": "0",
        },
    ]
    trades, skipped = map_legacy_ledger(rows, RESOLVER.get)
    assert len(trades) == 1
    assert skipped[0][0] == 1
    assert "fees must be a decimal string" in skipped[0][1]


def test_mapped_trades_replay_to_golden_totals() -> None:
    trades, skipped = map_legacy_ledger(FIXTURE["legacy_transactions"], RESOLVER.get)
    assert skipped == []
    result = replay(_market(), trades, OPTIONS)
    assert result["ok"] is True, result
    for key, value in FIXTURE["expected"].items():
        if key.startswith("legacy_"):
            continue
        assert result[key] == value, key
