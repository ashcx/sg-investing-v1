import { catalog } from './data.js';
import { cleanName, popularLabel } from './popular.js';

/** The plain name shown to people, for example "iShares Core S&P 500". */
export function nameOf(symbol) {
  const security = catalog.bySymbol.get(symbol);
  return security ? cleanName(security.name) : symbol;
}

/** The short label for chips and table rows: "S&P 500" for the popular picks, otherwise the plain name. */
export function shortNameOf(symbol) {
  return popularLabel(symbol) ?? nameOf(symbol);
}
