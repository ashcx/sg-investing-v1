import { replay, simulate as runPlan } from '../engine/index.js';
import { catalog, ensureMarket } from './data.js';
import { lastDayOfMonth } from './dates.js';
import { amountOf, inputs } from './state.js';

const BROKEN = { ok: false, code: 'invalid_input', message: 'The calculation could not run.' };

/** The engine should never throw, but the interface must not break if it does. */
function safely(run) {
  try {
    return run();
  } catch (error) {
    console.error(error);
    return BROKEN;
  }
}

export function endDate() {
  const latest = catalog.status.last_price_date;
  const to = inputs.to.length === 7 ? lastDayOfMonth(inputs.to) : inputs.to;
  return to > latest ? latest : to;
}

export const startDate = () => (inputs.from.length === 7 ? `${inputs.from}-01` : inputs.from);

export function planFor(symbol, start = startDate()) {
  const amount = amountOf(inputs.mode === 'monthly' ? inputs.monthlyAmount : inputs.onceAmount);
  if (inputs.mode === 'once') return { symbol, start, end: endDate(), initialSgd: amount };
  return {
    symbol,
    start,
    end: endDate(),
    initialSgd: amountOf(inputs.startAmount) ?? '0',
    recurring: { amountSgd: amount, every: 'month' },
  };
}

function runOne(market, symbol, start) {
  const result = safely(() => runPlan(market, planFor(symbol, start), {
    reinvestDividends: inputs.reinvest,
    applyWithholding: true,
  }));
  return result.ok ? result : { ...result, symbol: result.symbol ?? symbol };
}

/** Run one investment. Resolves to a Result or a Failure, and rejects only with DataLoadError. */
export async function simulate(symbol) {
  const market = await ensureMarket([symbol]);
  return runOne(market, symbol);
}

/**
 * Run several investments over the same dates. When their histories differ, everything is run again
 * from the latest first date the engine reports, so the comparison is fair.
 */
export async function simulateMany(symbols) {
  const market = await ensureMarket(symbols);
  let runs = symbols.map((symbol) => ({ symbol, result: runOne(market, symbol) }));
  const good = runs.filter((r) => r.result.ok);
  const starts = new Set(good.map((r) => r.result.start));
  let common = null;
  if (starts.size > 1) {
    const limiting = good.reduce((a, b) => (b.result.start > a.result.start ? b : a));
    common = { start: limiting.result.start, symbol: limiting.symbol, count: good.length };
    runs = runs.map((r) => (r.result.ok ? { symbol: r.symbol, result: runOne(market, r.symbol, common.start) } : r));
  }
  return { runs, common };
}

const TRADE_ORDER = { cash_deposit: 0, buy: 1, dividend: 2, sell: 3, cash_withdrawal: 4 };

/** Value the user's own purchases and sales up to the latest prices. */
export async function evaluatePortfolio(entries) {
  const currencies = entries.map((e) => e.currency).filter(Boolean);
  const market = await ensureMarket([...new Set(entries.map((e) => e.symbol).filter(Boolean))], currencies);
  const trades = entries.map((e) => {
    const type = e.type ?? e.side;
    return {
      date: e.date,
      type,
      ...(e.side ? { side: e.side } : {}),
      ...(e.symbol ? { symbol: e.symbol } : {}),
      ...(e.currency ? { currency: e.currency } : {}),
      ...(e.shares ? { shares: e.shares } : {}),
      ...(e.price ? { price: e.price } : {}),
      ...(e.fees ? { fees: e.fees } : {}),
      ...(e.cashAmount ? { cashAmount: e.cashAmount } : {}),
      ...(e.amountSgd ? { amountSgd: e.amountSgd } : {}),
    };
  });
  trades.sort((a, b) => a.date.localeCompare(b.date) || (TRADE_ORDER[a.type] ?? 9) - (TRADE_ORDER[b.type] ?? 9));
  return safely(() => replay(market, trades, {
    end: catalog.status.last_price_date,
    reinvestDividends: false,
    applyWithholding: true,
  }));
}
