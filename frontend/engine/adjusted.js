import { isIsoDate, firstOnOrAfter, lastOnOrBefore } from './dates.js';
import { securityView } from './market.js';
import { fraction, ONE, ZERO } from './num.js';
import { failure } from './result.js';

function inputError(symbol, from, to) {
  if (typeof symbol !== 'string') return 'symbol must be a string';
  if (!isIsoDate(from) || !isIsoDate(to)) return 'from and to must be dates';
  if (from > to) return 'from must not be after to';
  return null;
}

/** Growth of one trading day on the provider's convention, or null when a dividend swallows the prior close. */
function dayGrowth(view, index) {
  let ratio = ONE;
  let paid = ZERO;
  for (const event of view.events.get(view.dates[index]) ?? []) {
    if (event.type === 'split') ratio = ratio.times(event.value);
    else paid = paid.plus(event.value);
  }
  const prior = view.closes[index - 1].div(ratio);
  const kept = ONE.minus(paid.div(prior));
  return kept.gt(0) ? view.closes[index].div(prior).div(kept) : null;
}

/**
 * Total return over [from, to] on the data provider's adjusted-close convention (docs/architecture.md 2.6).
 * Returns { ok: true, totalReturn } or a failure.
 */
export function adjustedCloseReturn(market, symbol, from, to) {
  const problem = inputError(symbol, from, to);
  if (problem) return failure('invalid_input', problem);
  const entry = market.securities.get(symbol);
  if (!entry) return failure('unknown_symbol', `${symbol} is not in the market.`, { symbol });
  const view = securityView(entry);
  const first = firstOnOrAfter(view.dates, from);
  const last = lastOnOrBefore(view.dates, to);
  if (first < 0 || last <= first) {
    return failure('no_price_data', `${symbol} has fewer than two prices from ${from} to ${to}.`, { symbol });
  }
  let level = ONE;
  for (let i = first + 1; i <= last; i++) {
    const growth = dayGrowth(view, i);
    if (growth === null) {
      return failure('invalid_data', `A dividend on ${view.dates[i]} is at least the prior close.`, {
        symbol,
        date: view.dates[i],
      });
    }
    level = level.times(growth);
  }
  return { ok: true, totalReturn: fraction(level.minus(ONE)) };
}
