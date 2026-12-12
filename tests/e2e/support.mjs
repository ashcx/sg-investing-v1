import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test as base, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { parseMarket, replay, simulate } from '../../frontend/engine/index.js';

const DATASET = join(import.meta.dirname, '..', 'fixtures', 'dataset');
export const SCREENSHOTS = join(import.meta.dirname, '..', '..', 'test-results', 'screenshots');

const read = (...parts) => readFileSync(join(DATASET, ...parts), 'utf8');
const textsIn = (dir, ext) => Object.fromEntries(
  readdirSync(join(DATASET, dir)).map((file) => [file.slice(0, -ext.length), read(dir, file)]),
);

export const universe = JSON.parse(read('universe.json'));
export const status = JSON.parse(read('status.json'));

const parsed = parseMarket({
  universe,
  prices: textsIn('prices', '.csv'),
  events: textsIn('events', '.csv'),
  fx: textsIn('fx', '.csv'),
});
if (!parsed.ok) throw new Error(`fixture dataset does not parse: ${parsed.message}`);
const { market } = parsed;

/** The engine's own answer for a plan, computed in Node from the same files the page loads. */
export function enginePlan(plan, { reinvestDividends = true } = {}) {
  const result = simulate(market, plan, { reinvestDividends, applyWithholding: true });
  if (!result.ok) throw new Error(`engine refused the plan: ${result.code}`);
  return result;
}

export function engineLedger(trades) {
  const result = replay(market, trades, {
    end: status.last_price_date,
    reinvestDividends: false,
    applyWithholding: true,
  });
  if (!result.ok) throw new Error(`engine refused the ledger: ${result.code}`);
  return result;
}

export const LATEST = status.last_price_date;

export const sgd = (value) => `S$${Number(Number(value).toFixed(0)).toLocaleString('en-US')}`;
export const signedSgd = (value) => (Number(value) < 0 ? `−${sgd(Math.abs(value))}` : `+${sgd(value)}`);
export const pct = (ratio) => {
  const text = (Number(ratio) * 100).toFixed(1);
  return Number(text) < 0 ? `−${text.slice(1)}%` : `${text}%`;
};
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthLabel = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
export const longDate = (iso) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

export const VIEWS = ['what-if', 'compare', 'portfolio', 'about'];
export const WIDTHS = { phone320: 320, phone390: 390, tablet: 768, desktop: 1280, wide: 1440 };

/**
 * `test` with a page that records every console error and page error. Any record left over at the end
 * fails the test, except messages a test explicitly allows with `issues.allow(pattern)`.
 */
export const test = base.extend({
  issues: async ({ page }, use) => {
    const seen = [];
    const allowed = [];
    page.on('console', (message) => {
      if (message.type() === 'error') seen.push(`console: ${message.text()}`);
    });
    page.on('pageerror', (error) => seen.push(`pageerror: ${error.message}`));
    await use({ allow: (pattern) => allowed.push(pattern), seen });
    const unexpected = seen.filter((line) => !allowed.some((pattern) => pattern.test(line)));
    expect(unexpected, 'console and page errors').toEqual([]);
  },
  app: async ({ page, issues }, use) => {
    void issues;
    await use({
      open: async (view = 'what-if') => {
        await page.goto(`#${view}`);
        await expect(page.locator('#freshness')).toContainText('Prices up to');
        await expect(page.locator(`[data-view="${view}"]`)).toBeVisible();
      },
    });
  },
});

export { expect };

export async function expectNoOverflow(page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, 'page scrolls sideways').toBeLessThanOrEqual(clientWidth);
}

export async function expectNoSeriousViolations(page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

/** Put a view into its `empty` (nothing to show yet) or `result` state. */
export async function showState(page, app, view, state) {
  await page.reload();
  await app.open(view);
  const slot = page.locator(`[data-view="${view}"] .slot`);
  if (state === 'result') {
    if (view === 'portfolio') await page.getByRole('button', { name: 'Try a sample portfolio' }).click();
    if (view !== 'about') await expect(slot.locator('.result')).toBeVisible();
    return;
  }
  if (view === 'what-if') await page.getByLabel('Amount', { exact: true }).fill('0');
  if (view === 'compare') {
    await page.getByRole('button', { name: 'Remove World' }).click();
    await page.getByRole('button', { name: 'Remove S&P 500' }).click();
  }
  if (view !== 'about') await expect(slot.locator('.empty-state, .idle').first()).toBeVisible();
}

export async function seedLegacyLedger(page, record) {
  await page.evaluate(async (seeded) => {
    const openDb = () => new Promise((resolve, reject) => {
      const request = indexedDB.open('sg-invest-cache', 2);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('ledger')) request.result.createObjectStore('ledger');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('ledger', 'readwrite');
      transaction.objectStore('ledger').put(seeded, 'current');
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  }, record);
}

export async function readLegacyLedger(page) {
  return page.evaluate(async () => new Promise((resolve, reject) => {
    const request = indexedDB.open('sg-invest-cache');
    request.onsuccess = () => {
      const db = request.result;
      const get = db.transaction('ledger', 'readonly').objectStore('ledger').get('current');
      get.onsuccess = () => { db.close(); resolve(get.result); };
      get.onerror = () => reject(get.error);
    };
    request.onerror = () => reject(request.error);
  }));
}
