import { catalog } from './data.js';
import { h } from './dom.js';
import { longDate, plain, priceText } from './format.js';
import { shortNameOf } from './names.js';

function row(entry, { onEdit, onDelete }) {
  const name = shortNameOf(entry.symbol);
  const currency = catalog.bySymbol.get(entry.symbol)?.currency ?? '';
  const kind = entry.side === 'buy' ? 'Bought' : 'Sold';
  return h('tr', { 'data-id': entry.id },
    h('td', { class: 'name' }, `${kind} ${name}`),
    h('td', { 'data-label': 'Date' }, longDate(entry.date)),
    h('td', { 'data-label': 'Shares' }, plain(entry.shares, 6)),
    h('td', { 'data-label': 'Price' }, entry.price ? `${priceText(entry.price)} ${currency}` : 'Closing price'),
    h('td', { 'data-label': 'Fees' }, entry.fees ? `${plain(entry.fees, 4)} ${currency}` : 'None'),
    h('td', { class: 'actions' },
      h('button', { type: 'button', class: 'btn btn-quiet', 'aria-label': `Edit ${kind.toLowerCase()} ${name} on ${longDate(entry.date)}`, onClick: () => onEdit(entry) }, 'Edit'),
      h('button', { type: 'button', class: 'btn btn-quiet', 'aria-label': `Delete ${kind.toLowerCase()} ${name} on ${longDate(entry.date)}`, onClick: () => onDelete(entry) }, 'Delete')));
}

/** The user's purchases and sales, newest first. */
export function renderEntries(entries, handlers) {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  const heads = ['What', 'Date', 'Shares', 'Price', 'Fees', ''];
  return h('div', { class: 'table-wrap' }, h('table', { class: 'stack' },
    h('caption', { class: 'sr-only' }, 'Your purchases and sales'),
    h('thead', null, h('tr', null, heads.map((text) => h('th', { scope: 'col' }, text || h('span', { class: 'sr-only' }, 'Actions'))))),
    h('tbody', null, sorted.map((entry) => row(entry, handlers)))));
}
