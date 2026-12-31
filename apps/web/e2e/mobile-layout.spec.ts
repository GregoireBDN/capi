import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { AUDIT_ACCOUNTS, AUDIT_STORAGE } from './mobile-layout.setup'
import { AUDIT_ATTACHMENT, CHECKS } from './mobile-layout.checks'
import type { AuditReport, Check } from './mobile-layout.checks'
import { KNOWN_FAILURES } from './mobile-layout.known'

/**
 * Mobile layout audit (issue #27), run with `playwright.mobile.config.ts`:
 * visits every page at phone sizes, in light and dark, and checks that
 *   - the page never scrolls horizontally,
 *   - every interactive control has a hit area of at least 44×44 px,
 *   - form controls have a computed font size ≥ 16px (no iOS zoom on focus).
 *
 * It needs a running stack with a signed-up owner and data on every page (use
 * a throwaway database, never the real one) and the owner's credentials in
 * MOBILE_AUDIT_EMAIL / MOBILE_AUDIT_PASSWORD. Screenshots and a JSON report
 * per page go to MOBILE_AUDIT_OUT (default `test-results/mobile-layout`).
 *
 * The failures already on `main` when CI started running it (#668) are listed
 * in `mobile-layout.known.ts`: reported, but only a new one fails the run.
 */

const EMAIL = process.env['MOBILE_AUDIT_EMAIL'] ?? ''
const PASSWORD = process.env['MOBILE_AUDIT_PASSWORD'] ?? ''
const OUT = process.env['MOBILE_AUDIT_OUT'] ?? 'test-results/mobile-layout'
const MIN_TARGET = 44
const MIN_INPUT_FONT = 16

/**
 * A client address of its own for each test (198.18.0.0/15, the range kept
 * for benchmarks), sent as `X-Forwarded-For`. A web server that trusts the
 * runner (loopback, the default `TRUSTED_PROXIES`) passes it on, so every test
 * gets its own bucket of the API's per-IP rate limit (60 requests a minute)
 * instead of sharing one; a server that does not trust the runner ignores it.
 */
let nextClient = 0
const clientAddress = (workerIndex: number) =>
  `198.18.${workerIndex % 256}.${nextClient++ % 256}`

/** One expected charge the statement should have and does not (#661). */
const missingCharge = (n: number, name: string, amountCents: number) => {
  const id = `00000000-0000-4000-8000-00000000000${n}`
  return {
    id,
    bookingDate: '2026-12-05',
    amountCents,
    rawLabel: name,
    categoryId: null,
    expected: { recurringItemId: id, name, on: '2026-12-05' },
  }
}

/** A statement waiting for its confirmation, made up (synthetic data). */
const EXPECTED_REVIEW = {
  id: '00000000-0000-4000-8000-000000000000',
  accountId: '00000000-0000-4000-8000-000000000009',
  accountName: 'Compte courant',
  source: 'standard_csv',
  profileId: null,
  profileName: null,
  fileName: 'releve.csv',
  status: 'pending',
  periodStart: '2026-12-01',
  periodEnd: '2026-12-20',
  counts: {
    rows: 1,
    new: 1,
    duplicates: 0,
    conflicts: 0,
    issues: 0,
    inserted: 0,
    skipped: 0,
  },
  createdAt: '2026-12-21T09:00:00.000Z',
  committedAt: null,
  alreadyImported: null,
  undo: null,
  preview: {
    previousBalanceCents: 100000,
    continuity: {
      checked: false,
      ok: true,
      order: 'unknown',
      gaps: [],
      openingMismatch: null,
    },
    issues: [],
    ignoredColumns: [],
    rows: [
      {
        index: 0,
        lineNumber: 2,
        bookingDate: '2026-12-20',
        valueDate: null,
        amountCents: -1234,
        balanceAfterCents: null,
        rawLabel: 'CB BOULANGERIE',
        merchant: 'Boulangerie',
        status: 'new',
        conflictReason: null,
        existing: null,
        categoryId: null,
        ruleId: null,
        kind: 'expense',
        needsReview: true,
        manualMatch: null,
        fixedFrom: null,
      },
    ],
    unmatchedManual: [],
    missingExpected: [
      missingCharge(1, 'Assurance habitation', -1790),
      missingCharge(2, 'Assurance mobile', -1200),
    ],
  },
}

type Step = (page: Page) => Promise<void>
type Scenario = {
  name: string
  /** Path, or account type for `/accounts/$accountId`. */
  path: string
  account?: string
  signedIn?: boolean
  step?: Step
}

/**
 * Theme and sign-out: « Se déconnecter ? » from Réglages on a phone (#714),
 * the header's account menu (#386) on a wide page (landscape), the only
 * place each width has them.
 */
const openSignOut: Step = async (page) => {
  const row = page.getByRole('button', { name: 'Se déconnecter' })
  const phone = await row.isVisible()
  const button = phone ? row : page.getByRole('button', { name: /^Compte, / })
  const dialog = page.getByRole('dialog', {
    name: phone ? 'Se déconnecter ?' : 'Compte',
  })
  // A tap before hydration does nothing (the server's button): tap again.
  await expect(async () => {
    if (!(await dialog.isVisible())) await button.click()
    await dialog.waitFor({ timeout: 2_000 })
  }).toPass({ timeout: 20_000 })
}
const clickFirst =
  (name: RegExp): Step =>
  async (page) => {
    await page.getByRole('button', { name }).first().click()
  }
/**
 * Starts selecting operations as a phone does: a long press on the first
 * row (no « Sélectionner » button under 672px), which ticks it.
 */
const longPressFirstRow: Step = async (page) => {
  const row = page.getByRole('button', { name: /^Modifier / }).first()
  await row.waitFor()
  await row.dispatchEvent('pointerdown', { button: 0, pointerType: 'touch' })
  await page
    .getByRole('checkbox', { name: /^Sélectionner / })
    .first()
    .waitFor()
}
/**
 * Runs a page action (`PageHeader`): an item of the header's « Actions de la
 * page » menu (« ⋮ », every width since #386), or a button of the page.
 */
const pageAction =
  (name: RegExp): Step =>
  async (page) => {
    const button = page.getByRole('button', { name }).first()
    const more = page.getByRole('button', { name: 'Actions de la page' })
    // The menu reaches the header once the page is hydrated.
    await button.or(more).first().waitFor()
    if (await button.isVisible()) return button.click()
    await more.click()
    await page.getByRole('menuitem', { name }).first().click()
  }
const openPageActions: Step = async (page) => {
  await page.getByRole('button', { name: 'Actions de la page' }).click()
  await page.getByRole('menu').waitFor()
}

async function openExpenseSheet(page: Page) {
  // An item of the page's « ⋮ » since #386.
  await pageAction(/^Ajouter une dépense$/)(page)
  await page.getByRole('dialog').waitFor()
}

async function openPaidForMe(page: Page) {
  await pageAction(/^Quelqu’un a payé pour moi$/)(page)
  await page.getByRole('dialog').waitFor()
}

/** Two PDFs added on Relevés (#1647): « Documents importés » lists them. */
async function addDocuments(page: Page) {
  await page.getByLabel('Fichier CSV ou PDF').setInputFiles(
    ['fiche.pdf', 'Attestation-de-responsabilite-civile.pdf'].map((name) => ({
      name,
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4'),
    })),
  )
  await page
    .getByRole('heading', { level: 1, name: 'Documents importés' })
    .waitFor()
}

const SCENARIOS: Array<Scenario> = [
  { name: 'auth', path: '/auth', signedIn: false },
  {
    name: 'auth-forgot',
    path: '/auth',
    signedIn: false,
    // The password form is behind « Mot de passe » (passkey first).
    step: async (page) => {
      await page.getByRole('button', { name: /^Mot de passe$/ }).click()
      await clickFirst(/oubli/i)(page)
    },
  },
  { name: 'dashboard', path: '/dashboard' },
  {
    name: 'dashboard-expense-sheet',
    path: '/dashboard',
    step: openExpenseSheet,
  },
  {
    // The steps of the expense sheet (#245, a full page since #385): the
    // amount first, typed in its field...
    name: 'dashboard-expense-amount',
    path: '/dashboard',
    step: async (page) => {
      await openExpenseSheet(page)
      await page.keyboard.type('12,5')
    },
  },
  {
    // ...« Suivant » with no shortcut tapped: every category as discs,
    // still the first step (#1231)...
    name: 'dashboard-expense-category',
    path: '/dashboard',
    step: async (page) => {
      await openExpenseSheet(page)
      await page.keyboard.type('12,5')
      await page.getByRole('button', { name: 'Suivant' }).click()
    },
  },
  {
    // ...then the details: the day strip and the accounts (#398)...
    name: 'dashboard-expense-details',
    path: '/dashboard',
    step: async (page) => {
      await openExpenseSheet(page)
      await page.keyboard.type('12,5')
      await page.getByRole('button', { name: 'Suivant' }).click()
      await page.getByRole('button', { name: 'Suivant' }).click()
    },
  },
  {
    // ...and the options.
    name: 'dashboard-expense-options',
    path: '/dashboard',
    step: async (page) => {
      await openExpenseSheet(page)
      await page.keyboard.type('12,5')
      await page.getByRole('button', { name: 'Suivant' }).click()
      await page.getByRole('button', { name: 'Suivant' }).click()
      // Adding has three steps since #1231.
      await page.getByRole('button', { name: /^3\. Options/ }).click()
    },
  },
  { name: 'net-worth', path: '/net-worth' },
  // The phone's Menu screen, opened from the tab bar (#709).
  { name: 'shell-menu', path: '/menu' },
  { name: 'transactions', path: '/transactions?month=all' },
  // Filters set: the count down on phones, the tinted controls (#406).
  {
    name: 'transactions-filtered',
    path: '/transactions?month=all&kind=expense&oneOff=true',
  },
  {
    // The « Filtres » sheet, opened from inside the search (#406).
    name: 'transactions-filters',
    path: '/transactions?month=all&kind=expense',
    step: async (page) => {
      // A wide page (landscape) has the filters in its toolbar instead.
      const filters = page.getByRole('button', { name: /^Filtres/ })
      if (!(await filters.isVisible())) return
      await filters.click()
      await page.getByRole('dialog').waitFor()
    },
  },
  {
    name: 'transactions-editor',
    path: '/transactions?month=all',
    step: async (page) => {
      await clickFirst(/^Modifier /)(page)
      await page.getByRole('dialog').waitFor()
    },
  },
  {
    // The editor's day strip (#398).
    name: 'transactions-editor-details',
    path: '/transactions?month=all',
    step: async (page) => {
      // The four newest rows are the demo's payments captured on the
      // phone (#1017, `demo-capture.ts`), still without a category: their
      // editor opens on it, « Détails » shut. The fifth is a bank row.
      await page
        .getByRole('button', { name: /^Modifier / })
        .nth(4)
        .click()
      await page.getByRole('dialog').waitFor()
      // An edit has one screen (#1246): « Jour › » opens the day and account.
      const back = page.getByRole('button', { name: 'Retour à l’opération' })
      if (await back.count()) await back.click()
      await page.getByRole('button', { name: /^Jour/ }).click()
    },
  },
  {
    name: 'transactions-add',
    path: '/transactions?month=all',
    step: async (page) => {
      // « Ajouter une opération » became one item per kind (#386).
      await pageAction(/^Ajouter un revenu$/)(page)
      await page.getByRole('dialog').waitFor()
    },
  },
  {
    name: 'transactions-bulk',
    path: '/transactions?month=all',
    step: longPressFirstRow,
  },
  { name: 'review', path: '/transactions?review=true&month=all' },
  {
    name: 'review-bulk',
    path: '/transactions?review=true&month=all',
    step: longPressFirstRow,
  },
  { name: 'budget', path: '/budget' },
  {
    name: 'budget-editor',
    path: '/budget',
    step: async (page) => {
      await pageAction(/^Ajouter un budget$/)(page)
      await page.getByRole('dialog').waitFor()
    },
  },
  {
    // A budget's « Dépense » tile: tap the row, then the tile of its sheet
    // (E, 2026-12-15), an expense in its category.
    name: 'budget-add-expense',
    path: '/budget',
    step: async (page) => {
      const row = page.getByRole('button', { name: /, actions$/ }).first()
      const add = page
        .getByRole('button', { name: /^Ajouter une dépense / })
        .first()
      // A tap before hydration does nothing (the server's row): tap again. On
      // a slow runner a second tap can close the sheet it just opened: the
      // tile's own click is tried again with it.
      await expect(async () => {
        if (!(await add.isVisible())) await row.click()
        await add.click({ timeout: 2_000 })
      }).toPass({ timeout: 20_000 })
      await page.getByRole('dialog').waitFor()
    },
  },
  { name: 'month-review', path: '/month-review' },
  { name: 'subscriptions', path: '/subscriptions' },
  { name: 'year-ahead', path: '/subscriptions/year' },
  { name: 'reserves', path: '/reserves' },
  {
    // An amount between its − / + keys: it has no width of its own, and was
    // drawn at 0px once (#1631).
    name: 'reserves-month',
    path: '/reserves',
    step: async (page) => {
      const amount = page.getByRole('textbox', { name: /chaque mois$/ })
      // A tap before hydration does nothing: tap again.
      await expect(async () => {
        if (!(await page.getByRole('dialog').isVisible()))
          await clickFirst(/^Chaque mois/)(page)
        await expect(amount).toBeVisible({ timeout: 2_000 })
      }).toPass({ timeout: 20_000 })
    },
  },
  {
    // One account at a time, the others' badges beside it (#1635).
    name: 'accounts-balances',
    path: '/accounts?soldes=1',
    step: async (page) => {
      await expect(
        page.getByRole('textbox', { name: /^Solde de/ }),
      ).toBeVisible()
    },
  },
  { name: 'crypto', path: '/crypto' },
  {
    name: 'crypto-holding-editor',
    path: '/crypto',
    step: async (page) => {
      await pageAction(/^Ajouter des cryptos$/)(page)
      await page.getByRole('dialog').waitFor()
    },
  },
  { name: 'owed', path: '/owed' },
  {
    // « Quelqu’un a payé pour moi » in the « + » flow (#1270): who paid, then my part.
    name: 'owed-paid-for-me',
    path: '/owed',
    step: openPaidForMe,
  },
  {
    name: 'owed-paid-for-me-share',
    path: '/owed',
    step: async (page) => {
      await openPaidForMe(page)
      const dialog = page.getByRole('dialog')
      await dialog
        .getByRole('radio', { name: /Sam|Camille|Alex/ })
        .first()
        .click()
      await dialog.getByRole('textbox', { name: 'Montant' }).fill('60')
      const list = dialog.getByRole('radiogroup', { name: 'Catégorie' })
      await list.getByRole('radio').first().click()
      await dialog.getByRole('button', { name: 'Suivant', exact: true }).click()
      await dialog.getByRole('button', { name: /^Je dois à/ }).click()
      await dialog.getByRole('switch', { name: /Chaque mois/ }).click()
      await dialog.getByRole('radiogroup', { name: 'À partir de' }).waitFor()
    },
  },
  { name: 'import', path: '/import' },
  {
    // One account's statements: its months, gaps and imports.
    name: 'import-account',
    path: '/import',
    step: async (page) => {
      await page.locator('a[href^="/import/account/"]').first().click()
      await page.getByRole('list', { name: 'Mois importés' }).waitFor()
    },
  },
  {
    // « Documents importés » (#1647): full screen, no tab bar.
    name: 'import-documents',
    path: '/import',
    step: addDocuments,
  },
  {
    // « Ranger » (#1647): a document nothing recognised, its place asked.
    name: 'import-filing',
    path: '/import',
    step: async (page) => {
      await page.route('**/api/imports/identify', (route) =>
        route.fulfill({ json: { kind: 'unknown', statements: [] } }),
      )
      await addDocuments(page)
      await page.getByRole('button', { name: 'Continuer' }).click()
      await page.getByRole('radio', { name: 'Justificatif' }).click()
    },
  },
  {
    // « Quelle opération ? » (#1647): the receipt's operation and its filters.
    name: 'import-operation',
    path: '/import',
    step: async (page) => {
      await page.route('**/api/imports/identify', (route) =>
        route.fulfill({ json: { kind: 'unknown', statements: [] } }),
      )
      await addDocuments(page)
      await page.getByRole('button', { name: 'Continuer' }).click()
      await page.getByRole('radio', { name: 'Justificatif' }).click()
      await page.getByRole('button', { name: /Quelle opération/ }).click()
      const dialog = page.getByRole('dialog')
      await dialog.getByRole('button', { name: /€/ }).first().waitFor()
    },
  },
  {
    // Several files at once (#1648): a payslip open, a PDF nothing reads.
    name: 'import-next',
    path: '/import',
    step: async (page) => {
      // By its name: the two are read at once, in no set order.
      await page.route('**/api/imports/identify', (route) =>
        route.fulfill({
          json: {
            kind: route.request().postDataBuffer()?.includes('fiche.pdf')
              ? 'payslip'
              : 'unknown',
            statements: [],
          },
        }),
      )
      // The API reads so many a minute: many runs at once would wait.
      await page.route('**/api/payslips/read', (route) =>
        route.fulfill({ status: 400, json: { message: 'Unreadable' } }),
      )
      // The statement nothing reads is kept: not in the demo's vault.
      await page.route('**/api/documents', (route) =>
        route.request().method() === 'POST'
          ? route.fulfill({ status: 201, json: {} })
          : route.fallback(),
      )
      await addDocuments(page)
      await page.getByRole('button', { name: 'Continuer' }).click()
      await page.getByRole('button', { name: 'Suivant' }).click()
      await page.getByRole('radio', { name: 'Relevé' }).click()
      await page.getByRole('radio', { name: 'Compte courant' }).click()
      await page.getByRole('button', { name: 'Terminer' }).click()
      await page.getByRole('heading', { level: 1, name: 'La suite' }).waitFor()
      await page.getByRole('button', { name: 'Lire la fiche' }).waitFor()
    },
  },
  // The vault, closed (#789): opening it needs a fresh sign-in.
  { name: 'documents', path: '/documents' },
  {
    name: 'import-preview',
    path: '/import',
    step: async (page) => {
      // Only when an import waits for its preview (none in the demo data).
      const resume = page.getByRole('button', { name: /^Reprendre$/ }).first()
      test.skip(!(await resume.isVisible()), 'No import to resume')
      await resume.click()
      await page.getByRole('button', { name: /^(Ajouter l|Valider)/ }).waitFor()
    },
  },
  {
    // A statement missing two expected charges (#1472, #1649): a pile, each
    // card answered in turn. The preview is made up here, the demo data has
    // none waiting.
    name: 'import-review-expected',
    path: '/import',
    step: async (page) => {
      await page.route(`**/api/imports/${EXPECTED_REVIEW.id}`, (route) =>
        route.request().method() === 'GET'
          ? route.fulfill({ json: EXPECTED_REVIEW })
          : route.abort(),
      )
      await page.goto(`/import/${EXPECTED_REVIEW.id}`)
      const answers = (name: string) =>
        page.getByRole('group', { name: `Réponse pour ${name}` })
      const first = answers('Assurance habitation')
      const last = answers('Assurance mobile')
      // A tap before hydration does nothing: tap again.
      await expect(async () => {
        // Answered already, on a slow machine: the first card is gone.
        if (!(await last.isVisible()))
          await first
            .getByRole('button', { name: 'Résilier' })
            .click({ timeout: 2_000 })
        await expect(last).toBeVisible({ timeout: 2_000 })
      }).toPass({ timeout: 20_000 })
      // The answer taken back brings the first card again, then the last one
      // stays, under « Revenir ».
      await page.getByRole('button', { name: 'Revenir' }).click()
      await expect(last).toBeHidden()
      await first.getByRole('button', { name: 'Résilier' }).click()
      await expect(last).toBeVisible()
    },
  },
  { name: 'accounts', path: '/accounts' },
  { name: 'accounts-actions', path: '/accounts', step: openPageActions },
  { name: 'settings', path: '/settings' },
  { name: 'settings-sign-out', path: '/settings', step: openSignOut },
  { name: 'settings-account', path: '/settings/account' },
  { name: 'settings-appearance', path: '/settings/appearance' },
  { name: 'settings-modules', path: '/settings/modules' },
  { name: 'settings-security', path: '/settings/security' },
  { name: 'assistants', path: '/assistants' },
  { name: 'settings-danger', path: '/settings/danger' },
  ...[
    'checking',
    'savings',
    'brokerage',
    'securities',
    'life_insurance',
    'crypto',
  ].map((type) => ({
    name: `account-${type}`,
    path: '/accounts',
    account: type,
  })),
  {
    // A PEA's lines, every one unfolded (#413).
    name: 'account-brokerage-lines',
    path: '/accounts',
    account: 'brokerage',
    step: async (page) => {
      const folded = page
        .getByRole('region', { name: 'Lignes' })
        .locator('button[aria-expanded="false"]')
      while ((await folded.count()) > 0) await folded.first().click()
    },
  },
  // « Plus d’informations » (#447), then one of its screens: the values
  // (#420) of an investment and a bank account's statement balances.
  ...(
    [
      ['life_insurance', 'Historique des valeurs'],
      ['checking', 'Soldes de relevés'],
    ] as const
  ).map(([type, label]) => ({
    name: `account-${type}-details`,
    path: '/accounts',
    account: type,
    step: async (page: Page) => {
      const details = page.getByRole('region', {
        name: 'Plus d’informations',
      })
      await details
        .getByRole('button', { name: new RegExp(`^${label}`) })
        .click()
      await page.getByRole('dialog', { name: label }).waitFor()
    },
  })),
  // The rows that go to a page (#1277), opened on the account.
  ...(
    [
      ['Relevés', '/import'],
      ['Abonnements', '/subscriptions'],
    ] as const
  ).map(([label, path]) => ({
    name: `account-checking${path.replace('/', '-')}`,
    path: '/accounts',
    account: 'checking',
    step: async (page: Page) => {
      await page
        .getByRole('region', { name: 'Plus d’informations' })
        .getByRole('link', { name: new RegExp(`^${label}`) })
        .click()
      await page.waitForURL(`**${path}?account=*`)
      await page.getByRole('heading', { level: 1, name: label }).waitFor()
    },
  })),
  // A wallet crypto account has its own page body (#269, #294).
  { name: 'account-wallet', path: '/accounts', account: 'wallet' },
  {
    // Every asset and the values unfolded.
    name: 'account-wallet-open',
    path: '/accounts',
    account: 'wallet',
    step: async (page) => {
      const folded = page.locator(
        '[role="region"] button[aria-expanded="false"]',
      )
      while ((await folded.count()) > 0) await folded.first().click()
    },
  },
  {
    // One key's screen (#294).
    name: 'account-wallet-key',
    path: '/accounts',
    account: 'wallet',
    step: async (page) => {
      await page
        .getByRole('region', { name: 'Clés et jetons' })
        .getByRole('button')
        .first()
        .click()
      await page.getByRole('dialog').waitFor()
    },
  },
]

type Issue = {
  tag: string
  text: string
  w: number
  h: number
  /** What a probe that missed the target landed on (#953). */
  under?: string
}

/** Runs in the page: overflow, small hit areas and small form fonts. */
function auditPage(min: { target: number; font: number; width: number }) {
  const doc = document.documentElement
  // The signed-in pages scroll in their own area, not the document (#418).
  const scroller = document.getElementById('app-scroll')
  const describe = (el: Element) =>
    (
      el.getAttribute('aria-label') ??
      ((el as HTMLElement).innerText || el.getAttribute('name') || '')
    )
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 60) ||
    `<${el.getAttribute('data-slot') ?? el.getAttribute('role') ?? ''} ${(el.getAttribute('class') ?? '').slice(0, 50)}>`
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return false
    const s = getComputedStyle(el)
    if (s.visibility === 'hidden' || s.display === 'none') return false
    // Visually hidden until focused (`sr-only`: the skip link, a way back
    // before hydration): not a target nor a text box on screen.
    if (s.clipPath === 'inset(50%)') return false
    // The content of a folded <details> is not rendered (its summary is).
    const folded = el.closest('details:not([open])')
    if (folded && !folded.querySelector(':scope > summary')?.contains(el))
      return false
    return !el.closest('[aria-hidden="true"],[inert],.tsqd-parent-container')
  }
  // Hit area: probe points half a target away from the centre in the four
  // directions (clamped to the viewport); each must land on the control.
  // Returns null when every probe lands on the control, else what the first
  // probe that missed landed on, to tell a small box from a covered one.
  const missed = (el: Element): string | null => {
    el.scrollIntoView({ block: 'center', inline: 'center' })
    const r = el.getBoundingClientRect()
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    const d = min.target / 2 - 1
    const probes: Array<[string, number, number]> = [
      ['left', cx - d, cy],
      ['right', cx + d, cy],
      ['top', cx, cy - d],
      ['bottom', cx, cy + d],
    ]
    for (const [side, x, y] of probes) {
      const px = Math.min(Math.max(x, 0), innerWidth - 1)
      const py = Math.min(Math.max(y, 0), innerHeight - 1)
      const at = document.elementFromPoint(px, py)
      if (at && (el === at || el.contains(at))) continue
      // A <label> wrapping or pointing at the control also activates it.
      const label = at?.closest('label')
      if (label && (label.contains(el) || label.htmlFor === el.id)) continue
      const box = el.getBoundingClientRect()
      return `${side} on ${at ? `<${at.tagName.toLowerCase()}> ${describe(at)}` : 'nothing'} at ${Math.round(px)},${Math.round(py)}, box ${Math.round(box.top)}–${Math.round(box.bottom)}, view ${innerHeight}`
    }
    return null
  }
  const selector = [
    'a[href]',
    'button',
    'input:not([type=hidden])',
    'select',
    'textarea',
    'summary',
    '[role=button]',
    '[role=checkbox]',
    '[role=switch]',
    '[role=tab]',
    '[role=radio]',
    '[role=combobox]',
    '[role=menuitem]',
    '[role=option]',
    '[role=slider]',
  ].join(',')
  const smallTargets: Array<Issue> = []
  const smallInputs: Array<Issue> = []
  const scrollY = window.scrollY
  const scrollerTop = scroller?.scrollTop ?? 0
  for (const el of document.querySelectorAll(selector)) {
    if (!visible(el)) continue
    // Disabled controls are exempt (and ignore pointer events anyway).
    if (el.matches(':disabled,[aria-disabled="true"],[data-disabled]')) continue
    // The testers' tab (#1845): against the edge, which stops the finger, and
    // narrow so that it takes nothing from the keys beside it.
    if (el.closest('[data-over-panels]')) continue
    // Native inputs visually replaced by a styled sibling are measured there.
    if (el instanceof HTMLInputElement && getComputedStyle(el).opacity === '0')
      continue
    el.scrollIntoView({ block: 'center', inline: 'center' })
    const r = el.getBoundingClientRect()
    // Behind an open popover or dialog: not reachable now, not too small.
    const front = document.elementFromPoint(
      r.left + r.width / 2,
      r.top + r.height / 2,
    )
    if (
      front &&
      !el.contains(front) &&
      front.closest('[data-radix-popper-content-wrapper],[role=dialog]')
    )
      continue
    // Partly under an open popover (the account menu, #386): not reachable
    // either until it closes.
    const under = [
      ...document.querySelectorAll('[data-radix-popper-content-wrapper]'),
    ].some((popper) => {
      if (popper.contains(el)) return false
      const p = popper.getBoundingClientRect()
      return (
        r.bottom > p.top &&
        r.top < p.bottom &&
        r.right > p.left &&
        r.left < p.right
      )
    })
    if (under) continue
    const miss = missed(el)
    if (miss)
      smallTargets.push({
        tag: el.tagName.toLowerCase(),
        text: describe(el),
        w: Math.round(r.width),
        h: Math.round(r.height),
        under: miss,
      })
    if (el.matches('input,select,textarea,[contenteditable]')) {
      const size = parseFloat(getComputedStyle(el).fontSize)
      if (size < min.font)
        smallInputs.push({
          tag: el.tagName.toLowerCase(),
          text: describe(el) || (el as HTMLInputElement).placeholder,
          w: size,
          h: 0,
        })
    }
  }
  // A tap area (`touch-hitbox`, an invisible ::after) hung on an ancestor
  // because its control is not positioned: it covers the page and takes the
  // clicks of everything under it (#1472).
  const looseHitAreas: Array<Issue> = []
  for (const el of document.querySelectorAll('body *')) {
    if (
      !el.matches("[class*='touch-hitbox']") &&
      !el.parentElement?.matches("[class*=':touch-hitbox']")
    )
      continue
    if (!visible(el)) continue
    const after = getComputedStyle(el, '::after')
    if (after.content === 'none' || after.position !== 'absolute') continue
    if (getComputedStyle(el).position !== 'static') continue
    const r = el.getBoundingClientRect()
    looseHitAreas.push({
      tag: el.tagName.toLowerCase(),
      text: describe(el),
      w: Math.round(r.width),
      h: Math.round(r.height),
    })
  }
  // Text wider than its box (e.g. an amount that cannot wrap), unless the box
  // scrolls or truncates with an ellipsis on purpose.
  const overflowingText: Array<Issue> = []
  for (const el of document.querySelectorAll<HTMLElement>('body *')) {
    if (!(el instanceof HTMLElement) || !visible(el)) continue
    const ownText = [...el.childNodes].some(
      (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
    )
    if (!ownText || el.clientWidth <= 1) continue
    const style = getComputedStyle(el)
    if (style.position === 'absolute' && style.clip !== 'auto') continue // sr-only
    if (['auto', 'scroll'].includes(style.overflowX)) continue
    if (style.textOverflow === 'ellipsis') continue
    if (el.closest('[data-slot=table-container]')) continue
    // The trend's value above a month's bar floats over the next months on
    // purpose: at 320px a column is narrower than « 1 k € » (#290, #410).
    if (el.closest('[data-slot=trend-value]')) continue
    // A count astride the label's corner (« Opérations 9 », #505) sticks
    // out on purpose: the label is measured without it.
    const badges = [
      ...el.querySelectorAll<HTMLElement>(
        '[data-slot=count-pill],[data-slot=notification-count],[data-slot=notification-dot]',
      ),
    ].filter((badge) => getComputedStyle(badge).position === 'absolute')
    const displays = badges.map((badge) => badge.style.display)
    for (const badge of badges) badge.style.display = 'none'
    // Wider than itself, or sticking out of its parent's content box.
    let out = style.display !== 'inline' && el.scrollWidth > el.clientWidth + 1
    badges.forEach((badge, i) => (badge.style.display = displays[i] ?? ''))
    // Nearest box that lays it out (skip inline / inline-flex wrappers, and
    // `display: contents` ones, which have no box: a grid's row, #684).
    let parent = el.parentElement
    while (
      parent &&
      /^(inline|contents)/.test(getComputedStyle(parent).display)
    )
      parent = parent.parentElement
    if (!out && parent) {
      const ps = getComputedStyle(parent)
      if (!['auto', 'scroll'].includes(ps.overflowX)) {
        const pr = parent.getBoundingClientRect()
        const r = el.getBoundingClientRect()
        out =
          r.right > pr.right - parseFloat(ps.paddingRight) + 1 ||
          r.left < pr.left + parseFloat(ps.paddingLeft) - 1
      }
    }
    if (!out) continue
    overflowingText.push({
      tag: el.tagName.toLowerCase(),
      text: describe(el),
      w: el.clientWidth,
      h: el.scrollWidth,
    })
  }
  // A sheet or dialog that scrolls sideways inside itself (a field wider
  // than the screen): the page does not, but the finger can pan it (#196).
  // Rows of chips that scroll sideways on purpose are short: left out.
  const dialogOverflow = [
    ...document.querySelectorAll<HTMLElement>('[role=dialog], [role=dialog] *'),
  ]
    .filter((el) => {
      if (!visible(el) || el.clientHeight < 120) return false
      const { overflowX } = getComputedStyle(el)
      return (
        ['auto', 'scroll'].includes(overflowX) &&
        el.scrollWidth > el.clientWidth + 1
      )
    })
    .map((el) => describe(el))
  window.scrollTo(0, scrollY)
  if (scroller) scroller.scrollTop = scrollerTop
  // The page's area clips sideways (`overflow-x: hidden`): its content wider
  // than itself is the page scrolling horizontally.
  const pageWidth = Math.max(
    doc.scrollWidth,
    scroller ? scroller.scrollWidth - scroller.clientWidth + min.width : 0,
  )
  return {
    dialogOverflow,
    overflowingText,
    // Compared with the device width: a mobile browser widens the layout
    // viewport (innerWidth) to fit content that overflows.
    scrollWidth: pageWidth,
    innerWidth: min.width,
    overflow: pageWidth > min.width,
    smallTargets,
    smallInputs,
    looseHitAreas,
  }
}

test.describe('mobile layout', () => {
  test.skip(
    !EMAIL || !PASSWORD,
    'Set MOBILE_AUDIT_EMAIL / MOBILE_AUDIT_PASSWORD',
  )
  test.use({ actionTimeout: 10_000 })

  for (const scheme of ['light', 'dark'] as const) {
    for (const s of SCENARIOS) {
      test(`${s.name} (${scheme})`, async ({ browser }, info) => {
        // Signed in once by mobile-layout.setup.ts (login is rate limited).
        const context = await browser.newContext({
          ...info.project.use,
          storageState: s.signedIn === false ? undefined : AUDIT_STORAGE,
          extraHTTPHeaders: {
            ...info.project.use.extraHTTPHeaders,
            'X-Forwarded-For': clientAddress(info.workerIndex),
          },
        })
        const page = await context.newPage()
        await page.emulateMedia({
          colorScheme: scheme,
          reducedMotion: 'reduce',
        })
        let target = s.path
        if (s.account) {
          const accounts = JSON.parse(
            readFileSync(AUDIT_ACCOUNTS, 'utf8'),
          ) as Array<{ id: string; type: string; cryptoSource?: string }>
          const account = accounts.find((a) =>
            s.account === 'wallet'
              ? a.cryptoSource === 'wallet'
              : a.type === s.account,
          )
          test.skip(!account, `No ${s.account} account`)
          target = `/accounts/${account!.id}`
        }
        // The dev server keeps a socket open: no `networkidle`; wait for the
        // loading skeletons (aria-busy) to go away instead.
        await page.goto(target)
        await page
          .waitForFunction(() => !document.querySelector('[aria-busy="true"]'))
          .catch(() => undefined)
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(500)
        if (s.step) {
          await s.step(page)
          await page.waitForTimeout(500)
        }
        // The TanStack devtools trigger (dev server only) floats over pages.
        await page.evaluate(() => {
          for (const el of document.querySelectorAll<HTMLElement>('body *'))
            if (
              /\bgo\d{6,}/.test(String(el.className)) &&
              getComputedStyle(el).position === 'fixed'
            )
              el.style.display = 'none'
        })
        const audit = () =>
          page.evaluate(auditPage, {
            target: MIN_TARGET,
            font: MIN_INPUT_FONT,
            width: info.project.use.viewport?.width ?? 0,
          })
        let result = await audit()
        // A cold first load can still be settling (a card moving over a
        // link's probe points, #953): a small target counts only if it is
        // still there a moment later.
        if (result.smallTargets.length > 0) {
          await page.waitForTimeout(1_500)
          result = await audit()
        }
        const dir = path.join(OUT, info.project.name, scheme)
        mkdirSync(dir, { recursive: true })
        await page.screenshot({
          path: path.join(dir, `${s.name}.png`),
          fullPage: !s.step,
        })
        writeFileSync(
          path.join(dir, `${s.name}.json`),
          JSON.stringify(result, null, 2),
        )
        // What each check found, as lines for the CI summary
        // (mobile-layout.reporter.ts).
        const found: Record<Check, Array<string>> = {
          overflow: result.overflow
            ? [`page ${result.scrollWidth}px wide`]
            : [],
          dialogOverflow: result.dialogOverflow,
          smallTargets: result.smallTargets.map(
            (i) =>
              `<${i.tag}> « ${i.text} » ${i.w}×${i.h}px${i.under ? ` (${i.under})` : ''}`,
          ),
          overflowingText: result.overflowingText.map(
            (i) =>
              `<${i.tag}> « ${i.text} » ${
                i.h > i.w ? `${i.h}px in ${i.w}px` : 'out of its parent'
              }`,
          ),
          smallInputs: result.smallInputs.map(
            (i) => `<${i.tag}> « ${i.text} » ${i.w}px`,
          ),
          looseHitAreas: result.looseHitAreas.map(
            (i) => `<${i.tag}> « ${i.text} » ${i.w}×${i.h}px`,
          ),
        }
        const known = KNOWN_FAILURES[info.project.name]?.[s.name] ?? []
        const report: AuditReport = {
          page: s.name,
          path: target,
          project: info.project.name,
          viewport: info.project.use.viewport ?? null,
          scheme,
          failures: [],
          known: [],
          fixed: [],
        }
        for (const check of Object.keys(CHECKS) as Array<Check>) {
          const items = found[check]
          if (items.length === 0) {
            if (known.includes(check)) report.fixed.push(check)
            continue
          }
          const entry = { check, label: CHECKS[check], items }
          if (known.includes(check)) report.known.push(entry)
          else report.failures.push(entry)
        }
        await info.attach(AUDIT_ATTACHMENT, {
          body: JSON.stringify(report),
          contentType: 'application/json',
        })
        // A failure already in the known list (mobile-layout.known.ts) is
        // reported, not failed: only a new one fails the run.
        for (const { check, label } of report.failures)
          expect.soft(found[check], label).toEqual([])
        await context.close()
      })
    }
  }
})
