import { catalog } from './data.js';
import { createCombobox } from './combobox.js';
import { h } from './dom.js';
import { shortNameOf } from './names.js';
import { POPULAR } from './popular.js';
import { inputs, MAX_COMPARE } from './state.js';

/** The investments being compared: removable chips, a search box to add more, and quick picks. */
export function createComparePicker({ onChange }) {
  const list = h('ul', { class: 'picked', 'aria-label': 'Investments to compare' });
  const quick = h('div', { class: 'chips', role: 'group', 'aria-label': 'Quick add' });
  const note = h('p', { class: 'hint-text' });
  const combo = createCombobox({
    label: 'Add an investment',
    placeholder: 'Name, symbol or ISIN',
    clearOnSelect: true,
    onSelect: (symbol) => add(symbol),
  });
  const el = h('div', { class: 'picker' }, h('h2', { class: 'step' }, 'Choose up to four'), list, combo.el, note, quick);

  function add(symbol) {
    if (!inputs.symbols.includes(symbol) && inputs.symbols.length < MAX_COMPARE) inputs.symbols.push(symbol);
    combo.setText('');
    sync();
    onChange();
  }

  function remove(symbol) {
    inputs.symbols = inputs.symbols.filter((s) => s !== symbol);
    sync();
    onChange();
    combo.focus();
  }

  function sync() {
    list.replaceChildren(...inputs.symbols.map((symbol, i) => h('li', null,
      h('span', { class: `swatch s${i}`, 'aria-hidden': 'true' }), shortNameOf(symbol),
      h('button', { type: 'button', 'aria-label': `Remove ${shortNameOf(symbol)}`, onClick: () => remove(symbol) }, '×'))));
    const full = inputs.symbols.length >= MAX_COMPARE;
    combo.el.hidden = full;
    note.textContent = full ? 'You can compare up to four. Remove one to add another.' : '';
    const offered = POPULAR.filter((p) => catalog.bySymbol.has(p.symbol) && !inputs.symbols.includes(p.symbol));
    quick.hidden = full || offered.length === 0;
    quick.replaceChildren(...offered.map((p) => h('button', {
      type: 'button', class: 'chip', title: p.symbol, onClick: () => add(p.symbol),
    }, `+ ${p.label}`)));
  }

  sync();
  return { el, sync, focus: combo.focus };
}
