// Pure drawing helpers for the line chart. Nothing here knows about money rules.
const DAY = 86_400_000;

export const toTime = (iso) => Date.parse(`${iso}T00:00:00Z`);

/** Keep at most `max` points, always including the first and the last. */
export function thin(points, max = 260) {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  const picked = [];
  for (let i = 0; i < max - 1; i += 1) picked.push(points[Math.round(i * step)]);
  picked.push(points.at(-1));
  return picked;
}

/** Round-number ticks from 0 up to just above `max`. */
export function niceTicks(max, wanted = 4) {
  if (!(max > 0)) return [0, 1];
  const rough = max / wanted;
  const power = 10 ** Math.floor(Math.log10(rough));
  const unit = [1, 2, 2.5, 5, 10].map((m) => m * power).find((u) => u >= rough);
  const ticks = [];
  for (let v = 0; v < max + unit; v += unit) ticks.push(Number(v.toFixed(6)));
  return ticks.slice(0, Math.ceil(max / unit) + 1);
}

/** Time ticks: years for long spans, months for short ones. Returns [{ time, label }]. */
export function timeTicks(minTime, maxTime, maxCount) {
  const years = (maxTime - minTime) / (365.25 * DAY);
  const out = [];
  const first = new Date(minTime);
  if (years > 2.5) {
    const step = Math.max(1, Math.ceil(years / maxCount));
    for (let y = first.getUTCFullYear() + 1; Date.UTC(y, 0, 1) <= maxTime; y += step) {
      out.push({ time: Date.UTC(y, 0, 1), label: String(y) });
    }
    return out;
  }
  const step = Math.max(1, Math.ceil((years * 12) / maxCount));
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  for (let index = first.getUTCFullYear() * 12 + first.getUTCMonth() + 1; ; index += step) {
    const time = Date.UTC(Math.floor(index / 12), index % 12, 1);
    if (time > maxTime) break;
    out.push({ time, label: `${names[index % 12]} ${String(Math.floor(index / 12)).slice(2)}` });
  }
  return out;
}

export function linePath(points, x, y) {
  return points.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)} ${y(p).toFixed(1)}`).join('');
}

/** A staircase: the amount stays flat until the next change. */
export function stepPath(points, x, y) {
  return points.map((p, i) => (i ? `H${x(p).toFixed(1)}V${y(p).toFixed(1)}` : `M${x(p).toFixed(1)} ${y(p).toFixed(1)}`)).join('');
}

/** Index of the last point at or before `time` (0 when the time is earlier than all points). */
export function indexAtOrBefore(points, time) {
  let lo = 0;
  let hi = points.length - 1;
  let found = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (toTime(points[mid].date) <= time) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}
