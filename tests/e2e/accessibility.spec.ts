import { DIST_URL, expect, test } from './fixtures';

test.describe('阶段 8 动态焦点与无障碍回归', () => {
  test.describe.configure({ timeout: 60_000 });

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chrome-1440', '无障碍回归固定使用 1440×940 视口');
    await page.goto(DIST_URL, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
  });

  test('视图切换后焦点落到当前视图标题', async ({ page, runtime }) => {
    void runtime;
    for (const [view, title] of [
      ['lab', '#lab-title'],
      ['library', '#library-title'],
      ['experiments', '#experiments-title'],
      ['equations', '#equations-title'],
    ] as const) {
      await page.locator(`[data-view="${view}"]`).click();
      await expect(page.locator(title)).toBeFocused();
      await expect(page.locator(`[data-view="${view}"]`)).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('section[id$="-view"]:not([hidden])')).toHaveCount(1);
    }
  });

  test('知识库入口跳转后焦点落到实验库标题', async ({ page, runtime }) => {
    void runtime;
    await page.locator('[data-view="library"]').click();
    const link = page.locator('#topics [data-open-experiment]').first();
    await expect(link).toBeVisible();
    await link.click();

    await expect(page.locator('[data-view="experiments"]')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('#experiments-title')).toBeFocused();
  });

  test('实验选择、步骤执行、回看和台面控件保留焦点', async ({ page, runtime }) => {
    void runtime;
    await page.locator('[data-view="experiments"]').click();
    const firstExperiment = page.locator('#experiment-list [data-experiment]').first();
    const experimentId = await firstExperiment.getAttribute('data-experiment');
    expect(experimentId).toBeTruthy();
    await firstExperiment.click();
    await expect(page.locator(`#experiment-list [data-experiment="${experimentId}"]`)).toBeFocused();

    const step = page.locator('#experiment-detail button[data-experiment-step="0"]');
    await step.click();
    await expect(page.locator('#experiment-detail button[data-experiment-step="0"]')).toBeFocused();

    await page.locator('#experiment-detail button[data-experiment-step="0"]').click();
    await expect(page.locator('#experiment-detail button[data-experiment-step="0"]')).toBeFocused();

    const sideB = page.locator('#experiment-detail .experiment-controls button[data-experiment-side="b"]');
    await sideB.click();
    await expect(page.locator('#experiment-detail .experiment-controls button[data-experiment-side="b"]')).toBeFocused();

    const amountMore = page.locator('#experiment-detail .experiment-controls button[data-experiment-amount="more"]');
    await amountMore.click();
    await expect(page.locator('#experiment-detail .experiment-controls button[data-experiment-amount="more"]')).toBeFocused();
    await expect(page.locator('.experiment-live-status')).toHaveAttribute('role', 'status');
    await expect(page.locator('.experiment-live-status')).toHaveAttribute('aria-live', 'polite');
  });

  test('可见控件有名称、ID 唯一，器材拒绝路径保留状态提示', async ({ page, runtime }) => {
    void runtime;
    const audit = await page.evaluate(() => {
      const controls = [...document.querySelectorAll<HTMLElement>('button,a,input,select,textarea,summary')].filter(element => {
        const style = getComputedStyle(element);
        return !element.hidden && !element.closest('[hidden]') && style.display !== 'none' && style.visibility !== 'hidden';
      });
      const missingNames = controls.filter(element => {
        const name = element.getAttribute('aria-label') || element.getAttribute('title') || element.getAttribute('placeholder') || element.textContent?.trim();
        return !name;
      }).map(element => ({ tag: element.tagName, id: element.id, html: element.outerHTML.slice(0, 160) }));
      const ids = [...document.querySelectorAll('[id]')].map(element => element.id);
      const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
      return { missingNames, duplicateIds };
    });
    expect(audit.missingNames).toEqual([]);
    expect(audit.duplicateIds).toEqual([]);

    await page.locator('[data-scenario="free"]').click();
    await page.locator('.apparatus-card[data-apparatus="test-tube"]').click();
    await page.locator('.target[data-side="a"]').click();
    await page.locator('.apparatus-card[data-apparatus="test-tube"]').click();
    await expect(page.locator('#stage-message')).toContainText('暂时没有液体样本');
    await expect(page.locator('#stage-message')).toHaveAttribute('role', 'status');
    await expect(page.locator('#stage-message')).toHaveAttribute('aria-live', 'polite');
  });
});
