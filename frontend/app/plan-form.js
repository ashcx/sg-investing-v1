import { h, uid } from './dom.js';
import { createMonthPicker } from './month-picker.js';
import { amountOf, inputs, validate } from './state.js';
import { fieldError } from './ui.js';

function segmented({ name, legend, options, current, onPick }) {
  const radios = options.map(([value, text]) => {
    const input = h('input', { type: 'radio', name, value, checked: value === current, onChange: () => onPick(value) });
    return h('label', { class: 'segment' }, input, h('span', null, text));
  });
  return h('fieldset', { class: 'segmented' }, h('legend', null, legend), h('div', { class: 'segment-row' }, radios));
}

function prettyAmount(text) {
  const clean = amountOf(text);
  if (!clean) return text;
  const [whole, cents] = clean.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${grouped}${cents === '00' ? '' : `.${cents}`}`;
}

let modeNotePinned = false;

function moneyText(text) {
  return amountOf(text) ? `S$${prettyAmount(text)}` : 'not set yet';
}

function moneyField({ label, hint, id, errorId, onInput }) {
  const input = h('input', {
    id, type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-describedby': errorId, onInput,
    onBlur: () => { input.value = prettyAmount(input.value); },
  });
  const el = h('div', { class: 'field' }, h('label', { for: id }, label),
    h('div', { class: 'money' }, h('span', { 'aria-hidden': 'true' }, 'S$'), input), hint);
  return { el, input };
}

/**
 * Amount, how often, and dates. It reads and writes the shared `inputs`.
 * `onChange` fires after every edit. `refresh()` redraws from `inputs` and returns the field errors.
 */
export function createPlanForm({ onChange, minSymbols = 1 }) {
  const id = uid('plan');
  const amount = moneyField({ label: 'Amount', id: `${id}-amount`, errorId: `${id}-amount-err`, onInput: () => {
    inputs[inputs.mode === 'monthly' ? 'monthlyAmount' : 'onceAmount'] = amount.input.value;
    updateErrors();
    onChange();
  } });
  const start = moneyField({ label: 'Starting amount (optional)', id: `${id}-start`, errorId: `${id}-start-err`, onInput: () => {
    inputs.startAmount = start.input.value;
    updateErrors();
    onChange();
  } });
  const errors = { amount: fieldError(`${id}-amount-err`), start: fieldError(`${id}-start-err`), range: fieldError(`${id}-range-err`) };
  const modeNote = h('p', { class: 'mode-note hint-text', hidden: true });
  const mode = segmented({
    name: `${id}-mode`,
    legend: 'How do you invest?',
    options: [['once', 'Once'], ['monthly', 'Every month']],
    current: inputs.mode,
    onPick: (value) => {
      inputs.mode = value;
      modeNotePinned = true;
      refresh();
      onChange();
    },
  });
  const from = createMonthPicker({ label: 'From', which: 'from', onChange: () => { refresh(); onChange(); } });
  const to = createMonthPicker({ label: 'To', which: 'to', onChange: () => { refresh(); onChange(); } });
  const reinvest = h('input', { type: 'checkbox', id: `${id}-reinvest`, checked: inputs.reinvest, onChange: () => {
    inputs.reinvest = reinvest.checked;
    onChange();
  } });
  const advanced = h('details', { class: 'advanced' }, h('summary', null, 'Advanced'),
    h('div', { class: 'checkbox' }, reinvest, h('label', { for: `${id}-reinvest` }, 'Reinvest dividends')),
    h('p', { class: 'hint-text' }, 'When on, dividends are used to buy more of the same investment. When off, they are kept as cash.'));
  const dates = h('div', { class: 'dates' }, from.el, to.el);
  const fromBadge = h('p', { class: 'from-badge hint-text', hidden: true });
  const el = h('div', { class: 'plan-form' }, mode, modeNote, amount.el, errors.amount, start.el, errors.start, dates, fromBadge, errors.range, advanced);

  function setInvalid(input, invalid) {
    if (invalid) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function updateErrors() {
    refreshNote();
    const found = validate(minSymbols);
    const show = { amount: found.amount, start: found.startAmount, range: found.range };
    for (const [key, node] of Object.entries(errors)) {
      node.textContent = show[key] ?? '';
      node.hidden = !show[key];
    }
    setInvalid(amount.input, Boolean(found.amount));
    setInvalid(start.input, Boolean(found.startAmount));
    return found;
  }

  function refreshNote() {
    if (!modeNotePinned) return;
    modeNote.textContent = inputs.mode === 'monthly'
      ? `Now monthly: ${moneyText(inputs.monthlyAmount)} each month. Your once amount stays ${moneyText(inputs.onceAmount)}.`
      : `Back to once: ${moneyText(inputs.onceAmount)}. Your monthly amount stays ${moneyText(inputs.monthlyAmount)} each month.`;
    modeNote.hidden = false;
  }

  function refresh() {
    refreshNote();
    const monthly = inputs.mode === 'monthly';
    amount.el.querySelector('label').textContent = monthly ? 'Amount each month' : 'Amount';
    amount.input.value = prettyAmount(monthly ? inputs.monthlyAmount : inputs.onceAmount);
    start.input.value = prettyAmount(inputs.startAmount);
    start.el.hidden = !monthly;
    from.sync();
    to.sync();
    reinvest.checked = inputs.reinvest;
    return updateErrors();
  }

  refresh();
  return {
    el, refresh,
    setFromBadge: (text) => { fromBadge.textContent = text ?? ''; fromBadge.hidden = !text; },
  };
}
