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

function cashSgd(book, end) {
  let total = ZERO;
  for (const position of book.positions) {
    if (position.started) total = total.plus(position.cash.times(rateOn(book, position.view.currency, end)));
  }
  return total;
}

function staleNotes(book) {
  return [...book.staleFx].map(([currency, date]) =>
    note('fx_stale', `The ${currency} rate used on ${date} is more than 7 days old.`, { currency, date }));
}

function annualReturn(book, end, value) {
  return xirr([...book.flows, { date: end, amount: value }].map((flow) => ({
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
    dividends: { grossSgd, taxSgd, netSgd: difference(grossSgd, taxSgd) },
    realisedGainSgd: money(book.realisedSgd),
    cashSgd: money(cashSgd(book, end)),
    holdings: book.positions.filter((position) => position.shares.gt(0)).map((p) => holdingOf(book, p, end)),
    series,
    notes: normalizeNotes([...notes, ...staleNotes(book)]),
  };
}
