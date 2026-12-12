import { catalog } from '../data.js';
import { h } from '../dom.js';
import { longDate, plural } from '../format.js';
import { DIVIDEND_TIMING_TEXT, taxRegimeBullets } from '../tax.js';

export const title = 'About the data';

function stat(label, value) {
  return h('div', { class: 'fact' }, h('dt', null, label), h('dd', null, h('strong', null, value)));
}

function section(heading, ...body) {
  return h('section', { class: 'prose' }, h('h2', null, heading), body);
}

function leftOut(excluded) {
  if (!excluded.length) return h('p', null, 'Nothing has been left out.');
  return h('details', { class: 'how' }, h('summary', null, `See the ${plural(excluded.length, 'investment', 'investments')} left out`),
    h('ul', null, excluded.map((e) => h('li', null, `${e.symbol}: ${e.reason}`))));
}

export function mount(container) {
  const { status, universe } = catalog;
  const excluded = status.excluded ?? [];
  const updated = longDate(status.generated_at.slice(0, 10));
  const bothOrigYear = status.last_price_date.slice(0, 4) !== status.generated_at.slice(0, 4);
  const shortWhenSameYear = (iso) => (bothOrigYear ? longDate(iso) : longDate(iso).replace(/ \d{4}$/, ''));
  const freshnessLine = `Prices to ${shortWhenSameYear(status.last_price_date, status.generated_at)}`
    + ` · updated ${shortWhenSameYear(status.generated_at.slice(0, 10))}.`;
  container.append(
    h('div', { class: 'intro' }, h('h1', null, 'About the data'),
      h('p', { class: 'lede' }, 'Where the numbers come from, how we use them, and what they cannot tell you.')),
    h('dl', { class: 'about-grid' },
      stat('Prices up to', longDate(status.last_price_date)),
      stat('Last refreshed', updated),
      stat('Investments covered', universe.length.toLocaleString('en-US')),
      stat('Left out for quality', String(excluded.length))),
    h('div', { class: 'panel prose' },
      section('Where it comes from',
        h('p', null, freshnessLine),
        h('p', null, 'Prices, dividends and exchange rates come from Yahoo Finance. '
          + 'We refresh them every weekday, after the US market closes.')),
      section('How we work it out',
        h('ul', null,
          h('li', null, 'We replay what would have happened: you buy on the day you choose, at that day’s closing price.'),
          h('li', null, DIVIDEND_TIMING_TEXT),
          ...taxRegimeBullets(universe).map((bullet) => h('li', null, bullet)),
          h('li', null, 'Accumulating is a catalog label for investments whose stored history shows no dividend events when the data is published; it is not a claim from fund documents.'),
          h('li', null, 'Everything is converted to Singapore dollars using each day’s exchange rate.'),
          h('li', null, 'The same calculation runs for every page, right here in your browser.'))),
      section('Finding an investment',
        h('p', null, 'Search accepts a symbol, a name, or a full ISIN where we hold one. '
          + 'Many investments have no ISIN on file, because our data provider does not supply one for them; '
          + 'those are still found by symbol or name. While you browse, a preview shows the coverage span, '
          + 'the currency and listing, and the dividend withholding. The total-return check status is not '
          + 'shown in the preview: checks run before publishing, and anything that fails is left out below.')),
      section('Kept simple on purpose',
        h('ul', null,
          h('li', null, 'Regular investing is monthly only. There is no weekly, quarterly or yearly option.'),
          h('li', null, 'Compare holds at most four investments at a time, over the same dates.'),
          h('li', null, 'Results are shown only in Singapore dollars. There is no result view in the original currency.'),
          h('li', null, 'Costs count only the fees you enter. In My portfolio, a trade carries the fee you type in, if any. '
            + 'The What if? and Compare pages add no fees of their own, so their figures leave '
            + 'broker fees, platform charges and the gap between buying and selling prices out.'),
          h('li', null, 'Tax is a simple model: dividend withholding follows the rate stored for each investment, '
            + 'and no other taxes are worked out. We do not store the country dividend income comes from, '
            + 'so it is unknown here and we make no claim that a London-listed investment has a '
            + 'withholding advantage over a US one.'))),
      section('What this cannot tell you',
        h('ul', null,
          h('li', null, 'Past results do not predict the future.'),
          h('li', null, 'We use closing prices. A real purchase can happen at a slightly different price.'),
          h('li', null, 'Apart from the fees you enter yourself in My portfolio, we leave out broker fees, platform charges and the gap between buying and selling prices.'),
          h('li', null, 'We do not model other taxes, such as US estate tax on US-listed holdings above US$60,000.'),
          h('li', null, 'Free data can contain mistakes. We check each investment before showing it, but cannot catch everything.'))),
      section('Left out for data quality',
        h('p', null, 'Investments that failed our checks are not offered, so you never see a result built on broken data.'),
        leftOut(excluded))));
}
