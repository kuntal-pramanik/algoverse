import { defineConfig, devices } from '@playwright/test';

/**
 * Visual regression and layout tests (`e2e/`): every catalog topic at the three phone / tablet
 * widths the styling rules ask for. See `e2e/README.md`.
 *
 * - Runs against the production build (SSR server) on port 4400, built and started here unless
 *   `PW_BASE_URL` points at a server that is already running (`npm start` → http://localhost:4200).
 * - Baselines live in `e2e/__baselines__/` (git-ignored, per machine): the first run writes them,
 *   later runs compare against them.
 */
const PORT = 4400;
const baseURL = process.env['PW_BASE_URL'] ?? `http://localhost:${PORT}`;
const WIDTHS = [360, 486, 700] as const;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  snapshotPathTemplate: '{testDir}/__baselines__/{projectName}/{arg}{ext}',
  outputDir: 'e2e/.results',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  workers: process.env['CI'] ? 4 : '50%',
  timeout: 60_000,
  reporter: process.env['CI']
    ? [['github'], ['html', { open: 'never', outputFolder: 'e2e/.report' }]]
    : [['list'], ['html', { open: 'never', outputFolder: 'e2e/.report' }]],
  // a missing baseline is written (and the test passes); an existing one is compared
  updateSnapshots: 'missing',
  expect: {
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
      // anti-aliasing differs a little between runs; a layout break moves far more than this
      maxDiffPixelRatio: 0.01,
    },
  },
  use: {
    baseURL,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    colorScheme: 'dark',
    locale: 'en-GB',
    timezoneId: 'UTC',
    trace: 'retain-on-failure',
  },
  projects: WIDTHS.map((width) => ({
    name: `w${width}`,
    use: {
      ...devices['Desktop Chrome'],
      viewport: { width, height: 800 },
      isMobile: width < 640,
      hasTouch: width < 640,
    },
  })),
  webServer: process.env['PW_BASE_URL']
    ? undefined
    : {
        command: 'npm run build && node dist/dsa-visualizer/server/server.mjs',
        url: baseURL,
        timeout: 600_000,
        reuseExistingServer: !process.env['CI'],
        env: { PORT: String(PORT), NG_ALLOWED_HOSTS: 'localhost' },
        stdout: 'ignore',
        stderr: 'pipe',
      },
});
