import { firstOnOrAfter, lastOnOrBefore } from './dates.js';
import { parseLedger, parseReplayOptions } from './ledger.js';
import { addToPool, closeOn, newBook, rateOn } from './book.js';
import { securityView } from './market.js';
import { money, ONE, ZERO } from './num.js';
import { failure, note } from './result.js';
import { summarize } from './summary.js';

function compare(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function tradingCalendar(views, end) {
  const days = new Set();
  for (const view of views) {
    const last = lastOnOrBefore(view.dates, end);
    for (let i = 0; i <= last; i++) days.add(view.dates[i]);
  }
  return [...days].sort();
}

function schedule(book, entries, days, valuationDate) {
  const executed = [];
  const notes = [];
  for (const entry of entries) {
    if (entry.symbol === null) {
      const day = book.positions.length ? days[firstOnOrAfter(days, entry.date)] : entry.date;
      if (day === undefined || day > valuationDate) {
        notes.push(note('trade_after_end', `The cash entry dated ${entry.date} falls after the valuation date and was left out.`, { date: entry.date }));
      } else {
        executed.push({ ...entry, day });
      }
      continue;
    }
    const { dates } = book.bySymbol.get(entry.symbol).view;
    const index = firstOnOrAfter(dates, entry.date);
    if (index < 0 || dates[index] > valuationDate) {
      const message = `The ${entry.symbol} trade dated ${entry.date} falls after the valuation date and was left out.`;
      notes.push(note('trade_after_end', message, { symbol: entry.symbol, date: entry.date }));
    } else {
      executed.push({ ...entry, day: dates[index] });
    }
  }
  executed.sort((a, b) => compare(a.day, b.day) || compare(a.date, b.date) || a.seq - b.seq);
  return { executed, notes };
}

function payDividend(book, position, perShare, day) {
  const { view } = position;
  const rate = rateOn(book, view.currency, day);
  if (!rate) return failure('no_fx_data', `No ${view.currency} rate on ${day}.`, { symbol: view.symbol, date: day });
  const gross = position.shares.times(perShare);
  book.paidDividends.add(`${view.symbol}@${day}`);
  const tax = book.options.applyWithholding ? gross.times(view.withholding) : ZERO;
  const net = gross.minus(tax);
  if (book.options.reinvestDividends) position.shares = position.shares.plus(net.div(closeOn(view, day)));
  else position.cash = position.cash.plus(net);
  book.grossSgd = book.grossSgd.plus(gross.times(rate));
  book.taxSgd = book.taxSgd.plus(tax.times(rate));
  return null;
}

function applyEvents(book, position, day) {
  const events = position.view.events.get(day);
  if (!events || !position.shares.gt(0)) return null;
  for (const event of events) {
    if (event.type === 'split') {
      position.shares = position.shares.times(event.value);
    } else {
      const failed = payDividend(book, position, event.value, day);
      if (failed) return failed;
    }
  }
  return null;
}

function buy(book, position, trade, rate) {
  const close = closeOn(position.view, trade.day);
  const nativeCost = trade.amountSgd
    ? trade.amountSgd.div(rate)
    : trade.cashAmount
      ? trade.cashAmount.plus(trade.fees)
      : trade.shares.times(trade.price ?? close).plus(trade.fees);
  const costSgd = trade.amountSgd ?? nativeCost.times(rate);
  const shares = trade.amountSgd ? trade.amountSgd.div(rate).div(close) : trade.shares;
  position.shares = position.shares.plus(shares);
  position.cost = position.cost.plus(costSgd);
  position.started = true;
  if (book.cashFunded) {
    addToPool(book, position.view.currency, nativeCost.neg());
  } else {
    book.investedSgd = book.investedSgd.plus(costSgd);
    book.flows.push({ date: trade.day, amount: costSgd.neg() });
  }
}

function sell(book, position, trade, rate) {
  const gross = trade.cashAmount ?? trade.shares.times(trade.price ?? closeOn(position.view, trade.day));
  const proceeds = gross.minus(trade.fees);
  const removed = trade.shares.eq(position.shares)
    ? position.cost
    : position.cost.div(position.shares).times(trade.shares);
  position.shares = position.shares.minus(trade.shares);
  if (book.cashFunded) addToPool(book, position.view.currency, proceeds);
  else position.cash = position.cash.plus(proceeds);
  position.cost = position.cost.minus(removed);
  book.realisedSgd = book.realisedSgd.plus(proceeds.times(rate).minus(removed));
}

function manualDividend(book, position, trade, rate) {
  if (book.paidDividends.has(`${trade.symbol}@${trade.day}`)) {
    book.dividendNotes.push(note('dividend_double_count',
      `The ${trade.symbol} dividend on ${trade.day} was paid automatically and also entered by hand.`,
      { symbol: trade.symbol, date: trade.date }));
  }
  const net = trade.cashAmount.minus(trade.fees);
  if (book.cashFunded) addToPool(book, position.view.currency, net);
  else position.cash = position.cash.plus(net);
  position.started = true;
  book.grossSgd = book.grossSgd.plus(trade.cashAmount.times(rate));
  book.manualFeesSgd = book.manualFeesSgd.plus(trade.fees.times(rate));
  return null;
}

function cashFlow(book, trade) {
  const rate = rateOn(book, trade.currency, trade.date);
  if (!rate) {
    return failure('no_fx_data', `No ${trade.currency} rate on or before ${trade.date}.`, { currency: trade.currency, date: trade.date });
  }
  const amountSgd = trade.cashAmount.times(rate);
  const sign = trade.type === 'cash_deposit' ? 1 : -1;
  addToPool(book, trade.currency, trade.cashAmount.times(sign));
  book.investedSgd = book.investedSgd.plus(amountSgd.times(sign));
  book.flows.push({ date: trade.date, amount: amountSgd.times(-sign) });
  return null;
}

function applyTrade(book, trade) {
  if (trade.type === 'cash_deposit' || trade.type === 'cash_withdrawal') return cashFlow(book, trade);
  const position = book.bySymbol.get(trade.symbol);
  const context = { symbol: trade.symbol, date: trade.date };
  const rate = rateOn(book, position.view.currency, trade.day);
  if (!rate) return failure('no_fx_data', `No ${position.view.currency} rate on or before ${trade.day}.`, context);
  if (trade.type === 'buy') {
    buy(book, position, trade, rate);
    return null;
  }
  if (trade.type === 'dividend') return manualDividend(book, position, trade, rate);
  if (trade.shares.gt(position.shares)) {
    return failure('insufficient_shares', `Selling ${trade.shares} ${trade.symbol} exceeds the shares held.`, context);
  }
  sell(book, position, trade, rate);
  return null;
}

/** Each started position contributes (shares x close + cash) x FX, plus the cash pool, summed in symbol order. */
export function valueOn(book, day) {
  let total = ZERO;
  for (const position of book.positions) {
    if (!position.started) continue;
    const rate = rateOn(book, position.view.currency, day);
    let value = position.shares.times(closeOn(position.view, day));
    if (!position.cash.isZero()) value = value.plus(position.cash);
    if (rate !== ONE) value = value.times(rate);
    total = total.plus(value);
  }
  for (const currency of [...book.pool.keys()].sort()) {
    const rate = rateOn(book, currency, day);
    total = total.plus(book.pool.get(currency).times(rate));
  }
  return total;
}

function trackDrawdown(state, level) {
  if (state.peak === null || level.gt(state.peak)) {
    state.peak = level;
    state.trough = level;
  } else if (level.lt(state.trough)) {
    state.trough = level;
    if (state.peak.gt(0)) {
      const fall = level.div(state.peak).minus(ONE);
      if (fall.lt(state.worst)) state.worst = fall;
    }
  }
}

function groupByDay(executed) {
  const byDay = new Map();
  for (const trade of executed) {
    if (!byDay.has(trade.day)) byDay.set(trade.day, []);
    byDay.get(trade.day).push(trade);
  }
  return byDay;
}

function applyDay(book, day, trades) {
  for (const position of book.positions) {
    const failed = applyEvents(book, position, day);
    if (failed) return failed;
  }
  for (const trade of trades ?? []) {
    const failed = applyTrade(book, trade);
    if (failed) return failed;
  }
  return null;
}

function walk(book, days, executed) {
  const byDay = groupByDay(executed);
  const drawdown = { peak: null, trough: null, worst: ZERO };
  const series = [];
  let investedAt = null;
  let investedText = '';
  let value = ZERO;
  for (let i = firstOnOrAfter(days, executed[0].day); i < days.length; i++) {
    const day = days[i];
    const failed = applyDay(book, day, byDay.get(day));
    if (failed) return failed;
    value = valueOn(book, day);
    if (investedAt !== book.investedSgd) {
      investedAt = book.investedSgd;
      investedText = money(investedAt);
    }
    series.push({ date: day, valueSgd: money(value), investedSgd: investedText });
    if (book.investedSgd.gt(0)) trackDrawdown(drawdown, value.div(book.investedSgd));
  }
  return { ok: true, value, series, maxDrawdown: drawdown.worst };
}

/** Replays a ledger of trades against the market; see docs/architecture.md section 2. */
export function replay(market, trades, options) {
  const parsedOptions = parseReplayOptions(options);
  if (!parsedOptions.ok) return parsedOptions;
  const ledger = parseLedger(market, trades);
  if (!ledger.ok) return ledger;
  const opts = parsedOptions.value;
  const symbols = [...new Set(ledger.entries.filter((e) => e.symbol !== null).map((e) => e.symbol))].sort();
  const views = symbols.map((symbol) => securityView(market.securities.get(symbol)));
  let days;
  if (views.length) {
    days = tradingCalendar(views, opts.end);
  } else {
    const cashDays = new Set(ledger.entries.map((e) => e.date).filter((d) => d <= opts.end));
    cashDays.add(opts.end);
    days = [...cashDays].sort();
  }
  const end = days.at(-1) ?? '';
  const book = newBook(market, views, opts);
  const { executed, notes } = schedule(book, ledger.entries, days, end);
  book.cashFunded = executed.some((e) => e.type === 'cash_deposit' || e.type === 'cash_withdrawal');
  if (executed.length === 0) return failure('no_price_data', `No trade executes on or before ${opts.end}.`);
  if (views.length && opts.end > end) notes.push(note('end_adjusted', `Valued on ${end}, the last trading day on or before ${opts.end}.`, { date: end }));
  const walked = walk(book, days, executed);
  if (!walked.ok) return walked;
  const buys = executed.filter((trade) => trade.type === 'buy').length;
  notes.push(...book.dividendNotes);
  return summarize(book, { start: executed[0].day, end, buys, notes, ...walked });
}
