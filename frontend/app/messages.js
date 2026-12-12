import { dayOf, daysBetween, monthOf } from './dates.js';
import { catalog } from './data.js';
import { longDate, monthLabel } from './format.js';
import { shortNameOf } from './names.js';

// Every engine failure code and note code becomes plain words here, with the next step as an action.
// An action is { label, type, ...payload }. Views decide how to run it.

const STALE_GAP_DAYS = 7;

function startFrom(symbol, date, label) {
  return { label: label ?? `Start from ${monthLabel(date)}`, type: 'set-start', month: monthOf(date), symbol };
}

function firstPriceDate(symbol) {
  return catalog.bySymbol.get(symbol)?.first_date ?? null;
}

const FAILURES = {
  unknown_symbol: (f) => ({
    text: `We don't have an investment called ${f.symbol ?? 'that'}. Pick another one from the list.`,
    action: { label: 'Choose another', type: 'focus-search' },
  }),
  no_price_data: (f) => {
    const first = firstPriceDate(f.symbol);
    const name = shortNameOf(f.symbol);
    return {
      text: first
        ? `We only have ${name} prices from ${monthLabel(first)}, and none for the dates you picked.`
        : `We don't have prices for ${name} yet.`,
      action: first ? startFrom(f.symbol, first) : null,
    };
  },
  no_fx_data: (f) => {
    const currency = f.currency ?? catalog.bySymbol.get(f.symbol)?.currency;
    const first = currency ? catalog.status?.currencies?.[currency]?.first_date : undefined;
    const what = currency ?? (f.symbol ? shortNameOf(f.symbol) : 'that');
    return {
      text: `We can't turn ${what} into Singapore dollars that far back, `
        + 'because our exchange rates start later.',
      action: f.symbol && first ? startFrom(f.symbol, first) : null,
    };
  },
  insufficient_shares: (f) => ({
    text: `You sold more ${f.symbol ? shortNameOf(f.symbol) : 'shares'} than you owned${f.date ? ` on ${longDate(f.date)}` : ''}. `
      + 'Check the number of shares, or add the purchase that comes first.',
    action: null,
  }),
  invalid_input: () => ({
    text: 'Something in your choices does not look right. Check the amount and the dates.',
    action: null,
  }),
  data_unavailable: (f) => ({
    text: `${f.symbol ? shortNameOf(f.symbol) : 'This investment'} could not be loaded: ${f.message ?? 'the stored data did not pass its checks'}.`,
    action: f.symbol ? { label: `Remove ${shortNameOf(f.symbol)}`, type: 'remove', symbol: f.symbol } : null,
  }),
};

/** A failure result becomes { text, action }. Raw engine messages are never shown. */
export function describeFailure(failure) {
  const make = FAILURES[failure.code];
  return make ? make(failure) : {
    text: 'We could not work this out. Try different dates or another investment.',
    action: null,
  };
}

const NOTES = {
  start_adjusted: (n) => (n.requestedStart && monthOf(n.date) === monthOf(n.requestedStart) ? null : {
    text: `We only have ${shortNameOf(n.symbol)} prices from ${dayOf(n.requestedStart ?? '') === '01' || !n.requestedStart ? monthLabel(n.date) : longDate(n.date)}, so your result starts then.`,
    action: startFrom(n.symbol, n.date, `Use ${monthLabel(n.date)} as the start`),
  }),
  end_adjusted: (n) => {
    if (n.requestedEnd && daysBetween(n.date, n.requestedEnd) <= STALE_GAP_DAYS) return null;
    return { text: `Our latest price is from ${longDate(n.date)}, so the result ends on that day.`, action: null };
  },
  fx_stale: (n) => ({
    text: `Our ${n.currency} exchange rate was a little out of date around ${longDate(n.date)}, `
      + 'so the numbers may be slightly off.',
    action: null,
  }),
  trade_after_end: () => ({
    text: 'Some purchases are dated after our latest prices, so they are left out of these totals.',
    action: null,
  }),
  dividend_double_count: (n) => ({
    text: `You added a ${shortNameOf(n.symbol)} dividend by hand for a day our price data also credits one automatically on the ex-date, `
      + 'so it is counted twice here. If your statement shows only one, delete the hand-added one.',
    action: null,
  }),
};

/** Notes become a short list of { text, action }. Repeats and unimportant notes are dropped. */
export function describeNotes(result, { requestedStart, requestedEnd } = {}) {
  const seen = new Set();
  const out = [];
  for (const note of result.notes ?? []) {
    const make = NOTES[note.code];
    const described = make?.({ ...note, requestedStart, requestedEnd });
    if (described && !seen.has(described.text)) {
      seen.add(described.text);
      out.push(described);
    }
  }
  return out;
}

export function previousResultLabel(inputsLabel, kind = 'updating') {
  const head = kind === 'failed'
    ? 'Previous result — the update did not work'
    : kind === 'blocked'
      ? 'Previous result — inputs changed'
      : 'Previous result — inputs changed, updating now';
  return inputsLabel ? `${head}. Calculated from ${inputsLabel.replace(/\.$/, '')}.` : `${head}.`;
}

export function describeLoadError(error) {
  const subject = error.subject ?? 'this investment';
  if (error.validationReason) {
    return {
      title: `We couldn't load data for ${subject}`,
      text: `The stored data did not pass its checks: ${error.validationReason}.`,
    };
  }
  return {
    title: `We couldn't load data for ${subject}`,
    text: 'Please check your connection, then try again.',
  };
}
