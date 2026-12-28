import { defineConfig, devices } from '@playwright/test';

const url = process.env.E2E_URL ?? 'http://localhost:4173/go-sensei/';

/** Accounts, friends and Ranked are on hold. E2E_MEMBERS=1 switches them on locally, to check that the kept code still works. */
const members = !!process.env.E2E_MEMBERS;
const MEMBER_TESTS = /(accounts-api|members)-online\.spec\.ts$/;
/** Everyone who plays has chosen a nickname; nickname.spec.ts starts without one. */
const named = (address: string) => ({ cookies: [], origins: [{ origin: new URL(address).origin, localStorage: [{ name: 'einsun-nickname', value: 'ผู้ทดสอบ' }] }] });
const onlineUrl = process.env.E2E_URL ?? 'http://localhost:4174/go-sensei/';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL: url, storageState: named(url), trace: 'off' },
  // WebKit emulation is not a substitute for a real iPhone; see docs/STATUS.md.
  projects: [
    { name: 'desktop', testIgnore: /online\.spec\.ts$/, use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', testIgnore: /online\.spec\.ts$/, use: { ...devices['iPhone 14'], defaultBrowserType: 'chromium' } },
    // Locally: a second build that points at a local copy of the room server. Deployed: only when E2E_ONLINE_URL names the server.
    ...(process.env.E2E_URL && !process.env.E2E_ONLINE_URL ? [] : [{ name: 'online', testMatch: members ? MEMBER_TESTS : /online\.spec\.ts$/, testIgnore: members ? [] : MEMBER_TESTS, workers: 1, // Tests that look for an opponent would find each other's players.
       use: { ...devices['iPhone 14'], defaultBrowserType: 'chromium' as const, baseURL: onlineUrl, storageState: named(onlineUrl) } }]),
  ],
  // Set E2E_URL to run the same tests against the deployed site.
  webServer: process.env.E2E_URL ? undefined : [
    { command: 'npm run preview', url, reuseExistingServer: !process.env.CI },
    { command: `npm run ${members ? 'build:members-test' : 'build:online-test'} && npm run preview:online-test`, url: 'http://localhost:4174/go-sensei/', reuseExistingServer: !process.env.CI, timeout: 120_000 },
    ...(members ? [{ command: 'node e2e/identity-server.ts', url: 'http://localhost:8788/keys', reuseExistingServer: !process.env.CI }] : []),
    { command: `npm run dev -w @go-sensei/server${members ? ' -- --var MEMBERS:on' : ''}`, port: 8787, reuseExistingServer: !process.env.CI },
  ],
});
