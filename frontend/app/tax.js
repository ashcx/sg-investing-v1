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
