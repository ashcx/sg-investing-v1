import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { SCREENSHOTS, VIEWS, WIDTHS, expect, expectNoOverflow, showState, test } from './support.mjs';

mkdirSync(SCREENSHOTS, { recursive: true });

for (const [device, width] of Object.entries(WIDTHS)) {
  for (const view of VIEWS) {
    test(`${view} fits a ${width}px screen with and without a result`, async ({ page, app }) => {
      await page.setViewportSize({ width, height: 900 });

      await showState(page, app, view, 'empty');
      await expectNoOverflow(page);

      await showState(page, app, view, 'result');
      await expectNoOverflow(page);
      await expect(page.locator('main')).toBeVisible();
      await page.screenshot({ path: join(SCREENSHOTS, `${view}-${device}-${width}.png`), fullPage: true });
    });

    test(`${view} fits a ${width}px screen at 200% zoom with and without a result`, async ({ page, app }) => {
      const zoomedWidth = Math.round(width / 2);
      await page.setViewportSize({ width: zoomedWidth, height: 900 });

      await showState(page, app, view, 'empty');
      await expectNoOverflow(page);

      await showState(page, app, view, 'result');
      await expectNoOverflow(page);
      await expect(page.locator('main')).toBeVisible();
    });
  }
}

test('result tables scroll inside a labelled region instead of pushing the page sideways', async ({ page, app }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await app.open('compare');
  const wrap = page.getByRole('region', { name: 'Comparison results table' });
  await expect(wrap).toBeVisible();
  await expect(wrap).toHaveAttribute('tabindex', '0');
  await expectNoOverflow(page);

  await app.open('portfolio');
  await page.getByRole('button', { name: 'Try a sample portfolio' }).click();
  await expect(page.getByRole('region', { name: 'Your holdings table' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Your entries table' })).toBeVisible();
  await expectNoOverflow(page);
});

test('long investment names and the open help text still fit on a phone', async ({ page, app }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await app.open('compare');
  for (const name of ['Singapore STI', 'Nasdaq 100']) await page.getByRole('button', { name: `+ ${name}` }).click();
  await page.getByText('How do you invest?').scrollIntoViewIfNeeded();
  await expectNoOverflow(page);
});
