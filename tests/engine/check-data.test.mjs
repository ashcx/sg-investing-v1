import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { adjustedCloseReturn, parseEvents, parsePrices } from '../../frontend/engine/index.js';

const SYNTHETIC = 'tests/fixtures/synthetic';
const run = (dir) => spawnSync(process.execPath, ['tools/check-data.mjs', dir], { encoding: 'utf8' });

describe('check-data', () => {
  const broken = mkdtempSync(join(tmpdir(), 'check-data-'));
  const freshDirs = [];
  const edit = (file, change) => writeFileSync(join(broken, file), change(readFileSync(join(broken, file), 'utf8')));
  const fresh = () => {
    const dir = mkdtempSync(join(tmpdir(), 'check-data-'));
    freshDirs.push(dir);
    cpSync(SYNTHETIC, dir, { recursive: true });
    return dir;
  };
  const editIn = (dir, file, change) => writeFileSync(join(dir, file), change(readFileSync(join(dir, file), 'utf8')));
  after(() => {
    rmSync(broken, { recursive: true, force: true });
    for (const dir of freshDirs) rmSync(dir, { recursive: true, force: true });
  });

  it('passes the synthetic dataset', () => {
    const { status, stdout } = run(SYNTHETIC);
    assert.equal(status, 0, stdout);
    assert.match(stdout, /6 securities, 5 total-return checks, 1 without a check, 0 failures/);
  });

  it('fails on a missing split, a wrong provider return and a price gap', () => {
    cpSync(SYNTHETIC, broken, { recursive: true });
    edit('events/AAA.csv', (text) => text.replace('2021-08-02,split,4\n', ''));
    edit('universe.json', (text) => text.replace('"provider_total_return": "0.329634"', '"provider_total_return": "0.40"'));
    edit('prices/LATE.csv', (text) => text.replace(/^2021-0[56]-.*\n/gm, ''));
    const { status, stdout } = run(broken);
    assert.equal(status, 1, stdout);
    assert.match(stdout, /AAA: total return .* differs from provider/);
    assert.match(stdout, /S1A\.SI: total return 0\.329634 differs from provider 0\.40/);
    assert.match(stdout, /LATE: 62-day gap in prices before 2021-07-01/);
  });

  it('fails on a split the prices do not show and on a check outside the published window', () => {
    cpSync(SYNTHETIC, broken, { recursive: true });
    edit('events/AAA.csv', (text) => text.replace('2021-08-02,split,4\n', '2021-08-02,split,40\n'));
    edit('universe.json', (text) => text.replace('"from": "2020-01-02",\n      "to": "2022-06-30",\n      "provider_total_return": "0.329634"', '"from": "2019-12-30",\n      "to": "2022-06-30",\n      "provider_total_return": "0.329634"'));
    const { status, stdout } = run(broken);
    assert.equal(status, 1, stdout);
    assert.match(stdout, /AAA: split of 40 on 2021-08-02 is not reflected in the prices/);
    assert.match(stdout, /S1A\.SI: check window 2019-12-30 to 2022-06-30 is not inside the published window 2020-01-02 to 2022-06-30/);
  });

  it('passes a check over a covered sub-window when the provider return matches the engine', () => {
    const dir = fresh();
    const from = '2021-01-04';
    const aaa = JSON.parse(readFileSync(join(dir, 'universe.json'), 'utf8')).find((s) => s.symbol === 'AAA');
    const prices = parsePrices(readFileSync(join(dir, 'prices/AAA.csv'), 'utf8'), 'AAA');
    const events = parseEvents(readFileSync(join(dir, 'events/AAA.csv'), 'utf8'), 'AAA');
    const market = { securities: new Map([['AAA', { security: aaa, prices: prices.value, events: events.value }]]), fx: new Map() };
    const result = adjustedCloseReturn(market, 'AAA', from, aaa.last_date);
    assert.equal(result.ok, true, result.message);
    assert.notEqual(result.totalReturn, aaa.check.provider_total_return, 'the sub-window must differ from the full window');
    editIn(dir, 'universe.json', (text) => text.replace(
      '"from": "2020-01-02",\n      "to": "2022-06-30",\n      "provider_total_return": "-0.035424"',
      `"from": "${from}",\n      "to": "${aaa.last_date}",\n      "provider_total_return": "${result.totalReturn}"`));
    const { status, stdout } = run(dir);
    assert.equal(status, 0, stdout);
    assert.match(stdout, /6 securities, 5 total-return checks, 1 without a check, 0 failures/);
  });

  it('fails on a security with fewer than 20 trading days', () => {
    const dir = fresh();
    editIn(dir, 'prices/LATE.csv', (text) => `${text.split('\n').slice(0, 4).join('\n')}\n`);
    const { status, stdout } = run(dir);
    assert.equal(status, 1, stdout);
    assert.match(stdout, /LATE: 3 trading days, fewer than the minimum 20 trading days of history/);
  });

  it('fails on a garbage status date, a count mismatch and a missing generated_at', () => {
    const garbage = fresh();
    editIn(garbage, 'status.json', (text) => text.replace('"last_price_date": "2022-06-30"', '"last_price_date": "soon"'));
    const badDate = run(garbage);
    assert.equal(badDate.status, 1, badDate.stdout);
    assert.match(badDate.stdout, /status\.json: last_price_date "soon" is not a real YYYY-MM-DD date/);
    assert.equal(badDate.stderr, '');

    const mismatch = fresh();
    editIn(mismatch, 'status.json', (text) => text.replace('"securities": 6', '"securities": 5'));
    const badCount = run(mismatch);
    assert.equal(badCount.status, 1, badCount.stdout);
    assert.match(badCount.stdout, /status\.json: securities 5 does not equal universe\.json count 6/);

    const noGenerated = fresh();
    editIn(noGenerated, 'status.json', (text) => text.replace('  "generated_at": "2022-07-01T00:00:00Z",\n', ''));
    const missing = run(noGenerated);
    assert.equal(missing.status, 1, missing.stdout);
    assert.match(missing.stdout, /status\.json: generated_at is missing/);
  });

  it('fails on missing and out-of-range withholding', () => {
    const missing = fresh();
    editIn(missing, 'universe.json', (text) => text.replace('"withholding": "0.30",', ''));
    const noWithholding = run(missing);
    assert.equal(noWithholding.status, 1, noWithholding.stdout);
    assert.match(noWithholding.stdout, /AAA: invalid withholding undefined/);

    const tooHigh = fresh();
    editIn(tooHigh, 'universe.json', (text) => text.replace('"withholding": "0.30"', '"withholding": "2"'));
    const high = run(tooHigh);
    assert.equal(high.status, 1, high.stdout);
    assert.match(high.stdout, /AAA: invalid withholding "2"/);
  });

  it('fails when distribution disagrees with the stored dividend events', () => {
    const distributing = fresh();
    editIn(distributing, 'events/AAA.csv', (text) => text.split('\n').filter((line) => !line.includes(',dividend,')).join('\n'));
    const noDividends = run(distributing);
    assert.equal(noDividends.status, 1, noDividends.stdout);
    assert.match(noDividends.stdout, /AAA: listed as distributing but no dividend events are stored/);

    const accumulating = fresh();
    editIn(accumulating, 'events/BBB.csv', (text) => text.replace('2021-04-12,split,0.1\n', '2021-04-12,split,0.1\n2021-04-12,dividend,0.5\n'));
    const withDividends = run(accumulating);
    assert.equal(withDividends.status, 1, withDividends.stdout);
    assert.match(withDividends.stdout, /BBB: listed as accumulating but 1 dividend event is stored/);
  });

  it('fails cleanly on malformed JSON, an empty universe and a missing file', () => {
    const malformed = fresh();
    writeFileSync(join(malformed, 'universe.json'), '{not json');
    const badJson = run(malformed);
    assert.equal(badJson.status, 1, badJson.stdout);
    assert.match(badJson.stdout, /universe\.json:/);
    assert.equal(badJson.stderr, '');
    assert.doesNotMatch(badJson.stdout, /\n\s+at /);

    const emptyUniverse = fresh();
    writeFileSync(join(emptyUniverse, 'universe.json'), '[]');
    const empty = run(emptyUniverse);
    assert.equal(empty.status, 1, empty.stdout);
    assert.match(empty.stdout, /universe\.json: must publish at least one security/);

    const bare = mkdtempSync(join(tmpdir(), 'check-data-'));
    freshDirs.push(bare);
    const missingFile = run(bare);
    assert.equal(missingFile.status, 1, missingFile.stdout);
    assert.match(missingFile.stdout, /universe\.json: ENOENT/);
    assert.equal(missingFile.stderr, '');
  });

  it('fails on an isolated price spike in published prices', () => {
    const dir = fresh();
    editIn(dir, 'prices/LATE.csv', (text) => {
      const lines = text.trimEnd().split('\n');
      const [date, close] = lines[100].split(',');
      lines[100] = `${date},${(Number(close) * 4).toFixed(4)}`;
      return `${lines.join('\n')}\n`;
    });
    const { status, stdout } = run(dir);
    assert.equal(status, 1, stdout);
    assert.match(stdout, /LATE: isolated price spike on /);
  });

  it('accepts a large move that no split explains', () => {
    cpSync(SYNTHETIC, broken, { recursive: true });
    edit('prices/LATE.csv', (text) =>
      text.replace(/^(2021-(?:09|1\d)-\d\d|2022-.*),(\d+\.\d+)$/gm, (_, day, close) => `${day},${(close / 2).toFixed(4)}`));
    const { status, stdout } = run(broken);
    assert.equal(status, 0, stdout);
  });
});
