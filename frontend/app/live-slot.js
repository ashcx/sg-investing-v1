import { DataLoadError } from './data.js';
import { debounce, h } from './dom.js';
import { describeLoadError, previousResultLabel } from './messages.js';
import { loading, problem } from './ui.js';

/**
 * A region that recomputes and redraws as the inputs change.
 * `compute(snapshot)` resolves to a value or throws. `render(value, snapshot)` returns a node.
 * `snapshot()` captures the inputs at run start; compute, render and the label all
 * receive that same snapshot, so an edit during the fetch cannot rewrite a result.
 * `idle()` returns a node to show when the inputs cannot run yet, or null when they can.
 * `inputsLabel(snapshot)` names the run's inputs; `isGood(value)` says whether a resolved
 * value may replace the retained previous result (default: anything not `{ ok: false }`).
 * While a recalculation is pending, fails, or cannot run yet, the last successful
 * node stays visible under a Previous label naming its original inputs.
 *
 * Announcements use a dedicated hidden status announcer plus the Previous label
 * and alert problems in the content. The slot is not a live region and never
 * carries aria-busy, so outcomes are never suppressed while pending.
 */
function nodeText(node) {
  return node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

export function createLiveSlot({ compute, render, idle, snapshot, wait = 300, inputsLabel = () => '', isGood = (value) => value?.ok !== false }) {
  const announcer = h('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const el = h('section', { class: 'panel slot' }, announcer);
  let ticket = 0;
  let shown = false;
  let previous = null;
  let announceFrame = 0;

  function announce(text) {
    const message = text?.replace(/\s+/g, ' ').trim();
    if (!message) return;
    cancelAnimationFrame(announceFrame);
    announcer.textContent = '';
    announceFrame = requestAnimationFrame(() => { announcer.textContent = message; });
  }

  function show(node, announcement = null) {
    el.replaceChildren(announcer, node);
    shown = true;
    if (announcement) announce(announcement);
  }

  function showPrevious(extra = null, failed = false, announcement = null) {
    const label = h('p', { class: 'previous-label', role: 'status' }, previousResultLabel(previous.label, failed));
    show(h('div', { class: 'previous-result' }, label, extra, previous.node), announcement);
  }

  async function run() {
    const mine = ++ticket;
    const blocked = idle();
    if (blocked) {
      if (blocked.classList?.contains('idle')) blocked.setAttribute('role', 'status');
      if (previous) showPrevious(blocked, true);
      else show(blocked);
      return;
    }
    const requestInputs = snapshot?.();
    const label = inputsLabel(requestInputs);
    if (previous) showPrevious();
    else if (!shown) show(loading('Working it out…'));
    try {
      const value = await compute(requestInputs);
      if (mine !== ticket) return;
      settle(value, requestInputs, label);
    } catch (error) {
      if (mine !== ticket) return;
      failWith(error);
    }
  }

  function settle(value, requestInputs, label) {
    const node = render(value, requestInputs);
    if (isGood(value)) {
      previous = { node, label };
      show(node, nodeText(node.querySelector?.('.headline')) || label);
      return;
    }
    const announcement = node.querySelector?.('[role="alert"]') ? null : nodeText(node);
    if (previous) showPrevious(node, true, announcement);
    else show(node, announcement);
  }

  function failWith(error) {
    if (!(error instanceof DataLoadError)) console.error(error);
    const parts = error instanceof DataLoadError
      ? describeLoadError(error)
      : { title: 'Something went wrong', text: 'Please try again.' };
    const node = problem({ ...parts, actionLabel: 'Retry', onAction: run });
    if (previous) showPrevious(node, true);
    else show(node);
  }

  function fail(node) {
    ticket += 1;
    const announcement = node.querySelector?.('[role="alert"]') ? null : nodeText(node);
    if (previous) showPrevious(node, true, announcement);
    else show(node, announcement);
  }

  const schedule = debounce(() => {
    ticket += 1;
    run();
  }, wait);
  return {
    el, run, schedule, fail,
    stop: () => { cancelAnimationFrame(announceFrame); schedule.cancel(); ticket += 1; },
  };
}
