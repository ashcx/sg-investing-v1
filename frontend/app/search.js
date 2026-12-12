import { longDate } from './format.js';
import { POPULAR, cleanName, popularLabel } from './popular.js';
import { DIVIDEND_TIMING_TEXT, payoutText, withholdingText } from './tax.js';

function score(security, query, isinQuery) {
  const symbol = security.symbol.toLowerCase();
  const name = `${cleanName(security.name)} ${popularLabel(security.symbol) ?? ''}`.toLowerCase();
  if (security.isin) {
    if (security.isin === isinQuery) return 0;
    if (isinQuery.length >= 4 && security.isin.startsWith(isinQuery)) return 1;
  }
  if (symbol === query) return 0;
  if (symbol.startsWith(query)) return 1;
  if (name.split(/[\s/\-(),]+/).some((word) => word.startsWith(query))) return 2;
  if (name.includes(query)) return 3;
  return symbol.includes(query) ? 4 : null;
}

/** Investments matching what was typed, best first. With nothing typed, the popular picks. */
export function searchSecurities(universe, text, limit = 8) {
  const query = text.trim().toLowerCase();
  if (!query) {
    const bySymbol = new Map(universe.map((s) => [s.symbol, s]));
    return POPULAR.map((p) => bySymbol.get(p.symbol)).filter(Boolean);
  }
  const isinQuery = query.toUpperCase().replace(/[\s-]/g, '');
  return universe
    .map((security) => ({ security, rank: score(security, query, isinQuery) }))
    .filter((hit) => hit.rank !== null)
    .sort((a, b) => a.rank - b.rank || a.security.symbol.length - b.security.symbol.length
      || a.security.symbol.localeCompare(b.security.symbol))
    .slice(0, limit)
    .map((hit) => hit.security);
}

/** Plain lines describing one security before it is chosen, from serving data already loaded. */
export function coverageLines(security) {
  return [
    `Coverage: ${longDate(security.first_date)} to ${longDate(security.last_date)}`,
    security.check
      ? `Total-return check: checked ${longDate(security.check.from)} to ${longDate(security.check.to)}`
      : 'Total-return check: none on file (not checked)',
    withholdingText(security),
    payoutText(security),
    ...(security.distribution === 'accumulating' ? [] : [DIVIDEND_TIMING_TEXT]),
    security.isin ? `ISIN: ${security.isin}` : 'No ISIN on file. Search by symbol or name still works.',
  ];
}
