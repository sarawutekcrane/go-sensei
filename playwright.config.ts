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
    { name: 'desktop', testIgnore: /online\.spec\.ts$/, use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', testIgnore: /online\.spec\.ts$/, use: { ...devices['iPhone 14'], defaultBrowserType: 'chromium' } },
    // Locally: a second build that points at a local copy of the room server. Deployed: only when E2E_ONLINE_URL names the server.
    ...(process.env.E2E_URL && !process.env.E2E_ONLINE_URL ? [] : [{ name: 'online', testMatch: /online\.spec\.ts$/, workers: 1, // Tests that look for an opponent would find each other's players.
       use: { ...devices['iPhone 14'], defaultBrowserType: 'chromium' as const, baseURL: process.env.E2E_URL ?? 'http://localhost:4174/go-sensei/' } }]),
  ],
  // Set E2E_URL to run the same tests against the deployed site.
  webServer: process.env.E2E_URL ? undefined : [
    { command: 'npm run preview', url, reuseExistingServer: !process.env.CI },
    { command: 'npm run build:online-test && npm run preview:online-test', url: 'http://localhost:4174/go-sensei/', reuseExistingServer: !process.env.CI, timeout: 120_000 },
    { command: 'node e2e/identity-server.ts', url: 'http://localhost:8788/keys', reuseExistingServer: !process.env.CI },
    { command: 'npm run dev -w @go-sensei/server', port: 8787, reuseExistingServer: !process.env.CI },
  ],
});
