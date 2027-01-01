import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  AccountDto,
  CategorizationRuleDto,
  CategorizationRuleMatchesDto,
  CategorizationRulePreviewDto,
  CategorizationRulesInsightsDto,
  CategoryDto,
} from '#/api/types.gen'
import { pickCategory } from '#/test/category-picker'
import { RuleOverlapsPage } from './RuleOverlapsPage'
import { RulesPage } from './RulesPage'

const api = vi.hoisted(() => ({
  categorizationRulesControllerList: vi.fn(),
  categorizationRulesControllerInsights: vi.fn(),
  categorizationRulesControllerMatches: vi.fn(),
  categorizationRulesControllerCreate: vi.fn(),
  categorizationRulesControllerUpdate: vi.fn(),
  categorizationRulesControllerRemove: vi.fn(),
  categorizationRulesControllerPrefer: vi.fn(),
  categorizationRulesControllerReorder: vi.fn(),
  categorizationRulesControllerPreview: vi.fn(),
  categorizationRulesControllerApply: vi.fn(),
  categoriesControllerList: vi.fn(),
  accountsControllerList: vi.fn(),
  transactionsControllerReviewCount: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)

vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

/** Synthetic categories, accounts and rules only. */
function category(
  id: string,
  name: string,
  kind: CategoryDto['kind'],
  overrides: Partial<CategoryDto> = {},
): CategoryDto {
  return {
    id,
    slug: name.toLowerCase(),
    name,
    kind,
    color: '#2a78d6',
    icon: null,
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

const GROCERIES = category('c1', 'Courses', 'expense')
const CAFES = category('c2', 'Cafés', 'expense')
const OLD = category('c3', 'Ancienne', 'expense', {
  archivedAt: '2026-10-01T00:00:00.000Z',
})
const SALARY = category('c4', 'Salaire', 'income')

const ACCOUNT: AccountDto = {
  id: 'a1',
  name: 'Compte test',
  type: 'checking',
  institution: null,
  position: 0,
  archivedAt: null,
  balanceCents: null,
  balanceDate: null,
  cryptoSource: null,
  cryptoProvider: null,
  cryptoSyncedAt: null,
  investedBaseCents: null,
  investedBaseOn: null,
  openedOn: null,
  balanceOnly: false,
  expiresOn: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

function rule(
  id: string,
  rank: number,
  labelPattern: string,
  overrides: Partial<CategorizationRuleDto> = {},
): CategorizationRuleDto {
  return {
    id,
    position: rank,
    priority: 0,
    rank,
    enabled: true,
    matchType: 'contains',
    labelPattern,
    accountId: null,
    minAmountCents: null,
    maxAmountCents: null,
    categoryId: GROCERIES.id,
    merchant: null,
    counterpartAccountId: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

const EXPRESS = rule('r1', 0, 'FAKEMART EXPRESS', { categoryId: CAFES.id })
const FAKEMART = rule('r2', 1, 'FAKEMART', {
  accountId: ACCOUNT.id,
  minAmountCents: -5_000,
  maxAmountCents: -100,
})
const ARCHIVED = rule('r3', 2, 'FLEUR TEST', {
  categoryId: OLD.id,
  enabled: false,
})
const PAY = rule('r4', 3, 'SALAIRE TEST', { categoryId: SALARY.id })

const INSIGHTS: CategorizationRulesInsightsDto = {
  since: '2025-11-19',
  rules: [
    { ruleId: EXPRESS.id, matchCount: 12 },
    { ruleId: FAKEMART.id, matchCount: 42 },
    { ruleId: ARCHIVED.id, matchCount: 0 },
    { ruleId: PAY.id, matchCount: 1 },
  ],
  conflicts: [{ winnerRuleId: EXPRESS.id, loserRuleId: FAKEMART.id, count: 3 }],
}

const EMPTY_PREVIEW: CategorizationRulePreviewDto = {
  matched: 0,
  leavingReview: 0,
  released: 0,
  changed: 0,
  transactions: [],
  conflicts: [],
}

const ok = <T,>(data: T, status = 200) =>
  Promise.resolve({ data, response: new Response(null, { status }) })
const fail = (status: number, message: string) =>
  Promise.resolve({
    error: { message },
    response: new Response(null, { status }),
  })

function renderPage(page: ReactNode = <RulesPage />) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(<QueryClientProvider client={queryClient}>{page}</QueryClientProvider>)
}

/** `text` with non-breaking spaces inside its guillemets, as the page writes them. */
function nbsp(text: string): string {
  return text.replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»')
}

/** The action of the last success toast, as a callback. */
function lastToastAction(): () => void {
  const options = toast.success.mock.calls.at(-1)?.[1] as {
    action: { onClick: () => void }
  }
  return options.action.onClick
}

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn()
  Element.prototype.setPointerCapture = vi.fn()
  // jsdom has no PointerEvent: a MouseEvent carries clientY and button.
  if (!('PointerEvent' in globalThis)) {
    Object.assign(globalThis, {
      PointerEvent: class extends MouseEvent {
        pointerId = 1
      },
    })
  }
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })
})

beforeEach(() => {
  vi.clearAllMocks()
  api.categorizationRulesControllerList.mockImplementation(() =>
    ok([EXPRESS, FAKEMART, ARCHIVED, PAY]),
  )
  api.categorizationRulesControllerInsights.mockImplementation(() =>
    ok(INSIGHTS),
  )
  api.categoriesControllerList.mockImplementation(() =>
    ok([GROCERIES, CAFES, OLD, SALARY]),
  )
  api.accountsControllerList.mockImplementation(() => ok([ACCOUNT]))
  api.transactionsControllerReviewCount.mockImplementation(() =>
    ok({ count: 0 }),
  )
  api.categorizationRulesControllerApply.mockImplementation(() =>
    ok({ scanned: 10, matched: 8, unmatched: 2, updated: 4, manualSkipped: 1 }),
  )
  api.categorizationRulesControllerPreview.mockImplementation(() =>
    ok(EMPTY_PREVIEW),
  )
  api.categorizationRulesControllerMatches.mockImplementation(() =>
    ok({ since: '2025-11-19', total: 0, transactions: [] }),
  )
  api.categorizationRulesControllerUpdate.mockImplementation(
    ({ path, body }: { path: { id: string }; body: object }) =>
      ok({ ...FAKEMART, id: path.id, ...body }),
  )
  api.categorizationRulesControllerRemove.mockImplementation(() =>
    ok(undefined, 204),
  )
})

describe('RulesPage', () => {
  it('lists the rules, each pointing at its category, with their match counts', async () => {
    renderPage()

    const list = await screen.findByRole('list', { name: 'Règles' })
    // Expenses by category name, then income.
    expect(
      within(list)
        .getAllByRole('button')
        .map((row) => row.getAttribute('aria-label')),
    ).toEqual([
      'Libellé contient « FLEUR TEST » → Ancienne',
      'Libellé contient « FAKEMART EXPRESS » → Cafés',
      'Libellé contient « FAKEMART » → Courses',
      'Libellé contient « SALAIRE TEST » → Salaire',
    ])

    const row = within(list).getByRole('button', {
      name: 'Libellé contient « FAKEMART » → Courses',
    })
    expect(row.textContent).toContain('42 fois')
    expect(row.textContent).toContain('42 opérations')
    expect(row.textContent).toContain('compte Compte test')
    expect(row.textContent).toContain('entre -50,00')
    expect(row.textContent).toContain('Courses')

    const old = screen.getByRole('button', {
      name: 'Libellé contient « FLEUR TEST » → Ancienne',
    })
    expect(old.textContent).toContain('Jamais')
    expect(old.textContent).toContain('Aucune opération')
    expect(old.textContent).toContain('Désactivée')
    expect(old.textContent).toContain('catégorie archivée')

    // The overlaps are a page of their own, counted at the foot.
    expect(screen.queryByRole('button', { name: /Faire gagner/ })).toBeNull()
    const overlaps = screen.getByRole('link', { name: /À départager/ })
    expect(overlaps.getAttribute('href')).toBe('/rules/overlaps')
    expect(overlaps.textContent).toContain('1')

    // No manual ordering in the default view.
    expect(screen.queryByRole('button', { name: /Monter/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Descendre/ })).toBeNull()
    expect(screen.queryByTitle('Glisser pour déplacer')).toBeNull()
  })

  it('keeps the rules that have what is typed', async () => {
    const user = userEvent.setup()
    renderPage()

    const search = await screen.findByRole('searchbox', {
      name: 'Chercher une règle',
    })
    await user.type(search, 'cafés')
    expect(
      within(screen.getByRole('list', { name: 'Règles' }))
        .getAllByRole('button')
        .map((row) => row.getAttribute('aria-label')),
    ).toEqual(['Libellé contient « FAKEMART EXPRESS » → Cafés'])

    await user.clear(search)
    await user.type(search, 'rien de tel')
    expect(screen.queryByRole('list', { name: 'Règles' })).toBeNull()
    expect(screen.getByText('Aucune règle trouvée')).toBeTruthy()
  })

  it('makes the overridden rule win in one tap, then applies, with undo', async () => {
    api.categorizationRulesControllerPrefer.mockImplementation(() =>
      ok({ ...FAKEMART, priority: 1, rank: 0 }),
    )
    const user = userEvent.setup()
    renderPage(<RuleOverlapsPage />)

    const conflicts = await screen.findByRole('list', {
      name: 'Règles à départager',
    })
    expect(conflicts.textContent).toContain('3 opérations ont les deux mots')
    expect(conflicts.textContent).toContain(
      nbsp(
        '3 opérations correspondent aussi à la règle « FAKEMART » → Courses : « FAKEMART EXPRESS » → Cafés l’emporte.',
      ),
    )
    await user.click(
      within(conflicts).getByRole('button', {
        name: nbsp('Faire gagner « FAKEMART »'),
      }),
    )

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Ordre modifié',
        expect.objectContaining({ description: '4 opérations reclassées' }),
      ),
    )
    expect(api.categorizationRulesControllerPrefer).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: FAKEMART.id },
        body: { overRuleId: EXPRESS.id },
      }),
    )
    expect(api.categorizationRulesControllerApply).toHaveBeenCalledTimes(1)

    lastToastAction()()
    await waitFor(() =>
      expect(api.categorizationRulesControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: FAKEMART.id },
          body: { priority: 0 },
        }),
      ),
    )
    expect(api.categorizationRulesControllerUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: EXPRESS.id },
        body: { priority: 0 },
      }),
    )
    await waitFor(() =>
      expect(api.categorizationRulesControllerApply).toHaveBeenCalledTimes(2),
    )
  })

  it('creates a rule on one screen, with the matches shown before saving', async () => {
    const matches: CategorizationRuleMatchesDto = {
      since: '2025-11-19',
      total: 2,
      transactions: [
        {
          id: 't1',
          bookingDate: '2026-11-03',
          accountId: ACCOUNT.id,
          rawLabel: 'CB CAFE DU COIN 0311',
          merchant: null,
          amountCents: -450,
          categoryId: null,
          manual: false,
        },
        {
          id: 't2',
          bookingDate: '2026-10-20',
          accountId: ACCOUNT.id,
          rawLabel: 'CB CAFE DU COIN 2010',
          merchant: null,
          amountCents: -380,
          categoryId: GROCERIES.id,
          manual: true,
        },
      ],
    }
    api.categorizationRulesControllerMatches.mockImplementation(() =>
      ok(matches),
    )
    const created = rule('r9', 1, 'CAFE DU COIN', { categoryId: CAFES.id })
    api.categorizationRulesControllerCreate.mockImplementation(() =>
      ok(created),
    )
    const user = userEvent.setup()
    renderPage()

    await user.click(
      (await screen.findAllByRole('button', { name: 'Nouvelle règle' }))[0],
    )
    const sheet = await screen.findByRole('dialog')
    const save = within(sheet).getByRole('button', { name: 'Enregistrer' })
    expect(save).toHaveProperty('disabled', true)
    // A new rule has nothing to delete.
    expect(
      within(sheet).queryByRole('button', { name: 'Supprimer la règle' }),
    ).toBeNull()

    // The word, the matches listed live.
    await user.type(
      within(sheet).getByLabelText('Le libellé contient'),
      'CAFE DU COIN',
    )
    const found = await within(sheet).findByRole(
      'region',
      { name: 'Opérations' },
      { timeout: 2000 },
    )
    expect(found.textContent).toContain('2 sur 12 mois')
    expect(found.textContent).toContain('CB CAFE DU COIN 0311')
    expect(
      within(found).getByRole('img', {
        name: 'classée à la main, ne changera pas',
      }),
    ).toBeTruthy()
    expect(api.categorizationRulesControllerMatches).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: {
          matchType: 'contains',
          labelPattern: 'CAFE DU COIN',
          accountId: null,
          minAmountCents: null,
          maxAmountCents: null,
        },
      }),
    )

    // The category, on its own screen; a pick comes back.
    await user.click(
      within(sheet).getByRole('button', {
        name: 'Classer dans : choisir une catégorie',
      }),
    )
    await pickCategory(user, 'Cafés')
    expect(
      within(sheet).getByRole('button', { name: 'Classer dans : Cafés' }),
    ).toBeTruthy()
    await waitFor(() =>
      expect(api.categorizationRulesControllerPreview).toHaveBeenCalled(),
    )
    expect(api.categorizationRulesControllerPreview).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          labelPattern: 'CAFE DU COIN',
          categoryId: CAFES.id,
          priority: 0,
        }),
      }),
    )
    await user.click(within(sheet).getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Règle ajoutée',
        expect.objectContaining({ description: '4 opérations reclassées' }),
      ),
    )
    expect(api.categorizationRulesControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          labelPattern: 'CAFE DU COIN',
          categoryId: CAFES.id,
          matchType: 'contains',
        }),
      }),
    )
    expect(api.categorizationRulesControllerApply).toHaveBeenCalledTimes(1)

    // « Annuler » removes the new rule and applies the rules again.
    lastToastAction()()
    await waitFor(() =>
      expect(api.categorizationRulesControllerRemove).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: 'r9' } }),
      ),
    )
  })

  it('fixes an overlap from the editor, saved with the rule', async () => {
    api.categorizationRulesControllerPreview.mockImplementation(() =>
      ok({
        ...EMPTY_PREVIEW,
        matched: 5,
        conflicts: [
          { winnerRuleId: EXPRESS.id, loserRuleId: FAKEMART.id, count: 3 },
        ],
      }),
    )
    const user = userEvent.setup()
    renderPage()

    await user.click(
      await screen.findByRole('button', {
        name: 'Libellé contient « FAKEMART » → Courses',
      }),
    )
    const sheet = await screen.findByRole('dialog')
    const overlaps = await within(sheet).findByRole('region', {
      name: 'À départager',
    })
    expect(overlaps.textContent).toContain(
      nbsp(
        '3 opérations correspondent aussi à la règle « FAKEMART » → Courses : « FAKEMART EXPRESS » → Cafés l’emporte.',
      ),
    )

    await user.click(
      within(overlaps).getByRole('button', {
        name: nbsp('Faire gagner « FAKEMART »'),
      }),
    )
    await waitFor(() =>
      expect(api.categorizationRulesControllerPreview).toHaveBeenLastCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({ ruleId: FAKEMART.id, priority: 1 }),
        }),
      ),
    )
    await user.click(within(sheet).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(api.categorizationRulesControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: FAKEMART.id },
          body: expect.objectContaining({
            priority: 1,
            labelPattern: 'FAKEMART',
            accountId: ACCOUNT.id,
            minAmountCents: -5_000,
          }),
        }),
      ),
    )
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Règle enregistrée',
        expect.anything(),
      ),
    )

    // « Annuler » puts the previous rule back.
    lastToastAction()()
    await waitFor(() =>
      expect(api.categorizationRulesControllerUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({ priority: 0 }),
        }),
      ),
    )
  })

  it('shows what saving moves first, from its category to the new one', async () => {
    const transaction = {
      accountId: ACCOUNT.id,
      merchant: null,
      amountCents: -450,
    }
    api.categorizationRulesControllerMatches.mockImplementation(() =>
      ok({
        since: '2025-11-19',
        total: 9,
        transactions: [
          {
            ...transaction,
            id: 't1',
            rawLabel: 'CB FAKEMART 0311',
            bookingDate: '2026-11-03',
            categoryId: GROCERIES.id,
            manual: false,
          },
        ],
      }),
    )
    api.categorizationRulesControllerPreview.mockImplementation(() =>
      ok({
        ...EMPTY_PREVIEW,
        changed: 4,
        transactions: [
          {
            ...transaction,
            id: 't2',
            rawLabel: 'CB FAKEMART 0101',
            bookingDate: '2026-01-01',
            categoryId: CAFES.id,
            nextCategoryId: GROCERIES.id,
          },
        ],
      }),
    )
    const user = userEvent.setup()
    renderPage()

    await user.click(
      await screen.findByRole('button', {
        name: 'Libellé contient « FAKEMART » → Courses',
      }),
    )
    const sheet = await screen.findByRole('dialog')
    const operations = await within(sheet).findByRole('region', {
      name: 'Opérations',
    })
    await waitFor(() => expect(operations.textContent).toContain('4 changent'))
    const [first, second] = within(operations).getAllByRole('listitem')
    expect(
      within(first)
        .getAllByRole('img')
        .map((img) => img.getAttribute('aria-label')),
    ).toEqual(['Cafés', 'devient', 'Courses'])
    expect(second.textContent).toContain('CB FAKEMART 0311')
  })

  it('opens a setting of « Avancé » on its own screen and comes back', async () => {
    api.categorizationRulesControllerMatches.mockImplementation(() =>
      ok({ since: '2025-11-19', total: 0, transactions: [] }),
    )
    const user = userEvent.setup()
    renderPage()

    await user.click(
      await screen.findByRole('button', {
        name: 'Libellé contient « FAKEMART » → Courses',
      }),
    )
    const sheet = await screen.findByRole('dialog')
    const inSheet = within(sheet)
    expect(
      inSheet.getByRole('button', { name: /^Compte/ }).textContent,
    ).toContain('Compte test')

    await user.click(inSheet.getByRole('button', { name: /^Montant/ }))
    // -50 € to -1 €: money out from 1 to 50 €, typed unsigned (#326).
    expect(inSheet.getByLabelText('Au moins')).toHaveProperty('value', '1')
    expect(inSheet.getByLabelText('Au plus')).toHaveProperty('value', '50')
    expect(inSheet.getByRole('radio', { name: 'Sortie' })).toBeChecked()

    // A range that makes no sense stays on its screen, with why.
    await user.clear(inSheet.getByLabelText('Au moins'))
    await user.type(inSheet.getByLabelText('Au moins'), '80')
    await user.click(inSheet.getByRole('button', { name: 'OK' }))
    expect(sheet.textContent).toContain('Le minimum est trop grand.')

    await user.clear(inSheet.getByLabelText('Au moins'))
    await user.click(inSheet.getByRole('button', { name: 'OK' }))
    // A choice in a list comes back by itself.
    await user.click(inSheet.getByRole('button', { name: /^Compte/ }))
    await user.click(inSheet.getByRole('radio', { name: 'Tous les comptes' }))
    await user.click(inSheet.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(api.categorizationRulesControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            accountId: null,
            minAmountCents: -5_000,
            maxAmountCents: 0,
          }),
        }),
      ),
    )
  })

  it('shows why the preview failed', async () => {
    api.categorizationRulesControllerPreview.mockImplementation(() =>
      fail(400, 'labelPattern is not a valid regular expression: oops'),
    )
    const user = userEvent.setup()
    renderPage()

    await user.click(
      await screen.findByRole('button', {
        name: 'Libellé contient « SALAIRE TEST » → Salaire',
      }),
    )
    const sheet = await screen.findByRole('dialog')
    expect((await within(sheet).findByRole('alert')).textContent).toBe(
      'Expression régulière invalide',
    )
  })

  it('deletes a rule after confirmation, with undo', async () => {
    api.categorizationRulesControllerCreate.mockImplementation(() => ok(PAY))
    const user = userEvent.setup()
    renderPage()

    await user.click(
      await screen.findByRole('button', {
        name: 'Libellé contient « SALAIRE TEST » → Salaire',
      }),
    )
    const sheet = await screen.findByRole('dialog')
    await user.click(
      within(sheet).getByRole('button', { name: 'Supprimer la règle' }),
    )
    const confirm = await screen.findByRole('dialog', {
      name: 'Supprimer la règle\u00a0?',
    })
    await user.click(within(confirm).getByRole('button', { name: 'Supprimer' }))

    await waitFor(() =>
      expect(api.categorizationRulesControllerRemove).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: PAY.id } }),
      ),
    )
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Règle supprimée',
        expect.anything(),
      ),
    )
    lastToastAction()()
    await waitFor(() =>
      expect(api.categorizationRulesControllerCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            labelPattern: 'SALAIRE TEST',
            categoryId: SALARY.id,
            priority: 0,
          }),
        }),
      ),
    )
  })

  it('lists the evaluation order under « Avancé », each rule opening its editor', async () => {
    const user = userEvent.setup()
    renderPage()

    const order = await screen.findByRole('list', {
      name: 'Ordre d’évaluation',
    })
    const rows = within(order)
      .getAllByRole('button')
      .filter(
        (button) => !button.getAttribute('aria-label')?.startsWith('Déplacer'),
      )
    expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual([
      '1. Libellé contient « FAKEMART EXPRESS » → Cafés',
      '2. Libellé contient « FAKEMART » → Courses',
      '3. Libellé contient « FLEUR TEST » → Ancienne',
      '4. Libellé contient « SALAIRE TEST » → Salaire',
    ])
    expect(rows[2].textContent).toContain('Désactivée')
    expect(rows[0].textContent).not.toContain('priorité')

    await user.click(screen.getByText('Avancé'))
    await user.click(rows[1])
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByLabelText('Le libellé contient')).toHaveProperty(
      'value',
      'FAKEMART',
    )
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await user.click(
      screen.getByRole('button', { name: 'Réappliquer toutes les règles' }),
    )
    const confirm = await screen.findByRole('dialog', {
      name: 'Réappliquer toutes les règles\u00a0?',
    })
    await user.click(
      within(confirm).getByRole('button', { name: 'Réappliquer' }),
    )
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('4 opérations mises à jour'),
    )
  })
})

describe('RulesPage evaluation order, by hand', () => {
  const order = [EXPRESS, FAKEMART, ARCHIVED, PAY].map((r) => r.id)

  beforeEach(() => {
    api.categorizationRulesControllerReorder.mockImplementation(
      ({ body }: { body: { ids: string[] } }) =>
        ok(
          body.ids.map((id, rank) => ({
            ...[EXPRESS, FAKEMART, ARCHIVED, PAY].find((r) => r.id === id)!,
            rank,
          })),
        ),
    )
  })

  it('moves a rule with the arrow keys, applies, then undoes', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(
      await screen.findByRole('button', { name: 'Changer l’ordre' }),
    )
    const handle = await screen.findByRole('button', {
      name: 'Déplacer « SALAIRE TEST », rang 4',
    })
    handle.focus()
    await user.keyboard('{ArrowUp}')

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Ordre modifié',
        expect.objectContaining({ description: '4 opérations reclassées' }),
      ),
    )
    expect(api.categorizationRulesControllerReorder).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { ids: [EXPRESS.id, FAKEMART.id, PAY.id, ARCHIVED.id] },
      }),
    )
    expect(api.categorizationRulesControllerApply).toHaveBeenCalledTimes(1)

    lastToastAction()()
    await waitFor(() =>
      expect(api.categorizationRulesControllerReorder).toHaveBeenLastCalledWith(
        expect.objectContaining({ body: { ids: order } }),
      ),
    )
  })

  it('moves a rule by dragging its handle', async () => {
    renderPage()
    const list = await screen.findByRole('list', { name: 'Ordre d’évaluation' })
    // Rows 40px high, one under the other.
    within(list)
      .getAllByRole('listitem')
      .forEach((row, index) => {
        row.getBoundingClientRect = () =>
          ({ top: index * 40, height: 40, bottom: index * 40 + 40 }) as DOMRect
      })
    fireEvent.click(screen.getByRole('button', { name: 'Changer l’ordre' }))
    const handle = screen.getByRole('button', {
      name: 'Déplacer « FAKEMART EXPRESS », rang 1',
    })

    fireEvent.pointerDown(handle, { clientY: 20, button: 0 })
    // Past the middle of the third row: lands third.
    fireEvent.pointerMove(handle, { clientY: 105 })
    fireEvent.pointerUp(handle, { clientY: 105 })

    await waitFor(() =>
      expect(api.categorizationRulesControllerReorder).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { ids: [FAKEMART.id, ARCHIVED.id, EXPRESS.id, PAY.id] },
        }),
      ),
    )
  })

  it('does not move a rule dropped where it was', async () => {
    renderPage()
    const list = await screen.findByRole('list', { name: 'Ordre d’évaluation' })
    within(list)
      .getAllByRole('listitem')
      .forEach((row, index) => {
        row.getBoundingClientRect = () =>
          ({ top: index * 40, height: 40, bottom: index * 40 + 40 }) as DOMRect
      })
    fireEvent.click(screen.getByRole('button', { name: 'Changer l’ordre' }))
    const handle = screen.getByRole('button', {
      name: 'Déplacer « FAKEMART », rang 2',
    })
    fireEvent.pointerDown(handle, { clientY: 60, button: 0 })
    fireEvent.pointerMove(handle, { clientY: 70 })
    fireEvent.pointerUp(handle, { clientY: 70 })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(api.categorizationRulesControllerReorder).not.toHaveBeenCalled()
  })
})
