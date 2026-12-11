import { percent } from './format.js';

const LISTING = { US: 'US', SG: 'Singapore', GB: 'London' };

/** One withholding sentence, identical on every surface that shows it. */
export function withholdingText(security) {
  const rate = Number(security?.withholding ?? 0);
  if (rate > 0) {
    const pct = percent(rate).replace('.0', '');
    const place = LISTING[security.country];
    return place
      ? `${pct} dividend withholding in this simple model, as for a Singapore investor in a ${place} listing.`
      : `${pct} dividend withholding in this simple model for this listing.`;
  }
  if (security?.country === 'GB') {
    return '0% dividend withholding in this simple model for a London listing. '
      + 'The country the dividend income comes from is not stored, so it is unknown here.';
  }
  if (security?.country === 'SG') {
    return '0% dividend withholding in this simple model for a Singapore listing.';
  }
  return '0% dividend withholding in this simple model for this listing.';
}

export const DIVIDEND_TIMING_TEXT = 'Dividends are credited on the ex-date in this model. '
  + 'No pay date is stored, so we do not claim pay-date timing.';

/** Payout type from stored history only. Accumulating is inferred, never documented fact. */
export function payoutText(security) {
  return security?.distribution === 'accumulating'
    ? 'Payout type: accumulating (inferred, because no dividends were paid in the stored dividend history).'
    : 'Payout type: distributing (dividends were paid in the stored dividend history).';
}

export function dividendTimingText(security) {
  return security?.distribution === 'accumulating'
    ? 'No dividends were paid in the stored dividend history, so this security looks accumulating (inferred).'
    : DIVIDEND_TIMING_TEXT;
}
