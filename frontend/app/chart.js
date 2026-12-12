import { indexAtOrBefore, linePath, niceTicks, stepPath, thin, timeTicks, toTime } from './chart-math.js';
import { h, svg, uid } from './dom.js';
import { compactSgd, longDate, sgd } from './format.js';

const MARGIN = { top: 10, right: 14, bottom: 26, left: 54 };

/** Chart height tracks width (about 48% of it, bounded), never a fixed height at every width. */
function heightFor(width) {
  return Math.max(110, Math.min(320, Math.round(width * 0.48)));
}

function observeWidth(stage, apply, currentWidth) {
  let scheduled = false;
  new ResizeObserver(([entry]) => {
    const next = Math.floor(entry.contentRect.width);
    if (next <= 0 || Math.abs(next - currentWidth()) < 4 || scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; apply(next); });
  }).observe(stage);
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function tickLabel(time, spanMs, inner) {
  const date = new Date(time);
  const month = MONTH_NAMES[date.getUTCMonth()];
  if (spanMs < 70 * 86_400_000) return `${date.getUTCDate()} ${month}`;
  if (spanMs > 2.5 * 365.25 * 86_400_000) {
    return inner < 140 ? `'${String(date.getUTCFullYear()).slice(2)}` : String(date.getUTCFullYear());
  }
  return inner < 140 ? month : `${month} ${String(date.getUTCFullYear()).slice(2)}`;
}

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
  const height = heightFor(width);
  const xAt = (time) => MARGIN.left + ((time - model.minTime) / span) * inner;
  return {
    xAt,
    height,
    x: (p) => xAt(toTime(p.date)),
    y: (p) => height - MARGIN.bottom - (p.value / model.top) * (height - MARGIN.top - MARGIN.bottom),
    timeAt: (px) => model.minTime + ((px - MARGIN.left) / inner) * span,
  };
}

function axes(model, width, { y, xAt, height }) {
  const rows = model.ticks.map((value) => {
    const at = y({ value });
    return svg('g', null,
      svg('line', { class: 'grid', x1: MARGIN.left, x2: width - MARGIN.right, y1: at, y2: at }),
      svg('text', { class: 'axis', x: MARGIN.left - 8, y: at + 4, 'text-anchor': 'end' }, compactSgd(value)));
  });
  const inner = width - MARGIN.left - MARGIN.right;
  const spanMs = model.maxTime - model.minTime;
  const minGap = inner < 140 ? 20 : 34;
  const labelFor = (time) => tickLabel(time, spanMs, inner);
  const wanted = Math.max(2, Math.floor(inner / 90));
  const interior = timeTicks(model.minTime, model.maxTime, wanted).map((t) => t.time);
  const seenLabels = new Set();
  const candidates = [model.minTime, ...interior, model.maxTime]
    .filter((time, i, all) => all.indexOf(time) === i)
    .sort((a, b) => a - b)
    .filter((time) => {
      const label = labelFor(time);
      if (time !== model.maxTime && seenLabels.has(label)) return false;
      seenLabels.add(label);
      return true;
    });
  const kept = [];
  for (const time of candidates) {
    if (time === model.maxTime) {
      while (kept.length > 1 && xAt(time) - xAt(kept.at(-1)) < minGap) kept.pop();
      if (labelFor(time) !== labelFor(kept[0])) kept.push(time);
      continue;
    }
    if (!kept.length || xAt(time) - xAt(kept.at(-1)) >= minGap) kept.push(time);
  }
  while (kept.length < 4 && kept.length > 1) {
    const gaps = kept.slice(1)
      .map((time, i) => ({ at: Math.round((time + kept[i]) / 2), size: time - kept[i] }))
      .sort((a, b) => b.size - a.size);
    const widest = gaps.find((gap) => !kept.includes(gap.at)
      && xAt(gap.at) - xAt(kept[kept.indexOf(gap.at) - 1] ?? kept[0]) >= 0
      && !kept.map(labelFor).includes(labelFor(gap.at)));
    if (!widest) break;
    const before = kept.filter((time) => time < widest.at).at(-1);
    const after = kept.find((time) => time > widest.at);
    if (xAt(widest.at) - xAt(before) < minGap || xAt(after) - xAt(widest.at) < minGap) break;
    kept.push(widest.at);
    kept.sort((a, b) => a - b);
  }
  const labels = kept.map((time, i) => svg('text', {
    class: 'axis',
    x: xAt(time),
    y: height - 8,
    'text-anchor': i === 0 ? 'start' : (i === kept.length - 1 ? 'end' : 'middle'),
  }, labelFor(time)));
  return [...rows, ...labels];
}

function cursorMarks(model, cursor, scale) {
  const { x, y, height } = scale;
  const date = model.lines[0].points[cursor].date;
  const mx = x({ date });
  const dots = model.lines.map((s, i) => svg('circle', {
    class: `dot s${s.color ?? i}`, r: 4, cx: mx, cy: y(s.points[indexAtOrBefore(s.points, toTime(date))]),
  }));
  return [svg('line', { class: 'cursor', x1: mx, x2: mx, y1: MARGIN.top, y2: height - MARGIN.bottom }), ...dots];
}

function drawSvg(model, width, cursor) {
  const scale = scalesFor(model, width);
  const { x, y } = scale;
  const [first] = model.lines;
  const floor = scale.height - MARGIN.bottom;
  const area = model.lines.length === 1
    ? svg('path', {
      class: 'area',
      d: `${linePath(first.points, x, y)}L${x(first.points.at(-1))} ${floor}L${x(first.points[0])} ${floor}Z`,
    })
    : null;
  return svg('svg', { class: 'chart-svg', width, height: scale.height, viewBox: `0 0 ${width} ${scale.height}`, 'aria-hidden': 'true' },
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

function dataTableFor(sources, summary) {
  const [first] = sources;
  const rows = first.points.map((point) => {
    const time = toTime(point.date);
    return h('tr', null,
      h('th', { scope: 'row' }, longDate(point.date)),
      sources.map((source) => h('td', null, sgd(source.points[indexAtOrBefore(source.points, time)].value))));
  });
  return h('table', { class: 'chart-data-table' },
    h('caption', { class: 'sr-only' }, `Chart data table. ${summary}`),
    h('thead', null, h('tr', null,
      h('th', { scope: 'col' }, 'Date'),
      sources.map((source) => h('th', { scope: 'col' }, source.label)))),
    h('tbody', null, rows));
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
    'aria-label': `${summary} Use the left and right arrow keys to explore, or show the data table below for the same values.`,
  });
  const sources = baseline ? [...series, baseline] : series;
  const tableId = uid('chart-data');
  const tableHost = h('div', {
    class: 'chart-table-wrap table-wrap',
    id: tableId,
    role: 'region',
    'aria-label': 'Chart data table',
    tabindex: '0',
    hidden: true,
    onKeydown: (event) => collapseTable(event),
  });
  let builtTable = null;

  function setTableOpen(show) {
    if (show && !builtTable) {
      builtTable = dataTableFor(sources, summary);
      tableHost.replaceChildren(builtTable);
    }
    tableHost.hidden = !show;
    toggle.setAttribute('aria-expanded', String(show));
    toggle.textContent = show ? 'Hide data table' : 'Show data table';
  }

  function collapseTable(event) {
    if (event.key !== 'Escape' || tableHost.hidden) return;
    setTableOpen(false);
    toggle.focus();
  }

  const toggle = h('button', {
    type: 'button',
    class: 'btn btn-quiet chart-table-toggle',
    'aria-expanded': 'false',
    'aria-controls': tableId,
    onClick: () => setTableOpen(tableHost.hidden),
    onKeydown: (event) => collapseTable(event),
  }, 'Show data table');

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

  observeWidth(stage, (next) => { width = next; redraw(); }, () => width);
  return h('figure', { class: 'chart' }, readout, stage, legendFor(model), toggle, tableHost);
}
