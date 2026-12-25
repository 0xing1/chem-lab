import { DIST_URL, expect, test } from './fixtures';

test.describe('阶段 5 器材状态契约', () => {
  test.describe.configure({ timeout: 60_000 });

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chrome-1440', '器材状态回归固定使用 1440×940 视口');
    await page.goto(DIST_URL, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await page.locator('[data-scenario="free"]').click();
  });

  test('五件器材的有效路径、拒绝路径和撤回状态一致', async ({ page, runtime }) => {
    void runtime;

    await page.locator('#apparatus-dock [data-apparatus="test-tube"]').click();
    await page.locator('[data-side="a"]').click();
    await page.locator('#apparatus-dock [data-apparatus="test-tube"]').click();
    await expect(page.locator('#stage-message')).toContainText('暂时没有液体样本');
    await page.locator('[data-reagent="water"]').click();
    await page.locator('#add').click();
    await expect(page.locator('#add')).toBeEnabled({ timeout: 10_000 });
    await page.locator('#apparatus-dock [data-apparatus="test-tube"]').click();
    await expect(page.locator('.test-tube-instance .apparatus-instance-label')).toHaveText('已取样');
    await page.locator('#undo').click();
    await expect(page.locator('.test-tube-instance .apparatus-instance-label')).toHaveText('取样');
    await page.locator('#reset').click();

    await page.locator('[data-reagent="water"]').click();
    await page.locator('#add').click();
    await expect(page.locator('#add')).toBeEnabled({ timeout: 10_000 });
    await page.locator('#apparatus-dock [data-apparatus="burette"]').click();
    await page.locator('[data-side="a"]').click();
    await page.locator('#apparatus-dock [data-apparatus="burette"]').click();
    await expect(page.locator('#add')).toBeEnabled({ timeout: 10_000 });
    await expect(page.locator('.burette-instance .apparatus-instance-label')).toHaveText('滴加 1 次');
    await expect(page.locator('#records .apparatus-record').first()).toContainText('滴定管向 A 杯滴加');
    await page.locator('[data-reagent="iron"]').click();
    await page.locator('#apparatus-dock [data-apparatus="burette"]').click();
    await expect(page.locator('#stage-message')).toContainText('只接收溶液试剂');
    await page.locator('#undo').click();
    await expect(page.locator('.burette-instance .apparatus-instance-label')).toHaveText('滴加 0 次');
    await page.locator('#reset').click();

    await page.locator('#apparatus-dock [data-apparatus="lamp"]').click();
    await page.locator('[data-side="a"]').click();
    await page.locator('#apparatus-dock [data-apparatus="lamp"]').click();
    await expect(page.locator('.lamp-instance')).toHaveClass(/is-lit/);
    await page.locator('#undo').click();
    await expect(page.locator('.lamp-instance')).not.toHaveClass(/is-lit/);
    await page.locator('#reset').click();

    await page.locator('#apparatus-dock [data-apparatus="tube"]').click();
    await page.locator('[data-side="a"]').click();
    await page.locator('.tube-loose-instance').dispatchEvent('click');
    await expect(page.locator('#stage-message')).toContainText('还没有连接两只杯');
    await page.locator('#apparatus-dock [data-apparatus="tube"]').click();
    await page.locator('[data-side="b"]').click();
    await page.locator('#apparatus-dock [data-apparatus="tube"]').click();
    await expect(page.locator('.tube-bridge')).toBeVisible();
    await expect(page.locator('.tube-bridge')).toHaveClass(/is-flowing/);
    await page.locator('#undo').click();
    await expect(page.locator('.tube-bridge')).toBeVisible();
    await expect(page.locator('.tube-bridge')).not.toHaveClass(/is-flowing/);
    await page.locator('#reset').click();

    await page.locator('#apparatus-dock [data-apparatus="balance"]').click();
    await page.locator('[data-side="a"]').click();
    await page.locator('#apparatus-dock [data-apparatus="balance"]').click();
    await expect(page.locator('.balance-instance .apparatus-instance-label')).toHaveText('已称量（定性）');
    await expect(page.locator('.balance-instance')).not.toContainText(' g');
    await page.locator('#undo').click();
    await expect(page.locator('.balance-instance .apparatus-instance-label')).toHaveText('点击称量');
  });
});
