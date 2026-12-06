import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { expandPlan, simulate } from '../../frontend/engine/index.js';
import { assertFailure, assertOk, buildMarket, noteCodes, usdMarket } from './support.mjs';

const weekdays = (from, count) => {
  const rows = [];
  const day = new Date(`${from}T00:00:00Z`);
  while (rows.length < count) {
    if (day.getUTCDay() % 6 !== 0) rows.push([day.toISOString().slice(0, 10), '10']);
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return rows;
};

const flat = buildMarket({ securities: [{ symbol: 'S', currency: 'SGD', prices: weekdays('2020-01-01', 800) }] });
const dates = (expanded) => expanded.trades.map((t) => [t.date, t.amountSgd]);

describe('plan expansion', () => {
  it('buys the recurring amount on start and on the first day of each later month, plus initialSgd on start', () => {
    const plan = { symbol: 'S', start: '2020-01-15', end: '2020-04-01', initialSgd: '1000', recurring: { amountSgd: '100', every: 'month' } };
    assert.deepEqual(dates(assertOk(expandPlan(flat, plan))), [
      ['2020-01-15', '1100'], ['2020-02-01', '100'], ['2020-03-01', '100'], ['2020-04-01', '100'],
    ]);
  });

  it('makes one buy of initialSgd without recurring', () => {
    const plan = { symbol: 'S', start: '2020-01-15', end: '2020-12-31', initialSgd: '1000' };
    assert.deepEqual(dates(assertOk(expandPlan(flat, plan))), [['2020-01-15', '1000']]);
  });

  it('uses calendar quarters and years', () => {
    const quarter = { symbol: 'S', start: '2020-02-10', end: '2021-01-01', initialSgd: '0', recurring: { amountSgd: '5', every: 'quarter' } };
    assert.deepEqual(dates(assertOk(expandPlan(flat, quarter))), [
      ['2020-02-10', '5'], ['2020-04-01', '5'], ['2020-07-01', '5'], ['2020-10-01', '5'], ['2021-01-01', '5'],
    ]);
    const year = { ...quarter, start: '2020-01-01', end: '2022-06-30', recurring: { amountSgd: '5', every: 'year' } };
    assert.deepEqual(dates(assertOk(expandPlan(flat, year))), [['2020-01-01', '5'], ['2021-01-01', '5'], ['2022-01-01', '5']]);
  });

  it('makes 12 buys for a monthly plan from January to December', () => {
    const plan = { symbol: 'S', start: '2020-01-15', end: '2020-12-31', initialSgd: '1000', recurring: { amountSgd: '100', every: 'month' } };
    const result = assertOk(simulate(flat, plan));
    assert.equal(result.buys, 12);
    assert.equal(result.investedSgd, '2200.00');
    assert.equal(result.valueSgd, '2200.00');
    assert.equal(result.start, '2020-01-15');
    assert.equal(result.end, '2020-12-31');
  });

  it('starts at the first day with both a price and an FX rate', () => {
    const market = usdMarket({ fx: [['2024-01-03', '1.40']] });
    const plan = { symbol: 'AAA', start: '2024-01-02', end: '2024-01-08', initialSgd: '1400' };
    const result = assertOk(simulate(market, plan));
    assert.deepEqual(noteCodes(result), [['start_adjusted', 'AAA', '2024-01-03']]);
    assert.equal(result.holdings[0].shares, '83.333333');
  });

  it('fails with no_price_data or no_fx_data when no eligible day precedes the end', () => {
    const plan = { symbol: 'AAA', start: '2023-01-01', end: '2023-12-31', initialSgd: '100' };
    assertFailure(simulate(usdMarket(), plan), 'no_price_data', { symbol: 'AAA' });
    const late = usdMarket({ fx: [['2024-01-09', '1.40']] });
    assertFailure(simulate(late, { ...plan, end: '2024-01-08' }), 'no_fx_data', { symbol: 'AAA' });
  });

  it('rejects malformed plans with invalid_input and unknown symbols with unknown_symbol', () => {
    const plan = { symbol: 'S', start: '2020-01-01', end: '2020-12-31', initialSgd: '100' };
    for (const bad of [
      null,
      { ...plan, symbol: 5 },
      { ...plan, start: '2021-01-01' },
      { ...plan, end: '2020-13-01' },
      { ...plan, initialSgd: '-1' },
      { ...plan, initialSgd: '0' },
      { ...plan, recurring: { amountSgd: '0', every: 'month' } },
      { ...plan, recurring: { amountSgd: '10', every: 'week' } },
      { ...plan, recurring: null },
    ]) {
      assertFailure(simulate(flat, bad), 'invalid_input');
    }
    assertFailure(simulate(flat, plan, { applyWithholding: 1 }), 'invalid_input');
    assertFailure(simulate(flat, { ...plan, symbol: 'NOPE' }), 'unknown_symbol', { symbol: 'NOPE' });
  });
});
