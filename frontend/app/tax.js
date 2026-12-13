import { isDecimalText } from '../engine/index.js';
import { percent } from './format.js';

const LISTING = { US: 'US', SG: 'Singapore', GB: 'London' };
const UNKNOWN_SOURCE_COUNTRY = 'The country the dividend income comes from is not stored, so it is unknown here.';

function validWithholding(value) {
  if (!isDecimalText(value)) return false;
  return Number(value) <= 1;
}

export function withholdingText(security) {
  const gbUnknown = security?.country === 'GB' ? ` ${UNKNOWN_SOURCE_COUNTRY}` : '';
  if (!validWithholding(security?.withholding)) {
    return 'Dividend withholding is not stored in a usable form here, so the rate is unknown in this simple model.'
      + gbUnknown;
  }
  const rate = Number(security.withholding);
  if (rate > 0) {
    const pct = percent(rate).replace('.0', '');
    const place = LISTING[security.country];
    const sentence = place
      ? `${pct} dividend withholding in this simple model, as for a Singapore investor in a ${place} listing.`
      : `${pct} dividend withholding in this simple model for this listing.`;
    return sentence + gbUnknown;
  }
  if (security.country === 'GB') {
    return `0% dividend withholding in this simple model for a London listing.${gbUnknown}`;
  }
  if (security.country === 'SG') {
    return '0% dividend withholding in this simple model for a Singapore listing.';
  }
  return '0% dividend withholding in this simple model for this listing.';
}

export const WITHHOLDING_FOOTNOTE_MARKER = '*';

export function listingLabel(security) {
  return { US: 'US listing', SG: 'Singapore listing', GB: 'London listing' }[security?.country] ?? 'listing';
}

export function optionBadgeText(security) {
  const listing = listingLabel(security);
  if (!validWithholding(security?.withholding)) return `${listing} · tax unknown in this model`;
  return `${listing} · ${percent(Number(security.withholding)).replace('.0', '')} in this model`;
}

export function taxShortText(security) {
  if (!validWithholding(security?.withholding)) return 'Dividend tax is unknown in this model.';
  return `${percent(Number(security.withholding)).replace('.0', '')} dividend withholding in this model.`;
}

export function withholdingToken(security) {
  if (!validWithholding(security?.withholding)) return `unknown${WITHHOLDING_FOOTNOTE_MARKER}`;
  return `${percent(Number(security.withholding)).replace('.0', '')}${WITHHOLDING_FOOTNOTE_MARKER}`;
}

export function taxRegimeBullets(universe) {
  const regimes = [['US', 'US listings'], ['SG', 'Singapore listings'], ['GB', 'London listings']];
  const bullets = regimes.flatMap(([country, label]) => {
    const texts = [...new Set(universe
      .filter((entry) => entry.country === country)
      .map((entry) => withholdingText(entry)))];
    return texts.length ? [`${label}: ${texts.join(' ')}`] : [];
  });
  const others = universe.filter((entry) => !['US', 'SG', 'GB'].includes(entry.country));
  if (others.length) {
    const texts = [...new Set(others.map((entry) => withholdingText(entry)))];
    bullets.push(`Other listings: ${texts.join(' ')}`);
  }
  return bullets;
}

export const DIVIDEND_TIMING_TEXT = 'Dividends are credited on the ex-date in this model. '
  + 'No pay date is stored, so we do not claim pay-date timing.';

export function payoutText(security, hasStoredDividends = null) {
  if (hasStoredDividends === true) {
    return 'Payout type: distributing (dividends appear in the stored dividend history).';
  }
  if (hasStoredDividends === false) {
    return 'Payout type: accumulating (inferred, because no dividends appear in the stored dividend history).';
  }
  return security?.distribution === 'accumulating'
    ? 'Payout type: listed as accumulating in the catalog (the stored dividend history is not checked in this preview).'
    : 'Payout type: listed as distributing in the catalog (the stored dividend history is not checked in this preview).';
}

export function dividendTimingText(security, hasStoredDividends = null) {
  if (hasStoredDividends === true) return DIVIDEND_TIMING_TEXT;
  if (hasStoredDividends === false) {
    return 'No dividends appear in the stored dividend history, so this security looks accumulating (inferred).';
  }
  return security?.distribution === 'accumulating'
    ? 'This security is listed as accumulating in the catalog; no stored-history claim is made here.'
    : DIVIDEND_TIMING_TEXT;
}
