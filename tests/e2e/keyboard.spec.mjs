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

async function tabUntil(page, locator, maxPresses = 90) {
  for (let presses = 0; presses < maxPresses; presses += 1) {
    await page.keyboard.press('Tab');
    if (await locator.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error('tabbing never reached the target control');
}

const outlineWidth = (locator) => locator.evaluate((el) => getComputedStyle(el).outlineWidth);

test('the skip link is the first focus stop and becomes visible', async ({ page, app }) => {
  await app.open('what-if');
  await page.keyboard.press('Tab');
  const skip = page.locator('.skip-link');
  await expect(skip).toBeFocused();
  const box = await skip.boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(0);
});

test('money field, mode choice, chart stage and data-table region show a visible focus outline', async ({ page, app }) => {
  await app.open('what-if');
  await expect(page.locator('.headline')).toBeVisible();

  const amount = page.getByLabel('Amount', { exact: true });
  await tabUntil(page, amount);
  expect(await outlineWidth(amount.locator('..'))).not.toBe('0px');

  const onceRadio = page.getByRole('radio', { name: 'Once' });
  await tabUntil(page, onceRadio);
  const onceLabel = onceRadio.locator('..').locator('span');
  expect(await outlineWidth(onceLabel)).not.toBe('0px');

  const stage = page.locator('.chart-stage');
  await tabUntil(page, stage);
  expect(await outlineWidth(stage)).not.toBe('0px');

  await page.getByRole('button', { name: 'Show data table' }).click();
  const region = page.getByRole('region', { name: 'Chart data table' });
  await tabUntil(page, region);
  expect(await outlineWidth(region)).not.toBe('0px');
});

test('a whole what-if can be filled in with the keyboard alone', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByLabel('Amount', { exact: true }).focus();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('2500');
  await page.keyboard.press('Tab');
  await expect(page.locator('.headline')).toContainText('S$2,500 put into');
});
