import { catalog } from './data.js';
import { checkEntry } from './entry.js';
import { mapLegacyRow } from './legacy-mapping.js';

const KEY = 'sg-invest.portfolio.v1';

/** Saved entries. Anything unreadable is skipped, and a blocked browser store gives an empty list. */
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

export function localStorageTarget() {
  return { read: () => loadEntries(), write: (entries) => saveEntries(entries) };
}

/**
 * Resolves a legacy security_id against the redesign catalog. Legacy ids are
 * tickers in seeded fixtures; production UUID ids resolve in Sprint 23, where
 * the first-visit migration prompt owns the legacy catalog mapping.
 */
export function resolveLegacySymbol(securityId) {
  return typeof securityId === 'string' && catalog.bySymbol.has(securityId) ? securityId : null;
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed.'));
  });
}

/**
 * Reads the legacy ledger store (`sg-invest-cache`, store `ledger`, key `current`)
 * without ever writing to it. Opens without a version so it creates nothing.
 */
export function legacyIndexedDbSource() {
  return {
    async readRows() {
      if (typeof indexedDB === 'undefined') return [];
      let db = null;
      try {
        db = await requestToPromise(indexedDB.open('sg-invest-cache'));
        if (!db.objectStoreNames.contains('ledger')) return [];
        const payload = await requestToPromise(
          db.transaction('ledger', 'readonly').objectStore('ledger').get('current'),
        );
        if (Array.isArray(payload)) return payload;
        if (payload && payload.schema === 'sg-invest-ledger' && Array.isArray(payload.rows)) return payload.rows;
        return [];
      } catch {
        return [];
      } finally {
        db?.close();
      }
    },
  };
}

/**
 * Migrates legacy rows into the current list through injected adapters, so Node
 * tests run without browser storage. The source is only read. Entries already
 * present by id are left alone, so running migration twice adds nothing twice.
 * Returns { added, skipped: [{ row, reason }], duplicates, saved, total }.
 */
export async function migrateLegacyLedger({ source, target, resolveSymbol }) {
  const rows = await source.readRows();
  const current = await target.read();
  const knownIds = new Set(current.map((entry) => entry.id).filter(Boolean));
  const added = [];
  const skipped = [];
  let duplicates = 0;
  rows.forEach((row, index) => {
    try {
      const mapped = mapLegacyRow(row, resolveSymbol);
      if (!mapped.trade) {
        skipped.push({ row: index + 1, reason: mapped.error });
        return;
      }
      const { entry, errors } = checkEntry(mapped.trade);
      if (!entry) {
        skipped.push({ row: index + 1, reason: Object.values(errors)[0] });
        return;
      }
      if (entry.id && knownIds.has(entry.id)) {
        duplicates += 1;
        return;
      }
      if (entry.id) knownIds.add(entry.id);
      added.push(entry);
    } catch {
      skipped.push({ row: index + 1, reason: 'This old row could not be read.' });
    }
  });
  let saved = true;
  if (added.length) saved = (await target.write([...current, ...added])) !== false;
  return { added, skipped, duplicates, saved, total: rows.length };
}
