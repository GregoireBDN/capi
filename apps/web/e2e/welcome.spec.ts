import { expect, test } from '@playwright/test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * The welcome in four steps (#1536), on the demo data (`pnpm db:demo
 * --reset`, which leaves one invitation waiting): the invited friend signs
 * up, drops a statement, confirms what Capi read, sees their month, keeps
 * what they need, adds their other accounts and lands on the dashboard.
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

test('invitation, demo, needs, accounts, assistant, dashboard', async ({
  page,
}) => {
  // 0. The invited friend makes their account.
  await page.goto('/inscription#code=demo-invitation')
  await page.getByRole('button', { name: 'Suivant' }).click()
  await page.getByRole('button', { name: 'Suivant' }).click()
  await page.getByRole('button', { name: 'D’accord' }).click()
  await page.getByRole('button', { name: 'C’est compris' }).click()
  await page.getByPlaceholder('Mot de passe').fill('synthetic-e2e-password')
  await page.getByRole('button', { name: /Créer mon compte$/ }).click()

  // 1. The demo opens by itself, a screen of its own, and can be passed.
  await expect(page.getByText('Donne ton relevé.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Budget' })).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Passer' })).toBeVisible()
  await page.getByRole('button', { name: 'Passer la démo' }).click()

  // 2. « On garde quoi ? », before any account: one card at a time; a card
  // comes back with its answer.
  await expect(
    page.getByRole('heading', { name: /On garde quoi/ }),
  ).toBeVisible()
  await expect(page.getByRole('link', { name: 'Passer' })).toBeVisible()
  const yes = page.getByRole('button', { name: 'Oui' })
  await yes.click()
  await page.getByRole('button', { name: 'Retour', exact: true }).click()
  await expect(yes).toHaveAttribute('aria-pressed', 'true')
  for (let card = 1; card <= 9; card += 1) await yes.click()
  await expect(page.getByText('Tu gardes 9 choses')).toBeVisible()
  await page.getByRole('button', { name: 'Continuer' }).click()

  // 3. Every account from one screen. A checking account: its three ways; no
  // bank can be connected here: greyed, « Bientôt ».
  await expect(page.getByText('Ajoute tes comptes')).toBeVisible()
  await page.getByRole('button', { name: 'Compte courant' }).click()
  await expect(
    page.getByRole('button', { name: /Relier ma banque/ }),
  ).toBeDisabled()

  // The bank first, then where its file is; who has it goes on.
  await page.getByRole('button', { name: /Déposer un relevé/ }).click()
  await page.getByRole('button', { name: /^CIC/ }).click()
  await expect(
    page.getByRole('button', { name: 'J’ai déjà mon fichier' }),
  ).toBeVisible()

  // « Capi lit »: nothing is written before « Continuer ».
  await page.getByLabel('Relevé à déposer').setInputFiles(STATEMENT)
  await expect(page.getByText('Capi lit 3 mois')).toBeVisible()
  await expect(page.getByText('75 opérations')).toBeVisible()
  const before = await page.request.get('/api/transactions')
  expect(JSON.stringify(await before.json())).not.toContain('STREAMFLIX')
  await page.getByRole('button', { name: 'Continuer' }).click()

  // « Ton mois », after the first statement: the figure, and what comes back each month.
  await expect(page.getByText(/^Dépensé (en|au) /)).toBeVisible()
  await expect(page.getByText(/^\d+ abonnements$/)).toBeVisible()
  // Filed by Capi's own list, without any rule (#1567).
  for (const name of ['Loyer', 'Courses', 'Restaurants & cafés'])
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible()

  await page.getByRole('button', { name: 'Continuer' }).click()

  // « Tu as »: what is there and the rest to add, a savings account first;
  // the investments are there since Placements was kept.
  await expect(page.getByText('Tu as', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Livret', exact: true }).click()
  await page.getByRole('button', { name: 'Taper son solde' }).click()
  await page.getByLabel('Solde, Livret').fill('2500')
  await page.getByRole('button', { name: 'Continuer' }).click()
  await expect(
    page.getByRole('button', { name: /^Livret.*Renommer/ }),
  ).toContainText('€')

  // Another checking account, by its balance, under a name of its own.
  await page
    .getByRole('button', { name: 'Compte courant', exact: true })
    .click()
  await page.getByRole('button', { name: /Taper mon solde/ }).click()
  await page.getByRole('button', { name: /Autre banque/ }).click()
  await page.getByLabel('Solde, Compte courant').fill('640')
  await page.getByRole('button', { name: 'Continuer' }).click()
  await page.getByRole('button', { name: /^Compte courant 2/ }).click()
  await page.getByLabel('Nom du compte').fill('Compte joint')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(
    page.getByRole('button', { name: /^Compte joint/ }),
  ).toContainText('€')

  // A PEA by its titles, never by its value (#1955): a name searched, then how
  // many. Its module is switched on for it.
  await page.getByRole('button', { name: 'PEA', exact: true }).click()
  await page.getByRole('searchbox').fill('air liquide')
  await page.getByRole('button', { name: /Air Liquide/ }).click()
  await page.getByLabel('Quantité', { exact: true }).fill('12')
  await page.getByLabel('Prix d’un titre').fill('100')
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(
    page.getByRole('button', { name: /^Air Liquide/ }),
  ).toContainText('12 × 100,00')
  await page.getByRole('button', { name: 'Continuer' }).click()
  await expect(
    page.getByRole('button', { name: /^PEA.*Renommer/ }),
  ).toContainText('€')
  await page.getByRole('button', { name: 'Continuer' }).click()

  // 4. « Demande à ton IA »: Claude can be linked, the others are to come.
  await expect(page.getByText('Demande à ton IA')).toBeVisible()
  await expect(page.getByRole('button', { name: /ChatGPT/ })).toBeDisabled()
  await page.getByRole('button', { name: 'Claude' }).click()
  await expect(page.getByText('Relie Claude')).toBeVisible()
  await page.getByRole('button', { name: 'Continuer' }).click()

  // The recovery key, the welcome's last screen (#1568): why in three
  // lines, made, shown, typed back.
  await expect(
    page.getByRole('heading', { name: /Et si tu oublies ton mot de passe/ }),
  ).toBeVisible()
  await expect(page.getByText('Avec ce code, tu retrouves tout.')).toBeVisible()
  await page.getByRole('button', { name: 'Créer mon code' }).click()
  const key = await page.getByTestId('recovery-key').innerText()
  await page.getByRole('button', { name: 'Je l’ai noté' }).click()
  await page.getByLabel('Code anti-oubli').fill(key.replace(/\s+/g, '-'))
  await page.getByRole('button', { name: 'Vérifier' }).click()
  await expect(page).toHaveURL(/\/dashboard/)
  // Kept: nothing is asked over the dashboard.
  await expect(page.getByText('Code anti-oubli gardé')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
