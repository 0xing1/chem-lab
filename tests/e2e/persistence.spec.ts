import { DIST_URL, expect, test } from './fixtures';
import { PERSISTENCE_KEY } from '../../src/domain/persistence';

test.describe('阶段 3 本地会话恢复', () => {
  test.describe.configure({ timeout: 60_000 });

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chrome-1440', '会话恢复固定使用 1440×940 视口');
    await page.goto(DIST_URL, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
  });

  test('刷新后恢复主实验台的场景、记录和撤回栈', async ({ page }) => {
    await page.locator('[data-scenario="free"]').click();
    await page.locator('[data-reagent="water"]').click();
    await page.locator('#add').click();
    await expect(page.locator('#add')).toBeEnabled({ timeout: 10_000 });
    const title = await page.locator('#stage-title').innerText();
    const visual = await page.locator('#visual-a').innerText();
    const recordCount = await page.locator('#records .record').count();

    await page.reload({ waitUntil: 'load' });

    await expect(page.locator('#stage-title')).toHaveText(title);
    await expect(page.locator('#visual-a')).toHaveText(visual);
    await expect(page.locator('#records .record')).toHaveCount(recordCount);
    await expect(page.locator('#undo')).toBeEnabled();
    await expect(page.locator('#session-status')).toContainText('已恢复');
  });

  test('刷新后恢复器材状态和器材日志', async ({ page }) => {
    await page.locator('[data-scenario="free"]').click();
    await page.locator('.apparatus-card[data-apparatus="lamp"]').click();
    await page.locator('.target[data-side="a"]').click();
    await page.locator('.apparatus-card[data-apparatus="lamp"]').click();
    await expect(page.locator('.lamp-instance')).toHaveClass(/is-lit/);
    const logCount = await page.locator('#records .apparatus-record').count();

    await page.reload({ waitUntil: 'load' });

    await expect(page.locator('.lamp-instance')).toHaveClass(/is-lit/);
    await expect(page.locator('#records .apparatus-record')).toHaveCount(logCount);
    await expect(page.locator('#session-status')).toContainText('已恢复');
  });

  test('刷新后恢复实验库步骤和杯内状态', async ({ page }) => {
    await page.locator('[data-view="experiments"]').click();
    await page.locator('#experiment-list [data-experiment="exp-ion-reaction"]').click();
    await page.locator('#experiment-detail button[data-experiment-step="0"]').click();
    await page.locator('#experiment-detail button[data-experiment-step="1"]').click();
    await page.locator('#experiment-detail button[data-experiment-step="2"]').click();
    const doneSteps = await page.locator('#experiment-detail .experiment-step.is-done').count();
    const observation = await page.locator('.experiment-vessel-observation').first().innerText();
    const evidence = await page.locator('.experiment-action-evidence').innerText();

    await page.reload({ waitUntil: 'load' });

    await expect(page.locator('[data-view="experiments"]')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('#experiment-detail .experiment-step.is-done')).toHaveCount(doneSteps);
    await expect(page.locator('.experiment-vessel-observation').first()).toHaveText(observation);
    await expect(page.locator('.experiment-action-evidence')).toHaveText(evidence);
    await expect(page.locator('.experiment-action-evidence')).toHaveAttribute('data-experiment-evidence', 'wait');
  });

  test('损坏快照回退默认状态，清除按钮只清理本应用会话', async ({ page }) => {
    await page.evaluate(key => localStorage.setItem(key, '{bad json'), PERSISTENCE_KEY);
    await page.reload({ waitUntil: 'load' });
    await expect(page.locator('#stage-title')).toHaveText('白色固体为什么少了？');
    await expect(page.locator('#session-status')).toContainText('无效');

    await page.locator('[data-scenario="free"]').click();
    await page.locator('[data-reagent="water"]').click();
    await page.locator('#add').click();
    await expect(page.locator('#add')).toBeEnabled({ timeout: 10_000 });
    await page.locator('#clear-session').click();
    await expect(page.locator('#stage-title')).toHaveText('白色固体为什么少了？');
    await expect(page.locator('#undo')).toBeDisabled();
    await expect(page.locator('#session-status')).toContainText('已清除');
  });

  test('损坏器材状态回退默认实验台', async ({ page }) => {
    await page.locator('[data-scenario="free"]').click();
    await page.locator('.apparatus-card[data-apparatus="tube"]').click();
    await page.locator('.target[data-side="a"]').click();
    await page.evaluate(key => {
      const raw = localStorage.getItem(key);
      if (!raw) throw new Error('missing session snapshot');
      const snapshot = JSON.parse(raw);
      snapshot.lab.apparatus.tube.connected = true;
      snapshot.lab.apparatus.tube.to = snapshot.lab.apparatus.tube.from;
      localStorage.setItem(key, JSON.stringify(snapshot));
    }, PERSISTENCE_KEY);

    await page.reload({ waitUntil: 'load' });

    await expect(page.locator('#stage-title')).toHaveText('白色固体为什么少了？');
    await expect(page.locator('.apparatus-instance')).toHaveCount(0);
    await expect(page.locator('#session-status')).toContainText('无效');
  });
});
