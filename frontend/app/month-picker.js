import { catalog } from './data.js';
import { h, uid } from './dom.js';
import { monthName } from './format.js';
import { inputs, latestMonth, setMonth } from './state.js';

function yearRange() {
  const first = Math.min(...catalog.universe.map((s) => Number(s.first_date.slice(0, 4))));
  const last = Number(latestMonth(catalog.status).slice(0, 4));
  return Array.from({ length: last - first + 1 }, (_, i) => last - i);
}

/** A month and a year chooser that works on every phone. `which` is "from" or "to". */
export function createMonthPicker({ label, which, onChange }) {
  const id = uid('month');
  const latest = latestMonth(catalog.status);
  const month = h('select', { id: `${id}-m`, 'aria-label': `${label} month` },
    Array.from({ length: 12 }, (_, i) => h('option', { value: String(i + 1).padStart(2, '0') }, monthName(i + 1))));
  const year = h('select', { id: `${id}-y`, 'aria-label': `${label} year` },
    yearRange().map((y) => h('option', { value: String(y) }, String(y))));

  function read() {
    setMonth(which, `${year.value}-${month.value}`, latest);
    sync();
    onChange();
  }

  function sync() {
    const [y, m] = inputs[which].split('-');
    year.value = y;
    month.value = m;
    for (const option of month.options) option.disabled = `${y}-${option.value}` > latest;
  }

  month.addEventListener('change', read);
  year.addEventListener('change', read);
  const el = h('div', { class: 'month-picker', role: 'group', 'aria-label': label },
    h('span', { class: 'field-label', 'aria-hidden': 'true' }, label), h('div', { class: 'month-row' }, month, year));
  sync();
  return { el, sync };
}
