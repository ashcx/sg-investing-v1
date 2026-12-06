import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { replay } from '../../frontend/engine/index.js';
import { assertFailure, assertOk, buildMarket, buy, noteCodes, sell, usdMarket } from './support.mjs';

const END = { end: '2024-01-08' };

describe('rule 1: trading days', () => {
  it('executes a trade dated on a non-trading day on the next trading day', () => {
    const result = assertOk(replay(usdMarket(), [buy('2024-01-04', { amountSgd: '1540' })], END));
    assert.equal(result.start, '2024-01-05');
    assert.equal(result.holdings[0].shares, '100.000000');
    assert.equal(result.valueSgd, '2025.00');
  });

  it('drops a trade that resolves past the valuation date with trade_after_end', () => {
    const trades = [buy('2024-01-02', { shares: '1' }), buy('2024-01-09', { shares: '1' })];
    const result = assertOk(replay(usdMarket(), trades, END));
    assert.deepEqual(noteCodes(result), [['trade_after_end', 'AAA', '2024-01-09']]);
    assert.equal(result.investedSgd, '13.00');
    assert.equal(result.buys, 1);
  });

  it('fails with no_price_data when every trade is dropped', () => {
    assertFailure(replay(usdMarket(), [buy('2024-01-06', { shares: '1' })], { end: '2024-01-05' }), 'no_price_data');
  });

  it('runs same-day trades by their own date, then ledger order', () => {
    const trades = [sell('2024-01-05', { shares: '5' }), buy('2024-01-04', { shares: '5' })];
    const result = assertOk(replay(usdMarket(), trades, END));
    assert.equal(result.holdings.length, 0);
    assert.equal(result.buys, 1);
    assert.equal(result.cashSgd, '74.25');
  });
});

describe('rule 2: FX', () => {
  it('uses the latest rate on or before the trade day', () => {
    const result = assertOk(replay(usdMarket(), [buy('2024-01-02', { shares: '10' })], { end: '2024-01-02' }));
    assert.equal(result.investedSgd, '130.00');
  });

  it('fails with no_fx_data when no rate precedes the trade', () => {
    const market = usdMarket({ fx: [['2024-01-03', '1.40']] });
    assertFailure(replay(market, [buy('2024-01-02', { shares: '1' })], END), 'no_fx_data', {
      symbol: 'AAA', date: '2024-01-02',
    });
  });

  it('notes fx_stale once, on the first day a rate older than 7 days is used', () => {
    const market = buildMarket({
      securities: [{ symbol: 'AAA', prices: [['2024-01-08', '10'], ['2024-01-09', '10'], ['2024-01-10', '10']] }],
      fx: { USD: [['2024-01-01', '1.30'], ['2024-01-10', '1.35']] },
    });
    const fresh = assertOk(replay(market, [buy('2024-01-08', { shares: '1' })], { end: '2024-01-08' }));
    assert.deepEqual(fresh.notes, []);
    const stale = assertOk(replay(market, [buy('2024-01-08', { shares: '1' })], { end: '2024-01-10' }));
    assert.deepEqual(noteCodes(stale), [['fx_stale', 'USD', '2024-01-09']]);
    assert.equal(stale.valueSgd, '13.50');
  });

  it('values SGD securities at exactly 1 without an FX file', () => {
    const market = buildMarket({ securities: [{ symbol: 'D05.SI', currency: 'SGD', prices: [['2024-01-02', '35.5']] }] });
    const result = assertOk(replay(market, [buy('2024-01-02', { shares: '2' }, 'D05.SI')], { end: '2024-01-02' }));
    assert.equal(result.valueSgd, '71.00');
  });
});

describe('rule 3: daily order', () => {
  it('applies a split, then the dividend, then the day\'s trades', () => {
    const market = usdMarket({ events: [['2024-01-05', 'split', '2'], ['2024-01-05', 'dividend', '0.5']] });
    const trades = [buy('2024-01-02', { shares: '100' }), buy('2024-01-05', { shares: '10' })];
    const result = assertOk(replay(market, trades, { ...END, reinvestDividends: false, applyWithholding: false }));
    assert.equal(result.holdings[0].shares, '210.000000');
    assert.equal(result.dividends.grossSgd, '140.00');
    assert.equal(result.cashSgd, '135.00');
  });

  it('applies an event dated on a non-trading day on the next trading day', () => {
    const market = usdMarket({ events: [['2024-01-04', 'dividend', '1']] });
    const result = assertOk(replay(market, [buy('2024-01-02', { shares: '10' })], { ...END, applyWithholding: false }));
    assert.equal(result.dividends.grossSgd, '14.00');
  });

  it('ignores events while no shares are held', () => {
    const market = usdMarket({ events: [['2024-01-02', 'dividend', '1'], ['2024-01-03', 'split', '3']] });
    const result = assertOk(replay(market, [buy('2024-01-05', { shares: '10' })], END));
    assert.equal(result.dividends.grossSgd, '0.00');
    assert.equal(result.holdings[0].shares, '10.000000');
  });
});

describe('rule 4: dividends', () => {
  const market = usdMarket({ events: [['2024-01-05', 'dividend', '0.5']] });
  const trades = [buy('2024-01-02', { shares: '100' })];

  it('withholds tax and reinvests the net at the close', () => {
    const result = assertOk(replay(market, trades, END));
    assert.deepEqual(result.dividends, { grossSgd: '70.00', taxSgd: '21.00', netSgd: '49.00' });
    assert.equal(result.holdings[0].shares, '103.181818');
    assert.equal(result.valueSgd, '2089.43');
    assert.equal(result.holdings[0].costSgd, '1300.00');
    assert.equal(result.investedSgd, '1300.00');
  });

  it('keeps the net as native cash when not reinvesting', () => {
    const result = assertOk(replay(market, trades, { ...END, reinvestDividends: false }));
    assert.equal(result.cashSgd, '47.25');
    assert.equal(result.valueSgd, '2072.25');
  });

  it('skips the tax when applyWithholding is false', () => {
    const result = assertOk(replay(market, trades, { ...END, applyWithholding: false }));
    assert.deepEqual(result.dividends, { grossSgd: '70.00', taxSgd: '0.00', netSgd: '70.00' });
  });
});

describe('rule 5: buys', () => {
  it('invests exactly amountSgd and buys amountSgd / FX / close shares', () => {
    const result = assertOk(replay(usdMarket(), [buy('2024-01-03', { amountSgd: '1000' })], { end: '2024-01-03' }));
    assert.equal(result.investedSgd, '1000.00');
    assert.equal(result.holdings[0].shares, '59.523810');
    assert.equal(result.valueSgd, '1000.00');
  });

  it('costs shares x price + fees at the day\'s rate', () => {
    const trade = buy('2024-01-03', { shares: '10', price: '11.5', fees: '2' });
    const result = assertOk(replay(usdMarket(), [trade], { end: '2024-01-03' }));
    assert.equal(result.investedSgd, '163.80');
    assert.equal(result.holdings[0].costSgd, '163.80');
    assert.equal(result.valueSgd, '168.00');
  });
});

describe('rule 6: sells', () => {
  const bought = [buy('2024-01-02', { shares: '100' }), buy('2024-01-03', { shares: '100' })];

  it('moves proceeds to cash, removes average cost and realises the gain', () => {
    const trades = [...bought, sell('2024-01-05', { shares: '50', fees: '5' })];
    const result = assertOk(replay(usdMarket(), trades, END));
    assert.equal(result.realisedGainSgd, '18.00');
    assert.equal(result.cashSgd, '735.75');
    assert.equal(result.valueSgd, '3773.25');
    assert.equal(result.investedSgd, '2980.00');
    assert.equal(result.gainSgd, '793.25');
    assert.deepEqual(result.holdings, [{
      symbol: 'AAA', shares: '150.000000', close: '15', valueSgd: '3037.50', costSgd: '2235.00', gainSgd: '802.50',
    }]);
  });

  it('removes the whole cost basis when the sale empties the position', () => {
    const trades = [...bought, sell('2024-01-05', { shares: '200', price: '14.9' })];
    const result = assertOk(replay(usdMarket(), trades, END));
    assert.deepEqual(result.holdings, []);
    assert.equal(result.realisedGainSgd, '1192.00');
  });

  it('fails with insufficient_shares when selling more than held', () => {
    const trades = [...bought, sell('2024-01-05', { shares: '200.000001' })];
    assertFailure(replay(usdMarket(), trades, END), 'insufficient_shares', { symbol: 'AAA', date: '2024-01-05' });
  });
});

describe('rule 7: valuation', () => {
  it('values on the last trading day on or before the end and notes end_adjusted', () => {
    const result = assertOk(replay(usdMarket(), [buy('2024-01-02', { shares: '1' })], { end: '2024-01-07' }));
    assert.equal(result.end, '2024-01-05');
    assert.deepEqual(noteCodes(result), [['end_adjusted', null, '2024-01-05']]);
    assert.deepEqual(result.series.map((p) => [p.date, p.valueSgd, p.investedSgd]), [
      ['2024-01-02', '13.00', '13.00'], ['2024-01-03', '16.80', '13.00'], ['2024-01-05', '15.40', '13.00'],
    ]);
  });
});

describe('rule 8: multiple securities', () => {
  it('values the union calendar, carrying each last close forward', () => {
    const market = buildMarket({
      securities: [
        { symbol: 'AAA', prices: [['2024-01-02', '10'], ['2024-01-03', '12'], ['2024-01-05', '11']] },
        { symbol: 'S1.SI', currency: 'SGD', prices: [['2024-01-02', '2'], ['2024-01-04', '3']] },
      ],
      fx: { USD: [['2024-01-01', '1.5']] },
    });
    const trades = [buy('2024-01-02', { shares: '1' }), buy('2024-01-02', { shares: '10' }, 'S1.SI')];
    const result = assertOk(replay(market, trades, { end: '2024-01-05' }));
    assert.deepEqual(result.series.map((p) => [p.date, p.valueSgd]), [
      ['2024-01-02', '35.00'], ['2024-01-03', '38.00'], ['2024-01-04', '48.00'], ['2024-01-05', '46.50'],
    ]);
    assert.deepEqual(result.holdings.map((h) => [h.symbol, h.close]), [['AAA', '11'], ['S1.SI', '3']]);
  });
});

describe('rule 9: arithmetic', () => {
  const sgd = (close) => buildMarket({ securities: [{ symbol: 'S', currency: 'SGD', prices: [['2024-01-02', close]] }] });

  it('rounds half to even', () => {
    const result = assertOk(replay(sgd('1.005'), [buy('2024-01-02', { shares: '1' }, 'S')], { end: '2024-01-02' }));
    assert.equal(result.valueSgd, '1.00');
    const odd = assertOk(replay(sgd('1.015'), [buy('2024-01-02', { shares: '1' }, 'S')], { end: '2024-01-02' }));
    assert.equal(odd.valueSgd, '1.02');
  });

  it('keeps 28 significant digits and prints a rounded zero without a sign', () => {
    const result = assertOk(replay(sgd('3'), [buy('2024-01-02', { amountSgd: '1' }, 'S')], { end: '2024-01-02' }));
    assert.equal(result.holdings[0].shares, '0.333333');
    assert.equal(result.valueSgd, '1.00');
    assert.equal(result.totalReturn, '0.000000');
  });
});
