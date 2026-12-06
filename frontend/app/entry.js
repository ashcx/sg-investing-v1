import { catalog } from './data.js';
import { nameOf } from './names.js';

const DECIMAL = /^\d+(\.\d+)?$/;
const SYMBOL = /^[A-Z0-9][A-Z0-9.-]*$/;

function validDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
}

const clean = (text) => String(text ?? '').replace(/[,\s]/g, '');
const positive = (text) => DECIMAL.test(text) && Number(text) > 0;

// Each rule returns plain words when the value is wrong, or null when it is fine.
const RULES = {
  side: (v) => (v === 'buy' || v === 'sell' ? null : 'Choose purchase or sale.'),
  symbol: (v) => {
    if (!SYMBOL.test(v)) return 'Choose an investment.';
    return catalog.bySymbol.has(v) ? null : `We do not have prices for ${v}.`;
  },
  date: (v) => (validDate(v) ? null : 'Enter a date, for example 2024-03-15.'),
  shares: (v) => (positive(v) ? null : 'Enter how many shares, above zero.'),
  price: (v) => (!v || positive(v) ? null : 'Enter a price above zero, or leave it empty.'),
  fees: (v) => (!v || DECIMAL.test(v) ? null : 'Enter fees as a number, or leave them empty.'),
};

function normalise(raw) {
  return {
    side: String(raw.side ?? '').trim().toLowerCase(),
    symbol: String(raw.symbol ?? '').trim().toUpperCase(),
    date: String(raw.date ?? '').trim(),
    shares: clean(raw.shares),
    price: clean(raw.price),
    fees: clean(raw.fees),
  };
}

/**
 * Check one purchase or sale typed by a person or read from a file.
 * Returns { entry } when fine, otherwise { errors: { field: "plain words" } }.
 */
export function checkEntry(raw) {
  const values = normalise(raw);
  const errors = {};
  for (const [field, rule] of Object.entries(RULES)) {
    const message = rule(values[field]);
    if (message) errors[field] = message;
  }
  if (Object.keys(errors).length) return { errors };
  return { entry: { id: raw.id ?? crypto.randomUUID(), ...values } };
}

/** "Bought 10 Apple on 4 Mar 2024", for status messages. */
export function describeEntry(entry) {
  return `${entry.side === 'buy' ? 'purchase' : 'sale'} of ${entry.shares} ${nameOf(entry.symbol)}`;
}
