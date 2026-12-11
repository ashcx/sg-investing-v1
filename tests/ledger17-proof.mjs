// Sprint 17 T1 differential proof entry point: replay the legacy fixture trades with the JS engine.
// Run by tests/test_ledger17.py; prints { mixed, cashOnly } replay results as JSON.
import { readFileSync } from 'node:fs';
import { parseMarket, replay } from '../frontend/engine/index.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/legacy-ledger.json', import.meta.url), 'utf8'));
const csv = (header, rows) => `${[header, ...rows.map((r) => r.join(','))].join('\n')}\n`;
const parsed = parseMarket({
  universe: fixture.securities.map((s) => ({ symbol: s.symbol, currency: s.currency, withholding: '0' })),
  prices: Object.fromEntries(Object.entries(fixture.prices).map(([sym, rows]) => [sym, csv('date,close', rows)])),
  events: {},
  fx: { USD: csv('date,rate', fixture.fx_usd_to_sgd) },
});
if (!parsed.ok) throw new Error(parsed.message);
const options = { end: fixture.end, reinvestDividends: false, applyWithholding: false };
process.stdout.write(JSON.stringify({
  mixed: replay(parsed.market, fixture.expected_trades, options),
  cashOnly: replay(parsed.market, fixture.cash_only.expected_trades, options),
}));
