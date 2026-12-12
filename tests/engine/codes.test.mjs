import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FAILURE_CODES, NOTE_CODES, parseMarket, parseSecurity, replay, simulate } from '../../frontend/engine/index.js';
import { assertFailure, assertOk, buildMarket, buy, noteCodes, sell, usdMarket } from './support.mjs';

const END = { end: '2024-01-08' };

describe('failure codes', () => {
  it('publishes exactly the documented codes', () => {
    assert.deepEqual([...FAILURE_CODES].sort(), [
      'insufficient_shares', 'invalid_data', 'invalid_input', 'no_fx_data', 'no_price_data', 'unknown_symbol',
    ]);
    assert.deepEqual([...NOTE_CODES].sort(), [
      'dividend_double_count', 'end_adjusted', 'fx_stale', 'start_adjusted', 'trade_after_end',
    ]);
  });

  it('unknown_symbol', () => {
    assertFailure(replay(usdMarket(), [buy('2024-01-02', { shares: '1' }, 'NOPE')], END), 'unknown_symbol', {
      symbol: 'NOPE',
    });
  });

  it('no_price_data for a security without prices', () => {
    const market = buildMarket({ securities: [{ symbol: 'EMPTY', prices: [] }] });
    assertFailure(replay(market, [buy('2024-01-02', { shares: '1' }, 'EMPTY')], END), 'no_price_data', {
      symbol: 'EMPTY',
    });
  });

  it('no_fx_data when the currency has no series', () => {
    const market = buildMarket({ securities: [{ symbol: 'GB.L', currency: 'GBP', prices: [['2024-01-02', '5']] }] });
    assertFailure(replay(market, [buy('2024-01-02', { shares: '1' }, 'GB.L')], END), 'no_fx_data', {
      symbol: 'GB.L', date: '2024-01-02',
    });
  });

  it('insufficient_shares on a first sell', () => {
    assertFailure(replay(usdMarket(), [sell('2024-01-02', { shares: '1' })], END), 'insufficient_shares');
  });

  it('invalid_input for malformed options and trades', () => {
    const bad = [
      [[buy('2024-01-02', { shares: '1' })], undefined],
      [[buy('2024-01-02', { shares: '1' })], { end: '2024-02-30' }],
      [[buy('2024-01-02', { shares: '1' })], { end: '2024-01-08', reinvestDividends: 'yes' }],
      [[], END],
      ['not an array', END],
      [[null], END],
      [[{ date: '2024-01-02', side: 'buy', shares: '1' }], END],
      [[buy('2024/01/02', { shares: '1' })], END],
      [[{ date: '2024-01-02', symbol: 'AAA', side: 'hold', shares: '1' }], END],
      [[buy('2024-01-02', {})], END],
      [[buy('2024-01-02', { amountSgd: '0' })], END],
      [[buy('2024-01-02', { amountSgd: '-5' })], END],
      [[buy('2024-01-02', { amountSgd: '1e3' })], END],
      [[buy('2024-01-02', { amountSgd: 100 })], END],
      [[buy('2024-01-02', { amountSgd: '100', fees: '1' })], END],
      [[buy('2024-01-02', { shares: '0' })], END],
      [[buy('2024-01-02', { shares: '1', price: '0' })], END],
      [[sell('2024-01-02', { amountSgd: '100' })], END],
    ];
    for (const [trades, options] of bad) assertFailure(replay(usdMarket(), trades, options), 'invalid_input');
  });

  it('reports invalid_input before unknown_symbol in ledger order', () => {
    const trades = [buy('2024-01-02', { shares: '1' }, 'NOPE'), buy('2024-01-02', { shares: '0' })];
    assertFailure(replay(usdMarket(), trades, END), 'unknown_symbol');
    assertFailure(replay(usdMarket(), trades.reverse(), END), 'invalid_input');
  });

  it('invalid_data for malformed files', () => {
    const universe = [{ symbol: 'AAA', currency: 'USD', withholding: '0' }];
    const parse = (prices, events, fx) =>
      parseMarket({ universe, prices: { AAA: prices }, events: { AAA: events }, fx });
    const ok = 'date,close\n2024-01-02,10\n2024-01-03,11\n';
    assert.equal(parse(ok).ok, true);
    assert.equal(parse('date,close\n2024-01-02,10').ok, true);
    for (const result of [
      parse('close,date\n2024-01-02,10\n'),
      parse('date,close\n2024-01-03,10\n2024-01-02,11\n'),
      parse('date,close\n2024-01-02,10\n2024-01-02,11\n'),
      parse('date,close\n2024-01-02,0\n'),
      parse('date,close\n2024-01-02,1e2\n'),
      parse('date,close\n2024-01-32,10\n'),
      parse('date,close\n2024-01-02,10,1\n'),
      parse(ok, 'date,type,value\n2024-01-02,dividend,1\n2024-01-02,split,2\n'),
      parse(ok, 'date,type,value\n2024-01-02,merger,1\n'),
      parse(ok, 'date,type,value\n2024-01-03,split,2\n2024-01-02,split,2\n'),
      parse(ok, undefined, { USD: 'date,rate\n2024-01-02,-1\n' }),
      parseMarket({ universe: [{ symbol: 'aaa', currency: 'USD', withholding: '0' }], prices: { aaa: ok } }),
      parseMarket({ universe: [{ symbol: 'AAA', currency: 'USD', withholding: '1.5' }], prices: { AAA: ok } }),
      parseMarket({ universe: {} }),
      parseMarket(),
    ]) {
      assertFailure(result, 'invalid_data');
    }
  });

  it('invalid_data for a security with missing or out-of-range withholding', () => {
    const prices = 'date,close\n2024-01-02,10\n';
    const events = 'date,type,value\n';
    for (const withholding of [undefined, 'abc', '2', '-0.3', '1e-1', 0.3]) {
      assertFailure(
        parseSecurity({ symbol: 'AAA', currency: 'USD', withholding }, prices, events),
        'invalid_data',
        { symbol: 'AAA' },
      );
    }
    assert.equal(parseSecurity({ symbol: 'AAA', currency: 'USD', withholding: '0.30' }, prices, events).ok, true);
    assert.equal(parseSecurity({ symbol: 'AAA', currency: 'USD', withholding: '1' }, prices, events).ok, true);
  });

  it('isin is optional but must have valid shape and check digit when present', () => {
    const prices = 'date,close\n2024-01-02,10\n';
    const events = 'date,type,value\n';
    const base = { symbol: 'AAA', currency: 'USD', withholding: '0' };
    assert.equal(parseSecurity(base, prices, events).ok, true);
    assert.equal(parseSecurity({ ...base, isin: null }, prices, events).ok, true);
    assert.equal(parseSecurity({ ...base, isin: 'US46090E1038' }, prices, events).ok, true);
    for (const isin of ['US46090E1039', 'us46090e1038', 'US123', '-', 123]) {
      assertFailure(parseSecurity({ ...base, isin }, prices, events), 'invalid_data', { symbol: 'AAA' });
    }
  });
});

describe('note codes', () => {
  it('end_adjusted, trade_after_end and fx_stale carry their context and sort by date', () => {
    const market = usdMarket({ fx: [['2024-01-01', '1.30']] });
    const trades = [buy('2024-01-06', { shares: '1' }), buy('2024-01-02', { shares: '1' })];
    const result = assertOk(replay(market, trades, { end: '2024-01-06' }));
    assert.deepEqual(noteCodes(result), [
      ['end_adjusted', null, '2024-01-05'],
      ['trade_after_end', 'AAA', '2024-01-06'],
    ]);
    const older = usdMarket({ fx: [['2023-12-29', '1.30']] });
    const stale = assertOk(replay(older, trades, { end: '2024-01-12' }));
    assert.deepEqual(noteCodes(stale), [
      ['end_adjusted', null, '2024-01-08'],
      ['fx_stale', 'USD', '2024-01-08'],
    ]);
  });

  it('lists a repeated note once', () => {
    const late = [buy('2024-01-09', { shares: '1' }), buy('2024-01-09', { shares: '2' })];
    const trades = [buy('2024-01-02', { shares: '1' }), ...late];
    assert.equal(assertOk(replay(usdMarket(), trades, END)).notes.length, 1);
  });

  it('start_adjusted moves a plan to the first priced day', () => {
    const plan = { symbol: 'AAA', start: '2023-12-01', end: '2024-01-08', initialSgd: '1300' };
    const result = assertOk(simulate(usdMarket(), plan));
    assert.deepEqual(noteCodes(result), [['start_adjusted', 'AAA', '2024-01-02']]);
    assert.equal(result.start, '2024-01-02');
  });
});
