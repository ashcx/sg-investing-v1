import { checkEntry } from './entry.js';

const COLUMNS = ['date', 'type', 'side', 'symbol', 'currency', 'shares', 'price', 'fees', 'cashAmount', 'amountSgd'];
const BOM = new RegExp(`^${String.fromCharCode(0xfeff)}`);

export function entriesToCsv(entries) {
  const rows = entries.map((e) => COLUMNS.map((c) => {
    if (c === 'side') return e.side ?? (e.type === 'buy' || e.type === 'sell' ? e.type : '');
    if (c === 'type') return e.type ?? e.side ?? '';
    return e[c] ?? '';
  }).join(','));
  return `${[COLUMNS.join(','), ...rows].join('\n')}\n`;
}

/** Read a CSV back. Returns { entries, errors } where errors are plain-language lines. */
export function entriesFromCsv(text) {
  const lines = text.replace(BOM, '').split(/\r?\n/).filter((line) => line.trim() !== '');
  if (!lines.length) return { entries: [], errors: ['That file is empty.'] };
  const canonical = { amountsgd: 'amountSgd', cashamount: 'cashAmount' };
  const header = lines[0].split(',').map((cell) => {
    const name = cell.trim().toLowerCase();
    return canonical[name] ?? name;
  });
  const missing = [];
  if (!header.includes('date')) missing.push('date');
  if (!header.includes('type') && !header.includes('side')) missing.push('type (or side)');
  if (missing.length) {
    return { entries: [], errors: [`The first line should name the columns, including ${missing.join(', ')}.`] };
  }
  const entries = [];
  const errors = [];
  lines.slice(1).forEach((line, index) => {
    const cells = line.split(',').map((cell) => cell.trim());
    const raw = Object.fromEntries(header.map((name, i) => [name, cells[i] ?? '']));
    const { entry, errors: found } = checkEntry(raw);
    if (entry) entries.push(entry);
    else errors.push(`Line ${index + 2}: ${Object.values(found)[0]}`);
  });
  return { entries, errors };
}

export function downloadCsv(entries) {
  const url = URL.createObjectURL(new Blob([entriesToCsv(entries)], { type: 'text/csv' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: 'sg-invest-portfolio.csv' });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
