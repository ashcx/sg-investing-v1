import { lineChart } from './chart.js';
import { catalog, market } from './data.js';
import { endDate, startDate } from './calc.js';
import { dayOf } from './dates.js';
import { h } from './dom.js';
import { longDate, monthLabel, percent, sgd } from './format.js';
import { describeNotes } from './messages.js';
import { nameOf } from './names.js';
import { amountOf, snapshotInputs } from './state.js';
import { dividendTimingText, withholdingText } from './tax.js';
import { hint, noteList } from './ui.js';

function startText(result, snap) {
  return dayOf(startDate(snap)) === '01' ? monthLabel(result.start) : longDate(result.start);
}

function headline(symbol, result, snap) {
  const name = nameOf(symbol);
  const worth = h('strong', { class: 'big hl-value' }, sgd(result.valueSgd));
  if (snap.mode === 'monthly') {
    const each = sgd(amountOf(snap.monthlyAmount));
    const lump = amountOf(snap.startAmount);
    const subject = lump
      ? `${sgd(lump)} as a starting lump, plus ${each} every month into ${name} from ${startText(result, snap)} would be worth`
      : `Putting ${each} into ${name} every month from ${startText(result, snap)} would have grown to`;
    const dateWord = lump ? 'on' : 'by';
    return h('h2', { class: 'headline' },
      h('span', { class: 'hl-subject' }, subject), ' ', worth, ' ',
      h('span', { class: 'hl-date' }, `${dateWord} ${longDate(result.end)}.`));
  }
  return h('h2', { class: 'headline' },
    h('span', { class: 'hl-subject' }, `${sgd(result.investedSgd)} put into ${name} in ${startText(result, snap)} would be worth`), ' ',
    worth, ' ', h('span', { class: 'hl-date' }, `on ${longDate(result.end)}.`));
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

function hasStoredDividends(symbol, result) {
  if (result && (Number(result.dividends?.grossSgd) > 0 || Number(result.dividends?.netSgd) > 0)) return true;
  const entry = market.securities.get(symbol);
  if (!entry) return null;
  return entry.events.some((e) => e.type === 'dividend');
}

function dividendDetail(symbol, result) {
  const { taxSgd, netSgd, grossSgd } = result.dividends;
  if (Number(taxSgd) > 0) return `after ${sgd(taxSgd)} tax`;
  if (Number(grossSgd) === 0 && Number(netSgd) === 0) {
    if (hasStoredDividends(symbol, result) === false) {
      return 'Inferred accumulating: no dividends appear in the stored dividend history.';
    }
    return 'no dividends credited in this result';
  }
  return 'no tax taken off';
}

function facts(symbol, result, snap) {
  const items = [
    fact('Dividends credited', sgd(result.dividends.netSgd), dividendDetail(symbol, result)),
    fact('Worst fall along the way', percent(result.maxDrawdown),
      'The biggest drop from a high point. Dips like this are normal.'),
  ];
  if (snap.mode === 'monthly') {
    items.push(fact('Times you invested', String(result.buys), 'one purchase each month'));
  }
  return h('dl', { class: 'facts' }, items);
}

function assumptions(symbol, result, snap) {
  const security = catalog.bySymbol.get(symbol);
  const tax = withholdingText(security);
  const money = security && security.currency !== 'SGD'
    ? `Prices are in ${security.currency}. We convert them to Singapore dollars using each day's exchange rate.`
    : 'Prices are already in Singapore dollars.';
  const lines = [
    snap.reinvest ? 'Dividends are reinvested, so they buy more of the same investment.' : 'Dividends are kept as cash and not reinvested.',
    dividendTimingText(security, hasStoredDividends(symbol, result)),
    tax,
    'No broker fees or platform charges.',
    money,
    'Each purchase happens at the closing price on the day, or the next day the market is open.',
  ];
  const aboutLink = () => h('a', { href: '#about' }, 'About the data');
  const items = lines.map((line) => h('li', null, line));
  if (security?.country === 'US') {
    items.push(h('li', null,
      'US estate tax is not worked out here. It can apply to US-listed holdings above US$60,000. ',
      aboutLink()));
  }
  items.push(h('li', null,
    'Free price data can contain mistakes. We check each investment before showing it, but cannot catch everything. ',
    aboutLink()));
  return h('details', { class: 'how' }, h('summary', null, 'How we worked this out'),
    h('ul', null, items));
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
    facts(symbol, result, snap), assumptions(symbol, result, snap));
}
