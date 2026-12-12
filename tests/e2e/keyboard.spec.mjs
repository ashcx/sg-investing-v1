import { LATEST, enginePlan, expect, sgd, test } from './support.mjs';

const search = (page) => page.getByRole('combobox', { name: 'Search for an investment' });

async function tabToSearch(page) {
  for (let presses = 0; presses < 15; presses += 1) {
    await page.keyboard.press('Tab');
    if (await search(page).evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error('the search box is not reachable with Tab');
}

test('the search box can be reached, searched and chosen from using only the keyboard', async ({ page, app }) => {
  const expected = enginePlan({ symbol: 'D05.SI', start: '2018-01-01', end: LATEST, initialSgd: '10000' });
  await app.open('what-if');
  await tabToSearch(page);
  await expect(search(page)).toHaveAttribute('aria-expanded', 'true');

  await page.keyboard.type('dbs');
  const options = page.getByRole('listbox').getByRole('option');
  await expect(options.first()).toContainText('DBS');
  await page.keyboard.press('ArrowDown');
  await expect(options.first()).toHaveAttribute('aria-selected', 'true');
  const activeId = await options.first().getAttribute('id');
  await expect(search(page)).toHaveAttribute('aria-activedescendant', activeId);

  await page.keyboard.press('Enter');
  await expect(search(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(search(page)).toHaveValue('DBS');
  await expect(page.locator('.headline')).toContainText(`would be worth ${sgd(expected.valueSgd)}`);
});

test('arrow keys wrap around the list and Escape closes it without choosing', async ({ page, app }) => {
  await app.open('what-if');
  await tabToSearch(page);
  await page.keyboard.type('s');
  const options = page.getByRole('listbox').getByRole('option');
  const count = await options.count();
  expect(count).toBeGreaterThan(1);

  await page.keyboard.press('ArrowUp');
  await expect(options.nth(count - 1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(options.first()).toHaveAttribute('aria-selected', 'true');

  await page.keyboard.press('Escape');
  await expect(search(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(0);
});

test('a search with no match says so and Enter does nothing harmful', async ({ page, app }) => {
  await app.open('what-if');
  await tabToSearch(page);
  await page.keyboard.type('zzzz');
  await expect(page.getByText(/No match\. Try a name, symbol or ISIN\./)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.headline')).toContainText('put into');
});

test('a whole what-if can be filled in with the keyboard alone', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByLabel('Amount', { exact: true }).focus();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('2500');
  await page.keyboard.press('Tab');
  await expect(page.locator('.headline')).toContainText('S$2,500 put into');
});
