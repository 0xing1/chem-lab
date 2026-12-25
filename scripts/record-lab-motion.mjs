// Record Chromium's composited frames at their actual presentation times. Requires local Chrome and FFmpeg.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const source = new URL('../dist/高中化学虚拟实验室.html', import.meta.url);
const output = process.argv[2] && resolve(process.argv[2]);
if (!output || !output.endsWith('.mp4') || existsSync(output)) throw Error('Pass an unused .mp4 path for the recording.');
mkdirSync(dirname(output), { recursive: true });
const sourceHash = createHash('sha256').update(readFileSync(source)).digest('hex');
const evidencePath = output.slice(0, -4) + '.json';
if (existsSync(evidencePath)) throw Error('Recording metadata already exists.');
console.log('Recording source SHA-256', sourceHash);
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11'] });
const viewport = { width: 1440, height: 900 };
const fps = 30;
const problems = [];
const page = await browser.newPage({ viewport, deviceScaleFactor: 1, offline: true, locale: 'zh-CN' });
page.on('pageerror', (error) => problems.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
page.on('request', (request) => { if (/^https?:/.test(request.url())) problems.push(request.url()); });
const cdp = await page.context().newCDPSession(page);
// Hold the compressed JPEGs for this short tour. Encoding concurrently can starve WebGL on a laptop.
const frames = [];
let start, last, frameNumber = -1, submitted = 0, sourceFrames = 0, longestGap = 0;
let previous;
const acknowledgements = new Set();
function receiveFrame({ sessionId, metadata, data }) {
  const ack = cdp.send('Page.screencastFrameAck', { sessionId }).catch((error) => problems.push(error.message));
  acknowledgements.add(ack);
  void ack.then(() => acknowledgements.delete(ack));
  const timestamp = metadata.timestamp;
  start ??= timestamp;
  longestGap = Math.max(longestGap, timestamp - (last ?? timestamp));
  last = timestamp;
  sourceFrames++;
  const frame = Math.round((timestamp - start) * fps);
  if (frame <= frameNumber) return;
  // Reuse the last actual frame during a stationary interval. Never synthesize motion.
  while (frameNumber + 1 < frame && previous) {
    frames.push(previous);
    frameNumber++;
  }
  previous = Buffer.from(data, 'base64');
  frames.push(previous);
  submitted++;
  frameNumber = frame;
}
cdp.on('Page.screencastFrame', receiveFrame);
const chapters = [];
const mark = (label) => {
  const seconds = Math.max(0, frameNumber / fps);
  chapters.push({ seconds: Number(seconds.toFixed(2)), label });
  console.log(seconds.toFixed(2) + 's', label);
};
const scenario = page.getByLabel('选择实验场景');
const runStep = page.locator('.run-reaction');
async function complete(button, compareTheme = false) {
  await button.click();
  await page.locator('.operation-overlay').waitFor({ state: 'visible' });
  if (compareTheme) {
    await page.waitForTimeout(3300);
    mark('切换深色观察玻璃与有色气体');
    await page.locator('.theme-toggle').click();
  }
  await page.locator('.operation-overlay').waitFor({ state: 'hidden', timeout: 45_000 });
  await page.waitForFunction(() => !document.querySelector('.run-reaction')?.textContent.includes('观察实验现象'));
}
async function guided(id, stages, dark = false) {
  const isDark = (await page.locator('.open-lab-shell.theme-dark').count()) > 0;
  if (dark !== isDark) await page.locator('.theme-toggle').click();
  await scenario.selectOption(id);
  mark(await page.locator('.experiment-panel h2').innerText());
  await page.waitForTimeout(1300);
  for (const expected of stages) {
    mark((await runStep.innerText()).trim());
    await complete(runStep, id === 'copper-concentrated-nitric');
    const text = await page.locator('.decision-view').innerText();
    if (!text.includes(expected)) throw Error('Missing result in ' + id + ' / ' + expected + ' / ' + text);
    await page.waitForTimeout(1250);
  }
}
try {
  await page.goto(source.href);
  await page.locator('canvas').waitFor();
  await page.locator('[data-vessel="beakerA"]').waitFor();
  await page.waitForTimeout(1400);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 94, maxWidth: viewport.width, maxHeight: viewport.height, everyNthFrame: 1 });
  if (process.argv.includes('--joint')) {
    mark('热分解装置与气路');
    await scenario.selectOption('thermal-gas-cascade');
    await page.waitForTimeout(1800);
    await page.getByRole('button', { name: '近看容器' }).click();
    await page.waitForTimeout(1350);
    mark('接口剖视 · 橡皮塞、玻璃管、套口');
    await page.getByRole('button', { name: '接口剖视' }).click();
    await page.waitForTimeout(3800);
    mark('装置复原');
    await page.getByRole('button', { name: '返回装置' }).click();
    await page.waitForTimeout(1600);
    mark('预热、气体传输、提管与熄灯');
    await complete(runStep);
    const receiver = page.locator('.vessel-readout').filter({ hasText: '锥形瓶 B' });
    if (!(await receiver.innerText()).includes('碳酸钙') || await page.locator('.equation-card').count() !== 2) throw Error('Missing downstream product');
    mark('石灰水变浑浊 · 核对两条方程式');
    await page.waitForTimeout(2600);
    await page.getByRole('button', { name: '撤回上一步' }).click();
    await page.getByLabel('选择本次操作').selectOption('compare');
    await page.waitForTimeout(1200);
    mark('断管对照 · 只有试管发生分解');
    await complete(runStep);
    if ((await receiver.innerText()).includes('碳酸钙') || await page.locator('.equation-card').count() !== 1) throw Error('Disconnected gas crossed gap');
    await page.waitForTimeout(1800);
    mark('撤回 · 恢复导管连接');
    await page.getByRole('button', { name: '撤回上一步' }).click();
    await page.locator('.experiment-connection').waitFor();
    await page.waitForTimeout(1800);
  } else {
    await page.waitForTimeout(1450);
    await page.getByLabel('柔和暖灰白').click();
    mark('柔和暖灰白主题');
    await page.waitForTimeout(1100);
    await page.getByLabel('冷调浅灰白').click();
    mark('冷调浅灰白主题');
    await page.waitForTimeout(1100);
    for (const index of [0, 1, 2, 4, 3]) {
      const choice = page.locator('.operation-card').nth(index);
      await choice.click();
      mark(await choice.locator('strong').innerText());
      await page.waitForTimeout(310);
      await complete(page.locator('.run-operation'));
      await page.waitForTimeout(960);
    }
    await guided('copper-dilute-hydrochloric', ['当前无化学反应']);
    await guided('copper-concentrated-nitric', ['Cu + 4HNO₃']);
    await guided('carbon-dioxide-limewater', ['CO₂ + Ca(OH)₂', 'CO₂ + CaCO₃']);
    await guided('thermal-gas-cascade', ['2NaHCO₃ ──加热──→ Na₂CO₃ + CO₂↑ + H₂O']);
    await guided('acid-base-indicator', ['观察指示剂颜色', 'HCl + NaOH']);
    await guided('copper-dilute-nitric', ['3Cu + 8HNO₃']);
    await guided('blue-hydroxide', ['Cu(OH)₂↓', 'Cu(OH)₂ + H₂SO₄']);
    await guided('rust-hydroxide', ['Fe(OH)₃↓', 'Fe(OH)₃ + 3HCl'], true);
    await guided('iron-displacement', ['Fe + CuSO₄']);
    await guided('peroxide-catalysis', ['2H₂O₂ ──MnO₂──→']);
    await guided('bicarbonate-gas', ['NaHCO₃ + HCl', 'NaHCO₃ + HCl']);
    await guided('litmus-range', ['观察指示剂颜色', 'HCl + KOH', '观察指示剂颜色']);
    await scenario.selectOption('copper-concentrated-nitric');
    await page.getByLabel('选择本次操作').selectOption('compare');
    mark('误取盐酸并观察无反应');
    await complete(runStep);
    if (!(await page.locator('.decision-view').innerText()).includes('当前无化学反应')) throw Error('Wrong-reagent comparison failed.');
    await page.waitForTimeout(1300);
    mark('撤回错误投料并重新滴加浓硝酸');
    await page.getByRole('button', { name: '撤回上一步' }).click();
    await page.waitForTimeout(1000);
    await complete(runStep);
    if (!(await page.locator('.equation-list').innerText()).includes('Cu + 4HNO₃')) throw Error('Undo did not restore the initial vessel.');
    await page.waitForTimeout(1500);
    await scenario.selectOption('blue-hydroxide');
    mark('半量酸与沉淀余量');
    await complete(runStep);
    await page.getByLabel('选择本次操作').selectOption('compare');
    await complete(runStep);
    const residual = await page.locator('.content-row').filter({ hasText: '氢氧化铜' }).innerText();
    if (!residual.includes('1 mmol')) throw Error('Half-dose residual is incorrect.');
    await page.waitForTimeout(1600);
    await page.getByRole('button', { name: '撤回上一步' }).click();
    mark('恢复足量酸并溶解剩余沉淀');
    await complete(runStep);
    if (await page.locator('.content-row').filter({ hasText: '氢氧化铜' }).count()) throw Error('The corrected dose left unexpected sediment.');
    await page.waitForTimeout(1000);
    await page.locator('.experiment-guide summary').click();
    mark('实验原理与用量说明');
    await page.waitForTimeout(2000);
    await page.locator('.experiment-guide summary').click();
    mark('实验台全貌');
    await page.getByRole('button', { name: '全貌视角' }).click();
    await page.waitForTimeout(1700);
  }
  await cdp.send('Page.stopScreencast');
} finally {
  cdp.off('Page.screencastFrame', receiveFrame);
  await Promise.all(acknowledgements);
  await browser.close();
}
console.log({ sourceFrames, submitted, duration: (frameNumber + 1) / fps, longestGap, problems });
if (problems.length || !frames.length || submitted < 0.80 * frameNumber) throw Error('Check frame timing and runtime errors.');
const encoder = spawn('ffmpeg', [
  '-hide_banner', '-loglevel', 'error', '-n', '-f', 'image2pipe', '-framerate', String(fps), '-vcodec', 'mjpeg', '-i', 'pipe:0',
  '-an', '-vcodec', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-threads', '4', '-crf', '15', '-movflags', '+faststart', output,
], { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true });
const finished = once(encoder, 'close');
for (const buffer of frames) {
  if (!encoder.stdin.write(buffer)) await once(encoder.stdin, 'drain');
}
encoder.stdin.end();
const [code] = await finished;
if (code) throw Error('FFmpeg exited with ' + code);
writeFileSync(evidencePath, JSON.stringify({
  source: source.href, sourceHash, viewport, fps,
  capture: 'Chromium Page.screencastFrame with presentation timestamps',
  sourceFrames, encodedUniqueFrames: submitted, encodedFrames: frames.length,
  durationSeconds: (frameNumber + 1) / fps, longestFrameGapSeconds: longestGap,
  chapters, runtimeErrors: problems,
}, null, 2), { flag: 'wx' });
console.log(output);
console.log(evidencePath);
