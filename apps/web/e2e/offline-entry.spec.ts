import { expect, test } from '@playwright/test'
import type { BrowserContext, Page } from '@playwright/test'

/**
 * An expense noted without a connection (#1294), on the demo data
 * (`pnpm db:demo`): kept on the phone, sent once when the server is back.
 *
 *   OFFLINE_E2E_EMAIL / OFFLINE_E2E_PASSWORD: the demo user.
 */
const EMAIL = process.env['OFFLINE_E2E_EMAIL']
const PASSWORD = process.env['OFFLINE_E2E_PASSWORD']

/** A phone, where Capi is used away from home; the « + » is in its tab bar. */
const PHONE = { width: 390, height: 844 }
const COMPUTER = { width: 1280, height: 900 }
test.use({ viewport: PHONE })

test.skip(!EMAIL || !PASSWORD, 'no demo user given')

/** Unique, so a test never counts the rows of an earlier run. */
const labelOf = (name: string) => `Test ${name} ${Date.now()}`

type Cookies = Awaited<ReturnType<BrowserContext['cookies']>>
let session: Cookies

// Once for every test: signing in is rate limited.
test.beforeAll(async ({ playwright, baseURL }) => {
  const api = await playwright.request.newContext({ baseURL })
  const login = await api.post('/api/auth/login', {
    data: { email: EMAIL, password: PASSWORD },
  })
  expect(login.ok()).toBe(true)
  // Kept, as a user would, so its sheet does not cover the page (#745).
  const made = await api.post('/api/auth/keys/recovery-key')
  if (made.ok()) {
    const { recoveryKey } = (await made.json()) as { recoveryKey: string }
    await api.post('/api/auth/keys/recovery-key/confirm', {
      data: { recoveryKey },
    })
  }
  session = (await api.storageState()).cookies
  await api.dispose()
})

async function openTransactions(page: Page) {
  await page.context().addCookies(session)
  await page.goto('/transactions')
  // Drawn by the browser, its reference data loaded.
  await expect(page.getByRole('heading', { name: 'Opérations' })).toBeVisible()
  await expect(
    page.getByRole('button', { name: /^Modifier / }).first(),
  ).toBeVisible()
}

/** Adds an expense from the page's own button, whatever the network. */
async function addExpense(page: Page, label: string) {
  await page
    .getByRole('button', { name: /^Ajouter/ })
    .last()
    .click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('textbox', { name: 'Montant' }).fill('12,34')
  await sheet.getByRole('radio', { name: 'Courses', exact: true }).click()
  await sheet.getByRole('button', { name: /^\d\. Options/ }).click()
  await sheet.getByLabel('Libellé').fill(label)
  await sheet.getByRole('button', { name: 'Ajouter', exact: true }).click()
}

/** The names of categories and accounts kept on the phone: 1 once there. */
const listsKept = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('capi-offline')
        open.onsuccess = () => {
          const lists = open.result.transaction('lists').objectStore('lists')
          const count = lists.count()
          count.onsuccess = () => {
            open.result.close()
            resolve(count.result)
          }
        }
      }),
  )

const pending = (page: Page) => page.getByRole('region', { name: 'En attente' })

async function rowsNamed(page: Page, label: string): Promise<number> {
  const answer = await page.request.get('/api/transactions', {
    params: { q: label },
  })
  return ((await answer.json()) as { total: number }).total
}

test('kept offline, then sent once when the network is back', async ({
  page,
  context,
}) => {
  const label = labelOf('hors ligne')
  await openTransactions(page)
  await context.setOffline(true)
  await addExpense(page, label)
  await expect(pending(page).getByText(label)).toBeVisible()

  await context.setOffline(false)
  await expect(pending(page)).toBeHidden({ timeout: 20_000 })
  expect(await rowsNamed(page, label)).toBe(1)
})

test('categories and accounts are there on a page that never loaded them', async ({
  page,
  context,
}) => {
  await page.context().addCookies(session)
  // Kept in the background, a second after the page opened.
  const asked = page.waitForResponse((response) =>
    response.url().includes('/manual/suggestions'),
  )
  await page.goto('/dashboard')
  await asked
  await expect.poll(() => listsKept(page)).toBe(1)
  // Opened again: nothing in memory, only what the phone kept.
  await page.route('**/api/{categories,accounts}', (route) => route.abort())
  await page.route('**/manual/suggestions**', (route) => route.abort())
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Tableau de bord' }),
  ).toBeVisible()
  await context.setOffline(true)
  await page
    .getByRole('button', { name: 'Ajouter', exact: true })
    .last()
    .click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('textbox', { name: 'Montant' }).fill('5')
  await sheet.getByRole('radio', { name: 'Courses', exact: true }).click()
  await expect(
    sheet.getByRole('radio', { name: /Compte courant/ }),
  ).toBeVisible()
})

test('one row when only the answer was lost', async ({ page }) => {
  const label = labelOf('réponse perdue')
  await openTransactions(page)
  // The API writes the row, the phone never hears of it.
  await page.route('**/api/transactions/manual', async (route) => {
    await route.fetch()
    await route.abort('connectionreset')
  })
  let reachable = false
  await page.route('**/api/capture/offline', (route) =>
    reachable ? route.continue() : route.abort('connectionreset'),
  )
  await addExpense(page, label)
  await expect(pending(page).getByText(label)).toBeVisible()
  expect(await rowsNamed(page, label)).toBe(1)

  reachable = true
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(pending(page)).toBeHidden({ timeout: 20_000 })
  expect(await rowsNamed(page, label)).toBe(1)
})

// Last: it ends the session.
test('signing out asks first, then leaves nothing on the phone', async ({
  page,
}) => {
  const label = labelOf('déconnexion')
  await openTransactions(page)
  await page.route('**/api/transactions/manual', (route) => route.abort())
  await page.route('**/api/capture/offline', (route) => route.abort())
  await addExpense(page, label)
  await expect(pending(page).getByText(label)).toBeVisible()
  // No answer of the API, nor any page, is in the caches.
  const cached = await page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await caches.keys()) {
      const requests = await (await caches.open(name)).keys()
      urls.push(...requests.map((request) => new URL(request.url).pathname))
    }
    return urls
  })
  expect(cached.filter((path) => path.startsWith('/api'))).toEqual([])

  // The account menu is the computer's.
  await page.setViewportSize(COMPUTER)
  const signOut = async () => {
    await page
      .getByRole('button', { name: /^Compte, / })
      .first()
      .click()
    await page.getByRole('button', { name: 'Se déconnecter' }).click()
  }
  await signOut()
  const question = page.getByRole('dialog', { name: '1 opération en attente' })
  await question.getByRole('button', { name: 'Annuler' }).click()
  await expect(pending(page).getByText(label)).toBeVisible()

  await signOut()
  await question
    .getByRole('button', { name: 'Supprimer et se déconnecter' })
    .click()
  await page.waitForURL('**/auth**')
  const left = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('capi-offline')
        open.onsuccess = () => {
          const count = open.result
            .transaction('entries')
            .objectStore('entries')
            .count()
          count.onsuccess = () => resolve(count.result)
        }
      }),
  )
  expect(left).toBe(0)
})
