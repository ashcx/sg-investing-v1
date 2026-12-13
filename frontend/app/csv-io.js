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

function headerProblem(header) {
  const seen = new Set();
  for (const name of header) {
    if (seen.has(name)) return `The first line repeats the ${name} column.`;
    seen.add(name);
  }
  if (header.includes('')) return 'The first line has a blank column name.';
  const unknown = header.find((name) => !COLUMNS.includes(name));
  if (unknown !== undefined) return `The first line has a column we do not know: ${unknown}.`;
  const missing = [];
  if (!header.includes('date')) missing.push('date');
  if (!header.includes('type') && !header.includes('side')) missing.push('type (or side)');
  return missing.length ? `The first line should name the columns, including ${missing.join(', ')}.` : null;
}

/** Read a CSV back. Returns { entries, errors } where errors are plain-language lines. */
export function entriesFromCsv(text) {
  const physical = text.replace(BOM, '').split(/\r?\n/);
  const headerIndex = physical.findIndex((line) => line.trim() !== '');
  if (headerIndex < 0) return { entries: [], errors: ['That file is empty.'] };
  const canonical = { amountsgd: 'amountSgd', cashamount: 'cashAmount' };
  const header = physical[headerIndex].split(',').map((cell) => {
    const name = cell.trim().toLowerCase();
    return canonical[name] ?? name;
  });
  const problem = headerProblem(header);
  if (problem) return { entries: [], errors: [problem] };
  const entries = [];
  const errors = [];
  physical.forEach((line, index) => {
    if (index <= headerIndex || line.trim() === '') return;
    const lineNo = index + 1;
    const cells = line.split(',').map((cell) => cell.trim());
    const extras = cells.slice(header.length);
    if (cells.length < header.length || extras.some((cell) => cell !== '')) {
      errors.push(`Line ${lineNo}: This row does not match the columns in the first line.`);
      return;
    }
    const raw = Object.fromEntries(header.map((name, i) => [name, cells[i] ?? '']));
    const { entry, errors: found } = checkEntry(raw);
    if (entry) entries.push(entry);
    else errors.push(`Line ${lineNo}: ${Object.values(found)[0]}`);
  });
  return { entries, errors };
}

export function downloadTemplate() {
  const example = {
    date: '2024-01-15', type: 'buy', side: 'buy', symbol: 'AAPL', currency: 'USD',
    shares: '10', price: '150', fees: '0', cashAmount: '', amountSgd: '',
  };
  downloadCsv([example], 'sg-invest-template.csv');
}

export function downloadCsv(entries, filename = 'sg-invest-portfolio.csv') {
  const url = URL.createObjectURL(new Blob([entriesToCsv(entries)], { type: 'text/csv' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
