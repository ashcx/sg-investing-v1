import { endDate, simulateMany, startDate } from '../calc.js';
import { createComparePicker } from '../compare-picker.js';
import { renderCompare } from '../compare-result.js';
import { catalog } from '../data.js';
import { h } from '../dom.js';
import { longDate, monthLabel, sgd } from '../format.js';
import { createLiveSlot } from '../live-slot.js';
import { shortNameOf } from '../names.js';
import { createPlanForm } from '../plan-form.js';
import { POPULAR } from '../popular.js';
import { amountOf, dismissExampleLabel, exampleLabelDismissed, inputs, MAX_COMPARE, snapshotInputs, validate } from '../state.js';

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
  const preset = exampleLabelDismissed() ? null : h('p', { class: 'preset-label' }, 'Example — change any field to see your own figures.');
  const dismissPreset = () => { dismissExampleLabel(); preset?.remove(); };

  function applyAction(action) {
    if (action.type !== 'remove') return;
    dismissPreset();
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
    snapshot: snapshotInputs,
    compute: (snap) => simulateMany(snap.symbols, snap),
    isGood: (data) => data.runs.some((r) => r.result.ok),
    inputsLabel: (snap) => {
      const names = snap.symbols.map((s) => shortNameOf(s)).join(', ') || 'those investments';
      const amount = sgd(amountOf(snap.mode === 'monthly' ? snap.monthlyAmount : snap.onceAmount));
      const how = snap.mode === 'monthly' ? `${amount} every month` : `${amount} once`;
      return `${how} into ${names}, ${longDate(startDate(snap))} to ${longDate(endDate(snap))}`;
    },
    render: (data, snap) => {
      const node = renderCompare(data, applyAction, snap);
      const common = data.common;
      form.setFromBadge(common && common.start.slice(0, 7) !== snap.from.slice(0, 7)
        ? `Results start ${monthLabel(common.start)} — ${shortNameOf(common.symbol)} has no earlier prices.`
        : null);
      return node;
    },
  });
  picker = createComparePicker({ onChange: () => { dismissPreset(); slot.schedule(); } });
  form = createPlanForm({ onChange: () => { dismissPreset(); slot.schedule(); }, minSymbols: 2 });

  container.append(
    h('div', { class: 'intro' }, h('h1', null, 'How do they compare?'),
      h('p', { class: 'lede' }, 'Put the same amount into up to four investments, over the same dates, and see which would have done better.')),
    h('div', { class: 'two-col' },
      h('form', { class: 'panel form', onSubmit: (event) => event.preventDefault(), 'aria-label': 'Investments to compare' },
        preset, picker.el, form.el),
      slot.el));
  slot.run();
  return slot.stop;
}
