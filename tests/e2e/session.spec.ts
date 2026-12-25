import { DIST_URL, expect, test } from './fixtures';

test.describe('阶段 2 会话内核', () => {
  test.describe.configure({ timeout: 60_000 });

  test('实验步骤回看不覆盖实时杯内状态', async ({ page, runtime }, testInfo) => {
    test.skip(testInfo.project.name !== 'chrome-1440', '会话行为固定使用 1440×940 视口');
    void runtime;
    await page.goto(DIST_URL, { waitUntil: 'load' });
    await page.locator('[data-view="experiments"]').click();
    await page.locator('#experiment-list [data-experiment="exp-ion-reaction"]').click();

    await page.locator('#experiment-detail button[data-experiment-step="0"]').click();
    await page.locator('#experiment-detail button[data-experiment-step="1"]').click();
    await page.locator('#experiment-reagent').selectOption('carbonate');
    await page.getByRole('button', { name: '加入试剂' }).click();
    const liveObservation = await page.locator('.experiment-vessel-observation').first().innerText();
    await expect(page.locator('.experiment-action-evidence')).toHaveAttribute('data-experiment-evidence', 'add');

    await page.locator('#experiment-detail button[data-experiment-step="0"]').click();
    const replayObservation = await page.locator('.experiment-vessel-observation').first().innerText();
    expect(replayObservation).not.toBe(liveObservation);
    expect(replayObservation).toContain('空杯');

    await page.locator('#experiment-detail .experiment-controls button[data-experiment-side="a"]').click();
    await expect(page.locator('.experiment-vessel-observation').first()).toHaveText(liveObservation);
    await expect(page.locator('.experiment-action-evidence')).toHaveAttribute('data-experiment-evidence', 'add');
  });

  test('化学动作与器材动作共用撤回栈', async ({ page, runtime }, testInfo) => {
    test.skip(testInfo.project.name !== 'chrome-1440', '会话行为固定使用 1440×940 视口');
    void runtime;
    await page.goto(DIST_URL, { waitUntil: 'load' });
    await page.locator('[data-scenario="free"]').click();
    await page.locator('[data-reagent="water"]').click();
    await page.locator('#add').click();
    await expect(page.locator('#add')).toBeEnabled({ timeout: 10_000 });

    await page.locator('.apparatus-card[data-apparatus="balance"]').click();
    await page.locator('.target[data-side="a"]').click();
    await page.locator('.apparatus-card[data-apparatus="balance"]').click();
    await expect(page.locator('.balance-instance .apparatus-instance-label')).toHaveText('已称量（定性）');

    await page.locator('#undo').click();
    await expect(page.locator('.balance-instance .apparatus-instance-label')).toHaveText('点击称量');
    await page.locator('#undo').click();
    await expect(page.locator('.balance-instance')).toHaveCount(0);
    await page.locator('#undo').click();
    await expect(page.locator('#visual-a')).toHaveText('空杯');
    await expect(page.locator('#undo')).toBeDisabled();
  });

  test('重复器材序列得到相同的确定性记录标记', async ({ page, runtime }, testInfo) => {
    test.skip(testInfo.project.name !== 'chrome-1440', '会话行为固定使用 1440×940 视口');
    void runtime;
    await page.goto(DIST_URL, { waitUntil: 'load' });

    const runBalanceSequence = async (): Promise<string[]> => {
      await page.locator('.apparatus-card[data-apparatus="balance"]').click();
      await page.locator('.target[data-side="a"]').click();
      await page.locator('.apparatus-card[data-apparatus="balance"]').click();
      return page.locator('#records .apparatus-record').evaluateAll(rows => rows.map(row => `${row.dataset.sequence}|${row.dataset.at}`));
    };

    const first = await runBalanceSequence();
    expect(first).toEqual(['2|T+0002', '1|T+0001']);
    await page.locator('#reset').click();
    const second = await runBalanceSequence();
    expect(second).toEqual(first);
  });
});
