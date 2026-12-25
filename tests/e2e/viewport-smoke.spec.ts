import { DIST_URL, expect, test } from './fixtures';

test('构建产物在目标视口离线启动且无水平溢出', async ({ page, runtime }, testInfo) => {
  void runtime;
  await page.goto(DIST_URL, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: '实验台', exact: true })).toBeVisible();
  await expect(page.locator('#stage-title')).toHaveText('白色固体为什么少了？');
  const measurements = await page.evaluate(() => ({
    viewport: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth
  }));
  expect(measurements.documentWidth, `${testInfo.project.name} document overflow`).toBeLessThanOrEqual(measurements.viewport);
  expect(measurements.bodyWidth, `${testInfo.project.name} body overflow`).toBeLessThanOrEqual(measurements.viewport);
});
