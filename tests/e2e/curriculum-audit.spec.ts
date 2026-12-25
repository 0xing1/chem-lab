import { DIST_URL, expect, test } from './fixtures';

test.describe('阶段 6 教材映射审计', () => {
  test.describe.configure({ timeout: 30_000 });

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chrome-1440', '教材映射回归固定使用 1440×940 视口');
    await page.goto(DIST_URL, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await page.locator('[data-view="library"]').click();
  });

  test('盐类水解不显示泛化 pH 实验入口', async ({ page, runtime }) => {
    void runtime;

    await page.locator('#topic-search').fill('盐类水解');
    const topic = page.locator('#topic-salt-hydrolysis');
    await expect(topic).toBeVisible();
    await expect(topic.locator('[data-open-experiment="exp-ph"]')).toHaveCount(0);
  });

  test('现有知识点入口目标都具有明确目标 ID', async ({ page, runtime }) => {
    void runtime;

    const links = await page.locator('#topics .topic-link').evaluateAll((elements) => elements.map((element) => ({
      launch: element.getAttribute('data-launch'),
      experiment: element.getAttribute('data-open-experiment'),
    })));
    expect(links.length).toBeGreaterThan(0);
    expect(links.every((link) => Boolean(link.launch || link.experiment))).toBe(true);
    expect(links.some((link) => link.launch === 'missing-scenario' || link.experiment === 'missing-experiment')).toBe(false);
  });
});
