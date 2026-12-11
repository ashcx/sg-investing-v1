import { expect, test } from './support.mjs';

const search = (page) => page.getByRole('combobox', { name: 'Search for an investment' });
const preview = (page) => page.locator('.combo-preview');
const US_TAX = '30% dividend withholding in this simple model, as for a Singapore investor in a US listing.';
const SG_TAX = '0% dividend withholding in this simple model for a Singapore listing.';
const GB_TAX = '0% dividend withholding in this simple model for a London listing. '
  + 'The country the dividend income comes from is not stored, so it is unknown here.';
const TIMING = 'Dividends are credited on the ex-date in this model. '
  + 'No pay date is stored, so we do not claim pay-date timing.';
const ACCUMULATING = 'Payout type: accumulating (inferred, because no dividends were paid in the stored dividend history).';

async function showPreview(page, app, query) {
  await app.open('what-if');
  await search(page).fill(query);
  await page.keyboard.press('ArrowDown');
  await expect(preview(page)).toBeVisible();
}

test('preview states withholding rate and basis for US, SG and GB listings', async ({ page, app }) => {
  await showPreview(page, app, 'qqq');
  await expect(preview(page)).toContainText(US_TAX);
  await showPreview(page, app, 'dbs');
  await expect(preview(page)).toContainText(SG_TAX);
  await showPreview(page, app, 'vusa');
  await expect(preview(page)).toContainText(GB_TAX);
});

test('result assumptions state the same withholding basis as the preview', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('qqq');
  await page.keyboard.press('ArrowDown');
  await expect(preview(page)).toContainText(US_TAX);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-view="what-if"] .how')).toContainText(US_TAX);

  await search(page).fill('dbs');
  await page.keyboard.press('ArrowDown');
  await expect(preview(page)).toContainText(SG_TAX);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-view="what-if"] .how')).toContainText(SG_TAX);
});

test('distributing results name ex-date crediting and make no pay-date claim', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('qqq');
  await page.keyboard.press('ArrowDown');
  await expect(preview(page)).toContainText(TIMING);
  await page.keyboard.press('Enter');
  const ws = page.locator('[data-view="what-if"]');
  await expect(ws.locator('.how')).toContainText(TIMING);
  await expect(ws).not.toContainText('counted when they were paid');
});

test('accumulating results are labelled inferred with no dividends in stored history', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('cspx');
  await page.keyboard.press('ArrowDown');
  await expect(preview(page)).toContainText(ACCUMULATING);
  await page.keyboard.press('Enter');
  const ws = page.locator('[data-view="what-if"]');
  await expect(ws.locator('.facts')).toContainText(
    'Inferred accumulating: no dividends were paid in the stored dividend history.',
  );
  await expect(ws.locator('.how')).toContainText(
    'No dividends were paid in the stored dividend history, so this security looks accumulating (inferred).',
  );
});

test('compare shows the withholding basis for each investment', async ({ page, app }) => {
  await app.open('compare');
  await expect(page.getByRole('table')).toContainText(GB_TAX);
});
