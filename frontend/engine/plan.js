import { isIsoDate, isoDate } from './dates.js';
import { parseToggles } from './ledger.js';
import { firstPricedWithFx, securityView } from './market.js';
import { Dec, isDecimalText } from './num.js';
import { replay } from './replay.js';
import { failure, normalizeNotes, note } from './result.js';

const PERIOD_MONTHS = { month: 1, quarter: 3, year: 12 };

function recurringError(recurring) {
  if (recurring === undefined) return null;
  if (recurring === null || typeof recurring !== 'object') return 'recurring must be an object';
  if (!isDecimalText(recurring.amountSgd) || !new Dec(recurring.amountSgd).gt(0)) {
    return 'recurring.amountSgd must be a positive decimal string';
  }
  return Object.hasOwn(PERIOD_MONTHS, recurring.every) ? null : 'recurring.every must be month, quarter or year';
}

function planError(plan) {
  if (plan === null || typeof plan !== 'object') return 'plan must be an object';
  if (typeof plan.symbol !== 'string') return 'symbol must be a string';
  if (!isIsoDate(plan.start) || !isIsoDate(plan.end)) return 'start and end must be YYYY-MM-DD dates';
  if (plan.start > plan.end) return 'start must not be after end';
  if (!isDecimalText(plan.initialSgd)) return 'initialSgd must be a non-negative decimal string';
  const error = recurringError(plan.recurring);
  if (error) return error;
  if (new Dec(plan.initialSgd).isZero() && plan.recurring === undefined) return 'the plan invests nothing';
  return null;
}

/** First day of each period that begins after the one containing `start`, up to `end`. */
function periodStarts(start, end, every) {
  const step = PERIOD_MONTHS[every];
  const [year, month] = start.split('-').map(Number);
  let index = year * 12 + (month - 1);
  index -= index % step;
  const dates = [];
  for (;;) {
    index += step;
    const date = isoDate(Math.floor(index / 12), (index % 12) + 1, 1);
    if (date > end) return dates;
    dates.push(date);
  }
}

/** Moves a start before the first priced-with-FX date onto it, or fails when none exists by `end`. */
function resolveStart(market, plan) {
  const view = securityView(market.securities.get(plan.symbol));
  const context = { symbol: plan.symbol };
  if (view.dates.length === 0 || view.dates[0] > plan.end) {
    return failure('no_price_data', `${plan.symbol} has no prices on or before ${plan.end}.`, context);
  }
  const first = firstPricedWithFx(market, view);
  if (first === null || first > plan.end) {
    return failure('no_fx_data', `No ${view.currency} rate covers ${plan.symbol} on or before ${plan.end}.`, context);
  }
  if (plan.start >= first) return { ok: true, start: plan.start, notes: [] };
  const message = `${plan.symbol} has prices and exchange rates from ${first}, so the plan starts then.`;
  return { ok: true, start: first, notes: [note('start_adjusted', message, { symbol: plan.symbol, date: first })] };
}

/** Expands a plan into buys: `{ ok, trades, notes }` or a Failure. */
export function expandPlan(market, plan) {
  const error = planError(plan);
  if (error) return failure('invalid_input', error);
  if (!market.securities.has(plan.symbol)) {
    return failure('unknown_symbol', `${plan.symbol} is not in the market`, { symbol: plan.symbol });
  }
  const resolved = resolveStart(market, plan);
  if (!resolved.ok) return resolved;
  const buy = (date, amountSgd) => ({ date, symbol: plan.symbol, side: 'buy', amountSgd });
  if (!plan.recurring) return { ok: true, trades: [buy(resolved.start, plan.initialSgd)], notes: resolved.notes };
  const { amountSgd, every } = plan.recurring;
  const trades = [buy(resolved.start, new Dec(plan.initialSgd).plus(amountSgd).toFixed())];
  for (const date of periodStarts(resolved.start, plan.end, every)) trades.push(buy(date, amountSgd));
  return { ok: true, trades, notes: resolved.notes };
}

/** Values a plan on `plan.end`; options carry only the dividend toggles. */
export function simulate(market, plan, options) {
  const toggles = parseToggles(options);
  if (!toggles.ok) return toggles;
  const expanded = expandPlan(market, plan);
  if (!expanded.ok) return expanded;
  const result = replay(market, expanded.trades, { ...toggles.value, end: plan.end });
  if (!result.ok) return result;
  return { ...result, notes: normalizeNotes([...expanded.notes, ...result.notes]) };
}
