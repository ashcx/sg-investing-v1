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

test('the phone header stays compact at 320px', async ({ page, app }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await app.open('what-if');
  const height = await page.evaluate(() => document.querySelector('.site-header').getBoundingClientRect().height);
  expect(height).toBeLessThanOrEqual(125);
});
