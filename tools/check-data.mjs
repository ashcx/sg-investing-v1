// Data checks (docs/architecture.md section 4), run through the engine.
// Usage: npm run check-data -- <serving-data-dir>   (the /data/ layout of section 1.3)
// Prints one summary line, then one line per failure; exits 1 when any check fails.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { adjustedCloseReturn, parseEvents, parseFx, parsePrices } from '../frontend/engine/index.js';

const MAX_GAP_DAYS = 30;
const SPLIT_DAY_BAND = 1.7;
const MAX_STALE_TRADING_DAYS = 5;
const RETURN_TOLERANCE = 0.005;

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
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
}

function splitFactorBetween(splits, before, after) {
  return splits.filter((s) => s.date > before && s.date <= after).reduce((factor, s) => factor * Number(s.value), 1);
}

function seriesProblems(security, prices, events) {
  const problems = [];
  const splits = events.filter((e) => e.type === 'split');
  const { dates, closes } = prices;
  for (let i = 1; i < dates.length; i++) {
    const gap = dayNumber(dates[i]) - dayNumber(dates[i - 1]);
    if (gap > MAX_GAP_DAYS) problems.push(`${gap}-day gap in prices before ${dates[i]}`);
    const factor = splitFactorBetween(splits, dates[i - 1], dates[i]);
    const moved = (Number(closes[i]) / Number(closes[i - 1])) * factor;
    if (factor !== 1 && (moved > SPLIT_DAY_BAND || moved < 1 / SPLIT_DAY_BAND)) {
      problems.push(`split of ${factor} on ${dates[i]} is not reflected in the prices`);
    }
  }
  if (dates[0] !== security.first_date || dates.at(-1) !== security.last_date) {
    problems.push(`first_date/last_date ${security.first_date}/${security.last_date} do not match prices ` +
      `${dates[0]}/${dates.at(-1)}`);
  }
  return problems;
}

/** The provider's adjusted-close return over the published window against the engine's (section 2.6). */
function totalReturnProblems(security, prices, events) {
  const { check } = security;
  if (check.from !== security.first_date || check.to !== security.last_date) {
    return [`check window ${check.from} to ${check.to} is not the published window ` +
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

function checkSecurity(dir, security, status, fxProblems) {
  const priceText = readText(dir, 'prices', `${security.symbol}.csv`);
  if (priceText === undefined) return { problems: ['missing prices file'] };
  const prices = parsePrices(priceText, security.symbol);
  if (!prices.ok) return { problems: [prices.message] };
  const events = parseEvents(readText(dir, 'events', `${security.symbol}.csv`) ?? 'date,type,value\n', security.symbol);
  if (!events.ok) return { problems: [events.message] };
  const problems = seriesProblems(security, prices.value, events.value);
  const lastPrice = prices.value.dates.at(-1);
  if (lastPrice && weekdaysAfter(lastPrice, status.last_price_date) > MAX_STALE_TRADING_DAYS) {
    problems.push(`last price ${lastPrice} is more than 5 trading days before ${status.last_price_date}`);
  }
  if (security.currency !== 'SGD' && fxProblems.has(security.currency)) problems.push(fxProblems.get(security.currency));
  if (security.check === null || security.check === undefined) return { problems, skipped: true };
  problems.push(...totalReturnProblems(security, prices.value, events.value));
  return { problems, checked: true };
}

function fxProblemsOf(dir, universe) {
  const problems = new Map();
  for (const currency of new Set(universe.map((s) => s.currency).filter((c) => c !== 'SGD'))) {
    const text = readText(dir, 'fx', `${currency}.csv`);
    if (text === undefined) problems.set(currency, `missing fx/${currency}.csv`);
    else if (!parseFx(text, currency).ok) problems.set(currency, parseFx(text, currency).message);
  }
  return problems;
}

function main(dir) {
  const universe = JSON.parse(readFileSync(join(dir, 'universe.json'), 'utf8'));
  const status = JSON.parse(readFileSync(join(dir, 'status.json'), 'utf8'));
  const fxProblems = fxProblemsOf(dir, universe);
  const failures = [];
  let checked = 0;
  let skipped = 0;
  for (const security of universe) {
    const outcome = checkSecurity(dir, security, status, fxProblems);
    if (outcome.checked) checked++;
    if (outcome.skipped) skipped++;
    for (const problem of outcome.problems) failures.push(`${security.symbol}: ${problem}`);
  }
  console.log(`check-data: ${universe.length} securities, ${checked} total-return checks, ` +
    `${skipped} without a check, ${failures.length} failures`);
  for (const failure of failures) console.log(`  ${failure}`);
  return failures.length === 0 ? 0 : 1;
}

if (process.argv.length !== 3) {
  console.error('usage: npm run check-data -- <serving-data-dir>');
  process.exit(2);
}
process.exit(main(process.argv[2]));
