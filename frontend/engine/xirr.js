import { dayNumber } from './dates.js';

const LOW = -0.9999;
const HIGH = 100;
const TOLERANCE = 1e-12;
const MAX_STEPS = 200;

/**
 * Annual rate r solving sum(amount / (1 + r) ** (days / 365)) = 0 for `flows`
 * ([{ date, amount: number }], chronological, buys negative, final value positive).
 * Null when the flows span no time or no root lies in [-0.9999, 100].
 */
export function xirr(flows) {
  const origin = dayNumber(flows[0].date);
  const horizon = (dayNumber(flows.at(-1).date) - origin) / 365;
  if (horizon === 0) return null;
  const terms = flows.map((flow) => ({ amount: flow.amount, years: horizon - (dayNumber(flow.date) - origin) / 365 }));
  // Future value at the horizon: strictly decreasing in r while buys precede the final value.
  const futureValue = (rate) => terms.reduce((sum, term) => sum + term.amount * (1 + rate) ** term.years, 0);
  let lo = LOW;
  let hi = HIGH;
  if (futureValue(lo) * futureValue(hi) > 0) return null;
  for (let step = 0; step < MAX_STEPS && hi - lo > TOLERANCE; step++) {
    const mid = (lo + hi) / 2;
    if (futureValue(mid) * futureValue(lo) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
