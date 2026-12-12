import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { adjustedCloseReturn } from '../../frontend/engine/index.js';
import { assertFailure, assertOk, buildMarket } from './support.mjs';

function marketOf(prices, events = []) {
  return buildMarket({ securities: [{ symbol: 'AAA', currency: 'SGD', prices, events }] });
}

const returnOf = (market, from, to) => assertOk(adjustedCloseReturn(market, 'AAA', from, to)).totalReturn;

describe('adjustedCloseReturn', () => {
  it('is the plain price return when nothing happens', () => {
    const market = marketOf([['2024-01-02', '100'], ['2024-01-03', '110'], ['2024-01-04', '99']]);
    assert.equal(returnOf(market, '2024-01-02', '2024-01-04'), '-0.010000');
  });

  it('compares a split-day close with the prior close on the new share basis', () => {
    const market = marketOf([['2024-01-02', '100'], ['2024-01-03', '52']], [['2024-01-03', 'split', '2']]);
    assert.equal(returnOf(market, '2024-01-02', '2024-01-03'), '0.040000');
  });

  it('handles a reverse split', () => {
    const market = marketOf([['2024-01-02', '100'], ['2024-01-03', '1100']], [['2024-01-03', 'split', '0.1']]);
    assert.equal(returnOf(market, '2024-01-02', '2024-01-03'), '0.100000');
  });

  it('counts a dividend as reinvested at the prior close less the dividend', () => {
    const market = marketOf(
      [['2024-01-02', '100'], ['2024-01-03', '98'], ['2024-01-04', '102.9']],
      [['2024-01-03', 'dividend', '2']],
    );
    assert.equal(returnOf(market, '2024-01-02', '2024-01-03'), '0.000000');
    assert.equal(returnOf(market, '2024-01-02', '2024-01-04'), '0.050000');
  });

  it('handles a split and a dividend on the same day', () => {
    const market = marketOf(
      [['2024-01-02', '100'], ['2024-01-03', '49.5'], ['2024-01-04', '52']],
      [['2024-01-03', 'split', '2'], ['2024-01-03', 'dividend', '1']],
    );
    assert.equal(returnOf(market, '2024-01-02', '2024-01-03'), '0.010204');
    assert.equal(returnOf(market, '2024-01-03', '2024-01-04'), '0.050505');
  });

  it('ignores events on the first day of the window', () => {
    const market = marketOf([['2024-01-02', '100'], ['2024-01-03', '110']], [['2024-01-02', 'dividend', '5']]);
    assert.equal(returnOf(market, '2024-01-02', '2024-01-03'), '0.100000');
  });

  it('applies an event dated on a non-trading day on the next trading day', () => {
    const market = marketOf([['2024-01-02', '100'], ['2024-01-05', '98']], [['2024-01-04', 'dividend', '2']]);
    assert.equal(returnOf(market, '2024-01-02', '2024-01-05'), '0.000000');
  });

  it('uses the first trading day on or after from and the last on or before to', () => {
    const market = marketOf([['2024-01-02', '100'], ['2024-01-03', '110'], ['2024-01-04', '121']]);
    assert.equal(returnOf(market, '2023-12-01', '2024-02-01'), '0.210000');
    assert.equal(returnOf(market, '2024-01-03', '2024-01-04'), '0.100000');
  });

  it('fails with a typed code', () => {
    const market = marketOf([['2024-01-02', '100'], ['2024-01-03', '110']], [['2024-01-03', 'dividend', '110']]);
    assertFailure(adjustedCloseReturn(market, 'AAA', '2024-01-02', '2024-01-03'), 'invalid_data', {
      symbol: 'AAA',
      date: '2024-01-03',
    });
    assertFailure(adjustedCloseReturn(market, 'ZZZ', '2024-01-02', '2024-01-03'), 'unknown_symbol', { symbol: 'ZZZ' });
    assertFailure(adjustedCloseReturn(market, 'AAA', '2024-01-03', '2024-01-02'), 'invalid_input');
    assertFailure(adjustedCloseReturn(market, 'AAA', '2024-02-30', '2024-03-01'), 'invalid_input');
    assertFailure(adjustedCloseReturn(market, 42, '2024-01-02', '2024-01-03'), 'invalid_input');
    assertFailure(adjustedCloseReturn(market, 'AAA', '2024-01-03', '2024-01-03'), 'no_price_data', { symbol: 'AAA' });
    assertFailure(adjustedCloseReturn(market, 'AAA', '2025-01-01', '2025-02-01'), 'no_price_data', { symbol: 'AAA' });
  });
});
