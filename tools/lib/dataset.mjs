import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseMarket } from '../../frontend/engine/index.js';

function readOptional(path) {
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
}

/**
 * Reads a serving-layout dataset directory (docs/architecture.md 1.3) into a Market.
 * With `symbols`, only those securities and their currencies are read.
 */
export function readDataset(dir, symbols = null) {
  const universe = JSON.parse(readFileSync(join(dir, 'universe.json'), 'utf8'));
  const status = JSON.parse(readFileSync(join(dir, 'status.json'), 'utf8'));
  const wanted = symbols ? universe.filter((security) => symbols.has(security.symbol)) : universe;
  const prices = {};
  const events = {};
  const fx = {};
  for (const { symbol, currency } of wanted) {
    const priceText = readOptional(join(dir, 'prices', `${symbol}.csv`));
    if (priceText !== undefined) prices[symbol] = priceText;
    const eventText = readOptional(join(dir, 'events', `${symbol}.csv`));
    if (eventText !== undefined) events[symbol] = eventText;
    const fxText = currency === 'SGD' ? undefined : readOptional(join(dir, 'fx', `${currency}.csv`));
    if (fxText !== undefined) fx[currency] = fxText;
  }
  return { universe, status, parsed: parseMarket({ universe: wanted, prices, events, fx }) };
}

export function datasetDir(argument) {
  return argument ?? process.env.DATASET ?? 'tests/fixtures/synthetic';
}
