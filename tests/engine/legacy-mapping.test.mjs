import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { mapLegacyLedger, mapLegacyRow, priceFromGross } from '../../frontend/app/legacy-mapping.js';

const fixture = JSON.parse(readFileSync(new URL('../fixtures/legacy-ledger.json', import.meta.url), 'utf8'));
const byId = new Map(fixture.securities.map((entry) => [entry.legacy_security_id, entry.symbol]));
const resolve = (id) => byId.get(id);

function normalisePrice(trade) {
  if (!trade.price || !trade.price.includes('.')) return trade;
  return { ...trade, price: trade.price.replace(/0+$/, '').replace(/\.$/, '') };
}

describe('legacy mapping table', () => {
  it('maps the seeded legacy fixture to the expected redesign trades', () => {
    const { trades, skipped } = mapLegacyLedger(fixture.legacy_transactions, resolve);
    assert.deepEqual(skipped, []);
    assert.deepEqual(trades.map(normalisePrice), fixture.expected_trades.map(normalisePrice));
  });

  it('reports a reason for every row it cannot map', () => {
    const rows = [
      { transaction_type: 'CASH_DEPOSIT', security_id: 'x', transaction_date: '2024-01-15', quantity: '0', cash_amount: '100', currency: 'SGD', fees: '0' },
      { transaction_type: 'CASH_WITHDRAWAL', security_id: null, transaction_date: '2024-01-15', quantity: '0', cash_amount: '100', currency: 'SGD', fees: '5' },
      { transaction_type: 'BUY', security_id: 'unknown', transaction_date: '2024-01-15', quantity: '10', cash_amount: '100', currency: 'SGD', fees: '0' },
      { transaction_type: 'DIVIDEND', security_id: '40000000-0000-0000-0000-000000000002', transaction_date: '2024-01-15', quantity: '5', cash_amount: '5', currency: 'SGD', fees: '0' },
      { transaction_type: 'CASH_DEPOSIT', security_id: null, transaction_date: '2024-01-15', quantity: '3', cash_amount: '100', currency: 'SGD', fees: '0' },
    ];
    const { trades, skipped } = mapLegacyLedger(rows, resolve);
    assert.equal(trades.length, 0);
    assert.deepEqual(skipped.map((skip) => skip.row), [1, 2, 3, 4, 5]);
    assert.match(skipped[0].reason, /must not name a security/);
    assert.match(skipped[1].reason, /ignored fees/);
    assert.match(skipped[2].reason, /unknown security/);
    assert.match(skipped[3].reason, /quantity 0/);
    assert.match(skipped[4].reason, /quantity 0/);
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
