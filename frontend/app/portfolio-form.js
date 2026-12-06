import { createCombobox } from './combobox.js';
import { catalog } from './data.js';
import { h, uid } from './dom.js';
import { checkEntry } from './entry.js';
import { shortNameOf } from './names.js';
import { suggestPrice } from './price-prefill.js';
import { fieldError } from './ui.js';

function textField(id, label, attrs) {
  const input = h('input', { id, type: 'text', autocomplete: 'off', 'aria-describedby': `${id}-err`, ...attrs });
  const error = fieldError(`${id}-err`);
  const labelEl = h('label', { for: id }, label);
  return { el: h('div', { class: 'field' }, labelEl, input, error), input, error, labelEl };
}

function sideChoice(id, onChange) {
  const make = (value, text, checked) => h('label', { class: 'segment' },
    h('input', { type: 'radio', name: `${id}-side`, value, checked, onChange: () => onChange(value) }), h('span', null, text));
  return h('fieldset', { class: 'segmented' }, h('legend', null, 'What did you do?'),
    h('div', { class: 'segment-row' }, make('buy', 'Bought', true), make('sell', 'Sold', false)));
}

function showErrors(fields, errors) {
  for (const [field, node] of Object.entries(fields)) {
    node.textContent = errors[field] ?? '';
    node.hidden = !errors[field];
  }
}

function submitLabel(state) {
  if (state.editing) return 'Save changes';
  return state.side === 'buy' ? 'Add purchase' : 'Add sale';
}

function readEntry(state, fields) {
  return checkEntry({
    id: state.editing ?? undefined,
    side: state.side,
    symbol: state.symbol,
    date: fields.date.input.value,
    shares: fields.shares.input.value,
    price: fields.price.input.value,
    fees: fields.fees.input.value,
  });
}

/**
 * Form for one purchase or sale. `onSave(entry)` runs when it is valid.
 * `load(entry)` fills it for editing, `reset()` clears it.
 */
export function createEntryForm({ onSave, onCancel }) {
  const id = uid('entry');
  const state = { side: 'buy', symbol: '', editing: null, priceTouched: false };
  const combo = createCombobox({
    label: 'Investment',
    placeholder: 'Search by name or symbol',
    onSelect: (symbol) => { state.symbol = symbol; refreshPrice(); },
  });
  const symbolError = fieldError(`${id}-symbol-err`);
  const date = textField(`${id}-date`, 'Date', { type: 'date', onChange: () => refreshPrice() });
  const shares = textField(`${id}-shares`, 'Number of shares', { inputmode: 'decimal' });
  const price = textField(`${id}-price`, 'Price per share', {
    inputmode: 'decimal',
    onInput: () => { state.priceTouched = true; },
  });
  const fees = textField(`${id}-fees`, 'Fees (optional)', { inputmode: 'decimal' });
  const priceHint = h('p', { class: 'price-hint', 'aria-live': 'polite' });
  const submit = h('button', { type: 'submit', class: 'btn btn-primary' }, 'Add purchase');
  const cancel = h('button', {
    type: 'button', class: 'btn', hidden: true, onClick: () => { reset(); onCancel(); },
  }, 'Cancel');
  const side = sideChoice(id, (value) => { state.side = value; labels(); });
  const fields = { symbol: symbolError, date: date.error, shares: shares.error, price: price.error, fees: fees.error };

  function labels() {
    const currency = catalog.bySymbol.get(state.symbol)?.currency;
    const suffix = currency ? ` (${currency})` : '';
    price.labelEl.textContent = `Price per share${suffix}`;
    fees.labelEl.textContent = `Fees${suffix} (optional)`;
    submit.textContent = submitLabel(state);
  }

  async function refreshPrice() {
    labels();
    priceHint.textContent = '';
    const { symbol } = state;
    if (!symbol || !date.input.value || state.priceTouched) return;
    const { close, hint } = await suggestPrice(symbol, date.input.value);
    if (symbol !== state.symbol || state.priceTouched) return;
    if (close) price.input.value = close;
    priceHint.textContent = hint;
  }

  const show = (errors) => showErrors(fields, errors);

  function reset() {
    Object.assign(state, { symbol: '', editing: null, priceTouched: false });
    for (const field of [date, shares, price, fees]) field.input.value = '';
    combo.setText('');
    priceHint.textContent = '';
    cancel.hidden = true;
    show({});
    labels();
  }

  function load(entry) {
    Object.assign(state, { side: entry.side, symbol: entry.symbol, editing: entry.id });
    state.priceTouched = Boolean(entry.price);
    date.input.value = entry.date;
    shares.input.value = entry.shares;
    price.input.value = entry.price;
    fees.input.value = entry.fees;
    combo.setText(shortNameOf(entry.symbol));
    side.querySelector(`input[value=${entry.side}]`).checked = true;
    cancel.hidden = false;
    show({});
    labels();
    combo.focus();
  }

  function submitForm(event) {
    event.preventDefault();
    const { entry, errors } = readEntry(state, { date, shares, price, fees });
    show(errors ?? {});
    if (!entry) return;
    onSave(entry);
    reset();
  }

  const el = h('form', { class: 'form', novalidate: true, 'aria-label': 'Add a purchase or sale', onSubmit: submitForm },
    h('h2', { class: 'step' }, 'Add a purchase or sale'), side, h('div', null, combo.el, symbolError),
    h('div', { class: 'form-grid two' }, date.el, shares.el),
    h('div', { class: 'form-grid two' }, h('div', null, price.el, priceHint), h('div', null, fees.el)),
    h('div', { class: 'form-actions' }, submit, cancel));
  labels();
  return { el, load, reset, focus: combo.focus };
}
