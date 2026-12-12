import { closeOnOrAfter, ensureMarket } from './data.js';
import { daysBetween } from './dates.js';
import { longDate } from './format.js';
import { shortNameOf } from './names.js';

/** The closing price to suggest for a purchase date. Resolves to { close, hint } where close may be null. */
export async function suggestPrice(symbol, date) {
  try {
    await ensureMarket([symbol]);
  } catch {
    return { close: null, hint: `We couldn't load prices for ${shortNameOf(symbol)}. You can type the price yourself.` };
  }
  const found = closeOnOrAfter(symbol, date);
  if (!found || daysBetween(date, found.date) > 7) {
    return { close: null, hint: 'We have no price for that date. Type the price you paid.' };
  }
  return {
    close: found.close,
    hint: `Filled in from the ${longDate(found.date)} closing price. Change it if yours was different.`,
  };
}
