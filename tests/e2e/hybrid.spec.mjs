import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LATEST, enginePlan, expect, longDate, sgd, test } from './support.mjs';

const priceBody = (file) => readFileSync(join(import.meta.dirname, '..', 'fixtures', 'dataset', 'prices', file), 'utf8');
const slot = (page, view) => page.locator(`[data-view="${view}"] .slot`);
const delayedPrices = async (page, pattern, body, ms = 3000) => {
  await page.route(pattern, async (route) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, ms));
      await route.fulfill({ status: 200, body, contentType: 'text/csv' });
    } catch { /* already handled */ }
  });
};

test('what-if keeps the previous result labelled while a recalculation is pending, then clears the label', async ({ page, app }) => {
  await delayedPrices(page, '**/data/prices/D05.SI.csv', priceBody('D05.SI.csv'));
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  const shown = page.locator('[data-view="what-if"] .headline');
  await expect(shown).toBeVisible();
  await expect(slot(page, 'what-if')).not.toContainText('Previous result');

  await page.getByRole('button', { name: 'DBS', exact: true }).click();
  await expect(slot(page, 'what-if')).toContainText('Previous result — inputs changed');
  await expect(slot(page, 'what-if')).toContainText('Calculated from');
  await expect(slot(page, 'what-if')).toContainText('Invesco QQQ Trust');
  await expect(shown).toBeVisible();

  await expect(shown).toContainText('DBS');
  await expect(slot(page, 'what-if')).not.toContainText('Previous result');
  await page.unroute('**/data/prices/D05.SI.csv');
});

test('an edit during a pending fetch does not rewrite the inputs its result was calculated from', async ({ page, app, issues }) => {
  issues.allow(/Failed to load resource/);
  let releaseDbs = null;
  const dbsGate = new Promise((resolve) => { releaseDbs = resolve; });
  await page.route('**/data/prices/D05.SI.csv', async (route) => {
    await dbsGate;
    try { await route.fulfill({ status: 200, body: priceBody('D05.SI.csv'), contentType: 'text/csv' }); } catch { /* already handled */ }
  });
  await page.route('**/data/prices/ES3.SI.csv', (route) => route.abort());
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  const shown = page.locator('[data-view="what-if"] .headline');
  await expect(shown).toContainText('Invesco QQQ Trust');

  await page.getByRole('button', { name: 'DBS', exact: true }).click();
  await expect(slot(page, 'what-if')).toContainText('Previous result — inputs changed, updating now');
  await page.getByLabel('Amount', { exact: true }).fill('20000');
  releaseDbs();
  await page.waitForFunction(() => document.querySelector('[data-view="what-if"] .headline')?.textContent.includes('DBS'));
  await page.getByRole('button', { name: 'Singapore STI' }).click();

  await expect(slot(page, 'what-if')).toContainText('Previous result — the update did not work');
  await expect(slot(page, 'what-if')).toContainText('Calculated from S$10,000 once into DBS Group Holdings Ltd');
  await expect(shown).toContainText('S$10,000 put into DBS Group Holdings Ltd');
  await expect(shown).not.toContainText('S$20,000 put into DBS');
  await page.unroute('**/data/prices/ES3.SI.csv');
  await page.unroute('**/data/prices/D05.SI.csv');
});

test('what-if keeps the previous result beside a failed load, and Retry replaces it', async ({ page, app, issues }) => {
  issues.allow(/Failed to load resource/);
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  const shown = page.locator('[data-view="what-if"] .headline');
  await expect(shown).toContainText('Invesco QQQ Trust');

  await page.route('**/data/prices/D05.SI.csv', (route) => route.abort());
  await page.getByRole('button', { name: 'DBS', exact: true }).click();
  await expect(slot(page, 'what-if')).toContainText('Previous result — the update did not work');
  await expect(slot(page, 'what-if')).toContainText('Calculated from');
  await expect(slot(page, 'what-if')).toContainText("couldn't load data for D05.SI");
  await expect(shown).toContainText('Invesco QQQ Trust');

  await page.unroute('**/data/prices/D05.SI.csv');
  await slot(page, 'what-if').getByRole('button', { name: 'Retry' }).click();
  await expect(shown).toContainText('DBS');
  await expect(slot(page, 'what-if')).not.toContainText('Previous result');
});

test('compare keeps the previous table labelled while a slower investment loads', async ({ page, app }) => {
  await delayedPrices(page, '**/data/prices/ES3.SI.csv', priceBody('ES3.SI.csv'));
  await app.open('compare');
  await expect(page.getByRole('row')).toHaveCount(3);
  await expect(slot(page, 'compare')).not.toContainText('Previous result');

  await page.getByRole('button', { name: '+ Singapore STI' }).click();
  await expect(slot(page, 'compare')).toContainText('Previous result — inputs changed');
  await expect(slot(page, 'compare')).toContainText('S&P 500');
  await expect(page.getByRole('row')).toHaveCount(3);

  await expect(page.getByRole('row')).toHaveCount(4);
  await expect(slot(page, 'compare')).not.toContainText('Previous result');
  await page.unroute('**/data/prices/ES3.SI.csv');
});

test('what-if sends a mid-month exact start to the engine and shows that day', async ({ page, app }) => {
  const expected = enginePlan({ symbol: 'QQQ', start: '2019-03-15', end: LATEST, initialSgd: '10000' });
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  await page.getByLabel('From exact date').fill('15/03/2019');
  await page.keyboard.press('Tab');

  await expect(page.locator('[data-view="what-if"] .headline')).toContainText(`in ${longDate(expected.start)}`);
  await expect(page.locator('[data-view="what-if"] .headline')).toContainText(`would be worth ${sgd(expected.valueSgd)}`);
  await expect(page.getByLabel('From month')).toHaveValue('03');
  await expect(page.getByLabel('From year')).toHaveValue('2019');
  await expect(page.getByLabel('From exact date')).toHaveValue('15/03/2019');
});

test('compare sends a mid-month exact start to the engine for every row', async ({ page, app }) => {
  const start = '2020-03-16';
  const world = enginePlan({ symbol: 'VWRA.L', start, end: LATEST, initialSgd: '10000' });
  await app.open('compare');
  await page.getByLabel('From exact date').fill('16/03/2020');
  await page.keyboard.press('Tab');

  await expect(page.locator('[data-view="compare"] .headline')).toContainText(`from ${longDate(world.start)} to ${longDate(LATEST)}`);
  await expect(page.getByLabel('From month')).toHaveValue('03');
  await expect(page.getByLabel('From year')).toHaveValue('2020');
  const row = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'World', exact: true }) });
  await expect(row.getByRole('cell').nth(1)).toHaveText(sgd(world.valueSgd));
});

test('an exact date before the picker years keeps month, year and exact day in sync', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  const shown = page.locator('[data-view="what-if"] .headline');
  await expect(shown).toContainText('Invesco QQQ Trust');

  await page.getByLabel('From exact date').fill('15/06/2017');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('From year')).toHaveValue('2017');
  await expect(page.getByLabel('From month')).toHaveValue('06');
  await expect(page.getByLabel('From exact date')).toHaveValue('15/06/2017');
  await expect(slot(page, 'what-if')).toContainText('We only have Nasdaq 100 prices from 2 Jan 2018, so your result starts then.');
  await expect(shown).toContainText('in 2 Jan 2018');

  await page.getByLabel('From month').selectOption('04');
  await expect(page.getByLabel('From year')).toHaveValue('2017');
  await expect(page.getByLabel('From month')).toHaveValue('04');
  await expect(page.getByLabel('From exact date')).toHaveValue('01/04/2017');
  await expect(shown).toContainText('in 2 Jan 2018');
});

test('an exact date that does not exist shows a plain error and keeps the last valid date and result', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  const shown = page.locator('[data-view="what-if"] .headline');
  await expect(shown).toContainText('Invesco QQQ Trust');
  const before = await shown.innerText();
  await expect(page.getByLabel('From exact date')).toHaveValue('01/01/2018');

  await page.getByLabel('From exact date').fill('30/02/2024');
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-view="what-if"] .exact-date-error').filter({ hasText: 'Check the date' })).toBeVisible();
  await expect(page.getByLabel('From exact date')).toHaveValue('01/01/2018');
  await expect(page.getByLabel('From month')).toHaveValue('01');
  await expect(page.getByLabel('From year')).toHaveValue('2018');
  await expect(shown).toHaveText(before);

  await page.getByLabel('From exact date').fill('15/03/2019');
  await page.keyboard.press('Tab');
  await expect(shown).toContainText('in 15 Mar 2019');
  await expect(page.locator('[data-view="what-if"] .exact-date-error').filter({ hasText: 'Check the date' })).toBeHidden();
});

test('changing the month after an exact day resets From to day 01 but keeps the month', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  await page.getByLabel('From exact date').fill('15/03/2019');
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-view="what-if"] .headline')).toContainText('in 15 Mar 2019');

  await page.getByLabel('From month').selectOption('04');
  await expect(page.getByLabel('From exact date')).toHaveValue('01/04/2019');
  await expect(page.locator('[data-view="what-if"] .headline')).toContainText('in Apr 2019');
});

test('what-if keeps the previous result labelled beside the guidance when the range cannot run', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  const shown = page.locator('[data-view="what-if"] .headline');
  await expect(shown).toContainText('Invesco QQQ Trust');
  const before = await shown.innerText();

  await page.getByLabel('From exact date').fill(LATEST.split('-').reverse().join('/'));
  await page.keyboard.press('Tab');
  await expect(slot(page, 'what-if')).toContainText('Pick a start date that comes before the end date.');
  await expect(slot(page, 'what-if')).toContainText('Previous result');
  await expect(slot(page, 'what-if')).toContainText('Calculated from S$10,000 once into Invesco QQQ Trust');
  await expect(shown).toHaveText(before);

  await page.getByLabel('From exact date').fill('15/03/2019');
  await page.keyboard.press('Tab');
  await expect(shown).toContainText('in 15 Mar 2019');
  await expect(slot(page, 'what-if')).not.toContainText('Previous result');
});

const STORAGE_KEY = 'sg-invest.portfolio.v1';

async function addTrade(page, { sale = false, date, shares }) {
  if (sale) await page.getByRole('radio', { name: 'Sold' }).check();
  else await page.getByRole('radio', { name: 'Bought' }).check();
  await page.getByLabel('Date', { exact: true }).fill(date);
  await page.getByLabel('Number of shares').fill(shares);
  await page.getByRole('button', { name: /^(Add purchase|Add sale)$/ }).click();
}

test('portfolio keeps previous holdings beside a failing recomputation and leaves the stored list untouched by it', async ({ page, app }) => {
  await app.open('portfolio');
  await page.getByRole('combobox', { name: 'Investment' }).fill('apple');
  await page.getByRole('option', { name: /Apple/ }).click();
  await addTrade(page, { date: '2023-03-15', shares: '10' });
  const shown = page.locator('[data-view="portfolio"] .slot .headline');
  await expect(shown).toContainText('Your portfolio is worth');
  const previousHeadline = await shown.innerText();

  await page.getByRole('combobox', { name: 'Investment' }).fill('apple');
  await page.getByRole('option', { name: /Apple/ }).click();
  await addTrade(page, { sale: true, date: '2023-04-03', shares: '999' });

  await expect(slot(page, 'portfolio')).toContainText('Previous result — the update did not work');
  await expect(slot(page, 'portfolio')).toContainText('purchase of 10 Apple Inc.');
  await expect(shown).toHaveText(previousHeadline);
  await expect(slot(page, 'portfolio')).toContainText('You sold more Apple than you owned on 3 Apr 2023');

  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(saved).toHaveLength(2);
  expect(saved[1]).toMatchObject({ shares: '999' });
});

test('a failing import recomputation keeps the stored list and previous holdings', async ({ page, app }) => {
  await app.open('portfolio');
  await page.getByRole('combobox', { name: 'Investment' }).fill('apple');
  await page.getByRole('option', { name: /Apple/ }).click();
  await addTrade(page, { date: '2023-03-15', shares: '10' });
  const shown = page.locator('[data-view="portfolio"] .slot .headline');
  await expect(shown).toContainText('Your portfolio is worth');
  const previousHeadline = await shown.innerText();
  const savedBefore = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);

  const csv = [
    'date,type,side,symbol,currency,shares,price,fees,cashAmount,amountSgd',
    '2023-03-15,buy,buy,AAPL,USD,10,150,,,',
    '2024-03-15,sell,sell,AAPL,USD,999,150,,,',
  ].join('\n');
  await page.locator('input[type=file]').setInputFiles({
    name: 'oversell.csv', mimeType: 'text/csv', buffer: Buffer.from(csv),
  });
  await expect(page.locator('.import-preview')).toContainText('Import preview');
  await page.getByRole('button', { name: 'Import these entries' }).click();

  await expect(slot(page, 'portfolio')).toContainText('Previous result — the update did not work');
  await expect(slot(page, 'portfolio')).toContainText('You sold more Apple than you owned on 15 Mar 2024');
  await expect(shown).toHaveText(previousHeadline);
  const savedAfter = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(savedAfter, 'stored list unchanged after a failed import').toEqual(savedBefore);

  await page.reload();
  await app.open('portfolio');
  await expect(shown).toHaveText(previousHeadline);
  const savedReloaded = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(savedReloaded, 'stored list still the previous one after reload').toEqual(savedBefore);
});

test('about states the kept-simple assumptions plainly', async ({ page, app }) => {
  await app.open('about');
  const body = page.locator('[data-view="about"]');
  await expect(body).toContainText('Regular investing is monthly only.');
  await expect(body).toContainText('Compare holds at most four investments at a time');
  await expect(body).toContainText('Results are shown only in Singapore dollars.');
  await expect(body).toContainText('only the fees you enter');
  await expect(body).toContainText('Tax is a simple model: dividend withholding follows the rate stored for each investment');
});
