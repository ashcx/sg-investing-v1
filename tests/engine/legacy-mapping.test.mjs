import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { catalog } from '../../frontend/app/data.js';
import { legacyContentId, mapLegacyRow, priceFromGross } from '../../frontend/app/legacy-mapping.js';
import { migrateLegacyLedger } from '../../frontend/app/storage.js';

const fixture = JSON.parse(readFileSync(new URL('../fixtures/legacy-ledger.json', import.meta.url), 'utf8'));
const byId = new Map(fixture.securities.map((entry) => [entry.legacy_security_id, entry.symbol]));
const resolve = (id) => byId.get(id);
for (const security of fixture.securities) {
  catalog.bySymbol.set(security.symbol,
    { symbol: security.symbol, name: security.symbol, currency: security.currency });
}

function normalisePrice(trade) {
  if (!trade.price || !trade.price.includes('.')) return trade;
  return { ...trade, price: trade.price.replace(/0+$/, '').replace(/\.$/, '') };
}

async function migrate(rows, resolveSymbol) {
  const target = {
    entries: [],
    async read() { return this.entries; },
    async write(entries) { this.entries = entries; return true; },
  };
  const report = await migrateLegacyLedger({
    source: { async readRows() { return rows; } }, target, resolveSymbol,
  });
  return { ...report, trades: target.entries };
}

describe('legacy mapping table', () => {
  it('maps the seeded legacy fixture to the expected redesign trades', async () => {
    const { trades, skipped } = await migrate(fixture.legacy_transactions, resolve);
    assert.deepEqual(skipped, []);
    assert.deepEqual(trades.map(normalisePrice), fixture.expected_trades.map(normalisePrice));
  });

  it('reports a reason for every row it cannot map', async () => {
    const rows = [
      { transaction_type: 'CASH_DEPOSIT', security_id: 'x', transaction_date: '2024-01-15', quantity: '0', cash_amount: '100', currency: 'SGD', fees: '0' },
      { transaction_type: 'CASH_WITHDRAWAL', security_id: null, transaction_date: '2024-01-15', quantity: '0', cash_amount: '100', currency: 'SGD', fees: '5' },
      { transaction_type: 'BUY', security_id: 'unknown', transaction_date: '2024-01-15', quantity: '10', cash_amount: '100', currency: 'SGD', fees: '0' },
      { transaction_type: 'DIVIDEND', security_id: '40000000-0000-0000-0000-000000000002', transaction_date: '2024-01-15', quantity: '5', cash_amount: '5', currency: 'SGD', fees: '0' },
      { transaction_type: 'CASH_DEPOSIT', security_id: null, transaction_date: '2024-01-15', quantity: '3', cash_amount: '100', currency: 'SGD', fees: '0' },
    ];
    const { trades, skipped } = await migrate(rows, resolve);
    assert.equal(trades.length, 0);
    assert.deepEqual(skipped.map((skip) => skip.row), [1, 2, 3, 4, 5]);
    assert.match(skipped[0].reason, /must not name a security/);
    assert.match(skipped[1].reason, /ignored fees/);
    assert.match(skipped[2].reason, /unknown security/);
    assert.match(skipped[3].reason, /quantity 0/);
    assert.match(skipped[4].reason, /quantity 0/);
  });

  it('turns numeric fees and quantities into skip reasons, never throws', async () => {
    const rows = [
      { transaction_type: 'DIVIDEND', security_id: '40000000-0000-0000-0000-000000000002', transaction_date: '2024-01-15', quantity: '0', cash_amount: '55', currency: 'SGD', fees: 5 },
      { transaction_type: 'CASH_DEPOSIT', security_id: null, transaction_date: '2024-01-15', quantity: '0', cash_amount: '100', currency: 'SGD', fees: 0 },
      { transaction_type: 'CASH_DEPOSIT', security_id: null, transaction_date: '2024-01-15', quantity: 0, cash_amount: '100', currency: 'SGD', fees: '0' },
      { transaction_type: 'BUY', security_id: 'boom', transaction_date: '2024-01-15', quantity: '1', cash_amount: '10', currency: 'SGD', fees: '0' },
      { transaction_type: 'CASH_DEPOSIT', security_id: null, transaction_date: '2024-01-15', quantity: '0', cash_amount: '100', currency: 'SGD', fees: '0' },
    ];
    const resolveBoom = (id) => { if (id === 'boom') throw new Error('resolver exploded'); return resolve(id); };
    const { trades, skipped } = await migrate(rows, resolveBoom);
    assert.equal(trades.length, 1);
    assert.deepEqual(skipped.map((s) => s.row), [1, 2, 3, 4]);
    assert.match(skipped[0].reason, /fees must be a decimal string/);
    assert.match(skipped[1].reason, /fees must be a decimal string/);
    assert.match(skipped[2].reason, /quantity 0/);
    assert.match(skipped[3].reason, /could not be read/);
  });

  it('rejects a year-0000 transaction date with the shared date reason', async () => {
    const { trades, skipped } = await migrate([
      { transaction_type: 'BUY', security_id: '40000000-0000-0000-0000-000000000001', transaction_date: '0000-01-01', quantity: '1', cash_amount: '10', currency: 'USD', fees: '0' },
    ], resolve);
    assert.equal(trades.length, 0);
    assert.deepEqual(skipped, [{ row: 1, reason: 'transaction_date must be a YYYY-MM-DD date' }]);
  });

  it('gives id-less rows a deterministic content-hash id', () => {
    const row = {
      transaction_type: 'BUY', security_id: '40000000-0000-0000-0000-000000000001',
      transaction_date: '2024-01-15', quantity: '3', cash_amount: '100', currency: 'USD', fees: '1',
    };
    assert.equal(legacyContentId(row), 'legacy-09161dede4675c31');
    const { trade } = mapLegacyRow(row, resolve);
    assert.equal(trade.id, 'legacy-09161dede4675c31');
    const { trade: again } = mapLegacyRow({ ...row }, resolve);
    assert.equal(again.id, trade.id);
    const { trade: other } = mapLegacyRow({ ...row, quantity: '4' }, resolve);
    assert.notEqual(other.id, trade.id);
  });

  it('keeps gross cashAmount where the derived price would not terminate', () => {
    assert.equal(priceFromGross('5000', '50'), '100');
    assert.equal(priceFromGross('3200', '1000'), '3.2');
    assert.equal(priceFromGross('100', '3'), null);
    const { trade, error } = mapLegacyRow({
      transaction_type: 'BUY', security_id: '40000000-0000-0000-0000-000000000001',
      transaction_date: '2024-01-15', quantity: '3', cash_amount: '100', currency: 'USD', fees: '1',
    }, resolve);
    assert.equal(error, undefined);
    assert.equal(trade.cashAmount, '100');
    assert.equal('price' in trade, false);
  });
});
