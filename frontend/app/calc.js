import { replay, simulate as runPlan } from '../engine/index.js';
import { catalog, ensureMarket, market as engineMarket } from './data.js';
import { amountOf, snapshotInputs } from './state.js';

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

export function endDate(snap = snapshotInputs()) {
  const latest = catalog.status.last_price_date;
  return snap.to > latest ? latest : snap.to;
}

export function startDate(snap = snapshotInputs()) {
  return snap.from;
}

export function planFor(symbol, start, snap = snapshotInputs()) {
  const from = start ?? snap.from;
  const amount = amountOf(snap.mode === 'monthly' ? snap.monthlyAmount : snap.onceAmount);
  if (snap.mode === 'once') return { symbol, start: from, end: endDate(snap), initialSgd: amount };
  return {
    symbol,
    start: from,
    end: endDate(snap),
    initialSgd: amountOf(snap.startAmount) ?? '0',
    recurring: { amountSgd: amount, every: 'month' },
  };
}

function runOne(market, symbol, snap = snapshotInputs(), start) {
  const result = safely(() => runPlan(market, planFor(symbol, start, snap), {
    reinvestDividends: snap.reinvest,
    applyWithholding: true,
  }));
  return result.ok ? result : { ...result, symbol: result.symbol ?? symbol };
}

/** Run one investment. Resolves to a Result or a Failure, and rejects only with DataLoadError. */
export async function simulate(symbol, snap = snapshotInputs()) {
  await ensureMarket([symbol]);
  return runOne(engineMarket, symbol, snap);
}

/**
 * Run several investments over the same dates. When their histories differ, everything is run again
 * from the latest first date the engine reports, so the comparison is fair.
 */
function loadFailure(symbol, error) {
  const reason = error?.validationReason ?? error?.cause?.message ?? error?.message ?? 'the stored data did not pass its checks';
  return { ok: false, code: 'data_unavailable', symbol, message: reason };
}

export async function simulateMany(symbols, snap = snapshotInputs()) {
  const settled = await Promise.all(symbols.map(async (symbol) => {
    try {
      await ensureMarket([symbol]);
      return null;
    } catch (error) {
      return { symbol, error };
    }
  }));
  const loadErrors = new Map(settled.filter(Boolean).map((entry) => [entry.symbol, entry.error]));
  let runs = symbols.map((symbol) => {
    const error = loadErrors.get(symbol);
    return { symbol, result: error ? loadFailure(symbol, error) : runOne(engineMarket, symbol, snap) };
  });
  const good = runs.filter((r) => r.result.ok);
  const starts = new Set(good.map((r) => r.result.start));
  let common = null;
  if (starts.size > 1) {
    const limiting = good.reduce((a, b) => (b.result.start > a.result.start ? b : a));
    common = { start: limiting.result.start, symbol: limiting.symbol, count: good.length };
    runs = runs.map((r) => (r.result.ok
      ? { symbol: r.symbol, result: runOne(engineMarket, r.symbol, snap, common.start) } : r));
  }
  return { runs, common };
}

const TRADE_ORDER = { cash_deposit: 0, buy: 1, dividend: 2, sell: 3, cash_withdrawal: 4 };

/** Value the user's own purchases and sales up to the latest prices. */
export async function evaluatePortfolio(listed) {
  const entries = listed.map((entry) => ({ ...entry }));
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
