import { indexAtOrBefore, linePath, niceTicks, stepPath, thin, timeTicks, toTime } from './chart-math.js';
import { h, svg } from './dom.js';
import { compactSgd, longDate, sgd } from './format.js';

const MARGIN = { top: 10, right: 14, bottom: 26, left: 54 };
const HEIGHT = 260;

function makeModel(series, baseline) {
  const lines = series.map((s) => ({ ...s, points: thin(s.points) }));
  const steps = baseline ? { ...baseline, points: thin(baseline.points) } : null;
  const all = [...lines, ...(steps ? [steps] : [])];
  const points = all.flatMap((s) => s.points);
  const times = points.map((p) => toTime(p.date));
  const ticks = niceTicks(Math.max(...points.map((p) => p.value)));
  return { lines, steps, all, minTime: Math.min(...times), maxTime: Math.max(...times), ticks, top: ticks.at(-1) };
}

function scalesFor(model, width) {
  const inner = width - MARGIN.left - MARGIN.right;
  const span = model.maxTime - model.minTime || 1;
  const xAt = (time) => MARGIN.left + ((time - model.minTime) / span) * inner;
  return {
    xAt,
    x: (p) => xAt(toTime(p.date)),
    y: (p) => HEIGHT - MARGIN.bottom - (p.value / model.top) * (HEIGHT - MARGIN.top - MARGIN.bottom),
    timeAt: (px) => model.minTime + ((px - MARGIN.left) / inner) * span,
  };
}

function axes(model, width, { y, xAt }) {
  const rows = model.ticks.map((value) => {
    const at = y({ value });
    return svg('g', null,
      svg('line', { class: 'grid', x1: MARGIN.left, x2: width - MARGIN.right, y1: at, y2: at }),
      svg('text', { class: 'axis', x: MARGIN.left - 8, y: at + 4, 'text-anchor': 'end' }, compactSgd(value)));
  });
  const count = Math.max(2, Math.floor(width / 90));
  const labels = timeTicks(model.minTime, model.maxTime, count).map((t) => svg('text',
    { class: 'axis', x: xAt(t.time), y: HEIGHT - 8, 'text-anchor': 'middle' }, t.label));
  return [...rows, ...labels];
}

function cursorMarks(model, cursor, { x, y }) {
  const date = model.lines[0].points[cursor].date;
  const mx = x({ date });
  const dots = model.lines.map((s, i) => svg('circle', {
    class: `dot s${s.color ?? i}`, r: 4, cx: mx, cy: y(s.points[indexAtOrBefore(s.points, toTime(date))]),
  }));
  return [svg('line', { class: 'cursor', x1: mx, x2: mx, y1: MARGIN.top, y2: HEIGHT - MARGIN.bottom }), ...dots];
}

function drawSvg(model, width, cursor) {
  const scale = scalesFor(model, width);
  const { x, y } = scale;
  const [first] = model.lines;
  const floor = HEIGHT - MARGIN.bottom;
  const area = model.lines.length === 1
    ? svg('path', {
      class: 'area',
      d: `${linePath(first.points, x, y)}L${x(first.points.at(-1))} ${floor}L${x(first.points[0])} ${floor}Z`,
    })
    : null;
  return svg('svg', { class: 'chart-svg', width, height: HEIGHT, viewBox: `0 0 ${width} ${HEIGHT}`, 'aria-hidden': 'true' },
    ...axes(model, width, scale),
    model.steps ? svg('path', { class: 'line line-base', d: stepPath(model.steps.points, x, y) }) : null,
    area,
    ...model.lines.map((s, i) => svg('path', { class: `line s${s.color ?? i}`, d: linePath(s.points, x, y) })),
    ...cursorMarks(model, cursor, scale));
}

function readoutNodes(model, cursor) {
  const date = model.lines[0].points[cursor].date;
  const time = toTime(date);
  return [h('strong', null, longDate(date)), ...model.all.map((s) => h('span', null,
    `${s.label} `, h('b', null, sgd(s.points[indexAtOrBefore(s.points, time)].value))))];
}

function legendFor(model) {
  return h('ul', { class: 'legend' }, model.all.map((s, i) => h('li', null,
    h('span', { class: `swatch ${s === model.steps ? 'swatch-base' : `s${s.color ?? i}`}`, 'aria-hidden': 'true' }), s.label)));
}

/**
 * A line chart in plain SVG.
 * series: [{ label, color?, points: [{ date, value }] }]. The first one is followed by the cursor.
 * baseline: optional { label, points } drawn as a grey staircase (money put in).
 * summary: one sentence for screen readers.
 */
export function lineChart({ series, baseline = null, summary }) {
  const model = makeModel(series, baseline);
  const last = model.lines[0].points.length - 1;
  let cursor = last;
  let width = 0;
  const readout = h('p', { class: 'chart-readout', 'aria-live': 'polite' });
  const stage = h('div', {
    class: 'chart-stage',
    tabindex: '0',
    role: 'group',
    'aria-label': `${summary} Use the left and right arrow keys to explore.`,
  });

  function redraw() {
    stage.replaceChildren(drawSvg(model, width, cursor));
    readout.replaceChildren(...readoutNodes(model, cursor));
  }

  function moveTo(index) {
    cursor = Math.max(0, Math.min(last, index));
    redraw();
  }

  stage.addEventListener('keydown', (event) => {
    const jump = event.shiftKey ? 10 : 1;
    const target = { ArrowLeft: cursor - jump, ArrowRight: cursor + jump, Home: 0, End: last }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    moveTo(target);
  });
  stage.addEventListener('pointermove', (event) => {
    readout.setAttribute('aria-live', 'off');
    const time = scalesFor(model, width).timeAt(event.clientX - stage.getBoundingClientRect().left);
    moveTo(indexAtOrBefore(model.lines[0].points, time));
  });
  stage.addEventListener('pointerleave', () => moveTo(last));
  stage.addEventListener('focus', () => readout.setAttribute('aria-live', 'polite'));

  new ResizeObserver(([entry]) => {
    const next = Math.floor(entry.contentRect.width);
    if (next > 0 && next !== width) {
      width = next;
      redraw();
    }
  }).observe(stage);
  return h('figure', { class: 'chart' }, readout, stage, legendFor(model));
}
