// `node tools/bench-engine.mjs`: times simulate() on 25 years of daily data for one USD security
// (a monthly plan with quarterly dividends). "cold" parses a fresh market before each run, so
// it includes building the decimal views; "warm" reuses one market.
import { pathToFileURL } from 'node:url';
import { parseMarket, simulate } from '../frontend/engine/index.js';

function syntheticFiles(years) {
  let seed = 7;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const prices = ['date,close'];
  const fx = ['date,rate'];
  const events = ['date,type,value'];
  let price = 100;
  let rate = 1.4;
  const day = new Date(Date.UTC(2000, 0, 3));
  while (day.getUTCFullYear() < 2000 + years) {
    if (day.getUTCDay() % 6 !== 0) {
      const iso = day.toISOString().slice(0, 10);
      price *= 1 + (next() - 0.5) * 0.04;
      rate *= 1 + (next() - 0.5) * 0.004;
      prices.push(`${iso},${price.toFixed(4)}`);
      fx.push(`${iso},${rate.toFixed(6)}`);
      if (day.getUTCDate() === 15 && day.getUTCMonth() % 3 === 0) events.push(`${iso},dividend,0.45`);
    }
    day.setUTCDate(day.getUTCDate() + 1);
  }
  const text = (rows) => `${rows.join('\n')}\n`;
  return {
    universe: [{ symbol: 'QQQ', currency: 'USD', withholding: '0.30' }],
    prices: { QQQ: text(prices) },
    events: { QQQ: text(events) },
    fx: { USD: text(fx) },
  };
}

const PLAN = {
  symbol: 'QQQ', start: '2000-01-03', end: '2024-12-31', initialSgd: '10000',
  recurring: { amountSgd: '500', every: 'month' },
};

function timed(market) {
  const started = performance.now();
  const result = simulate(market, PLAN);
  const ms = performance.now() - started;
  if (!result.ok || result.series.length < 6000 || result.buys !== 300) throw new Error('benchmark run did not do the work');
  return ms;
}

const stats = (times) => {
  const sorted = [...times].sort((a, b) => a - b);
  return { median: sorted[Math.floor(sorted.length / 2)], min: sorted[0], max: sorted.at(-1) };
};

/** { cold, warm } timing stats in milliseconds over `runs` runs each, interleaved. */
export function benchmark(runs = 9) {
  const files = syntheticFiles(25);
  const shared = parseMarket(files).market;
  timed(shared);
  const cold = [];
  const warm = [];
  for (let i = 0; i < runs; i++) {
    cold.push(timed(parseMarket(files).market));
    warm.push(timed(shared));
  }
  return { cold: stats(cold), warm: stats(warm) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { cold, warm } = benchmark();
  const show = ({ median, min, max }) => `median ${median.toFixed(1)} ms (range ${min.toFixed(1)}-${max.toFixed(1)})`;
  console.log(`simulate, 25 years daily, 300 monthly buys: cold ${show(cold)}; warm ${show(warm)}; 9 runs each`);
}
