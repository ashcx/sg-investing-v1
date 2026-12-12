import { isIsoDate } from './dates.js';
import { Dec, isDecimalText } from './num.js';
import { failure } from './result.js';

const SYMBOL = /^[A-Z0-9][A-Z0-9.-]*$/;
const CURRENCY = /^[A-Z]{3}$/;
const ISIN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
const EVENT_TYPES = new Set(['split', 'dividend']);

function isIsin(value) {
  if (typeof value !== 'string' || !ISIN.test(value)) return false;
  let digits = '';
  for (const ch of value.slice(0, 11)) digits += ch >= '0' && ch <= '9' ? ch : String(ch.charCodeAt(0) - 55);
  let total = 0;
  for (let i = digits.length - 1, position = 0; i >= 0; i--, position++) {
    let digit = Number(digits[i]);
    if (position % 2 === 0) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    total += digit;
  }
  return (10 - (total % 10)) % 10 === Number(value[11]);
}

function isPositive(text) {
  return isDecimalText(text) && new Dec(text).gt(0);
}

function rowsOf(text, header, file) {
  if (typeof text !== 'string') return { error: `${file}: expected CSV text` };
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  if (lines[0] !== header) return { error: `${file}: header must be "${header}"` };
  const width = header.split(',').length;
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i].split(',');
    if (cells.length !== width) return { error: `${file}: line ${i + 1} must have ${width} fields` };
    if (!isIsoDate(cells[0])) return { error: `${file}: line ${i + 1} has an invalid date` };
    rows.push(cells);
  }
  return { rows };
}

function parseSeries(text, header, file) {
  const { rows, error } = rowsOf(text, header, file);
  if (error) return { error };
  const dates = [];
  const values = [];
  for (const [date, value] of rows) {
    if (dates.length > 0 && date <= dates.at(-1)) return { error: `${file}: dates must strictly ascend at ${date}` };
    if (!isPositive(value)) return { error: `${file}: value on ${date} must be a positive decimal` };
    dates.push(date);
    values.push(value);
  }
  return { dates, values };
}

/** `date,close` text to `{ dates, closes }`. */
export function parsePrices(text, symbol) {
  const series = parseSeries(text, 'date,close', `prices/${symbol}.csv`);
  if (series.error) return failure('invalid_data', series.error, { symbol });
  return { ok: true, value: { dates: series.dates, closes: series.values } };
}

/** `date,rate` text (SGD per unit of `currency`) to `{ dates, rates }`. */
export function parseFx(text, currency) {
  const series = parseSeries(text, 'date,rate', `fx/${currency}.csv`);
  if (series.error) return failure('invalid_data', series.error, { currency });
  return { ok: true, value: { dates: series.dates, rates: series.values } };
}

function eventRowError(previous, [date, type, value]) {
  if (!EVENT_TYPES.has(type)) return `type on ${date} must be split or dividend`;
  if (!isPositive(value)) return `value on ${date} must be a positive decimal`;
  if (previous && date < previous.date) return `dates must ascend at ${date}`;
  if (previous && date === previous.date && previous.type === 'dividend' && type === 'split') {
    return `splits must precede dividends on ${date}`;
  }
  return null;
}

/** `date,type,value` text to an event list. */
export function parseEvents(text, symbol) {
  const file = `events/${symbol}.csv`;
  const { rows, error } = rowsOf(text, 'date,type,value', file);
  if (error) return failure('invalid_data', error, { symbol });
  const events = [];
  for (const row of rows) {
    const rowError = eventRowError(events.at(-1), row);
    if (rowError) return failure('invalid_data', `${file}: ${rowError}`, { symbol });
    events.push({ date: row[0], type: row[1], value: row[2] });
  }
  return { ok: true, value: events };
}

function securityError(security) {
  if (security === null || typeof security !== 'object') return 'universe entries must be objects';
  if (typeof security.symbol !== 'string' || !SYMBOL.test(security.symbol)) return 'invalid symbol';
  if (security.isin !== undefined && security.isin !== null && !isIsin(security.isin)) return 'invalid isin';
  if (typeof security.currency !== 'string' || !CURRENCY.test(security.currency)) return 'invalid currency';
  if (!isDecimalText(security.withholding) || new Dec(security.withholding).gt(1)) return 'invalid withholding';
  return null;
}

/** One universe entry plus its file texts to a validated market entry, or a Failure. */
export function parseSecurity(security, prices, events) {
  const error = securityError(security);
  if (error) return failure('invalid_data', `universe.json: ${error}`, { symbol: security?.symbol });
  const parsedPrices = parsePrices(prices, security.symbol);
  if (!parsedPrices.ok) return parsedPrices;
  const parsedEvents = events === undefined ? { ok: true, value: [] } : parseEvents(events, security.symbol);
  if (!parsedEvents.ok) return parsedEvents;
  return { ok: true, value: { security, prices: parsedPrices.value, events: parsedEvents.value } };
}

/**
 * Builds a Market from serving-layout files. `universe` is the parsed universe.json array;
 * `prices`, `events` and `fx` map a symbol or currency to that file's text. Only securities
 * with price text join the market; a missing events file means no events.
 */
export function parseMarket({ universe, prices = {}, events = {}, fx = {} } = {}) {
  if (!Array.isArray(universe)) return failure('invalid_data', 'universe.json must be an array');
  const securities = new Map();
  for (const security of universe) {
    const text = Object.hasOwn(prices, security?.symbol) ? prices[security.symbol] : undefined;
    if (text === undefined) continue;
    const parsed = parseSecurity(security, text, events[security.symbol]);
    if (!parsed.ok) return parsed;
    securities.set(security.symbol, parsed.value);
  }
  const rates = new Map();
  for (const [currency, text] of Object.entries(fx)) {
    const parsed = parseFx(text, currency);
    if (!parsed.ok) return parsed;
    rates.set(currency, parsed.value);
  }
  return { ok: true, market: { securities, fx: rates } };
}
