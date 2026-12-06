// Data checks (docs/architecture.md section 4), run through the engine.
// Usage: npm run check-data -- <serving-data-dir>   (the /data/ layout of section 1.3)
// Prints one summary line, then one line per failure; exits 1 when any check fails.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEvents, parseFx, parsePrices, replay } from '../frontend/engine/index.js';

const MAX_GAP_DAYS = 30;
const MAX_MOVE = 0.4;
const MAX_STALE_TRADING_DAYS = 5;
const RETURN_TOLERANCE = 0.02;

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

function seriesProblems(security, prices, events) {
  const problems = [];
  const splitDays = new Set(events.filter((e) => e.type === 'split').map((e) => e.date));
  const { dates, closes } = prices;
  for (let i = 1; i < dates.length; i++) {
    const gap = dayNumber(dates[i]) - dayNumber(dates[i - 1]);
    if (gap > MAX_GAP_DAYS) problems.push(`${gap}-day gap in prices before ${dates[i]}`);
    const move = Number(closes[i]) / Number(closes[i - 1]) - 1;
    if (Math.abs(move) > MAX_MOVE && !splitDays.has(dates[i])) {
      problems.push(`unexplained ${(move * 100).toFixed(1)}% move on ${dates[i]}`);
    }
  }
  if (dates[0] !== security.first_date || dates.at(-1) !== security.last_date) {
    problems.push(`first_date/last_date ${security.first_date}/${security.last_date} do not match prices ` +
      `${dates[0]}/${dates.at(-1)}`);
  }
  return problems;
}

/** One buy on check.from, dividends reinvested, no withholding, valued on check.to, in native currency. */
function totalReturnProblem(security, prices, events) {
  const { check } = security;
  const market = {
    securities: new Map([[security.symbol, { security: { ...security, currency: 'SGD' }, prices, events }]]),
    fx: new Map(),
  };
  const trade = { date: check.from, symbol: security.symbol, side: 'buy', amountSgd: '10000' };
  const result = replay(market, [trade], { end: check.to, reinvestDividends: true, applyWithholding: false });
  if (!result.ok) return `total-return replay failed: ${result.code}`;
  const engine = 1 + Number(result.totalReturn);
  const provider = 1 + Number(check.provider_total_return);
  if (Math.abs(engine - provider) <= RETURN_TOLERANCE * provider) return null;
  return `total return ${result.totalReturn} differs from provider ${check.provider_total_return} by more than 2%`;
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
  const returnProblem = totalReturnProblem(security, prices.value, events.value);
  if (returnProblem) problems.push(returnProblem);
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
