import { catalog } from './data.js';
import { isIsoDate } from './dates.js';
import { h, uid } from './dom.js';
import { monthName } from './format.js';
import { inputs, latestMonth, setDate, setMonth } from './state.js';
import { fieldError } from './ui.js';

function yearRange() {
  const first = Math.min(...catalog.universe.map((s) => Number(s.first_date.slice(0, 4))));
  const last = Number(latestMonth(catalog.status).slice(0, 4));
  return Array.from({ length: last - first + 1 }, (_, i) => last - i);
}

/**
 * One ISO date state per bound (`which` is "from" or "to"), rendered as a
 * month/year chooser and an exact-day input that stay in sync both ways.
 */
export function createMonthPicker({ label, which, onChange }) {
  const id = uid('month');
  const latest = latestMonth(catalog.status);
  const latestDate = catalog.status.last_price_date;
  const month = h('select', { id: `${id}-m`, 'aria-label': `${label} month` },
    Array.from({ length: 12 }, (_, i) => h('option', { value: String(i + 1).padStart(2, '0') }, monthName(i + 1))));
  const year = h('select', { id: `${id}-y`, 'aria-label': `${label} year` },
    yearRange().map((y) => h('option', { value: String(y) }, String(y))));
  const exact = h('input', {
    type: 'date', id: `${id}-exact`, 'aria-label': `${label} exact date`, max: latestDate,
    'aria-describedby': `${id}-exact-err`,
  });
  const exactErrorEl = fieldError(`${id}-exact-err`);
  exactErrorEl.classList.add('exact-date-error');
  let exactError = '';

  function ensureYear(value) {
    if (!/^\d{4}$/.test(value ?? '') || [...year.options].some((option) => option.value === value)) return;
    const option = h('option', { value }, value);
    const next = [...year.options].find((candidate) => Number(candidate.value) < Number(value));
    if (next) year.insertBefore(option, next);
    else year.append(option);
  }

  function read() {
    if (!/^\d{4}$/.test(year.value) || !/^\d{2}$/.test(month.value)) {
      sync();
      return;
    }
    exactError = '';
    setMonth(which, `${year.value}-${month.value}`, latest);
    sync();
    onChange();
  }

  function readExact() {
    if (!isIsoDate(exact.value)) {
      exactError = 'Check the date. That day does not exist, so we kept your last valid date.';
      sync();
      return;
    }
    exactError = '';
    setDate(which, exact.value, latestDate);
    sync();
    onChange();
  }

  function sync() {
    const current = inputs[which];
    const [y, m] = current.split('-');
    ensureYear(y);
    year.value = y;
    month.value = m;
    for (const option of month.options) option.disabled = `${y}-${option.value}` > latest;
    exact.value = current.length === 7 ? `${current}-01` : current;
    exactErrorEl.textContent = exactError;
    exactErrorEl.hidden = !exactError;
    exact.toggleAttribute('aria-invalid', Boolean(exactError));
  }

  month.addEventListener('change', read);
  year.addEventListener('change', read);
  exact.addEventListener('change', readExact);
  const el = h('div', { class: 'month-picker', role: 'group', 'aria-label': label },
    h('span', { class: 'field-label', 'aria-hidden': 'true' }, label),
    h('div', { class: 'month-row' }, month, year),
    h('div', { class: 'exact-row' },
      h('label', { for: `${id}-exact`, class: 'hint-text' }, 'Or pick an exact day'),
      exact, exactErrorEl));
  sync();
  return { el, sync };
}
