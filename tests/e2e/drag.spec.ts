import { DIST_URL, expect, test } from './fixtures';

test('桌面视口可以拖动 3D 器材', async ({ page, runtime }) => {
  void runtime;
  await page.goto(DIST_URL, { waitUntil: 'load' });
  // Guided apparatus is fixed. Drag a deployed free-mode vessel against a stationary peer.
  await page.getByRole('button', { name: '吸附并连接' }).click();
  await expect(page.locator('.lab-canvas')).toHaveAttribute('data-stage', 'ready', { timeout: 20_000 });
  await page.getByRole('button', { name: '全貌视角' }).click();
  const canvas = page.locator('.lab-canvas canvas');
  await expect(canvas).toBeVisible();
  const beakerTag = page.locator('.apparatus-tag[data-vessel="beakerA"]');
  await expect(beakerTag).toBeVisible();
  const other = page.locator('.apparatus-tag[data-vessel="flaskB"]');
  await expect(other).toBeVisible();
  // On SwiftShader a frame can take a second. Measure only after the overview has settled.
  await other.evaluate(async (tag) => {
    let previous = tag.getBoundingClientRect();
    let stableFrames = 0;
    while (stableFrames < 2) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const current = tag.getBoundingClientRect();
      stableFrames = Math.hypot(current.x - previous.x, current.y - previous.y) < 0.01 ? stableFrames + 1 : 0;
      previous = current;
    }
  });
  const peer = (await other.boundingBox())!;
  const before = (await beakerTag.boundingBox())!;
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;
  await page.mouse.move(before.x + before.width / 2, before.y - 45);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 + 100, before.y - 45, { steps: 7 });
  await page.mouse.up();
  await expect.poll(async () => ((await beakerTag.boundingBox())?.x ?? 0) - before.x).toBeGreaterThan(40);
  expect(Math.abs((await other.boundingBox())!.x - peer.x)).toBeLessThan(3);
  await expect(page.getByText('已连接 · 单孔塞导气 · 铁架台承托', { exact: true })).toBeVisible();
  await expect(page.locator('.lab-canvas')).toHaveAttribute('data-apparatus', 'beakerA flaskB stand tube');
  await expect(page.getByText('带塞锥形瓶 B → 烧杯 A')).toBeVisible();
  await expect(page.locator('.vessel-readout').last()).toContainText('塞紧 · 导气');
  await page.getByLabel('选择实验场景').selectOption('copper-dilute-hydrochloric');
  await expect(page.locator('.readout-heading span')).toHaveText('烧杯 A');
  await expect(other).toHaveCount(0);
});
