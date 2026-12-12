import { DataLoadError } from './data.js';
import { debounce, h } from './dom.js';
import { describeLoadError } from './messages.js';
import { loading, problem } from './ui.js';

/**
 * A region that recomputes and redraws as the inputs change.
 * `compute()` resolves to a value or throws. `render(value)` returns a node.
 * `idle()` returns a node to show when the inputs cannot run yet, or null when they can.
 */
export function createLiveSlot({ compute, render, idle, wait = 300 }) {
  const el = h('section', { class: 'panel slot', 'aria-live': 'polite', 'aria-busy': 'false' });
  let ticket = 0;
  let shown = false;

  function show(node) {
    el.replaceChildren(node);
    el.classList.remove('is-loading');
    el.setAttribute('aria-busy', 'false');
    shown = true;
  }

  async function run() {
    const mine = ++ticket;
    const blocked = idle();
    if (blocked) {
      show(blocked);
      return;
    }
    el.setAttribute('aria-busy', 'true');
    if (shown) el.classList.add('is-loading');
    else el.replaceChildren(loading('Working it out…'));
    try {
      const value = await compute();
      if (mine === ticket) show(render(value));
    } catch (error) {
      if (mine !== ticket) return;
      if (!(error instanceof DataLoadError)) console.error(error);
      const parts = error instanceof DataLoadError
        ? describeLoadError(error)
        : { title: 'Something went wrong', text: 'Please try again.' };
      show(problem({ ...parts, actionLabel: 'Retry', onAction: run }));
    }
  }

  const schedule = debounce(() => {
    ticket += 1;
    run();
  }, wait);
  return { el, run, schedule, stop: () => { schedule.cancel(); ticket += 1; } };
}
