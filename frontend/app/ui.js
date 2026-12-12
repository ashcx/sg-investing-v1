import { h, uid } from './dom.js';

export function button(label, onClick, kind = 'secondary') {
  return h('button', { type: 'button', class: `btn btn-${kind}`, onClick }, label);
}

/** A calm "working on it" block sized like the result it precedes, so the page does not jump. */
export function loading(text) {
  return h('div', { class: 'loading', role: 'status', 'aria-busy': 'true' },
    h('span', { class: 'loading-row' },
      h('span', { class: 'loading-dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
      h('span', null, text)),
    h('div', { class: 'loading-skeleton', 'aria-hidden': 'true' },
      h('span', { class: 'sk sk-value' }), h('span', { class: 'sk sk-line' }),
      h('span', { class: 'sk sk-chart' }), h('span', { class: 'sk sk-line' })));
}

/** Something went wrong: say what, and offer the next step. */
export function problem({ title, text, actionLabel, onAction }) {
  return h('div', { class: 'problem', role: 'alert' },
    title ? h('h3', null, title) : null,
    h('p', null, text),
    actionLabel ? button(actionLabel, onAction, 'primary') : null);
}

/** A short list of gentle notes, each with an optional action button. */
export function noteList(notes, onAction) {
  if (!notes.length) return null;
  return h('ul', { class: 'notes' }, notes.map((note) => h('li', null,
    h('span', null, note.text),
    note.action ? button(note.action.label, () => onAction(note.action)) : null)));
}

export function fieldError(id, text) {
  return h('p', { class: 'field-error', id, hidden: !text }, text ?? '');
}

/** A small "?" that shows a plain-words explanation when pressed. */
export function hint(label, text) {
  const id = uid('hint');
  const body = h('span', { class: 'hint-body', id, hidden: true }, text);
  const toggle = h('button', {
    type: 'button',
    class: 'hint-toggle',
    'aria-expanded': 'false',
    'aria-controls': id,
    'aria-label': label,
    onClick: () => {
      body.hidden = !body.hidden;
      toggle.setAttribute('aria-expanded', String(!body.hidden));
    },
  }, '?');
  return h('span', { class: 'hint' }, toggle, body);
}
