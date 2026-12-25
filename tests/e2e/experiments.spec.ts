import type { Page } from '@playwright/test';
import { DIST_URL, expect, test } from './fixtures';

// Complement the SwiftShader viewport suite with the user's hardware-accelerated Chrome.
test.use({ launchOptions: {
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--enable-gpu', '--use-angle=d3d11'],
} });

async function completeStep(page: Page) {
  const run = page.locator('.run-reaction');
  await expect(run).toBeEnabled({ timeout: 15_000 });
  await run.click();
  await expect(page.locator('.operation-overlay')).toBeVisible();
  await expect(page.locator('.operation-overlay')).toHaveCount(0, { timeout: 20_000 });
  await expect(run).not.toContainText('观察实验现象', { timeout: 15_000 });
  await expect(page.locator('.decision-view')).toBeVisible();
  await expect(page.locator('.decision-view')).not.toHaveClass(/is-unknown/);
}

const experiments = [
  ['copper-dilute-hydrochloric', ['当前无化学反应']],
  ['copper-concentrated-nitric', ['Cu + 4HNO₃(浓)']],
  ['copper-dilute-nitric', ['3Cu + 8HNO₃(稀)']],
  ['carbon-dioxide-limewater', ['CO₂ + Ca(OH)₂', 'CO₂ + CaCO₃ + H₂O']],
  ['thermal-gas-cascade', ['2NaHCO₃ ──加热──→ Na₂CO₃ + CO₂↑ + H₂O']],
  ['acid-base-indicator', ['观察指示剂颜色', 'HCl + NaOH']],
  ['blue-hydroxide', ['Cu(OH)₂↓', 'Cu(OH)₂ + H₂SO₄']],
  ['rust-hydroxide', ['Fe(OH)₃↓', 'Fe(OH)₃ + 3HCl']],
  ['iron-displacement', ['Fe + CuSO₄']],
  ['peroxide-catalysis', ['2H₂O₂ ──MnO₂──→']],
  ['bicarbonate-gas', ['NaHCO₃ + HCl', 'NaHCO₃ + HCl']],
  ['litmus-range', ['观察指示剂颜色', 'HCl + KOH', '观察指示剂颜色']],
] as const;

for (const [id, stages] of experiments) {
  test(id + ' 完成全部建议步骤并展示实际用量', async ({ page, runtime }) => {
    void runtime;
    await page.goto(DIST_URL, { waitUntil: 'networkidle' });
    await page.getByLabel('选择实验场景').selectOption(id);
    await page.locator('.experiment-guide summary').click();
    await expect(page.locator('.experiment-guide')).toContainText('初始条件');
    await expect(page.locator('.experiment-guide')).toContainText('观察与判断');
    await page.locator('.experiment-guide summary').click();
    for (const [index, expected] of stages.entries()) {
      await completeStep(page);
      await expect(page.locator('.decision-view')).toContainText(expected);
      await expect(page.locator('.scenario-step.is-complete')).toHaveCount(index + 1);
      await expect(page.locator('.log-item')).toHaveCount(index + 1);
    }
    await expect(page.locator('.run-reaction')).toHaveText('实验已完成');
    await expect(page.locator('.content-row').first()).toContainText(/m?mol/);
    await page.getByRole('button', { name: '撤回上一步' }).click();
    await expect(page.locator('.log-item')).toHaveCount(stages.length - 1);
    await expect(page.locator('.run-reaction')).toBeEnabled();
  });
}

test('误取盐酸保留铜，撤回后用浓硝酸可以重新反应', async ({ page, runtime }) => {
  void runtime;
  await page.goto(DIST_URL);
  await page.getByLabel('选择实验场景').selectOption('copper-concentrated-nitric');
  await page.getByLabel('选择本次操作').selectOption('compare');
  await completeStep(page);
  await expect(page.locator('.decision-view')).toContainText('当前无化学反应');
  await expect(page.locator('.content-row').filter({ hasText: '铜' })).toContainText('6 mmol');
  await expect(page.locator('.scenario-step.is-deviation')).toHaveCount(1);
  await expect(page.locator('.log-item')).toContainText('误取稀盐酸');
  await page.getByRole('button', { name: '撤回上一步' }).click();
  await expect(page.locator('.decision-view')).toHaveCount(0);
  await completeStep(page);
  await expect(page.locator('.equation-list')).toContainText('Cu + 4HNO₃(浓)');
  await expect(page.locator('.content-row').filter({ hasText: '硝酸铜' })).toContainText('6 mmol');
});

test('先中和再加指示剂可继续，撤回后半量酸留下碱', async ({ page, runtime }) => {
  void runtime;
  await page.goto(DIST_URL);
  await page.getByLabel('选择实验场景').selectOption('acid-base-indicator');
  await page.getByLabel('选择本次操作').selectOption('1');
  await completeStep(page);
  await expect(page.locator('.vessel-readout').getByText('7.0', { exact: true })).toBeVisible();
  await expect(page.locator('.deviation-note').last()).toContainText('跳过');
  await completeStep(page);
  await expect(page.locator('.scenario-step.is-complete')).toHaveCount(1);
  await expect(page.locator('.run-reaction')).toHaveText('对照观察结束');
  await page.getByRole('button', { name: '撤回上一步' }).click();
  await page.getByRole('button', { name: '撤回上一步' }).click();
  await completeStep(page);
  await page.getByLabel('选择本次操作').selectOption('compare');
  await completeStep(page);
  await expect(page.locator('.content-row').filter({ hasText: '氢氧化钠' })).toContainText('0.175 mmol');
  await expect(page.locator('.vessel-readout').getByText('11.7', { exact: true })).toBeVisible();
});

test('蓝色沉淀加半量酸仅溶解一半，撤回后足量酸使其消失', async ({ page, runtime }) => {
  void runtime;
  await page.goto(DIST_URL);
  await page.getByLabel('选择实验场景').selectOption('blue-hydroxide');
  await completeStep(page);
  await page.getByLabel('选择本次操作').selectOption('compare');
  await completeStep(page);
  await expect(page.locator('.content-row').filter({ hasText: '氢氧化铜' })).toContainText('1 mmol');
  await expect(page.locator('.log-item').last()).toContainText('只加一半用量');
  await page.getByRole('button', { name: '撤回上一步' }).click();
  await completeStep(page);
  await expect(page.locator('.content-row').filter({ hasText: '氢氧化铜' })).toHaveCount(0);
});

test('断管加热的接收瓶保持原状，撤回恢复气路并触发下游反应', async ({ page, runtime }) => {
  void runtime;
  await page.goto(DIST_URL);
  await page.getByLabel('选择实验场景').selectOption('thermal-gas-cascade');
  await expect(page.locator('.experiment-connection')).toContainText('导管已连通');
  await page.getByRole('button', { name: '接口剖视' }).click();
  await expect(page.locator('.scene-caption')).toContainText('中空玻璃管');
  await page.getByRole('button', { name: '返回装置' }).click();
  await expect(page.getByLabel('操作与注意点')).toContainText('先将导管末端提离石灰水，再熄灭酒精灯');
  await page.getByLabel('选择本次操作').selectOption('compare');
  await completeStep(page);
  await expect(page.locator('.equation-card')).toHaveCount(1);
  await expect(page.locator('.experiment-connection')).toHaveCount(0);
  await expect(page.locator('.vessel-readout').filter({ hasText: '试管 A' })).toContainText('断管 · 通大气');
  await expect(page.locator('.experiment-panel')).not.toContainText('取下塞子');
  const receiver = page.locator('.vessel-readout').filter({ hasText: '锥形瓶 B' });
  await expect(receiver.locator('.content-row').filter({ hasText: '石灰水' })).toContainText('1 mmol');
  await expect(receiver.locator('.content-row').filter({ hasText: '碳酸钙' })).toHaveCount(0);
  await page.getByRole('button', { name: '撤回上一步' }).click();
  await expect(page.locator('.experiment-connection')).toBeVisible();
  await expect(page.locator('.vessel-readout').filter({ hasText: '试管 A' })).toContainText('塞紧 · 导气');
  await completeStep(page);
  await expect(page.locator('.equation-card')).toHaveCount(2);
  await expect(receiver.locator('.content-row').filter({ hasText: '碳酸钙' })).toContainText('1 mmol');
});

test('误取粉末无法催化，撤回投加二氧化锰后生成氧气且催化剂仍在', async ({ page, runtime }) => {
  void runtime;
  await page.goto(DIST_URL);
  await page.getByLabel('选择实验场景').selectOption('peroxide-catalysis');
  await page.getByLabel('选择本次操作').selectOption('compare');
  await completeStep(page);
  await expect(page.locator('.decision-view')).toHaveClass(/is-physical/);
  await expect(page.locator('.content-row').filter({ hasText: '过氧化氢' })).toContainText('12 mmol');
  await page.getByRole('button', { name: '撤回上一步' }).click();
  await completeStep(page);
  await expect(page.locator('.content-row').filter({ hasText: '二氧化锰' })).toContainText('0.5 mmol');
  await expect(page.locator('.content-row').filter({ hasText: '氧气' })).toContainText('6 mmol');
});
