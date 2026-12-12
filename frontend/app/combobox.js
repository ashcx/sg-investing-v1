import { catalog } from './data.js';
import { h, uid } from './dom.js';
import { shortNameOf } from './names.js';
import { cleanName, popularLabel } from './popular.js';
import { coverageLines, searchSecurities } from './search.js';
import { optionBadgeText } from './tax.js';

function nextIndex(active, step, count) {
  return active < 0 ? (step > 0 ? 0 : count - 1) : (active + step + count) % count;
}

function optionNode(security, id, onPick, onPreview) {
  return h('li', {
    id,
    role: 'option',
    class: 'combo-option',
    'aria-selected': 'false',
    onMousedown: (event) => event.preventDefault(),
    onMouseenter: () => onPreview(security),
    onClick: () => onPick(security),
  }, h('span', { class: 'combo-name' }, shortNameOf(security.symbol)),
  h('span', { class: 'combo-meta' },
    `${security.symbol} · ${security.exchange} · ${security.currency}${security.isin ? ` · ${security.isin}` : ''} · ${optionBadgeText(security)}`));
}

function emptyChildren(onReset) {
  return [
    'No match. Try a name, symbol or ISIN. ',
    'Some investments have no ISIN on file and can still be found by name or symbol. ',
    h('button', { type: 'button', class: 'combo-reset', onClick: onReset }, 'Show popular picks'),
  ];
}

function previewChildren(security) {
  return [
    h('p', { class: 'combo-preview-title' }, `${shortNameOf(security.symbol)} · ${security.symbol}`),
    ...coverageLines(security).map((line) => h('p', { class: 'combo-preview-line' }, line)),
  ];
}

function comboInput({ inputId, listId, placeholder, text, describedBy }) {
  return h('input', {
    id: inputId,
    class: 'combo-input',
    type: 'text',
    role: 'combobox',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    placeholder,
    value: text,
    'aria-expanded': 'false',
    'aria-controls': listId,
    'aria-autocomplete': 'list',
    'aria-describedby': describedBy ?? null,
  });
}

const watchedLists = new Set();
let resizeWired = false;

function recapList(input, list) {
  if (!list.hidden && list.isConnected) capListToViewport(input, list);
}

function capListToViewport(input, list) {
  watchedLists.add({ input, list });
  if (!resizeWired) {
    resizeWired = true;
    window.addEventListener('resize', () => watchedLists.forEach((pair) => recapList(pair.input, pair.list)));
  }
  const box = input.getBoundingClientRect();
  const room = Math.max(140, window.innerHeight - box.bottom - 16);
  list.style.maxHeight = `${Math.min(320, room)}px`;
}

function announcement(query, count) {
  if (!query) return '';
  return count ? `${count} result${count === 1 ? '' : 's'}` : 'No investments match';
}

function exactMatches(typed) {
  const q = typed.trim().replace(/\s+/g, ' ').toLowerCase();
  if (!q) return [];
  return catalog.universe.filter((security) => [
    security.symbol, shortNameOf(security.symbol), cleanName(security.name), popularLabel(security.symbol),
  ].some((candidate) => candidate?.toLowerCase() === q));
}

let lastPointer = { target: null, at: 0 };
let pointerWired = false;

function createCommitment({ input, status, clearOnSelect, close, onCommit, root }) {
  let committedText = input.value;
  let timer = null;
  let invalidOverride = null;
  function syncInvalid() {
    const invalid = invalidOverride ?? input.value.trim() !== committedText;
    if (invalid) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
  function choose(security) {
    clearTimeout(timer);
    close();
    committedText = clearOnSelect ? '' : shortNameOf(security.symbol);
    input.value = committedText;
    syncInvalid();
    status.textContent = '';
    onCommit(security.symbol);
  }
  function revert() {
    clearTimeout(timer);
    input.value = committedText;
    syncInvalid();
    status.textContent = '';
  }
  function commitOrRevert() {
    const typed = input.value.trim();
    if (typed === committedText) return syncInvalid();
    const matches = exactMatches(typed);
    if (matches.length === 1) return choose(matches[0]);
    input.value = committedText;
    syncInvalid();
    if (typed) status.textContent = `Pick '${typed}' from the list.`;
  }
  function wireBlur() {
    if (!pointerWired) {
      pointerWired = true;
      window.addEventListener('pointerdown', (event) => {
        lastPointer = { target: event.target, at: Date.now() };
      }, true);
    }
    root.addEventListener('focusout', (event) => {
      if (root.contains(event.relatedTarget)) return;
      const clicked = event.relatedTarget && event.relatedTarget === lastPointer.target
        && Date.now() - lastPointer.at < 2000;
      if (!clicked) { commitOrRevert(); close(); return; }
      const land = () => {
        window.removeEventListener('pointerup', land);
        setTimeout(() => { commitOrRevert(); close(); }, 0);
      };
      window.addEventListener('pointerup', land);
    });
  }
  wireBlur();
  return {
    choose, commitOrRevert, revert, syncInvalid,
    cancelStatus: () => clearTimeout(timer),
    setInvalidOverride: (value) => { invalidOverride = value; syncInvalid(); },
    setText: (value) => { committedText = value; input.value = value; syncInvalid(); status.textContent = ''; },
    clearCommitted: () => { committedText = ''; },
    scheduleStatus: (query, count) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (input.value.trim() === query) status.textContent = announcement(query, count);
      }, 300);
    },
  };
}

/**
 * An accessible search box for investments (ARIA 1.2 combobox with a listbox popup).
 * Options: label, placeholder, text (initial), clearOnSelect, describedBy, onSelect(symbol).
 */
export function createCombobox({ label, placeholder, text = '', clearOnSelect = false, describedBy = null, onSelect }) {
  const inputId = uid('combo-input');
  const listId = uid('combo-list');
  let results = []; let active = -1;
  const input = comboInput({ inputId, listId, placeholder, text, describedBy });
  const list = h('ul', { id: listId, class: 'combo-list', role: 'listbox', 'aria-label': label, hidden: true });
  const empty = h('div', { class: 'combo-empty', hidden: true });
  const preview = h('div', { class: 'combo-preview', hidden: true });
  const status = h('p', { class: 'sr-only', role: 'status' });
  const root = h('div', { class: 'combo' }, h('label', { for: inputId }, label),
    h('div', { class: 'combo-box' }, input, list, empty), preview, status);

  function showPreview(security) {
    preview.hidden = false;
    preview.replaceChildren(...previewChildren(security));
  }

  function setActive(index) {
    active = index;
    list.querySelectorAll('[role=option]').forEach((option, i) => {
      option.setAttribute('aria-selected', String(i === index));
      if (i === index) option.scrollIntoView({ block: 'nearest' });
    });
    if (index >= 0) input.setAttribute('aria-activedescendant', `${listId}-${index}`);
    else input.removeAttribute('aria-activedescendant');
    if (index >= 0 && results[index]) showPreview(results[index]);
  }

  function close() {
    commitment?.cancelStatus();
    list.hidden = true;
    empty.hidden = true;
    preview.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    setActive(-1);
  }

  const commitment = createCommitment({
    input, status, clearOnSelect, close, onCommit: onSelect, root,
  });

  function open() {
    const query = input.value.trim();
    results = searchSecurities(catalog.universe, input.value);
    const rows = results.map((security, i) => optionNode(security, `${listId}-${i}`, commitment.choose, showPreview));
    const none = query && !results.length;
    list.replaceChildren(...(none ? [] : rows));
    empty.replaceChildren(...(none ? emptyChildren(() => {
      commitment.clearCommitted(); input.value = ''; open(); input.focus();
    }) : []));
    empty.hidden = !none;
    list.hidden = rows.length === 0;
    if (!list.hidden) capListToViewport(input, list);
    input.setAttribute('aria-expanded', String(!list.hidden));
    setActive(-1);
    commitment.syncInvalid();
    if (results.length) showPreview(results[0]);
    else preview.hidden = true;
    commitment.scheduleStatus(query, results.length);
  }

  function move(step) {
    if (list.hidden) open();
    if (results.length) setActive(nextIndex(active, step, results.length));
  }

  const keys = {
    ArrowDown: (event) => { event.preventDefault(); move(1); },
    ArrowUp: (event) => { event.preventDefault(); move(-1); },
    Enter: (event) => {
      event.preventDefault();
      if (active >= 0) commitment.choose(results[active]);
    },
    Escape: (event) => {
      if (!list.hidden) event.preventDefault();
      commitment.revert();
      close();
    },
  };

  input.addEventListener('keydown', (event) => keys[event.key]?.(event));
  input.addEventListener('input', open);
  input.addEventListener('focus', () => { input.select(); open(); });
  return {
    el: root, input, focus: () => input.focus(), setText: commitment.setText,
    setInvalidOverride: commitment.setInvalidOverride,
  };
}
