import { defineConfig, devices } from '@playwright/test'

/**
 * The phone app's figures against the web's (#1505): `e2e/app-figures.spec.ts`
 * on two origins already running on the same demo data, `WEB_URL` (the web
 * app) and `MOBILE_APP_URL` (the Expo app's browser build, served on an origin
 * that forwards `/api` to the same API). How: docs/domain/mobile/tests.md.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: 'app-figures.spec.ts',
  workers: 1,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    // A phone's width, and tall enough for a whole page without scrolling.
    viewport: { width: 390, height: 2400 },
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
  },
})
