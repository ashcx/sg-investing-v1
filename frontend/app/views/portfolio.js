import { evaluatePortfolio } from '../calc.js';
import { DataLoadError, ensureMarket, market } from '../data.js';
import { downloadCsv, downloadTemplate, entriesFromCsv } from '../csv-io.js';
import { describeEntry } from '../entry.js';
import { renderEntries } from '../entries-list.js';
import { h } from '../dom.js';
import { createLiveSlot } from '../live-slot.js';
import { describeFailure, describeLoadError } from '../messages.js';
import { createEntryForm } from '../portfolio-form.js';
import { renderPortfolio } from '../portfolio-results.js';
import { sampleEntries } from '../sample.js';
import {
  commitLegacyLedger, legacyIndexedDbSource, legacyPromptHandled, loadEntries, localStorageTarget,
  markLegacyPromptHandled, planLegacyLedger, resolveLegacySymbol, saveEntries,
} from '../storage.js';
import { button, noteList, problem } from '../ui.js';
import { securityView } from '../../engine/index.js';

export const title = 'My portfolio';

function dividendSymbolsOf(entriesList) {
  return [...new Set(entriesList.filter((e) => e.type === 'dividend').map((e) => e.symbol).filter(Boolean))];
}

function doubleCountLines(entriesList) {
  return entriesList
    .filter((entry) => entry.type === 'dividend' && entry.symbol)
    .filter((entry) => {
      const parsed = market.securities.get(entry.symbol);
      if (!parsed) return false;
      const view = securityView(parsed);
      const day = view.dates.find((d) => d >= entry.date);
      return day !== undefined && (view.events.get(day) ?? []).some((e) => e.type === 'dividend');
    })
    .map((entry) => `${describeEntry(entry)} may already be credited on the ex-date, `
      + 'because the price data credits a dividend on that ex-date.');
}

function doubleCountBlock(lines, heading) {
  return lines.length
    ? [h('p', null, heading), h('ul', { class: 'import-warnings' }, lines.map((line) => h('li', null, line)))]
    : [];
}

function importPreview(result, currentCount, warnings, { onConfirm, onCancel }) {
  const { entries: found, errors } = result;
  const children = [
    h('h3', null, 'Import preview'),
    found.length
      ? h('p', null, `These ${found.length} ${found.length === 1 ? 'entry' : 'entries'} will replace your `
        + `current list of ${currentCount}. Nothing changes until you confirm.`)
      : h('p', null, 'Nothing in that file can be imported. Your current list is unchanged.'),
  ];
  if (found.length) {
    children.push(h('ul', { class: 'import-rows' }, found.map((entry) => h('li', null, describeEntry(entry)))));
  }
  if (errors.length) {
    children.push(h('p', null, found.length ? 'These rows have problems and will be skipped:' : 'Problems in that file:'));
    children.push(h('ul', { class: 'import-errors' }, errors.map((error) => h('li', null, error))));
  }
  children.push(...doubleCountBlock(warnings, 'One of these dividends may be counted twice:'));
  children.push(h('div', { class: 'form-actions' },
    found.length ? button('Import these entries', onConfirm, 'primary') : null,
    button(found.length ? 'Cancel import' : 'Dismiss', onCancel, 'quiet')));
  return h('section', { class: 'import-preview panel', 'aria-label': 'Import preview' }, children);
}

function createImportPreview({ host, countEntries, commitImport, say, restoreFocus }) {
  let pending = null;
  function confirmPreview() {
    if (!pending) return;
    const { entries: found, errors } = pending;
    pending = null;
    host.replaceChildren();
    restoreFocus();
    const skipped = errors.length ? ` Skipped ${errors.length} ${errors.length === 1 ? 'row' : 'rows'} with problems.` : '';
    commitImport(found, `Imported ${found.length} ${found.length === 1 ? 'entry' : 'entries'}. This replaced your list.${skipped}`);
  }
  function cancelPreview() {
    pending = null;
    host.replaceChildren();
    say('Import cancelled. Your list is unchanged.');
    restoreFocus();
  }
  return {
    show(result) {
      pending = result.entries.length ? result : null;
      say(result.entries.length
        ? `Import preview: ${result.entries.length} ${result.entries.length === 1 ? 'entry' : 'entries'} ready. Nothing changes until you confirm.`
        : 'Import preview: nothing in that file can be imported. Your current list is unchanged.');
      host.replaceChildren(importPreview(result, countEntries(), doubleCountLines(result.entries),
        { onConfirm: confirmPreview, onCancel: cancelPreview }));
    },
  };
}

function migrationReport(report) {
  const children = [
    h('h3', null, 'Old ledger migration'),
    h('p', null, `Imported ${report.added.length} ${report.added.length === 1 ? 'entry' : 'entries'} from your old ledger.`
      + (report.duplicates ? ` ${report.duplicates} were already in your list.` : '')),
  ];
  if (report.skipped.length) {
    children.push(h('p', null, 'These old rows were skipped:'));
    children.push(h('ul', { class: 'import-errors' },
      report.skipped.map((skip) => h('li', null, `Row ${skip.row}: ${skip.reason}`))));
  } else {
    children.push(h('p', null, 'No old rows were skipped.'));
  }
  children.push(...doubleCountBlock(doubleCountLines(report.added),
    'One of these dividends may be counted twice in your totals:'));
  return h('section', { class: 'import-preview panel', 'aria-label': 'Old ledger migration result' }, children);
}

async function importLegacyLedger(host, { refresh, say, slot }) {
  let plan;
  try {
    plan = await planLegacyLedger({
      source: legacyIndexedDbSource(),
      target: localStorageTarget(),
      resolveSymbol: resolveLegacySymbol,
    });
  } catch {
    say('We could not read your old ledger in this browser.');
    return;
  }
  if (!plan.total) {
    host.replaceChildren();
    say('No old ledger found in this browser.');
    return;
  }
  if (plan.added.length) {
    let result;
    try {
      result = await evaluatePortfolio(plan.candidate);
    } catch (error) {
      if (!(error instanceof DataLoadError)) console.error(error);
      const parts = error instanceof DataLoadError
        ? describeLoadError(error)
        : { title: 'Something went wrong', text: 'Please try again.' };
      slot.fail(problem({
        ...parts, actionLabel: 'Import old ledger',
        onAction: () => importLegacyLedger(host, { refresh, say, slot }),
      }));
      say('Import did not work. Your old ledger was not imported. Your list is unchanged.');
      return;
    }
    if (!result.ok) {
      slot.fail(renderValue(result, plan.candidate));
      say('Import did not work. Your old ledger was not imported. Your list is unchanged.');
      return;
    }
  }
  const report = await commitLegacyLedger(plan, localStorageTarget());
  if (!report.saved) {
    say('Your browser would not save the migrated entries, so your list is unchanged.');
    return;
  }
  markLegacyPromptHandled();
  const dividendSymbols = dividendSymbolsOf(report.added);
  if (dividendSymbols.length) await ensureMarket(dividendSymbols).catch(() => {});
  host.replaceChildren(migrationReport(report));
  refresh();
  say(`Imported ${report.added.length} ${report.added.length === 1 ? 'entry' : 'entries'} from your old ledger.`);
}

async function offerLegacyMigration(host, { refresh, say, slot, onDetected }) {
  if (legacyPromptHandled()) return;
  let rows;
  try {
    rows = await legacyIndexedDbSource().readRows();
  } catch {
    return;
  }
  if (!rows.length) return;
  onDetected?.();
  host.replaceChildren(h('section', { class: 'import-preview panel', 'aria-label': 'Old ledger import offer' },
    h('h3', null, 'Import your old ledger?'),
    h('p', null, `We found ${rows.length} ${rows.length === 1 ? 'entry' : 'entries'} in this browser `
      + 'from the old site. Importing copies them into your list here. '
      + 'Your old ledger stays unchanged either way.'),
    h('div', { class: 'form-actions' },
      button('Import my old ledger', () => importLegacyLedger(host, { refresh, say, slot }), 'primary'),
      button('Not now', () => {
        markLegacyPromptHandled();
        host.replaceChildren();
        say('You can import your old ledger any time with the Import old ledger button.');
      }, 'quiet'))));
}

function entriesLabel(list) {
  return `${list.length} ${list.length === 1 ? 'entry' : 'entries'}: ${list.map((e) => describeEntry(e)).join('; ')}`;
}

function emptyState(form, commit) {
  return h('div', { class: 'empty-state' }, h('h2', { class: 'headline' }, 'Nothing here yet'),
    h('p', { class: 'idle' }, 'Add what you have bought, and we show what it is worth today in Singapore dollars. Your list stays on this device.'),
    h('div', { class: 'form-actions' },
      button('Try a sample portfolio', () => commit(sampleEntries(), 'Added an example portfolio. Clear it any time.'))));
}

function renderValue(result, list) {
  return result.ok
    ? renderPortfolio(result, { cashFunded: executedCashFunded(list, result) })
    : h('div', { class: 'result' }, noteList([describeFailure(result)], () => {}));
}

async function tryImport(candidate, message, { slot, commit, say }) {
  let result;
  try {
    result = await evaluatePortfolio(candidate);
  } catch (error) {
    if (!(error instanceof DataLoadError)) console.error(error);
    const parts = error instanceof DataLoadError
      ? describeLoadError(error)
      : { title: 'Something went wrong', text: 'Please try again.' };
    slot.fail(problem({ ...parts, actionLabel: 'Retry', onAction: () => tryImport(candidate, message, { slot, commit, say }) }));
    say('Import did not work. Your list is unchanged.');
    return;
  }
  if (!result.ok) {
    slot.fail(renderValue(result, candidate));
    say('Import did not work. Your list is unchanged.');
    return;
  }
  commit(candidate, message);
}

function executedCashFunded(entries, result) {
  const excluded = new Set((result.notes ?? [])
    .filter((n) => n.code === 'trade_after_end' && !n.symbol)
    .map((n) => n.date));
  return entries.some((entry) => (entry.type === 'cash_deposit' || entry.type === 'cash_withdrawal')
    && !excluded.has(entry.date));
}

function createStatusLine(status) {
  return (text, undo) => {
    status.hidden = !text;
    status.replaceChildren(...[
      ...(text ? [text] : []),
      ...(undo ? [button('Undo', undo, 'quiet')] : []),
    ]);
  };
}

function wireImportFile(input, preview) {
  input.addEventListener('change', async () => {
    const [file] = input.files;
    input.value = '';
    if (!file) return;
    const parsed = entriesFromCsv(await file.text());
    const dividendSymbols = dividendSymbolsOf(parsed.entries);
    if (dividendSymbols.length) await ensureMarket(dividendSymbols).catch(() => {});
    preview.show(parsed);
  });
}

function createEntriesToolbar({ getEntries, onImport, onLegacy, onClear }) {
  const exportBtn = button('Export CSV', () => downloadCsv(getEntries()));
  const clearBtn = button('Clear all', onClear, 'quiet');
  const legacyBtn = button('Import old ledger', onLegacy, 'quiet');
  legacyBtn.hidden = true;
  const group = h('div', { class: 'toolbar-group' },
    exportBtn, button('Import CSV', onImport), legacyBtn, clearBtn);
  const hint = h('p', { class: 'import-hint hint-text' },
    'Import needs a CSV with columns: date, type (or side), symbol, currency, shares, price, fees, cashAmount. ',
    button('Download a template', () => downloadTemplate(), 'quiet'));
  return { group, hint, exportBtn, clearBtn, legacyBtn };
}

export function mount(container) {
  let entries = loadEntries();
  const status = h('div', { class: 'status-line', role: 'status', tabindex: '-1', hidden: true });
  const say = createStatusLine(status);
  const listHost = h('div');
  const previewHost = h('div');
  const migrationHost = h('div');
  const importInput = h('input', { type: 'file', accept: '.csv,text/csv', hidden: true });
  const form = createEntryForm({
    onSave: saveOne,
    onCancel: () => say(''),
    hasTradesWithoutCash: () => entries.some((e) => e.type === 'buy' || e.type === 'sell')
      && !entries.some((e) => e.type === 'cash_deposit' || e.type === 'cash_withdrawal'),
  });

  const slot = createLiveSlot({
    wait: 0,
    idle: () => (entries.length ? null : emptyState(form, commit)),
    snapshot: () => entries.map((entry) => ({ ...entry })),
    isGood: (result) => result.ok,
    inputsLabel: (snap) => entriesLabel(snap),
    compute: (snap) => evaluatePortfolio(snap),
    render: (result, snap) => renderValue(result, snap),
  });

  function commit(next, message) {
    const before = entries;
    entries = next;
    if (!saveEntries(entries)) say('Your browser would not save this list, so it will be lost when you close the page.');
    else say(message, message ? () => commit(before, 'Undone.') : null);
    redraw();
  }

  function saveOne(entry) {
    const exists = entries.some((e) => e.id === entry.id);
    commit(exists ? entries.map((e) => (e.id === entry.id ? entry : e)) : [...entries, entry],
      `Saved the ${describeEntry(entry)}.`);
  }

  const toolbar = createEntriesToolbar({
    getEntries: () => entries,
    onImport: () => importInput.click(),
    onLegacy: () => importLegacyLedger(migrationHost, {
      refresh: () => { entries = loadEntries(); redraw(); }, say, slot,
    }),
    onClear: () => commit([], 'Cleared your list.'),
  });

  function redraw() {
    toolbar.exportBtn.disabled = !entries.length;
    toolbar.clearBtn.disabled = !entries.length;
    listHost.replaceChildren(entries.length ? renderEntries(entries, {
      onEdit: (entry) => form.load(entry),
      onDelete: (entry) => commit(entries.filter((e) => e.id !== entry.id), `Deleted the ${describeEntry(entry)}.`),
    }) : h('p', { class: 'idle' }, 'Your entries will be listed here.'));
    if (!status.hidden && document.activeElement === document.body) status.focus({ preventScroll: true });
    slot.run();
  }

  const preview = createImportPreview({
    host: previewHost,
    countEntries: () => entries.length,
    commitImport: (candidate, message) => tryImport(candidate, message, { slot, commit, say }),
    say,
    restoreFocus: () => status.focus(),
  });

  wireImportFile(importInput, preview);
  container.append(
    h('div', { class: 'intro' }, h('h1', null, 'My portfolio'),
      h('p', { class: 'lede' }, 'Keep a list of what you have bought and sold. It is saved only in this browser.')),
    h('div', { class: 'two-col' }, h('div', { class: 'panel' }, form.el), slot.el),
    h('section', { class: 'panel', 'aria-labelledby': 'entries-heading' },
      h('div', { class: 'toolbar' }, h('h2', { id: 'entries-heading' }, 'Your entries'),
        toolbar.group, importInput),
      toolbar.hint,
      status, previewHost, migrationHost, listHost));
  redraw();
  void offerLegacyMigration(migrationHost, {
    refresh: () => { entries = loadEntries(); redraw(); }, say, slot,
    onDetected: () => { toolbar.legacyBtn.hidden = false; },
  });
  return slot.stop;
}
