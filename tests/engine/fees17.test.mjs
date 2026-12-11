import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { catalog } from '../../frontend/app/data.js';
import { entriesFromCsv, entriesToCsv } from '../../frontend/app/csv-io.js';
import { checkEntry } from '../../frontend/app/entry.js';
import { replay } from '../../frontend/engine/index.js';
import { assertOk, buildMarket } from './support.mjs';

catalog.bySymbol.set('USAETF', { symbol: 'USAETF', name: 'USAETF', currency: 'USD' });
catalog.bySymbol.set('SGREIT', { symbol: 'SGREIT', name: 'SGREIT', currency: 'SGD' });

const fixture = JSON.parse(readFileSync(new URL('../fixtures/legacy-ledger.json', import.meta.url), 'utf8'));

function fixtureMarket() {
  return buildMarket({
    securities: fixture.securities.map((s) => ({
      symbol: s.symbol,
      currency: s.currency,
      prices: fixture.prices[s.symbol],
    })),
    fx: { USD: fixture.fx_usd_to_sgd },
  });
}

const FEE_TRADES = [
  { type: 'cash_deposit', date: '2024-01-15', currency: 'USD', cashAmount: '10000' },
  { type: 'buy', side: 'buy', date: '2024-01-15', symbol: 'USAETF', currency: 'USD', shares: '50', price: '100', fees: '5' },
  { type: 'cash_deposit', date: '2024-02-15', currency: 'SGD', cashAmount: '5000' },
  { type: 'buy', side: 'buy', date: '2024-02-15', symbol: 'SGREIT', currency: 'SGD', shares: '1000', price: '3.20', fees: '5' },
  { type: 'dividend', date: '2024-04-10', symbol: 'SGREIT', currency: 'SGD', cashAmount: '55', fees: '5' },
  { type: 'sell', side: 'sell', date: '2024-05-20', symbol: 'USAETF', currency: 'USD', shares: '10', price: '105', fees: '4' },
  { type: 'cash_withdrawal', date: '2024-06-10', currency: 'SGD', cashAmount: '1000' },
];

const OPTIONS = { end: fixture.end, reinvestDividends: false, applyWithholding: false };

function withoutId(entry) {
  const rest = { ...entry };
  delete rest.id;
  return rest;
}

describe('explicit fees', () => {
  it('survive a CSV round trip on buys, sells, dividends and gross buys', () => {
    const raws = [
      { type: 'buy', date: '2024-01-15', symbol: 'USAETF', currency: 'USD', shares: '50', price: '100', fees: '5.25' },
      { type: 'sell', date: '2024-05-20', symbol: 'USAETF', currency: 'USD', shares: '10', price: '105', fees: '4' },
      { type: 'dividend', date: '2024-04-10', symbol: 'SGREIT', currency: 'SGD', cashAmount: '55', fees: '5' },
      { type: 'buy', date: '2024-01-16', symbol: 'USAETF', currency: 'USD', shares: '3', cashAmount: '100', fees: '1' },
      { type: 'cash_deposit', date: '2024-01-15', currency: 'USD', cashAmount: '10000' },
    ];
    const entries = raws.map((raw) => {
      const { entry, errors } = checkEntry(raw);
      assert.equal(errors, undefined);
      return entry;
    });
    const { entries: back, errors } = entriesFromCsv(entriesToCsv(entries));
    assert.deepEqual(errors, []);
    assert.deepEqual(back.map(withoutId), entries.map(withoutId));
  });

  it('affect cost, cash and dividends exactly as the hand totals say', () => {
    const result = assertOk(replay(fixtureMarket(), FEE_TRADES, OPTIONS));
    assert.equal(result.investedSgd, '17400.00');
    assert.equal(result.valueSgd, '18448.35');
    assert.equal(result.gainSgd, '1048.35');
    assert.deepEqual(result.cashByCurrency, { SGD: '845.00', USD: '6041.00' });
    assert.equal(result.cashSgd, '9000.35');
    assert.equal(result.realisedGainSgd, '60.30');
    assert.equal(result.unrealisedGainSgd, '877.64');
    assert.deepEqual(result.dividends, { grossSgd: '55.00', taxSgd: '0.00', netSgd: '50.00' });
  });

  it('buy fees raise trade-funded invested by fees at trade-date FX', () => {
    const market = fixtureMarket();
    const noFees = assertOk(replay(market, [
      { type: 'buy', date: '2024-01-15', symbol: 'USAETF', shares: '50', price: '100' },
    ], OPTIONS));
    const withFees = assertOk(replay(market, [
      { type: 'buy', date: '2024-01-15', symbol: 'USAETF', shares: '50', price: '100', fees: '5' },
    ], OPTIONS));
    assert.equal(noFees.investedSgd, '6700.00');
    assert.equal(withFees.investedSgd, '6706.70');
    assert.equal(withFees.holdings[0].costSgd, '6706.70');
  });
});
