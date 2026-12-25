import {
  GOLDEN_FIXTURE,
  APP_URL,
  expect,
  expectedGoldenSnapshots,
  runGoldenSequence,
  test
} from './fixtures';

test.describe('阶段 0 HTML 金样记录', () => {
  test.describe.configure({ timeout: 60_000 });

  for (const sequence of GOLDEN_FIXTURE.sequences) {
    test(`记录基线序列 ${sequence.id}`, async ({ page, runtime }, testInfo) => {
      test.skip(testInfo.project.name !== 'chrome-1440', '金样固定使用 1440×940 基线视口');
      void runtime;
      const actual = await runGoldenSequence(page, sequence, APP_URL);
      expect(actual).toEqual(expectedGoldenSnapshots(sequence));
    });
  }
});
