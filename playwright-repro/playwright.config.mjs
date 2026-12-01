import { defineConfig } from '@playwright/test';

/**
 * Two named projects, no browser required. Tests use only expect(),
 * so this suite runs without playwright install (no Chromium download).
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  retries: 1,
  workers: 1,
  reporter: [
    ['list'],
    ['json', { outputFile: './test-results/output.json' }],
  ],
  projects: [{ name: 'desktop' }, { name: 'mobile' }],
});
