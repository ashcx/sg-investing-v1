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
  after(() => rmSync(broken, { recursive: true, force: true }));

  it('passes the synthetic dataset', () => {
    const { status, stdout } = run(SYNTHETIC);
    assert.equal(status, 0, stdout);
    assert.match(stdout, /6 securities, 5 total-return checks, 1 without a check, 0 failures/);
  });

  it('fails on a missing split, a wrong provider return and a price gap', () => {
    cpSync(SYNTHETIC, broken, { recursive: true });
    const edit = (file, change) => writeFileSync(join(broken, file), change(readFileSync(join(broken, file), 'utf8')));
    edit('events/AAA.csv', (text) => text.replace('2021-08-02,split,4\n', ''));
    edit('universe.json', (text) => text.replace('"provider_total_return": "0.329634"', '"provider_total_return": "0.40"'));
    edit('prices/LATE.csv', (text) => text.replace(/^2021-0[56]-.*\n/gm, ''));
    const { status, stdout } = run(broken);
    assert.equal(status, 1, stdout);
    assert.match(stdout, /AAA: unexplained -75\.8% move on 2021-08-02/);
    assert.match(stdout, /AAA: total return .* differs from provider/);
    assert.match(stdout, /S1A\.SI: total return 0\.329739 differs from provider 0\.40/);
    assert.match(stdout, /LATE: 62-day gap in prices before 2021-07-01/);
  });
});
