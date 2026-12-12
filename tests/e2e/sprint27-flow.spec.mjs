import { expect, test } from './support.mjs';

test('switching to monthly names both preserved amounts', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByLabel('Amount', { exact: true }).fill('7777');
  await page.getByRole('radio', { name: 'Every month' }).check();
  await expect(page.locator('[data-view="what-if"] .mode-note'))
    .toContainText('Your once amount stays S$7,777');
  await expect(page.locator('[data-view="what-if"] .mode-note'))
    .toContainText('S$500 each month');
  await page.getByRole('radio', { name: 'Once' }).check();
  await expect(page.locator('[data-view="what-if"] .mode-note'))
    .toContainText('Your monthly amount stays S$500 each month');
});

test('portfolio first run has one primary path and disabled export and clear', async ({ page, app }) => {
  await app.open('portfolio');
  await expect(page.getByRole('button', { name: 'Add a purchase' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Clear all' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Import old ledger' })).toHaveCount(0);
  await expect(page.getByText("Leave blank and we use that day's closing price.")).toBeVisible();
  await page.getByRole('radio', { name: 'Dividend received' }).check();
  await expect(page.getByText('We fill this from the investment you pick.')).toBeVisible();
  await page.getByRole('button', { name: 'Try a sample portfolio' }).click();
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Clear all' })).toBeEnabled();
});

test('import columns and template are discoverable before picking a file', async ({ page, app }) => {
  await app.open('portfolio');
  await expect(page.locator('[data-view="portfolio"] .import-hint'))
    .toContainText('date, type (or side), symbol, currency, shares, price, fees, cashAmount');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a template' }).click();
  const downloadInfo = await download;
  expect(downloadInfo.suggestedFilename()).toBe('sg-invest-template.csv');
  const path = await downloadInfo.path();
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(path, 'utf8');
  expect(text.split('\n')[0]).toContain('date');
  expect(text).toContain('AAPL');
});

test('about stats sit two by two at tablet and four across at desktop, prose aligned', async ({ page, app }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await app.open('about');
  const atTablet = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('[data-view="about"] .about-grid .fact')];
    const firstTop = Math.round(cells[0].getBoundingClientRect().top);
    return {
      cols: cells.filter((c) => Math.round(c.getBoundingClientRect().top) === firstTop).length,
    };
  });
  expect(atTablet.cols).toBe(2);
  await page.setViewportSize({ width: 1280, height: 900 });
  const atDesktop = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('[data-view="about"] .about-grid .fact')];
    const firstTop = Math.round(cells[0].getBoundingClientRect().top);
    const stats = document.querySelector('[data-view="about"] .about-grid').getBoundingClientRect();
    const prose = document.querySelector('[data-view="about"] .prose').getBoundingClientRect();
    return {
      cols: cells.filter((c) => Math.round(c.getBoundingClientRect().top) === firstTop).length,
      voidPx: Math.abs(stats.width - prose.width),
    };
  });
  expect(atDesktop.cols).toBe(4);
  expect(atDesktop.voidPx).toBeLessThanOrEqual(4);
});

test('header freshness is relative and result assumptions carry the strong caveats', async ({ page, app }) => {
  await app.open('what-if');
  await expect(page.locator('#freshness')).toContainText('Prices to');
  await expect(page.locator('#freshness')).toContainText('updated');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  await expect(page.locator('[data-view="what-if"] .how')).toContainText('US estate tax is not worked out here');
  await expect(page.locator('[data-view="what-if"] .how')).toContainText('Free price data can contain mistakes');
  expect(await page.locator('[data-view="what-if"] .how a[href="#about"]').count()).toBe(2);
});

test('compare defines per year and worst fall and badges a constrained start', async ({ page, app }) => {
  await app.open('compare');
  await expect(page.locator('[data-view="compare"] .compare-definitions'))
    .toContainText('Per year is a steady yearly rate');
  await expect(page.locator('[data-view="compare"] .compare-definitions'))
    .toContainText('Worst fall is the biggest drop');
  await expect(page.locator('[data-view="compare"] .chart-unit')).toContainText('Singapore dollars');
  await expect(page.locator('[data-view="compare"] .from-badge'))
    .toContainText('Results start Jul 2019');
});
