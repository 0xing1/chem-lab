import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  use: {
    offline: true,
    reducedMotion: 'reduce',
    launchOptions: {
      executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    }
  },
  projects: [
    { name: 'chrome-360', use: { viewport: { width: 360, height: 844 } } },
    { name: 'chrome-390', use: { viewport: { width: 390, height: 844 } } },
    { name: 'chrome-768', use: { viewport: { width: 768, height: 844 } } },
    { name: 'chrome-1024', use: { viewport: { width: 1024, height: 844 } } },
    { name: 'chrome-1440', use: { viewport: { width: 1440, height: 940 } } }
  ],
  reporter: [['list']]
});
