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

export function mount(container) {
  let entries = loadEntries();
  const status = h('div', { class: 'status-line', role: 'status', hidden: true });
  const listHost = h('div');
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
    }) : h('p', { class: 'idle' }, 'Your purchases and sales will be listed here.'));
    slot.run();
  }

  async function importFile() {
    const [file] = importInput.files;
    importInput.value = '';
    if (!file) return;
    const { entries: found, errors } = entriesFromCsv(await file.text());
    if (errors.length) say(`We could not import that file. ${errors.slice(0, 3).join(' ')}`);
    else commit(found, `Imported ${found.length} ${found.length === 1 ? 'entry' : 'entries'}. This replaced your list.`);
  }

  importInput.addEventListener('change', importFile);
  container.append(
    h('div', { class: 'intro' }, h('h1', null, 'My portfolio'),
      h('p', { class: 'lede' }, 'Keep a list of what you have bought and sold. It is saved only in this browser.')),
    h('div', { class: 'two-col' }, h('div', { class: 'panel' }, form.el), slot.el),
    h('section', { class: 'panel', 'aria-labelledby': 'entries-heading' },
      h('div', { class: 'toolbar' }, h('h2', { id: 'entries-heading' }, 'Your purchases and sales'),
        h('div', { class: 'toolbar-group' },
          button('Export CSV', () => downloadCsv(entries)),
          button('Import CSV', () => importInput.click()),
          button('Clear all', () => commit([], 'Cleared your list.'), 'quiet')), importInput),
      status, listHost));
  redraw();
  return slot.stop;
}
