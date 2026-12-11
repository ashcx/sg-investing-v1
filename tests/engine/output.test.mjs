import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { replay } from '../../frontend/engine/index.js';
import { assertOk, buildMarket, buy } from './support.mjs';

const sgdMarket = (prices) => buildMarket({ securities: [{ symbol: 'S', currency: 'SGD', prices }] });

describe('result output', () => {
  it('maxDrawdown is the largest fall of value/invested from its peak', () => {
    const market = sgdMarket([['2024-01-02', '10'], ['2024-01-03', '12'], ['2024-01-04', '11'], ['2024-01-05', '15'], ['2024-01-08', '13']]);
    const result = assertOk(replay(market, [buy('2024-01-02', { shares: '1' }, 'S')], { end: '2024-01-08' }));
    assert.equal(result.maxDrawdown, '-0.133333');
    assert.equal(result.totalReturn, '0.300000');
  });

  it('maxDrawdown is 0 when the level never falls', () => {
    const market = sgdMarket([['2024-01-02', '10'], ['2024-01-03', '12']]);
    assert.equal(assertOk(replay(market, [buy('2024-01-02', { shares: '1' }, 'S')], { end: '2024-01-03' })).maxDrawdown, '0.000000');
  });

  it('annualReturn is the XIRR of buys and the final value', () => {
    const market = sgdMarket([['2023-01-02', '10'], ['2024-01-02', '11']]);
    const result = assertOk(replay(market, [buy('2023-01-02', { shares: '100' }, 'S')], { end: '2024-01-02' }));
    assert.ok(Math.abs(result.annualReturn - 0.1) < 1e-9, String(result.annualReturn));
  });

  it('annualReturn is null when the valuation date is the first trade day', () => {
    const market = sgdMarket([['2023-01-02', '10']]);
    assert.equal(assertOk(replay(market, [buy('2023-01-02', { shares: '1' }, 'S')], { end: '2023-01-02' })).annualReturn, null);
  });

  it('two buys a year apart solve the XIRR equation', () => {
    const market = sgdMarket([['2022-01-03', '10'], ['2023-01-03', '10'], ['2024-01-03', '12']]);
    const trades = [buy('2022-01-03', { amountSgd: '1000' }, 'S'), buy('2023-01-03', { amountSgd: '1000' }, 'S')];
    const result = assertOk(replay(market, trades, { end: '2024-01-03' }));
    assert.equal(result.valueSgd, '2400.00');
    const r = result.annualReturn;
    const npv = -1000 * (1 + r) ** 2 - 1000 * (1 + r) ** 1 + 2400;
    assert.ok(Math.abs(npv) < 1e-6, String(npv));
  });

  it('derives the displayed differences from rounded figures', () => {
    const market = sgdMarket([['2024-01-02', '1.005'], ['2024-01-03', '1.015']]);
    const result = assertOk(replay(market, [buy('2024-01-02', { shares: '1' }, 'S')], { end: '2024-01-03' }));
    assert.equal(result.investedSgd, '1.00');
    assert.equal(result.valueSgd, '1.02');
    assert.equal(result.gainSgd, '0.02');
    assert.equal(result.holdings[0].gainSgd, '0.02');
  });

  it('has the documented shape', () => {
    const market = sgdMarket([['2024-01-02', '10']]);
    const result = assertOk(replay(market, [buy('2024-01-02', { shares: '1' }, 'S')], { end: '2024-01-02' }));
    assert.deepEqual(Object.keys(result), [
      'ok', 'start', 'end', 'buys', 'investedSgd', 'valueSgd', 'gainSgd', 'totalReturn', 'annualReturn', 'maxDrawdown',
      'dividends', 'realisedGainSgd', 'unrealisedGainSgd', 'cashSgd', 'cashByCurrency', 'holdings', 'series', 'notes',
    ]);
  });
});
