import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  dividendTimingText, payoutText, taxRegimeBullets, withholdingText,
} from '../../frontend/app/tax.js';

const security = (patch) => ({
  symbol: 'PROBE', country: 'US', distribution: 'distributing', withholding: '0.30', ...patch,
});
const UNKNOWN_SOURCE = 'The country the dividend income comes from is not stored, so it is unknown here.';

describe('withholdingText', () => {
  it('renders valid rates as before, including 0.15', () => {
    assert.equal(withholdingText(security({})),
      '30% dividend withholding in this simple model, as for a Singapore investor in a US listing.');
    assert.equal(withholdingText(security({ withholding: '0.15' })),
      '15% dividend withholding in this simple model, as for a Singapore investor in a US listing.');
    assert.equal(withholdingText(security({ country: 'SG', withholding: '0' })),
      '0% dividend withholding in this simple model for a Singapore listing.');
    assert.equal(withholdingText(security({ country: 'GB', withholding: '0' })),
      `0% dividend withholding in this simple model for a London listing. ${UNKNOWN_SOURCE}`);
  });

  it('always includes the unknown-source sentence for GB listings at any valid rate', () => {
    assert.equal(withholdingText(security({ country: 'GB', withholding: '0.15' })),
      `15% dividend withholding in this simple model, as for a Singapore investor in a London listing. ${UNKNOWN_SOURCE}`);
  });

  it('asserts no rate for missing, non-numeric, negative or over-1 withholding in any country', () => {
    const invalid = [undefined, null, 'abc', '2', '-0.30', 0.3, ''];
    for (const country of ['US', 'SG', 'GB', 'XX']) {
      for (const withholding of invalid) {
        const text = withholdingText(security({ country, withholding }));
        assert.doesNotMatch(text, /\d+%/, `${country} ${JSON.stringify(withholding)}: ${text}`);
        assert.match(text, /unknown/, `${country} ${JSON.stringify(withholding)}: ${text}`);
      }
      const gb = withholdingText(security({ country, withholding: '2' }));
      if (country === 'GB') assert.ok(gb.includes(UNKNOWN_SOURCE), gb);
      else assert.ok(!gb.includes(UNKNOWN_SOURCE), gb);
    }
    assert.doesNotMatch(withholdingText(undefined), /\d+%/);
    assert.doesNotMatch(withholdingText(null), /\d+%/);
  });
});

describe('payout wording', () => {
  it('softens preview claims to listed-as wording without loaded evidence', () => {
    assert.equal(payoutText(security({ distribution: 'accumulating' })),
      'Payout type: listed as accumulating in the catalog (the stored dividend history is not checked in this preview).');
    assert.equal(payoutText(security({})),
      'Payout type: listed as distributing in the catalog (the stored dividend history is not checked in this preview).');
  });

  it('derives claims from loaded dividend evidence when given', () => {
    assert.match(payoutText(security({ distribution: 'accumulating' }), true), /distributing \(dividends appear/);
    assert.match(payoutText(security({}), false), /accumulating \(inferred, because no dividends appear/);
    assert.match(dividendTimingText(security({ distribution: 'accumulating' }), true),
      /credited on the ex-date/);
    assert.match(dividendTimingText(security({}), false), /looks accumulating \(inferred\)/);
    assert.match(dividendTimingText(security({ distribution: 'accumulating' })),
      /listed as accumulating in the catalog/);
  });
});

describe('taxRegimeBullets', () => {
  it('splits About sentences per regime via withholdingText', () => {
    const universe = [
      security({ symbol: 'AAPL', withholding: '0.30' }),
      security({ symbol: 'D05.SI', country: 'SG', withholding: '0' }),
      security({ symbol: 'VUSA.L', country: 'GB', withholding: '0' }),
    ];
    const bullets = taxRegimeBullets(universe);
    assert.equal(bullets.length, 3);
    for (const entry of universe) {
      assert.ok(bullets.some((bullet) => bullet.includes(withholdingText(entry))), bullets.join(' '));
    }
    assert.match(bullets[0], /^US listings:/);
    assert.match(bullets[2], /^London listings:/);
  });

  it('follows mutated rates instead of a hardcoded rate', () => {
    const universe = [
      security({ symbol: 'QQQ', withholding: '0.15' }),
      security({ symbol: 'AAPL', withholding: '0.30' }),
      security({ symbol: 'VUSA.L', country: 'GB', withholding: '0.15' }),
    ];
    const text = taxRegimeBullets(universe).join(' ');
    assert.ok(text.includes('15% dividend withholding in this simple model, as for a Singapore investor in a US listing.'));
    assert.ok(text.includes(withholdingText(universe[2])));
  });

  it('invents no numbers when no catalog is available', () => {
    assert.deepEqual(taxRegimeBullets([]), []);
  });
});
