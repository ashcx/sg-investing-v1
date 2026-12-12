import json
from dataclasses import replace
from datetime import date
from decimal import Decimal
from pathlib import Path

from sg_investing.canonical import format_decimal
from sg_investing.dataset import Dataset
from sg_investing.models import Event, Exclusion, Meta, Point, RawHistory
from sg_investing.pipeline import (
    HISTORY_START,
    Published,
    Refetch,
    apply_tail,
    bootstrap,
    exclude,
    update,
)
from tests.fakes import (
    LAST_DAY,
    NOW,
    FakeProvider,
    Truth,
    entry,
    flat_fx,
    sample_security,
    wavy_closes,
    weekdays,
    with_split,
)

DAYS = weekdays(date(2026, 1, 5), LAST_DAY)
FX_DAYS = weekdays(date(2025, 12, 1), LAST_DAY)
SGD_META = Meta("SGD", "EQUITY", "SES", "Test Bank")
GBP_PENCE_META = Meta("GBp", "ETF", "LSE", "Test Footsie")


def truth(**overrides) -> Truth:
    return replace(Truth(closes=tuple(wavy_closes(DAYS))), **overrides)


def provider(**truths: Truth) -> FakeProvider:
    return FakeProvider(
        truths,
        {"USD": flat_fx(FX_DAYS, "1.3"), "GBP": flat_fx(FX_DAYS, "1.7")},
    )


def snapshot(root: Path) -> dict[str, bytes]:
    return {p.relative_to(root).as_posix(): p.read_bytes() for p in root.rglob("*") if p.is_file()}


def boot(tmp_path: Path, fake: FakeProvider, *symbols: str):
    entries = [entry(s) for s in symbols]
    dataset = Dataset(tmp_path / "data")
    status = bootstrap(fake, dataset, entries, tmp_path / "seed", NOW)
    return dataset, status


def run_update(tmp_path: Path, fake: FakeProvider, *symbols: str):
    dataset = Dataset(tmp_path / "data")
    status = update(fake, dataset, [entry(s) for s in symbols], tmp_path / "seed", NOW)
    return dataset, status


def universe(root: Path) -> dict[str, dict]:
    return {s["symbol"]: s for s in json.loads((root / "universe.json").read_text())}


def test_bootstrap_publishes_good_symbols_and_explains_every_exclusion(tmp_path):
    short = Truth(closes=tuple(wavy_closes(DAYS[:10])))
    jump = wavy_closes(DAYS)
    for index in (20, 40, 60, 80):
        jump[index] = Point(jump[index].date, jump[index].value * 4)
    fake = provider(AAA=truth(), SHORT=short, JUMP=truth(closes=tuple(jump)))
    dataset, status = boot(tmp_path, fake, "AAA", "SHORT", "JUMP", "NODATA")
    reasons = {e.symbol: e.reason for e in status.excluded}
    assert reasons["NODATA"] == "no data from provider"
    assert reasons["SHORT"] == "fewer than 20 trading days"
    assert reasons["JUMP"] == f"4 isolated price spikes, the first on {jump[20].date}"
    assert list(universe(dataset.root)) == ["AAA"]
    assert status.securities == 1
    assert not (dataset.root / "prices/JUMP").exists()
    assert not (dataset.root / "events/NODATA.csv").exists()


def test_published_security_carries_the_derived_metadata(tmp_path):
    dividend = Point(DAYS[50], Decimal("0.25"))
    fake = provider(
        AAA=truth(dividends=(dividend,)),
        ZZZ=truth(),
        **{"B.SI": truth(meta=SGD_META), "D.L": truth(meta=Meta("USD", "ETF", "LSE", "Acc ETF"))},
    )
    dataset, _ = boot(tmp_path, fake, "AAA", "ZZZ", "B.SI", "D.L")
    found = universe(dataset.root)
    aaa = found["AAA"]
    assert (aaa["type"], aaa["country"], aaa["withholding"], aaa["distribution"]) == (
        "stock",
        "US",
        "0.30",
        "distributing",
    )
    assert (aaa["first_date"], aaa["last_date"]) == (DAYS[0].isoformat(), LAST_DAY.isoformat())
    assert aaa["check"]["from"] == DAYS[0].isoformat()
    assert found["ZZZ"]["distribution"] == "accumulating"
    assert (found["B.SI"]["country"], found["B.SI"]["exchange"], found["B.SI"]["withholding"]) == (
        "SG",
        "SGX",
        "0",
    )
    assert found["D.L"]["type"] == "etf"
    assert found["D.L"]["country"] == "GB"
    assert found["D.L"]["currency"] == "USD"


def test_isin_from_provider_metadata_reaches_universe_json(tmp_path):
    meta = Meta("USD", "EQUITY", "NasdaqGS", "Test Corp", isin="US46090E1038")
    fake = provider(AAA=truth(meta=meta), ZZZ=truth())
    dataset, _ = boot(tmp_path, fake, "AAA", "ZZZ")
    found = universe(dataset.root)
    assert found["AAA"]["isin"] == "US46090E1038"
    assert found["ZZZ"]["isin"] is None


def test_sgx_trusts_are_reits_and_unsupported_listings_are_excluded(tmp_path):
    reit = Meta("SGD", "EQUITY", "SES", "Test Commercial Trust")
    fake = provider(**{"T.SI": truth(meta=reit), "V.SW": truth()})
    dataset, status = boot(tmp_path, fake, "T.SI", "V.SW")
    assert universe(dataset.root)["T.SI"]["type"] == "reit"
    assert {e.symbol: e.reason for e in status.excluded} == {
        "V.SW": "listing country not supported (.SW)"
    }


def test_bootstrap_stores_unadjusted_prices_and_events(tmp_path):
    split_day = DAYS[100]
    wavy = {p.date: p.value for p in wavy_closes(DAYS)}
    split = Point(split_day, Decimal(10))
    dividend = Point(DAYS[50], Decimal("0.30"))
    traded = with_split(wavy_closes(DAYS), split_day, Decimal(10))
    fake = provider(AAA=truth(closes=traded, splits=(split,), dividends=(dividend,)))
    dataset, _ = boot(tmp_path, fake, "AAA")
    stored = {p.date: p.value for p in dataset.read_prices("AAA")}
    assert stored[DAYS[10]] == wavy[DAYS[10]].quantize(Decimal("0.000001"))
    assert stored[split_day] == (wavy[split_day] / 10).quantize(Decimal("0.000001"))
    events = (dataset.root / "events/AAA.csv").read_text().splitlines()
    assert events == [
        "date,type,value",
        f"{dividend.date},dividend,0.3",
        f"{split_day},split,10",
    ]


def test_pence_quoted_symbols_are_stored_in_pounds(tmp_path):
    pence = tuple(Point(p.date, p.value * 10) for p in wavy_closes(DAYS))
    fake = provider(**{"UK.L": truth(closes=pence, meta=GBP_PENCE_META)})
    dataset, _ = boot(tmp_path, fake, "UK.L")
    assert universe(dataset.root)["UK.L"]["currency"] == "GBP"
    first = dataset.read_prices("UK.L")[0]
    assert first.value == pence[0].value / 100


def test_a_symbol_without_fx_is_excluded_and_its_files_removed(tmp_path):
    fake = FakeProvider({"AAA": truth()}, {})
    dataset, status = boot(tmp_path, fake, "AAA")
    assert [(e.symbol, e.reason) for e in status.excluded] == [("AAA", "no FX data for USD")]
    assert not (dataset.root / "prices/AAA").exists()


def test_a_stale_symbol_is_excluded_with_its_last_price_date(tmp_path):
    stale = Truth(closes=tuple(wavy_closes(DAYS[:-10])))
    fake = provider(AAA=truth(), OLD=stale)
    _, status = boot(tmp_path, fake, "AAA", "OLD")
    assert [e.reason for e in status.excluded] == [f"stale: last price {DAYS[-11]}"]


def test_fx_seed_fills_dates_before_the_provider_starts(tmp_path):
    seed_dir = tmp_path / "seed"
    seed_dir.mkdir()
    (seed_dir / "USD.csv").write_text("date,rate\n2025-11-03,1.3123456789\n")
    fake = provider(AAA=truth())
    dataset = Dataset(tmp_path / "data")
    bootstrap(fake, dataset, [entry("AAA")], seed_dir, NOW)
    rows = (dataset.root / "fx/USD/2025.csv").read_text().splitlines()
    assert rows[1] == "2025-11-03,1.312346"
    assert rows[2] == "2025-12-01,1.3"


def test_update_twice_leaves_every_file_byte_identical(tmp_path):
    fake = provider(AAA=truth(dividends=(Point(DAYS[50], Decimal("0.25")),)), BBB=truth())
    boot(tmp_path, fake, "AAA", "BBB")
    run_update(tmp_path, fake, "AAA", "BBB")
    first = snapshot(tmp_path / "data")
    dataset, _ = run_update(tmp_path, fake, "AAA", "BBB")
    assert snapshot(tmp_path / "data") == first
    assert dataset.written == {}
    assert dataset.removed == []


def test_an_update_with_one_new_day_changes_only_the_current_year_files(tmp_path):
    fake = provider(AAA=truth(closes=tuple(wavy_closes(DAYS[:-1]))))
    dataset, _ = boot(tmp_path, fake, "AAA")
    before = snapshot(dataset.root)
    fake.truths["AAA"] = truth()
    dataset, _ = run_update(tmp_path, fake, "AAA")
    changed = {name for name, data in snapshot(dataset.root).items() if before.get(name) != data}
    assert changed == {"prices/AAA/2026.csv", "universe.json", "status.json"}
    assert set(dataset.written) == changed


def test_a_restated_symbol_is_refetched_in_full(tmp_path):
    fake = provider(AAA=truth(), BBB=truth())
    dataset, _ = boot(tmp_path, fake, "AAA", "BBB")
    old = dataset.read_prices("AAA")[0].value
    fake.history_calls.clear()
    fake.restate("AAA", Decimal("1.1"))
    dataset, _ = run_update(tmp_path, fake, "AAA", "BBB")
    full_fetches = [symbols for symbols, start in fake.history_calls if start == HISTORY_START]
    assert full_fetches == [("AAA",)]
    assert dataset.read_prices("AAA")[0].value == (old * Decimal("1.1")).quantize(
        Decimal("0.000001")
    )
    assert dataset.read_prices("BBB")[0].value == old


def test_a_new_split_in_the_tail_is_reconciled_without_a_full_refetch(tmp_path):
    split_day = DAYS[-5]
    fake = provider(AAA=truth(closes=tuple(wavy_closes(DAYS[:-6]))))
    dataset, _ = boot(tmp_path, fake, "AAA")
    before = dataset.read_prices("AAA")
    traded = with_split(wavy_closes(DAYS), split_day, Decimal(2))
    fake.truths["AAA"] = truth(closes=traded, splits=(Point(split_day, Decimal(2)),))
    fake.history_calls.clear()
    dataset, _ = run_update(tmp_path, fake, "AAA")
    assert all(start != HISTORY_START for _, start in fake.history_calls)
    after = dataset.read_prices("AAA")
    assert after[: len(before)] == before
    assert after[-1].value == (wavy_closes(DAYS)[-1].value / 2).quantize(Decimal("0.000001"))
    assert f"{split_day},split,2" in (dataset.root / "events/AAA.csv").read_text()


def test_a_split_the_overlap_cannot_confirm_forces_a_refetch():
    base = [Point(d, Decimal("100")) for d in DAYS[:60]]
    security = sample_security(last_date=base[-1].date)
    raw = RawHistory(
        closes=tuple(Point(p.date, Decimal("100")) for p in base[-5:]),
        adjcloses=(),
        dividends=(),
        splits=(Point(base[-3].date, Decimal(2)),),
        meta=None,
    )
    result = apply_tail(security, base, [], raw, LAST_DAY)
    assert isinstance(result, Refetch)
    assert "restated price" in result.reason


def test_a_clean_tail_applies_as_published():
    base = [Point(d, Decimal("100")) for d in DAYS[:60]]
    security = sample_security()
    raw = RawHistory(
        closes=(Point(base[-1].date, Decimal("100")), Point(DAYS[60], Decimal("101"))),
        adjcloses=(),
        dividends=(),
        splits=(),
        meta=None,
    )
    result = apply_tail(security, base, [], raw, LAST_DAY)
    assert isinstance(result, Published)
    assert result.security.last_date == DAYS[60]
    assert format_decimal(result.closes[-1].value) == "101"


def test_a_provider_failure_never_removes_a_published_symbol(tmp_path):
    fake = provider(AAA=truth())
    dataset, _ = boot(tmp_path, fake, "AAA")
    before = snapshot(dataset.root)
    fake.failing.add("AAA")
    _, status = run_update(tmp_path, fake, "AAA")
    assert snapshot(dataset.root) == before
    assert status.excluded == ()


def test_a_previously_excluded_symbol_is_retried_by_update(tmp_path):
    fake = provider(AAA=truth())
    _, status = boot(tmp_path, fake, "AAA", "LATE")
    assert [e.symbol for e in status.excluded] == ["LATE"]
    fake.truths["LATE"] = truth()
    dataset, status = run_update(tmp_path, fake, "AAA", "LATE")
    assert status.excluded == ()
    assert set(universe(dataset.root)) == {"AAA", "LATE"}


def test_a_provider_check_exclusion_is_not_refetched_by_update(tmp_path):
    fake = provider(AAA=truth(), GATE=truth(), DIV=truth())
    dataset, _ = boot(tmp_path, fake, "AAA", "GATE", "DIV")
    differs = "total return 0.1 differs from provider 0.2 by more than 0.5%"
    dividend = (
        "total-return check failed: invalid_data: "
        "A dividend on 2026-01-06 is at least the prior close."
    )
    exclude(dataset, [Exclusion("GATE", differs), Exclusion("DIV", dividend)], NOW)
    fake.history_calls.clear()
    dataset, status = run_update(tmp_path, fake, "AAA", "GATE", "DIV")
    fetched = {symbol for symbols, _start in fake.history_calls for symbol in symbols}
    assert "GATE" not in fetched
    assert "DIV" not in fetched
    assert {e.symbol: e.reason for e in status.excluded} == {"DIV": dividend, "GATE": differs}
    assert list(universe(dataset.root)) == ["AAA"]


def test_a_short_history_exclusion_retries_and_publishes_when_history_grows(tmp_path):
    short = Truth(closes=tuple(wavy_closes(DAYS[:10])))
    fake = provider(AAA=truth(), SHORT=short)
    _, status = boot(tmp_path, fake, "AAA", "SHORT")
    assert [(e.symbol, e.reason) for e in status.excluded] == [
        ("SHORT", "fewer than 20 trading days")
    ]
    fake.truths["SHORT"] = truth()
    dataset, status = run_update(tmp_path, fake, "AAA", "SHORT")
    assert status.excluded == ()
    assert set(universe(dataset.root)) == {"AAA", "SHORT"}


def test_an_excluded_symbol_removed_from_the_universe_drops_out_of_status(tmp_path):
    fake = provider(AAA=truth(), GONE=truth())
    dataset, _ = boot(tmp_path, fake, "AAA", "GONE")
    differs = "total return 0.1 differs from provider 0.2 by more than 0.5%"
    exclude(dataset, [Exclusion("GONE", differs)], NOW)
    dataset, status = run_update(tmp_path, fake, "AAA")
    assert status.excluded == ()
    assert list(universe(dataset.root)) == ["AAA"]


def test_a_new_symbol_fetches_and_publishes_on_update(tmp_path):
    fake = provider(AAA=truth(), NEW=truth())
    boot(tmp_path, fake, "AAA")
    fake.history_calls.clear()
    dataset, status = run_update(tmp_path, fake, "AAA", "NEW")
    fetched = {symbol for symbols, _start in fake.history_calls for symbol in symbols}
    assert "NEW" in fetched
    assert status.excluded == ()
    assert set(universe(dataset.root)) == {"AAA", "NEW"}


def test_bootstrapping_a_subset_keeps_the_rest_of_the_dataset(tmp_path):
    fake = provider(AAA=truth(), BBB=truth())
    boot(tmp_path, fake, "AAA", "BBB")
    dataset, status = boot(tmp_path, fake, "AAA")
    assert set(universe(dataset.root)) == {"AAA", "BBB"}
    assert status.securities == 2


def test_a_dividend_on_a_non_trading_day_moves_to_the_next_trading_day_and_merges(tmp_path):
    saturday, sunday = date(2026, 5, 2), date(2026, 5, 3)
    monday = date(2026, 5, 4)
    dividends = (Point(saturday, Decimal("0.10")), Point(sunday, Decimal("0.05")))
    fake = provider(AAA=truth(dividends=dividends))
    dataset, _ = boot(tmp_path, fake, "AAA")
    assert [e for e in dataset.read_events("AAA") if e.kind == "dividend"] == [
        Event(monday, "dividend", Decimal("0.15"))
    ]


def test_a_chained_check_matches_the_one_a_full_fetch_produces(tmp_path):
    split_day = DAYS[-5]
    old = provider(AAA=truth(closes=tuple(wavy_closes(DAYS[:-8]))))
    boot(tmp_path / "chained", old, "AAA")
    traded = with_split(wavy_closes(DAYS), split_day, Decimal(2))
    grown = provider(AAA=truth(closes=traded, splits=(Point(split_day, Decimal(2)),)))
    chained, _ = run_update(tmp_path / "chained", grown, "AAA")
    fresh, _ = boot(tmp_path / "fresh", grown, "AAA")
    assert universe(chained.root)["AAA"]["check"] == universe(fresh.root)["AAA"]["check"]


def test_a_single_bad_tick_is_dropped_and_the_rest_of_the_history_is_published(tmp_path):
    closes = wavy_closes(DAYS)
    closes[50] = Point(closes[50].date, closes[50].value * 4)
    dividend = Point(closes[50].date, Decimal("0.2"))
    fake = provider(AAA=truth(closes=tuple(closes), dividends=(dividend,)))
    dataset, status = boot(tmp_path, fake, "AAA")
    assert status.excluded == ()
    stored = dataset.read_prices("AAA")
    assert closes[50].date not in {p.date for p in stored}
    assert len(stored) == len(DAYS) - 1
    assert [e.date for e in dataset.read_events("AAA")] == [closes[51].date]
    fake.history_calls.clear()
    _, again = run_update(tmp_path, fake, "AAA")
    assert again.excluded == ()
    assert all(start != HISTORY_START for _, start in fake.history_calls)
    assert len(dataset.read_prices("AAA")) == len(DAYS) - 1
    settled = snapshot(dataset.root)
    run_update(tmp_path, fake, "AAA")
    assert snapshot(dataset.root) == settled


def test_exclude_removes_a_security_and_lists_the_reason(tmp_path):
    fake = provider(AAA=truth(), BBB=truth())
    dataset, _ = boot(tmp_path, fake, "AAA", "BBB")
    reason = "total return differs from the provider by 7%"
    status = exclude(dataset, [Exclusion("BBB", reason)], NOW)
    assert list(universe(dataset.root)) == ["AAA"]
    assert [(e.symbol, e.reason) for e in status.excluded] == [("BBB", reason)]
    assert status.securities == 1
    assert not (dataset.root / "prices/BBB").exists()
    dataset.written.clear()
    dataset.removed.clear()
    exclude(dataset, [Exclusion("BBB", reason)], NOW)
    assert dataset.written == {}


def test_files_written_and_removed_within_one_run_are_not_reported_as_changes(tmp_path):
    fake = FakeProvider({"AAA": truth()}, {"USD": flat_fx(FX_DAYS), "GBP": flat_fx(FX_DAYS)})
    fake.truths["CNY.SI"] = truth(meta=Meta("CNY", "ETF", "SES", "China ETF"))
    boot(tmp_path, fake, "AAA", "CNY.SI")
    before = snapshot(tmp_path / "data")
    dataset, status = run_update(tmp_path, fake, "AAA", "CNY.SI")
    assert [e.reason for e in status.excluded] == ["no FX data for CNY"]
    assert dataset.written == {}
    assert dataset.removed == []
    assert snapshot(tmp_path / "data") == before
