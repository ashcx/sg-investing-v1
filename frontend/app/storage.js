import { catalog } from './data.js';
import { checkEntry } from './entry.js';
import legacyCatalog from './legacy-catalog.json' with { type: 'json' };
import { mapLegacyRow } from './legacy-mapping.js';

const KEY = 'sg-invest.portfolio.v1';
const LEGACY_PROMPT_KEY = 'sg-invest.legacy-migration-prompt.v1';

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

/** True once the first-visit migration offer has been answered or imported. */
export function legacyPromptHandled() {
  try {
    return localStorage.getItem(LEGACY_PROMPT_KEY) !== null;
  } catch {
    return false;
  }
}

/** Remembers the offer is done, so it is not shown again. */
export function markLegacyPromptHandled() {
  try {
    localStorage.setItem(LEGACY_PROMPT_KEY, 'handled');
  } catch {
    // A blocked store just means the offer may show again next visit.
  }
}

/**
 * Resolves a legacy security_id against the redesign catalog. Production ids
 * are UUIDs mapped through the bundled legacy catalog (generated from the
 * legacy `main` catalog, provenance in legacy-catalog.json `source`); a
 * plain ticker id still resolves for seeded fixtures. Unknown ids and ids
 * whose ticker is not in the redesign catalog return null.
 */
export function resolveLegacySymbol(securityId) {
  if (typeof securityId !== 'string' || !securityId) return null;
  const mapped = Object.hasOwn(legacyCatalog.ticker_by_security_id, securityId)
    ? legacyCatalog.ticker_by_security_id[securityId]
    : securityId;
  return catalog.bySymbol.has(mapped) ? mapped : null;
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed.'));
  });
}

/**
 * Reads the legacy ledger store (`sg-invest-cache`, store `ledger`, key `current`)
 * without ever writing to it. Opens without a version and runs only a
 * readonly transaction, so the ledger contents are never changed.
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
 * Builds the migration candidate through injected adapters, so Node tests run
 * without browser storage. The source is only read and nothing is written:
 * the caller evaluates `candidate` first and commits only on success. Entries
 * already present by id are left alone, so planning twice adds nothing twice.
 * Returns { current, candidate, added, skipped: [{ row, reason }], duplicates, total }.
 */
export async function planLegacyLedger({ source, target, resolveSymbol }) {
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
  return { current, candidate: [...current, ...added], added, skipped, duplicates, total: rows.length };
}

/** Persists a planned candidate. Returns { added, skipped, duplicates, saved, total }. */
export async function commitLegacyLedger(plan, target) {
  const { added, skipped, duplicates, total } = plan;
  let saved = true;
  if (added.length) saved = (await target.write(plan.candidate)) !== false;
  return { added, skipped, duplicates, saved, total };
}

/** Plans and immediately commits a migration. Returns the commit report. */
export async function migrateLegacyLedger({ source, target, resolveSymbol }) {
  return commitLegacyLedger(await planLegacyLedger({ source, target, resolveSymbol }), target);
}
