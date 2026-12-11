import { endDate, simulateMany, startDate } from '../calc.js';
import { createComparePicker } from '../compare-picker.js';
import { renderCompare } from '../compare-result.js';
import { catalog } from '../data.js';
import { h } from '../dom.js';
import { longDate, sgd } from '../format.js';
import { createLiveSlot } from '../live-slot.js';
import { shortNameOf } from '../names.js';
import { createPlanForm } from '../plan-form.js';
import { POPULAR } from '../popular.js';
import { amountOf, inputs, MAX_COMPARE, validate } from '../state.js';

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
    isGood: (data) => data.runs.some((r) => r.result.ok),
    inputsLabel: () => {
      const names = inputs.symbols.map((s) => shortNameOf(s)).join(', ') || 'those investments';
      const amount = sgd(amountOf(inputs.mode === 'monthly' ? inputs.monthlyAmount : inputs.onceAmount));
      const how = inputs.mode === 'monthly' ? `${amount} every month` : `${amount} once`;
      return `${how} into ${names}, ${longDate(startDate())} to ${longDate(endDate())}`;
    },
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
