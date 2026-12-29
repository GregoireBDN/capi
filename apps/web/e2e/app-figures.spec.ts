import { expect, test } from '@playwright/test'
import type { Browser, Page } from '@playwright/test'

/**
 * « Same figures as the web app everywhere » (#1325, #1505): the amounts the
 * Expo app shows on its main pages are the web page's, on the same demo
 * data. Both are read as a user reads them, off the screen.
 */
const WEB = process.env['WEB_URL'] ?? 'http://localhost:3000'
const APP = process.env['MOBILE_APP_URL']
const EMAIL = process.env['FIGURES_EMAIL'] ?? 'usertest@finances.test'
const PASSWORD = process.env['FIGURES_PASSWORD'] ?? 'usertest'

/** A page of the web app and the app's address for it. */
const PAGES = [
  { name: 'Tableau de bord', web: '/dashboard', app: '/' },
  { name: 'Budget', web: '/budget', app: '/budget' },
  { name: 'Patrimoine', web: '/accounts', app: '/accounts' },
  { name: 'Dépenses partagées', web: '/owed', app: '/owed' },
]

/** « 1 234,56 € », with its sign: every amount in euros of a text, sorted. */
export function amountsOf(text: string): string[] {
  const plain = text.replace(/[\u00a0\u202f]/g, ' ').replace(/−/g, '-')
  const found = plain.match(/[+-]?\d{1,3}(?: \d{3})*(?:,\d{2})? €/g) ?? []
  return found.map((amount) => amount.replace(/ /g, '')).sort()
}

async function signedIn(browser: Browser, origin: string): Promise<Page> {
  const context = await browser.newContext()
  const login = await context.request.post(`${origin}/api/auth/login`, {
    data: { email: EMAIL, password: PASSWORD },
  })
  expect(login.ok(), `sign-in on ${origin}`).toBe(true)
  // Its recovery key kept, so the « Code de secours » sheet covers nothing.
  const made = await context.request.post(
    `${origin}/api/auth/keys/recovery-key`,
  )
  if (made.ok()) {
    const { recoveryKey } = (await made.json()) as { recoveryKey: string }
    await context.request.post(`${origin}/api/auth/keys/recovery-key/confirm`, {
      data: { recoveryKey },
    })
  }
  return context.newPage()
}

/** The amounts of a page once they stopped changing. */
async function settledAmounts(page: Page, root: string): Promise<string[]> {
  let before: string[] = []
  await expect
    .poll(
      async () => {
        const now = amountsOf(await page.locator(root).innerText())
        const same = now.length > 0 && now.join('|') === before.join('|')
        before = now
        return same
      },
      { intervals: [1500], timeout: 30_000 },
    )
    .toBe(true)
  return before
}

test.describe('the app shows the web app’s figures', () => {
  test.skip(!APP, 'MOBILE_APP_URL: the origin of the app’s browser build')

  // One sign-in per origin for all the pages: the route is rate limited.
  let webPage: Page
  let appPage: Page
  test.beforeAll(async ({ browser }) => {
    webPage = await signedIn(browser, WEB)
    appPage = await signedIn(browser, APP!)
  })
  test.afterAll(async () => {
    await webPage.context().close()
    await appPage.context().close()
  })

  for (const { name, web, app } of PAGES)
    test(name, async () => {
      await webPage.goto(`${WEB}${web}`)
      await appPage.goto(`${APP}${app}`)
      const expected = await settledAmounts(webPage, 'main')
      const shown = await settledAmounts(appPage, 'body')
      expect(shown).toEqual(expected)
    })
})
