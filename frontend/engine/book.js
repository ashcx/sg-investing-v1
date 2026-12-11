import { lastOnOrBefore } from './dates.js';
import { fxRate } from './market.js';
import { ZERO } from './num.js';

/**
 * Mutable replay state: one position per ledger security, in symbol order, plus running SGD totals.
 * `cashFunded` ledgers (any cash_deposit/cash_withdrawal) keep one native cash pool per currency
 * in `pool`; buys draw from it and deposits/withdrawals are the external XIRR flows. Trade-funded
 * ledgers (buy/sell/dividend only) keep the pre-Sprint-17 behaviour: buys are the external flows.
 */
export function newBook(market, views, options, cashFunded = false) {
  const positions = views.map((view) => ({ view, shares: ZERO, cash: ZERO, cost: ZERO, started: false }));
  return {
    market,
    options,
    cashFunded,
    positions,
    bySymbol: new Map(positions.map((position) => [position.view.symbol, position])),
    investedSgd: ZERO,
    realisedSgd: ZERO,
    grossSgd: ZERO,
    taxSgd: ZERO,
    manualFeesSgd: ZERO,
    flows: [],
    staleFx: new Map(),
    pool: new Map(),
    paidDividends: new Set(),
    dividendNotes: [],
  };
}

/** Adds a native-currency amount to the cash pool, touching the currency even when it nets to zero. */
export function addToPool(book, currency, amount) {
  book.pool.set(currency, (book.pool.get(currency) ?? ZERO).plus(amount));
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
