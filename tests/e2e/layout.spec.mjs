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
  }
}

test('long investment names and the open help text still fit on a phone', async ({ page, app }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await app.open('compare');
  for (const name of ['Singapore STI', 'Nasdaq 100']) await page.getByRole('button', { name: `+ ${name}` }).click();
  await page.getByText('How do you invest?').scrollIntoViewIfNeeded();
  await expectNoOverflow(page);
});
