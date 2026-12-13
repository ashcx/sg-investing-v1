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
  await expect(label).not.toHaveAttribute('role', 'status');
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

test('consecutive pending runs do not re-announce the retained result or leave a stale headline', async ({ page, app }) => {
  for (const file of ['D05.SI.csv', 'AAPL.csv']) {
    await page.route(`**/data/prices/${file}`, async (route) => {
      try {
        await new Promise((resolve) => { setTimeout(resolve, 3000); });
        await route.fulfill({ status: 200, body: priceBody(file), contentType: 'text/csv' });
      } catch { /* already handled */ }
    });
  }
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  await expect(slotOf(page, 'what-if').locator('.headline')).toContainText('Invesco QQQ Trust');
  await page.evaluate(() => {
    window.__slotMut = [];
    const slot = document.querySelector('[data-view="what-if"] .slot');
    const liveSel = '.previous-label, .chart-readout, .sr-only[role="status"]';
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    const liveOf = (node) => {
      const el = node.nodeType === 1 ? node : node.parentElement;
      return el?.closest?.(liveSel) ?? null;
    };
    const recordNode = (node) => {
      const found = new Set();
      if (node.nodeType === 1) {
        if (node.matches?.(liveSel)) found.add(node);
        node.querySelectorAll?.(liveSel).forEach((el) => found.add(el));
      }
      const anc = liveOf(node);
      if (anc) found.add(anc);
      found.forEach((live) => window.__slotMut.push({ cls: String(live.className || ''), text: norm(live.textContent) }));
    };
    const recordMut = (m) => {
      if (m.type === 'characterData') {
        const live = liveOf(m.target);
        if (live) window.__slotMut.push({ cls: String(live.className || ''), text: norm(live.textContent) });
        return;
      }
      m.addedNodes.forEach((node) => recordNode(node));
    };
    new MutationObserver((muts) => muts.forEach((m) => recordMut(m)))
      .observe(slot, { subtree: true, childList: true, characterData: true });
  });
  const drain = () => page.evaluate(() => window.__slotMut.splice(0));
  await drain();

  await page.getByRole('button', { name: 'DBS', exact: true }).click();
  const label = slotOf(page, 'what-if').locator('.previous-label');
  await expect(label).toContainText('Previous result — inputs changed, updating');
  expect(await slotOf(page, 'what-if').locator('.sr-only[role="status"]').evaluate((el) => el.textContent)).toBe('');
  const first = await drain();
  expect(first.some((m) => m.cls.includes('previous-label'))).toBe(true);

  await page.getByRole('button', { name: 'Apple' }).click();
  await page.waitForTimeout(700);
  expect(await drain()).toEqual([]);
  await expect(label).toContainText('Previous result — inputs changed, updating');

  await expect(slotOf(page, 'what-if').locator('.headline')).toContainText('Apple');
  await expect(slotOf(page, 'what-if').locator('.sr-only[role="status"]')).toContainText('Apple');
  await page.unroute('**/data/prices/D05.SI.csv');
  await page.unroute('**/data/prices/AAPL.csv');
});

test('a failed recompute clears the stale success headline from the announcer', async ({ page, app, issues }) => {
  issues.allow(/Failed to load resource/);
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  await expect(slotOf(page, 'what-if').locator('.headline')).toContainText('Invesco QQQ Trust');
  await expect(slotOf(page, 'what-if').locator('.sr-only[role="status"]')).toContainText('Invesco QQQ Trust');

  await page.route('**/data/prices/D05.SI.csv', (route) => route.abort());
  await page.getByRole('button', { name: 'DBS', exact: true }).click();
  await expect(slotOf(page, 'what-if').getByRole('alert')).toBeVisible();
  await expect(slotOf(page, 'what-if').locator('.previous-label')).toContainText('Previous result — the update did not work');
  expect(await slotOf(page, 'what-if').locator('.sr-only[role="status"]').evaluate((el) => el.textContent)).toBe('');
  await page.unroute('**/data/prices/D05.SI.csv');
});

test('blocked guidance clears the stale success headline from the announcer', async ({ page, app }) => {
  await app.open('what-if');
  await expect(slotOf(page, 'what-if').locator('.headline')).toBeVisible();
  await expect(slotOf(page, 'what-if').locator('.sr-only[role="status"]')).not.toHaveText('');

  await page.getByLabel('Amount', { exact: true }).fill('0');
  await expect(slotOf(page, 'what-if').locator('.previous-label')).toContainText('Previous result — inputs changed');
  await expect(slotOf(page, 'what-if').locator('.previous-label')).not.toContainText('the update did not work');
  await expect(slotOf(page, 'what-if').locator('.idle')).toContainText('Enter an amount above zero');
  await expect(slotOf(page, 'what-if').locator('.sr-only[role="status"]'))
    .toContainText('Enter an amount above zero');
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

test('import preview Cancel and Confirm restore focus to the status line', async ({ page, app }) => {
  await app.open('portfolio');
  const csv = [
    'date,type,side,symbol,currency,shares,price,fees,cashAmount,amountSgd',
    '2023-03-15,buy,buy,AAPL,USD,10,150,,,',
  ].join('\n');
  const file = { name: 'preview.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) };
  const statusLine = page.locator('[data-view="portfolio"] .status-line');
  async function tabToButton(name) {
    await page.locator('.skip-link').focus();
    for (let presses = 0; presses < 160; presses += 1) {
      await page.keyboard.press('Tab');
      if (await page.getByRole('button', { name }).evaluate((el) => el === document.activeElement).catch(() => false)) return;
    }
    throw new Error(`tabbing never reached ${name}`);
  }

  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.locator('.import-preview')).toBeVisible();
  await tabToButton('Cancel import');
  await page.keyboard.press('Enter');
  await expect(page.locator('.import-preview')).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
  await expect(statusLine).toBeFocused();
  await expect(statusLine).toContainText('Import cancelled. Your list is unchanged.');

  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.locator('.import-preview')).toBeVisible();
  await tabToButton('Import these entries');
  await page.keyboard.press('Enter');
  await expect(page.locator('.import-preview')).toHaveCount(0);
  await expect(page.locator('[data-view="portfolio"] tbody tr[data-id]')).toHaveCount(1);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
  await expect(statusLine).toBeFocused();
});

test('the portfolio status line never shows a literal null', async ({ page, app }) => {
  await app.open('portfolio');
  const csv = [
    'date,type,side,symbol,currency,shares,price,fees,cashAmount,amountSgd',
    '2023-03-15,buy,buy,AAPL,USD,10,150,,,',
  ].join('\n');
  const file = { name: 'preview.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) };
  const statusLine = page.locator('[data-view="portfolio"] .status-line');
  const statusText = () => statusLine.evaluate((el) => el.textContent);

  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.locator('.import-preview')).toBeVisible();
  expect(await statusText()).toBe('Import preview: 1 entry ready. Nothing changes until you confirm.');

  await page.getByRole('button', { name: 'Cancel import' }).click();
  expect(await statusText()).toBe('Import cancelled. Your list is unchanged.');

  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.locator('.import-preview')).toBeVisible();
  await page.getByRole('button', { name: 'Import these entries' }).click();
  await expect(page.locator('[data-view="portfolio"] tbody tr[data-id]')).toHaveCount(1);
  expect(await statusText()).toBe('Imported 1 entry. This replaced your list.Undo');
});

test('blocked what-if guidance is announced by the slot announcer, not itself', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByLabel('Amount', { exact: true }).fill('0');
  const guidance = slotOf(page, 'what-if').locator('.idle');
  await expect(guidance).toContainText('Enter an amount above zero');
  await expect(guidance).not.toHaveAttribute('role', 'status');
  await expect(slotOf(page, 'what-if').locator('.sr-only[role="status"]'))
    .toContainText('Enter an amount above zero');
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
