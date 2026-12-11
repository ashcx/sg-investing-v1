import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VIEWS, WIDTHS, expect, expectNoSeriousViolations, showState, test } from './support.mjs';

const priceBody = (file) => readFileSync(join(import.meta.dirname, '..', 'fixtures', 'dataset', 'prices', file), 'utf8');
const slotOf = (page, view) => page.locator(`[data-view="${view}"] .slot`);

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

test('pending retention stays legible, is announced as previous, and is axe-clean at phone width', async ({ page, app }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.route('**/data/prices/D05.SI.csv', async (route) => {
    try {
      await new Promise((resolve) => { setTimeout(resolve, 4000); });
      await route.fulfill({ status: 200, body: priceBody('D05.SI.csv'), contentType: 'text/csv' });
    } catch { /* already handled */ }
  });
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  await expect(slotOf(page, 'what-if').locator('.headline')).toBeVisible();

  await page.getByRole('button', { name: 'DBS', exact: true }).click();
  const label = slotOf(page, 'what-if').locator('.previous-label');
  await expect(label).toContainText('Previous result — inputs changed');
  await expect(label).toHaveAttribute('role', 'status');
  expect(await slotOf(page, 'what-if').getAttribute('aria-busy')).toBeNull();
  expect(await slotOf(page, 'what-if').getAttribute('aria-live')).toBeNull();
  const opacity = await slotOf(page, 'what-if').evaluate((el) => getComputedStyle(el).opacity);
  expect(opacity).toBe('1');
  await expectNoSeriousViolations(page);

  await page.unroute('**/data/prices/D05.SI.csv');
  await expect(slotOf(page, 'what-if').locator('.headline')).toContainText('DBS');
  await expect(slotOf(page, 'what-if').getByText('Previous result')).toHaveCount(0);
  await expect(slotOf(page, 'what-if').locator('.sr-only[role="status"]')).toContainText('DBS');
});

test('a failed recompute beside the retained result is axe-clean and announced as an alert', async ({ page, app, issues }) => {
  issues.allow(/Failed to load resource/);
  await page.setViewportSize({ width: 390, height: 900 });
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  await expect(slotOf(page, 'what-if').locator('.headline')).toContainText('Invesco QQQ Trust');

  await page.route('**/data/prices/D05.SI.csv', (route) => route.abort());
  await page.getByRole('button', { name: 'DBS', exact: true }).click();
  await expect(slotOf(page, 'what-if')).toContainText('Previous result — the update did not work');
  await expect(slotOf(page, 'what-if').getByRole('alert')).toContainText("couldn't load data for D05.SI");
  expect(await slotOf(page, 'what-if').getAttribute('aria-busy')).toBeNull();
  await expect(slotOf(page, 'what-if').locator('.headline')).toContainText('Invesco QQQ Trust');
  await expectNoSeriousViolations(page);
  await page.unroute('**/data/prices/D05.SI.csv');
});

test('the import preview is axe-clean and announced through the status line', async ({ page, app }) => {
  await app.open('portfolio');
  const csv = [
    'date,type,side,symbol,currency,shares,price,fees,cashAmount,amountSgd',
    '2023-03-15,buy,buy,AAPL,USD,10,150,,,',
  ].join('\n');
  await page.locator('input[type=file]').setInputFiles({
    name: 'preview.csv', mimeType: 'text/csv', buffer: Buffer.from(csv),
  });
  await expect(page.locator('.import-preview')).toContainText('Import preview');
  await expect(page.locator('[data-view="portfolio"]').getByRole('status').filter({ hasText: 'Import preview:' })).toBeVisible();
  await expectNoSeriousViolations(page);
});

test('blocked what-if guidance is itself the live status', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByLabel('Amount', { exact: true }).fill('0');
  const guidance = slotOf(page, 'what-if').locator('.idle');
  await expect(guidance).toContainText('Enter an amount above zero');
  await expect(guidance).toHaveAttribute('role', 'status');
});

test('every visible control on each view has an accessible name at phone width', async ({ page, app }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  for (const view of VIEWS) {
    await showState(page, app, view, 'result');
    const missing = await page.evaluate(() => {
      const nameOf = (el) => (el.getAttribute('aria-label') || '').trim()
        || (el.labels?.[0]?.textContent || '').trim()
        || (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
          .map((id) => document.getElementById(id)?.textContent || '').join(' ').trim()
        || (el.textContent || '').trim().replace(/\s+/g, ' ')
        || (el.value || '').trim();
      return [...document.querySelectorAll('button, a[href], input, select, summary, [tabindex="0"]')]
        .filter((el) => {
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return rect.width > 0 && style.display !== 'none' && style.visibility !== 'hidden';
        })
        .filter((el) => !nameOf(el))
        .map((el) => `${el.tagName.toLowerCase()} type=${el.getAttribute('type')} class=${el.className}`);
    });
    expect(missing, `${view} controls without a name`).toEqual([]);
  }
});

test('reduced motion stops the loading pulse and slot transition', async ({ page, app }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/data/prices/CSPX.L.csv', async (route) => {
    try {
      await new Promise((resolve) => { setTimeout(resolve, 3000); });
      await route.fulfill({ status: 200, body: priceBody('CSPX.L.csv'), contentType: 'text/csv' });
    } catch { /* already handled */ }
  });
  await app.open('what-if');
  const dots = page.locator('.loading-dots i').first();
  await expect(dots).toBeVisible();
  const motion = await page.evaluate(() => {
    const dot = document.querySelector('.loading-dots i');
    const slot = document.querySelector('.slot');
    return {
      animationName: dot ? getComputedStyle(dot).animationName : null,
      slotTransitionDuration: slot ? getComputedStyle(slot).transitionDuration : null,
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
  });
  expect(motion.reduced).toBe(true);
  expect(motion.animationName).toBe('none');
  expect(motion.slotTransitionDuration).toBe('0s');
  await page.unroute('**/data/prices/CSPX.L.csv');
});

test('the page has one main heading per view and a labelled main landmark', async ({ page, app }) => {
  for (const view of VIEWS) {
    await app.open(view);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('main', { name: 'Main content' })).toBeVisible();
    await expect(page.locator('a[aria-current="page"]')).toHaveCount(1);
  }
});
