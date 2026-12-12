import { daysBetween, firstOnOrAfter, lastOnOrBefore } from './dates.js';
import { Dec, ONE } from './num.js';

const STALE_AFTER_DAYS = 7;
const securityViews = new WeakMap();
const fxViews = new WeakMap();

function eventsByTradingDay(dates, events) {
  const byDay = new Map();
  for (const event of events) {
    const index = firstOnOrAfter(dates, event.date);
    if (index < 0) continue;
    const day = dates[index];
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push({ type: event.type, value: new Dec(event.value) });
  }
  return byDay;
}

/** Decimal view of one Market security, built once per entry. */
export function securityView(entry) {
  let view = securityViews.get(entry);
  if (!view) {
    const { security, prices, events } = entry;
    view = {
      symbol: security.symbol,
      currency: security.currency,
      withholding: new Dec(security.withholding),
      dates: prices.dates,
      closeTexts: prices.closes,
      closes: prices.closes.map((close) => new Dec(close)),
      events: eventsByTradingDay(prices.dates, events),
    };
    securityViews.set(entry, view);
  }
  return view;
}

function fxView(series) {
  let view = fxViews.get(series);
  if (!view) {
    view = { dates: series.dates, rates: series.rates.map((rate) => new Dec(rate)) };
    fxViews.set(series, view);
  }
  return view;
}

/**
 * SGD per unit of `currency` on `date`: the latest row on or before it.
 * Returns null when no row qualifies; `stale` marks a row more than 7 days old.
 */
export function fxRate(market, currency, date) {
  if (currency === 'SGD') return { rate: ONE, stale: false };
  const series = market.fx.get(currency);
  if (!series) return null;
  const view = fxView(series);
  const index = lastOnOrBefore(view.dates, date);
  if (index < 0) return null;
  return { rate: view.rates[index], stale: daysBetween(view.dates[index], date) > STALE_AFTER_DAYS };
}

/** First date on which the security has a price and its currency has an FX row, or null. */
export function firstPricedWithFx(market, view) {
  if (view.dates.length === 0) return null;
  if (view.currency === 'SGD') return view.dates[0];
  const series = market.fx.get(view.currency);
  if (!series || series.dates.length === 0) return null;
  const index = firstOnOrAfter(view.dates, series.dates[0]);
  return index < 0 ? null : view.dates[index];
}
