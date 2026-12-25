import type { Page } from '@playwright/test';
import { DIST_URL, expect, test } from './fixtures';

test.use({
  viewport: { width: 768, height: 844 },
  launchOptions: {
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--enable-gpu', '--use-angle=d3d11'],
  },
});

const operations: Array<[string, (page: Page) => Promise<unknown>]> = [
  ['自由器材', (page) => page.locator('.run-operation').click()],
  ['自由取料', async (page) => {
    await page.getByLabel('自由投料物质').selectOption('copper');
    await page.locator('.run-free-addition').click();
  }],
  ['分步实验', async (page) => {
    await page.getByLabel('选择实验场景').selectOption('copper-concentrated-nitric');
    await page.locator('.run-reaction').click();
  }],
];

for (const [label, start] of operations) {
  test('768 视口执行' + label + '时能看到整个实验画布', async ({ page, runtime }) => {
    void runtime;
    await page.goto(DIST_URL, { waitUntil: 'networkidle' });
    await start(page);
    await expect(page.locator('.lab-canvas')).toBeInViewport({ ratio: 0.98 });
    await expect(page.locator('.operation-overlay')).toBeVisible();
    await expect(page.locator('.operation-overlay')).toHaveCount(0, { timeout: 15_000 });
  });
}
