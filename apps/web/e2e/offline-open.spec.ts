import { expect, test } from '@playwright/test'
import type { BrowserContext, Page } from '@playwright/test'

/**
 * Capi opened without a connection (#1295), on the demo data (`pnpm
 * db:demo`). Needs a production build (`node .output/server/index.mjs`): the
 * dev server has no service worker.
 *
 *   OFFLINE_E2E_EMAIL / OFFLINE_E2E_PASSWORD: the demo user.
 */
const EMAIL = process.env['OFFLINE_E2E_EMAIL']
const PASSWORD = process.env['OFFLINE_E2E_PASSWORD']
const LISTS_KEPT_MS = 15_000
const BACK_MS = 30_000

test.use({ viewport: { width: 390, height: 844 } })
test.skip(!EMAIL || !PASSWORD, 'no demo user given')

let session: Awaited<ReturnType<BrowserContext['cookies']>>

// Once for every test: signing in is rate limited.
test.beforeAll(async ({ playwright, baseURL }) => {
  const api = await playwright.request.newContext({ baseURL })
  const login = await api.post('/api/auth/login', {
    data: { email: EMAIL, password: PASSWORD },
  })
  expect(login.ok()).toBe(true)
  session = (await api.storageState()).cookies
  await api.dispose()
})

declare global {
  interface Window {
    __offlineViolations: string[]
  }
}

async function collectViolations(page: Page) {
  await page.addInitScript(() => {
    window.__offlineViolations = []
    document.addEventListener('securitypolicyviolation', (event) => {
      window.__offlineViolations.push(
        `${event.effectiveDirective} ${event.blockedURI}`,
      )
    })
  })
}

/** The worker answers for the page once the shell is on the phone. */
async function shellReady(page: Page) {
  await page.waitForFunction(
    () => navigator.serviceWorker.controller !== null,
    undefined,
    { timeout: LISTS_KEPT_MS },
  )
}

/** The row is written with the names, then again with the figures. */
const FIGURES_KEPT_MS = 6_000

const listsKept = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const request = indexedDB.open('capi-offline')
        request.onsuccess = () => {
          const db = request.result
          if (!db.objectStoreNames.contains('lists')) {
            db.close()
            return resolve(0)
          }
          const count = db.transaction('lists').objectStore('lists').count()
          count.onsuccess = () => {
            db.close()
            resolve(count.result)
          }
        }
        request.onerror = () => resolve(0)
      }),
  )

/** Opens Capi once with the server, as the owner did before leaving. */
async function openOnline(page: Page) {
  await page.context().addCookies(session)
  await page.goto('/transactions')
  await shellReady(page)
  // Read once the app made it: opening it first would create it empty.
  await expect
    .poll(
      async () => {
        const made = await page.evaluate(async () =>
          (await indexedDB.databases()).some(
            (db) => db.name === 'capi-offline',
          ),
        )
        return made ? listsKept(page) : 0
      },
      { timeout: LISTS_KEPT_MS },
    )
    .toBe(1)
  await page.waitForTimeout(FIGURES_KEPT_MS)
}

test('an expense noted from a cold start is sent once', async ({
  page,
  context,
}) => {
  const label = `Test ouverture ${Date.now()}`
  await collectViolations(page)
  await openOnline(page)

  await context.setOffline(true)
  await page.goto('/dashboard')
  await expect(page.getByRole('img', { name: 'Hors ligne' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Soldes' })).toContainText('€')
  await expect(
    page.getByRole('region', { name: 'Budgets suivis' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  const sheet = page.getByRole('dialog')
  // What needs the server is not offered.
  await expect(sheet.getByRole('radio', { name: 'Virement' })).toHaveCount(0)
  await sheet.getByRole('textbox', { name: 'Montant' }).fill('12,34')
  await sheet.getByRole('radio', { name: 'Courses', exact: true }).click()
  await sheet.getByRole('button', { name: /^\d\. Options/ }).click()
  await expect(sheet.getByText('Partager')).toHaveCount(0)
  await sheet.getByLabel('Libellé').fill(label)
  await sheet.getByRole('button', { name: 'Ajouter', exact: true }).click()

  const pending = page.getByRole('region', { name: 'En attente' })
  await expect(pending.getByText(label)).toBeVisible()
  await page.getByRole('button', { name: 'Opérations' }).click()
  await expect(page.getByRole('heading', { name: 'Opérations' })).toBeVisible()
  await expect(pending.getByText(label)).toBeVisible()
  expect(await page.evaluate(() => window.__offlineViolations)).toEqual([])

  await context.setOffline(false)
  // Capi opens by itself on the page asked for.
  await expect(
    page.getByRole('heading', { name: 'Tableau de bord' }),
  ).toBeVisible({ timeout: BACK_MS })
  await expect
    .poll(
      async () => {
        const answer = await page.request.get('/api/transactions', {
          params: { q: label },
        })
        return ((await answer.json()) as { total: number }).total
      },
      { timeout: BACK_MS },
    )
    .toBe(1)
})

test('nobody signed in: « Hors ligne » alone', async ({ page, context }) => {
  await page.goto('/auth')
  await shellReady(page)
  await context.setOffline(true)
  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { name: 'Hors ligne' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the sign-in page forgets the names kept', async ({ page, context }) => {
  await openOnline(page)
  await context.clearCookies()
  await page.goto('/auth')
  await expect.poll(() => listsKept(page)).toBe(0)
})

test('a budget opens adding in its category', async ({ page, context }) => {
  await openOnline(page)
  await context.setOffline(true)
  await page.goto('/transactions')
  // The address asked for opens on its place.
  await expect(page.getByRole('heading', { name: 'Opérations' })).toBeVisible()
  await page.getByRole('button', { name: 'Accueil' }).click()
  await page
    .getByRole('button', { name: /^Ajouter une dépense / })
    .first()
    .click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Fermer' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
