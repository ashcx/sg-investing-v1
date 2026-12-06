import { parseEvents, parseFx, parsePrices } from './parse.js';

const DATA_URL = new URL('../data/', import.meta.url);

/** A data file could not be fetched or understood. `subject` names what the person was trying to see. */
export class DataLoadError extends Error {
  constructor(subject, cause) {
    super(`Could not load data for ${subject}`);
    this.name = 'DataLoadError';
    this.subject = subject;
    this.cause = cause;
  }
}

const files = new Map();
const securityLoads = new Map();
const fxLoads = new Map();
let catalogLoad = null;

/** The engine's Market. It grows as securities are loaded and is only ever read by the engine. */
export const market = { securities: new Map(), fx: new Map() };
export const catalog = { universe: [], status: null, bySymbol: new Map() };

function fetchText(path, subject) {
  if (!files.has(path)) {
    const request = fetch(new URL(path, DATA_URL))
      .then((response) => {
        if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
        return response.text();
      })
      .catch((error) => {
        files.delete(path);
        throw new DataLoadError(subject, error);
      });
    files.set(path, request);
  }
  return files.get(path);
}

function parseOrFail(parse, text, subject) {
  try {
    return parse(text);
  } catch (error) {
    throw new DataLoadError(subject, error);
  }
}

function retryable(cache, key, load) {
  if (!cache.has(key)) {
    cache.set(key, load().catch((error) => {
      cache.delete(key);
      throw error;
    }));
  }
  return cache.get(key);
}

async function readJson(path, subject) {
  const text = await fetchText(path, subject);
  return parseOrFail(JSON.parse, text, subject);
}

/** Load the list of investments and the status. Call again after a failure to retry. */
export function loadCatalog() {
  catalogLoad ??= Promise.all([
    readJson('universe.json', 'the list of investments'),
    readJson('status.json', 'the latest prices'),
  ]).then(([universe, status]) => {
    catalog.universe = universe;
    catalog.status = status;
    catalog.bySymbol = new Map(universe.map((s) => [s.symbol, s]));
    return catalog;
  }).catch((error) => {
    catalogLoad = null;
    throw error;
  });
  return catalogLoad;
}

function loadFx(currency) {
  if (currency === 'SGD') return Promise.resolve();
  return retryable(fxLoads, currency, async () => {
    const subject = `${currency} exchange rates`;
    market.fx.set(currency, parseOrFail(parseFx, await fetchText(`fx/${currency}.csv`, subject), subject));
  });
}

function loadSecurity(security) {
  const { symbol } = security;
  return retryable(securityLoads, symbol, async () => {
    const [prices, events] = await Promise.all([
      fetchText(`prices/${symbol}.csv`, symbol),
      fetchText(`events/${symbol}.csv`, symbol),
    ]);
    market.securities.set(symbol, {
      security,
      prices: parseOrFail(parsePrices, prices, symbol),
      events: parseOrFail(parseEvents, events, symbol),
    });
  });
}

/** Make sure the market holds these symbols and their currencies. Symbols not in the universe are skipped. */
export async function ensureMarket(symbols) {
  const securities = symbols.map((s) => catalog.bySymbol.get(s)).filter(Boolean);
  const currencies = [...new Set(securities.map((s) => s.currency))];
  await Promise.all([...securities.map(loadSecurity), ...currencies.map(loadFx)]);
  return market;
}

/** The first close on or after a date, for prefilling a price. Null when there is none. */
export function closeOnOrAfter(symbol, date) {
  const prices = market.securities.get(symbol)?.prices;
  if (!prices) return null;
  const index = prices.dates.findIndex((d) => d >= date);
  return index < 0 ? null : { date: prices.dates[index], close: prices.closes[index] };
}
