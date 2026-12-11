const TYPES = {
  BUY: 'buy',
  SELL: 'sell',
  DIVIDEND: 'dividend',
  CASH_DEPOSIT: 'cash_deposit',
  CASH_WITHDRAWAL: 'cash_withdrawal',
};
const CURRENCY = /^[A-Z]{3}$/;
const DECIMAL = /^\d+(\.\d+)?$/;

function validDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
}

function positive(text) {
  return typeof text === 'string' && DECIMAL.test(text) && /[1-9]/.test(text);
}

function decimalParts(text) {
  const [whole, fraction = ''] = text.split('.');
  return { digits: BigInt(whole + fraction), scale: fraction.length };
}

function decimalGreater(left, right) {
  const a = decimalParts(left);
  const b = decimalParts(right);
  return a.digits * 10n ** BigInt(b.scale) > b.digits * 10n ** BigInt(a.scale);
}

function gcd(left, right) {
  let a = left;
  let b = right;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

/** Exact price cash/quantity as a string, or null when it does not terminate within 28 significant digits. */
export function priceFromGross(cashText, quantityText) {
  const cash = decimalParts(cashText);
  const quantity = decimalParts(quantityText);
  let numerator = cash.digits * 10n ** BigInt(quantity.scale);
  let denominator = quantity.digits * 10n ** BigInt(cash.scale);
  const common = gcd(numerator, denominator);
  numerator /= common;
  denominator /= common;
  let rest = denominator;
  while (rest % 2n === 0n) rest /= 2n;
  while (rest % 5n === 0n) rest /= 5n;
  if (rest !== 1n) return null;
  const whole = numerator / denominator;
  let remainder = numerator % denominator;
  let fraction = '';
  while (remainder !== 0n && fraction.length < 40) {
    remainder *= 10n;
    fraction += String(remainder / denominator);
    remainder %= denominator;
  }
  if (remainder !== 0n) return null;
  const price = fraction ? `${whole}.${fraction}` : `${whole}`;
  const significant = price.replace('.', '').replace(/^0+/, '').length;
  return significant <= 28 ? price : null;
}

function withId(row, trade) {
  return typeof row.transaction_id === 'string' && row.transaction_id
    ? { id: row.transaction_id, ...trade }
    : trade;
}

function cashTrade(row, type, fees) {
  if (row.security_id !== null && row.security_id !== undefined) {
    return { error: 'cash rows must not name a security' };
  }
  if (!DECIMAL.test(row.quantity ?? '0') || /[1-9]/.test(row.quantity ?? '0')) {
    return { error: 'cash rows must have quantity 0' };
  }
  if (Number(fees) > 0) return { error: 'the legacy engine ignored fees on cash rows' };
  return {
    trade: withId(row, {
      type, date: row.transaction_date, currency: row.currency, cashAmount: row.cash_amount,
    }),
  };
}

function dividendTrade(row, symbol, fees) {
  if (!DECIMAL.test(row.quantity ?? '0') || /[1-9]/.test(row.quantity ?? '0')) {
    return { error: 'dividend rows must have quantity 0' };
  }
  if (decimalGreater(fees, row.cash_amount)) return { error: 'fees cannot exceed the dividend' };
  return {
    trade: withId(row, {
      type: 'dividend', date: row.transaction_date, symbol, currency: row.currency,
      cashAmount: row.cash_amount, fees,
    }),
  };
}

function buySellTrade(row, type, symbol, fees) {
  if (!positive(row.quantity)) return { error: 'quantity must be a positive decimal string' };
  const base = {
    type, side: type, date: row.transaction_date, symbol, currency: row.currency, shares: row.quantity,
  };
  const price = priceFromGross(row.cash_amount, row.quantity);
  const trade = price === null
    ? { ...base, cashAmount: row.cash_amount, fees }
    : { ...base, price, fees };
  return { trade: withId(row, trade) };
}

function commonFields(row) {
  if (row === null || typeof row !== 'object' || Array.isArray(row)) return { error: 'row is not an object' };
  const type = TYPES[row.transaction_type];
  if (!type) return { error: `unknown transaction_type ${row.transaction_type}` };
  if (!validDate(row.transaction_date)) return { error: 'transaction_date must be a YYYY-MM-DD date' };
  if (!positive(row.cash_amount)) return { error: 'cash_amount must be a positive decimal string' };
  if (typeof row.currency !== 'string' || !CURRENCY.test(row.currency)) {
    return { error: 'currency must be a three-letter code' };
  }
  const fees = row.fees ?? '0';
  if (!DECIMAL.test(fees)) return { error: 'fees must be a decimal string' };
  return { type, fees };
}

/**
 * One legacy ledger row to a redesign entry, or the reason to skip the row.
 * `resolveSymbol` maps a legacy security_id to a redesign symbol (or null when unknown).
 * The engine re-checks every semantic rule at replay, so this stays syntactic.
 */
export function mapLegacyRow(row, resolveSymbol) {
  const common = commonFields(row);
  if (common.error) return { error: common.error };
  const { type, fees } = common;
  if (type === 'cash_deposit' || type === 'cash_withdrawal') return cashTrade(row, type, fees);
  const symbol = resolveSymbol(row.security_id);
  if (typeof symbol !== 'string' || !symbol) return { error: `unknown security ${row.security_id}` };
  return type === 'dividend' ? dividendTrade(row, symbol, fees) : buySellTrade(row, type, symbol, fees);
}

/** Maps a whole legacy ledger; skipped rows carry a plain reason (migration reports them). */
export function mapLegacyLedger(rows, resolveSymbol) {
  const trades = [];
  const skipped = [];
  rows.forEach((row, index) => {
    const mapped = mapLegacyRow(row, resolveSymbol);
    if (mapped.trade) trades.push(mapped.trade);
    else skipped.push({ row: index + 1, reason: mapped.error });
  });
  return { trades, skipped };
}
