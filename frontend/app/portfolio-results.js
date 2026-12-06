import { h } from './dom.js';
import { catalog } from './data.js';
import { percent, plain, priceText, sgd } from './format.js';
import { describeNotes } from './messages.js';
import { shortNameOf } from './names.js';
import { hint, noteList } from './ui.js';

function allocation(holdings) {
  const total = holdings.reduce((sum, item) => sum + Number(item.valueSgd), 0);
  if (!(total > 0)) return null;
  const parts = holdings.map((item, i) => ({ item, share: Number(item.valueSgd) / total, tone: Math.min(i + 1, 5) }));
  return h('div', { class: 'alloc-block' },
    h('div', { class: 'alloc', role: 'img', 'aria-label': `Split of your holdings: ${parts.map((p) => `${shortNameOf(p.item.symbol)} ${percent(p.share)}`).join(', ')}` },
      parts.map((p) => h('span', { class: `alloc-${p.tone}`, style: `width:${(p.share * 100).toFixed(2)}%` }))),
    h('ul', { class: 'legend' }, parts.map((p) => h('li', null,
      h('span', { class: 'swatch', style: `background:var(--${p.tone === 5 ? 'base' : `s${p.tone - 1}`})`, 'aria-hidden': 'true' }),
      `${shortNameOf(p.item.symbol)} ${percent(p.share)}`))));
}

function holdingsTable(holdings) {
  const heads = ['Investment', 'Shares', 'Latest price', 'Worth', 'Gain'];
  return h('div', { class: 'table-wrap' }, h('table', { class: 'stack' },
    h('caption', { class: 'sr-only' }, 'What you hold today'),
    h('thead', null, h('tr', null, heads.map((text) => h('th', { scope: 'col' }, text)))),
    h('tbody', null, holdings.map((item) => h('tr', null,
      h('td', { class: 'name' }, shortNameOf(item.symbol)),
      h('td', { 'data-label': 'Shares' }, plain(item.shares, 4)),
      h('td', { 'data-label': 'Latest price' }, `${priceText(item.close)} ${catalog.bySymbol.get(item.symbol)?.currency ?? ''}`),
      h('td', { 'data-label': 'Worth' }, sgd(item.valueSgd)),
      h('td', { 'data-label': 'Gain' }, sgd(item.gainSgd, { signed: true })))))));
}

function summary(result) {
  const gain = Number(result.gainSgd);
  const perYear = result.annualReturn === null ? '' : `, about ${percent(result.annualReturn)} per year`;
  return h('p', { class: 'gain-line' },
    `You put in ${sgd(result.investedSgd)}, ${gain < 0 ? 'a loss' : 'a gain'} of ${sgd(Math.abs(gain))}${perYear}.`,
    result.annualReturn === null ? null : hint('What does per year mean?',
      'A steady yearly rate that would turn what you put in, on the dates you put it in, into what it is worth today.'));
}

function facts(result) {
  const items = [['Dividends received', sgd(result.dividends.netSgd), 'after tax']];
  if (Number(result.cashSgd) > 0) items.push(['Cash from dividends and sales', sgd(result.cashSgd), 'not invested']);
  return h('dl', { class: 'facts' }, items.map(([label, value, detail]) => h('div', { class: 'fact' },
    h('dt', null, label), h('dd', null, h('strong', null, value), h('span', null, detail)))));
}

/** Totals, split and holdings for the user's own portfolio. */
export function renderPortfolio(result) {
  const holdings = result.holdings.filter((item) => Number(item.shares) > 0);
  return h('div', { class: 'result' },
    noteList(describeNotes(result), () => {}),
    h('h2', { class: 'headline' }, 'Your portfolio is worth ', h('strong', { class: 'big' }, sgd(result.valueSgd)), ' today.'),
    summary(result), allocation(holdings), facts(result), holdings.length ? holdingsTable(holdings) : null);
}
