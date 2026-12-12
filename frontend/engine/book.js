import { lastOnOrBefore } from './dates.js';
import { fxRate } from './market.js';
import { ZERO } from './num.js';

/** Mutable replay state: one position per ledger security, in symbol order, plus running SGD totals. */
export function newBook(market, views, options) {
  const positions = views.map((view) => ({ view, shares: ZERO, cash: ZERO, cost: ZERO, started: false }));
  return {
    market,
    options,
    positions,
    bySymbol: new Map(positions.map((position) => [position.view.symbol, position])),
    investedSgd: ZERO,
    realisedSgd: ZERO,
    grossSgd: ZERO,
    taxSgd: ZERO,
    flows: [],
    staleFx: new Map(),
  };
}

/** Records the first stale lookup per currency; null when the currency has no rate yet. */
export function rateOn(book, currency, day) {
  const found = fxRate(book.market, currency, day);
  if (found?.stale && !book.staleFx.has(currency)) book.staleFx.set(currency, day);
  return found ? found.rate : null;
}

export function closeOn(view, day) {
  return view.closes[lastOnOrBefore(view.dates, day)];
}
