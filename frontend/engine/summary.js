import { lastOnOrBefore } from './dates.js';
import { Dec, fraction, money, ONE, ZERO } from './num.js';
import { normalizeNotes, note } from './result.js';
import { closeOn, rateOn } from './book.js';
import { xirr } from './xirr.js';

function difference(left, right) {
  return money(new Dec(left).minus(right));
}

function holdingOf(book, position, end) {
  const { view } = position;
  const valueSgd = money(position.shares.times(closeOn(view, end)).times(rateOn(book, view.currency, end)));
  const costSgd = money(position.cost);
  return {
    symbol: view.symbol,
    shares: fraction(position.shares),
    close: view.closeTexts[lastOnOrBefore(view.dates, end)],
    valueSgd,
    costSgd,
    gainSgd: difference(valueSgd, costSgd),
  };
}

/** Native cash per currency: the pool plus cash held inside positions, in currency order. */
function cashByNativeCurrency(book) {
  const totals = new Map();
  for (const currency of [...book.pool.keys()].sort()) totals.set(currency, book.pool.get(currency));
  for (const position of book.positions) {
    if (position.started && !position.cash.isZero()) {
      const currency = position.view.currency;
      totals.set(currency, (totals.get(currency) ?? ZERO).plus(position.cash));
    }
  }
  return new Map([...totals.entries()].sort(([a], [b]) => (a < b ? -1 : 1)));
}

function cashTotals(book, end) {
  const byCurrency = {};
  let total = ZERO;
  for (const [currency, native] of cashByNativeCurrency(book)) {
    byCurrency[currency] = money(native);
    total = total.plus(native.times(rateOn(book, currency, end)));
  }
  return { byCurrency, totalSgd: money(total) };
}

function staleNotes(book) {
  return [...book.staleFx].map(([currency, date]) =>
    note('fx_stale', `The ${currency} rate used on ${date} is more than 7 days old.`, { currency, date }));
}

function annualReturn(book, end, value) {
  const flows = [...book.flows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return xirr([...flows, { date: end, amount: value }].map((flow) => ({
    date: flow.date,
    amount: flow.amount.toNumber(),
  })));
}

/** Builds the public Result from a finished replay. */
export function summarize(book, { start, end, buys, notes, value, series, maxDrawdown }) {
  const investedSgd = money(book.investedSgd);
  const valueSgd = money(value);
  const grossSgd = money(book.grossSgd);
  const taxSgd = money(book.taxSgd);
  const manualFeesSgd = money(book.manualFeesSgd);
  const holdings = book.positions.filter((position) => position.shares.gt(0)).map((p) => holdingOf(book, p, end));
  const unrealisedGainSgd = money(holdings.reduce((sum, h) => sum.plus(h.gainSgd), ZERO));
  const cash = cashTotals(book, end);
  return {
    ok: true,
    start,
    end,
    buys,
    investedSgd,
    valueSgd,
    gainSgd: difference(valueSgd, investedSgd),
    totalReturn: book.investedSgd.isZero() ? null : fraction(value.div(book.investedSgd).minus(ONE)),
    annualReturn: annualReturn(book, end, value),
    maxDrawdown: fraction(maxDrawdown),
    dividends: {
      grossSgd,
      taxSgd,
      netSgd: money(new Dec(grossSgd).minus(taxSgd).minus(manualFeesSgd)),
    },
    realisedGainSgd: money(book.realisedSgd),
    unrealisedGainSgd,
    cashSgd: cash.totalSgd,
    cashByCurrency: cash.byCurrency,
    holdings,
    series,
    notes: normalizeNotes([...notes, ...staleNotes(book)]),
  };
}
