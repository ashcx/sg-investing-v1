import {
  engineLedger, expect, readLegacyLedger, seedLegacyLedger, sgd, test,
} from './support.mjs';

const rows = (page) => page.locator('[data-view="portfolio"] tbody tr[data-id]');
const headline = (page) => page.locator('[data-view="portfolio"] .result .headline');
const worth = (ledger) => `Your portfolio is worth ${sgd(ledger.valueSgd)} today.`;

test('first visit offers the old ledger once, UUID rows resolve to the direct-ticker totals and skips carry reasons', async ({ page, app }) => {
  await app.open('portfolio');
  await expect(page.getByText('Import your old ledger?')).toHaveCount(0);
  const aaplUuid = '033fb1d2-3fd4-56d2-a8c3-a83ec4b7e1ee';
  const unknownUuid = '00000000-0000-0000-0000-0000000000aa';
  const record = {
    schema: 'sg-invest-ledger',
    version: 1,
    saved_at: '2024-01-01T00:00:00.000Z',
    rows: [
      { transaction_type: 'CASH_DEPOSIT', security_id: null, transaction_date: '2023-03-01', quantity: '0', cash_amount: '5000', currency: 'SGD', fees: '0' },
      { transaction_type: 'BUY', security_id: aaplUuid, transaction_date: '2023-03-15', quantity: '10', cash_amount: '1500', currency: 'USD', fees: '0' },
      { transaction_type: 'BUY', security_id: unknownUuid, transaction_date: '2023-03-16', quantity: '1', cash_amount: '10', currency: 'USD', fees: '0' },
    ],
  };
  await seedLegacyLedger(page, record);
  await page.reload();
  await expect(page.getByText('Import your old ledger?')).toBeVisible();
  await page.getByRole('button', { name: 'Import my old ledger' }).click();
  await expect(rows(page)).toHaveCount(2);
  const statusLine = page.locator('[data-view="portfolio"] .status-line');
  await expect(statusLine).toHaveText('Imported 2 entries from your old ledger.');
  expect(await statusLine.evaluate((el) => el.textContent)).toBe('Imported 2 entries from your old ledger.');
  await expect(page.locator('.import-preview')).toContainText(`Row 3: unknown security ${unknownUuid}`);

  const expected = engineLedger([
    { type: 'cash_deposit', date: '2023-03-01', currency: 'SGD', cashAmount: '5000' },
    { date: '2023-03-15', symbol: 'AAPL', side: 'buy', shares: '10', price: '150', fees: '0' },
  ]);
  await expect(headline(page)).toContainText(worth(expected));
  expect(await readLegacyLedger(page)).toEqual(record);

  await page.reload();
  await expect(page.getByText('Import your old ledger?')).toHaveCount(0);
  await expect(rows(page)).toHaveCount(2);
});

test('old ledger migration status line singularizes exactly one imported entry', async ({ page, app }) => {
  await app.open('portfolio');
  const record = {
    schema: 'sg-invest-ledger',
    version: 1,
    saved_at: '2024-01-01T00:00:00.000Z',
    rows: [
      { transaction_type: 'CASH_DEPOSIT', security_id: null, transaction_date: '2023-03-01', quantity: '0', cash_amount: '5000', currency: 'SGD', fees: '0' },
    ],
  };
  await seedLegacyLedger(page, record);
  await page.reload();
  await page.getByRole('button', { name: 'Import old ledger' }).click();
  await expect(rows(page)).toHaveCount(1);
  const statusLine = page.locator('[data-view="portfolio"] .status-line');
  await expect(statusLine).toHaveText('Imported 1 entry from your old ledger.');
  expect(await statusLine.evaluate((el) => el.textContent)).toBe('Imported 1 entry from your old ledger.');
  expect(await readLegacyLedger(page)).toEqual(record);
});

test('a prompt import the engine rejects persists nothing, claims no import, and leaves the original list after reload', async ({ page, app }) => {
  await app.open('portfolio');
  const aaplUuid = '033fb1d2-3fd4-56d2-a8c3-a83ec4b7e1ee';
  const record = {
    schema: 'sg-invest-ledger',
    version: 1,
    saved_at: '2024-01-01T00:00:00.000Z',
    rows: [
      { transaction_type: 'CASH_DEPOSIT', security_id: null, transaction_date: '2023-03-01', quantity: '0', cash_amount: '5000', currency: 'SGD', fees: '0' },
      { transaction_type: 'BUY', security_id: aaplUuid, transaction_date: '2023-03-15', quantity: '10', cash_amount: '1500', currency: 'USD', fees: '0' },
      { transaction_type: 'SELL', security_id: aaplUuid, transaction_date: '2024-03-15', quantity: '999', cash_amount: '149850', currency: 'USD', fees: '0' },
    ],
  };
  await seedLegacyLedger(page, record);
  await page.reload();
  await expect(page.getByText('Import your old ledger?')).toBeVisible();
  await page.getByRole('button', { name: 'Import my old ledger' }).click();

  const statusLine = page.locator('[data-view="portfolio"] .status-line');
  await expect(statusLine).toContainText('Import did not work');
  expect(await statusLine.textContent()).not.toContain('Imported');
  await expect(rows(page)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('sg-invest.portfolio.v1'))).toBeNull();

  await page.reload();
  await expect(rows(page)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('sg-invest.portfolio.v1'))).toBeNull();
  expect(await readLegacyLedger(page)).toEqual(record);
});

test('declining the first-visit offer is remembered and leaves the old ledger untouched', async ({ page, app }) => {
  await app.open('portfolio');
  const record = {
    schema: 'sg-invest-ledger',
    version: 1,
    saved_at: '2024-01-01T00:00:00.000Z',
    rows: [
      { transaction_type: 'CASH_DEPOSIT', security_id: null, transaction_date: '2023-03-01', quantity: '0', cash_amount: '5000', currency: 'SGD', fees: '0' },
      { transaction_type: 'BUY', security_id: '033fb1d2-3fd4-56d2-a8c3-a83ec4b7e1ee', transaction_date: '2023-03-15', quantity: '10', cash_amount: '1500', currency: 'USD', fees: '0' },
    ],
  };
  await seedLegacyLedger(page, record);
  await page.reload();
  await expect(page.getByText('Import your old ledger?')).toBeVisible();
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByText('Import your old ledger?')).toHaveCount(0);
  await expect(rows(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Import your old ledger?')).toHaveCount(0);
  await expect(rows(page)).toHaveCount(0);
  expect(await readLegacyLedger(page)).toEqual(record);
});

