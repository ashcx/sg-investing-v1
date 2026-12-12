import { catalog } from './data.js';
import { h } from './dom.js';
import { longDate, plain, priceText } from './format.js';
import { shortNameOf } from './names.js';

function dividendDescribe(entry, name, currency) {
  return {
    what: `Dividend ${name}`,
    detail: 'Cash received',
    amount: `${plain(entry.cashAmount, 2)} ${currency}`.trim(),
    fees: entry.fees ? `${plain(entry.fees, 4)} ${currency}`.trim() : 'None',
    kind: 'dividend',
    name,
  };
}

function cashDescribe(entry) {
  const label = entry.type === 'cash_deposit' ? 'Cash in' : 'Cash out';
  return {
    what: label,
    detail: entry.type === 'cash_deposit' ? 'Cash deposit' : 'Cash withdrawal',
    amount: `${plain(entry.cashAmount, 2)} ${entry.currency ?? ''}`.trim(),
    fees: 'None',
    kind: label.toLowerCase(),
    name: '',
  };
}

function describe(entry) {
  const type = entry.type ?? entry.side;
  if (type === 'dividend') {
    const currency = entry.currency ?? catalog.bySymbol.get(entry.symbol)?.currency ?? '';
    return dividendDescribe(entry, shortNameOf(entry.symbol), currency);
  }
  if (type === 'cash_deposit' || type === 'cash_withdrawal') return cashDescribe(entry);
  const name = entry.symbol ? shortNameOf(entry.symbol) : '';
  const currency = catalog.bySymbol.get(entry.symbol)?.currency ?? '';
  const kind = type === 'buy' ? 'Bought' : 'Sold';
  return {
    what: `${kind} ${name}`,
    detail: `${plain(entry.shares, 6)} shares`,
    amount: entry.price ? `${priceText(entry.price)} ${currency}`.trim() : 'Closing price',
    fees: entry.fees ? `${plain(entry.fees, 4)} ${currency}`.trim() : 'None',
    kind,
    name,
  };
}

function row(entry, { onEdit, onDelete }) {
  const shown = describe(entry);
  const subject = shown.name ? `${shown.kind.toLowerCase()} ${shown.name}` : shown.kind.toLowerCase();
  return h('tr', { 'data-id': entry.id },
    h('td', { class: 'name' }, shown.what),
    h('td', { 'data-label': 'Date' }, longDate(entry.date)),
    h('td', { 'data-label': 'Detail' }, shown.detail),
    h('td', { 'data-label': 'Amount' }, shown.amount),
    h('td', { 'data-label': 'Fees' }, shown.fees),
    h('td', { class: 'actions' },
      h('button', { type: 'button', class: 'btn btn-quiet', 'aria-label': `Edit ${subject} on ${longDate(entry.date)}`, onClick: () => onEdit(entry) }, 'Edit'),
      h('button', { type: 'button', class: 'btn btn-quiet', 'aria-label': `Delete ${subject} on ${longDate(entry.date)}`, onClick: () => onDelete(entry) }, 'Delete')));
}

/** The user's entries, newest first. */
export function renderEntries(entries, handlers) {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  const heads = ['What', 'Date', 'Detail', 'Amount', 'Fees', ''];
  return h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'Your entries table', tabindex: '0' }, h('table', { class: 'stack' },
    h('caption', { class: 'sr-only' }, 'Your purchases, sales, dividends and cash movements'),
    h('thead', null, h('tr', null, heads.map((text) => h('th', { scope: 'col' }, text || h('span', { class: 'sr-only' }, 'Actions'))))),
    h('tbody', null, sorted.map((entry) => row(entry, handlers)))));
}
