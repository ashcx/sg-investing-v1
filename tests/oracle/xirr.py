"""Money-weighted annual return (XIRR) by bisection on the net present value."""

from __future__ import annotations

import math
from datetime import date

LOWER = -0.9999
UPPER = 100.0


def xirr(flows: list[tuple[str, float]]) -> float | None:
    """Rate r with sum(amount / (1 + r) ** (days / 365)) == 0, or None (docs 2.4)."""
    origin = date.fromisoformat(flows[0][0])
    years = [((date.fromisoformat(day) - origin).days / 365, amount) for day, amount in flows]
    if max(t for t, _ in years) == 0:
        return None

    def npv(rate: float) -> float:
        growth = math.log1p(rate)
        return math.fsum(amount * math.exp(-t * growth) for t, amount in years)

    low, high = LOWER, UPPER
    f_low = npv(low)
    if f_low * npv(high) > 0:
        return None
    for _ in range(300):
        mid = (low + high) / 2
        f_mid = npv(mid)
        if f_mid == 0:
            return mid
        if (f_mid > 0) == (f_low > 0):
            low, f_low = mid, f_mid
        else:
            high = mid
        if high - low < 1e-13:
            break
    return (low + high) / 2
