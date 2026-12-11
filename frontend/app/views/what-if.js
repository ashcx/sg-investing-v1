import { endDate, simulate, startDate } from '../calc.js';
import { h } from '../dom.js';
import { longDate, sgd } from '../format.js';
import { createInvestmentPicker } from '../investment-picker.js';
import { createLiveSlot } from '../live-slot.js';
import { describeFailure } from '../messages.js';
import { nameOf } from '../names.js';
import { createPlanForm } from '../plan-form.js';
import { renderResult } from '../result-card.js';
import { go } from '../router.js';
import { amountOf, inputs, latestMonth, validate } from '../state.js';
import { catalog } from '../data.js';
import { button, noteList } from '../ui.js';

export const title = 'What if?';

function failureCard(failure, onAction) {
  const { text, action } = describeFailure(failure);
  return h('div', { class: 'result' }, h('h2', { class: 'headline' }, 'We can’t show that one yet'),
    noteList([{ text, action }], onAction));
}

export function mount(container) {
  let picker = null;
  let form = null;

  function applyAction(action) {
    if (action.type === 'set-start') {
      inputs.from = action.month;
      if (inputs.to <= inputs.from) inputs.to = latestMonth(catalog.status);
      form.refresh();
      slot.run();
    } else if (action.type === 'focus-search') picker.focus();
  }

  const slot = createLiveSlot({
    idle: () => {
      const errors = validate();
      const first = errors.symbols ?? errors.amount ?? errors.startAmount ?? errors.range;
      return first ? h('p', { class: 'idle' }, first) : null;
    },
    compute: () => simulate(inputs.symbols[0]),
    isGood: (result) => result.ok,
    inputsLabel: () => {
      const symbol = inputs.symbols[0] ? nameOf(inputs.symbols[0]) : 'that investment';
      const amount = sgd(amountOf(inputs.mode === 'monthly' ? inputs.monthlyAmount : inputs.onceAmount));
      const how = inputs.mode === 'monthly' ? `${amount} every month` : `${amount} once`;
      return `${how} into ${symbol}, ${longDate(startDate())} to ${longDate(endDate())}`;
    },
    render: (result) => (result.ok
      ? renderResult({ symbol: inputs.symbols[0], result, onAction: applyAction })
      : failureCard(result, applyAction)),
  });
  picker = createInvestmentPicker({ onPick: slot.run });
  form = createPlanForm({ onChange: slot.schedule });
  const compare = button('Compare with something else', () => go('compare'));

  container.append(
    h('div', { class: 'intro' }, h('h1', null, 'What would my investment be worth today?'),
      h('p', { class: 'lede' }, 'Pick an investment and how you would put money in. We show what it would be worth now, in Singapore dollars.')),
    h('div', { class: 'two-col' },
      h('form', { class: 'panel form', onSubmit: (event) => event.preventDefault(), 'aria-label': 'Your investment' },
        h('h2', { class: 'step' }, 'Choose an investment'), picker.el, form.el, compare),
      slot.el));
  slot.run();
  return slot.stop;
}
