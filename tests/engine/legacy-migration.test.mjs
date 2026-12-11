import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { catalog } from '../../frontend/app/data.js';
import { migrateLegacyLedger } from '../../frontend/app/storage.js';
import { replay } from '../../frontend/engine/index.js';
import { assertOk, buildMarket } from './support.mjs';

catalog.bySymbol.set('USAETF', { symbol: 'USAETF', name: 'USAETF', currency: 'USD' });
catalog.bySymbol.set('SGREIT', { symbol: 'SGREIT', name: 'SGREIT', currency: 'SGD' });

const fixture = JSON.parse(readFileSync(new URL('../fixtures/legacy-ledger.json', import.meta.url), 'utf8'));
const byId = new Map(fixture.securities.map((entry) => [entry.legacy_security_id, entry.symbol]));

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

function fakeSource(rows) {
  return {
    rows,
    writes: 0,
    async readRows() { return this.rows; },
  };
}

function fakeTarget(initial = []) {
  return {
    entries: initial,
    async read() { return this.entries; },
    async write(entries) { this.entries = entries; return true; },
  };
}

describe('legacy migration with injected adapters', () => {
  it('imports every seeded legacy type, leaves the source untouched, and replays to the golden totals', async () => {
    const rows = structuredClone(fixture.legacy_transactions);
    const source = fakeSource(rows);
    const target = fakeTarget();
    const report = await migrateLegacyLedger({ source, target, resolveSymbol: (id) => byId.get(id) });

    assert.equal(report.saved, true);
    assert.equal(report.added.length, 7);
    assert.deepEqual(report.skipped, []);
    assert.deepEqual(source.rows, fixture.legacy_transactions);
    assert.equal(source.writes, 0);

    const result = assertOk(replay(fixtureMarket(), target.entries,
      { end: fixture.end, reinvestDividends: false, applyWithholding: false }));
    for (const [key, value] of Object.entries(fixture.expected)) {
      if (key.startsWith('legacy_')) continue;
      assert.deepEqual(result[key], value, key);
    }
  });

  it('is idempotent: a second run adds nothing', async () => {
    const source = fakeSource(structuredClone(fixture.legacy_transactions));
    const target = fakeTarget();
    const adapters = { source, target, resolveSymbol: (id) => byId.get(id) };
    await migrateLegacyLedger(adapters);
    const again = await migrateLegacyLedger(adapters);
    assert.equal(again.added.length, 0);
    assert.equal(again.duplicates, 7);
    assert.equal(target.entries.length, 7);
  });

  it('reports every skipped row with its reason, including rows the entry check rejects', async () => {
    const rows = [
      { transaction_type: 'CASH_DEPOSIT', security_id: null, transaction_date: '2024-01-15', quantity: '0', cash_amount: '100', currency: 'SGD', fees: '0' },
      { transaction_type: 'CASH_DEPOSIT', security_id: 'x', transaction_date: '2024-01-15', quantity: '0', cash_amount: '100', currency: 'SGD', fees: '0' },
      { transaction_type: 'BUY', security_id: 'missing', transaction_date: '2024-01-15', quantity: '10', cash_amount: '100', currency: 'SGD', fees: '0' },
      { transaction_type: 'BUY', security_id: 'unlisted', transaction_date: '2024-01-15', quantity: '10', cash_amount: '100', currency: 'SGD', fees: '0' },
    ];
    const resolve = (id) => (id === 'unlisted' ? 'ZZZUNKNOWN' : byId.get(id) ?? null);
    const report = await migrateLegacyLedger({
      source: fakeSource(rows), target: fakeTarget(), resolveSymbol: resolve,
    });
    assert.equal(report.added.length, 1);
    assert.deepEqual(report.skipped.map((skip) => skip.row), [2, 3, 4]);
    assert.match(report.skipped[0].reason, /must not name a security/);
    assert.match(report.skipped[1].reason, /unknown security/);
    assert.match(report.skipped[2].reason, /ZZZUNKNOWN/);
  });

  it('reports when the target will not save', async () => {
    const target = {
      entries: [],
      async read() { return this.entries; },
      async write() { return false; },
    };
    const report = await migrateLegacyLedger({
      source: fakeSource(structuredClone(fixture.legacy_transactions)),
      target,
      resolveSymbol: (id) => byId.get(id),
    });
    assert.equal(report.saved, false);
    assert.equal(report.added.length, 7);
  });
});
