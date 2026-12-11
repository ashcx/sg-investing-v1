import { evaluatePortfolio } from '../calc.js';
import { downloadCsv, entriesFromCsv } from '../csv-io.js';
import { describeEntry } from '../entry.js';
import { renderEntries } from '../entries-list.js';
import { h } from '../dom.js';
import { createLiveSlot } from '../live-slot.js';
import { describeFailure } from '../messages.js';
import { createEntryForm } from '../portfolio-form.js';
import { renderPortfolio } from '../portfolio-results.js';
import { sampleEntries } from '../sample.js';
import { loadEntries, saveEntries } from '../storage.js';
import { button, noteList } from '../ui.js';

export const title = 'My portfolio';

function importPreview(result, currentCount, { onConfirm, onCancel }) {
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
  children.push(h('div', { class: 'form-actions' },
    found.length ? button('Import these entries', onConfirm, 'primary') : null,
    button(found.length ? 'Cancel import' : 'Dismiss', onCancel, 'quiet')));
  return h('section', { class: 'import-preview panel', 'aria-label': 'Import preview' }, children);
}

function createImportPreview(host, countEntries, commitEntries, say) {
  let pending = null;
  function confirmPreview() {
    if (!pending) return;
    const { entries: found, errors } = pending;
    pending = null;
    host.replaceChildren();
    const skipped = errors.length ? ` Skipped ${errors.length} ${errors.length === 1 ? 'row' : 'rows'} with problems.` : '';
    commitEntries(found, `Imported ${found.length} ${found.length === 1 ? 'entry' : 'entries'}. This replaced your list.${skipped}`);
  }
  function cancelPreview() {
    pending = null;
    host.replaceChildren();
    say('Import cancelled. Your list is unchanged.');
  }
  return {
    show(result) {
      pending = result.entries.length ? result : null;
      say('');
      host.replaceChildren(importPreview(result, countEntries(),
        { onConfirm: confirmPreview, onCancel: cancelPreview }));
    },
  };
}

export function mount(container) {
  let entries = loadEntries();
  const status = h('div', { class: 'status-line', role: 'status', hidden: true });
  const listHost = h('div');
  const previewHost = h('div');
  const importInput = h('input', { type: 'file', accept: '.csv,text/csv', hidden: true });
  const form = createEntryForm({ onSave: saveOne, onCancel: () => say('') });

  const slot = createLiveSlot({
    wait: 0,
    idle: () => (entries.length ? null : emptyState()),
    compute: () => evaluatePortfolio(entries),
    render: (result) => (result.ok
      ? renderPortfolio(result)
      : h('div', { class: 'result' }, noteList([describeFailure(result)], () => {}))),
  });

  function say(text, undo) {
    status.hidden = !text;
    status.replaceChildren(text, undo ? button('Undo', undo, 'quiet') : null);
  }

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

  function emptyState() {
    return h('div', { class: 'empty-state' }, h('h2', { class: 'headline' }, 'Nothing here yet'),
      h('p', { class: 'idle' }, 'Add what you have bought, and we show what it is worth today in Singapore dollars. Your list stays on this device.'),
      h('div', { class: 'form-actions' },
        button('Add a purchase', () => form.focus(), 'primary'),
        button('Try a sample portfolio', () => commit(sampleEntries(), 'Added an example portfolio. Clear it any time.'))));
  }

  function redraw() {
    listHost.replaceChildren(entries.length ? renderEntries(entries, {
      onEdit: (entry) => form.load(entry),
      onDelete: (entry) => commit(entries.filter((e) => e.id !== entry.id), `Deleted the ${describeEntry(entry)}.`),
    }) : h('p', { class: 'idle' }, 'Your entries will be listed here.'));
    slot.run();
  }

  const preview = createImportPreview(previewHost, () => entries.length, commit, say);

  async function importFile() {
    const [file] = importInput.files;
    importInput.value = '';
    if (!file) return;
    preview.show(entriesFromCsv(await file.text()));
  }

  importInput.addEventListener('change', importFile);
  container.append(
    h('div', { class: 'intro' }, h('h1', null, 'My portfolio'),
      h('p', { class: 'lede' }, 'Keep a list of what you have bought and sold. It is saved only in this browser.')),
    h('div', { class: 'two-col' }, h('div', { class: 'panel' }, form.el), slot.el),
    h('section', { class: 'panel', 'aria-labelledby': 'entries-heading' },
      h('div', { class: 'toolbar' }, h('h2', { id: 'entries-heading' }, 'Your entries'),
        h('div', { class: 'toolbar-group' },
          button('Export CSV', () => downloadCsv(entries)),
          button('Import CSV', () => importInput.click()),
          button('Clear all', () => commit([], 'Cleared your list.'), 'quiet')), importInput),
      status, previewHost, listHost));
  redraw();
  return slot.stop;
}
