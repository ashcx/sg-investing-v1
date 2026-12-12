import { lineChart } from './chart.js';
import { catalog } from './data.js';
import { endDate, startDate } from './calc.js';
import { dayOf } from './dates.js';
import { h } from './dom.js';
import { longDate, monthLabel, percent, sgd } from './format.js';
import { describeNotes } from './messages.js';
import { nameOf } from './names.js';
import { amountOf, snapshotInputs } from './state.js';
import { hint, noteList } from './ui.js';

function startText(result, snap) {
  return dayOf(startDate(snap)) === '01' ? monthLabel(result.start) : longDate(result.start);
}

function headline(symbol, result, snap) {
  const name = nameOf(symbol);
  const worth = h('strong', { class: 'big' }, sgd(result.valueSgd));
  if (snap.mode === 'monthly') {
    const each = sgd(amountOf(snap.monthlyAmount));
    return h('h2', { class: 'headline' }, `Putting ${each} into ${name} every month from ${startText(result, snap)} `
      + 'would have grown to ', worth, ` by ${longDate(result.end)}.`);
  }
  return h('h2', { class: 'headline' }, `${sgd(result.investedSgd)} put into ${name} in ${startText(result, snap)} `
    + 'would be worth ', worth, ` on ${longDate(result.end)}.`);
}

function gainLine(result, snap) {
  const gain = Number(result.gainSgd);
  const word = gain < 0 ? 'a loss' : 'a gain';
  const perYear = result.annualReturn === null ? '' : `, about ${percent(result.annualReturn)} per year`;
  const lead = snap.mode === 'monthly' ? `You would have put in ${sgd(result.investedSgd)}, ` : 'That is ';
  return h('p', { class: 'gain-line' }, `${lead}${word} of ${sgd(Math.abs(gain))}${perYear}.`,
    result.annualReturn === null ? null : hint('What does per year mean?',
      'A steady yearly rate that would turn the money you put in, on the dates you put it in, into what you '
      + 'would have today. Real years go up and down, so treat it as an average.'));
}

function fact(label, value, detail, explanation) {
  return h('div', { class: 'fact' }, h('dt', null, label, explanation ? hint(`About ${label.toLowerCase()}`, explanation) : null),
    h('dd', null, h('strong', null, value), detail ? h('span', null, detail) : null));
}

function dividendDetail(symbol, { taxSgd, netSgd }) {
  if (Number(taxSgd) > 0) return `after ${sgd(taxSgd)} tax`;
  if (Number(netSgd) === 0 && catalog.bySymbol.get(symbol)?.distribution === 'accumulating') {
    return 'This fund keeps its dividends inside its price.';
  }
  return 'no tax taken off';
}

function facts(symbol, result, snap) {
  const items = [
    fact('Dividends received', sgd(result.dividends.netSgd), dividendDetail(symbol, result.dividends)),
    fact('Worst fall along the way', percent(result.maxDrawdown),
      'The biggest drop from a high point. Dips like this are normal.'),
  ];
  if (snap.mode === 'monthly') {
    items.push(fact('Times you invested', String(result.buys), 'one purchase each month'));
  }
  return h('dl', { class: 'facts' }, items);
}

function assumptions(symbol, snap) {
  const security = catalog.bySymbol.get(symbol);
  const rate = Number(security?.withholding ?? 0);
  const tax = rate > 0
    ? `${percent(rate).replace('.0', '')} tax is taken off dividends, as it would be for a Singapore investor in this ${security.country} listing.`
    : 'No tax is taken off dividends for this listing.';
  const money = security && security.currency !== 'SGD'
    ? `Prices are in ${security.currency}. We convert them to Singapore dollars using each day's exchange rate.`
    : 'Prices are already in Singapore dollars.';
  const lines = [
    snap.reinvest ? 'Dividends are reinvested, so they buy more of the same investment.' : 'Dividends are kept as cash and not reinvested.',
    tax,
    'No broker fees or platform charges.',
    money,
    'Each purchase happens at the closing price on the day, or the next day the market is open.',
  ];
  return h('details', { class: 'how' }, h('summary', null, 'How we worked this out'),
    h('ul', null, lines.map((line) => h('li', null, line))));
}

/** The whole answer for one investment. */
export function renderResult({ symbol, result, onAction, snap = snapshotInputs() }) {
  const chart = lineChart({
    series: [{ label: 'Worth', points: result.series.map((p) => ({ date: p.date, value: Number(p.valueSgd) })) }],
    baseline: { label: 'Money put in', points: result.series.map((p) => ({ date: p.date, value: Number(p.investedSgd) })) },
    summary: `Chart of what ${nameOf(symbol)} would be worth, from ${sgd(result.investedSgd)} put in to ${sgd(result.valueSgd)} on ${longDate(result.end)}.`,
  });
  return h('div', { class: 'result' },
    noteList(describeNotes(result, { requestedStart: startDate(snap), requestedEnd: endDate(snap) }), onAction),
    headline(symbol, result, snap), gainLine(result, snap), chart,
    facts(symbol, result, snap), assumptions(symbol, snap));
}
