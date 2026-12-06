import { isIsoDate } from './dates.js';
import { Dec, isDecimalText } from './num.js';
import { failure } from './result.js';

const SIDES = new Set(['buy', 'sell']);

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function optionalBoolean(value, fallback) {
  if (value === undefined) return { value: fallback };
  return typeof value === 'boolean' ? { value } : { error: true };
}

/** Validates the dividend toggles shared by replay and simulate. */
export function parseToggles(options) {
  if (options !== undefined && !isObject(options)) return failure('invalid_input', 'options must be an object');
  const reinvest = optionalBoolean(options?.reinvestDividends, true);
  const withholding = optionalBoolean(options?.applyWithholding, true);
  if (reinvest.error || withholding.error) {
    return failure('invalid_input', 'reinvestDividends and applyWithholding must be booleans');
  }
  return { ok: true, value: { reinvestDividends: reinvest.value, applyWithholding: withholding.value } };
}

export function parseReplayOptions(options) {
  const toggles = parseToggles(options);
  if (!toggles.ok) return toggles;
  if (!isIsoDate(options?.end)) return failure('invalid_input', 'options.end must be a YYYY-MM-DD date');
  return { ok: true, value: { ...toggles.value, end: options.end } };
}

function positive(value) {
  return isDecimalText(value) && new Dec(value).gt(0);
}

function given(trade, key) {
  return trade[key] !== undefined && trade[key] !== null;
}

function amountError(trade) {
  const has = (key) => given(trade, key);
  if (trade.side === 'sell' && has('amountSgd')) return 'a sell takes shares, not amountSgd';
  if (has('amountSgd')) {
    if (has('shares') || has('price') || has('fees')) return 'amountSgd excludes shares, price and fees';
    return positive(trade.amountSgd) ? null : 'amountSgd must be a positive decimal string';
  }
  if (!positive(trade.shares)) return 'shares must be a positive decimal string';
  if (has('price') && !positive(trade.price)) return 'price must be a positive decimal string';
  if (has('fees') && !isDecimalText(trade.fees)) return 'fees must be a non-negative decimal string';
  return null;
}

function tradeError(trade) {
  if (!isObject(trade)) return 'each trade must be an object';
  if (typeof trade.symbol !== 'string') return 'symbol must be a string';
  if (!isIsoDate(trade.date)) return 'date must be a YYYY-MM-DD date';
  if (!SIDES.has(trade.side)) return 'side must be buy or sell';
  return amountError(trade);
}

function entryOf(trade, seq) {
  const decimal = (key) => (given(trade, key) ? new Dec(trade[key]) : null);
  return {
    seq,
    date: trade.date,
    symbol: trade.symbol,
    side: trade.side,
    amountSgd: decimal('amountSgd'),
    shares: decimal('shares'),
    price: decimal('price'),
    fees: decimal('fees') ?? new Dec(0),
  };
}

/** Validates trades in ledger order; the first bad trade decides the failure. */
export function parseLedger(market, trades) {
  if (!Array.isArray(trades)) return failure('invalid_input', 'trades must be an array');
  if (trades.length === 0) return failure('invalid_input', 'the ledger has no trades');
  const entries = [];
  for (const [seq, trade] of trades.entries()) {
    const error = tradeError(trade);
    if (error) return failure('invalid_input', `trade ${seq + 1}: ${error}`);
    const entry = market.securities.get(trade.symbol);
    if (!entry) return failure('unknown_symbol', `${trade.symbol} is not in the market`, { symbol: trade.symbol });
    if (entry.prices.dates.length === 0) {
      return failure('no_price_data', `${trade.symbol} has no prices`, { symbol: trade.symbol });
    }
    entries.push(entryOf(trade, seq));
  }
  return { ok: true, entries };
}
