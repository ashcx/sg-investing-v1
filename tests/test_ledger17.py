"""Sprint 17 T1: oracle replay of the legacy fixture, differentially against the JS engine."""

from __future__ import annotations

import json
import shutil
import subprocess
from decimal import Decimal
from pathlib import Path

from tests.oracle.data import Event, Market, Rates, Security
from tests.oracle.replay import replay

ROOT = Path(__file__).resolve().parent.parent
FIXTURE_PATH = ROOT / "tests" / "fixtures" / "legacy-ledger.json"
FIXTURE = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
OPTIONS = {"end": FIXTURE["end"], "reinvestDividends": False, "applyWithholding": False}
KEYS = (
    "investedSgd",
    "valueSgd",
    "gainSgd",
    "realisedGainSgd",
    "unrealisedGainSgd",
    "cashSgd",
    "cashByCurrency",
    "dividends",
    "holdings",
)


def _market() -> Market:
    securities = {}
    for entry in FIXTURE["securities"]:
        rows = FIXTURE["prices"][entry["symbol"]]
        securities[entry["symbol"]] = Security(
            symbol=entry["symbol"],
            currency=entry["currency"],
            withholding=Decimal(0),
            dates=[r[0] for r in rows],
            closes=[Decimal(r[1]) for r in rows],
            close_texts=[r[1] for r in rows],
            events=[],
        )
    fx = {
        "USD": Rates(
            [r[0] for r in FIXTURE["fx_usd_to_sgd"]],
            [Decimal(r[1]) for r in FIXTURE["fx_usd_to_sgd"]],
        )
    }
    return Market(securities, fx)


def _js_results() -> dict[str, dict[str, object]]:
    node = shutil.which("node")
    assert node, "node is required for the differential proof"
    completed = subprocess.run(
        [node, str(ROOT / "tests" / "ledger17-proof.mjs")],
        capture_output=True,
        text=True,
        check=True,
        cwd=ROOT,
        timeout=60,
    )
    return json.loads(completed.stdout)


def test_oracle_matches_hand_totals() -> None:
    result = replay(_market(), FIXTURE["expected_trades"], OPTIONS)
    assert result["ok"] is True, result
    for key, value in FIXTURE["expected"].items():
        if key.startswith("legacy_"):
            continue
        assert result[key] == value, key


def test_oracle_cash_only_matches_hand_totals() -> None:
    result = replay(_market(), FIXTURE["cash_only"]["expected_trades"], OPTIONS)
    assert result["ok"] is True, result
    for key, value in FIXTURE["cash_only"]["expected"].items():
        assert result[key] == value, key


def test_oracle_gross_cash_amount_buy_sell_exact() -> None:
    trades = [
        {"type": "cash_deposit", "date": "2024-01-15", "currency": "USD", "cashAmount": "200"},
        {
            "type": "buy",
            "side": "buy",
            "date": "2024-01-15",
            "symbol": "USAETF",
            "currency": "USD",
            "shares": "3",
            "cashAmount": "100",
            "fees": "1",
        },
        {
            "type": "sell",
            "side": "sell",
            "date": "2024-05-20",
            "symbol": "USAETF",
            "currency": "USD",
            "shares": "1",
            "cashAmount": "40",
            "fees": "2",
        },
    ]
    result = replay(_market(), trades, OPTIONS)
    assert result["ok"] is True, result
    assert result["investedSgd"] == "268.00"
    assert result["cashByCurrency"] == {"USD": "137.00"}
    assert result["cashSgd"] == "184.95"
    assert result["valueSgd"] == "487.35"
    assert result["realisedGainSgd"] == "5.81"
    assert result["holdings"][0]["costSgd"] == "90.23"


def test_oracle_ignores_after_end_cash_for_funding_mode() -> None:
    buy = {
        "type": "buy",
        "side": "buy",
        "date": "2024-01-15",
        "symbol": "USAETF",
        "shares": "10",
        "price": "100",
    }
    future = {"type": "cash_deposit", "date": "2024-06-29", "currency": "USD", "cashAmount": "1"}
    base = replay(_market(), [buy], OPTIONS)
    with_future = replay(_market(), [buy, future], OPTIONS)
    assert base["ok"] is True, base
    assert with_future["ok"] is True, with_future
    for key in ("investedSgd", "valueSgd", "cashByCurrency"):
        assert with_future[key] == base[key], key
    assert any(n["code"] == "trade_after_end" for n in with_future["notes"])


def test_oracle_flags_manual_dividend_that_auto_pays() -> None:
    market = _market()
    market.securities["USAETF"].events = [Event("2024-05-20", "dividend", Decimal("1"))]
    trades = [
        {"type": "cash_deposit", "date": "2024-01-15", "currency": "USD", "cashAmount": "2000"},
        {
            "type": "buy",
            "side": "buy",
            "date": "2024-01-15",
            "symbol": "USAETF",
            "shares": "10",
            "price": "100",
        },
        {
            "type": "dividend",
            "date": "2024-05-20",
            "symbol": "USAETF",
            "currency": "USD",
            "cashAmount": "10",
        },
    ]
    both = replay(market, trades, OPTIONS)
    assert both["ok"] is True, both
    flagged = [n for n in both["notes"] if n["code"] == "dividend_double_count"]
    assert len(flagged) == 1
    assert flagged[0]["symbol"] == "USAETF"
    assert flagged[0]["date"] == "2024-05-20"

    auto_only = replay(market, trades[:2], OPTIONS)
    assert auto_only["ok"] is True, auto_only
    assert not any(n["code"] == "dividend_double_count" for n in auto_only["notes"])


def test_oracle_rejects_more_than_28_significant_digits() -> None:
    huge = "9" * 60
    for trade in (
        {"type": "buy", "side": "buy", "date": "2024-01-15", "symbol": "USAETF", "shares": huge},
        {
            "type": "buy",
            "side": "buy",
            "date": "2024-01-15",
            "symbol": "USAETF",
            "shares": "10",
            "price": "9" * 100,
        },
    ):
        result = replay(_market(), [trade], OPTIONS)
        assert result["ok"] is False, result
        assert result["code"] == "invalid_input", result

    exact = replay(
        _market(),
        [
            {
                "type": "buy",
                "side": "buy",
                "date": "2024-01-15",
                "symbol": "USAETF",
                "shares": "1234567890123456789012345678",
            }
        ],
        OPTIONS,
    )
    assert exact["ok"] is True, exact


def test_js_engine_matches_oracle_exactly() -> None:
    market = _market()
    oracle_mixed = replay(market, FIXTURE["expected_trades"], OPTIONS)
    oracle_cash = replay(market, FIXTURE["cash_only"]["expected_trades"], OPTIONS)
    js = _js_results()
    for label, oracle in (("mixed", oracle_mixed), ("cashOnly", oracle_cash)):
        engine = js[label]
        assert engine["ok"] is True, engine
        for key in KEYS:
            assert engine[key] == oracle[key], (
                f"{label}.{key}: js={engine[key]!r} oracle={oracle[key]!r}"
            )
        a, b = oracle["annualReturn"], engine["annualReturn"]
        assert (a is None) == (b is None)
        if a is not None:
            assert abs(a - b) <= 1e-6, f"{label}.annualReturn: oracle={a} js={b}"
