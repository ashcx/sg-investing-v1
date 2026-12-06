from datetime import date, timedelta
from decimal import Decimal

from sg_investing.models import Point
from sg_investing.validate import is_stale, validate_fx, validate_prices, without_spikes
from tests.fakes import wavy_closes, weekdays


def series(count: int = 60) -> list[Point]:
    return wavy_closes(weekdays(date(2024, 1, 1), date(2024, 12, 31))[:count])


def test_clean_series_passes():
    assert validate_prices(series(), []) is None


def test_no_rows_and_too_few_rows_are_rejected_with_a_reason():
    assert validate_prices([], []) == "no data from provider"
    assert validate_prices(series(19), []) == "fewer than 20 trading days"


def stepped(count: int, at: int, factor: Decimal) -> list[Point]:
    return [
        Point(p.date, p.value * (factor if i >= at else 1)) for i, p in enumerate(series(count))
    ]


def test_a_persistent_sixty_percent_move_is_a_real_event_and_passes():
    assert validate_prices(stepped(60, 30, Decimal("1.6")), []) is None
    assert validate_prices(stepped(60, 30, Decimal("0.48")), []) is None


def test_an_isolated_spike_that_reverses_the_next_day_is_caught():
    closes = series()
    closes[30] = Point(closes[30].date, closes[30].value * 4)
    reason = validate_prices(closes, [])
    assert reason == f"isolated price spike on {closes[30].date}"


def test_a_spike_row_is_dropped_but_a_persistent_step_is_kept():
    closes = series()
    closes[30] = Point(closes[30].date, closes[30].value * 4)
    kept, dropped = without_spikes(closes, [])
    assert [p.date for p in dropped] == [closes[30].date]
    assert len(kept) == len(closes) - 1
    kept, dropped = without_spikes(stepped(60, 30, Decimal(4)), [])
    assert dropped == []
    assert len(kept) == 60


def test_a_spike_among_sub_ten_cent_ticks_is_ordinary_noise():
    closes = [
        Point(p.date, Decimal("0.002") if i % 2 else Decimal("0.001"))
        for i, p in enumerate(series())
    ]
    assert validate_prices(closes, []) is None


def test_a_split_must_be_visible_in_the_prices():
    ten = Decimal(10)
    traded = stepped(60, 30, Decimal("0.1"))
    assert validate_prices(traded, [Point(traded[30].date, ten)]) is None
    flat = series()
    reason = validate_prices(flat, [Point(flat[30].date, ten)])
    assert reason == f"split of 10 on {flat[30].date} is not reflected in the prices"


def test_a_split_does_not_excuse_an_extra_crash_on_the_same_day():
    traded = stepped(60, 30, Decimal("0.04"))
    assert validate_prices(traded, [Point(traded[30].date, Decimal(10))]) is not None


def test_forty_five_day_gap_is_caught():
    closes = series()
    closes = closes[:30] + [Point(p.date + timedelta(days=45), p.value) for p in closes[30:]]
    reason = validate_prices(closes, [])
    assert reason is not None
    assert reason.startswith("gap of")


def test_non_positive_and_unordered_rows_are_caught():
    zero = series()
    zero[10] = Point(zero[10].date, Decimal(0))
    assert "non-positive" in (validate_prices(zero, []) or "")
    swapped = series()
    swapped[10], swapped[11] = swapped[11], swapped[10]
    assert "ascending" in (validate_prices(swapped, []) or "")


def test_staleness_counts_weekdays_against_the_newest_price():
    newest = date(2026, 12, 4)
    assert not is_stale(date(2026, 11, 27), newest)
    assert is_stale(date(2026, 11, 26), newest)


def test_fx_rejects_a_spike_and_non_positive_rates():
    days = weekdays(date(2024, 1, 1), date(2024, 3, 1))
    rates = [Point(d, Decimal("1.3")) for d in days]
    assert validate_fx(rates) is None
    rates[5] = Point(days[5], Decimal("2.6"))
    assert validate_fx(rates) is not None
    rates[5] = Point(days[5], Decimal("1.07"))
    assert validate_fx(rates) is None
    assert validate_fx([Point(days[0], Decimal(0))]) is not None
    assert validate_fx([]) == "no data from provider"
    assert validate_fx(rates[:5]) == "fewer than 20 rate rows"
