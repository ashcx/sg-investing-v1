export const FAILURE_CODES = Object.freeze([
  'unknown_symbol', 'no_price_data', 'no_fx_data', 'insufficient_shares', 'invalid_input', 'invalid_data',
]);
export const NOTE_CODES = Object.freeze([
  'end_adjusted', 'start_adjusted', 'fx_stale', 'trade_after_end', 'dividend_double_count',
]);

function withContext(base, context) {
  const out = { ...base };
  for (const key of ['symbol', 'currency', 'date']) {
    if (context[key] !== undefined) out[key] = context[key];
  }
  return out;
}

export function failure(code, message, context = {}) {
  return withContext({ ok: false, code, message }, context);
}

export function note(code, message, context = {}) {
  return withContext({ code, message }, context);
}

function noteKey(n) {
  return [n.date ?? '', n.code, n.symbol ?? '', n.currency ?? ''];
}

function compareKeys(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

/** Notes in a stable order (date, code, symbol, currency), one per distinct key. */
export function normalizeNotes(notes) {
  const unique = new Map();
  for (const n of notes) {
    const key = noteKey(n).join('|');
    if (!unique.has(key)) unique.set(key, n);
  }
  return [...unique.values()].sort((a, b) => compareKeys(noteKey(a), noteKey(b)));
}
