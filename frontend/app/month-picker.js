import { catalog } from './data.js';
import { isIsoDate, lastDayOfMonth } from './dates.js';
import { h, uid } from './dom.js';
import { longDate, monthLabel, monthName } from './format.js';
import { inputs, latestMonth, setDate, setMonth } from './state.js';
import { fieldError } from './ui.js';

function yearRange() {
  const first = Math.min(...catalog.universe.map((s) => Number(s.first_date.slice(0, 4))));
  const last = Number(latestMonth(catalog.status).slice(0, 4));
  return Array.from({ length: last - first + 1 }, (_, i) => last - i);
}

function toEnSg(iso) {
  const full = iso.length === 7 ? `${iso}-01` : iso;
  const [y, m, d] = full.split('-');
  return `${d}/${m}/${y}`;
}

function fromEnSg(text) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [, d, m, y] = match;
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

function resolvedIso(which, current) {
  if (current.length !== 7) return current;
  return which === 'from' ? `${current}-01` : lastDayOfMonth(current);
}

function buildControls(id, label) {
  const month = h('select', { id: `${id}-m`, 'aria-label': `${label} month` },
    Array.from({ length: 12 }, (_, i) => h('option', { value: String(i + 1).padStart(2, '0') }, monthName(i + 1))));
  const year = h('select', { id: `${id}-y`, 'aria-label': `${label} year`, tabindex: '-1' },
    yearRange().map((y) => h('option', { value: String(y) }, String(y))));
  const exact = h('input', {
    type: 'text', id: `${id}-exact`, 'aria-label': `${label} exact date`, tabindex: '-1',
    inputmode: 'numeric', autocomplete: 'off', placeholder: 'dd/mm/yyyy',
    'aria-describedby': `${id}-exact-err ${id}-resolved`,
  });
  const exactErrorEl = fieldError(`${id}-exact-err`);
  exactErrorEl.classList.add('exact-date-error');
  exactErrorEl.setAttribute('role', 'alert');
  const repair = h('button', { type: 'button', class: 'btn btn-quiet clamp-repair', hidden: true });
  const resolved = h('p', { class: 'resolved-date', id: `${id}-resolved` });
  return { month, year, exact, exactErrorEl, repair, resolved };
}

function ensureYear(year, value) {
  if (!/^\d{4}$/.test(value ?? '') || [...year.options].some((option) => option.value === value)) return;
  const option = h('option', { value }, value);
  const next = [...year.options].find((candidate) => Number(candidate.value) < Number(value));
  if (next) year.insertBefore(option, next);
  else year.append(option);
}

function syncControls(ctx) {
  const { which, controls, latest } = ctx;
  const { month, year, exact, exactErrorEl, repair, resolved } = controls;
  const current = inputs[which];
  const [y, m] = current.split('-');
  ensureYear(year, y);
  year.value = y;
  month.value = m;
  for (const option of month.options) option.disabled = `${y}-${option.value}` > latest;
  exact.value = toEnSg(current);
  resolved.textContent = `${which === 'from' ? 'From' : 'To'} ${longDate(resolvedIso(which, current))}`;
  const message = ctx.exactError || ctx.clampError;
  exactErrorEl.textContent = message;
  exactErrorEl.hidden = !message;
  repair.hidden = !ctx.clampError;
  if (message) exact.setAttribute('aria-invalid', 'true');
  else exact.removeAttribute('aria-invalid');
}

export function createMonthPicker({ label, which, onChange }) {
  const id = uid('month');
  const latest = latestMonth(catalog.status);
  const latestDate = catalog.status.last_price_date;
  const controls = buildControls(id, label);
  const { month, year, exact, exactErrorEl, repair, resolved } = controls;
  const state = { exactError: '', clampError: '', clampKind: '' };
  const sync = () => syncControls({ which, controls, latest, ...state });

  function read() {
    if (!/^\d{4}$/.test(year.value) || !/^\d{2}$/.test(month.value)) return sync();
    state.exactError = '';
    state.clampError = `${year.value}-${month.value}` > latest
      ? `That month is after our latest prices, so we used ${monthLabel(latest)}.` : '';
    state.clampKind = state.clampError ? 'month' : '';
    repair.textContent = `Use ${monthLabel(latest)}`;
    setMonth(which, `${year.value}-${month.value}`, latest);
    sync();
    onChange();
  }

  function readExact() {
    const iso = fromEnSg(exact.value);
    if (!iso || !isIsoDate(iso)) {
      state.exactError = 'Check the date. Type dd/mm/yyyy for a day that exists. We kept your last valid date.';
      state.clampError = '';
      state.clampKind = '';
      return sync();
    }
    state.exactError = '';
    state.clampError = iso > latestDate ? `That day is after our latest prices, so we used ${longDate(latestDate)}.` : '';
    state.clampKind = state.clampError ? 'date' : '';
    repair.textContent = `Use ${longDate(latestDate)}`;
    setDate(which, iso, latestDate);
    sync();
    onChange();
  }

  function applyRepair() {
    const kind = state.clampKind;
    state.exactError = '';
    state.clampError = '';
    state.clampKind = '';
    if (kind === 'month') setMonth(which, latest, latest);
    else setDate(which, latestDate, latestDate);
    sync();
    onChange();
  }

  function transfer(from, to, key) {
    from.addEventListener('keydown', (event) => {
      if (event.key !== key) return;
      event.preventDefault();
      to.focus();
    });
  }

  transfer(month, year, 'ArrowRight');
  transfer(year, exact, 'ArrowRight');
  transfer(year, month, 'ArrowLeft');
  month.addEventListener('change', read);
  year.addEventListener('change', read);
  exact.addEventListener('change', readExact);
  repair.addEventListener('click', applyRepair);
  const el = h('div', { class: 'month-picker', role: 'group', 'aria-label': label },
    h('span', { class: 'field-label', 'aria-hidden': 'true' }, label),
    h('div', { class: 'month-row' }, month, year),
    h('div', { class: 'exact-row' },
      h('label', { for: `${id}-exact`, class: 'hint-text' }, 'Or type an exact day (dd/mm/yyyy)'),
      exact, resolved, exactErrorEl, repair));
  sync();
  return { el, sync };
}
