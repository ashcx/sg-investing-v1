import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { catalog } from '../../frontend/app/data.js';
import { checkEntry, describeEntry } from '../../frontend/app/entry.js';

// The catalog is loaded lazily in the browser; Node tests seed it directly.
catalog.bySymbol.set('USAETF', { symbol: 'USAETF', name: 'USAETF', currency: 'USD' });
catalog.bySymbol.set('SGREIT', { symbol: 'SGREIT', name: 'SGREIT', currency: 'SGD' });

function oldReaderView(entry) {
  return {
    id: entry.id,
    side: entry.side,
    symbol: entry.symbol,
    date: entry.date,
    shares: entry.shares,
    price: entry.price,
    fees: entry.fees,
  };
}

describe('frozen v1 buy and sale entries survive checkEntry', () => {
  it('keeps every old field value and gains only the canonical type', () => {
    const stored = { id: 'old-buy', side: 'buy', symbol: 'usaetf', date: '2024-01-15', shares: '50', price: '100', fees: '' };
    const { entry, errors } = checkEntry(stored);
    assert.equal(errors, undefined);
    assert.deepEqual(Object.keys(entry), ['id', 'type', 'date', 'side', 'symbol', 'shares', 'price', 'fees']);
    assert.deepEqual(oldReaderView(entry), { ...stored, symbol: 'USAETF' });
    assert.equal(describeEntry(entry), 'purchase of 50 USAETF');
  });

  it('keeps a sale with empty price and fees exactly as stored', () => {
    const stored = { id: 'old-sell', side: 'sell', symbol: 'USAETF', date: '2024-05-20', shares: '10', price: '', fees: '' };
    const { entry, errors } = checkEntry(stored);
    assert.equal(errors, undefined);
    assert.deepEqual(oldReaderView(entry), stored);
  });

  it('explains a bad purchase in the same plain words', () => {
    const { entry, errors } = checkEntry({ side: 'buy', symbol: 'USAETF', date: '2024-01-15', shares: '0', price: '', fees: '' });
    assert.equal(entry, undefined);
    assert.equal(errors.shares, 'Enter how many shares, above zero.');
  });

  it('rejects a year-0000 date with the shared date words', () => {
    const { entry, errors } = checkEntry({ side: 'buy', symbol: 'USAETF', date: '0000-01-01', shares: '1', price: '10', fees: '' });
    assert.equal(entry, undefined);
    assert.equal(errors.date, 'Enter a date, for example 2024-03-15.');
  });
});

describe('new entry shapes', () => {
  it('accepts a dividend with a total cashAmount', () => {
    const { entry, errors } = checkEntry({ type: 'dividend', symbol: 'SGREIT', date: '2024-04-10', cashAmount: '55', currency: 'sgd', fees: '' });
    assert.equal(errors, undefined);
    assert.deepEqual(Object.keys(entry), ['id', 'type', 'date', 'symbol', 'currency', 'cashAmount', 'fees']);
    assert.equal(entry.currency, 'SGD');
  });

  it('accepts a cash deposit without a symbol', () => {
    const { entry, errors } = checkEntry({ type: 'cash_deposit', date: '2024-01-15', cashAmount: '10000', currency: 'USD' });
    assert.equal(errors, undefined);
    assert.deepEqual(Object.keys(entry), ['id', 'type', 'date', 'currency', 'cashAmount']);
    assert.equal('symbol' in entry, false);
  });

  it('refuses a symbol, shares, price or fees on a cash movement', () => {
    const { errors } = checkEntry({ type: 'cash_withdrawal', date: '2024-01-15', symbol: 'SGREIT', shares: '10', price: '3', cashAmount: '100', currency: 'SGD', fees: '5' });
    assert.deepEqual(Object.keys(errors).sort(), ['fees', 'shares', 'symbol']);
  });
});
