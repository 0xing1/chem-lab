import { DIST_URL, expect, test } from './fixtures';

test.describe('阶段 4 实验动作契约', () => {
  test.describe.configure({ timeout: 60_000 });

  test('代表性实验的 13 种动作都生成可见证据状态', async ({ page, runtime }, testInfo) => {
    test.skip(testInfo.project.name !== 'chrome-1440', '实验动作契约固定使用 1440×940 视口');
    void runtime;
    await page.goto(DIST_URL, { waitUntil: 'load' });
    await page.locator('[data-view="experiments"]').click();

    const cases = [
      { id: 'exp-redox', actions: ['prepare', 'add', 'wait', 'conclude'] },
      { id: 'exp-solution', actions: ['prepare', 'measure', 'mix', 'measure'] },
      { id: 'exp-mixture-separation', actions: ['prepare', 'separate', 'observe', 'conclude'] },
      { id: 'exp-colloid', actions: ['prepare', 'observe', 'compare', 'conclude'] },
      { id: 'exp-heat-effect', actions: ['prepare', 'mix', 'heat', 'calculate'] },
      { id: 'exp-primary-cell', actions: ['prepare', 'electro', 'observe', 'conclude'] },
      { id: 'exp-orbitals', actions: ['prepare', 'structure', 'compare', 'conclude'] },
    ] as const;

    for (const item of cases) {
      await page.locator(`#experiment-list [data-experiment="${item.id}"]`).click();
      for (const [index, action] of item.actions.entries()) {
        await page.locator(`#experiment-detail button[data-experiment-step="${index}"]`).click();
        await expect(page.locator('.experiment-scene')).toHaveAttribute('data-action', action);
        await expect(page.locator('.experiment-action-evidence')).toHaveAttribute('data-experiment-evidence', action);
        await expect(page.locator('.experiment-action-evidence')).toContainText('已记录');
      }
      await expect(page.locator('#experiment-detail .experiment-step.is-done')).toHaveCount(4);
    }
  });

  test('回看只改变展示动作证据，不覆盖实时动作状态', async ({ page, runtime }, testInfo) => {
    test.skip(testInfo.project.name !== 'chrome-1440', '实验动作契约固定使用 1440×940 视口');
    void runtime;
    await page.goto(DIST_URL, { waitUntil: 'load' });
    await page.locator('[data-view="experiments"]').click();
    await page.locator('#experiment-list [data-experiment="exp-heat-effect"]').click();

    for (const index of [0, 1, 2, 3]) await page.locator(`#experiment-detail button[data-experiment-step="${index}"]`).click();
    await expect(page.locator('.experiment-scene')).toHaveAttribute('data-action', 'calculate');
    await page.locator('#experiment-detail button[data-experiment-step="1"]').click();
    await expect(page.locator('.experiment-action-evidence')).toHaveAttribute('data-experiment-evidence', 'mix');
    await expect(page.locator('.experiment-action-evidence')).toContainText('回看证据');
    await page.locator('#experiment-detail .experiment-controls button[data-experiment-side="a"]').click();
    await expect(page.locator('.experiment-scene')).toHaveAttribute('data-action', 'calculate');
    await expect(page.locator('.experiment-action-evidence')).toHaveAttribute('data-experiment-evidence', 'calculate');
  });
});
