"""Sprint 17 T6: explicit fees affect cost and cash in the oracle exactly as in JS."""

from __future__ import annotations

from tests.oracle import replay
from tests.test_ledger17 import OPTIONS, _market

FEE_TRADES = [
    {"type": "cash_deposit", "date": "2024-01-15", "currency": "USD", "cashAmount": "10000"},
    {
        "type": "buy",
        "side": "buy",
        "date": "2024-01-15",
        "symbol": "USAETF",
        "currency": "USD",
        "shares": "50",
        "price": "100",
        "fees": "5",
    },
    {"type": "cash_deposit", "date": "2024-02-15", "currency": "SGD", "cashAmount": "5000"},
    {
        "type": "buy",
        "side": "buy",
        "date": "2024-02-15",
        "symbol": "SGREIT",
        "currency": "SGD",
        "shares": "1000",
        "price": "3.20",
        "fees": "5",
    },
    {
        "type": "dividend",
        "date": "2024-04-10",
        "symbol": "SGREIT",
        "currency": "SGD",
        "cashAmount": "55",
        "fees": "5",
    },
    {
        "type": "sell",
        "side": "sell",
        "date": "2024-05-20",
        "symbol": "USAETF",
        "currency": "USD",
        "shares": "10",
        "price": "105",
        "fees": "4",
    },
    {"type": "cash_withdrawal", "date": "2024-06-10", "currency": "SGD", "cashAmount": "1000"},
]


def test_oracle_fees_match_hand_totals() -> None:
    result = replay(_market(), FEE_TRADES, OPTIONS)
    assert result["ok"] is True, result
    assert result["investedSgd"] == "17400.00"
    assert result["valueSgd"] == "18448.35"
    assert result["gainSgd"] == "1048.35"
    assert result["cashByCurrency"] == {"SGD": "845.00", "USD": "6041.00"}
    assert result["cashSgd"] == "9000.35"
    assert result["realisedGainSgd"] == "60.30"
    assert result["unrealisedGainSgd"] == "877.64"
    assert result["dividends"] == {"grossSgd": "55.00", "taxSgd": "0.00", "netSgd": "50.00"}


def test_oracle_buy_fees_raise_trade_funded_invested() -> None:
    market = _market()
    no_fees = replay(
        market,
        [{"type": "buy", "date": "2024-01-15", "symbol": "USAETF", "shares": "50", "price": "100"}],
        OPTIONS,
    )
    with_fees = replay(
        market,
        [
            {
                "type": "buy",
                "date": "2024-01-15",
                "symbol": "USAETF",
                "shares": "50",
                "price": "100",
                "fees": "5",
            }
        ],
        OPTIONS,
    )
    assert no_fees["investedSgd"] == "6700.00"
    assert with_fees["investedSgd"] == "6706.70"
    assert with_fees["holdings"][0]["costSgd"] == "6706.70"
