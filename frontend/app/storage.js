import { checkEntry } from './entry.js';

const KEY = 'sg-invest.portfolio.v1';

/** Saved purchases and sales. Anything unreadable is skipped, and a blocked browser store gives an empty list. */
export function loadEntries() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.map((raw) => checkEntry(raw).entry).filter(Boolean);
  } catch {
    return [];
  }
}

/** Returns false when the browser would not save (private mode, full storage). */
export function saveEntries(entries) {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}
