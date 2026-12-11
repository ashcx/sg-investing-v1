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
 */
function nodeText(node) {
  return node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function setAnnouncer(announcer, text) {
  const message = text?.replace(/\s+/g, ' ').trim() ?? '';
  if (announcer.textContent !== message) announcer.textContent = message;
}

function syncExtra(stage, currentExtra, previousNode, extra) {
  if (extra === currentExtra) return currentExtra;
  const reuseGuidance = extra && currentExtra && extra.classList?.contains('idle')
    && nodeText(extra) === nodeText(currentExtra);
  if (reuseGuidance) return currentExtra;
  if (currentExtra) currentExtra.remove();
  if (extra) stage.insertBefore(extra, previousNode);
  return extra;
}

function syncPrevious({ stage, retention, previous, extra, failed }) {
  const labelText = previousResultLabel(previous.label, failed);
  if (!retention.label) retention.label = h('p', { class: 'previous-label', role: 'status' });
  if (retention.label.textContent !== labelText) retention.label.textContent = labelText;
  if (stage.className !== 'previous-result') stage.className = 'previous-result';
  if (previous.node.parentNode !== stage) stage.append(previous.node);
  if (retention.label.parentNode !== stage) stage.insertBefore(retention.label, previous.node);
  retention.extra = syncExtra(stage, retention.extra, previous.node, extra);
}

export function createLiveSlot({ compute, render, idle, snapshot, wait = 300, inputsLabel = () => '', isGood = (value) => value?.ok !== false }) {
  const announcer = h('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const stage = h('div');
  const el = h('section', { class: 'panel slot' }, announcer, stage);
  let ticket = 0;
  let shown = false;
  let previous = null;
  const retention = { label: null, extra: null };

  function show(node, announcement = null) {
    retention.extra = null;
    if (stage.className !== '') stage.className = '';
    if (!(stage.childNodes.length === 1 && stage.firstChild === node)) stage.replaceChildren(node);
    shown = true;
    setAnnouncer(announcer, announcement);
  }

  function showPrevious(extra = null, failed = false, announcement = null) {
    syncPrevious({ stage, retention, previous, extra, failed });
    setAnnouncer(announcer, announcement);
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
    stop: () => { schedule.cancel(); ticket += 1; },
  };
}
