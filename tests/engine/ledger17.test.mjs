import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { catalog } from '../../frontend/app/data.js';
import { entriesFromCsv, entriesToCsv } from '../../frontend/app/csv-io.js';
import { checkEntry } from '../../frontend/app/entry.js';
import { describeFailure, describeNotes } from '../../frontend/app/messages.js';
import { replay } from '../../frontend/engine/index.js';
import { assertFailure, assertOk, buildMarket, usdMarket } from './support.mjs';

const fixture = JSON.parse(readFileSync(new URL('../fixtures/legacy-ledger.json', import.meta.url), 'utf8'));
const OPTIONS = { end: fixture.end, reinvestDividends: false, applyWithholding: false };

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

describe('sprint 17 legacy-style sequence', () => {
  it('replays buy, dividend, deposits, partial sell and withdrawal to the hand totals', () => {
    const result = assertOk(replay(fixtureMarket(), fixture.expected_trades, OPTIONS));
    for (const [key, value] of Object.entries(fixture.expected)) {
      if (key.startsWith('legacy_')) continue;
      assert.deepEqual(result[key], value, key);
    }
    assert.equal(result.buys, 2);
    assert.deepEqual(result.holdings.map((h) => [h.symbol, h.shares]), [['SGREIT', '1000.000000'], ['USAETF', '40.000000']]);
  });

  it('replays a cash-only ledger with negative currency cash', () => {
    const result = assertOk(replay(fixtureMarket(), fixture.cash_only.expected_trades, OPTIONS));
    for (const [key, value] of Object.entries(fixture.cash_only.expected)) {
      assert.deepEqual(result[key], value, key);
    }
    assert.deepEqual(result.holdings, []);
  });

  it('keeps side-only buy/sell ledgers identical to type-ful ones', () => {
    const market = usdMarket();
    const legacy = [
      { date: '2024-01-02', symbol: 'AAA', side: 'buy', shares: '100' },
      { date: '2024-01-05', symbol: 'AAA', side: 'sell', shares: '50', fees: '5' },
    ];
    const typed = legacy.map((t) => ({ ...t, type: t.side }));
    const a = assertOk(replay(market, legacy, { end: '2024-01-08' }));
    const b = assertOk(replay(market, typed, { end: '2024-01-08' }));
    assert.deepEqual({ ...a, annualReturn: null }, { ...b, annualReturn: null });
    assert.equal(a.investedSgd, '1300.00');
    assert.equal(a.cashSgd, '735.75');
  });

  it('keeps gross cashAmount exact on a buy and sell where price division would not terminate', () => {
    const market = usdMarket();
    const trades = [
      { type: 'cash_deposit', date: '2024-01-02', currency: 'USD', cashAmount: '200' },
      { type: 'buy', side: 'buy', date: '2024-01-02', symbol: 'AAA', currency: 'USD', shares: '3', cashAmount: '100', fees: '1' },
      { type: 'sell', side: 'sell', date: '2024-01-05', symbol: 'AAA', currency: 'USD', shares: '1', cashAmount: '40', fees: '2' },
    ];
    const result = assertOk(replay(market, trades, { end: '2024-01-08' }));
    assert.equal(result.investedSgd, '260.00');
    assert.deepEqual(result.cashByCurrency, { USD: '137.00' });
    assert.equal(result.cashSgd, '184.95');
    assert.equal(result.valueSgd, '225.45');
    assert.equal(result.realisedGainSgd, '9.43');
    assert.equal(result.holdings[0].costSgd, '87.53');
  });

  it('ignores cash rows dated after the end when choosing the funding mode', () => {
    const market = buildMarket({
      securities: [{ symbol: 'AAA', currency: 'USD', withholding: '0', prices: [['2024-01-02', '10'], ['2025-01-02', '15']] }],
      fx: { USD: [['2024-01-01', '1.30'], ['2025-01-01', '1.35']] },
    });
    const buyOnly = { type: 'buy', side: 'buy', date: '2024-01-02', symbol: 'AAA', shares: '100' };
    const opts = { end: '2025-01-02', reinvestDividends: false, applyWithholding: false };
    const base = assertOk(replay(market, [buyOnly], opts));

    for (const cash of [
      { type: 'cash_deposit', date: '2025-01-03', currency: 'USD', cashAmount: '1' },
      { type: 'cash_withdrawal', date: '2025-06-03', currency: 'USD', cashAmount: '1' },
    ]) {
      const withFuture = assertOk(replay(market, [buyOnly, cash], opts));
      assert.equal(withFuture.investedSgd, base.investedSgd);
      assert.equal(withFuture.valueSgd, base.valueSgd);
      assert.deepEqual(withFuture.cashByCurrency, base.cashByCurrency);
      assert.ok(withFuture.notes.some((n) => n.code === 'trade_after_end'));
    }
  });

  it('flags a hand-added dividend that the price data also pays automatically', () => {
    const prices = [['2024-01-02', '10'], ['2024-01-03', '12'], ['2024-01-05', '11'], ['2024-01-08', '15']];
    const fx = { USD: [['2024-01-01', '1.30'], ['2024-01-08', '1.35']] };
    const withEvent = buildMarket({
      securities: [{ symbol: 'AAA', currency: 'USD', withholding: '0.30', prices, events: [['2024-01-03', 'dividend', '1.00']] }],
      fx,
    });
    const withoutEvent = buildMarket({
      securities: [{ symbol: 'AAA', currency: 'USD', withholding: '0.30', prices, events: [] }],
      fx,
    });
    const trades = [
      { type: 'cash_deposit', date: '2024-01-02', currency: 'USD', cashAmount: '2000' },
      { type: 'buy', side: 'buy', date: '2024-01-02', symbol: 'AAA', shares: '100' },
      { type: 'dividend', date: '2024-01-03', symbol: 'AAA', currency: 'USD', cashAmount: '100' },
    ];
    const opts = { end: '2024-01-08', reinvestDividends: false, applyWithholding: false };
    const both = assertOk(replay(withEvent, trades, opts));
    const flagged = both.notes.filter((n) => n.code === 'dividend_double_count');
    assert.equal(flagged.length, 1);
    assert.equal(flagged[0].symbol, 'AAA');
    assert.equal(flagged[0].date, '2024-01-03');

    const manualOnly = assertOk(replay(withoutEvent, trades, opts));
    assert.equal(manualOnly.notes.some((n) => n.code === 'dividend_double_count'), false);
    const autoOnly = assertOk(replay(withEvent, trades.slice(0, 2), opts));
    assert.equal(autoOnly.notes.some((n) => n.code === 'dividend_double_count'), false);
  });

  it('rejects decimal inputs with more than 28 significant digits', () => {
    const market = usdMarket();
    const huge = '9'.repeat(60);
    assertFailure(replay(market, [{ type: 'buy', side: 'buy', date: '2024-01-02', symbol: 'AAA', shares: huge }], { end: '2024-01-08' }), 'invalid_input');
    assertFailure(replay(market, [{ type: 'buy', side: 'buy', date: '2024-01-02', symbol: 'AAA', shares: '10', price: '9'.repeat(100) }], { end: '2024-01-08' }), 'invalid_input');
    assertFailure(replay(market, [{ type: 'buy', side: 'buy', date: '2024-01-02', symbol: 'AAA', shares: '10', fees: '9'.repeat(40) }], { end: '2024-01-08' }), 'invalid_input');

    const exact = assertOk(replay(market, [{ type: 'buy', side: 'buy', date: '2024-01-02', symbol: 'AAA', shares: '1234567890123456789012345678' }], { end: '2024-01-08' }));
    assert.match(exact.valueSgd, /^\d+\.\d\d$/);

    const entry = checkEntry({ type: 'buy', date: '2024-01-02', symbol: 'AAA', shares: huge, price: '10', fees: '1'.repeat(29) });
    assert.equal(entry.entry, undefined);
    assert.match(entry.errors.shares, /above zero/);
    assert.match(entry.errors.fees, /fees/);
  });

  it('rejects cross-type field mixes and currency mismatches', () => {
    const market = fixtureMarket();
    const bad = [
      { type: 'dividend', date: '2024-04-10', symbol: 'SGREIT', cashAmount: '55', shares: '10' },
      { type: 'cash_deposit', date: '2024-01-15', symbol: 'SGREIT', currency: 'SGD', cashAmount: '5' },
      { type: 'cash_deposit', date: '2024-01-15', cashAmount: '5' },
      { type: 'buy', date: '2024-01-15', symbol: 'USAETF', currency: 'SGD', shares: '1' },
      { type: 'sell', date: '2024-01-15', symbol: 'USAETF', shares: '1', cashAmount: '100', price: '100' },
      { type: 'dividend', date: '2024-04-10', symbol: 'SGREIT', cashAmount: '55', fees: '60' },
    ];
    for (const trade of bad) {
      assertFailure(replay(market, [trade], OPTIONS), 'invalid_input');
    }
  });
});

describe('sprint 17 entry and csv', () => {
  catalog.bySymbol.set('AAA', { symbol: 'AAA', name: 'AAA', currency: 'USD' });

  it('accepts pre-Sprint-17 stored buy/sell rows and gains a type', () => {
    const stored = { id: 'old-1', side: 'buy', symbol: 'AAA', date: '2024-01-02', shares: '10', price: '', fees: '' };
    const { entry, errors } = checkEntry(stored);
    assert.equal(errors, undefined);
    assert.equal(entry.type, 'buy');
    assert.equal(entry.side, 'buy');
    assert.equal(entry.id, 'old-1');
  });

  it('accepts a gross cashAmount buy entry for migrated non-terminating prices', () => {
    const { entry, errors } = checkEntry({ type: 'buy', date: '2024-01-02', symbol: 'AAA', currency: 'USD', shares: '3', cashAmount: '100', fees: '1' });
    assert.equal(errors, undefined);
    assert.equal(entry.cashAmount, '100');
    assert.equal(entry.shares, '3');
    assert.equal('price' in entry, false);
  });

  it('accepts a symbol-less cash deposit', () => {
    const { entry } = checkEntry({ type: 'cash_deposit', date: '2024-01-08', currency: 'sgd', cashAmount: '500' });
    assert.equal(entry.type, 'cash_deposit');
    assert.equal(entry.currency, 'SGD');
    assert.equal('symbol' in entry, false);
  });

  it('rejects a stated currency that is not the investment currency, in form and csv alike', () => {
    for (const raw of [
      { type: 'buy', date: '2024-01-02', symbol: 'AAA', currency: 'SGD', shares: '10', price: '10' },
      { type: 'sell', date: '2024-01-02', symbol: 'AAA', currency: 'SGD', shares: '10', price: '10' },
      { type: 'buy', date: '2024-01-02', symbol: 'AAA', currency: 'SGD', shares: '3', cashAmount: '100' },
      { type: 'dividend', date: '2024-01-02', symbol: 'AAA', currency: 'JPY', cashAmount: '50' },
    ]) {
      const { entry, errors } = checkEntry(raw);
      assert.equal(entry, undefined);
      assert.match(errors.currency, /USD/);
    }
    const matching = checkEntry({ type: 'buy', date: '2024-01-02', symbol: 'AAA', currency: 'USD', shares: '10', price: '10' });
    assert.equal(matching.errors, undefined);
    const unstated = checkEntry({ type: 'buy', date: '2024-01-02', symbol: 'AAA', shares: '10', price: '10' });
    assert.equal(unstated.errors, undefined);

    const { entries, errors } = entriesFromCsv([
      'date,type,side,symbol,currency,shares,price,fees,cashAmount,amountSgd',
      '2024-01-02,buy,buy,AAA,SGD,10,10,1,,',
      '2024-01-02,dividend,,AAA,JPY,,,2,50,',
    ].join('\n'));
    assert.deepEqual(entries, []);
    assert.deepEqual(errors.map((e) => e.split(':')[0]), ['Line 2', 'Line 3']);
    assert.match(errors[0], /USD/);
  });

  it('reports every damaged import line and keeps the valid rows', () => {
    const text = readFileSync(new URL('../fixtures/damaged-import.csv', import.meta.url), 'utf8');
    const { entries, errors } = entriesFromCsv(text);
    assert.equal(entries.length, 2);
    assert.deepEqual(errors.map((e) => e.split(':')[0]), ['Line 3', 'Line 4', 'Line 5', 'Line 6', 'Line 7', 'Line 8']);
    assert.match(entriesToCsv(entries), /^date,type,side,symbol,currency,shares,price,fees,cashAmount,amountSgd\n/);
  });

  it('names the failing currency in a missing-rate failure, never undefined', () => {
    const cash = describeFailure({ ok: false, code: 'no_fx_data', currency: 'GBP', date: '2023-03-01' });
    assert.match(cash.text, /GBP/);
    assert.doesNotMatch(cash.text, /undefined/);
    const trade = describeFailure({ ok: false, code: 'no_fx_data', symbol: 'AAA', date: '2023-03-01' });
    assert.doesNotMatch(trade.text, /undefined/);
    const [double] = describeNotes({ notes: [{ code: 'dividend_double_count', symbol: 'AAA', date: '2024-01-03' }] });
    assert.match(double.text, /counted twice/);
  });

  it('rejects duplicate and unknown columns, naming the column', () => {
    const dup = entriesFromCsv('date,type,symbol,shares,shares\n2024-01-02,buy,AAA,10,999\n');
    assert.deepEqual(dup.entries, []);
    assert.match(dup.errors[0], /repeats the shares column/);

    const unknown = entriesFromCsv('date,type,symbol,shares,bogus\n2024-01-02,buy,AAA,10,x\n');
    assert.deepEqual(unknown.entries, []);
    assert.match(unknown.errors[0], /bogus/);
  });

  it('flags rows whose cells do not match the header count', () => {
    const header = 'date,type,side,symbol,currency,shares,price,fees,cashAmount,amountSgd';
    const tooMany = entriesFromCsv(`${header}\n2024-01-02,buy,buy,AAA,USD,10,10,1,,,EXTRA\n`);
    assert.deepEqual(tooMany.entries, []);
    assert.deepEqual(tooMany.errors.map((e) => e.split(':')[0]), ['Line 2']);

    const tooFew = entriesFromCsv(`${header}\n2024-01-02,buy,buy,AAA,USD,10\n`);
    assert.deepEqual(tooFew.entries, []);
    assert.match(tooFew.errors[0], /^Line 2:/);

    const trailingEmpty = entriesFromCsv(`${header}\n2024-01-02,buy,buy,AAA,USD,10,10,1,,,\n`);
    assert.equal(trailingEmpty.entries.length, 1);
    assert.deepEqual(trailingEmpty.errors, []);
  });

  it('numbers errors by true physical line, counting blank lines', () => {
    const header = 'date,type,side,symbol,currency,shares,price,fees,cashAmount,amountSgd';
    const text = [header, '', '2024-13-01,buy,buy,AAA,USD,10,10,1,,', '', '2024-01-02,buy,buy,AAA,USD,10,10,1,,'].join('\n');
    const { entries, errors } = entriesFromCsv(text);
    assert.equal(entries.length, 1);
    assert.deepEqual(errors.map((e) => e.split(':')[0]), ['Line 3']);
  });

  it('still reads the old six-column csv header', () => {
    const text = 'date,side,symbol,shares,price,fees\n2024-01-02,buy,AAA,10,,\n';
    const { entries, errors } = entriesFromCsv(text);
    assert.deepEqual(errors, []);
    assert.equal(entries[0].type, 'buy');
  });
});
