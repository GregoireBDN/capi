import { defineConfig, devices } from '@playwright/test'

/**
 * Mobile layout audit (e2e/mobile-layout.spec.ts), where the guided demo's
 * gestures land (e2e/guided-demo.spec.ts) and the welcome's cards on the
 * built app (e2e/welcome-cards.spec.ts), kept out of the default
 * e2e run. Starts no server: point WEB_URL at a running web app backed by a
 * throwaway database with data, and set MOBILE_AUDIT_EMAIL /
 * MOBILE_AUDIT_PASSWORD (the spec skips itself otherwise).
 *
 *   pnpm exec playwright test -c playwright.mobile.config.ts
 *
 * Chromium only (mobile emulation of the WebKit devices too), so it says
 * nothing about real iOS Safari quirks. Each test sends its own client address
 * (the API rate-limits per IP), which the web server passes on when it trusts
 * the runner (loopback, the default). CI runs `w320` and `iphone-13` on every
 * pull request that changes the web app or the UI (#668); failures already
 * known are listed in `e2e/mobile-layout.known.ts`. See "Mobile layout
 * conventions" in docs/domain/web-conventions.md.
 */
const WEB_URL = process.env['WEB_URL'] ?? 'http://localhost:3000'

const chromium = <T extends object>(d: T) => ({
  ...d,
  browserName: 'chromium' as const,
})

export default defineConfig({
  testDir: './e2e',
  testMatch: [
    'mobile-layout.spec.ts',
    'guided-demo.spec.ts',
    'welcome-cards.spec.ts',
  ],
  globalSetup: './e2e/mobile-layout.setup.ts',
  fullyParallel: true,
  workers: 6,
  // The summary reporter writes new failures to the GitHub job summary (#668).
  reporter: [['list'], ['./e2e/mobile-layout.reporter.ts']],
  use: {
    baseURL: WEB_URL,
    // On CI, the Google Chrome GitHub's Ubuntu runners ship: no browser
    // download (as the Storybook tests, #651).
    ...(process.env['CI'] ? { channel: 'chrome' } : {}),
  },
  projects: [
    {
      name: 'w320',
      use: chromium({
        ...devices['iPhone SE'],
        viewport: { width: 320, height: 568 },
      }),
    },
    {
      // iPhone SE 2nd/3rd gen (the descriptor is the 320px 1st gen).
      name: 'iphone-se',
      use: chromium({
        ...devices['iPhone SE'],
        viewport: { width: 375, height: 667 },
      }),
    },
    { name: 'iphone-13', use: chromium(devices['iPhone 13']) },
    {
      name: 'w414',
      use: chromium({
        ...devices['iPhone 13'],
        viewport: { width: 414, height: 896 },
      }),
    },
    { name: 'pixel-7', use: chromium(devices['Pixel 7']) },
    {
      // Real iPhone 13 landscape viewport (≥ md: fixed sidebar), not the
      // descriptor's 750×342.
      name: 'landscape-844',
      use: chromium({
        ...devices['iPhone 13 landscape'],
        viewport: { width: 844, height: 390 },
      }),
    },
  ],
})
