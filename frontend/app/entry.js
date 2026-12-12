import { catalog } from './data.js';
import { nameOf } from './names.js';

const DECIMAL = /^\d+(\.\d+)?$/;
const SYMBOL = /^[A-Z0-9][A-Z0-9.-]*$/;
const CURRENCY = /^[A-Z]{3}$/;
const TYPES = new Set(['buy', 'sell', 'dividend', 'cash_deposit', 'cash_withdrawal']);
const SYMBOL_TYPES = new Set(['buy', 'sell', 'dividend']);

function validDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
}

const clean = (text) => String(text ?? '').replace(/[,\s]/g, '');
const decimal = (text) => DECIMAL.test(text) && text.replace('.', '').replace(/^0+/, '').length <= 28;
const positive = (text) => decimal(text) && /[1-9]/.test(text);
const zeroDecimal = (text) => decimal(text) && !/[1-9]/.test(text);

function parts(text) {
  const [whole, fraction = ''] = text.split('.');
  return [whole.replace(/^0+(?=\d)/, ''), fraction];
}

function decimalGreater(left, right) {
  const [lw, lf] = parts(left);
  const [rw, rf] = parts(right);
  if (lw.length !== rw.length) return lw.length > rw.length;
  if (lw !== rw) return lw > rw;
  const width = Math.max(lf.length, rf.length);
  return lf.padEnd(width, '0') > rf.padEnd(width, '0');
}

function typeOf(raw) {
  const type = String(raw.type ?? '').trim().toLowerCase();
  const side = String(raw.side ?? '').trim().toLowerCase();
  if (type && side && type !== side) return '';
  if (type) return TYPES.has(type) ? type : '';
  return side === 'buy' || side === 'sell' ? side : '';
}

function normalise(raw) {
  return {
    type: typeOf(raw),
    side: String(raw.side ?? '').trim().toLowerCase(),
    symbol: String(raw.symbol ?? '').trim().toUpperCase(),
    date: String(raw.date ?? '').trim(),
    currency: String(raw.currency ?? '').trim().toUpperCase(),
    shares: clean(raw.shares),
    price: clean(raw.price),
    fees: clean(raw.fees),
    cashAmount: clean(raw.cashAmount),
    amountSgd: clean(raw.amountSgd),
  };
}

function cashErrors(values, fail) {
  if (!CURRENCY.test(values.currency)) fail('currency', 'Enter the currency, for example SGD.');
  if (!positive(values.cashAmount)) fail('cashAmount', 'Enter an amount above zero.');
  if (values.fees && !zeroDecimal(values.fees)) fail('fees', 'Cash entries take no fees.');
  if (values.shares || values.price || values.amountSgd) fail('shares', 'Cash entries take an amount, not shares.');
}

function dividendErrors(values, fail) {
  if (values.currency && !CURRENCY.test(values.currency)) fail('currency', 'Enter a three-letter currency code.');
  if (!positive(values.cashAmount)) fail('cashAmount', 'Enter the dividend received, above zero.');
  if (values.fees && !decimal(values.fees)) fail('fees', 'Enter fees as a number, or leave them empty.');
  else if (values.fees && positive(values.cashAmount) && decimalGreater(values.fees, values.cashAmount)) {
    fail('fees', 'Fees cannot be more than the dividend.');
  }
  if (values.shares || values.price || values.amountSgd) {
    fail('shares', 'A dividend takes an amount received, not shares.');
  }
}

function amountSgdErrors(values, fail) {
  if (!positive(values.amountSgd)) fail('amountSgd', 'Enter an amount above zero.');
  if (values.type !== 'buy' || values.shares || values.price || values.fees || values.currency) {
    fail('amountSgd', 'An amount in Singapore dollars is for purchases only, on its own.');
  }
}

function grossAmountErrors(values, fail) {
  if (!positive(values.cashAmount)) fail('cashAmount', 'Enter a cash amount above zero.');
  if (values.price) fail('price', 'A cash amount replaces the price; leave the price empty.');
  if (!positive(values.shares)) fail('shares', 'Enter how many shares, above zero.');
  if (values.fees && !decimal(values.fees)) fail('fees', 'Enter fees as a number, or leave them empty.');
  if (!CURRENCY.test(values.currency)) fail('currency', 'Enter the currency, for example SGD.');
}

function tradeErrors(values, fail) {
  if (values.amountSgd) amountSgdErrors(values, fail);
  else if (values.cashAmount) grossAmountErrors(values, fail);
  else {
    if (!positive(values.shares)) fail('shares', 'Enter how many shares, above zero.');
    if (values.price && !positive(values.price)) fail('price', 'Enter a price above zero, or leave it empty.');
    if (values.fees && !decimal(values.fees)) fail('fees', 'Enter fees as a number, or leave them empty.');
  }
  if (values.amountSgd && values.cashAmount) fail('cashAmount', 'An amount in Singapore dollars stands on its own.');
  if (values.currency && !CURRENCY.test(values.currency)) fail('currency', 'Enter a three-letter currency code.');
}

function currencyMismatch(values) {
  if (!values.currency) return null;
  const expected = catalog.bySymbol.get(values.symbol)?.currency;
  return expected && values.currency !== expected
    ? `${values.symbol} trades in ${expected}, so enter this amount in ${expected}.`
    : null;
}

function entryErrors(values) {
  const errors = {};
  const fail = (field, message) => { errors[field] = message; };
  if (!TYPES.has(values.type)) fail('type', 'Choose what this entry is.');
  if (!validDate(values.date)) fail('date', 'Enter a date, for example 2024-03-15.');
  const cash = values.type === 'cash_deposit' || values.type === 'cash_withdrawal';
  if (SYMBOL_TYPES.has(values.type)) {
    if (!SYMBOL.test(values.symbol)) fail('symbol', 'Choose an investment.');
    else if (!catalog.bySymbol.has(values.symbol)) fail('symbol', `We do not have prices for ${values.symbol}.`);
    else {
      const mismatch = currencyMismatch(values);
      if (mismatch) fail('currency', mismatch);
    }
  } else if (cash && values.symbol) fail('symbol', 'A cash entry has no investment.');
  if (cash) cashErrors(values, fail);
  else if (values.type === 'dividend') dividendErrors(values, fail);
  else if (SYMBOL_TYPES.has(values.type)) tradeErrors(values, fail);
  return errors;
}

/**
 * Check one entry typed by a person or read from a file.
 * Returns { entry } when fine, otherwise { errors: { field: "plain words" } }.
 * Buy/sell entries keep `side` alongside the canonical `type` for older readers.
 */
export function checkEntry(raw) {
  const values = normalise(raw ?? {});
  const errors = entryErrors(values);
  if (Object.keys(errors).length) return { errors };
  const { type, date, symbol, currency, shares, price, fees, cashAmount, amountSgd } = values;
  const base = { id: raw.id ?? crypto.randomUUID(), type, date };
  if (type === 'cash_deposit' || type === 'cash_withdrawal') {
    return { entry: { ...base, currency, cashAmount } };
  }
  if (type === 'dividend') {
    return { entry: { ...base, symbol, ...(currency ? { currency } : {}), cashAmount, fees } };
  }
  return {
    entry: {
      ...base, side: type, symbol,
      ...(currency ? { currency } : {}),
      ...(amountSgd ? { amountSgd } : cashAmount ? { cashAmount, shares, fees } : { shares, price, fees }),
    },
  };
}

/** "Bought 10 Apple on 4 Mar 2024", for status messages. */
export function describeEntry(entry) {
  const type = entry.type ?? entry.side;
  if (type === 'dividend') return `dividend of ${entry.cashAmount} from ${nameOf(entry.symbol)}`;
  if (type === 'cash_deposit') return `cash deposit of ${entry.cashAmount} ${entry.currency ?? ''}`.trim();
  if (type === 'cash_withdrawal') return `cash withdrawal of ${entry.cashAmount} ${entry.currency ?? ''}`.trim();
  return `${type === 'buy' ? 'purchase' : 'sale'} of ${entry.shares} ${nameOf(entry.symbol)}`;
}
