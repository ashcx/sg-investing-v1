import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { promisify } from 'node:util';
import legacyCatalog from '../../frontend/app/legacy-catalog.json' with { type: 'json' };

const run = promisify(execFile);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('bundled legacy catalog map', () => {
  it('carries its provenance and the recorded counts from the legacy main catalog', () => {
    assert.equal(legacyCatalog.source.file, 'frontend/data/catalog.json');
    assert.equal(legacyCatalog.source.commit, '70fee98088185086884d3bf9789b88ed5943afa0');
    assert.equal(legacyCatalog.source.sha256, '19cd395f6f29723647539b79cb3a3836c6914f9c55899e078d6090fdc7184e3c');
    assert.equal(legacyCatalog.source.catalog_rows, 3257);
    assert.equal(legacyCatalog.source.duplicate_rows, 87);
    assert.equal(legacyCatalog.source.mapped_security_ids, 3170);
    assert.deepEqual(legacyCatalog.source.excluded_security_ids, [
      '0ef6cc6b-7c95-5c01-a172-d81d7fbf36f4',
      '88d0748e-e47b-58ee-8419-68e7137b2637',
    ]);
  });

  it('maps UUIDs to tickers, including securities the e2e fixtures drive', () => {
    const map = legacyCatalog.ticker_by_security_id;
    assert.equal(Object.keys(map).length, 3170);
    assert.equal(map['033fb1d2-3fd4-56d2-a8c3-a83ec4b7e1ee'], 'AAPL');
    assert.equal(map['57080242-2ee5-59f8-8a46-5a3537a2f233'], 'NVDA');
    assert.equal(map['6cfd001d-07dc-44d9-aff8-d6c99b0ee80b'], 'QQQ');
  });

  it('generator refuses a __proto__ security_id that names two tickers, writing nothing', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'legacy-map-'));
    const input = join(dir, 'catalog.json');
    const output = join(dir, 'out.json');
    writeFileSync(input, JSON.stringify({
      securities: [
        { security: { security_id: '__proto__', ticker: 'AAA' } },
        { security: { security_id: '__proto__', ticker: 'BBB' } },
      ],
      excluded_security_ids: [],
    }));
    await assert.rejects(
      run(process.execPath, ['tools/generate-legacy-map.mjs', input, output, 'deadbeef'], { cwd: process.cwd() }),
      (error) => {
        assert.equal(error.code, 1);
        assert.match(error.stderr, /security_id __proto__ names two tickers/);
        return true;
      },
    );
    assert.equal(existsSync(output), false);
  });

  it('keys are UUIDs, values are tickers, and excluded ids stay unmapped', () => {
    const map = legacyCatalog.ticker_by_security_id;
    for (const [securityId, ticker] of Object.entries(map)) {
      assert.match(securityId, UUID);
      assert.equal(typeof ticker, 'string');
      assert.ok(ticker.length > 0 && ticker === ticker.trim());
    }
    for (const excluded of legacyCatalog.source.excluded_security_ids) {
      assert.equal(Object.hasOwn(map, excluded), false);
    }
  });
});
