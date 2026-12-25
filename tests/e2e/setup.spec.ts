import { expect, test } from './fixtures';

test('opens a blank page in the configured local browser', async ({ page, runtime }) => {
  void runtime;
  await page.goto('about:blank');
  await expect(page).toHaveURL('about:blank');
});

test('runs in one of the five planned viewport projects', async ({ page, runtime }, testInfo) => {
  void runtime;
  await page.goto('about:blank');
  expect(['chrome-360', 'chrome-390', 'chrome-768', 'chrome-1024', 'chrome-1440']).toContain(testInfo.project.name);
  expect(page.viewportSize()?.width).toBeGreaterThan(0);
});
