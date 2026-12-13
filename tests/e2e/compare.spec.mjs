import { LATEST, enginePlan, expect, longDate, monthLabel, pct, signedSgd, sgd, test } from './support.mjs';

const GB_WITHHOLDING = '0%*';
const GB_FOOTNOTE = '0% dividend withholding in this simple model for a London listing. '
  + 'The country the dividend income comes from is not stored, so it is unknown here.';

function expectedRow(symbol, start) {
  const result = enginePlan({ symbol, start, end: LATEST, initialSgd: '10000' });
  return [sgd(result.valueSgd), signedSgd(result.gainSgd), pct(result.annualReturn), pct(result.maxDrawdown),
    sgd(result.dividends.netSgd), GB_WITHHOLDING];
}

async function rowCells(page, name) {
  const row = page.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) });
  return (await row.getByRole('cell').allTextContents()).slice(1);
}

test('investments with different start dates are compared from the latest common start', async ({ page, app }) => {
  const lateStart = enginePlan({ symbol: 'VWRA.L', start: '2018-01-01', end: LATEST, initialSgd: '10000' }).start;
  const earlyStart = enginePlan({ symbol: 'CSPX.L', start: '2018-01-01', end: LATEST, initialSgd: '10000' }).start;
  expect(lateStart > earlyStart, 'the fixture must have VWRA.L starting later than CSPX.L').toBe(true);

  await app.open('compare');

  await expect(page.locator('.notes')).toContainText(
    `World only has prices from ${monthLabel(lateStart)}, so both start then.`,
  );
  await expect(page.locator('.headline')).toContainText(
    `S$10,000 once, from ${monthLabel(lateStart)} to ${longDate(LATEST)}`,
  );
  expect(await rowCells(page, 'S&P 500')).toEqual(expectedRow('CSPX.L', lateStart));
  expect(await rowCells(page, 'World')).toEqual(expectedRow('VWRA.L', lateStart));
  await expect(page.locator('.compare-footnote')).toContainText(GB_FOOTNOTE);
  expect((await page.locator('[data-view="compare"] .slot').innerText()).split(GB_FOOTNOTE).length - 1)
    .toBe(1);
});

test('when every investment already has data for the dates, no start sentence appears', async ({ page, app }) => {
  await app.open('compare');
  await page.getByLabel('From year').selectOption('2020');
  await page.getByLabel('From month').selectOption('03');

  await expect(page.locator('.headline')).toContainText('from Mar 2020');
  await expect(page.locator('.notes')).toHaveCount(0);
  expect(await rowCells(page, 'World')).toEqual(expectedRow('VWRA.L', '2020-03-01'));
});

test('up to four investments can be added, and removing one down to a single one asks for another', async ({ page, app }) => {
  await app.open('compare');
  await page.getByRole('button', { name: '+ Singapore STI' }).click();
  await page.getByRole('button', { name: '+ Nasdaq 100' }).click();

  await expect(page.getByRole('row')).toHaveCount(5);
  await expect(page.getByText('You can compare up to four. Remove one to add another.')).toBeVisible();

  for (const name of ['Nasdaq 100', 'Singapore STI', 'World']) {
    await page.getByRole('button', { name: `Remove ${name}` }).click();
  }
  await expect(page.locator('[data-view="compare"] .idle', { hasText: 'Add at least two investments to compare.' })).toBeVisible();
  await expect(page.locator('[data-view="compare"] .slot')).toContainText('Previous result');
  await expect(page.getByRole('table')).toHaveCount(1);
  await expect(page.getByRole('row').first()).toBeVisible();
});

test('one investment that fails to load shows an unavailable card with the reason and the rest still compare', async ({ page, app }) => {
  await page.route('**/data/universe.json', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.find((entry) => entry.symbol === 'QQQ').withholding = '2';
    await route.fulfill({ response, body: JSON.stringify(body) });
  });
  await app.open('compare');
  await page.getByRole('button', { name: '+ Nasdaq 100' }).click();

  const slot = page.locator('[data-view="compare"] .slot');
  await expect(page.locator('.unavailable-card')).toContainText('Nasdaq 100 is unavailable');
  await expect(page.locator('.unavailable-card')).toContainText('invalid withholding');
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'S&P 500', exact: true }) })).toBeVisible();
  await expect(slot).not.toContainText('check your connection');
  await page.unroute('**/data/universe.json');
});

test('an investment with no prices for the dates is explained and can be removed, the rest still compare', async ({ page, app }) => {
  const sp500 = enginePlan({ symbol: 'CSPX.L', start: '2018-01-01', end: '2018-06-30', initialSgd: '10000' });
  await app.open('compare');
  await page.getByLabel('To year').selectOption('2018');
  await page.getByLabel('To month').selectOption('06');

  await expect(page.locator('.notes')).toContainText(
    'We only have World prices from Jul 2019, and none for the dates you picked.',
  );
  await expect(page.getByRole('row')).toHaveCount(2);
  expect(await rowCells(page, 'S&P 500')).toContain(sgd(sp500.valueSgd));

  await page.locator('.notes').getByRole('button', { name: 'Remove World' }).click();
  await expect(page.locator('[data-view="compare"] .idle', { hasText: 'Add at least two investments to compare.' })).toBeVisible();
});
