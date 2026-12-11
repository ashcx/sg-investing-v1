import { lineChart } from './chart.js';
import { h } from './dom.js';
import { longDate, monthLabel, percent, sgd } from './format.js';
import { describeFailure, describeNotes } from './messages.js';
import { shortNameOf } from './names.js';
import { startDate } from './calc.js';
import { dayOf } from './dates.js';
import { amountOf, inputs } from './state.js';
import { noteList } from './ui.js';

const COUNT_WORDS = ['none', 'one', 'both', 'all three', 'all four'];

function startText(iso) {
  return dayOf(startDate()) === '01' ? monthLabel(iso) : longDate(iso);
}

function commonStartNote(common) {
  const everyone = COUNT_WORDS[common.count] ?? `all ${common.count}`;
  return {
    text: `${shortNameOf(common.symbol)} only has prices from ${startText(common.start)}, so ${everyone} start then.`,
    action: null,
  };
}

function failureNotes(runs) {
  return runs.filter((r) => !r.result.ok).map((r) => ({
    text: describeFailure(r.result).text,
    action: { label: `Remove ${shortNameOf(r.symbol)}`, type: 'remove', symbol: r.symbol },
  }));
}

function otherNotes(good) {
  const seen = new Set();
  return good.flatMap((r) => describeNotes(r.result)).filter((n) => !seen.has(n.text) && seen.add(n.text));
}

function tableRow({ symbol, result }) {
  const color = inputs.symbols.indexOf(symbol);
  const cells = [
    ['Worth today', sgd(result.valueSgd)],
    ['Gain', sgd(result.gainSgd, { signed: true })],
    ['Per year', percent(result.annualReturn)],
    ['Worst fall', percent(result.maxDrawdown)],
    ['Dividends', sgd(result.dividends.netSgd)],
  ];
  return h('tr', null,
    h('td', { class: 'name' }, h('span', { class: `swatch s${color}`, 'aria-hidden': 'true' }), shortNameOf(symbol)),
    cells.map(([label, text]) => h('td', { 'data-label': label }, text)));
}

function table(good) {
  const heads = ['Investment', 'Worth today', 'Gain', 'Per year', 'Worst fall', 'Dividends after tax'];
  return h('div', { class: 'table-wrap' }, h('table', { class: 'stack' },
    h('caption', { class: 'sr-only' }, 'Comparison of the chosen investments'),
    h('thead', null, h('tr', null, heads.map((text) => h('th', { scope: 'col' }, text)))),
    h('tbody', null, good.map(tableRow))));
}

function chartFor(good) {
  const [first] = good;
  return lineChart({
    series: good.map((r) => ({
      label: shortNameOf(r.symbol),
      color: inputs.symbols.indexOf(r.symbol),
      points: r.result.series.map((p) => ({ date: p.date, value: Number(p.valueSgd) })),
    })),
    baseline: { label: 'Money put in', points: first.result.series.map((p) => ({ date: p.date, value: Number(p.investedSgd) })) },
    summary: `Chart comparing ${good.map((r) => shortNameOf(r.symbol)).join(', ')} over the same dates.`,
  });
}

function headline(good) {
  const amount = sgd(amountOf(inputs.mode === 'monthly' ? inputs.monthlyAmount : inputs.onceAmount));
  const how = inputs.mode === 'monthly' ? `${amount} every month` : `${amount} once`;
  const { result } = good[0];
  return h('h2', { class: 'headline' }, `${how}, from ${startText(result.start)} to ${longDate(result.end)}. `
    + 'Here is what each would be worth.');
}

/** The comparison: notes, chart and table. `data` is { runs, common } from simulateMany. */
export function renderCompare({ runs, common }, onAction) {
  const good = runs.filter((r) => r.result.ok);
  const notes = [...(common ? [commonStartNote(common)] : []), ...failureNotes(runs), ...otherNotes(good)];
  return h('div', { class: 'result' }, noteList(notes, onAction),
    good.length ? [headline(good), chartFor(good), table(good)] : null);
}
