// The one place that turns serving-layout CSV text into the engine's Market shapes (architecture 1.3, 2.1).
// When frontend/engine/csv.js is merged, swap these three functions for the engine's own parsers.
function rowsOf(text, header) {
  const lines = text.replace(/\r/g, '').split('\n').filter((line) => line.trim() !== '');
  if (lines.length === 0 || lines[0].trim() !== header) throw new Error(`expected header "${header}"`);
  return lines.slice(1).map((line) => line.split(',').map((cell) => cell.trim()));
}

export function parsePrices(text) {
  const rows = rowsOf(text, 'date,close');
  return { dates: rows.map((r) => r[0]), closes: rows.map((r) => r[1]) };
}

export function parseFx(text) {
  const rows = rowsOf(text, 'date,rate');
  return { dates: rows.map((r) => r[0]), rates: rows.map((r) => r[1]) };
}

export function parseEvents(text) {
  return rowsOf(text, 'date,type,value').map(([date, type, value]) => ({ date, type, value }));
}
