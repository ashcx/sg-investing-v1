import { LATEST, enginePlan, expect, longDate, monthLabel, pct, sgd, test } from './support.mjs';

async function pickRange(page, from) {
  const [year, month] = from.split('-');
  await page.getByLabel('From year').selectOption(year);
  await page.getByLabel('From month').selectOption(month);
}

const headline = (page) => page.locator('[data-view="what-if"] .headline');

test('one-time investment shows the engine own numbers', async ({ page, app }) => {
  const expected = enginePlan({ symbol: 'QQQ', start: '2019-03-01', end: LATEST, initialSgd: '5000' });
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  await page.getByLabel('Amount', { exact: true }).fill('5000');
  await pickRange(page, '2019-03');

  await expect(headline(page)).toContainText(`${sgd(expected.investedSgd)} put into Invesco QQQ Trust in ${monthLabel(expected.start)}`);
  await expect(headline(page)).toContainText(`would be worth ${sgd(expected.valueSgd)} on ${longDate(expected.end)}`);
  const gain = Number(expected.gainSgd);
  await expect(page.locator('.gain-line')).toContainText(
    `a ${gain < 0 ? 'loss' : 'gain'} of ${sgd(Math.abs(gain))}, about ${pct(expected.annualReturn)} per year`,
  );
  const facts = page.locator('.facts');
  await expect(facts).toContainText(`Dividends credited${sgd(expected.dividends.netSgd)}`);
  await expect(facts).toContainText(`after ${sgd(expected.dividends.taxSgd)} tax`);
  await expect(facts).toContainText(pct(expected.maxDrawdown));
  await expect(page.locator('.notes')).toHaveCount(0);
  await expect(page.locator('[data-view="what-if"] .how')).toContainText('No broker fees or platform charges.');
});

test('monthly investing with a starting amount matches the engine and counts every purchase', async ({ page, app }) => {
  const plan = {
    symbol: 'D05.SI', start: '2020-01-01', end: LATEST, initialSgd: '2000',
    recurring: { amountSgd: '300', every: 'month' },
  };
  const expected = enginePlan(plan);
  await app.open('what-if');
  await page.getByRole('button', { name: 'DBS' }).click();
  await page.getByRole('radio', { name: 'Every month' }).check();
  await page.getByLabel('Amount each month').fill('300');
  await page.getByLabel('Starting amount (optional)').fill('2000');
  await pickRange(page, '2020-01');

  await expect(headline(page)).toContainText(`S$2,000 as a starting lump, plus S$300 every month into DBS Group Holdings Ltd from ${monthLabel(expected.start)} would be worth`);
  await expect(headline(page)).toContainText(`${sgd(expected.valueSgd)} on ${longDate(expected.end)}`);
  await expect(page.locator('.gain-line')).toContainText(`You would have put in ${sgd(expected.investedSgd)}`);
  await expect(page.locator('.facts')).toContainText(`Times you invested${expected.buys}`);
  await expect(page.locator('.facts')).toContainText(`Dividends credited${sgd(expected.dividends.netSgd)}`);
});

test('turning dividend reinvestment off changes the answer to the engine own figure', async ({ page, app }) => {
  const expected = enginePlan(
    { symbol: 'ES3.SI', start: '2018-01-01', end: LATEST, initialSgd: '10000' },
    { reinvestDividends: false },
  );
  await app.open('what-if');
  await page.getByRole('button', { name: 'Singapore STI' }).click();
  await page.getByText('Advanced').click();
  await page.getByLabel('Reinvest dividends').uncheck();
  await expect(headline(page)).toContainText(`would be worth ${sgd(expected.valueSgd)}`);
});

test('inputs that cannot run keep the previous result labelled beside the guidance, and recovery clears it', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  await expect(headline(page)).toContainText('Invesco QQQ Trust');
  const before = await headline(page).innerText();
  await page.getByLabel('Amount', { exact: true }).fill('0');
  await expect(page.getByText('Enter an amount above zero, for example 500.').first()).toBeVisible();
  await expect(page.locator('[data-view="what-if"] .slot')).toContainText('Previous result');
  await expect(page.locator('[data-view="what-if"] .slot')).toContainText('Calculated from S$10,000 once into Invesco QQQ Trust');
  await expect(headline(page)).toHaveCount(1);
  await expect(headline(page)).toHaveText(before);
  await page.getByLabel('Amount', { exact: true }).fill('2,500');
  await expect(headline(page)).toContainText('S$2,500 put into');
  await expect(page.locator('[data-view="what-if"] .slot')).not.toContainText('Previous result');
});

test('a start earlier than the data shows a help note whose action works', async ({ page, app }) => {
  const expected = enginePlan({ symbol: 'VWRA.L', start: '2019-07-01', end: LATEST, initialSgd: '10000' });
  await app.open('what-if');
  await page.getByRole('button', { name: 'World' }).click();
  const note = page.locator('.notes');
  await expect(note).toContainText(`We only have World prices from ${monthLabel(expected.start)}, so your result starts then.`);

  await note.getByRole('button', { name: `Use ${monthLabel(expected.start)} as the start` }).click();

  await expect(page.locator('.notes')).toHaveCount(0);
  await expect(page.getByLabel('From year')).toHaveValue('2019');
  await expect(page.getByLabel('From month')).toHaveValue('07');
  await expect(headline(page)).toContainText(`would be worth ${sgd(expected.valueSgd)}`);
});

test('a failed price download shows Retry, and Retry recovers', async ({ page, app, issues }) => {
  issues.allow(/Failed to load resource/);
  const expected = enginePlan({ symbol: 'QQQ', start: '2018-01-01', end: LATEST, initialSgd: '10000' });
  await page.route('**/data/prices/QQQ.csv', (route) => route.abort());
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('We couldn\'t load data for QQQ');
  await expect(alert).toContainText('check your connection');

  await page.unroute('**/data/prices/QQQ.csv');
  await alert.getByRole('button', { name: 'Retry' }).click();
  await expect(headline(page)).toContainText(`would be worth ${sgd(expected.valueSgd)}`);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a damaged price file is explained like a failed download, with no console noise', async ({ page, app }) => {
  await page.route('**/data/prices/AAPL.csv', (route) => route.fulfill({ status: 200, body: 'not,a,price,file\n' }));
  await app.open('what-if');
  await page.getByRole('button', { name: 'Apple' }).click();
  await expect(page.getByRole('alert')).toContainText('We couldn\'t load data for AAPL');
  await expect(page.getByRole('alert').getByRole('button', { name: 'Retry' })).toBeVisible();
  await page.unroute('**/data/prices/AAPL.csv');
  await page.getByRole('alert').getByRole('button', { name: 'Retry' }).click();
  await expect(page.locator('[data-view="what-if"] .headline')).toContainText('Apple Inc.');
});

test('the whole site explains itself when the investment list cannot be loaded', async ({ page, issues }) => {
  issues.allow(/Failed to load resource/);
  await page.route('**/data/universe.json', (route) => route.abort());
  await page.goto('#what-if');
  await expect(page.getByRole('alert')).toContainText('couldn\'t load data for the list of investments');
  await page.unroute('**/data/universe.json');
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.locator('[data-view="what-if"] .headline')).toBeVisible();
});
