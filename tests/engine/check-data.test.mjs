import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';

const SYNTHETIC = 'tests/fixtures/synthetic';
const run = (dir) => spawnSync(process.execPath, ['tools/check-data.mjs', dir], { encoding: 'utf8' });

describe('check-data', () => {
  const broken = mkdtempSync(join(tmpdir(), 'check-data-'));
  const edit = (file, change) => writeFileSync(join(broken, file), change(readFileSync(join(broken, file), 'utf8')));
  after(() => rmSync(broken, { recursive: true, force: true }));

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
    edit('universe.json', (text) => text.replace('"from": "2020-01-02",\n      "to": "2022-06-30",\n      "provider_total_return": "0.329634"', '"from": "2020-01-03",\n      "to": "2022-06-30",\n      "provider_total_return": "0.329634"'));
    const { status, stdout } = run(broken);
    assert.equal(status, 1, stdout);
    assert.match(stdout, /AAA: split of 40 on 2021-08-02 is not reflected in the prices/);
    assert.match(stdout, /S1A\.SI: check window 2020-01-03 to 2022-06-30 is not the published window/);
  });

  it('accepts a large move that no split explains', () => {
    cpSync(SYNTHETIC, broken, { recursive: true });
    edit('prices/LATE.csv', (text) =>
      text.replace(/^(2021-(?:09|1\d)-\d\d|2022-.*),(\d+\.\d+)$/gm, (_, day, close) => `${day},${(close / 2).toFixed(4)}`));
    const { status, stdout } = run(broken);
    assert.equal(status, 0, stdout);
  });
});
