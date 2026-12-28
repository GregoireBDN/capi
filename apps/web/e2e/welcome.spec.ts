import { expect, test } from '@playwright/test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * The welcome in four steps (#1536), on the demo data (`pnpm db:demo
 * --reset`, which leaves one invitation waiting): the invited friend signs
 * up, drops a statement, confirms what Capi read, sees their month, keeps
 * what they need and lands on the dashboard.
 *
 *   WELCOME_E2E=1: the database is a demo one, freshly reset (the
 *   invitation is spent by this run).
 *
 * The statement is synthetic (`fixtures/premier-releve.csv`, CIC format,
 * Windows-1252): three months, the same debits each month.
 */
const STATEMENT = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'fixtures/premier-releve.csv',
)

test.skip(!process.env['WELCOME_E2E'], 'no fresh demo database given')
test.use({ viewport: { width: 390, height: 844 } })

test('invitation, statement, month, needs, dashboard', async ({ page }) => {
  // 0. The invited friend makes their account.
  await page.goto('/inscription#code=demo-invitation')
  await page.getByRole('button', { name: 'Avec un mot de passe' }).click()
  await page
    .getByPlaceholder('12 caractères ou plus')
    .fill('synthetic-e2e-password')
  await page.getByRole('button', { name: /Créer mon compte$/ }).click()

  // 1. The ways in; no bank can be connected here: greyed, « Bientôt ».
  await expect(page.getByText('Regardons ton mois.')).toBeVisible()
  // A screen of its own: no menu, nothing over it, and a way out.
  await expect(page.getByRole('link', { name: 'Passer' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Budget' })).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: /Relier ma banque/ }),
  ).toBeDisabled()

  // 2. « Capi lit »: nothing is written before « Continuer ».
  await page.getByLabel('Relevé à déposer').setInputFiles(STATEMENT)
  await expect(page.getByText('Capi lit 3 mois')).toBeVisible()
  await expect(page.getByText('75 opérations')).toBeVisible()
  const before = await page.request.get('/api/transactions')
  expect(JSON.stringify(await before.json())).not.toContain('STREAMFLIX')
  await page.getByRole('button', { name: 'Continuer' }).click()

  // 3. « Ton mois »: the figure, and what comes back each month.
  await expect(page.getByText(/^Dépensé (en|au) /)).toBeVisible()
  await expect(page.getByText(/^\d+ abonnements$/)).toBeVisible()

  // The other accounts, one at a time: a savings account by its balance.
  await page.getByRole('button', { name: 'Ajouter un compte' }).click()
  await page.getByRole('button', { name: 'Livret' }).click()
  await page.getByRole('button', { name: 'Taper son solde' }).click()
  await page.getByLabel('Solde, Livret').fill('2500')
  await page.getByRole('button', { name: 'Continuer' }).click()
  await expect(page.getByText(/^Dépensé (en|au) /)).toBeVisible()

  // An investment by its value today: its module is switched on for it.
  await page.getByRole('button', { name: 'Ajouter un compte' }).click()
  await page.getByRole('button', { name: 'PEA' }).click()
  await page.getByLabel('Valeur, PEA').fill('8000')
  await page.getByRole('button', { name: 'Continuer' }).click()
  await expect(page.getByText(/^Dépensé (en|au) /)).toBeVisible()
  await page.getByRole('button', { name: 'Continuer' }).click()

  // 4. « On garde quoi ? »: what was found is ticked and named.
  const found = page.getByRole('button', { name: /abonnements trouvés$/ })
  await expect(found).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'C’est parti' }).click()
  await expect(page).toHaveURL(/\/dashboard/)

  // The recovery key is offered now, on the first page after the welcome,
  // never over it (#1568).
  await expect(
    page.getByRole('dialog', { name: 'Clé de secours' }),
  ).toBeVisible()
})
