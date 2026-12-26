import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  AccountDto,
  CategoryDto,
  TransactionDto,
  TransactionSummaryDto,
} from '#/api/types.gen'
import { formatCents } from '@capi/shared/money'
import { resetReviewCount, setReviewCount } from '#/lib/review-count'
import {
  categoryField,
  chooseCategory,
  pickCategory,
} from '#/test/category-picker'
import { ManualTransactionSheet } from '#/components/expenses'
import { StaleValuesReminder } from '#/components/review'
import { CorrectionRuleSheet } from '#/components/rules'
import { TransactionEditorProvider } from './editor-slot'
import { CorrectionRuleProvider } from './rule-slot'
import type { TransactionsSearch } from '@capi/shared/transaction-search'
import { TransactionsPage } from './TransactionsPage'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  categoriesControllerList: vi.fn(),
  transactionsControllerList: vi.fn(),
  transactionsControllerSummary: vi.fn(),
  transactionsControllerUpdate: vi.fn(),
  transactionsControllerBulkUpdate: vi.fn(),
  transactionsControllerReviewCount: vi.fn(),
  transactionsControllerCreateManual: vi.fn(),
  transactionsControllerManualSuggestions: vi.fn(),
  transactionsControllerUpdateManual: vi.fn(),
  transactionsControllerRemoveManual: vi.fn(),
  transactionsControllerSplit: vi.fn(),
  transactionsControllerUnsplit: vi.fn(),
  transactionsControllerRestoreBankValues: vi.fn(),
  transactionEditControllerSave: vi.fn(),
  categorizationRulesControllerSuggest: vi.fn(),
  categorizationRulesControllerPreview: vi.fn(),
  categorizationRulesControllerCreate: vi.fn(),
  categorizationRulesControllerApply: vi.fn(),
  categorizationRulesControllerList: vi.fn(),
  categorizationRulesControllerMatches: vi.fn(),
  coverageControllerCoverage: vi.fn(),
  investmentsControllerSummary: vi.fn(),
  recurringControllerDeclarePrepaid: vi.fn(),
  envelopesControllerList: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    dismiss: vi.fn(),
  }),
)

vi.mock('#/api', () => api)

// The sheet's kind picker (Radix toggle group) measures itself.
// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- absent in jsdom despite the DOM typings
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    search,
    children,
    ...props
  }: {
    to: string
    search?: Record<string, string>
    children: ReactNode
  }) => {
    const query = new URLSearchParams(search).toString()
    return (
      <a href={query ? `${to}?${query}` : to} {...props}>
        {children}
      </a>
    )
  }, // The editor's « Je dois à … » leaves for the contact's page (#435).
  useNavigate: () => vi.fn(),
}))

/** Testing Library collapses the narrow no-break spaces `Intl` emits. */
const euros = (cents: number) => formatCents(cents).replace(/\s/g, ' ')

/** Synthetic data only. */
const ACCOUNT_ID = '10000000-0000-4000-8000-000000000001'
const accounts: AccountDto[] = [
  {
    id: ACCOUNT_ID,
    name: 'Compte test',
    type: 'checking',
  } as AccountDto,
  {
    id: '10000000-0000-4000-8000-000000000002',
    name: 'PEA test',
    type: 'brokerage',
  } as AccountDto,
]
function category(
  n: number,
  name: string,
  kind: CategoryDto['kind'],
): CategoryDto {
  return {
    id: `c0000000-0000-4000-8000-00000000000${n}`,
    slug: name.toLowerCase(),
    name,
    kind,
    color: '#d97706',
    icon: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    archivedAt: null,
  }
}
const groceries = category(1, 'Courses', 'expense')
const salary = category(2, 'Salaire', 'income')
const savings = category(3, 'Épargne', 'transfer')
const household = category(4, 'Maison', 'expense')
const categories = [groceries, salary, savings, household]

function transaction(
  n: number,
  overrides: Partial<TransactionDto> = {},
): TransactionDto {
  return {
    id: `a0000000-0000-4000-8000-00000000000${n}`,
    accountId: ACCOUNT_ID,
    accountName: 'Compte test',
    paidByContactId: null,
    paidByContactName: null,
    importId: null,
    bookingDate: '2026-11-03',
    valueDate: null,
    amountCents: -1_234,
    rawLabel: `PAIEMENT CB FAKESHOP ${n}`,
    merchant: null,
    kind: 'expense',
    categoryId: null,
    category: null,
    ruleId: null,
    needsReview: false,
    isOneOff: false,
    note: null,
    manual: false,
    expectedRecurringItemId: null,
    expectedOn: null,
    prepaidItemId: null,
    prepaidTermMonths: null,
    receiptId: null,
    recurringItem: null,
    envelopeId: null,
    envelopeAmountCents: null,
    originalAmountCents: null,
    originalBookingDate: null,
    counterpartAccountId: null,
    counterpartAccountName: null,
    splits: [],
    shares: [],
    repayments: [],
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  }
}

const salaryRow = transaction(1, {
  bookingDate: '2026-11-04',
  rawLabel: 'VIR SEPA FAKE EMPLOYER',
  amountCents: 250_000,
  kind: 'income',
})
const shopRow = transaction(2, {
  bookingDate: '2026-11-03',
  rawLabel: 'PAIEMENT CB 0311 FAKEMART TESTVILLE',
  merchant: 'Fakemart',
  amountCents: -4_550,
  needsReview: true,
})
const transferRow = transaction(3, {
  bookingDate: '2026-11-03',
  rawLabel: 'VIR LIVRET TEST',
  amountCents: -50_000,
  kind: 'transfer',
  categoryId: savings.id,
  category: { ...savings },
  isOneOff: true,
  note: 'Épargne de précaution',
})
const rows = [salaryRow, shopRow, transferRow]

const summary: TransactionSummaryDto = {
  count: 3,
  incomeCents: 250_000,
  expenseCents: -4_550,
  netCents: 245_450,
  oneOffIncomeCents: 0,
  oneOffExpenseCents: -1_000,
  transferCount: 1,
}

function ok<T>(data: T) {
  return Promise.resolve({ data, response: { ok: true, status: 200 } })
}
function failed() {
  return Promise.resolve({
    data: undefined,
    error: {},
    response: { ok: false, status: 500 },
  })
}

function listOf(items: TransactionDto[], total = items.length) {
  return ok({ items, total, page: 1, limit: 50 })
}

/** The last query sent to an endpoint. */
function lastQuery(fn: typeof api.transactionsControllerList) {
  return (fn.mock.calls.at(-1)?.[0] as { query: object }).query
}

/**
 * The editor's one save (#435) answering `row` with its `changes` applied
 * (the category given back from the list), as the API would.
 */
function savesOnto(row: TransactionDto) {
  api.transactionEditControllerSave.mockImplementation(
    ({ body }: { body: { changes?: Partial<TransactionDto> } }) => {
      const changes = body.changes ?? {}
      const filed =
        changes.categoryId === undefined
          ? row.category
          : (categories.find((c) => c.id === changes.categoryId) ?? null)
      return ok({
        ...row,
        ...changes,
        ...(filed ? { kind: filed.kind } : {}),
        category: filed ? { ...filed } : null,
        ...(changes.categoryId ? { needsReview: false } : {}),
        counterpartAccountName:
          changes.counterpartAccountId === undefined
            ? row.counterpartAccountName
            : (accounts.find((a) => a.id === changes.counterpartAccountId)
                ?.name ?? null),
      })
    },
  )
}

function lastToastAction() {
  const options = toast.success.mock.calls.at(-1)?.[1] as {
    action: { label: string; onClick: () => void }
  }
  return options.action
}

/** Holds the search params like the router would. */
function Harness({
  initial,
  onChange,
}: {
  initial: TransactionsSearch
  onChange: (next: TransactionsSearch, options?: { replace?: boolean }) => void
}) {
  const [search, setSearch] = useState(initial)
  return (
    <TransactionsPage
      search={search}
      staleValues={<StaleValuesReminder />}
      onSearchChange={(next, options) => {
        onChange(next, options)
        setSearch(next)
      }}
    />
  )
}

function setup(initial: TransactionsSearch = {}) {
  const onChange = vi.fn()
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  // No delay between the events of an interaction: same events, less time.
  const user = userEvent.setup({ delay: null })
  render(
    <QueryClientProvider client={queryClient}>
      {/* The editor rows open, as the app layout gives it (#975). */}
      <TransactionEditorProvider value={ManualTransactionSheet}>
        <CorrectionRuleProvider value={CorrectionRuleSheet}>
          <Harness initial={initial} onChange={onChange} />
        </CorrectionRuleProvider>
      </TransactionEditorProvider>
    </QueryClientProvider>,
  )
  return { user, onChange }
}

/**
 * Waits for the first page of rows (coverage, then the list), then returns the
 * salary row's edit button.
 *
 * The wait uses a text query on purpose: the first role query of a worker
 * spends 0.1 s (idle) to 0.75 s (loaded runner) warming up the accessibility
 * tree code, and inside `findByRole` that time counts against the 1 s budget
 * of the async utilities, so the file's first test failed on a busy CI runner
 * (#240). Out of the wait, it is paid once and never times out.
 */
async function waitForRows() {
  await screen.findByText(salaryRow.rawLabel)
  return screen.getByRole('button', { name: `Modifier ${salaryRow.rawLabel}` })
}

/**
 * Queries scoped to the month bar: a role query over the whole page (bar,
 * totals and rows) is slow enough to push long tests past Vitest's 5 s.
 */
function monthBar() {
  // The month is in the title, the filters under it (E, 2026-12-15).
  const bar = document.querySelector<HTMLElement>(
    '[data-slot=transactions-filters]',
  )?.parentElement
  if (!bar) throw new Error('No month bar')
  return within(bar)
}

/** An open popover (portaled out of the bar), found by its label. */
async function picker(label: string) {
  const dialog = await waitFor(() => {
    const found = document.querySelector<HTMLElement>(
      `[role="dialog"][aria-label="${label}"]`,
    )
    if (!found) throw new Error(`No « ${label} » picker`)
    return found
  })
  return within(dialog)
}

beforeEach(() => {
  vi.resetAllMocks()
  // "Today" is November 2026 in Europe/Paris; only Date is faked.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-05T10:00:00Z'))
  api.accountsControllerList.mockReturnValue(ok(accounts))
  api.categoriesControllerList.mockReturnValue(ok(categories))
  api.coverageControllerCoverage.mockReturnValue(
    ok({
      dataUntil: '2026-11-03',
      currentMonth: '2026-11',
      defaultMonth: '2026-11',
      months: ['2026-09', '2026-10', '2026-11'],
    }),
  )
  api.transactionsControllerManualSuggestions.mockReturnValue(
    ok({ items: [], categoryIds: [] }),
  )
  api.transactionsControllerList.mockReturnValue(listOf(rows))
  api.transactionsControllerSummary.mockReturnValue(ok(summary))
  api.investmentsControllerSummary.mockReturnValue(ok({ accounts: [] }))
  api.transactionsControllerReviewCount.mockReturnValue(ok({ count: 1 }))
  api.categorizationRulesControllerSuggest.mockReturnValue(
    ok({
      matchType: 'contains',
      labelPattern: 'FAKEMART',
      categoryId: groceries.id,
      kind: null,
    }),
  )
  api.categorizationRulesControllerPreview.mockReturnValue(
    ok({
      matched: 3,
      leavingReview: 2,
      released: 0,
      changed: 2,
      transactions: [],
      conflicts: [],
    }),
  )
  api.categorizationRulesControllerList.mockReturnValue(ok([]))
  api.categorizationRulesControllerMatches.mockReturnValue(
    ok({ since: '2025-11-19', total: 3, transactions: [] }),
  )
})

afterEach(() => {
  vi.useRealTimers()
  resetReviewCount()
})

describe('TransactionsPage', () => {
  it('loads the current month and shows its summary, transfers excluded', async () => {
    setup()
    await waitForRows()

    expect(lastQuery(api.transactionsControllerList)).toEqual({
      month: '2026-11',
      sort: 'date_desc',
      page: 1,
      limit: 50,
    })
    expect(lastQuery(api.transactionsControllerSummary)).toEqual({
      month: '2026-11',
    })
    expect(screen.getByText('Novembre 2026')).toBeInTheDocument()

    // The month's totals are Mouvements' (#434): no strip of them here.
    expect(screen.queryByText('Revenus')).not.toBeInTheDocument()
    expect(
      document.querySelector('[data-slot="filter-sum"]'),
    ).not.toBeInTheDocument()
    // The count heads the list.
    expect(screen.getByText('3 opérations')).toBeInTheDocument()
  })

  it('opens on the month the data stops in while the current one is empty', async () => {
    api.coverageControllerCoverage.mockReturnValue(
      ok({
        dataUntil: '2026-09-30',
        currentMonth: '2026-11',
        defaultMonth: '2026-09',
        months: ['2026-08', '2026-09'],
      }),
    )
    const { user, onChange } = setup()
    await waitForRows()

    // Never asked for the empty current month first.
    expect(
      api.transactionsControllerList.mock.calls.map(
        (call) => (call[0] as { query: { month?: string } }).query.month,
      ),
    ).toEqual(['2026-09'])
    expect(lastQuery(api.transactionsControllerSummary)).toEqual({
      month: '2026-09',
    })
    expect(
      screen.getByRole('button', { name: 'Septembre 2026, choisir un mois' }),
    ).toBeInTheDocument()

    // A later month goes in the URL; back to September, it leaves it.
    await user.click(screen.getByRole('button', { name: 'Mois suivant' }))
    expect(onChange).toHaveBeenLastCalledWith({ month: '2026-10' }, undefined)
    await user.click(screen.getByRole('button', { name: 'Mois précédent' }))
    expect(onChange).toHaveBeenLastCalledWith({}, undefined)
  })

  it('falls back to the current month when the coverage cannot be read', async () => {
    api.coverageControllerCoverage.mockReturnValue(failed())
    setup()
    await waitForRows()
    expect(lastQuery(api.transactionsControllerSummary)).toEqual({
      month: '2026-11',
    })
  })

  it('groups rows by day with the day total, transfers excluded', async () => {
    setup()
    await waitForRows()

    const nov3 = screen.getByRole('region', { name: 'Mardi 3' })
    // -45,50 € for the purchase; the -500 € transfer is left out.
    expect(within(nov3).getByRole('heading')).toHaveTextContent(euros(-4_550))
    const shop = within(nov3).getByRole('listitem', { name: 'Fakemart' })
    expect(shop).toHaveTextContent('Sans catégorie')
    expect(shop).toHaveTextContent('À revoir')
    const transfer = within(nov3).getByRole('listitem', {
      name: transferRow.rawLabel,
    })
    expect(transfer).toHaveTextContent('Épargne')
    expect(transfer).toHaveTextContent('Exceptionnelle')
    expect(transfer).toHaveTextContent('Note : Épargne de précaution')
    // The kind once (#266): no « Interne » badge, a ⇄ before the amount.
    expect(transfer).not.toHaveTextContent('Interne')
    expect(
      within(transfer).getAllByLabelText('Virement interne').length,
    ).toBeGreaterThan(0)
    // Money in is green with a plus; money out keeps the text colour.
    const income = screen.getByRole('listitem', {
      name: salaryRow.rawLabel,
    })
    expect(income).toHaveTextContent(`+${euros(250_000)}`)
    expect(
      screen.getByRole('region', { name: 'Mercredi 4' }),
    ).toBeInTheDocument()
  })

  it('reads every property of a row without opening it (#512)', async () => {
    const envelopeId = 'e0000000-0000-4000-8000-000000000001'
    api.envelopesControllerList.mockReturnValue(
      ok([
        { id: envelopeId, name: 'Vacances test', icon: 'plane', color: null },
      ]),
    )
    const paid = transaction(4, {
      bookingDate: '2026-11-03',
      merchant: 'Fakesport',
      categoryId: groceries.id,
      category: { ...groceries },
      manual: true,
      envelopeId,
      envelopeAmountCents: 2_000,
    })
    const linked = transaction(5, {
      bookingDate: '2026-11-03',
      merchant: 'Vers PEA',
      rawLabel: 'VIR SEPA VERS PEA',
      amountCents: -20_000,
      kind: 'transfer',
      categoryId: savings.id,
      category: { ...savings },
      counterpartAccountId: accounts[1].id,
      counterpartAccountName: 'PEA test',
    })
    api.transactionsControllerList.mockReturnValue(listOf([paid, linked]))
    setup()
    const row = await screen.findByRole('listitem', { name: 'Fakesport' })
    // Its category (the account only with several open ones), its flags.
    expect(row).toHaveTextContent('Courses')
    expect(row).toHaveTextContent('Saisie à la main')
    // Wide pages write the flag's name beside its glyph.
    expect(row).toHaveTextContent('À la main')
    // Typed by hand: not white like a statement's row.
    expect(row).toHaveAttribute('data-manual')
    expect(
      screen.getByRole('listitem', { name: 'Vers PEA' }),
    ).not.toHaveAttribute('data-manual')
    await waitFor(() =>
      expect(row).toHaveTextContent(
        `Enveloppe Vacances test : ${euros(2_000)}`,
      ),
    )
    // A linked transfer reads « Compte test → PEA test ».
    const transfer = screen.getByRole('listitem', { name: 'Vers PEA' })
    expect(transfer).toHaveTextContent('Compte test')
    expect(transfer).toHaveTextContent('Virement interne, Vers PEA test')
  })

  it('reads the filters from the URL', async () => {
    setup({
      month: 'all',
      account: ACCOUNT_ID,
      category: 'none',
      kind: 'expense',
      q: 'fake',
      review: true,
      oneOff: true,
      sort: 'amount_asc',
    })
    await waitForRows()

    expect(lastQuery(api.transactionsControllerList)).toEqual({
      accountId: ACCOUNT_ID,
      uncategorized: true,
      kind: 'expense',
      q: 'fake',
      needsReview: true,
      isOneOff: true,
      sort: 'amount_asc',
      page: 1,
      limit: 50,
    })
    // « Toutes les dates » is the navigator's label, arrows off.
    expect(
      screen.getByRole('button', { name: 'Toutes les dates, choisir un mois' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Mois précédent' }),
    ).toBeDisabled()
    expect(screen.getByLabelText('Rechercher une opération')).toHaveValue(
      'fake',
    )
    // Every filter shows its value on its control.
    expect(
      screen.getByRole('button', { name: 'Compte : Compte test, changer' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {
        name: 'Catégorie : Sans catégorie, changer',
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Type : Dépenses, changer' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'À revoir' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(
      screen.getByRole('button', { name: 'Exceptionnelles' }),
    ).toHaveAttribute('aria-pressed', 'true')
    // « À revoir » is not one of the filters (#406): four on « Filtres ».
    expect(
      screen.getByRole('button', { name: 'Filtres, 4 actifs' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Tri')).toHaveValue('amount_asc')
    // Sorted by amount: a flat list, dates in the rows.
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Opérations' })).toBeInTheDocument()
  })

  it('writes the filters to the URL and refetches', async () => {
    const { user, onChange } = setup()
    await waitForRows()
    const bar = monthBar()

    // No filter on: « Effacer » stays in place, greyed out (#406).
    expect(bar.getByRole('button', { name: 'Effacer' })).toBeDisabled()

    // Only transactional accounts are offered.
    await user.click(bar.getByRole('button', { name: 'Compte, tous' }))
    const accountPicker = await picker('Compte')
    expect(
      accountPicker.queryByRole('radio', { name: 'PEA test' }),
    ).not.toBeInTheDocument()
    await user.click(accountPicker.getByRole('radio', { name: 'Compte test' }))
    expect(onChange).toHaveBeenLastCalledWith(
      { account: ACCOUNT_ID },
      undefined,
    )

    // Categories can be searched.
    await user.click(bar.getByRole('button', { name: 'Catégorie, toutes' }))
    const categoryPicker = await picker('Catégorie')
    await user.type(
      categoryPicker.getByLabelText('Rechercher une catégorie'),
      'sans',
    )
    await user.click(
      categoryPicker.getByRole('radio', { name: 'Sans catégorie' }),
    )

    await user.click(bar.getByRole('button', { name: 'Type, tous' }))
    await user.click(
      (await picker('Type')).getByRole('radio', {
        name: 'Mouvements internes',
      }),
    )
    await user.click(bar.getByRole('button', { name: 'Mois précédent' }))

    expect(onChange).toHaveBeenLastCalledWith(
      {
        account: ACCOUNT_ID,
        category: 'none',
        kind: 'transfer',
        month: '2026-10',
      },
      undefined,
    )
    await waitFor(() =>
      expect(lastQuery(api.transactionsControllerSummary)).toEqual({
        month: '2026-10',
        accountId: ACCOUNT_ID,
        uncategorized: true,
        kind: 'transfer',
      }),
    )

    // « À revoir » (at the end of the title, #406) opens the queue over
    // every date, like its count (#393).
    await user.click(screen.getByRole('button', { name: 'À revoir' }))
    expect(onChange).toHaveBeenLastCalledWith(
      {
        account: ACCOUNT_ID,
        category: 'none',
        kind: 'transfer',
        review: true,
        month: 'all',
      },
      undefined,
    )
  })

  it('puts « À revoir » with its count at the end of the search (#434)', async () => {
    setReviewCount(7)
    const { user, onChange } = setup({ month: '2026-10' })
    await waitForRows()
    // No big figure any more (E, 2026-12-15): one pill in the search's row.
    expect(
      document.querySelector('[data-slot="review-answer"]'),
    ).not.toBeInTheDocument()
    const pill = screen.getByRole('button', {
      name: /^7 opérations\s*à revoir$/,
    })
    await user.click(pill)
    expect(onChange).toHaveBeenLastCalledWith(
      { review: true, month: 'all' },
      undefined,
    )
  })

  it('shows the sum of a search, never of a list of transfers (#434)', async () => {
    setup({ month: '2026-10', q: 'fake' })
    await waitForRows()
    expect(await screen.findByText('Somme')).toBeInTheDocument()
    expect(
      document.querySelector('[data-slot="filter-sum"]'),
    ).toHaveTextContent(`+${euros(245_450)}`)
  })

  it('shows no sum for a list of transfers', async () => {
    setup({ month: '2026-10', kind: 'transfer' })
    await waitForRows()
    expect(screen.queryByText('Somme')).not.toBeInTheDocument()
  })

  it('offers no « À revoir » when nothing waits for review (#393)', async () => {
    setReviewCount(0)
    setup({ month: '2026-10' })
    await waitForRows()
    expect(
      screen.queryByRole('button', { name: /À revoir/ }),
    ).not.toBeInTheDocument()
  })

  it('has no breadcrumb back to Mouvements: the tabs are (#498)', async () => {
    setup({ month: '2026-10', review: true })
    await waitForRows()
    expect(
      screen.queryByRole('link', { name: 'Mouvements' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Ajouter une dépense' }),
    ).toBeInTheDocument()
  })

  it('moves back to the default month, then to the whole history', async () => {
    const { user, onChange } = setup({ month: '2026-10' })
    await waitForRows()
    const bar = monthBar()

    // Back to the current month: the default, kept out of the URL.
    await user.click(bar.getByRole('button', { name: 'Mois suivant' }))
    expect(onChange.mock.lastCall?.[0]).not.toHaveProperty('month')
    expect(bar.getByRole('button', { name: 'Mois suivant' })).toBeDisabled()

    // The whole history, from the month picker: no month sent at all.
    await user.click(
      bar.getByRole('button', { name: 'Novembre 2026, choisir un mois' }),
    )
    await user.click(
      (await picker('Choisir un mois')).getByRole('button', {
        name: 'Toutes les dates',
      }),
    )
    expect(onChange.mock.lastCall?.[0]).toMatchObject({ month: 'all' })
    await waitFor(() =>
      expect(lastQuery(api.transactionsControllerSummary)).not.toHaveProperty(
        'month',
      ),
    )
  })

  it('clears one filter with « Tous … », all of them with « Effacer », the period and « À revoir » kept', async () => {
    const { user, onChange } = setup({
      month: 'all',
      kind: 'transfer',
      oneOff: true,
      review: true,
    })
    await waitForRows()
    const bar = monthBar()

    await user.click(bar.getByRole('button', { name: /^Type : /u }))
    await user.click(
      await screen.findByRole('radio', { name: 'Tous les types' }),
    )
    expect(onChange).toHaveBeenLastCalledWith(
      { month: 'all', oneOff: true, review: true },
      undefined,
    )
    // « À revoir » is not one of the filters (#406): « Effacer » keeps it.
    await user.click(bar.getByRole('button', { name: 'Effacer' }))
    expect(onChange).toHaveBeenLastCalledWith(
      { month: 'all', review: true },
      undefined,
    )
    await waitFor(() =>
      expect(lastQuery(api.transactionsControllerSummary)).toEqual({
        needsReview: true,
      }),
    )
  })

  describe('on a phone (#406)', () => {
    let rect: ReturnType<typeof vi.spyOn>
    beforeEach(() => {
      // A narrow toolbar (a phone): the filters set show a row each.
      vi.stubGlobal(
        'ResizeObserver',
        class {
          observe() {}
          unobserve() {}
          disconnect() {}
        },
      )
      rect = vi
        .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
        .mockReturnValue({ width: 350 } as DOMRect)
    })
    afterEach(() => {
      rect.mockRestore()
      vi.unstubAllGlobals()
    })

    it('shows each filter set on a row of its own, × clearing it, a tap opening its list', async () => {
      const { user, onChange } = setup({
        account: ACCOUNT_ID,
        category: groceries.id,
      })
      await waitForRows()

      const set = await waitFor(() => {
        const found = document.querySelector<HTMLElement>(
          '[data-slot=filters-set]',
        )
        if (!found) throw new Error('No filters set')
        return within(found)
      })
      expect(
        set.getByRole('button', { name: 'Compte : Compte test, changer' }),
      ).toBeInTheDocument()
      expect(
        set.getByRole('button', { name: 'Catégorie : Courses, changer' }),
      ).toBeInTheDocument()

      // A tap opens its list in the « Filtres » sheet.
      await user.click(
        set.getByRole('button', { name: 'Catégorie : Courses, changer' }),
      )
      expect(
        await screen.findByRole('dialog', { name: 'Catégorie' }),
      ).toBeInTheDocument()
      await user.keyboard('{Escape}')

      await user.click(
        set.getByRole('button', { name: 'Retirer le filtre Compte' }),
      )
      expect(onChange).toHaveBeenLastCalledWith(
        { category: groceries.id },
        undefined,
      )
    })

    it('sets a filter from the « Filtres » sheet, opened inside the search', async () => {
      const { user, onChange } = setup()
      await waitForRows()

      await user.click(monthBar().getByRole('button', { name: 'Filtres' }))
      const sheet = await screen.findByRole('dialog', { name: 'Filtres' })
      await user.click(within(sheet).getByRole('button', { name: /Compte/ }))
      const list = await screen.findByRole('dialog', { name: 'Compte' })
      await user.click(within(list).getByRole('radio', { name: 'Compte test' }))
      expect(onChange).toHaveBeenLastCalledWith(
        { account: ACCOUNT_ID },
        undefined,
      )
      // Back on the filters, the account shows with its value.
      expect(
        await within(
          await screen.findByRole('dialog', { name: 'Filtres' }),
        ).findByText('Compte test'),
      ).toBeInTheDocument()
    })

    it('is a bottom sheet with every filter and the order (#1262)', async () => {
      const { user, onChange } = setup()
      await waitForRows()

      await user.click(monthBar().getByRole('button', { name: 'Filtres' }))
      const sheet = await screen.findByRole('dialog', { name: 'Filtres' })
      expect(sheet).toHaveAttribute('data-side', 'bottom')
      for (const name of [/Compte/, /Catégorie/, /Type/, /Tri/])
        expect(within(sheet).getByRole('button', { name })).toBeInTheDocument()
      // Nothing to clear yet.
      expect(
        within(sheet).queryByRole('button', { name: 'Effacer' }),
      ).not.toBeInTheDocument()

      await user.click(within(sheet).getByRole('button', { name: /Tri/ }))
      const orders = await screen.findByRole('dialog', { name: 'Tri' })
      expect(
        within(orders).getByRole('radio', { name: 'Plus récentes' }),
      ).toBeChecked()
      await user.click(
        within(orders).getByRole('radio', { name: 'Débits d’abord' }),
      )
      expect(onChange).toHaveBeenLastCalledWith(
        { sort: 'amount_asc' },
        undefined,
      )

      // Back on the filters: « Effacer » comes with the first filter, and
      // keeps the order.
      const filters = await screen.findByRole('dialog', { name: 'Filtres' })
      await user.click(
        within(filters).getByRole('switch', { name: 'Exceptionnelles' }),
      )
      expect(onChange).toHaveBeenLastCalledWith(
        { oneOff: true, sort: 'amount_asc' },
        undefined,
      )
      await user.click(within(filters).getByRole('button', { name: 'Effacer' }))
      expect(onChange).toHaveBeenLastCalledWith(
        { sort: 'amount_asc' },
        undefined,
      )
    })
  })

  it('debounces the search box into the URL (history replaced)', async () => {
    const { user, onChange } = setup()
    await waitForRows()

    await user.type(screen.getByLabelText('Rechercher une opération'), 'fake')
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({ q: 'fake' }, { replace: true }),
    )
    // One URL update for the whole word.
    expect(onChange).toHaveBeenCalledTimes(1)
    await waitFor(() =>
      expect(lastQuery(api.transactionsControllerList)).toMatchObject({
        q: 'fake',
      }),
    )
  })

  it('recategorizes a row, offers a rule and undoes', async () => {
    const { user } = setup()
    await waitForRows()
    savesOnto(shopRow)

    await user.click(screen.getByRole('button', { name: 'Modifier Fakemart' }))
    const editor = await screen.findByRole('dialog')
    // Without a category, the editor opens on its categories (#398).
    await pickCategory(user, 'Courses')
    // Back on the options; nothing saved before ✓ (#435).
    expect(api.transactionEditControllerSave).not.toHaveBeenCalled()
    expect(api.transactionsControllerUpdate).not.toHaveBeenCalled()
    await user.click(
      within(editor).getByRole('button', { name: 'Enregistrer' }),
    )

    expect(api.transactionEditControllerSave).toHaveBeenCalledWith({
      path: { id: shopRow.id },
      body: { changes: { categoryId: groceries.id } },
      throwOnError: false,
    })
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Opération enregistrée',
        expect.objectContaining({ description: 'Fakemart' }),
      ),
    )
    const row = screen.getByRole('listitem', { name: 'Fakemart' })
    expect(row).toHaveTextContent('Courses')
    expect(row).not.toHaveTextContent('À revoir')
    // Totals are refetched after the change.
    await waitFor(() =>
      expect(api.transactionsControllerSummary).toHaveBeenCalledTimes(2),
    )

    // The rule panel, from the offer banner (#1264).
    const banner = screen.getByRole('region', { name: 'Créer une règle' })
    await user.click(
      within(banner).getByRole('button', {
        name: 'Créer une règle pour les opérations similaires',
      }),
    )
    const panel = await screen.findByRole('dialog', { name: 'Nouvelle règle' })
    expect(api.categorizationRulesControllerSuggest).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          rawLabel: shopRow.rawLabel,
          categoryId: groceries.id,
        }),
      }),
    )
    // Filled in: the proposed word and the category just chosen.
    expect(within(panel).getByLabelText('Le libellé contient')).toHaveValue(
      'FAKEMART',
    )
    expect(
      within(panel).getByRole('button', { name: 'Classer dans : Courses' }),
    ).toBeInTheDocument()
    // Closed without saving: no rule, and the offer stays.
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Nouvelle règle' }),
      ).not.toBeInTheDocument(),
    )
    expect(api.categorizationRulesControllerCreate).not.toHaveBeenCalled()

    // Undo restores the previous state (uncategorized, in review).
    api.transactionEditControllerSave.mockReturnValue(ok(shopRow))
    lastToastAction().onClick()
    await waitFor(() =>
      expect(api.transactionEditControllerSave).toHaveBeenLastCalledWith({
        path: { id: shopRow.id },
        body: {
          changes: { categoryId: null, kind: 'expense', needsReview: true },
        },
        throwOnError: false,
      }),
    )
    await waitFor(() =>
      expect(
        screen.getByRole('listitem', { name: 'Fakemart' }),
      ).toHaveTextContent('Sans catégorie'),
    )
    expect(
      screen.queryByRole('region', { name: 'Créer une règle' }),
    ).not.toBeInTheDocument()
  })

  it('creates the rule of a correction, applies it and offers « Annuler » (#1264)', async () => {
    const { user } = setup()
    await waitForRows()
    savesOnto(shopRow)
    const rule = {
      id: 'rule-1',
      matchType: 'contains',
      labelPattern: 'FAKEMART',
      categoryId: groceries.id,
    }
    api.categorizationRulesControllerCreate.mockReturnValue(ok(rule))
    api.categorizationRulesControllerApply.mockReturnValue(ok({ updated: 2 }))

    await user.click(screen.getByRole('button', { name: 'Modifier Fakemart' }))
    const editor = await screen.findByRole('dialog')
    await pickCategory(user, 'Courses')
    await user.click(
      within(editor).getByRole('button', { name: 'Enregistrer' }),
    )
    await user.click(
      await screen.findByRole('button', {
        name: 'Créer une règle pour les opérations similaires',
      }),
    )
    const panel = await screen.findByRole('dialog', { name: 'Nouvelle règle' })
    await within(panel).findByLabelText('Le libellé contient')
    await user.click(within(panel).getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Règle ajoutée',
        expect.objectContaining({
          description: '2 opérations reclassées.',
          action: expect.objectContaining({ label: 'Annuler' }),
        }),
      ),
    )
    expect(api.categorizationRulesControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          enabled: true,
          priority: 0,
          matchType: 'contains',
          labelPattern: 'FAKEMART',
          accountId: null,
          minAmountCents: null,
          maxAmountCents: null,
          categoryId: groceries.id,
          merchant: null,
          counterpartAccountId: null,
        },
      }),
    )
    // The offer is over.
    await waitFor(() =>
      expect(
        screen.queryByRole('region', { name: 'Créer une règle' }),
      ).not.toBeInTheDocument(),
    )
  })

  it('links a transfer to the account it goes to (#296)', async () => {
    const { user } = setup()
    await waitForRows()
    const pea = accounts[1]
    savesOnto(transferRow)

    await user.click(
      screen.getByRole('button', { name: 'Modifier VIR LIVRET TEST' }),
    )
    const editor = await screen.findByRole('dialog')
    // What only an edit has, on its own screen from « Options ».
    await user.click(within(editor).getByRole('button', { name: /^Vers/ }))
    const choices = within(editor).getByRole('radiogroup', { name: 'Vers' })
    // Every other account, never the transaction's own.
    expect(
      within(choices)
        .getAllByRole('radio')
        .map((radio) => radio.textContent),
    ).toEqual(['PEA test', 'Aucun'])
    await user.click(within(choices).getByRole('radio', { name: 'PEA test' }))

    // Back on the options, which show the link, not saved yet (#435).
    expect(
      within(editor).getByRole('button', { name: /^Vers/ }),
    ).toHaveTextContent('PEA test')
    expect(api.transactionEditControllerSave).not.toHaveBeenCalled()
    await user.click(
      within(editor).getByRole('button', { name: 'Enregistrer' }),
    )
    expect(api.transactionEditControllerSave).toHaveBeenCalledWith({
      path: { id: transferRow.id },
      body: { changes: { counterpartAccountId: pea.id } },
      throwOnError: false,
    })
    await waitFor(() =>
      expect(
        screen
          .getByRole('button', { name: 'Modifier VIR LIVRET TEST' })
          .closest('li'),
      ).toHaveTextContent('Vers PEA test'),
    )
  })

  it('edits in the four steps of adding, the kind with its tiles (#398)', async () => {
    const { user } = setup()
    await waitForRows()
    savesOnto(shopRow)

    await user.click(screen.getByRole('button', { name: 'Modifier Fakemart' }))
    const editor = await screen.findByRole('dialog')
    // Without a category it opens on its categories (#398); the other
    // steps are a tap away, no select, no « Type » screen any more.
    expect(
      within(editor).getByRole('heading', { name: 'Catégorie' }),
    ).toBeInTheDocument()
    expect(within(editor).queryByRole('combobox')).not.toBeInTheDocument()
    expect(
      within(editor).queryByRole('button', { name: /^Type/ }),
    ).not.toBeInTheDocument()
    await user.click(
      within(editor).getByRole('button', { name: 'Retour à l’opération' }),
    )
    expect(
      within(editor).getByRole('button', { name: 'Enregistrer' }),
    ).toBeDisabled()

    // The category step: the row's kind only, another one at its end; its
    // search ignores accents.
    await user.click(within(editor).getByRole('button', { name: /^Catégorie/ }))
    expect(
      within(editor).queryByRole('radio', { name: /^Épargne/ }),
    ).not.toBeInTheDocument()
    await user.click(
      within(editor).getByRole('button', { name: /^Classer en virement/ }),
    )
    await user.type(
      within(editor).getByRole('searchbox', {
        name: 'Rechercher une catégorie',
      }),
      'epar',
    )
    expect(
      within(editor).getByRole('radio', { name: /^Épargne/ }),
    ).toBeInTheDocument()
    expect(
      within(editor).queryByRole('radio', { name: /^Courses/ }),
    ).not.toBeInTheDocument()
    await user.clear(
      within(editor).getByRole('searchbox', {
        name: 'Rechercher une catégorie',
      }),
    )

    // An uncategorized row takes a kind alone.
    await user.click(
      within(editor).getByRole('button', { name: /^Classer en revenu/ }),
    )
    await user.click(
      within(editor).getByRole('radio', { name: 'Sans catégorie, à revoir' }),
    )
    await user.click(
      within(editor).getByRole('button', { name: 'Enregistrer' }),
    )
    expect(api.transactionEditControllerSave).toHaveBeenLastCalledWith(
      expect.objectContaining({ body: { changes: { kind: 'income' } } }),
    )
  })

  it('changes the type of a categorized row by choosing a category of it (#368)', async () => {
    const { user } = setup()
    await waitForRows()
    savesOnto(transferRow)

    await user.click(
      screen.getByRole('button', { name: 'Modifier VIR LIVRET TEST' }),
    )
    const editor = await screen.findByRole('dialog')
    await user.click(within(editor).getByRole('button', { name: /^Catégorie/ }))
    await user.click(
      within(editor).getByRole('button', { name: /^Classer en dépense/ }),
    )
    // No request yet: the categories of that kind, and only them.
    expect(api.transactionEditControllerSave).not.toHaveBeenCalled()
    expect(
      within(editor).queryByRole('radio', { name: /^Épargne/ }),
    ).not.toBeInTheDocument()
    await pickCategory(user, 'Courses')
    await user.click(
      within(editor).getByRole('button', { name: 'Enregistrer' }),
    )
    expect(api.transactionEditControllerSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { changes: { categoryId: groceries.id } },
      }),
    )
  })

  it('or leaves a categorized row without a category, with the new kind (#368)', async () => {
    const { user } = setup()
    await waitForRows()
    savesOnto(transferRow)

    await user.click(
      screen.getByRole('button', { name: 'Modifier VIR LIVRET TEST' }),
    )
    const editor = await screen.findByRole('dialog')
    await user.click(within(editor).getByRole('button', { name: /^Catégorie/ }))
    await user.click(
      within(editor).getByRole('button', { name: /^Classer en revenu/ }),
    )
    await user.click(
      within(editor).getByRole('radio', { name: 'Sans catégorie, à revoir' }),
    )
    await user.click(
      within(editor).getByRole('button', { name: 'Enregistrer' }),
    )
    expect(api.transactionEditControllerSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { changes: { categoryId: null, kind: 'income' } },
      }),
    )
  })

  it('changes the type of a selection only when none has a category (#368)', async () => {
    const { user } = setup()
    await waitForRows()
    await user.click(
      screen.getByRole('checkbox', { name: 'Sélectionner Fakemart' }),
    )
    const bar = screen.getByRole('region', { name: 'Actions groupées' })
    expect(
      within(bar).getByLabelText('Changer le type de la sélection'),
    ).toBeEnabled()
    await user.click(
      screen.getByRole('checkbox', { name: 'Sélectionner VIR LIVRET TEST' }),
    )
    expect(
      within(bar).getByLabelText('Changer le type de la sélection'),
    ).toBeDisabled()
  })

  it('saves nothing and keeps the editor open when the API refuses it', async () => {
    const { user } = setup()
    await waitForRows()
    api.transactionEditControllerSave.mockReturnValue(failed())

    await user.click(screen.getByRole('button', { name: 'Modifier Fakemart' }))
    const editor = await screen.findByRole('dialog')
    // A row without a category opens on its categories (#398).
    await user.click(
      within(editor).getByRole('button', { name: 'Retour à l’opération' }),
    )
    await user.click(
      within(editor).getByRole('switch', { name: /Exceptionnelle/ }),
    )
    await user.click(
      within(editor).getByRole('button', { name: 'Enregistrer' }),
    )

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.any(String), {
        description: 'Rien n’a été enregistré.',
      }),
    )
    // The draft stays to try again or drop (#435).
    expect(screen.getByRole('dialog')).toHaveTextContent(
      'Modifications non enregistrées',
    )
    expect(
      // Behind the editor, still open.
      screen.getByRole('listitem', { name: 'Fakemart', hidden: true }),
    ).not.toHaveTextContent('Exceptionnelle')
  })

  it('saves a note and marks a row reviewed from the editor', async () => {
    const { user } = setup()
    await waitForRows()
    savesOnto(shopRow)

    await user.click(screen.getByRole('button', { name: 'Modifier Fakemart' }))
    const editor = await screen.findByRole('dialog')
    // A row without a category opens on its categories (#398).
    await user.click(
      within(editor).getByRole('button', { name: 'Retour à l’opération' }),
    )
    await user.click(within(editor).getByRole('switch', { name: /À revoir/ }))
    await user.type(within(editor).getByLabelText('Note'), 'Cadeau')
    // Nothing is sent before ✓, then one request for both.
    expect(api.transactionEditControllerSave).not.toHaveBeenCalled()
    await user.click(
      within(editor).getByRole('button', { name: 'Enregistrer' }),
    )
    expect(api.transactionEditControllerSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { changes: { needsReview: false, note: 'Cadeau' } },
      }),
    )
    await waitFor(() =>
      expect(toast.success).toHaveBeenLastCalledWith(
        'Opération enregistrée',
        expect.anything(),
      ),
    )
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
  })

  it('applies bulk changes to the selection, with undo', async () => {
    const { user } = setup()
    await waitForRows()
    api.transactionsControllerBulkUpdate.mockReturnValue(ok({ updated: 2 }))

    await user.click(
      screen.getByRole('checkbox', {
        name: `Sélectionner ${salaryRow.rawLabel}`,
      }),
    )
    await user.click(
      screen.getByRole('checkbox', { name: 'Sélectionner Fakemart' }),
    )
    const bar = screen.getByRole('region', { name: 'Actions groupées' })
    expect(bar).toHaveTextContent('2 opérations sélectionnées')

    await user.click(within(bar).getByRole('button', { name: 'Classer dans…' }))
    await pickCategory(user, groceries.name)

    expect(api.transactionsControllerBulkUpdate).toHaveBeenCalledWith({
      body: { categoryId: groceries.id, ids: [salaryRow.id, shopRow.id] },
      throwOnError: false,
    })
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        '2 opérations classées dans « Courses »',
        expect.anything(),
      ),
    )
    expect(
      screen.queryByRole('region', { name: 'Actions groupées' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('listitem', { name: salaryRow.rawLabel }),
    ).toHaveTextContent('Courses')

    // Undo puts each one back as it was (different states: one request each).
    api.transactionsControllerUpdate.mockReturnValue(ok(salaryRow))
    lastToastAction().onClick()
    await waitFor(() =>
      expect(api.transactionsControllerUpdate).toHaveBeenCalledTimes(2),
    )
    expect(api.transactionsControllerUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: salaryRow.id },
        body: expect.objectContaining({ kind: 'income', needsReview: false }),
      }),
    )
    await waitFor(() =>
      expect(
        screen.getByRole('listitem', { name: salaryRow.rawLabel }),
      ).toHaveTextContent('Sans catégorie'),
    )
  })

  it('selects every loaded row and marks them reviewed', async () => {
    const { user } = setup()
    await waitForRows()
    api.transactionsControllerBulkUpdate.mockReturnValue(ok({ updated: 3 }))

    await user.click(screen.getByLabelText('Tout sélectionner'))
    const bar = screen.getByRole('region', { name: 'Actions groupées' })
    await user.click(
      within(bar).getByRole('button', { name: 'Marquer revues' }),
    )

    expect(api.transactionsControllerBulkUpdate).toHaveBeenCalledWith({
      body: {
        needsReview: false,
        ids: [salaryRow.id, shopRow.id, transferRow.id],
      },
      throwOnError: false,
    })
  })

  it('loads more pages', async () => {
    // Pages of one: the API caps `limit`, the page only reads `total`.
    api.transactionsControllerList
      .mockReturnValueOnce(
        ok({ items: [salaryRow], total: 2, page: 1, limit: 1 }),
      )
      .mockReturnValueOnce(
        ok({ items: [shopRow], total: 2, page: 2, limit: 1 }),
      )
    const { user } = setup()
    await waitForRows()

    await user.click(
      screen.getByRole('button', { name: 'Charger plus (1 restantes)' }),
    )

    await screen.findByRole('listitem', { name: 'Fakemart' })
    expect(lastQuery(api.transactionsControllerList)).toMatchObject({ page: 2 })
    expect(
      screen.queryByRole('button', { name: /Charger plus/ }),
    ).not.toBeInTheDocument()
  })

  it('shows an empty month: no zero tiles, the month with data, the import', async () => {
    api.transactionsControllerList.mockReturnValue(listOf([]))
    api.transactionsControllerSummary.mockReturnValue(
      ok({
        ...summary,
        count: 0,
        incomeCents: 0,
        expenseCents: 0,
        netCents: 0,
        oneOffExpenseCents: 0,
        transferCount: 0,
      }),
    )
    const { user, onChange } = setup()

    expect(await screen.findByText('Rien en novembre 2026')).toBeInTheDocument()
    expect(
      document.querySelector('[data-slot="filter-sum"]'),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Importer un relevé' }),
    ).toHaveAttribute('href', '/import')

    await user.click(screen.getByRole('button', { name: 'Voir octobre 2026' }))
    expect(onChange).toHaveBeenLastCalledWith({ month: '2026-10' }, undefined)
  })

  it('says when there is no transaction at all', async () => {
    api.coverageControllerCoverage.mockReturnValue(
      ok({
        dataUntil: null,
        currentMonth: '2026-11',
        defaultMonth: '2026-11',
        months: [],
      }),
    )
    api.transactionsControllerList.mockReturnValue(listOf([]))
    setup()

    expect(await screen.findByText('Rien en novembre 2026')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /^Voir / }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Importer un relevé' }),
    ).toBeInTheDocument()
  })

  it('offers to reset filters when nothing matches them', async () => {
    api.transactionsControllerList.mockReturnValue(listOf([]))
    const { user, onChange } = setup({ month: '2026-09', q: 'nothing' })

    await screen.findByText('Aucun résultat')
    await user.click(
      screen.getByRole('button', { name: 'Réinitialiser les filtres' }),
    )
    expect(onChange).toHaveBeenLastCalledWith({ month: '2026-09' }, undefined)
  })

  describe('« À revoir » (#322)', () => {
    const filed = transaction(5, {
      bookingDate: '2026-10-12',
      rawLabel: 'PRLV SEPA FAKE TELECOM',
      merchant: 'Faketel',
      amountCents: -1_999,
      categoryId: groceries.id,
      category: { ...groceries },
      needsReview: true,
    })
    const review: TransactionsSearch = { review: true, month: 'all' }

    it('counts what is left, without totals, and validates a row with undo', async () => {
      api.transactionsControllerList.mockReturnValue(listOf([filed, shopRow]))
      const { user } = setup(review)
      await screen.findByText(filed.rawLabel)

      expect(lastQuery(api.transactionsControllerList)).toMatchObject({
        needsReview: true,
      })
      expect(lastQuery(api.transactionsControllerList)).not.toHaveProperty(
        'month',
      )
      expect(screen.getByText('2 opérations à revoir')).toBeInTheDocument()
      // No totals strip while reviewing.
      expect(screen.queryByText('Revenus')).not.toBeInTheDocument()

      // « Valider » on the filed row; the uncategorized one is filed first.
      expect(
        screen.queryByRole('button', { name: 'Valider Fakemart' }),
      ).not.toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: 'Classer Fakemart' }),
      ).toBeInTheDocument()

      api.transactionsControllerUpdate.mockReturnValue(
        ok({ ...filed, needsReview: false }),
      )
      api.transactionsControllerList.mockReturnValue(listOf([shopRow]))
      await user.click(screen.getByRole('button', { name: 'Valider Faketel' }))

      expect(api.transactionsControllerUpdate).toHaveBeenCalledWith({
        path: { id: filed.id },
        body: { needsReview: false },
        throwOnError: false,
      })
      // It leaves the list at once.
      expect(
        screen.queryByRole('listitem', { name: 'Faketel' }),
      ).not.toBeInTheDocument()
      expect(screen.getByText('1 opération à revoir')).toBeInTheDocument()
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith(
          'Opération validée',
          expect.objectContaining({ description: 'Faketel' }),
        ),
      )

      // « Annuler » puts it back in review, and in the list.
      api.transactionsControllerUpdate.mockReturnValue(ok(filed))
      api.transactionsControllerList.mockReturnValue(listOf([filed, shopRow]))
      lastToastAction().onClick()
      await waitFor(() =>
        expect(api.transactionsControllerUpdate).toHaveBeenLastCalledWith(
          expect.objectContaining({
            path: { id: filed.id },
            body: expect.objectContaining({ needsReview: true }),
          }),
        ),
      )
      await screen.findByRole('listitem', { name: 'Faketel' })
    })

    it('offers « Prépayé 12 mois ? » on a large debit to review (#439)', async () => {
      const yearly = {
        ...filed,
        amountCents: -9_500,
        prepaidSuggestion: {
          kind: 'renewal' as const,
          termMonths: 12,
          earlierOn: '2025-10-07',
        },
      }
      api.transactionsControllerList.mockReturnValue(listOf([yearly, shopRow]))
      const { user } = setup(review)
      await screen.findByText(yearly.rawLabel)
      expect(screen.getByText('Prépayé 12 mois ?')).toBeInTheDocument()
      // Only on the suggested row.
      expect(screen.getAllByText('Prépayé 12 mois ?')).toHaveLength(1)

      api.recurringControllerDeclarePrepaid.mockReturnValue(
        ok({
          item: { id: 'item-1', name: 'Faketel', termMonths: 12 },
          previousStatus: null,
        }),
      )
      await user.click(
        screen.getByRole('button', { name: 'Prépayé 12 mois ? Faketel' }),
      )
      expect(api.recurringControllerDeclarePrepaid).toHaveBeenCalledWith({
        body: { transactionId: yearly.id, termMonths: 12 },
        throwOnError: false,
      })
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith(
          'Faketel : abonnement prépayé 12 mois',
          expect.objectContaining({
            action: expect.objectContaining({ label: 'Annuler' }),
          }),
        ),
      )
    })

    it('takes a row filed in a category out of the list', async () => {
      api.transactionsControllerList.mockReturnValue(listOf([filed, shopRow]))
      const { user } = setup(review)
      await screen.findByText(filed.rawLabel)
      api.transactionsControllerUpdate.mockReturnValue(
        ok({
          ...shopRow,
          categoryId: groceries.id,
          category: { ...groceries },
          needsReview: false,
        }),
      )
      api.transactionsControllerList.mockReturnValue(listOf([filed]))

      // « Classer » opens the editor on the categories: two taps.
      await user.click(screen.getByRole('button', { name: 'Classer Fakemart' }))
      await screen.findByRole('dialog')
      await pickCategory(user, 'Courses')

      expect(api.transactionsControllerUpdate).toHaveBeenCalledWith({
        path: { id: shopRow.id },
        body: { categoryId: groceries.id },
        throwOnError: false,
      })
      await waitFor(() =>
        expect(
          screen.queryByRole('listitem', { name: 'Fakemart' }),
        ).not.toBeInTheDocument(),
      )
      // The rule offer stays.
      expect(
        screen.getByRole('region', { name: 'Créer une règle' }),
      ).toBeInTheDocument()
    })

    it('validates every row at once when they all have a category', async () => {
      const other = {
        ...filed,
        id: shopRow.id,
        rawLabel: 'CB FAKE BAKERY',
        merchant: null,
      }
      api.transactionsControllerList.mockReturnValue(listOf([filed, shopRow]))
      setup(review)
      await screen.findByText(filed.rawLabel)
      // One row without a category: no « Tout valider ».
      expect(
        screen.queryByRole('button', { name: 'Tout valider' }),
      ).not.toBeInTheDocument()
      cleanup()

      api.transactionsControllerList.mockReturnValue(listOf([filed, other]))
      const { user } = setup(review)
      await screen.findByText(other.rawLabel)
      api.transactionsControllerBulkUpdate.mockReturnValue(ok({ updated: 2 }))
      api.transactionsControllerList.mockReturnValue(listOf([]))

      await user.click(screen.getByRole('button', { name: 'Tout valider' }))
      expect(api.transactionsControllerBulkUpdate).toHaveBeenCalledWith({
        body: { needsReview: false, ids: [filed.id, other.id] },
        throwOnError: false,
      })
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith(
          '2 opérations validées',
          expect.anything(),
        ),
      )
      expect(await screen.findByText('Tout est à jour')).toBeInTheDocument()
    })

    it('says when nothing is left to review, and leads back to the list', async () => {
      api.transactionsControllerList.mockReturnValue(listOf([]))
      const { user, onChange } = setup({ review: true, month: '2026-10' })

      await screen.findByText('Rien à revoir en octobre 2026')
      await user.click(
        screen.getByRole('button', { name: 'Voir toutes les dates' }),
      )
      expect(onChange).toHaveBeenLastCalledWith(review, undefined)
      await screen.findByText('Tout est à jour')
      await user.click(
        screen.getByRole('button', { name: 'Voir les opérations' }),
      )
      expect(onChange).toHaveBeenLastCalledWith({}, undefined)
    })
  })

  describe('editing in place (#74)', () => {
    const manualRow = transaction(4, {
      bookingDate: '2026-11-03',
      rawLabel: 'Marché',
      amountCents: -1_250,
      categoryId: groceries.id,
      category: { ...groceries },
      needsReview: false,
      manual: true,
    })

    it('has no keyboard shortcuts: no hints, the keys do nothing (#265)', async () => {
      const { user } = setup()
      await waitForRows()

      expect(screen.queryByText('naviguer')).not.toBeInTheDocument()
      expect(screen.queryByText('sélectionner')).not.toBeInTheDocument()

      const trigger = screen.getByRole('button', { name: 'Modifier Fakemart' })
      trigger.focus()
      await user.keyboard(
        'cnomxjk{ArrowDown}{ArrowUp}{Control>}z{/Control}{Meta>}z{/Meta}',
      )
      expect(trigger).toHaveFocus()
      expect(api.transactionsControllerUpdate).not.toHaveBeenCalled()
      expect(
        screen.queryByLabelText('Note de Fakemart'),
      ).not.toBeInTheDocument()
      expect(
        screen.getByRole('checkbox', { name: 'Sélectionner Fakemart' }),
      ).not.toBeChecked()
    })

    it('picks the category from its name in the row, and its toast undoes', async () => {
      const { user } = setup()
      await waitForRows()
      api.transactionsControllerUpdate.mockReturnValueOnce(
        ok({
          ...shopRow,
          categoryId: groceries.id,
          category: { ...groceries },
          needsReview: false,
        }),
      )

      // No select per row: the category is text that opens the list (#266).
      expect(
        within(screen.getByRole('listitem', { name: 'Fakemart' })).queryByRole(
          'combobox',
        ),
      ).not.toBeInTheDocument()
      screen.getByRole('button', { name: 'Modifier Fakemart' }).focus()
      await user.tab()
      const trigger = screen.getByRole('button', {
        name: 'Catégorie de Fakemart',
      })
      expect(trigger).toHaveFocus()
      await user.keyboard('{Enter}')
      await user.click(
        await screen.findByRole('menuitemradio', { name: 'Courses' }),
      )
      expect(api.transactionsControllerUpdate).toHaveBeenLastCalledWith({
        path: { id: shopRow.id },
        body: { categoryId: groceries.id },
        throwOnError: false,
      })
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith(
          'Classée dans « Courses »',
          expect.objectContaining({ description: 'Fakemart' }),
        ),
      )

      api.transactionsControllerUpdate.mockReturnValueOnce(ok(shopRow))
      expect(lastToastAction().label).toBe('Annuler')
      lastToastAction().onClick()
      await waitFor(() =>
        expect(api.transactionsControllerUpdate).toHaveBeenLastCalledWith({
          path: { id: shopRow.id },
          body: expect.objectContaining({ categoryId: null }),
          throwOnError: false,
        }),
      )
    })

    it('edits the amount of a manual row in place and undoes it from the toast', async () => {
      api.transactionsControllerList.mockReturnValue(
        listOf([...rows, manualRow]),
      )
      api.transactionsControllerUpdateManual.mockImplementation(
        ({ body }: { body: { amountCents?: number } }) =>
          ok({ ...manualRow, amountCents: -(body.amountCents ?? 1_250) }),
      )
      const { user } = setup()
      await waitForRows()

      // Tab from the row reaches its amount, Enter opens it.
      screen.getByRole('button', { name: 'Modifier Marché' }).focus()
      await user.tab()
      await user.tab()
      expect(
        screen.getByRole('button', { name: 'Modifier le montant de Marché' }),
      ).toHaveFocus()
      await user.keyboard('{Enter}')
      const amount = screen.getByLabelText('Montant de Marché')
      expect(amount).toHaveValue('12,50')
      await user.clear(amount)
      await user.type(amount, '30{Enter}')
      await waitFor(() =>
        expect(api.transactionsControllerUpdateManual).toHaveBeenCalledWith({
          path: { id: manualRow.id },
          body: { amountCents: 3_000 },
          throwOnError: false,
        }),
      )
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith(
          'Montant modifié',
          expect.objectContaining({ description: 'Marché' }),
        ),
      )
      expect(
        screen.getByRole('listitem', { name: 'Marché' }),
      ).toHaveTextContent(euros(-3_000).replace('-', '−'))

      // Leaving the edit hands the focus back to the amount.
      expect(
        screen.getByRole('button', { name: 'Modifier le montant de Marché' }),
      ).toHaveFocus()
      // An imported row has no amount edit in place.
      expect(
        screen.queryByRole('button', {
          name: 'Modifier le montant de Fakemart',
        }),
      ).not.toBeInTheDocument()

      lastToastAction().onClick()
      await waitFor(() =>
        expect(api.transactionsControllerUpdateManual).toHaveBeenLastCalledWith(
          {
            path: { id: manualRow.id },
            body: {
              amountCents: 1_250,
              direction: 'out',
              kind: 'expense',
              categoryId: groceries.id,
              bookingDate: '2026-11-03',
              label: 'Marché',
              accountId: ACCOUNT_ID,
              isOneOff: false,
              note: null,
            },
            throwOnError: false,
          },
        ),
      )
    })

    it('splits a transaction between categories and undoes it', async () => {
      const { user } = setup()
      await waitForRows()
      api.transactionEditControllerSave.mockImplementation(
        ({
          body: { split },
        }: {
          body: {
            split: { parts: { categoryId: string; amountCents: number }[] }
          }
        }) =>
          ok({
            ...shopRow,
            categoryId: groceries.id,
            category: { ...groceries },
            needsReview: false,
            splits: split.parts.map((part, index) => ({
              id: `s000000${index}-0000-4000-8000-000000000000`,
              ...part,
              kind: 'expense' as const,
              category: {
                ...(part.categoryId === groceries.id ? groceries : household),
              },
            })),
          }),
      )

      await user.click(
        screen.getByRole('button', { name: 'Modifier Fakemart' }),
      )
      const editor = await screen.findByRole('dialog')
      // A row without a category opens on its categories (#398).
      await user.click(
        within(editor).getByRole('button', { name: 'Retour à l’opération' }),
      )
      await user.click(
        within(editor).getByRole('button', { name: /^Répartir/ }),
      )
      const form = within(editor).getByRole('group', {
        name: 'Répartir entre catégories',
      })
      // The whole amount starts in the first part.
      expect(within(form).getByLabelText('Montant de la part 1')).toHaveValue(
        '45,50',
      )
      await chooseCategory(
        user,
        categoryField('Catégorie de la part 1', form),
        groceries.name,
      )
      const first = within(form).getByLabelText('Montant de la part 1')
      await user.clear(first)
      await user.type(first, '30')
      expect(form).toHaveTextContent(`Reste à répartir : ${euros(1_550)}`)
      await chooseCategory(
        user,
        categoryField('Catégorie de la part 2', form),
        household.name,
      )
      await user.type(
        within(form).getByLabelText('Montant de la part 2'),
        '15,5',
      )
      expect(form).toHaveTextContent('Tout est réparti')
      // Kept as typed (#435): ‹ back to the options, nothing to validate.
      await user.click(
        within(editor).getByRole('button', { name: 'Retour aux options' }),
      )

      // Back on the options of the editor, which shows the split, unsaved.
      await waitFor(() =>
        expect(
          within(editor).getByRole('button', { name: /^Répartition/ }),
        ).toHaveTextContent('Courses, Maison'),
      )
      expect(api.transactionEditControllerSave).not.toHaveBeenCalled()
      await user.click(
        within(editor).getByRole('button', { name: 'Enregistrer' }),
      )
      await waitFor(() =>
        expect(api.transactionEditControllerSave).toHaveBeenCalledWith({
          path: { id: shopRow.id },
          body: {
            split: {
              parts: [
                { categoryId: groceries.id, amountCents: -3_000 },
                { categoryId: household.id, amountCents: -1_550 },
              ],
            },
          },
          throwOnError: false,
        }),
      )
      await waitFor(() =>
        expect(
          screen.getByRole('listitem', { name: 'Fakemart' }),
        ).toHaveTextContent('Courses, Maison'),
      )

      // Undo: no split any more, and the row back as it was, in one save.
      api.transactionEditControllerSave.mockReturnValue(ok(shopRow))
      lastToastAction().onClick()
      await waitFor(() =>
        expect(api.transactionEditControllerSave).toHaveBeenLastCalledWith({
          path: { id: shopRow.id },
          body: {
            changes: { categoryId: null, kind: 'expense', needsReview: true },
            split: null,
          },
          throwOnError: false,
        }),
      )
    })

    it('follows an expense every month from « Abonnement » (#784)', async () => {
      const { user } = setup()
      await waitForRows()
      api.transactionEditControllerSave.mockImplementation(() =>
        ok({
          ...shopRow,
          recurringItem: { id: 'ri1', name: 'Fakemart', cadence: 'monthly' },
        }),
      )
      await user.click(
        screen.getByRole('button', { name: 'Modifier Fakemart' }),
      )
      const editor = await screen.findByRole('dialog')
      await user.click(
        within(editor).getByRole('button', { name: 'Retour à l’opération' }),
      )
      const row = within(editor).getByRole('button', { name: /^Abonnement/ })
      expect(row).toHaveTextContent('Non')
      await user.click(row)
      await user.click(
        within(editor).getByRole('radio', { name: 'Payé d’avance' }),
      )
      expect(
        within(editor).getByRole('radio', { name: /^12 mois/ }),
      ).toBeChecked()
      await user.click(
        within(editor).getByRole('radio', { name: 'Chaque mois' }),
      )
      await user.click(within(editor).getByRole('button', { name: 'Suivre' }))
      await waitFor(() =>
        expect(
          within(editor).getByRole('button', { name: /^Abonnement/ }),
        ).toHaveTextContent('Chaque mois'),
      )
      await user.click(
        within(editor).getByRole('button', { name: 'Enregistrer' }),
      )
      await waitFor(() =>
        expect(api.transactionEditControllerSave).toHaveBeenCalledWith({
          path: { id: shopRow.id },
          body: { recurringCadence: 'monthly' },
          throwOnError: false,
        }),
      )
    })

    it('refuses a split that does not add up', async () => {
      const { user } = setup()
      await waitForRows()
      await user.click(
        screen.getByRole('button', { name: 'Modifier Fakemart' }),
      )
      const editor = await screen.findByRole('dialog')
      // A row without a category opens on its categories (#398).
      await user.click(
        within(editor).getByRole('button', { name: 'Retour à l’opération' }),
      )
      await user.click(
        within(editor).getByRole('button', { name: /^Répartir/ }),
      )
      const form = within(editor).getByRole('group', {
        name: 'Répartir entre catégories',
      })
      await chooseCategory(
        user,
        categoryField('Catégorie de la part 1', form),
        groceries.name,
      )
      await chooseCategory(
        user,
        categoryField('Catégorie de la part 2', form),
        household.name,
      )
      await user.type(within(form).getByLabelText('Montant de la part 2'), '1')
      // Back on the options it is « À compléter », and ✓ brings its screen
      // back with what is wrong, saving nothing (#435).
      await user.click(
        within(editor).getByRole('button', { name: 'Retour aux options' }),
      )
      expect(
        within(editor).getByRole('button', { name: /^Répartition/ }),
      ).toHaveTextContent('À compléter')
      await user.click(
        within(editor).getByRole('button', { name: 'Enregistrer' }),
      )
      expect(
        within(editor).getByRole('group', {
          name: 'Répartir entre catégories',
        }),
      ).toHaveTextContent(
        'Les parts doivent faire exactement le montant de l’opération',
      )
      expect(api.transactionEditControllerSave).not.toHaveBeenCalled()
    })

    it('keeps the bank amount and date of an imported row (#398)', async () => {
      const { user } = setup()
      await waitForRows()
      await user.click(
        screen.getByRole('button', { name: 'Modifier Fakemart' }),
      )
      const editor = await screen.findByRole('dialog')
      // Only its category and its options: amount and day are the bank's,
      // said once, no step for them on the line.
      expect(
        within(editor).queryByRole('button', { name: /Montant/ }),
      ).not.toBeInTheDocument()
      expect(
        within(editor).queryByRole('button', { name: /Détails/ }),
      ).not.toBeInTheDocument()
      await user.click(
        within(editor).getByRole('button', { name: 'Retour à l’opération' }),
      )
      expect(editor).toHaveTextContent(
        'Montant et jour de la banque : ils ne se modifient pas.',
      )
    })

    it('puts the bank values back on a row corrected before (#398)', async () => {
      const corrected = {
        ...shopRow,
        categoryId: groceries.id,
        category: { ...groceries },
        amountCents: -4_000,
        originalAmountCents: -4_550,
      }
      api.transactionsControllerList.mockReturnValue(listOf([corrected]))
      const { user } = setup()
      await screen.findByRole('button', { name: 'Modifier Fakemart' })
      api.transactionEditControllerSave.mockReturnValue(ok(shopRow))
      await user.click(
        screen.getByRole('button', { name: 'Modifier Fakemart' }),
      )
      const editor = await screen.findByRole('dialog')
      expect(editor).toHaveTextContent(
        `Corrigée à la main avant : la banque dit ${euros(-4_550)}`,
      )
      await user.click(
        within(editor).getByRole('button', {
          name: 'Rétablir les valeurs de la banque',
        }),
      )
      // In the draft until ✓ (#435), and back with « Garder la correction ».
      expect(editor).toHaveTextContent(
        'Les valeurs de la banque seront rétablies à l’enregistrement',
      )
      expect(api.transactionEditControllerSave).not.toHaveBeenCalled()
      await user.click(
        within(editor).getByRole('button', { name: 'Enregistrer' }),
      )
      await waitFor(() =>
        expect(api.transactionEditControllerSave).toHaveBeenCalledWith({
          path: { id: shopRow.id },
          body: { restoreBankValues: true },
          throwOnError: false,
        }),
      )
      // The bank values cannot be corrected again: no « Annuler ».
      await waitFor(() =>
        expect(toast.success).toHaveBeenLastCalledWith(
          'Opération enregistrée',
          { description: 'Fakemart' },
        ),
      )
    })

    it('adds an income by hand from the page, with undo', async () => {
      const { user } = setup()
      await waitForRows()
      const created = transaction(5, {
        rawLabel: 'Prime',
        amountCents: 30_000,
        kind: 'income',
        categoryId: salary.id,
        category: { ...salary },
        manual: true,
      })
      api.transactionsControllerCreateManual.mockReturnValue(ok(created))

      // The kind is chosen first (#398): three page actions.
      await user.click(
        screen.getByRole('button', { name: 'Ajouter un revenu' }),
      )
      const sheet = await screen.findByRole('dialog', {
        name: 'Ajouter un revenu',
      })
      // Amount, category, then the details.
      await user.type(within(sheet).getByLabelText('Montant'), '300')
      // The kind sets the sign, shown on the amount.
      expect(
        within(sheet).getByRole('button', {
          name: 'Entrée d’argent, changer de signe',
        }),
      ).toHaveTextContent('+')
      await user.click(within(sheet).getByRole('button', { name: 'Suivant' }))
      await user.click(
        within(
          within(sheet).getByRole('radiogroup', { name: 'Catégorie' }),
        ).getByRole('radio', { name: salary.name }),
      )
      // The label and the rest in « Options » (#398).
      await user.click(
        within(sheet).getByRole('button', { name: /^\d\. Options/ }),
      )
      await user.type(within(sheet).getByLabelText('Libellé'), 'Prime')
      await user.click(
        within(sheet).getByRole('switch', { name: /Exceptionnelle/ }),
      )
      await user.click(within(sheet).getByRole('button', { name: 'Ajouter' }))

      await waitFor(() =>
        expect(api.transactionsControllerCreateManual).toHaveBeenCalledWith({
          body: {
            amountCents: 30_000,
            kind: 'income',
            direction: 'in',
            categoryId: salary.id,
            bookingDate: '2026-11-05',
            label: 'Prime',
            accountId: ACCOUNT_ID,
            isOneOff: true,
            note: null,
            // Sent again under the same key, it is written once (#1294).
            key: expect.any(String),
          },
          throwOnError: false,
          signal: expect.any(AbortSignal),
        }),
      )
      api.transactionsControllerRemoveManual.mockReturnValue(
        Promise.resolve({ response: { ok: true, status: 204 } }),
      )
      lastToastAction().onClick()
      await waitFor(() =>
        expect(api.transactionsControllerRemoveManual).toHaveBeenCalledWith({
          path: { id: created.id },
          throwOnError: false,
        }),
      )
    })
  })
})
