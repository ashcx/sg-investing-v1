import { expect, test } from './support.mjs';

const search = (page) => page.getByRole('combobox', { name: 'Search for an investment' });
const preview = (page) => page.locator('.combo-preview');
const US_TAX = '30% dividend withholding in this simple model, as for a Singapore investor in a US listing.';
const US_SHORT = '30% dividend withholding in this model.';
const SG_SHORT = '0% dividend withholding in this model.';
const SG_TAX = '0% dividend withholding in this simple model for a Singapore listing.';
const GB_TAX = '0% dividend withholding in this simple model for a London listing. '
  + 'The country the dividend income comes from is not stored, so it is unknown here.';
const TIMING = 'Dividends are credited on the ex-date in this model. '
  + 'No pay date is stored, so we do not claim pay-date timing.';

async function showPreview(page, app, query) {
  await app.open('what-if');
  await search(page).fill(query);
  await page.keyboard.press('ArrowDown');
  await expect(preview(page)).toBeVisible();
}

test('preview states withholding rate and basis for US, SG and GB listings', async ({ page, app }) => {
  await showPreview(page, app, 'qqq');
  await expect(preview(page)).toContainText(US_SHORT);
  await showPreview(page, app, 'dbs');
  await expect(preview(page)).toContainText(SG_SHORT);
  await showPreview(page, app, 'vusa');
  await expect(preview(page)).toContainText(SG_SHORT);
});

test('preview never asserts a withholding rate the engine would reject', async ({ page, app }) => {
  await page.route('**/data/universe.json', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    delete body.find((entry) => entry.symbol === 'QQQ').withholding;
    body.find((entry) => entry.symbol === 'VUSA.L').withholding = '0.15';
    await route.fulfill({ response, body: JSON.stringify(body) });
  });
  await showPreview(page, app, 'qqq');
  await expect(preview(page)).toContainText('Dividend tax is unknown in this model.');
  await expect(preview(page)).not.toContainText('0% dividend withholding');
  await showPreview(page, app, 'vusa');
  await expect(preview(page)).toContainText('15% dividend withholding in this model.');
  await page.unroute('**/data/universe.json');
});

test('result assumptions state the same withholding basis as the preview', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('qqq');
  await page.keyboard.press('ArrowDown');
  await expect(preview(page)).toContainText(US_SHORT);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-view="what-if"] .how')).toContainText(US_TAX);

  await search(page).fill('dbs');
  await page.keyboard.press('ArrowDown');
  await expect(preview(page)).toContainText(SG_SHORT);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-view="what-if"] .how')).toContainText(SG_TAX);
});

test('distributing results name ex-date crediting and make no pay-date claim', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('qqq');
  await page.keyboard.press('ArrowDown');
  await expect(preview(page)).not.toContainText('ex-date');
  await page.keyboard.press('Enter');
  const ws = page.locator('[data-view="what-if"]');
  await expect(ws.locator('.how')).toContainText(TIMING);
  await expect(ws).not.toContainText('counted when they were paid');
});

test('accumulating results are labelled inferred with no dividends in stored history', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('cspx');
  await page.keyboard.press('ArrowDown');
  await expect(preview(page)).not.toContainText('Payout type');
  await page.keyboard.press('Enter');
  const ws = page.locator('[data-view="what-if"]');
  await expect(ws.locator('.facts')).toContainText(
    'Inferred accumulating: no dividends appear in the stored dividend history.',
  );
  await expect(ws.locator('.how')).toContainText(
    'No dividends appear in the stored dividend history, so this security looks accumulating (inferred).',
  );
});

test('an Irish-domiciled UCITS preview states the income source country as unknown', async ({ page, app }) => {
  await app.open('what-if');
  await search(page).fill('cspx');
  await page.keyboard.press('ArrowDown');
  await expect(preview(page)).toContainText(SG_SHORT);
  await expect(preview(page)).not.toContainText('Ireland');
});

test('about states the source country is unknown and claims no withholding advantage', async ({ page, app }) => {
  await app.open('about');
  const body = page.locator('[data-view="about"]');
  await expect(body).toContainText('We do not store the country dividend income comes from, so it is unknown here');
  await expect(body).toContainText('we make no claim that a London-listed investment has a withholding advantage over a US one');
  await expect(body).not.toContainText('Irish');
});

test('about withholding follows the catalog rates when they are mutated', async ({ page, app }) => {
  await page.route('**/data/universe.json', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.find((entry) => entry.symbol === 'QQQ').withholding = '0.15';
    body.find((entry) => entry.symbol === 'VUSA.L').withholding = '0.15';
    await route.fulfill({ response, body: JSON.stringify(body) });
  });
  await app.open('about');
  const body = page.locator('[data-view="about"]');
  await expect(body).toContainText(
    '15% dividend withholding in this simple model, as for a Singapore investor in a US listing.',
  );
  await expect(body).toContainText(
    '15% dividend withholding in this simple model, as for a Singapore investor in a London listing.',
  );
  await page.unroute('**/data/universe.json');
});

test('compare shows the withholding basis for each investment', async ({ page, app }) => {
  await app.open('compare');
  await expect(page.getByRole('table')).toContainText('0%*');
  await expect(page.locator('.compare-footnote')).toContainText(GB_TAX);
});
