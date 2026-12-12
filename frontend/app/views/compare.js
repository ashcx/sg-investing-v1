import { simulateMany } from '../calc.js';
import { createComparePicker } from '../compare-picker.js';
import { renderCompare } from '../compare-result.js';
import { catalog } from '../data.js';
import { h } from '../dom.js';
import { createLiveSlot } from '../live-slot.js';
import { createPlanForm } from '../plan-form.js';
import { POPULAR } from '../popular.js';
import { inputs, MAX_COMPARE, validate } from '../state.js';

export const title = 'Compare';

function seedSymbols() {
  for (const { symbol } of POPULAR) {
    if (inputs.symbols.length >= 2) break;
    if (catalog.bySymbol.has(symbol) && !inputs.symbols.includes(symbol)) inputs.symbols.push(symbol);
  }
  inputs.symbols = inputs.symbols.slice(0, MAX_COMPARE);
}

export function mount(container) {
  seedSymbols();
  let picker = null;
  let form = null;

  function applyAction(action) {
    if (action.type !== 'remove') return;
    inputs.symbols = inputs.symbols.filter((s) => s !== action.symbol);
    picker.sync();
    form.refresh();
    slot.run();
  }

  const slot = createLiveSlot({
    idle: () => {
      const errors = validate(2);
      const first = errors.symbols ?? errors.amount ?? errors.startAmount ?? errors.range;
      return first ? h('p', { class: 'idle' }, first) : null;
    },
    compute: () => simulateMany(inputs.symbols),
    render: (data) => renderCompare(data, applyAction),
  });
  picker = createComparePicker({ onChange: slot.schedule });
  form = createPlanForm({ onChange: slot.schedule, minSymbols: 2 });

  container.append(
    h('div', { class: 'intro' }, h('h1', null, 'How do they compare?'),
      h('p', { class: 'lede' }, 'Put the same amount into up to four investments, over the same dates, and see which would have done better.')),
    h('div', { class: 'two-col' },
      h('form', { class: 'panel form', onSubmit: (event) => event.preventDefault(), 'aria-label': 'Investments to compare' },
        picker.el, form.el),
      slot.el));
  slot.run();
  return slot.stop;
}
