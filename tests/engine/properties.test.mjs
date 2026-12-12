import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Decimal from '../../frontend/vendor/decimal.mjs';
import { replay, simulate } from '../../frontend/engine/index.js';
import { readDataset } from '../../tools/lib/dataset.mjs';
import { assertOk, buildMarket, buy } from './support.mjs';

const D = Decimal.clone({ precision: 28, rounding: Decimal.ROUND_HALF_EVEN });
const money = (d) => d.toFixed(2, Decimal.ROUND_HALF_EVEN);
const RUNS = 60;

function prng(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  return { next, int, pick: (xs) => xs[Math.floor(next() * xs.length)] };
}

function weekdays(from, count) {
  const days = [];
  const day = new Date(`${from}T00:00:00Z`);
  while (days.length < count) {
    if (day.getUTCDay() % 6 !== 0) days.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return days;
}

const sgd = (prices, events = [], withholding = '0') =>
  buildMarket({ securities: [{ symbol: 'S', currency: 'SGD', withholding, prices, events }] });

describe('properties', () => {
  it('a split never changes value', () => {
    const rng = prng(1);
    for (let run = 0; run < RUNS; run++) {
      const days = weekdays('2020-01-01', 40);
      const ratio = rng.pick(['2', '4', '5', '10', '0.5', '0.25', '0.2', '0.1']);
      const at = rng.int(5, 35);
      const before = new D(rng.int(10, 900));
      const close = (i) => (i < at - 1 ? before.plus(rng.int(0, 50)) : before);
      const prices = days.map((d, i) => [d, String(i < at ? close(i) : before.div(ratio))]);
      const trades = [buy(days[rng.int(0, at - 2)], { amountSgd: String(rng.int(100, 99999)) }, 'S')];
      const result = assertOk(replay(sgd(prices, [[days[at], 'split', ratio]]), trades, { end: days.at(-1) }));
      const byDate = new Map(result.series.map((p) => [p.date, p.valueSgd]));
      assert.equal(byDate.get(days[at]), byDate.get(days[at - 1]), `ratio ${ratio}`);
    }
  });

  it('without dividends, value = shares x close x FX', () => {
    const rng = prng(2);
    const days = weekdays('2021-01-01', 60);
    let checked = 0;
    for (let run = 0; run < RUNS; run++) {
      const prices = days.map((d) => [d, `${rng.int(1, 500)}.${rng.int(0, 9999)}`]);
      const fx = days.filter(() => rng.next() < 0.7).map((d) => [d, `1.${rng.int(0, 999999)}`]);
      const market = buildMarket({ securities: [{ symbol: 'U', prices }], fx: { USD: [['2020-12-31', '1.3'], ...fx] } });
      const shares = () => `${rng.int(1, 999)}.${rng.int(0, 999)}`;
      const trades = Array.from({ length: rng.int(1, 6) }, () => buy(rng.pick(days), { shares: shares() }, 'U'));
      const end = rng.pick(days);
      const result = replay(market, trades, { end });
      if (!result.ok) continue;
      const held = trades.filter((t) => t.date <= result.end).reduce((sum, t) => sum.plus(t.shares), new D(0));
      const rate = [['2020-12-31', '1.3'], ...fx].filter(([d]) => d <= result.end).at(-1)[1];
      assert.equal(result.valueSgd, money(held.times(prices.find(([d]) => d === result.end)[1]).times(rate)));
      checked++;
    }
    assert.ok(checked > RUNS / 2, `only ${checked} runs reached the check`);
  });

  it('a recurring plan over N periods invests N x amount', () => {
    const rng = prng(3);
    const market = sgd(weekdays('2015-01-01', 2600).map((d) => [d, '10']));
    for (let run = 0; run < RUNS; run++) {
      const start = `20${rng.int(15, 20)}-${String(rng.int(1, 12)).padStart(2, '0')}-${String(rng.int(1, 28)).padStart(2, '0')}`;
      const months = rng.int(0, 48);
      const [y, m] = start.split('-').map(Number);
      const endIndex = y * 12 + m - 1 + months;
      const end = `${Math.floor(endIndex / 12)}-${String((endIndex % 12) + 1).padStart(2, '0')}-${String(rng.int(1, 28)).padStart(2, '0')}`;
      if (end < start) continue;
      const amount = `${rng.int(1, 5000)}.${rng.int(0, 99)}`;
      const plan = { symbol: 'S', start, end, initialSgd: '0', recurring: { amountSgd: amount, every: 'month' } };
      const result = assertOk(simulate(market, plan));
      const dropped = result.notes.filter((n) => n.code === 'trade_after_end').length;
      assert.equal(result.buys, months + 1 - dropped);
      assert.equal(result.investedSgd, money(new D(amount).times(result.buys)));
    }
  });

  it('one buy has an annual return equal to its compound annual growth rate', () => {
    const rng = prng(4);
    const days = weekdays('2016-01-01', 1500);
    for (let run = 0; run < RUNS; run++) {
      const prices = days.map((d) => [d, `${rng.int(20, 80)}.${rng.int(0, 99)}`]);
      const from = rng.int(0, 1000);
      const to = rng.int(from + 260, days.length - 1);
      const trades = [buy(days[from], { amountSgd: String(rng.int(100000, 999999)) }, 'S')];
      const result = assertOk(replay(sgd(prices), trades, { end: days[to] }));
      const years = (Date.parse(days[to]) - Date.parse(days[from])) / 86_400_000 / 365;
      const cagr = (Number(result.valueSgd) / Number(result.investedSgd)) ** (1 / years) - 1;
      assert.ok(Math.abs(result.annualReturn - cagr) < 1e-6, `${result.annualReturn} vs ${cagr}`);
    }
  });

  it('with a flat price, reinvesting one dividend equals keeping it as cash, and more dividends favour reinvesting', () => {
    const rng = prng(5);
    const days = weekdays('2020-01-01', 300);
    for (let run = 0; run < RUNS; run++) {
      const prices = days.map((d) => [d, '25.5']);
      const count = rng.int(1, 4);
      const events = Array.from({ length: count }, (_, i) => [days[50 + i * 60], 'dividend', `0.${rng.int(1, 999)}`]);
      const market = sgd(prices, events, rng.pick(['0', '0.30']));
      const trades = [buy(days[rng.int(0, 40)], { shares: String(rng.int(1, 5000)) }, 'S')];
      const reinvest = assertOk(replay(market, trades, { end: days.at(-1), reinvestDividends: true }));
      const cash = assertOk(replay(market, trades, { end: days.at(-1), reinvestDividends: false }));
      if (count === 1) assert.equal(reinvest.valueSgd, cash.valueSgd);
      else assert.ok(Number(reinvest.valueSgd) >= Number(cash.valueSgd));
    }
  });

  it('holds its invariants and is deterministic on generated ledgers over the synthetic dataset', () => {
    const rng = prng(6);
    const { universe, parsed } = readDataset('tests/fixtures/synthetic');
    let checked = 0;
    for (let run = 0; run < RUNS; run++) {
      const trades = Array.from({ length: rng.int(1, 6) }, () => {
        const { symbol, first_date: first } = rng.pick(universe);
        const date = `${Number(first.slice(0, 4)) + rng.int(0, 2)}-${String(rng.int(1, 12)).padStart(2, '0')}-15`;
        const amount = { amountSgd: String(rng.int(10, 9999)) };
        const fields = rng.next() < 0.5 ? amount : { shares: String(rng.int(1, 300)) };
        return buy(date, fields, symbol);
      });
      const options = { end: '2022-06-30', reinvestDividends: rng.next() < 0.5, applyWithholding: rng.next() < 0.5 };
      const result = replay(parsed.market, trades, options);
      assert.deepEqual(replay(parsed.market, trades, options), result);
      if (!result.ok) continue;
      assert.ok(Number(result.maxDrawdown) <= 0);
      assert.equal(result.gainSgd, money(new D(result.valueSgd).minus(result.investedSgd)));
      const parts = result.holdings.reduce((sum, h) => sum.plus(h.valueSgd), new D(result.cashSgd));
      assert.ok(parts.minus(result.valueSgd).abs().lte(0.01 * (result.holdings.length + 1)));
      assert.equal(result.series.at(-1).valueSgd, result.valueSgd);
      checked++;
    }
    assert.ok(checked > RUNS / 2, `only ${checked} runs reached the checks`);
  });
});
