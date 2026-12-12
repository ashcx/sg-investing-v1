import { enginePlan, expect, expectNoOverflow, expectNoSeriousViolations, longDate, sgd, test } from './support.mjs';

const toggle = (page) => page.getByRole('button', { name: /^(Show|Hide) data table$/ });
const dataTable = (page) => page.getByRole('table').filter({ has: page.locator('caption', { hasText: 'Chart data table' }) });

test('the what-if chart data table carries the same values as the chart and headline', async ({ page, app }) => {
  const expected = enginePlan({ symbol: 'CSPX.L', start: '2018-01-01', end: '2026-12-04', initialSgd: '10000' });
  await app.open('what-if');
  await expect(page.locator('.headline')).toContainText(`would be worth ${sgd(expected.valueSgd)}`);

  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle(page)).toHaveText('Hide data table');

  const table = dataTable(page);
  await expect(table).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Date' })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Worth' })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Money put in' })).toBeVisible();

  const rows = table.locator('tbody tr');
  await expect(rows.first()).toContainText(longDate(expected.series[0].date));
  await expect(rows.first()).toContainText(sgd(expected.series[0].valueSgd));
  await expect(rows.last()).toContainText(longDate(expected.end));
  await expect(rows.last()).toContainText(sgd(expected.valueSgd));
  await expect(rows.last()).toContainText(sgd(expected.investedSgd));

  await expectNoSeriousViolations(page);
  await expectNoOverflow(page);

  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(table).toBeHidden();
});

test('the chart data table opens from the keyboard alone', async ({ page, app }) => {
  await app.open('what-if');
  await toggle(page).focus();
  await page.keyboard.press('Enter');
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(dataTable(page)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(dataTable(page)).toBeHidden();
});

test('Escape collapses the chart data table from the toggle and from the table region', async ({ page, app }) => {
  await app.open('what-if');
  await expect(page.locator('.headline')).toBeVisible();
  const table = dataTable(page);

  await toggle(page).focus();
  await page.keyboard.press('Enter');
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(table).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle(page)).toHaveText('Show data table');
  await expect(table).toBeHidden();
  await expect(toggle(page)).toBeFocused();

  await toggle(page).click();
  await expect(table).toBeVisible();
  await page.getByRole('region', { name: 'Chart data table' }).focus();
  await page.keyboard.press('Escape');
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(table).toBeHidden();
  await expect(toggle(page)).toBeFocused();

  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(table).toBeVisible();
});

test('compare chart data table lists every compared series', async ({ page, app }) => {
  await app.open('compare');
  await toggle(page).click();
  const table = dataTable(page);
  await expect(table.getByRole('columnheader', { name: 'S&P 500' })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'World' })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Money put in' })).toBeVisible();
  await expect(page.locator('figure.chart')).toContainText('S&P 500');
  await expectNoSeriousViolations(page);
});
