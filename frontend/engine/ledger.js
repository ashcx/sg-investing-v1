import { isIsoDate } from './dates.js';
import { Dec, isDecimalText } from './num.js';
import { failure } from './result.js';

export const TRADE_TYPES = new Set(['buy', 'sell', 'dividend', 'cash_deposit', 'cash_withdrawal']);
export const SYMBOL_TRADE_TYPES = new Set(['buy', 'sell', 'dividend']);

export function isCurrencyCode(value) {
  return typeof value === 'string' && /^[A-Z]{3}$/.test(value);
}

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

function hasSymbol(trade) {
  return given(trade, 'symbol') && trade.symbol !== '';
}

/** The canonical type: `type` wins; `side` is accepted as the buy/sell alias. */
function typeOf(trade) {
  const hasType = given(trade, 'type');
  const hasSide = given(trade, 'side');
  if (hasType && hasSide && trade.type !== trade.side) return null;
  if (hasType) return TRADE_TYPES.has(trade.type) ? trade.type : null;
  return trade.side === 'buy' || trade.side === 'sell' ? trade.side : null;
}

function currencyError(trade) {
  if (given(trade, 'currency') && !isCurrencyCode(trade.currency)) {
    return 'currency must be a three-letter code';
  }
  return null;
}

function optionalPriceFeesError(trade) {
  if (given(trade, 'price') && !positive(trade.price)) return 'price must be a positive decimal string';
  if (given(trade, 'fees') && !isDecimalText(trade.fees)) return 'fees must be a non-negative decimal string';
  return null;
}

function cashError(trade, has) {
  if (hasSymbol(trade)) return 'a cash entry takes no symbol';
  if (has('shares') || has('price') || has('amountSgd')) return 'a cash entry takes cashAmount and currency only';
  if (!positive(trade.cashAmount)) return 'cashAmount must be a positive decimal string';
  if (!given(trade, 'currency')) return 'currency is required for a cash entry';
  if (has('fees') && !(isDecimalText(trade.fees) && new Dec(trade.fees).isZero())) return 'a cash entry takes no fees';
  return currencyError(trade);
}

function dividendError(trade, has) {
  if (has('shares') || has('price') || has('amountSgd')) return 'a dividend takes cashAmount, not shares or price';
  if (!positive(trade.cashAmount)) return 'cashAmount must be a positive decimal string';
  if (has('fees') && !isDecimalText(trade.fees)) return 'fees must be a non-negative decimal string';
  if (has('fees') && new Dec(trade.fees).gt(trade.cashAmount)) return 'fees cannot exceed the dividend';
  return currencyError(trade);
}

function amountSgdError(trade, has) {
  if (has('shares') || has('price') || has('fees') || has('currency') || has('cashAmount')) {
    return 'amountSgd excludes shares, price, fees and currency';
  }
  return positive(trade.amountSgd) ? null : 'amountSgd must be a positive decimal string';
}

function tradeAmountError(trade, type, has) {
  if (type === 'sell' && has('amountSgd')) return 'a sell takes shares, not amountSgd';
  if (has('amountSgd')) return amountSgdError(trade, has);
  if (has('cashAmount')) {
    if (!positive(trade.cashAmount)) return 'cashAmount must be a positive decimal string';
    if (has('price')) return 'cashAmount excludes price';
    if (!positive(trade.shares)) return 'shares must be a positive decimal string';
    if (has('fees') && !isDecimalText(trade.fees)) return 'fees must be a non-negative decimal string';
    return currencyError(trade);
  }
  if (!positive(trade.shares)) return 'shares must be a positive decimal string';
  return optionalPriceFeesError(trade) ?? currencyError(trade);
}

function amountError(trade, type) {
  const has = (key) => given(trade, key);
  if (type === 'cash_deposit' || type === 'cash_withdrawal') return cashError(trade, has);
  if (type === 'dividend') return dividendError(trade, has);
  return tradeAmountError(trade, type, has);
}

function tradeError(trade) {
  if (!isObject(trade)) return 'each trade must be an object';
  if (!isIsoDate(trade.date)) return 'date must be a YYYY-MM-DD date';
  const type = typeOf(trade);
  if (!type) return 'type must be buy, sell, dividend, cash_deposit or cash_withdrawal';
  if (SYMBOL_TRADE_TYPES.has(type) && typeof trade.symbol !== 'string') return 'symbol must be a string';
  return amountError(trade, type);
}

function entryOf(trade, seq) {
  const type = trade.type ?? trade.side;
  const decimal = (key) => (given(trade, key) ? new Dec(trade[key]) : null);
  return {
    seq,
    date: trade.date,
    type,
    side: type === 'buy' || type === 'sell' ? type : null,
    symbol: given(trade, 'symbol') && trade.symbol !== '' ? trade.symbol : null,
    currency: given(trade, 'currency') ? trade.currency : null,
    amountSgd: decimal('amountSgd'),
    cashAmount: decimal('cashAmount'),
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
    const entry = entryOf(trade, seq);
    if (SYMBOL_TRADE_TYPES.has(entry.type)) {
      const security = market.securities.get(trade.symbol);
      if (!security) return failure('unknown_symbol', `${trade.symbol} is not in the market`, { symbol: trade.symbol });
      if (security.prices.dates.length === 0) {
        return failure('no_price_data', `${trade.symbol} has no prices`, { symbol: trade.symbol });
      }
      if (entry.currency !== null && entry.currency !== security.security.currency) {
        return failure('invalid_input', `trade ${seq + 1}: currency must be ${security.security.currency} for ${trade.symbol}`);
      }
    }
    entries.push(entry);
  }
  return { ok: true, entries };
}
