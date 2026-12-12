from datetime import UTC, date, datetime
from decimal import Decimal

from sg_investing.canonical import (
    clean_isin,
    extend_check,
    first_mismatch,
    format_decimal,
    major_currency,
    merge_fx_seed,
    merge_points,
    round_significant,
    settled_through,
    snap_split_ratio,
    snap_to_trading_days,
    total_return,
    unadjust,
    valid_isin,
)
from sg_investing.models import Check, Point


def pt(day: str, value: str) -> Point:
    return Point(date.fromisoformat(day), Decimal(value))


def values(points: list[Point]) -> list[str]:
    return [format_decimal(p.value) for p in points]


def test_forward_split_restores_pre_split_prices():
    adjusted = [
        pt("2024-06-06", "120.998"),
        pt("2024-06-07", "120.888"),
        pt("2024-06-10", "121.79"),
    ]
    restored = unadjust(adjusted, [pt("2024-06-10", "10")])
    assert values(restored) == ["1209.98", "1208.88", "121.79"]


def test_reverse_split_restores_pre_split_prices():
    adjusted = [pt("2023-01-02", "0.5"), pt("2023-01-03", "6.0")]
    restored = unadjust(adjusted, [pt("2023-01-03", "0.1")])
    assert values(restored) == ["0.05", "6"]


def test_multiple_splits_multiply_only_the_ones_after_each_date():
    adjusted = [pt("2020-01-02", "10"), pt("2021-01-04", "20"), pt("2022-01-03", "60")]
    splits = [pt("2021-01-04", "2"), pt("2022-01-03", "3")]
    assert values(unadjust(adjusted, splits)) == ["60", "60", "60"]


def test_bonus_issue_one_point_one_is_a_split_ratio():
    adjusted = [pt("2024-04-19", "33.1"), pt("2024-04-22", "34.07")]
    restored = unadjust(adjusted, [pt("2024-04-22", "1.1")])
    assert values(restored) == ["36.41", "34.07"]


def test_value_on_the_split_date_is_already_post_split():
    restored = unadjust([pt("2024-06-10", "121.79")], [pt("2024-06-10", "10")])
    assert values(restored) == ["121.79"]


def test_dividends_are_unadjusted_with_the_same_split_list():
    dividends = [pt("2024-03-01", "0.004"), pt("2024-09-01", "0.01")]
    restored = unadjust(dividends, [pt("2024-06-10", "10")])
    assert values(restored) == ["0.04", "0.01"]


def test_pence_quotes_become_pounds():
    currency, scale = major_currency("GBp")
    assert currency == "GBP"
    assert values(unadjust([pt("2024-01-02", "1066.4")], [], scale)) == ["10.664"]
    assert major_currency("GBX")[0] == "GBP"
    assert major_currency("USD") == ("USD", Decimal(1))


def test_values_are_rounded_to_six_places_without_exponents():
    restored = unadjust([pt("2024-01-02", "0.00000123456789")], [pt("2025-01-02", "3")])
    assert values(restored) == ["0.000004"]
    assert format_decimal(Decimal("1E+2")) == "100"


def test_reverse_split_ratio_snaps_to_an_exact_reciprocal():
    assert snap_split_ratio(Decimal("0.33333334")) == Decimal("0.3333333333")
    assert snap_split_ratio(Decimal("0.1")) == Decimal("0.1000000000")
    assert snap_split_ratio(Decimal("1.5")) == Decimal("1.5")


def test_merge_never_overwrites_a_stored_row():
    stored = [pt("2024-01-02", "10"), pt("2024-01-03", "11")]
    new = [pt("2024-01-03", "99"), pt("2024-01-04", "12")]
    assert values(merge_points(stored, new)) == ["10", "11", "12"]


def test_mismatch_over_half_a_percent_is_a_restatement():
    stored = [pt("2024-01-02", "100"), pt("2024-01-03", "100")]
    assert first_mismatch(stored, [pt("2024-01-02", "100.4"), pt("2024-01-03", "100.6")]) == date(
        2024, 1, 3
    )
    assert first_mismatch(stored, [pt("2024-01-02", "100.4"), pt("2024-01-04", "500")]) is None


def test_settled_through_waits_for_the_us_close():
    assert settled_through(datetime(2026, 12, 4, 21, 0, tzinfo=UTC)) == date(2026, 12, 3)
    assert settled_through(datetime(2026, 12, 4, 22, 41, tzinfo=UTC)) == date(2026, 12, 4)


def test_total_return_uses_first_and_last_adjclose():
    adj = [pt("2024-01-02", "50"), pt("2024-06-03", "75"), pt("2024-12-02", "100")]
    check = total_return(adj, date(2024, 1, 2), date(2024, 12, 2))
    assert check == Check(date(2024, 1, 2), date(2024, 12, 2), Decimal("1"))


def test_total_return_covers_the_window_when_adjclose_starts_after_first_close():
    adj = [pt("2024-06-03", "75"), pt("2024-12-02", "100")]
    check = total_return(adj, date(2024, 1, 2), date(2024, 12, 2))
    assert check == Check(date(2024, 6, 3), date(2024, 12, 2), Decimal("0.333333"))


def test_total_return_covers_the_window_when_adjclose_ends_before_last_close():
    adj = [pt("2024-01-02", "50"), pt("2024-06-03", "75")]
    check = total_return(adj, date(2024, 1, 2), date(2024, 12, 2))
    assert check == Check(date(2024, 1, 2), date(2024, 6, 3), Decimal("0.5"))


def test_total_return_is_none_when_no_adjclose_lies_inside_the_window():
    adj = [pt("2023-12-01", "50"), pt("2025-01-02", "75")]
    assert total_return(adj, date(2024, 1, 2), date(2024, 12, 2)) is None


def test_extending_a_check_chains_through_the_recent_window():
    check = Check(date(2020, 1, 2), date(2024, 12, 2), Decimal("1"))
    recent = [pt("2024-12-02", "80"), pt("2024-12-09", "88")]
    extended = extend_check(check, recent, date(2024, 12, 9))
    assert extended == Check(date(2020, 1, 2), date(2024, 12, 9), Decimal("1.2"))
    assert extend_check(check, [pt("2024-12-09", "88")], date(2024, 12, 9)) == check


def test_fx_seed_only_fills_dates_before_the_provider_starts():
    seed = [pt("2003-11-27", "1.7240585157"), pt("2003-12-01", "1.7")]
    rates = [pt("2003-12-01", "1.7241"), pt("2003-12-02", "1.7250")]
    merged = merge_fx_seed(seed, rates)
    assert [(p.date.isoformat(), format_decimal(p.value)) for p in merged] == [
        ("2003-11-27", "1.724059"),
        ("2003-12-01", "1.7241"),
        ("2003-12-02", "1.725"),
    ]


def test_float_artifacts_are_rounded_to_the_precision_yahoo_stored():
    noisy = [pt("2000-03-06", "36.000000667"), pt("2000-03-07", "17.833333")]
    restored = unadjust(noisy, [pt("2000-06-27", "3")])
    assert values(restored) == ["108", "53.5"]
    assert round_significant(Decimal("5.2799997")) == Decimal("5.280000")


def test_events_move_to_the_next_trading_day_and_combine():
    days = [date(2024, 1, 2), date(2024, 1, 3), date(2024, 1, 8)]
    events = [pt("2024-01-04", "0.1"), pt("2024-01-06", "0.2"), pt("2024-01-09", "9")]
    snapped = snap_to_trading_days(events, days, lambda a, b: a + b)
    assert [(p.date.isoformat(), str(p.value)) for p in snapped] == [("2024-01-08", "0.3")]


def test_isin_shape_and_check_digit():
    for value in ["US46090E1038", "US0378331005", "IE00B5BMR087"]:
        assert valid_isin(value)
    for value in ["US46090E1039", "US46090E103", "us46090e1038", "US46090E10380", "-", None, 123]:
        assert not valid_isin(value)


def test_clean_isin_keeps_only_reliable_values():
    assert clean_isin(" US46090E1038 ") == "US46090E1038"
    assert clean_isin("us46090e1038") == "US46090E1038"
    assert clean_isin("US46090E1039") is None
    assert clean_isin("-") is None
    assert clean_isin(None) is None
