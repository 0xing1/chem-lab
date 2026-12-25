import { expect, test as base, type Page } from '@playwright/test';
import goldenFixture from '../fixtures/golden/legacy-sequences.json' with { type: 'json' };

export type GoldenAction =
  | { type: 'scenario'; id: string }
  | { type: 'side'; side: 'a' | 'b' }
  | { type: 'reagent'; id: string }
  | { type: 'add' }
  | { type: 'more' }
  | { type: 'ph' }
  | { type: 'choice'; index: number };

export interface GoldenSnapshot {
  stageTitle: string;
  stageDescription: string;
  stageMessage: string;
  visualA: string;
  visualB: string;
  amount: string;
  records: string[];
  eventDetail: string;
}

export interface GoldenSequence {
  id: string;
  actions: GoldenAction[];
  snapshots: GoldenSnapshotRecord[];
}

export interface GoldenSnapshotRecord {
  action: GoldenAction | null;
  snapshot: GoldenSnapshot;
}

export interface GoldenFixture {
  version: number;
  source: string;
  viewport: { width: number; height: number };
  fields: (keyof GoldenSnapshot)[];
  sequences: GoldenSequence[];
}

export const GOLDEN_FIXTURE = goldenFixture as unknown as GoldenFixture;
export const APP_URL = new URL('../../app/高中化学虚拟实验室.html', import.meta.url).href;
export const DIST_URL = new URL('../../dist/高中化学虚拟实验室.html', import.meta.url).href;

interface RuntimeObservations {
  requests: string[];
  pageErrors: string[];
  consoleErrors: string[];
}

function isOfflineSafeUrl(url: string): boolean {
  return url.startsWith('file:') || url.startsWith('data:') || url.startsWith('blob:');
}

export const test = base.extend<{ runtime: RuntimeObservations }>({
  runtime: async ({ page }, use) => {
    const observations: RuntimeObservations = {
      requests: [],
      pageErrors: [],
      consoleErrors: []
    };
    page.on('request', request => observations.requests.push(request.url()));
    page.on('pageerror', error => observations.pageErrors.push(String(error)));
    page.on('console', message => {
      if (message.type() === 'error') observations.consoleErrors.push(message.text());
    });

    await use(observations);

    const externalRequests = observations.requests.filter(url => !isOfflineSafeUrl(url));
    expect(externalRequests, 'offline page made external requests').toEqual([]);
    expect(observations.pageErrors, 'pageerror events').toEqual([]);
    expect(observations.consoleErrors, 'console.error events').toEqual([]);
  }
});

export { expect } from '@playwright/test';

async function readText(page: Page, selector: string): Promise<string> {
  return (await page.locator(selector).textContent()) ?? '';
}

export async function captureGoldenSnapshot(page: Page): Promise<GoldenSnapshot> {
  return {
    stageTitle: await readText(page, '#stage-title'),
    stageDescription: await readText(page, '#stage-description'),
    stageMessage: await readText(page, '#stage-message'),
    visualA: await readText(page, '#visual-a'),
    visualB: await readText(page, '#visual-b'),
    amount: await readText(page, '#amount'),
    records: await page.locator('#records .record').allTextContents(),
    eventDetail: await readText(page, '#event-detail')
  };
}

async function waitForAnimation(page: Page): Promise<void> {
  await expect(page.locator('#add')).toBeEnabled({ timeout: 10_000 });
}

export async function applyGoldenAction(page: Page, action: GoldenAction): Promise<void> {
  if (action.type === 'scenario') {
    await page.locator(`[data-scenario="${action.id}"]`).click();
    return;
  }
  if (action.type === 'side') {
    await page.locator(`[data-side="${action.side}"]`).click();
    return;
  }
  if (action.type === 'reagent') {
    await page.locator(`[data-reagent="${action.id}"]`).click();
    return;
  }
  if (action.type === 'more') {
    await page.locator('#more').click();
    return;
  }
  if (action.type === 'choice') {
    await page.locator(`[data-choice="${action.index}"]`).click();
    return;
  }
  if (action.type === 'ph') {
    await page.locator('#ph').click();
    await waitForAnimation(page);
    return;
  }
  await page.locator('#add').click();
  await waitForAnimation(page);
}

export async function runGoldenSequence(
  page: Page,
  sequence: GoldenSequence,
  url: string,
): Promise<GoldenSnapshot[]> {
  await page.goto(url, { waitUntil: 'load' });
  await expect(page.locator('#stage-title')).toBeVisible();
  const snapshots = [await captureGoldenSnapshot(page)];
  for (const action of sequence.actions) {
    await applyGoldenAction(page, action);
    snapshots.push(await captureGoldenSnapshot(page));
  }
  return snapshots;
}

export function expectedGoldenSnapshots(sequence: GoldenSequence): GoldenSnapshot[] {
  return sequence.snapshots.map(record => record.snapshot);
}
