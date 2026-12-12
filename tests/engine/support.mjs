import assert from 'node:assert/strict';
import { parseMarket } from '../../frontend/engine/index.js';

const csv = (header, rows) => `${[header, ...rows].join('\n')}\n`;

/**
 * Builds a Market through the real parser.
 * securities: [{ symbol, currency = 'USD', withholding = '0', prices: [[date, close]], events: [[date, type, value]] }]
 * fx: { USD: [[date, rate]] }
 */
export function buildMarket({ securities, fx = {} }) {
  const universe = securities.map(({ symbol, currency = 'USD', withholding = '0' }) => ({ symbol, currency, withholding }));
  const prices = Object.fromEntries(securities.map((s) => [s.symbol, csv('date,close', s.prices.map((r) => r.join(',')))]));
  const events = Object.fromEntries(securities.map((s) => [s.symbol, csv('date,type,value', (s.events ?? []).map((r) => r.join(',')))]));
  const rates = Object.fromEntries(Object.entries(fx).map(([ccy, rows]) => [ccy, csv('date,rate', rows.map((r) => r.join(',')))]));
  const parsed = parseMarket({ universe, prices, events, fx: rates });
  assert.equal(parsed.ok, true, parsed.message);
  return parsed.market;
}

/** USD security AAA (30% withholding) on 2, 3, 5 and 8 January 2024, with USD rates 1.30, 1.40, 1.35. */
export function usdMarket({ events = [], fx } = {}) {
  return buildMarket({
    securities: [{
      symbol: 'AAA',
      withholding: '0.30',
      prices: [['2024-01-02', '10'], ['2024-01-03', '12'], ['2024-01-05', '11'], ['2024-01-08', '15']],
      events,
    }],
    fx: { USD: fx ?? [['2024-01-01', '1.30'], ['2024-01-03', '1.40'], ['2024-01-08', '1.35']] },
  });
}

export function assertOk(result) {
  assert.equal(result.ok, true, `expected ok, got ${result.code}: ${result.message}`);
  return result;
}

export function assertFailure(result, code, context = {}) {
  assert.equal(result.ok, false, 'expected a failure');
  assert.equal(result.code, code, result.message);
  for (const [key, value] of Object.entries(context)) assert.equal(result[key], value, key);
}

export function noteCodes(result) {
  return result.notes.map((n) => [n.code, n.symbol ?? n.currency ?? null, n.date]);
}

export const buy = (date, fields, symbol = 'AAA') => ({ date, symbol, side: 'buy', ...fields });
export const sell = (date, fields, symbol = 'AAA') => ({ date, symbol, side: 'sell', ...fields });
