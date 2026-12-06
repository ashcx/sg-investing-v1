// Turn engine output into text. Formatting only, no maths on money.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MINUS = '−';

function group(number, decimals) {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(number));
}

/** "S$34,210" or "-S$120". Pass signed to add "+" to gains. */
export function sgd(value, { decimals = 0, signed = false } = {}) {
  const number = Number(value);
  if (value === null || value === undefined || Number.isNaN(number)) return '—';
  const rounded = Number(number.toFixed(decimals));
  let sign = '';
  if (rounded < 0) sign = MINUS;
  else if (signed && rounded > 0) sign = '+';
  return `${sign}S$${group(rounded, decimals)}`;
}

/** Ratio "0.1194" becomes "11.9%". */
export function percent(ratio, { signed = false } = {}) {
  const number = Number(ratio);
  if (ratio === null || ratio === undefined || Number.isNaN(number)) return '—';
  const text = (number * 100).toFixed(1);
  if (Number(text) < 0) return `${MINUS}${text.slice(1)}%`;
  return `${signed && Number(text) > 0 ? '+' : ''}${text}%`;
}

export function plain(value, maxDecimals = 4) {
  const number = Number(value);
  if (Number.isNaN(number)) return '—';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: maxDecimals }).format(number);
}

/** "2026-12-04" becomes "4 Dec 2026". */
export function longDate(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

/** "2016-01" or "2016-01-15" becomes "Jan 2016". */
export function monthLabel(iso) {
  const [year, month] = iso.split('-').map(Number);
  return `${MONTHS[month - 1]} ${year}`;
}

/** A share price: at least 2 decimals, at most 4. */
export function priceText(value) {
  const number = Number(value);
  if (Number.isNaN(number)) return '\u2014';
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(number);
}

export const monthName = (month) => MONTHS[month - 1];

export function compactSgd(value) {
  const number = Number(value);
  if (Math.abs(number) >= 1_000_000) return `S$${(number / 1_000_000).toFixed(1).replace(/\.0$/, '')}m`;
  if (Math.abs(number) >= 1000) return `S$${(number / 1000).toFixed(number % 1000 === 0 ? 0 : 1)}k`;
  return `S$${Math.round(number)}`;
}

export function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}
