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
  const heads = ['Investment', 'Shares', 'Latest price', 'Worth', 'Unrealised gain'];
  return h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'Your holdings table', tabindex: '0' }, h('table', { class: 'stack' },
    h('caption', { class: 'sr-only' }, 'What you hold today'),
    h('thead', null, h('tr', null, heads.map((text) => h('th', { scope: 'col' }, text)))),
    h('tbody', null, holdings.map((item) => h('tr', null,
      h('td', { class: 'name' }, shortNameOf(item.symbol)),
      h('td', { 'data-label': 'Shares' }, plain(item.shares, 4)),
      h('td', { 'data-label': 'Latest price' }, `${priceText(item.close)} ${catalog.bySymbol.get(item.symbol)?.currency ?? ''}`),
      h('td', { 'data-label': 'Worth' }, sgd(item.valueSgd)),
      h('td', { 'data-label': 'Unrealised gain' }, sgd(item.gainSgd, { signed: true })))))));
}

function summary(result) {
  const gain = Number(result.gainSgd);
  const perYear = result.annualReturn === null ? '' : `, about ${percent(result.annualReturn)} per year`;
  return h('p', { class: 'gain-line' },
    `You put in ${sgd(result.investedSgd)}, ${gain < 0 ? 'a loss' : 'a gain'} of ${sgd(Math.abs(gain))}${perYear}.`,
    result.annualReturn === null ? null : hint('What does per year mean?',
      'A steady yearly rate that would turn what you put in, on the dates you put it in, into what it is worth today.'));
}

function cashFact(result) {
  const byCurrency = Object.entries(result.cashByCurrency ?? {});
  const detail = byCurrency.length
    ? byCurrency.map(([currency, native]) => `${plain(native, 2)} ${currency}`).join(' · ')
    : 'no cash held';
  return ['Cash', sgd(result.cashSgd), detail];
}

function facts(result, holdings) {
  const holdingsValue = holdings.reduce((sum, item) => sum + Number(item.valueSgd), 0);
  const items = [
    ['Realised gain', sgd(result.realisedGainSgd, { signed: true }), 'from sales'],
    ['Unrealised gain', sgd(result.unrealisedGainSgd, { signed: true }), 'on what you still hold'],
    ['Dividends credited', sgd(result.dividends.netSgd), 'after tax and fees'],
    cashFact(result),
    ['Holdings + cash', sgd(result.valueSgd),
      `holdings ${sgd(holdingsValue)} + cash ${sgd(result.cashSgd)}`],
  ];
  return h('dl', { class: 'facts' }, items.map(([label, value, detail]) => h('div', { class: 'fact' },
    h('dt', null, label), h('dd', null, h('strong', null, value), h('span', null, detail)))));
}

function warnings(result, cashFunded) {
  const items = [];
  let unfunded = false;
  for (const [currency, native] of Object.entries(result.cashByCurrency ?? {})) {
    if (Number(native) < 0) {
      unfunded = true;
      items.push(`Your cash in ${currency} is below zero (${plain(native, 2)} ${currency}). `
        + `You bought more than the cash you recorded putting in, so ${plain(Math.abs(Number(native)), 2)} ${currency} `
        + 'of buys is not counted as money you put in. That missing cash is subtracted from what you hold, '
        + 'so your worth is lower, and it can go below zero.');
    }
  }
  if (unfunded && Number(result.valueSgd) < 0) {
    items.push('Your total is below zero for that reason: the missing cash is subtracted from what you hold.');
  }
  if (unfunded && result.annualReturn === null) {
    items.push('There is no per-year figure. With cash below zero, a yearly rate cannot be worked out '
      + 'from the money in and the worth alone.');
  }
  if (cashFunded) {
    items.push('Money in here counts only the cash you put in and took out. Adding a first cash entry '
      + 'reworks earlier buys the same way, so figures such as money in, your worth and the per-year figure '
      + 'change: buys stop counting as money put in.');
  }
  if (!items.length) return null;
  return h('div', { class: 'result-warnings', role: 'note' }, items.map((text) => h('p', null, text)));
}

/** Totals, split and holdings for the user's own portfolio. */
export function renderPortfolio(result, { cashFunded = false } = {}) {
  const holdings = result.holdings.filter((item) => Number(item.shares) > 0);
  return h('div', { class: 'result' },
    noteList(describeNotes(result), () => {}),
    h('h2', { class: 'headline' },
      h('span', { class: 'hl-subject' }, 'Your portfolio is worth'), ' ',
      h('strong', { class: 'big hl-value' }, sgd(result.valueSgd)), ' ',
      h('span', { class: 'hl-date' }, 'today.')),
    summary(result), warnings(result, cashFunded), allocation(holdings), facts(result, holdings),
    holdings.length ? holdingsTable(holdings) : null);
}
