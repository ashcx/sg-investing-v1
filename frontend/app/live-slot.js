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

function landRescue(retention, announcer) {
  if (!retention.rescue) return;
  retention.rescue = false;
  announcer.tabIndex = -1;
  announcer.focus({ preventScroll: true });
}

const FOCUSABLE = 'button, a[href], input, select, textarea, summary, [tabindex]';

function describeFocus(el, stage) {
  if (!(el instanceof HTMLElement) || el === document.body) return null;
  const ordinal = stage ? [...stage.querySelectorAll(FOCUSABLE)].indexOf(el) : -1;
  return {
    tag: el.tagName,
    label: el.getAttribute('aria-label'),
    text: el.textContent?.trim().slice(0, 80) ?? '',
    id: el.id || '',
    ordinal,
  };
}

function findEquivalent(stage, key) {
  if (!key) return null;
  const candidates = [...stage.querySelectorAll(FOCUSABLE)];
  const byLabel = candidates.find((el) => key.label && el.getAttribute('aria-label') === key.label);
  const byPrefix = candidates.find((el) => key.label && el.tagName === key.tag
    && el.getAttribute('aria-label')?.startsWith(key.label.slice(0, 48)));
  const structural = key.ordinal >= 0 ? candidates[key.ordinal] : null;
  return byLabel || byPrefix
    || candidates.find((el) => key.id && el.id === key.id)
    || candidates.find((el) => key.text && el.tagName === key.tag
      && el.textContent?.trim().slice(0, 80) === key.text)
    || (structural && structural.tagName === key.tag ? structural : null);
}

function landFocus(stage, retention, announcer) {
  const equivalent = findEquivalent(stage, retention.focusKey);
  retention.focusKey = null;
  if (equivalent && !equivalent.disabled) {
    retention.rescue = false;
    equivalent.focus({ preventScroll: true });
    return;
  }
  landRescue(retention, announcer);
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

function sameInputs(left, right) {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length
      && left.every((value, index) => sameInputs(value, right[index]));
  }
  if (left && right && typeof left === 'object' && typeof right === 'object') {
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length
      && keys.every((key) => Object.hasOwn(right, key) && sameInputs(left[key], right[key]));
  }
  return false;
}

function syncPrevious({ stage, retention, previous, extra, kind }) {
  const labelText = previousResultLabel(previous.label, kind);
  if (!retention.label) retention.label = h('p', { class: 'previous-label', tabindex: '-1' });
  if (retention.label.textContent !== labelText) retention.label.textContent = labelText;
  if (stage.className !== 'previous-result') stage.className = 'previous-result';
  const hadFocus = document.activeElement instanceof Node
    && (previous.node?.contains?.(document.activeElement)
      || retention.extra?.contains?.(document.activeElement));
  if (hadFocus && document.activeElement !== retention.label) {
    retention.focusKey = describeFocus(document.activeElement, stage);
  }
  if (retention.label.parentNode !== stage) stage.insertBefore(retention.label, previous.node);
  if (hadFocus) { retention.rescue = true; retention.label.focus({ preventScroll: true }); }
  if (previous.node instanceof HTMLElement) previous.node.inert = true;
  retention.extra = syncExtra(stage, retention.extra, previous.node, extra);
}


function settleValue(ctx, value, requestInputs, label) {
  const node = ctx.render(value, requestInputs);
  if (ctx.isGood(value)) {
    ctx.setPrevious({ node, label });
    if (ctx.snapshot && !sameInputs(ctx.snapshot(), requestInputs)) {
      if (ctx.stage.contains(document.activeElement)) {
        ctx.retention.focusKey ??= describeFocus(document.activeElement, ctx.stage);
        ctx.retention.rescue = true;
      }
      ctx.stage.replaceChildren(node);
      ctx.showPrevious();
    } else {
      ctx.show(node, nodeText(node.querySelector?.('.headline')) || label);
    }
    return;
  }
  const announcement = node.querySelector?.('[role="alert"]') ? null : nodeText(node);
  if (ctx.getPrevious()) ctx.showPrevious(node, 'failed', announcement);
  else ctx.show(node, announcement);
}

export function createLiveSlot({ compute, render, idle, snapshot, wait = 300, inputsLabel = () => '', isGood = (value) => value?.ok !== false }) {
  const announcer = h('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true', tabindex: '-1' });
  const stage = h('div');
  const el = h('section', { class: 'panel slot' }, announcer, stage);
  let ticket = 0;
  let shown = false;
  let previous = null;
  const retention = { label: null, extra: null };

  function show(node, announcement = null) {
    const focusInside = stage.contains(document.activeElement); retention.extra = null;
    if (focusInside && document.activeElement !== retention.label) {
      retention.focusKey ??= describeFocus(document.activeElement, stage);
    }
    if (node instanceof HTMLElement) node.inert = false;
    if (stage.className !== '') stage.className = '';
    if (focusInside) retention.rescue = true;
    if (focusInside && document.activeElement !== announcer) announcer.focus({ preventScroll: true });
    if (!(stage.childNodes.length === 1 && stage.firstChild === node)) stage.replaceChildren(node);
    shown = true;
    setAnnouncer(announcer, announcement);
    landFocus(stage, retention, announcer);
  }

  function showPrevious(extra = null, kind = 'updating', announcement = null) {
    syncPrevious({ stage, retention, previous, extra, kind });
    setAnnouncer(announcer, announcement);
  }

  async function run() {
    const mine = ++ticket;
    const blocked = idle();
    if (blocked) {
      const guidance = blocked.classList?.contains('idle') ? nodeText(blocked) : '';
      if (previous) showPrevious(blocked, 'blocked', guidance);
      else show(blocked, guidance);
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
    settleValue({ stage, retention, snapshot, isGood, render, show, showPrevious,
      getPrevious: () => previous, setPrevious: (entry) => { previous = entry; } }, value, requestInputs, label);
  }

  function failWith(error) {
    if (!(error instanceof DataLoadError)) console.error(error);
    const parts = error instanceof DataLoadError
      ? describeLoadError(error)
      : { title: 'Something went wrong', text: 'Please try again.' };
    const node = problem({ ...parts, actionLabel: 'Retry', onAction: run });
    if (previous) showPrevious(node, 'failed');
    else show(node);
  }

  function fail(node) {
    ticket += 1;
    const announcement = node.querySelector?.('[role="alert"]') ? null : nodeText(node);
    if (previous) showPrevious(node, 'failed', announcement);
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
