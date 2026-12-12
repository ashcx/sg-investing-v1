import { catalog } from './data.js';
import { createCombobox } from './combobox.js';
import { h } from './dom.js';
import { shortNameOf } from './names.js';
import { POPULAR } from './popular.js';
import { inputs } from './state.js';

/** A search box plus a row of popular picks. Chooses the first investment in the shared inputs. */
export function createInvestmentPicker({ onPick }) {
  const combo = createCombobox({
    label: 'Search for an investment',
    placeholder: 'Try S&P 500, DBS, Apple or an ISIN',
    text: inputs.symbols[0] ? shortNameOf(inputs.symbols[0]) : '',
    onSelect: (symbol) => {
      inputs.symbols = [symbol];
      sync();
      onPick(symbol);
    },
  });
  const chips = POPULAR.filter((p) => catalog.bySymbol.has(p.symbol)).map((p) => h('button', {
    type: 'button',
    class: 'chip',
    'data-symbol': p.symbol,
    title: p.symbol,
    onClick: () => {
      inputs.symbols = [p.symbol];
      sync();
      onPick(p.symbol);
    },
  }, p.label));
  const el = h('div', { class: 'picker' }, combo.el,
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Popular picks' }, chips));

  function sync() {
    const [symbol] = inputs.symbols;
    combo.setText(symbol ? shortNameOf(symbol) : '');
    for (const chip of chips) chip.setAttribute('aria-pressed', String(chip.dataset.symbol === symbol));
  }

  sync();
  return { el, sync, focus: combo.focus };
}
