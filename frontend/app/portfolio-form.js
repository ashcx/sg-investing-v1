import { createCombobox } from './combobox.js';
import { catalog } from './data.js';
import { h, uid } from './dom.js';
import { checkEntry } from './entry.js';
import { shortNameOf } from './names.js';
import { suggestPrice } from './price-prefill.js';
import { fieldError } from './ui.js';

const LABELS = {
  buy: 'Add purchase',
  sell: 'Add sale',
  dividend: 'Add dividend',
  cash_deposit: 'Add cash in',
  cash_withdrawal: 'Add cash out',
};

function textField(id, label, attrs) {
  const input = h('input', { id, type: 'text', autocomplete: 'off', 'aria-describedby': `${id}-err`, ...attrs });
  const error = fieldError(`${id}-err`);
  const labelEl = h('label', { for: id }, label);
  return { el: h('div', { class: 'field' }, labelEl, input, error), input, error, labelEl };
}

function typeChoice(id, onChange) {
  const make = (value, text, checked) => h('label', { class: 'segment' },
    h('input', { type: 'radio', name: `${id}-side`, value, checked, onChange: () => onChange(value) }), h('span', null, text));
  return h('fieldset', { class: 'segmented' }, h('legend', null, 'What did you do?'),
    h('div', { class: 'segment-row' },
      make('buy', 'Bought', true),
      make('sell', 'Sold', false),
      make('dividend', 'Dividend received', false),
      make('cash_deposit', 'Cash in', false),
      make('cash_withdrawal', 'Cash out', false)));
}


function markInvalid(inputByField, errors) {
  for (const [key, input] of Object.entries(inputByField)) {
    if (key === 'symbol') continue;
    if (errors[key]) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
}

const FIELD_ORDER = ['symbol', 'date', 'shares', 'price', 'fees', 'cashAmount', 'currency'];

function focusFirstInvalid(inputByField, errors) {
  for (const key of FIELD_ORDER) {
    if (errors[key]) { inputByField[key].focus(); return; }
  }
}

function showErrors(fields, errors) {
  for (const [field, node] of Object.entries(fields)) {
    node.textContent = errors[field] ?? '';
    node.hidden = !errors[field];
  }
}

function submitLabel(state) {
  if (state.editing) return 'Save changes';
  return LABELS[state.type] ?? 'Add purchase';
}

function readEntry(state, fields) {
  const base = { id: state.editing ?? undefined, type: state.type, date: fields.date.input.value };
  if (state.type === 'buy' || state.type === 'sell') {
    if (state.gross) {
      return checkEntry({
        ...base,
        symbol: state.symbol,
        shares: fields.shares.input.value,
        cashAmount: fields.amount.input.value,
        currency: fields.currency.input.value,
        fees: fields.fees.input.value,
      });
    }
    return checkEntry({
      ...base,
      symbol: state.symbol,
      shares: fields.shares.input.value,
      price: fields.price.input.value,
      fees: fields.fees.input.value,
    });
  }
  if (state.type === 'dividend') {
    return checkEntry({
      ...base,
      symbol: state.symbol,
      cashAmount: fields.amount.input.value,
      currency: fields.currency.input.value,
      fees: fields.fees.input.value,
    });
  }
  return checkEntry({
    ...base,
    cashAmount: fields.amount.input.value,
    currency: fields.currency.input.value,
  });
}

function entryFields(id, { onDateChange, onPriceInput }) {
  const date = textField(`${id}-date`, 'Date', { type: 'date', onChange: onDateChange });
  const shares = textField(`${id}-shares`, 'Number of shares', { inputmode: 'decimal' });
  const price = textField(`${id}-price`, 'Price per share', { inputmode: 'decimal', onInput: onPriceInput });
  const fees = textField(`${id}-fees`, 'Fees (optional)', { inputmode: 'decimal' });
  const amount = textField(`${id}-amount`, 'Amount', { inputmode: 'decimal' });
  const currency = textField(`${id}-currency`, 'Currency', { autocomplete: 'off', placeholder: 'SGD' });
  const priceHint = h('p', { class: 'price-hint', 'aria-live': 'polite' });
  const priceBlankHint = h('p', { class: 'hint-text', id: `${id}-price-blank-hint` },
    "Leave blank and we use that day's closing price.");
  price.input.setAttribute('aria-describedby', `${id}-price-err ${id}-price-blank-hint`);
  const currencyHint = h('p', { class: 'hint-text', id: `${id}-currency-hint` },
    'We fill this from the investment you pick.');
  currency.input.setAttribute('aria-describedby', `${id}-currency-err ${id}-currency-hint`);
  const priceWrap = h('div', null, price.el, priceBlankHint, priceHint);
  return {
    date, shares, price, fees, amount, currency, priceHint,
    sharesWrap: h('div', null, shares.el),
    priceWrap,
    feesWrap: h('div', null, fees.el),
    amountWrap: h('div', null, amount.el),
    currencyWrap: h('div', null, currency.el, currencyHint),
  };
}

function refreshLabels(view) {
  const { state, price, fees, amount, submit } = view;
  const type = state.type;
  const cash = type === 'cash_deposit' || type === 'cash_withdrawal';
  const securityCurrency = catalog.bySymbol.get(state.symbol)?.currency;
  const suffix = securityCurrency ? ` (${securityCurrency})` : '';
  price.labelEl.textContent = `Price per share${suffix}`;
  fees.labelEl.textContent = `Fees${suffix} (optional)`;
  amount.labelEl.textContent = type === 'dividend' ? 'Dividend received' : state.gross ? 'Total cash amount' : 'Amount';
  submit.textContent = submitLabel(state);
  view.symbolWrap.hidden = cash;
  view.sharesWrap.hidden = !(type === 'buy' || type === 'sell');
  view.priceWrap.hidden = !(type === 'buy' || type === 'sell') || state.gross;
  view.feesWrap.hidden = cash;
  view.amountWrap.hidden = !(type === 'dividend' || cash || state.gross);
  view.currencyWrap.hidden = !(type === 'dividend' || cash || state.gross);
  view.dividendWarning.hidden = type !== 'dividend';
  view.cashWarning.hidden = !(cash && view.hasTradesWithoutCash());
}

function fillForLoad(state, entry, { dom, combo, sideEl }) {
  const type = entry.type ?? entry.side;
  Object.assign(state, { type, symbol: entry.symbol ?? '', editing: entry.id });
  state.gross = Boolean(entry.cashAmount) && (type === 'buy' || type === 'sell');
  state.priceTouched = Boolean(entry.price);
  dom.date.input.value = entry.date;
  dom.shares.input.value = entry.shares ?? '';
  dom.price.input.value = entry.price ?? '';
  dom.fees.input.value = entry.fees ?? '';
  dom.amount.input.value = entry.cashAmount ?? '';
  dom.currency.input.value = entry.currency
    ?? (entry.symbol ? catalog.bySymbol.get(entry.symbol)?.currency ?? '' : '');
  combo.setText(entry.symbol ? shortNameOf(entry.symbol) : '');
  sideEl.querySelector(`input[value=${type}]`).checked = true;
  return type;
}

function entryWarnings() {
  const dividendWarning = h('p', { class: 'dividend-warning', role: 'note', hidden: true },
    'Add a dividend only if it is not already counted. If the price data already credits this dividend on its ex-date, adding it here counts it twice in this model. Check your statement first.');
  const cashWarning = h('p', { class: 'cash-warning', role: 'note', hidden: true },
    'This is your first cash entry, and buys are already in the list. Adding it changes how those buys are counted: '
    + 'they stop counting as money put in, so the worth, the money in and the per-year figure are worked out again.');
  return { dividendWarning, cashWarning };
}


function entryActions(ctx) {
  const { state, combo, side, cancel, priceHint, show, labels, inputByField } = ctx;
  const { date, shares, price, fees, amount, currency } = ctx;
function reset() {
  Object.assign(state, { symbol: '', editing: null, priceTouched: false, gross: false });
  for (const field of [date, shares, price, fees, amount, currency]) field.input.value = '';
  combo.setText('');
  priceHint.textContent = '';
  cancel.hidden = true;
  show({});
  markInvalid(inputByField, {});
  labels();
}

function load(entry) {
  const type = fillForLoad(state, entry,
    { dom: { date, shares, price, fees, amount, currency }, combo, sideEl: side });
  cancel.hidden = false;
  show({});
  markInvalid(inputByField, {});
  combo.setInvalidOverride(null);
  labels();
  if (type === 'cash_deposit' || type === 'cash_withdrawal') date.input.focus();
  else combo.focus();
}

  return { reset, load };
}

/**
 * Form for one entry of any of the five types. `onSave(entry)` runs when it is valid.
 * `load(entry)` fills it for editing, `reset()` clears it.
 */
export function createEntryForm({ onSave, onCancel, hasTradesWithoutCash = () => false }) {
  const id = uid('entry');
  const state = { type: 'buy', symbol: '', editing: null, priceTouched: false, gross: false };
  const combo = createCombobox({
    label: 'Investment',
    placeholder: 'Name, symbol or ISIN',
    describedBy: `${id}-symbol-err`,
    onSelect: (symbol) => {
      combo.setInvalidOverride(null);
      state.symbol = symbol;
      const found = catalog.bySymbol.get(symbol)?.currency;
      if (found && state.type === 'dividend') currency.input.value = found;
      refreshPrice();
    },
  });
  const symbolError = fieldError(`${id}-symbol-err`);
  const symbolWrap = h('div', null, combo.el, symbolError);
  const {
    date, shares, price, fees, amount, currency,
    sharesWrap, priceWrap, feesWrap, amountWrap, currencyWrap, priceHint,
  } = entryFields(id, {
    onDateChange: () => refreshPrice(),
    onPriceInput: () => { state.priceTouched = true; },
  });
  const { dividendWarning, cashWarning } = entryWarnings();
  const submit = h('button', { type: 'submit', class: 'btn btn-primary' }, 'Add purchase');
  const cancel = h('button', {
    type: 'button', class: 'btn', hidden: true, onClick: () => { reset(); onCancel(); },
  }, 'Cancel');
  const side = typeChoice(id, (value) => { state.type = value; state.gross = false; labels(); });
  const fields = { symbol: symbolError, date: date.error, shares: shares.error, price: price.error,
    fees: fees.error, cashAmount: amount.error, currency: currency.error };
  const inputByField = { symbol: combo.input, date: date.input, shares: shares.input, price: price.input,
    fees: fees.input, cashAmount: amount.input, currency: currency.input };

  const view = { state, price, fees, amount, submit, symbolWrap, sharesWrap, priceWrap, feesWrap,
    amountWrap, currencyWrap, dividendWarning, cashWarning, hasTradesWithoutCash };
  const labels = () => refreshLabels(view);

  async function refreshPrice() {
    labels();
    priceHint.textContent = '';
    const { symbol } = state;
    if (state.type !== 'buy' && state.type !== 'sell') return;
    if (!symbol || !date.input.value || state.priceTouched) return;
    const { close, hint } = await suggestPrice(symbol, date.input.value);
    if (symbol !== state.symbol || state.priceTouched) return;
    if (close) price.input.value = close;
    priceHint.textContent = hint;
  }

  const show = (errors) => showErrors(fields, errors);

  const { reset, load } = entryActions({
    state, combo, side, cancel, priceHint, show, labels, inputByField, date, shares, price, fees, amount, currency,
  });

  function submitForm(event) {
    event.preventDefault();
    const { entry, errors } = readEntry(state, { date, shares, price, fees, amount, currency });
    show(errors ?? {});
    combo.setInvalidOverride(errors?.symbol ? true : null);
    if (!entry) {
      focusFirstInvalid(inputByField, errors ?? {});
      markInvalid(inputByField, errors ?? {});
      combo.setInvalidOverride(errors?.symbol ? true : null);
      return;
    }
    markInvalid(inputByField, errors ?? {});
    onSave(entry);
    reset();
  }

  const el = h('form', { class: 'form', novalidate: true, 'aria-label': 'Add an entry', onSubmit: submitForm },
    h('h2', { class: 'step' }, 'Add an entry'), side, symbolWrap,
    h('div', { class: 'form-grid two' }, date.el, sharesWrap, priceWrap, feesWrap, amountWrap, currencyWrap),
    dividendWarning, cashWarning,
    h('div', { class: 'form-actions' }, submit, cancel));
  labels();
  return { el, load, reset, focus: combo.focus };
}
