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
export function createLiveSlot({ compute, render, idle, snapshot, wait = 300, inputsLabel = () => '', isGood = (value) => value?.ok !== false }) {
  const el = h('section', { class: 'panel slot', 'aria-live': 'polite', 'aria-busy': 'false' });
  let ticket = 0;
  let shown = false;
  let previous = null;

  function show(node) {
    el.replaceChildren(node);
    el.classList.remove('is-loading');
    el.setAttribute('aria-busy', 'false');
    shown = true;
  }

  function showPrevious(extra = null, failed = false) {
    const label = h('p', { class: 'previous-label', role: 'status' }, previousResultLabel(previous.label, failed));
    show(h('div', { class: 'previous-result' }, label, extra, previous.node));
  }

  async function run() {
    const mine = ++ticket;
    const blocked = idle();
    if (blocked) {
      if (previous) showPrevious(blocked, true);
      else show(blocked);
      return;
    }
    const requestInputs = snapshot?.();
    const label = inputsLabel(requestInputs);
    el.setAttribute('aria-busy', 'true');
    if (previous) {
      showPrevious();
      el.classList.add('is-loading');
      el.setAttribute('aria-busy', 'true');
    } else if (shown) el.classList.add('is-loading');
    else el.replaceChildren(loading('Working it out…'));
    try {
      const value = await compute(requestInputs);
      if (mine !== ticket) return;
      const node = render(value, requestInputs);
      if (isGood(value)) {
        previous = { node, label };
        show(node);
      } else if (previous) showPrevious(node, true);
      else show(node);
    } catch (error) {
      if (mine !== ticket) return;
      if (!(error instanceof DataLoadError)) console.error(error);
      const parts = error instanceof DataLoadError
        ? describeLoadError(error)
        : { title: 'Something went wrong', text: 'Please try again.' };
      const node = problem({ ...parts, actionLabel: 'Retry', onAction: run });
      if (previous) showPrevious(node, true);
      else show(node);
    }
  }

  function fail(node) {
    ticket += 1;
    if (previous) showPrevious(node, true);
    else show(node);
  }

  const schedule = debounce(() => {
    ticket += 1;
    run();
  }, wait);
  return { el, run, schedule, fail, stop: () => { schedule.cancel(); ticket += 1; } };
}
