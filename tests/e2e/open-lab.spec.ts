import { DIST_URL, expect, test } from './fixtures';

const OPERATION_TIMEOUT = 45_000;

test('3D 实验台完成四类操作并写入状态', async ({ page, runtime }) => {
  void runtime;
  await page.goto(DIST_URL, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: '自由操作' })).toBeVisible();
  await expect(page.locator('.lab-canvas canvas')).toBeVisible();

  await page.getByRole('button', { name: /执行：药匙取固体倒入/ }).click();
  await expect(page.locator('.lab-canvas')).toHaveAttribute('data-apparatus', 'beakerA');
  await expect(page.locator('.apparatus-tag[data-vessel="beakerA"]')).toBeVisible({ timeout: OPERATION_TIMEOUT });
  await expect(page.locator('.apparatus-tag[data-vessel="flaskB"]')).toHaveCount(0);
  await expect(page.getByText('药匙将白色固体倒入容器底部。')).toBeVisible({ timeout: OPERATION_TIMEOUT });
  await expect(page.locator('.content-row').filter({ hasText: '碳酸钙' }).first()).toBeVisible();

  await page.locator('.operation-card').filter({ hasText: '倾倒液体' }).click();
  await page.getByRole('button', { name: /执行：倾倒液体/ }).click();
  await expect(page.getByText('液体沿容器口流入，液面已平滑上升。')).toBeVisible({ timeout: OPERATION_TIMEOUT });
  await expect(page.getByText('30 mL').first()).toBeVisible();

  await page.locator('.operation-card').filter({ hasText: '胶头滴管滴加' }).click();
  await page.getByRole('button', { name: /执行：胶头滴管滴加/ }).click();
  await expect(page.locator('.lab-canvas')).toHaveAttribute('data-apparatus', 'beakerA dropper');
  await expect(page.getByText('胶头滴管完成滴加，液面出现局部扩散。')).toBeVisible({ timeout: OPERATION_TIMEOUT });
  await expect(page.locator('.lab-canvas')).toHaveAttribute('data-apparatus', 'beakerA');

  await page.locator('.operation-card').filter({ hasText: '点燃酒精灯加热' }).click();
  await page.getByRole('button', { name: /执行：点燃酒精灯加热/ }).click();
  await expect(page.getByText('酒精灯完成一轮加热，温度记录已更新。')).toBeVisible({ timeout: OPERATION_TIMEOUT });
  await expect(page.locator('.lab-canvas')).toHaveAttribute('data-apparatus', 'beakerA lamp tripod');

  await page.getByRole('button', { name: '吸附并连接' }).click();
  await expect(page.getByText('已连接 · 单孔塞导气 · 铁架台承托', { exact: true })).toBeVisible();
  await expect(page.getByText('带塞锥形瓶 B → 烧杯 A')).toBeVisible();
  await expect(page.locator('.lab-canvas')).toHaveAttribute('data-apparatus', 'beakerA flaskB stand tube');
  await expect(page.locator('.vessel-readout').last()).toContainText('塞紧 · 导气');
  await page.getByRole('button', { name: '锥形瓶 B', exact: true }).click();
  await expect(page.locator('.run-operation')).toBeDisabled();
  await expect(page.locator('.run-free-addition')).toBeDisabled();
  await page.getByRole('button', { name: '断开并拔塞' }).click();
  await expect(page.locator('.lab-canvas')).toHaveAttribute('data-apparatus', 'beakerA flaskB');
  await expect(page.locator('.vessel-readout').last()).toContainText('敞口');
  await expect(page.locator('.run-free-addition')).toBeEnabled();
});

test('离线 3D 场景加载有序收纳台和优化玻璃器皿', async ({ page, runtime }, testInfo) => {
  void runtime;
  await page.goto(DIST_URL, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: '自由操作' })).toBeVisible();
  const canvas = page.locator('.lab-canvas canvas');
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(1200);
  const shot = await canvas.screenshot();
  expect(shot.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  await expect(page.locator('.lab-canvas')).toHaveAttribute('data-apparatus', '');
  await page.getByRole('button', { name: '全貌视角' }).click();
  await expect(page.getByRole('button', { name: '全貌视角' })).toBeEnabled();
  await expect(page.locator('.apparatus-tag')).toHaveCount(0);
  await page.getByRole('button', { name: '试剂区' }).click();
  await expect(page.locator('.shelf-tag')).toHaveText(['氢氧化钠', '酚酞', '稀盐酸', '浓盐酸', '稀硝酸', '浓硝酸']);
  await page.getByRole('button', { name: '全貌视角' }).click();
  await expect(page.locator('.shelf-tag')).toHaveCount(0);
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.width).toBeGreaterThan(280);
  expect(bounds!.height).toBeGreaterThan(250);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));
  expect(testInfo.project.name).toContain('chrome-');

  // Switch while a rack is moving, then clear it before the previous setup can finish.
  const scenario = page.getByLabel('选择实验场景');
  await scenario.selectOption('thermal-gas-cascade');
  await scenario.selectOption('acid-base-indicator');
  await scenario.selectOption('');
  await expect(page.locator('.lab-canvas')).toHaveAttribute('data-stage', 'ready');
  await expect(page.locator('.lab-canvas')).toHaveAttribute('data-apparatus', '');
  await expect(page.locator('.operation-overlay, .apparatus-tag')).toHaveCount(0);
});

test('反应观测面板联调四个优先场景', async ({ page, runtime }) => {
  void runtime;
  await page.goto(DIST_URL, { waitUntil: 'load' });
  const scenario = page.getByLabel('选择实验场景');
  const run = page.locator('.run-reaction');

  await scenario.selectOption('copper-concentrated-nitric');
  await expect(page.locator('.lab-canvas')).not.toHaveAttribute('data-apparatus', /dropper/);
  await run.click();
  await expect(page.locator('.lab-canvas')).toHaveAttribute('data-apparatus', /dropper/);
  await expect(page.locator('.operation-overlay')).toContainText('滴加浓硝酸');
  await expect(page.locator('.equation-list')).toContainText('Cu + 4HNO₃(浓)', { timeout: OPERATION_TIMEOUT });
  await expect(page.locator('.lab-canvas')).not.toHaveAttribute('data-apparatus', /dropper/);
  await expect(page.locator('.equation-card').getByText(/红棕色二氧化氮/).first()).toBeVisible();

  await scenario.selectOption('carbon-dioxide-limewater');
  await run.click();
  await expect(page.locator('.equation-list')).toContainText('CO₂ + Ca(OH)₂', { timeout: OPERATION_TIMEOUT });
  await expect(run).toBeEnabled({ timeout: OPERATION_TIMEOUT });
  await run.click();
  await expect(page.locator('.equation-list')).toContainText('CO₂ + CaCO₃ + H₂O', { timeout: OPERATION_TIMEOUT });
  await expect(page.locator('.equation-card').getByText(/浑浊逐渐消失/).first()).toBeVisible();

  await scenario.selectOption('thermal-gas-cascade');
  await run.click();
  await expect(page.locator('.equation-list').getByText('2NaHCO₃ ──加热──→ Na₂CO₃ + CO₂↑ + H₂O')).toBeVisible({ timeout: OPERATION_TIMEOUT });
  await expect(page.locator('.equation-card').filter({ hasText: 'CO₂ + Ca(OH)₂' })).toBeVisible();
  await expect(page.getByText('导管已提离液面 · 试管 A → 锥形瓶 B')).toBeVisible();

  await scenario.selectOption('acid-base-indicator');
  await run.click();
  await expect(page.getByText('观察指示剂颜色')).toBeVisible({ timeout: OPERATION_TIMEOUT });
  const reagentLabel = page.locator('.apparatus-tag').filter({ hasText: '稀盐酸' });
  await expect(reagentLabel).toBeInViewport({ ratio: 1 });
  await expect(run).toBeEnabled({ timeout: OPERATION_TIMEOUT });
  await run.click();
  await expect(page.locator('.equation-list')).toContainText('HCl + NaOH', { timeout: OPERATION_TIMEOUT });
  await expect(page.locator('.equation-list').getByText('H⁺ + OH⁻ → H₂O')).toBeVisible();
  await expect(page.locator('.vessel-readout').getByText('7.0', { exact: true })).toBeVisible();
  await expect(reagentLabel).toBeInViewport({ ratio: 1 });
});

test('顶部选择器切换实验内容、器材清单和步骤状态', async ({ page, runtime }) => {
  void runtime;
  await page.goto(DIST_URL, { waitUntil: 'load' });
  const scenario = page.getByLabel('选择实验场景');
  const canvas = page.locator('.lab-canvas');
  const bounds = await canvas.boundingBox();
  expect(bounds?.y).toBeLessThan(120);
  expect(bounds!.y + bounds!.height).toBeLessThan(await page.evaluate(() => innerHeight));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));
  await expect(scenario).toHaveValue('');
  await scenario.selectOption('thermal-gas-cascade');
  await expect(page.getByRole('heading', { name: '热分解气体级联' })).toBeVisible();
  await expect(page.locator('.scenario-setup')).toContainText('酒精灯');
  await expect(page.locator('.scenario-setup')).toContainText('碳酸氢钠');
  await expect(canvas).toHaveAttribute('data-apparatus', /lamp/);
  await expect(page.locator('.scenario-step.is-current')).toContainText('加热制气');
  await page.getByRole('button', { name: '切换深色主题' }).click();
  await expect(page.locator('.open-lab-shell')).toHaveClass(/theme-dark/);
  await page.getByRole('button', { name: '近看容器' }).click();
  await page.getByRole('button', { name: '全貌视角' }).click();
  await page.getByRole('button', { name: '切换浅色主题' }).click();

  await scenario.selectOption('copper-dilute-hydrochloric');
  await expect(page.locator('.scenario-setup')).toContainText('稀盐酸');
  await expect(page.locator('.scenario-setup')).not.toContainText('酒精灯');
  await expect(canvas).not.toHaveAttribute('data-apparatus', /lamp/);
  await page.getByRole('button', { name: '执行 · 向铜中滴加稀盐酸' }).click();
  await expect(page.locator('.decision-view')).toContainText('当前无化学反应', { timeout: OPERATION_TIMEOUT });
  await page.getByRole('button', { name: '重做实验' }).click();
  await expect(page.locator('.decision-view')).toHaveCount(0);
  await expect(page.locator('.scenario-step')).toHaveAttribute('aria-current', 'step');
  await scenario.selectOption('');
  await expect(page.locator('.free-addition-panel')).toBeVisible();
  await expect(canvas).toHaveAttribute('data-apparatus', '');
});

test('自由投料面板把物质投放接入实时成分表', async ({ page, runtime }) => {
  void runtime;
  await page.goto(DIST_URL, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: '向容器投放物质' })).toBeVisible();
  const panel = page.locator('.free-addition-panel');
  await panel.getByLabel('自由投料物质').selectOption('copper');
  await panel.getByLabel('投放物质的量').fill('0.1');
  const stages = await page.locator('.lab-canvas').evaluateHandle((canvas) => {
    const sequence: string[] = [];
    const observer = new MutationObserver(() => {
      const stage = canvas.getAttribute('data-stage')!;
      sequence.push(stage);
      if (stage === 'ready') observer.disconnect();
    });
    observer.observe(canvas, { attributes: true, attributeFilter: ['data-stage'] });
    return sequence;
  });
  await panel.getByRole('button', { name: '取料并投放' }).click();
  await expect(page.locator('.lab-canvas')).toHaveAttribute('data-apparatus', 'beakerA');
  await expect(page.locator('[data-vessel="beakerA"]')).toBeVisible({ timeout: OPERATION_TIMEOUT });
  await expect(page.getByText('自由投料：铜')).toBeVisible({ timeout: OPERATION_TIMEOUT });
  await expect(page.getByRole('button', { name: '吸附并连接' })).toBeDisabled();
  await expect(page.locator('.topology-status')).toContainText('请先准备接收液');
  await expect(page.locator('.lab-canvas')).toHaveAttribute('data-apparatus', 'beakerA');
  await expect(page.locator('.content-row').filter({ hasText: '铜' }).first()).toBeVisible();
  expect(await stages.jsonValue()).toEqual(['retrieving', 'operating', 'ready']);
});

test('自由投料的酸碱组合更新反应方程式与容器读数', async ({ page, runtime }) => {
  void runtime;
  await page.goto(DIST_URL, { waitUntil: 'load' });
  const panel = page.locator('.free-addition-panel');
  const substance = panel.getByLabel('自由投料物质');
  const amount = panel.getByLabel('投放物质的量');
  const volume = panel.getByLabel('投放溶液体积');

  await substance.selectOption('hydrochloric-acid');
  await amount.fill('0.1');
  await volume.fill('10');
  await panel.getByRole('button', { name: '取料并投放' }).click();
  await expect(page.getByText('自由投料：盐酸')).toBeVisible({ timeout: OPERATION_TIMEOUT });

  await substance.selectOption('sodium-hydroxide');
  await amount.fill('0.1');
  await volume.fill('10');
  await panel.getByRole('button', { name: '取料并投放' }).click();
  await expect(page.locator('.equation-list').getByText('HCl + NaOH → NaCl + H₂O')).toBeVisible({ timeout: OPERATION_TIMEOUT });
  await expect(page.locator('.vessel-readout').first().getByText('7.0', { exact: true })).toBeVisible();
});

