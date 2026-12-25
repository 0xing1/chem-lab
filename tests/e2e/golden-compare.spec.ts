import {
  APP_URL,
  DIST_URL,
  GOLDEN_FIXTURE,
  expect,
  expectedGoldenSnapshots,
  runGoldenSequence,
  test
} from './fixtures';

test.describe('阶段 1 构建产物金样比较', () => {
  test.describe.configure({ timeout: 60_000 });

  for (const sequence of GOLDEN_FIXTURE.sequences) {
    test(`比较序列 ${sequence.id}`, async ({ page, runtime }, testInfo) => {
      test.skip(testInfo.project.name !== 'chrome-1440', '金样固定使用 1440×940 基线视口');
      void runtime;
      const baseline = await runGoldenSequence(page, sequence, APP_URL);
      const candidate = await runGoldenSequence(page, sequence, DIST_URL);
      expect(baseline).toEqual(expectedGoldenSnapshots(sequence));
      expect(candidate).toEqual(baseline);
    });
  }
});
