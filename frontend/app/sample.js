import { catalog } from './data.js';
import { shiftMonths } from './dates.js';
import { POPULAR } from './popular.js';
import { latestMonth } from './state.js';

const HOLDINGS = [{ shares: '12', monthsAgo: 60 }, { shares: '60', monthsAgo: 48 }, { shares: '1500', monthsAgo: 36 }];

/** A few example purchases in popular investments, so a first-time visitor sees a real result. */
export function sampleEntries() {
  const available = POPULAR.filter((p) => catalog.bySymbol.has(p.symbol));
  return HOLDINGS.slice(0, available.length).map(({ shares, monthsAgo }, i) => {
    const { symbol } = available[i];
    const month = shiftMonths(latestMonth(catalog.status), -monthsAgo);
    const first = catalog.bySymbol.get(symbol).first_date;
    return {
      id: crypto.randomUUID(),
      side: 'buy',
      symbol,
      date: first > `${month}-01` ? first : `${month}-01`,
      shares,
      price: '',
      fees: '',
    };
  });
}
