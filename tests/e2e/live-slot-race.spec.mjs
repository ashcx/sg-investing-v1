import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from './support.mjs';

const priceBody = (file) => readFileSync(join(import.meta.dirname, '..', 'fixtures', 'dataset', 'prices', file), 'utf8');
const slot = (page) => page.locator('[data-view="what-if"] .slot');

test('edit during an in-flight recompute: the settled result is previous-labelled, never announced as current', async ({ page, app }) => {
  test.setTimeout(60000);
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  await expect(slot(page).locator('.headline')).toContainText('Invesco QQQ Trust');

  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  await page.route('**/data/prices/D05.SI.csv', async (route) => {
    await gate;
    await route.fulfill({ status: 200, body: priceBody('D05.SI.csv'), contentType: 'text/csv' });
  });

  await page.getByRole('button', { name: 'DBS', exact: true }).click();
  await page.waitForTimeout(400);
  await expect(slot(page).locator('.previous-label')).toContainText('Previous result');

  await page.evaluate(() => {
    window.__race = [];
    const root = document.querySelector('[data-view="what-if"] .slot');
    const norm = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
    new MutationObserver(() => {
      const headline = root.querySelector('.headline');
      if (!norm(headline).includes('DBS')) return;
      const label = root.querySelector('.previous-label');
      window.__race.push({
        headline: norm(headline).slice(0, 110),
        announcer: norm(root.querySelector(':scope > .sr-only[role="status"]')).slice(0, 160),
        label: label ? norm(label).slice(0, 160) : null,
        amountField: document.querySelector('[data-view="what-if"] .money input')?.value ?? null,
      });
    }).observe(root, { childList: true, subtree: true, characterData: true });
  });

  await page.getByLabel('Amount', { exact: true }).fill('20000');
  release();
  await expect(slot(page).locator('.headline')).toContainText('S$20,000', { timeout: 8000 });
  await expect(slot(page).locator('.previous-label')).toHaveCount(0);

  const records = await page.evaluate(() => window.__race.splice(0));
  console.log(`RACE_RECORDS ${JSON.stringify(records)}`);
  const staleAsCurrent = records.filter((r) => r.headline.includes('S$10,000') && !r.label);
  expect(staleAsCurrent, `old result shown as current after an edit: ${JSON.stringify(staleAsCurrent)}`).toEqual([]);
  const staleAsPrevious = records.filter((r) => r.headline.includes('S$10,000') && r.label?.includes('Previous result'));
  expect(staleAsPrevious.length, 'the stale settled result must appear under the Previous label').toBeGreaterThan(0);
  for (const record of staleAsPrevious) {
    expect(record.announcer, 'announcer must not present the stale headline as the current result')
      .not.toContain('put into');
    expect(record.label).toContain('Previous result — inputs changed');
  }
});
