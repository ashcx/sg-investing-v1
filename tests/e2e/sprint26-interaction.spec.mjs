import { expect, test } from './support.mjs';

const combo = (page) => page.getByRole('combobox', { name: 'Search for an investment' });
const headline = (page) => page.locator('[data-view="what-if"] .headline');

test('typed exact text commits on blur: symbol, lowercase, full name and popular label', async ({ page, app }) => {
  await app.open('what-if');
  const box = combo(page);
  for (const [typed, expected, boxValue] of [
    ['DBS', 'DBS Group Holdings Ltd', 'DBS'],
    ['dbs', 'DBS Group Holdings Ltd', 'DBS'],
    ['DBS Group Holdings Ltd', 'DBS Group Holdings Ltd', 'DBS'],
    ['Nasdaq 100', 'Invesco QQQ Trust', 'Nasdaq 100'],
  ]) {
    await box.fill(typed);
    await page.keyboard.press('Tab');
    await expect(headline(page)).toContainText(expected);
    await expect(box).toHaveValue(boxValue);
  }
});

test('non-matching typed text reverts on blur with an announcement; Enter with no highlight commits nothing', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  await expect(headline(page)).toContainText('Invesco QQQ Trust');
  const box = combo(page);
  await box.fill('DBS');
  await page.keyboard.press('Enter');
  await expect(headline(page)).toContainText('Invesco QQQ Trust');
  await page.keyboard.press('Tab');
  await expect(headline(page)).toContainText('DBS Group Holdings Ltd');
  await box.fill('zzzzqq');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(box).toHaveValue('DBS');
  await expect(page.locator('[data-view="what-if"] .combo [role="status"]'))
    .toContainText("Pick 'zzzzqq' from the list");
});

test('focus on the data-table toggle survives a recalculation as the equivalent toggle', async ({ page, app }) => {
  await app.open('what-if');
  await expect(headline(page)).toBeVisible();
  await page.getByRole('button', { name: 'Show data table' }).focus();
  await page.evaluate(() => {
    const input = document.querySelector('[data-view="what-if"] #plan-amount, [data-view="what-if"] input[inputmode="decimal"]');
    input.value = '2500';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(headline(page)).toContainText('S$2,500');
  await expect.poll(() => page.evaluate(() => document.activeElement?.textContent?.trim())).toBe('Show data table');
});

test('portfolio delete moves focus to the status line, never the body', async ({ page, app }) => {
  await app.open('portfolio');
  await page.getByRole('button', { name: 'Try a sample portfolio' }).click();
  const del = page.getByRole('button', { name: /^Delete / }).first();
  await del.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => document.activeElement?.className ?? '')).toContain('status-line');
});

test('amount and starting-amount errors are associated on input without a mode switch', async ({ page, app }) => {
  await app.open('what-if');
  const amount = page.getByLabel('Amount', { exact: true });
  await amount.fill('0');
  await expect(amount).toHaveAttribute('aria-invalid', 'true');
  const describedBy = await amount.getAttribute('aria-describedby');
  await expect(page.locator(`#${describedBy}`)).toContainText('Enter an amount above zero');
  await amount.fill('2500');
  await expect(amount).not.toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('radio', { name: 'Every month' }).check();
  const start = page.getByLabel('Starting amount (optional)');
  await start.fill('abc');
  await expect(start).toHaveAttribute('aria-invalid', 'true');
});

test('portfolio empty submit focuses the first invalid field and marks it invalid', async ({ page, app }) => {
  await app.open('portfolio');
  await page.getByRole('button', { name: 'Add purchase' }).click();
  const box = page.getByRole('combobox', { name: 'Investment' });
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('role'))).toBe('combobox');
  const describedBy = await box.getAttribute('aria-describedby');
  expect(describedBy).toBeTruthy();
  await expect(page.locator(`#${describedBy}`)).not.toHaveText('');
});

test('one amount edit fires one headline announcement; guidance changes announce once', async ({ page, app }) => {
  await app.open('what-if');
  await expect(headline(page)).toBeVisible();
  await page.evaluate(() => {
    window.__ann = [];
    const announcer = document.querySelector('[data-view="what-if"] .slot .sr-only[role="status"]');
    new MutationObserver(() => {
      const text = announcer.textContent.replace(/\s+/g, ' ').trim();
      if (text && window.__ann.at(-1) !== text) window.__ann.push(text);
    }).observe(announcer, { childList: true, characterData: true, subtree: true });
  });
  await page.getByLabel('Amount', { exact: true }).fill('2500');
  await expect(headline(page)).toContainText('S$2,500');
  const announced = await page.evaluate(() => window.__ann);
  expect(announced).toHaveLength(1);
  expect(announced[0]).toContain('S$2,500');
  await page.getByLabel('Amount', { exact: true }).fill('');
  await expect(page.locator('[data-view="what-if"] .slot .sr-only[role="status"]'))
    .toContainText('Enter an amount above zero');
  const after = await page.evaluate(() => window.__ann);
  expect(after.filter((text) => text.includes('Enter an amount'))).toHaveLength(1);
});

test('combobox status settles once and the preview is not a live region', async ({ page, app }) => {
  await app.open('what-if');
  const box = combo(page);
  await box.click();
  await page.evaluate(() => {
    window.__status = [];
    const comboRoot = document.querySelector('[data-view="what-if"] .combo');
    const status = comboRoot.querySelector('[role="status"]');
    new MutationObserver(() => {
      const text = status.textContent.trim();
      if (text && window.__status.at(-1) !== text) window.__status.push(text);
    }).observe(status, { childList: true, characterData: true, subtree: true });
  });
  await box.pressSequentially('dbs', { delay: 40 });
  await page.waitForTimeout(600);
  const seen = await page.evaluate(() => window.__status);
  expect(seen.length).toBeLessThanOrEqual(2);
  await expect(page.locator('[data-view="what-if"] .combo-preview')).not.toHaveAttribute('aria-live', /./);
});

test('date fields are one Tab stop, render dd/mm/yyyy, state the resolved day, and announce clamps', async ({ page, app }) => {
  await app.open('what-if');
  const tabs = await page.evaluate(() => {
    const pick = (label) => document.querySelectorAll(`[aria-label^="${label}"]`);
    const group = [...document.querySelectorAll('[role="group"]')]
      .find((el) => el.querySelector('select'));
    void pick;
    const month = group.querySelector('select');
    const [yearSel, exact] = [...group.querySelectorAll('select, input')].slice(1);
    return { monthTab: month.tabIndex, yearTab: yearSel.tabIndex, exactTab: exact.tabIndex, exactValue: exact.value };
  });
  expect(tabs.monthTab).toBe(0);
  expect(tabs.yearTab).toBe(-1);
  expect(tabs.exactTab).toBe(-1);
  expect(tabs.exactValue).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  await page.getByLabel('From year').selectOption('2020');
  await page.getByLabel('From month').selectOption('06');
  await expect(page.locator('[data-view="what-if"] .month-picker', { hasText: 'From 1 Jun 2020' })).toBeVisible();
  await page.getByLabel('To exact date').fill('01/01/2099');
  await page.getByLabel('To exact date').press('Tab');
  await expect(page.locator('[data-view="what-if"] .exact-date-error', { hasText: 'latest prices' })).toBeVisible();
  const repair = page.locator('[data-view="what-if"] .clamp-repair:visible');
  await expect(repair).toBeVisible();
  await repair.click();
  await expect(page.locator('[data-view="what-if"] .exact-date-error:visible')).toHaveCount(0);
});

test('clicking a chip after typing an exact name picks the chip, not the typed text', async ({ page, app }) => {
  await app.open('what-if');
  const box = combo(page);
  await box.fill('DBS');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  await expect(headline(page)).toContainText('Invesco QQQ Trust');
  await expect(box).toHaveValue('Nasdaq 100');
});

test('Escape cancels the combobox edit and no stale status follows', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  const box = combo(page);
  await box.fill('dbs');
  await page.keyboard.press('Escape');
  await expect(box).toHaveValue('Nasdaq 100');
  await page.waitForTimeout(450);
  await expect(page.locator('[data-view="what-if"] .combo [role="status"]')).not.toContainText('result');
});

test('chart stage focus survives an amount edit', async ({ page, app }) => {
  await app.open('what-if');
  await expect(headline(page)).toBeVisible();
  await page.locator('[data-view="what-if"] .chart-stage').focus();
  await page.evaluate(() => {
    const input = document.querySelector('[data-view="what-if"] input[inputmode="decimal"]');
    input.value = '7777';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(headline(page)).toContainText('S$7,777');
  await expect.poll(() => page.evaluate(() => document.activeElement?.className ?? '')).toContain('chart-stage');
});

test('clicking a compare quick chip after typing adds only the chip', async ({ page, app }) => {
  await app.open('compare');
  await page.getByRole('combobox', { name: 'Add an investment' }).fill('DBS');
  await page.getByRole('button', { name: '+ Singapore STI' }).click();
  await expect(page.locator('[data-view="compare"] .picked')).toContainText('Singapore STI');
  await expect(page.locator('[data-view="compare"] .picked')).not.toContainText('DBS');
  await page.waitForTimeout(400);
  await expect(page.locator('[data-view="compare"] .picked')).not.toContainText('DBS');
});

test('editing an entry after a failed submit clears stale invalid marks', async ({ page, app }) => {
  await app.open('portfolio');
  await page.getByRole('button', { name: 'Try a sample portfolio' }).click();
  await page.getByRole('button', { name: 'Add purchase' }).click();
  await expect(page.getByRole('combobox', { name: 'Investment' })).toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('button', { name: /^Edit / }).first().click();
  await expect(page.getByRole('combobox', { name: 'Investment' })).not.toHaveAttribute('aria-invalid', 'true');
});

test('every visible interactive element at 390px is at least 44px, checkbox input at least 24px', async ({ page, app }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const violationsFor = async (view) => page.evaluate((viewName) => {
    const root = document.querySelector(`[data-view="${viewName}"]`);
    const scope = viewName === 'what-if' ? document : root;
    const els = [...scope.querySelectorAll('button, a[href], input, select, summary')]
      .filter((el) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0
        && !el.closest('[hidden]') && getComputedStyle(el).visibility !== 'hidden');
    return els.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        what: `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || el.id || '').trim().slice(0, 30)}"`,
        w: Math.round(r.width), h: Math.round(r.height), type: el.type || '',
      };
    }).filter((item) => (item.type === 'checkbox' ? item.w < 24 || item.h < 24 : item.w < 44 || item.h < 44));
  }, view);
  for (const view of ['what-if', 'compare']) {
    await app.open(view);
    await expect(page.locator(`[data-view="${view}"] .headline`)).toBeVisible();
    const how = page.locator(`[data-view="${view}"] .how summary`).first();
    if (await how.count()) await how.click();
    expect(await violationsFor(view), `${view} targets`).toEqual([]);
  }
  await app.open('portfolio');
  await page.getByRole('button', { name: 'Try a sample portfolio' }).click();
  await expect(page.locator('[data-view="portfolio"] .headline')).toBeVisible();
  expect(await violationsFor('portfolio'), 'portfolio targets').toEqual([]);
});
