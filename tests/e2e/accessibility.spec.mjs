import { VIEWS, WIDTHS, expect, expectNoSeriousViolations, showState, test } from './support.mjs';

for (const [device, width] of Object.entries(WIDTHS)) {
  for (const view of VIEWS) {
    for (const state of view === 'about' ? ['result'] : ['empty', 'result']) {
      test(`${view} (${state}, ${device}) has no serious accessibility problems`, async ({ page, app }) => {
        await page.setViewportSize({ width, height: 900 });
        await showState(page, app, view, state);
        await expectNoSeriousViolations(page);
      });
    }
  }
}

test('the open search dropdown has no serious accessibility problems', async ({ page, app }) => {
  await app.open('what-if');
  const search = page.getByRole('combobox', { name: 'Search for an investment' });
  await search.fill('qqq');
  await expect(page.getByRole('listbox').getByRole('option').first()).toBeVisible();
  await expect(search).toHaveAttribute('aria-expanded', 'true');
  await expectNoSeriousViolations(page);
});

test('the no-match search state has no serious accessibility problems', async ({ page, app }) => {
  await app.open('what-if');
  const search = page.getByRole('combobox', { name: 'Search for an investment' });
  await search.fill('zzzzqq');
  await expect(page.locator('.combo-empty')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show popular picks' })).toBeVisible();
  const listId = await search.getAttribute('aria-controls');
  await expect(page.locator(`#${listId}`)).toBeHidden();
  await expect(search).toHaveAttribute('aria-expanded', 'false');
  await expectNoSeriousViolations(page);
});

test('the page has one main heading per view and a labelled main landmark', async ({ page, app }) => {
  for (const view of VIEWS) {
    await app.open(view);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('main', { name: 'Main content' })).toBeVisible();
    await expect(page.locator('a[aria-current="page"]')).toHaveCount(1);
  }
});
