import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts', 'tests/**/*.test.mjs'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: ['src/domain/chemistry/**/*.ts', 'src/chemistry/**/*.ts'],
      thresholds: { lines: 80 }
    }
  }
});
