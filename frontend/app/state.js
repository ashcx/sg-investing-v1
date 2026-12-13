import { isIsoDate, lastDayOfMonth, monthOf, shiftMonths } from './dates.js';
import { POPULAR } from './popular.js';

export const MAX_COMPARE = 4;

let exampleDismissed = false;

export function exampleLabelDismissed() {
  return exampleDismissed;
}

export function dismissExampleLabel() {
  exampleDismissed = true;
}

/** The choices shared by What if? and Compare. Carrying them across views is just reading this object. */
export const inputs = {
  symbols: [],
  mode: 'once',
  onceAmount: '10000',
  monthlyAmount: '500',
  startAmount: '',
  from: '',
  to: '',
  reinvest: true,
};

export function snapshotInputs(source = inputs) {
  return Object.freeze({ ...source, symbols: Object.freeze([...source.symbols]) });
}

export function latestMonth(status) {
  return monthOf(status.last_price_date);
}

export function initInputs(catalog) {
  if (inputs.from) return;
  const latest = latestMonth(catalog.status);
  const earliest = monthOf(catalog.universe.map((s) => s.first_date).sort()[0]);
  const tenYearsBack = shiftMonths(latest, -120);
  inputs.to = catalog.status.last_price_date;
  inputs.from = `${tenYearsBack > earliest ? tenYearsBack : earliest}-01`;
  const popular = POPULAR.find((p) => catalog.bySymbol.has(p.symbol));
  const first = popular?.symbol ?? catalog.universe[0]?.symbol;
  inputs.symbols = first ? [first] : [];
}

/** "1,250.50" becomes integer cents (BigInt), or null when it is not a plain money amount. */
function cents(text) {
  const clean = String(text ?? '').replace(/[\s,]/g, '').replace(/^S?\$/i, '');
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(clean);
  return match ? BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0') || '0') : null;
}

function fromCents(value) {
  const text = value.toString().padStart(3, '0');
  return `${text.slice(0, -2)}.${text.slice(-2)}`;
}

/** Clean amount text for the engine ("1250.50"), or null if it is empty, zero or not a number. */
export function amountOf(text) {
  const value = cents(text);
  return value && value > 0n ? fromCents(value) : null;
}

export function currentAmountText() {
  return inputs.mode === 'monthly' ? inputs.monthlyAmount : inputs.onceAmount;
}

/** Field errors in plain words. An empty object means the inputs can run. */
export function validate(minSymbols = 1) {
  const errors = {};
  if (inputs.symbols.length < minSymbols) {
    errors.symbols = minSymbols > 1 ? 'Add at least two investments to compare.' : 'Choose an investment first.';
  }
  const label = inputs.mode === 'monthly' ? 'a monthly amount' : 'an amount';
  if (!amountOf(currentAmountText())) errors.amount = `Enter ${label} above zero, for example 500.`;
  if (inputs.mode === 'monthly' && inputs.startAmount.trim() !== '' && cents(inputs.startAmount) === null) {
    errors.startAmount = 'Enter a number such as 5000, or leave this empty.';
  }
  if (inputs.from >= inputs.to) errors.range = 'Pick a start date that comes before the end date.';
  return errors;
}

/** Month selection keeps its old meaning per bound: From starts on day 01, To ends on the month's last day. */
export function setMonth(which, value, latest) {
  const ym = value > latest ? latest : value;
  inputs[which] = which === 'from' ? `${ym}-01` : lastDayOfMonth(ym);
}

export function setDate(which, value, latest) {
  if (!isIsoDate(value)) return false;
  inputs[which] = value > latest ? latest : value;
  return true;
}
