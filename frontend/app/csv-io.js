import { checkEntry } from './entry.js';

const COLUMNS = ['date', 'side', 'symbol', 'shares', 'price', 'fees'];
const BOM = new RegExp(`^${String.fromCharCode(0xfeff)}`);
const REQUIRED = ['date', 'side', 'symbol', 'shares'];

export function entriesToCsv(entries) {
  const rows = entries.map((e) => COLUMNS.map((c) => e[c] ?? '').join(','));
  return `${[COLUMNS.join(','), ...rows].join('\n')}\n`;
}

/** Read a CSV back. Returns { entries, errors } where errors are plain-language lines. */
export function entriesFromCsv(text) {
  const lines = text.replace(BOM, '').split(/\r?\n/).filter((line) => line.trim() !== '');
  if (!lines.length) return { entries: [], errors: ['That file is empty.'] };
  const header = lines[0].split(',').map((cell) => cell.trim().toLowerCase());
  const missing = REQUIRED.filter((name) => !header.includes(name));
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
