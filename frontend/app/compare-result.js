import { lineChart } from './chart.js';
import { catalog } from './data.js';
import { h } from './dom.js';
import { longDate, monthLabel, percent, sgd } from './format.js';
import { describeFailure, describeNotes } from './messages.js';
import { shortNameOf } from './names.js';
import { startDate } from './calc.js';
import { dayOf } from './dates.js';
import { amountOf, snapshotInputs } from './state.js';
import { WITHHOLDING_FOOTNOTE_MARKER, withholdingText, withholdingToken } from './tax.js';
import { button, noteList } from './ui.js';

const COUNT_WORDS = ['none', 'one', 'both', 'all three', 'all four'];

function startText(iso, snap) {
  return dayOf(startDate(snap)) === '01' ? monthLabel(iso) : longDate(iso);
}

function commonStartNote(common, snap) {
  const everyone = COUNT_WORDS[common.count] ?? `all ${common.count}`;
  return {
    text: `${shortNameOf(common.symbol)} only has prices from ${startText(common.start, snap)}, so ${everyone} start then.`,
    action: null,
  };
}

function failureNotes(runs) {
  return runs
    .filter((r) => !r.result.ok && r.result.code !== 'data_unavailable')
    .map((r) => ({
      text: describeFailure(r.result).text,
      action: { label: `Remove ${shortNameOf(r.symbol)}`, type: 'remove', symbol: r.symbol },
    }));
}

function unavailableCards(runs, onAction) {
  return runs
    .filter((r) => r.result.code === 'data_unavailable')
    .map(({ symbol, result }) => h('div', { class: 'result unavailable-card' },
      h('h2', { class: 'headline' }, `${shortNameOf(symbol)} is unavailable`),
      h('p', null, `${shortNameOf(symbol)} could not be loaded: ${result.message}`),
      onAction ? button(`Remove ${shortNameOf(symbol)}`, () => onAction({ type: 'remove', symbol })) : null));
}

function otherNotes(good) {
  const seen = new Set();
  return good.flatMap((r) => describeNotes(r.result)).filter((n) => !seen.has(n.text) && seen.add(n.text));
}

function tableRow({ symbol, result }, snap) {
  const color = snap.symbols.indexOf(symbol);
  const cells = [
    ['Worth today', sgd(result.valueSgd)],
    ['Gain', sgd(result.gainSgd, { signed: true })],
    ['Per year', percent(result.annualReturn)],
    ['Worst fall', percent(result.maxDrawdown)],
    ['Dividends', sgd(result.dividends.netSgd)],
    ['Dividend withholding', withholdingToken(catalog.bySymbol.get(symbol))],
  ];
  return h('tr', null,
    h('td', { class: 'name' }, h('span', { class: `swatch s${color}`, 'aria-hidden': 'true' }), shortNameOf(symbol)),
    cells.map(([label, text, cls]) => h('td', { 'data-label': label, class: cls ?? null }, text)));
}

function table(good, snap) {
  const heads = ['Investment', 'Worth today', 'Gain', 'Per year', 'Worst fall', 'Dividends after tax', 'Dividend withholding'];
  const wrap = h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'Comparison results table', tabindex: '0' }, h('table', { class: 'stack' },
    h('caption', { class: 'sr-only' }, 'Comparison of the chosen investments'),
    h('thead', null, h('tr', null, heads.map((text) => h('th', { scope: 'col' }, text)))),
    h('tbody', null, good.map((row) => tableRow(row, snap)))));
  const sentences = [...new Set(good.map((r) => withholdingText(catalog.bySymbol.get(r.symbol))))];
  const footnote = h('p', { class: 'compare-footnote' },
    h('strong', null, `${WITHHOLDING_FOOTNOTE_MARKER} `), sentences.join(' '));
  const definitions = h('p', { class: 'compare-definitions hint-text' },
    'Per year is a steady yearly rate that would turn the money in, on the dates it went in, '
    + 'into today\'s worth. Worst fall is the biggest drop from a high point along the way.');
  return [wrap, footnote, definitions];
}

function chartFor(good, snap) {
  const [first] = good;
  return lineChart({
    series: good.map((r) => ({
      label: shortNameOf(r.symbol),
      color: snap.symbols.indexOf(r.symbol),
      points: r.result.series.map((p) => ({ date: p.date, value: Number(p.valueSgd) })),
    })),
    baseline: { label: 'Money put in', points: first.result.series.map((p) => ({ date: p.date, value: Number(p.investedSgd) })) },
    summary: `Chart comparing ${good.map((r) => shortNameOf(r.symbol)).join(', ')} over the same dates.`,
  });
}

function headline(good, snap) {
  const amount = sgd(amountOf(snap.mode === 'monthly' ? snap.monthlyAmount : snap.onceAmount));
  const lump = snap.mode === 'monthly' ? amountOf(snap.startAmount) : null;
  const how = snap.mode === 'monthly' ? `${amount} every month` : `${amount} once`;
  const { result } = good[0];
  const subject = lump
    ? `${sgd(lump)} as a starting lump, plus ${how}, from ${startText(result.start, snap)} to ${longDate(result.end)}.`
    : `${how}, from ${startText(result.start, snap)} to ${longDate(result.end)}.`;
  return h('h2', { class: 'headline compare-headline' },
    h('span', { class: 'hl-subject' }, subject), ' ',
    h('span', { class: 'hl-date' }, 'Here is what each would be worth.'));
}

/** The comparison: notes, chart and table. `data` is { runs, common } from simulateMany. */
export function renderCompare({ runs, common }, onAction, snap = snapshotInputs()) {
  const good = runs.filter((r) => r.result.ok);
  const notes = [...(common ? [commonStartNote(common, snap)] : []), ...failureNotes(runs), ...otherNotes(good)];
  return h('div', { class: 'result' }, noteList(notes, onAction),
    good.length ? [headline(good, snap), chartFor(good, snap), table(good, snap)] : null,
    unavailableCards(runs, onAction));
}
