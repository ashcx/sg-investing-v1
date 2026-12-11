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
