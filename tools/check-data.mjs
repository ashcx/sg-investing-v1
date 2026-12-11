// Data checks (docs/architecture.md section 4), run through the engine.
// Usage: npm run check-data -- <serving-data-dir>   (the /data/ layout of section 1.3)
// Prints one summary line, then one line per failure; exits 1 when any check fails.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { adjustedCloseReturn, isIsoDate, parseEvents, parseFx, parsePrices } from '../frontend/engine/index.js';

const MAX_GAP_DAYS = 30;
const SPLIT_DAY_BAND = 1.7;
const MAX_STALE_TRADING_DAYS = 5;
const RETURN_TOLERANCE = 0.005;
const MIN_TRADING_DAYS = 20;
const SPIKE_FACTOR = 3;
const SPIKE_REVERSION = 0.15;
const SPIKE_PRICE_FLOOR = 0.10;
const DECIMAL_TEXT = /^\d+(\.\d+)?$/;

const dayNumber = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

function weekdaysAfter(from, to) {
  let count = 0;
  for (let day = dayNumber(from) + 1; day <= dayNumber(to); day++) {
    if (new Date(day * 86_400_000).getUTCDay() % 6 !== 0) count++;
  }
  return count;
}

function readText(dir, ...parts) {
  const path = join(dir, ...parts);
  try {
    return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
  } catch {
    return undefined;
  }
}

function oneLine(error) {
  return String(error?.message ?? error).split('\n')[0];
}

function readJson(dir, name, failures) {
  try {
    return JSON.parse(readFileSync(join(dir, name), 'utf8'));
  } catch (error) {
    failures.push(`${name}: ${oneLine(error)}`);
    return undefined;
  }
}

function validWithholding(value) {
  return typeof value === 'string' && DECIMAL_TEXT.test(value) && Number(value) <= 1;
}

function statusProblems(status, universe, failures) {
  if (status === undefined) return;
  if (!status || typeof status !== 'object' || Array.isArray(status)) {
    failures.push('status.json: must be an object');
    return;
  }
  if (!isIsoDate(status.last_price_date)) {
    failures.push(`status.json: last_price_date ${JSON.stringify(status.last_price_date)} is not a real YYYY-MM-DD date`);
  }
  if (typeof status.generated_at !== 'string' || status.generated_at === '') {
    failures.push('status.json: generated_at is missing');
  }
  if (Array.isArray(universe) && status.securities !== universe.length) {
    failures.push(`status.json: securities ${JSON.stringify(status.securities)} does not equal universe.json count ${universe.length}`);
  }
}

function splitFactorBetween(splits, before, after) {
  return splits.filter((s) => s.date > before && s.date <= after).reduce((factor, s) => factor * Number(s.value), 1);
}

function spikeProblems(dates, closes, splits) {
  let spikes = 0;
  let firstSpike = null;
  for (let i = 1; i + 1 < dates.length; i++) {
    if (splitFactorBetween(splits, dates[i - 1], dates[i]) !== 1) continue;
    const previous = Number(closes[i - 1]);
    const current = Number(closes[i]);
    if (Math.max(previous, current) < SPIKE_PRICE_FLOOR) continue;
    const jump = current / previous;
    const wild = jump >= SPIKE_FACTOR || jump <= 1 / SPIKE_FACTOR;
    if (wild && Math.abs(Number(closes[i + 1]) / previous - 1) <= SPIKE_REVERSION) {
      spikes++;
      firstSpike ??= dates[i];
    }
  }
  if (spikes === 1) return [`isolated price spike on ${firstSpike}`];
  if (spikes > 1) return [`${spikes} isolated price spikes, the first on ${firstSpike}`];
  return [];
}

function seriesProblems(security, prices, events) {
  const problems = [];
  const splits = events.filter((e) => e.type === 'split');
  const { dates, closes } = prices;
  if (dates.length < MIN_TRADING_DAYS) {
    problems.push(`${dates.length} trading days, fewer than the minimum ${MIN_TRADING_DAYS} trading days of history`);
  }
  for (let i = 1; i < dates.length; i++) {
    const gap = dayNumber(dates[i]) - dayNumber(dates[i - 1]);
    if (gap > MAX_GAP_DAYS) problems.push(`${gap}-day gap in prices before ${dates[i]}`);
    const factor = splitFactorBetween(splits, dates[i - 1], dates[i]);
    const moved = (Number(closes[i]) / Number(closes[i - 1])) * factor;
    if (factor !== 1 && (moved > SPLIT_DAY_BAND || moved < 1 / SPLIT_DAY_BAND)) {
      problems.push(`split of ${factor} on ${dates[i]} is not reflected in the prices`);
    }
  }
  problems.push(...spikeProblems(dates, closes, splits));
  if (dates[0] !== security.first_date || dates.at(-1) !== security.last_date) {
    problems.push(`first_date/last_date ${security.first_date}/${security.last_date} do not match prices ` +
      `${dates[0]}/${dates.at(-1)}`);
  }
  return problems;
}

/** The provider's adjusted-close return over the check window against the engine's (section 2.6). */
function totalReturnProblems(security, prices, events) {
  const { check } = security;
  if (check.from > check.to || check.from < security.first_date || check.to > security.last_date) {
    return [`check window ${check.from} to ${check.to} is not inside the published window ` +
      `${security.first_date} to ${security.last_date}`];
  }
  const market = { securities: new Map([[security.symbol, { security, prices, events }]]), fx: new Map() };
  const result = adjustedCloseReturn(market, security.symbol, check.from, check.to);
  if (!result.ok) return [`total-return check failed: ${result.code}: ${result.message}`];
  const engine = 1 + Number(result.totalReturn);
  const provider = 1 + Number(check.provider_total_return);
  if (Math.abs(engine - provider) <= RETURN_TOLERANCE * provider) return [];
  return [`total return ${result.totalReturn} differs from provider ${check.provider_total_return} by more than 0.5%`];
}

function distributionProblems(security, events) {
  const dividendEvents = events.filter((e) => e.type === 'dividend').length;
  if (security.distribution === 'distributing' && dividendEvents === 0) {
    return ['listed as distributing but no dividend events are stored'];
  }
  if (security.distribution === 'accumulating' && dividendEvents > 0) {
    const plural = dividendEvents === 1 ? '' : 's';
    const verb = dividendEvents === 1 ? 'is' : 'are';
    return [`listed as accumulating but ${dividendEvents} dividend event${plural} ${verb} stored`];
  }
  if (security.distribution !== 'distributing' && security.distribution !== 'accumulating') {
    return [`invalid distribution ${JSON.stringify(security.distribution)} (want "distributing" or "accumulating")`];
  }
  return [];
}

function checkSecurity(dir, security, status, fxProblems) {
  const problems = [];
  const withholdingOk = validWithholding(security.withholding);
  if (!withholdingOk) {
    problems.push(`invalid withholding ${JSON.stringify(security.withholding)} (want a plain decimal string from 0 to 1)`);
  }
  const priceText = readText(dir, 'prices', `${security.symbol}.csv`);
  if (priceText === undefined) return { problems: [...problems, 'missing prices file'] };
  const prices = parsePrices(priceText, security.symbol);
  if (!prices.ok) return { problems: [...problems, prices.message] };
  const events = parseEvents(readText(dir, 'events', `${security.symbol}.csv`) ?? 'date,type,value\n', security.symbol);
  if (!events.ok) return { problems: [...problems, events.message] };
  problems.push(...seriesProblems(security, prices.value, events.value));
  problems.push(...distributionProblems(security, events.value));
  const lastPrice = prices.value.dates.at(-1);
  const stale = lastPrice && isIsoDate(status?.last_price_date)
    && weekdaysAfter(lastPrice, status.last_price_date) > MAX_STALE_TRADING_DAYS;
  if (stale) {
    problems.push(`last price ${lastPrice} is more than 5 trading days before ${status.last_price_date}`);
  }
  if (security.currency !== 'SGD' && fxProblems.has(security.currency)) problems.push(fxProblems.get(security.currency));
  if (!withholdingOk) return { problems };
  if (security.check === null || security.check === undefined) return { problems, skipped: true };
  problems.push(...totalReturnProblems(security, prices.value, events.value));
  return { problems, checked: true };
}

function fxProblemsOf(dir, universe) {
  const problems = new Map();
  const currencies = universe.filter((s) => s && typeof s === 'object').map((s) => s.currency);
  for (const currency of new Set(currencies.filter((c) => c !== 'SGD'))) {
    const text = readText(dir, 'fx', `${currency}.csv`);
    if (text === undefined) problems.set(currency, `missing fx/${currency}.csv`);
    else if (!parseFx(text, currency).ok) problems.set(currency, parseFx(text, currency).message);
  }
  return problems;
}

function report(count, checked, skipped, failures) {
  console.log(`check-data: ${count} securities, ${checked} total-return checks, ` +
    `${skipped} without a check, ${failures.length} failures`);
  for (const failure of failures) console.log(`  ${failure}`);
  return failures.length === 0 ? 0 : 1;
}

function main(dir) {
  const failures = [];
  const universe = readJson(dir, 'universe.json', failures);
  const status = readJson(dir, 'status.json', failures);
  if (universe !== undefined && !Array.isArray(universe)) failures.push('universe.json: must be an array of securities');
  if (Array.isArray(universe) && universe.length === 0) failures.push('universe.json: must publish at least one security');
  statusProblems(status, universe, failures);
  if (!Array.isArray(universe) || universe.length === 0) return report(0, 0, 0, failures);
  const fxProblems = fxProblemsOf(dir, universe);
  let checked = 0;
  let skipped = 0;
  for (const security of universe) {
    if (!security || typeof security !== 'object') {
      failures.push('universe.json: entry must be an object');
      continue;
    }
    const outcome = checkSecurity(dir, security, status, fxProblems);
    if (outcome.checked) checked++;
    if (outcome.skipped) skipped++;
    for (const problem of outcome.problems) failures.push(`${security.symbol}: ${problem}`);
  }
  return report(universe.length, checked, skipped, failures);
}

if (process.argv.length !== 3) {
  console.error('usage: npm run check-data -- <serving-data-dir>');
  process.exit(2);
}
try {
  process.exit(main(process.argv[2]));
} catch (error) {
  console.log(`check-data: 1 failure\n  ${oneLine(error)}`);
  process.exit(1);
}
