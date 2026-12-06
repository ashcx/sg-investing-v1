// Friendly names for the picks beginners reach for first.
export const POPULAR = [
  { symbol: 'CSPX.L', label: 'S&P 500' },
  { symbol: 'VWRA.L', label: 'World' },
  { symbol: 'ES3.SI', label: 'Singapore STI' },
  { symbol: 'QQQ', label: 'Nasdaq 100' },
  { symbol: 'D05.SI', label: 'DBS' },
  { symbol: 'AAPL', label: 'Apple' },
];

export function cleanName(name) {
  return name.replace(/\s+UCITS.*$/i, '').replace(/\s*\((Acc|Dist)\)\s*$/i, '').trim();
}

export function popularLabel(symbol) {
  return POPULAR.find((p) => p.symbol === symbol)?.label ?? null;
}
