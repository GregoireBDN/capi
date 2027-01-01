import { expect, test } from '@playwright/test'
import { AUDIT_STORAGE } from './mobile-layout.setup'

/**
 * The welcome goes on after « Tu as » (the owner, 2027-01-01: « Une erreur
 * est survenue »): its cards' pictures are written through `innerHTML`,
 * which Trusted Types refuse a plain string (#846) on the built app only,
 * never in `vite dev` nor in jsdom. So it runs with the phone layout audit
 * (`playwright.mobile.config.ts`), on the production build CI starts.
 * Nothing is saved: it stops at the list, before « Continuer ».
 */
test.skip(!process.env['MOBILE_AUDIT_EMAIL'], 'no demo account given')
test.use({ storageState: AUDIT_STORAGE })

test('every card of « On garde quoi ? » shows its picture', async ({ page }, {
  workerIndex,
}) => {
  // Its own bucket of the API's per-IP rate limit, as the audit's tests.
  await page.setExtraHTTPHeaders({
    'X-Forwarded-For': `198.19.1.${workerIndex % 256}`,
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Opened on « Ton mois », as back from a statement (`welcome-resume.ts`).
  await page.addInitScript(() =>
    sessionStorage.setItem('capi.welcome.month', '1'),
  )
  await page.goto('/bienvenue')
  const on = page.getByRole('button', { name: 'Continuer' })
  await expect(page.getByText(/^Dépensé (en|au) /)).toBeVisible()
  await on.click()
  await expect(page.getByText('Tu as', { exact: true })).toBeVisible()
  await on.click()

  const list = page.getByText('Touche pour changer d’avis.')
  const yes = page.getByRole('button', { name: 'Oui' })
  await expect(yes).toBeVisible()
  let cards = 0
  while (!(await list.isVisible())) {
    await expect(page.locator('.need-card svg').first()).toBeVisible()
    await yes.click()
    cards += 1
  }
  expect(cards).toBeGreaterThanOrEqual(8)
})
