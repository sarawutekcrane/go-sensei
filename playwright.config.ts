import { defineConfig, devices } from '@playwright/test';

const url = process.env.E2E_URL ?? 'http://localhost:4173/go-sensei/';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL: url, trace: 'off' },
  // WebKit emulation is not a substitute for a real iPhone; see docs/STATUS.md.
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['iPhone 14'], defaultBrowserType: 'chromium' } },
  ],
  // Set E2E_URL to run the same tests against the deployed site.
  webServer: process.env.E2E_URL ? undefined : { command: 'npm run preview', url, reuseExistingServer: !process.env.CI },
});
