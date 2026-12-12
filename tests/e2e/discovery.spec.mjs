import { expect, test } from './support.mjs';

const search = (page) => page.getByRole('combobox', { name: 'Search for an investment' });
const options = (page) => page.getByRole('listbox').getByRole('option');

test('a full ISIN finds its security and shows the ISIN on the result', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('US46090E1038');
  await expect(options(page).first()).toContainText('QQQ');
  await expect(options(page).first()).toContainText('US46090E1038');
});

test('a full ISIN can be chosen from the keyboard', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('US0378331005');
  await expect(options(page).first()).toContainText('AAPL');
  await page.keyboard.press('ArrowDown');
  await expect(options(page).first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(page.locator('.headline')).toContainText('Apple Inc.');
});

test('name fragments, symbol fragments and ISIN prefixes all find securities', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('apple');
  await expect(options(page).first()).toContainText('AAPL');
  await search(page).fill('nvda');
  await expect(options(page).first()).toContainText('NVDA');
  await search(page).fill('US46090');
  await expect(options(page).first()).toContainText('QQQ');
});

test('a no-match search explains the ISIN limit and restores popular picks on reset', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('zzzzqq');
  await expect(page.locator('.combo-empty')).toContainText('No match. Try a name, symbol or ISIN.');
  await expect(page.locator('.combo-empty')).toContainText('no ISIN on file');
  await page.getByRole('button', { name: 'Show popular picks' }).click();
  await expect(search(page)).toHaveValue('');
  await expect(options(page).first()).toContainText('S&P 500');
});

test('a security without an ISIN is still found by name', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('nvidia');
  await expect(options(page).first()).toContainText('NVDA');
  await expect(options(page).first()).not.toContainText('US0000000000');
});

test('the preview shows coverage, check status, withholding and payout before selection', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('qqq');
  await page.keyboard.press('ArrowDown');
  const preview = page.locator('.combo-preview');
  await expect(preview).toContainText('Coverage: 2 Jan 2018 to 4 Dec 2026');
  await expect(preview).toContainText('Total-return check: none on file (not checked)');
  await expect(preview).toContainText('30% dividend withholding in this simple model, as for a Singapore investor in a US listing.');
  await expect(preview).toContainText('Payout type: listed as distributing in the catalog');
  await expect(preview).toContainText('ISIN: US46090E1038');
});

test('the preview states plainly when an investment has no ISIN on file', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('nvidia');
  await page.keyboard.press('ArrowDown');
  const preview = page.locator('.combo-preview');
  await expect(preview).toContainText('No ISIN on file. Search by symbol or name still works.');
  await expect(preview).toContainText('30% dividend withholding in this simple model, as for a Singapore investor in a US listing.');
  await search(page).fill('dbs');
  await page.keyboard.press('ArrowDown');
  await expect(preview).toContainText('0% dividend withholding in this simple model for a Singapore listing.');
  await expect(preview).toContainText('No ISIN on file');
});

test('the preview shows the check window when serving data carries a check', async ({ page, app }) => {
  await page.route('**/data/universe.json', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    for (const entry of body) {
      if (entry.symbol === 'QQQ') {
        entry.check = { from: '2018-01-02', to: '2026-12-04', provider_total_return: '1' };
      }
    }
    await route.fulfill({ response, body: JSON.stringify(body) });
  });
  await app.open('what-if');
  await search(page).fill('qqq');
  await page.keyboard.press('ArrowDown');
  const preview = page.locator('.combo-preview');
  await expect(preview).toContainText('Total-return check: checked 2 Jan 2018 to 4 Dec 2026');
  await expect(preview).not.toContainText('none on file');
});

test('the preview hides after a selection is made', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('qqq');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.combo-preview')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.combo-preview')).toBeHidden();
});
