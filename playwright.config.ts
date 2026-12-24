import { defineConfig, devices } from '@playwright/test';

const ci = !!process.env.CI;
// CI also runs WebKit, the engine behind Safari. Locally, installed Chrome avoids a browser download.
const phone = { ...devices['iPhone 14'], defaultBrowserType: 'chromium' as const, ...(ci ? {} : { channel: 'chrome' }) };

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: ci,
  // More at once starve each other of time to draw.
  workers: 2,
  timeout: 60_000,
  // On GitHub, a failed test is also named on the page of the run.
  reporter: ci ? [['list'], ['github']] : 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  webServer: { command: 'npm run build && npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: !ci },
  projects: [
    { name: 'chrome', testIgnore: 'speed.spec.ts', use: phone },
    ...(ci ? [{ name: 'safari', testIgnore: 'speed.spec.ts', use: devices['iPhone 14'] }] : []),
    // Runs alone, after the others, so that they do not slow it down.
    { name: 'speed', testMatch: 'speed.spec.ts', dependencies: ['chrome'], use: phone },
  ],
});
