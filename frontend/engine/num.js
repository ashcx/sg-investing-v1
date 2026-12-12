import Decimal from '../vendor/decimal.mjs';

export const MAX_SIGNIFICANT_DIGITS = 28;
export const Dec = Decimal.clone({ precision: MAX_SIGNIFICANT_DIGITS, rounding: Decimal.ROUND_HALF_EVEN });
export const ZERO = new Dec(0);
export const ONE = new Dec(1);

const DECIMAL_TEXT = /^\d+(\.\d+)?$/;

/** Significant digits in a decimal text; leading zeros do not count. */
export function significantDigits(text) {
  return text.replace('.', '').replace(/^0+/, '').length;
}

export function isDecimalText(value) {
  return typeof value === 'string' && DECIMAL_TEXT.test(value) && significantDigits(value) <= MAX_SIGNIFICANT_DIGITS;
}

function fixed(value, places) {
  const text = value.toFixed(places, Dec.ROUND_HALF_EVEN);
  return /^-0(\.0+)?$/.test(text) ? text.slice(1) : text;
}

export function money(value) {
  return fixed(value, 2);
}

export function fraction(value) {
  return fixed(value, 6);
}
