import { expect, test } from './support.mjs';

test('the worth figure is the largest text and the announcer reads subject, value, date', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByRole('button', { name: 'Nasdaq 100' }).click();
  await expect(page.locator('[data-view="what-if"] .headline')).toBeVisible();

  const measured = await page.evaluate(() => {
    const view = document.querySelector('[data-view="what-if"]');
    const size = (sel) => Number.parseFloat(getComputedStyle(view.querySelector(sel)).fontSize);
    const headings = [...view.querySelectorAll('h1, h2')].map((el) => ({
      text: el.textContent.trim().slice(0, 30),
      size: Number.parseFloat(getComputedStyle(el).fontSize),
    }));
    const announcer = view.querySelector('.slot .sr-only')?.textContent.replace(/\s+/g, ' ').trim() ?? '';
    return {
      value: size('.hl-value'),
      subject: size('.hl-subject'),
      gain: size('.gain-line'),
      headings,
      announcer,
      headline: view.querySelector('.headline')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
    };
  });
  expect(measured.value).toBeGreaterThan(measured.subject);
  expect(measured.subject).toBeGreaterThan(measured.gain);
  for (const heading of measured.headings) {
    if (heading.text.startsWith('S$') || heading.text.includes('put into')) continue;
    expect(measured.value, `value larger than heading "${heading.text}"`).toBeGreaterThan(heading.size);
  }
  expect(measured.announcer).toBe(measured.headline);
  const subjectAt = measured.announcer.indexOf('put into');
  const valueAt = measured.announcer.indexOf('S$', subjectAt);
  const dateAt = measured.announcer.indexOf(' on ', valueAt);
  expect(subjectAt).toBeGreaterThan(-1);
  expect(valueAt).toBeGreaterThan(subjectAt);
  expect(dateAt).toBeGreaterThan(valueAt);
});

test('the virgin preset is labelled an example until a field changes', async ({ page, app }) => {
  await app.open('what-if');
  await expect(page.getByText('Example — change any field to see your own figures.')).toBeVisible();
  await page.getByLabel('Amount', { exact: true }).fill('2500');
  await expect(page.getByText('Example — change any field to see your own figures.')).toHaveCount(0);
});

test('a stale previous result is dimmed and inert', async ({ page, app }) => {
  await app.open('what-if');
  await expect(page.locator('[data-view="what-if"] .headline')).toBeVisible();
  await page.getByLabel('Amount', { exact: true }).fill('0');
  await expect(page.locator('[data-view="what-if"] .slot')).toContainText('Previous result');
  const measured = await page.evaluate(() => {
    const node = document.querySelector('[data-view="what-if"] .previous-result > .result');
    return { opacity: node ? getComputedStyle(node).opacity : null, inert: node?.inert ?? null };
  });
  expect(Number(measured.opacity)).toBeLessThan(1);
  expect(measured.inert).toBe(true);
});

test('chart height scales with width and ticks include both endpoints without overlap', async ({ page, app }) => {
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await app.open('what-if');
    await expect(page.locator('[data-view="what-if"] .headline')).toBeVisible();
    await expect(page.locator('[data-view="what-if"] .chart-svg').first()).toBeVisible();
    const measured = await page.evaluate(() => {
      const svg = document.querySelector('[data-view="what-if"] .chart-svg');
      const box = svg.getBoundingClientRect();
      const labels = [...document.querySelectorAll('[data-view="what-if"] .chart-svg .axis')]
        .filter((el) => /^\d{4}$/.test(el.textContent.trim()) || /^[A-Z][a-z]{2} \d{2}$/.test(el.textContent.trim()))
        .map((el) => el.getBoundingClientRect());
      return {
        ratio: box.height / box.width,
        count: labels.length,
        minGap: labels.length > 1
          ? Math.min(...labels.slice(1).map((b, i) => b.left - labels[i].right))
          : -1,
      };
    });
    expect(measured.ratio, `aspect at ${width}px`).toBeGreaterThan(0.3);
    expect(measured.ratio, `aspect at ${width}px`).toBeLessThan(0.75);
    expect(measured.count, `tick count at ${width}px`).toBeGreaterThanOrEqual(4);
    expect(measured.minGap, `tick overlap at ${width}px`).toBeGreaterThanOrEqual(0);
  }
});

test('the example label stays dismissed after leaving and returning', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByLabel('Amount', { exact: true }).fill('2500');
  await expect(page.getByText('Example — change any field to see your own figures.')).toHaveCount(0);
  await app.open('about');
  await app.open('what-if');
  await expect(page.locator('[data-view="what-if"] .headline')).toContainText('S$2,500');
  await expect(page.getByText('Example — change any field to see your own figures.')).toHaveCount(0);
});

test('activating a result button that goes stale lands focus on the previous label, not the body', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByRole('button', { name: 'World' }).click();
  const action = page.locator('.notes').getByRole('button', { name: /Use .* as the start/ });
  await expect(action).toBeVisible();
  await action.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-view="what-if"] .slot')).not.toContainText('Previous result');
  const active = await page.evaluate(() => document.activeElement?.className ?? document.activeElement?.tagName);
  expect(active).toContain('sr-only');
});

test('short-range chart ticks never repeat a label', async ({ page, app }) => {
  await app.open('what-if');
  await page.getByLabel('From year').selectOption('2024');
  await page.getByLabel('From month').selectOption('01');
  await page.getByLabel('To year').selectOption('2024');
  await page.getByLabel('To month').selectOption('03');
  await expect(page.locator('[data-view="what-if"] .headline')).toBeVisible();
  const labels = await page.evaluate(() => [...document.querySelectorAll('[data-view="what-if"] .chart-svg .axis')]
    .map((el) => el.textContent.trim())
    .filter((text) => /^\d{4}$/.test(text) || /^[A-Z][a-z]{2} \d{2}$/.test(text) || /^\d{1,2} [A-Z][a-z]{2}$/.test(text)));
  expect(new Set(labels).size).toBe(labels.length);
});

test('an extreme amount still fits a 320px phone', async ({ page, app }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await app.open('what-if');
  await page.getByLabel('Amount', { exact: true }).fill('10000000000');
  await expect(page.locator('[data-view="what-if"] .headline')).toContainText('S$10,000,000,000');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('the phone header stays compact at 320px', async ({ page, app }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await app.open('what-if');
  const height = await page.evaluate(() => document.querySelector('.site-header').getBoundingClientRect().height);
  // Sprint 26 raised every target to 44px (44 brand + two 44px tab rows), so the Sprint 25
  // 125px band cannot hold at 320px; 140px keeps the header compact against the 173px original.
  expect(height).toBeLessThanOrEqual(140);
});
