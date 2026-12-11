// Calendar helpers on ISO strings. No financial rules live here.
const pad = (n) => String(n).padStart(2, '0');

export const monthOf = (iso) => iso.slice(0, 7);

export const dayOf = (iso) => iso.slice(8, 10);

/** True only for a real calendar date written YYYY-MM-DD. */
export function isIsoDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso ?? '')) return false;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso;
}

export function lastDayOfMonth(ym) {
  const [year, month] = ym.split('-').map(Number);
  return `${ym}-${pad(new Date(Date.UTC(year, month, 0)).getUTCDate())}`;
}

export function shiftMonths(ym, delta) {
  const [year, month] = ym.split('-').map(Number);
  const index = year * 12 + (month - 1) + delta;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

export function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}
