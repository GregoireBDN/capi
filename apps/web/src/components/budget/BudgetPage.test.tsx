import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import { pickCategory } from '#/test/category-picker'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  BudgetHistoryDto,
  BudgetLineDto,
  BudgetMonthDto,
  BudgetFixedChargesDto,
  BudgetPrepareDto,
  CategoryDto,
  IncomeSuggestionsDto,
} from '#/api/types.gen'
import { BudgetPage } from './BudgetPage'
import { pickMonth } from '#/test/pick-month'

const api = vi.hoisted(() => ({
  categoriesControllerList: vi.fn(),
  budgetsControllerMonth: vi.fn(),
  budgetsControllerHistory: vi.fn(),
  budgetsControllerPrepare: vi.fn(),
  budgetsControllerFixedCharges: vi.fn(),
  budgetsControllerIncomeSuggestions: vi.fn(),
  budgetsControllerUpsert: vi.fn(),
  budgetsControllerRemove: vi.fn(),
  envelopesControllerMonth: vi.fn(),
  envelopesControllerDetail: vi.fn(),
  envelopesControllerList: vi.fn(),
}))
const navigate = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)

vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({
    to,
    search,
    children,
    ...props
  }: {
    to: string
    search?: Record<string, string>
    children: ReactNode
  }) => (
    <a href={`${to}?${new URLSearchParams(search).toString()}`} {...props}>
      {children}
    </a>
  ),
}))

/** Testing Library collapses the narrow no-break spaces `Intl` emits. */
const text = (value: string) => value.replace(/\s/g, ' ')

/** Synthetic data only. */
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

/** Class of the category icon's glyph in `element`. */
function glyph(element: HTMLElement): string {
  return (
    element
      .querySelector('[data-slot="category-icon"] svg')
      ?.getAttribute('class') ?? ''
  )
}
const leisure: CategoryDto = {
  ...category(2, 'Loisirs', 'expense'),
  icon: 'ticket',
}
const transport: CategoryDto = {
  ...category(3, 'Transport', 'expense'),
  icon: 'car',
}
const salary = category(4, 'Salaire', 'income')
const family = category(5, 'Famille', 'income')

function line(
  c: CategoryDto,
  targetCents: number,
  spentCents: number,
  status: BudgetLineDto['status'],
): BudgetLineDto {
  return {
    categoryId: c.id,
    slug: c.slug,
    name: c.name,
    color: c.color,
    icon: c.icon,
    targetCents,
    effectiveFrom: '2026-09',
    note: null,
    tracked: false,
    spentCents,
    spentExcludingOneOffsCents: spentCents,
    grossSpentCents: spentCents,
    envelopePaidCents: 0,
    envelopes: [],
    prepaid: [],
    remainingCents: targetCents - spentCents,
    percentUsed: Math.round((spentCents * 1000) / targetCents) / 10,
    status,
  }
}

const monthData: BudgetMonthDto = {
  month: '2026-10',
  period: {
    month: '2026-10',
    dataUntil: '2026-11-03',
    status: 'complete',
    throughDay: null,
    previousMonth: '2026-09',
    previousUntil: '2026-09-30',
    defaultMonth: '2026-11',
  },
  items: [
    {
      ...line(leisure, 10_000, 15_000, 'over'),
      spentExcludingOneOffsCents: 5_000,
    },
    line(groceries, 40_000, 20_000, 'ok'),
  ],
  totals: {
    targetCents: 50_000,
    spentCents: 35_000,
    spentExcludingOneOffsCents: 25_000,
    envelopePaidCents: 0,
    remainingCents: 15_000,
    percentUsed: 70,
    status: 'ok',
    budgetCount: 2,
    overCount: 1,
    warningCount: 0,
  },
  unbudgeted: {
    totalCents: 8_000,
    categoryCount: 2,
    top: [
      {
        categoryId: transport.id,
        slug: transport.slug,
        name: transport.name,
        color: transport.color,
        icon: transport.icon,
        budgetable: true,
        spentCents: 6_000,
      },
      {
        categoryId: null,
        slug: null,
        name: null,
        color: null,
        icon: null,
        budgetable: false,
        spentCents: 2_000,
      },
    ],
  },
  income: {
    items: [
      {
        categoryId: salary.id,
        slug: salary.slug,
        name: salary.name,
        color: salary.color,
        icon: null,
        plannedCents: 210_000,
        effectiveFrom: '2026-09',
        note: 'Estimation, à corriger avec la fiche de paie',
        receivedCents: 205_000,
        expectedByNowCents: null,
        expectedOn: null,
        status: 'short',
      },
    ],
    totals: {
      plannedCents: 210_000,
      receivedCents: 205_000,
      unplannedCents: 1_500,
      lineCount: 1,
    },
  },
  plan: {
    plannedIncomeCents: 210_000,
    budgetedExpensesCents: 50_000,
    toSaveCents: 160_000,
  },
}

const emptyMonth: BudgetMonthDto = {
  ...monthData,
  items: [],
  totals: {
    ...monthData.totals,
    targetCents: 0,
    spentCents: 0,
    budgetCount: 0,
    overCount: 0,
  },
  unbudgeted: { totalCents: 0, categoryCount: 0, top: [] },
  income: {
    items: [],
    totals: {
      plannedCents: 0,
      receivedCents: 0,
      unplannedCents: 0,
      lineCount: 0,
    },
  },
  plan: {
    plannedIncomeCents: 0,
    budgetedExpensesCents: 0,
    toSaveCents: null,
  },
}

const noIncome = {
  plannedIncomeCents: 0,
  receivedIncomeCents: 0,
  plannedSavingsCents: null,
}

const history: BudgetHistoryDto = {
  months: ['2026-09', '2026-10'],
  categories: [
    {
      categoryId: leisure.id,
      slug: leisure.slug,
      name: leisure.name,
      color: leisure.color,
      icon: null,
      months: [
        {
          month: '2026-09',
          targetCents: 10_000,
          spentCents: 9_000,
          status: 'warning',
        },
        {
          month: '2026-10',
          targetCents: 10_000,
          spentCents: 15_000,
          status: 'over',
        },
      ],
    },
  ],
  income: [],
  totals: [
    {
      month: '2026-09',
      targetCents: 10_000,
      spentCents: 9_000,
      status: 'warning',
      ...noIncome,
    },
    {
      month: '2026-10',
      targetCents: 10_000,
      spentCents: 15_000,
      status: 'over',
      ...noIncome,
    },
  ],
}

const incomeSuggestions: IncomeSuggestionsDto = {
  month: '2026-10',
  items: [
    {
      categoryId: salary.id,
      slug: salary.slug,
      name: salary.name,
      color: salary.color,
      icon: null,
      suggestedCents: 210_000,
      currentPlannedCents: null,
      sources: ['Acme'],
    },
  ],
}

/** Groceries: one charge in, one to come (#999). Synthetic names. */
const fixedCharges: BudgetFixedChargesDto = {
  month: '2026-10',
  items: [
    {
      categoryId: groceries.id,
      charges: [
        {
          recurringItemId: 'r1',
          name: 'Panier bio',
          amountCents: 2_000,
          charged: true,
          on: '2026-10-02',
        },
        {
          recurringItemId: 'r2',
          name: 'Livraison',
          amountCents: 1_500,
          charged: false,
          on: '2026-10-20',
        },
      ],
      fixedCents: 3_500,
      toComeCents: 1_500,
    },
  ],
}

const suggestions: BudgetPrepareDto = {
  month: '2026-10',
  months: ['2026-07', '2026-08', '2026-09'],
  monthsWithData: 3,
  items: [
    {
      categoryId: groceries.id,
      slug: groceries.slug,
      name: groceries.name,
      color: groceries.color,
      icon: null,
      averageCents: 31_183,
      suggestedCents: 31_200,
      currentTargetCents: null,
      fixedCents: 3_500,
      restCents: 27_683,
      charges: fixedCharges.items[0].charges.map((c) => ({
        ...c,
        charged: false,
      })),
    },
    {
      categoryId: leisure.id,
      slug: leisure.slug,
      name: leisure.name,
      color: leisure.color,
      icon: null,
      averageCents: 9_950,
      suggestedCents: 10_000,
      currentTargetCents: 12_000,
      fixedCents: 0,
      restCents: 9_950,
      charges: [],
    },
  ],
}

function ok<T>(data: T) {
  return Promise.resolve({
    data,
    response: new Response(null, { status: 200 }),
  })
}

/** `null`: no month in the URL (the API picks it). */
function renderPage(month: string | null = '2026-10') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const onMonthChange = vi.fn()
  render(
    <QueryClientProvider client={queryClient}>
      <BudgetPage month={month ?? undefined} onMonthChange={onMonthChange} />
    </QueryClientProvider>,
  )
  return { onMonthChange }
}

// Radix Switch measures itself; jsdom has no ResizeObserver.
if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

describe('BudgetPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-15T10:00:00Z'))
    for (const fn of Object.values(api)) fn.mockReset()
    api.categoriesControllerList.mockImplementation(() =>
      ok([groceries, leisure, transport, salary, family]),
    )
    api.budgetsControllerMonth.mockImplementation(() => ok(monthData))
    api.envelopesControllerMonth.mockImplementation(() =>
      ok({ month: '2026-10', paidCents: 0, envelopes: [] }),
    )
    api.budgetsControllerHistory.mockImplementation(() => ok(history))
    api.budgetsControllerPrepare.mockImplementation(() => ok(suggestions))
    api.budgetsControllerFixedCharges.mockImplementation(() => ok(fixedCharges))
    api.budgetsControllerIncomeSuggestions.mockImplementation(() =>
      ok(incomeSuggestions),
    )
    api.budgetsControllerUpsert.mockImplementation(
      ({ body }: { body: { monthlyTargetCents: number } }) =>
        ok({ id: 'b', monthlyTargetCents: body.monthlyTargetCents }),
    )
    api.budgetsControllerRemove.mockImplementation(() =>
      Promise.resolve({
        data: undefined,
        response: new Response(null, { status: 204 }),
      }),
    )
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the month totals and the budgets, overruns flagged', async () => {
    const user = userEvent.setup()
    renderPage()

    const list = await screen.findByRole('list', {
      name: 'Budgets par catégorie',
    })
    expect(api.budgetsControllerMonth).toHaveBeenCalledWith(
      expect.objectContaining({ query: { month: '2026-10' } }),
    )
    const rows = within(list).getAllByRole('listitem')
    // API order: highest share used first.
    expect(rows[0]).toHaveAttribute('data-status', 'over')
    expect(within(rows[0]).getByText('Loisirs')).toBeInTheDocument()
    // One figure per card (#999): what is left, or what went over.
    expect(text(rows[0].textContent)).toContain('50 € dépassés')
    expect(text(rows[0].textContent)).toContain('dont exceptionnel 100,00 €')
    expect(rows[1]).toHaveAttribute('data-status', 'ok')
    // The target beside the name, then what is paid and what is left in the
    // bar (#1814), with no landmark on it.
    expect(text(rows[1].textContent)).toContain('sur 400 €200 €200 €')
    expect(
      rows[1].querySelector('[data-slot="figure-bar"][data-size="row"]'),
    ).toBeInTheDocument()
    expect(
      rows[1].querySelector('[data-slot="meter-mark"]'),
    ).not.toBeInTheDocument()
    // Each budget heads its row with its category icon (#287).
    expect(glyph(rows[0])).toContain('lucide-ticket')
    expect(glyph(rows[1])).toContain('lucide-tag')

    // Tapping a row opens its actions, the same expenses on the
    // transactions page among them.
    await user.click(
      within(rows[0]).getByRole('button', { name: 'Loisirs, actions' }),
    )
    const actions = await screen.findByRole('dialog')
    expect(
      within(actions).getByRole('link', { name: 'Opérations Loisirs' }),
    ).toHaveAttribute(
      'href',
      `/transactions?month=2026-10&category=${leisure.id}&kind=expense`,
    )
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )

    const total = screen.getByRole('meter', {
      name: 'Payé sur le budget du mois',
    })
    expect(total).toHaveAttribute('aria-valuenow', '35000')
    // The page's answer (#434): what is left, the lines over their target.
    const answer = document.querySelector('[data-slot="budget-answer"]')
    expect(answer).toHaveTextContent(/Reste à dépenser|Dépassement/)
    expect(answer).not.toHaveTextContent('Hors budget')
    // Spending outside the budgets, uncategorized included: one row,
    // its list in a sheet.
    await user.click(screen.getByRole('button', { name: /^Hors budget/ }))
    const outside = await screen.findByRole('list', {
      name: 'Dépenses hors budget',
    })
    expect(within(outside).getByText('Sans catégorie')).toBeInTheDocument()
    const outsideRows = within(outside).getAllByRole('listitem')
    expect(glyph(outsideRows[0])).toContain('lucide-car')
    expect(glyph(outsideRows[1])).toContain('lucide-circle-question-mark')
    // Every row opens its operations; one key under them sets a target
    // (#288, #1556).
    expect(within(outside).queryByRole('button')).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Fixer un objectif' }),
    ).toBeInTheDocument()
  })

  it('shows what an envelope paid as its own line and under its categories (#430)', async () => {
    const paid = {
      envelopeId: 'env-1',
      name: 'Lisbonne',
      icon: 'plane',
      color: '#e87ba4',
      paidCents: 9_500,
    }
    api.budgetsControllerMonth.mockImplementation(() =>
      ok({
        ...monthData,
        items: [
          {
            ...line(leisure, 10_000, 15_000, 'ok'),
            envelopePaidCents: 9_500,
            envelopes: [paid],
          },
        ],
        totals: { ...monthData.totals, envelopePaidCents: 9_500 },
      }),
    )
    api.envelopesControllerMonth.mockImplementation(() =>
      ok({
        month: '2026-10',
        paidCents: 9_500,
        envelopes: [
          {
            envelopeId: 'env-1',
            name: 'Lisbonne',
            icon: 'plane',
            color: '#e87ba4',
            paidCents: 9_500,
            putAsideCents: 20_000,
            leftCents: 10_500,
            categories: [{ categoryId: leisure.id, paidCents: 9_500 }],
          },
        ],
      }),
    )
    renderPage()
    const envelopeLine = await screen.findByRole('button', {
      name: 'Enveloppe Lisbonne',
    })
    // What was put aside, then what it paid and what is left in the bar.
    expect(envelopeLine).toHaveTextContent(/200\s€95\s€105\s€/)
    expect(await screen.findByText(/\+ 95\s€ par Lisbonne/)).toBeInTheDocument()
  })

  it('shows the planned income, what came in and what the plan leaves to save (#315)', async () => {
    renderPage()

    const card = await screen.findByRole('region', { name: 'Revenus prévus' })
    const rows = within(card).getAllByRole('listitem')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveAttribute('data-status', 'short')
    // The planned amount and the state as words for readers (E, 2026-12-15).
    expect(text(rows[0].textContent)).toContain('2 100 €')
    expect(text(rows[0].textContent)).toContain('Manque 50,00 €')
    expect(text(rows[0].textContent)).not.toContain('Estimation')

    const balance = card.querySelector('[aria-label="Équilibre du budget"]')
    expect(text(balance?.textContent ?? '')).toBe('À épargner1 600 €')

    // A row opens its form at once (#1265), the month's income a key of it.
    await userEvent.click(
      within(card).getByRole('button', {
        name: 'Modifier le revenu prévu Salaire',
      }),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'Opérations Salaire' }),
    )
    expect(navigate).toHaveBeenCalledWith({
      to: '/transactions',
      search: { month: '2026-10', category: salary.id, kind: 'income' },
    })
  })

  it('edits a planned income without the envelope switch', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(
      await screen.findByRole('button', {
        name: 'Modifier le revenu prévu Salaire',
      }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).queryByRole('switch', { name: 'Suivre sur l’accueil' }),
    ).not.toBeInTheDocument()
    const amount = within(dialog).getByLabelText('Prévu par mois')
    expect(amount).toHaveValue('2\u202f100')
    await user.clear(amount)
    await user.type(amount, '2080')
    await user.click(
      within(dialog).getByRole('button', { name: 'Enregistrer' }),
    )
    await waitFor(() =>
      expect(api.budgetsControllerUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { categoryId: salary.id },
          body: expect.objectContaining({
            monthlyTargetCents: 208_000,
            effectiveFrom: '2026-10',
            tracked: undefined,
          }),
        }),
      ),
    )
  })

  it('prepares the income from the recurring credits when none is planned', async () => {
    api.budgetsControllerMonth.mockImplementation(() => ok(emptyMonth))
    const user = userEvent.setup()
    renderPage()

    const card = await screen.findByRole('region', { name: 'Revenus prévus' })
    expect(within(card).getByText('Pas encore de revenu')).toBeInTheDocument()
    await user.click(
      within(card).getByRole('button', { name: 'Proposer mes revenus' }),
    )
    // One panel for the targets and the income (#1266).
    const dialog = await screen.findByRole('dialog', { name: 'Propositions' })
    const incomes = within(dialog).getByRole('region', { name: 'Revenus' })
    expect(
      within(incomes).getByRole('checkbox', { name: 'Salaire' }),
    ).toBeChecked()
    expect(within(incomes).getByText('2 100 €')).toBeInTheDocument()
    // Only the income is kept.
    await user.click(within(dialog).getByRole('checkbox', { name: 'Courses' }))
    await user.click(
      within(dialog).getByRole('button', { name: 'Enregistrer' }),
    )
    await waitFor(() =>
      expect(api.budgetsControllerUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { categoryId: salary.id },
          body: expect.objectContaining({
            monthlyTargetCents: 210_000,
            effectiveFrom: '2026-10',
          }),
        }),
      ),
    )
  })

  it('opens on the current month, even when the data stops earlier', async () => {
    api.budgetsControllerMonth.mockImplementation(() =>
      ok({
        ...monthData,
        month: '2026-11',
        period: {
          ...monthData.period,
          month: '2026-11',
          dataUntil: '2026-10-28',
          status: 'empty',
          defaultMonth: '2026-10',
        },
      }),
    )
    const { onMonthChange } = renderPage(null)

    expect(await screen.findByText('Novembre 2026')).toBeInTheDocument()
    expect(api.budgetsControllerMonth).toHaveBeenCalledWith({
      query: { month: '2026-11' },
      throwOnError: false,
    })
    // The history follows the month shown.
    await waitFor(() =>
      expect(api.budgetsControllerHistory).toHaveBeenCalledWith(
        expect.objectContaining({ query: { month: '2026-11', months: 6 } }),
      ),
    )
    expect(onMonthChange).not.toHaveBeenCalled()
  })

  it('opens « Ajouter un budget » followed during the month, from the dashboard', async () => {
    const onMonthChange = vi.fn()
    const onAddTrackedDone = vi.fn()
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <BudgetPage
          onMonthChange={onMonthChange}
          addTracked
          onAddTrackedDone={onAddTrackedDone}
        />
      </QueryClientProvider>,
    )

    const user = userEvent.setup()
    const dialog = await screen.findByRole('dialog')
    // The categories first, in the same panel.
    expect(within(dialog).queryByRole('switch')).not.toBeInTheDocument()
    await pickCategory(user, 'Transport')
    expect(
      within(dialog).getByRole('switch', { name: 'Suivre sur l’accueil' }),
    ).toBeChecked()
    // ‹ goes back to them.
    await user.click(within(dialog).getByRole('button', { name: 'Retour' }))
    expect(
      await within(dialog).findByRole('radiogroup', { name: 'Catégorie' }),
    ).toBeInTheDocument()
    expect(onAddTrackedDone).toHaveBeenCalledOnce()
  })

  it('moves between months by the month’s name, no arrows', async () => {
    const user = userEvent.setup()
    const { onMonthChange } = renderPage('2026-11')
    await screen.findByText('Novembre 2026')

    expect(screen.queryByRole('button', { name: /^Mois / })).toBeNull()
    await pickMonth(user, 'Octobre 2026')
    expect(onMonthChange).toHaveBeenCalledWith('2026-10')
    // ← still moves it on a keyboard.
    onMonthChange.mockClear()
    await user.keyboard('{ArrowLeft}')
    expect(onMonthChange).toHaveBeenCalledWith('2026-10')
  })

  it('edits a target from the month shown', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(
      await screen.findByRole('button', { name: 'Courses, actions' }),
    )
    await user.click(
      await screen.findByRole('button', { name: 'Modifier le budget Courses' }),
    )
    const dialog = await screen.findByRole('dialog')
    const amount = within(dialog).getByLabelText('Objectif par mois')
    expect(amount).toHaveValue('400')
    await user.clear(amount)
    // Letters never reach the field (#326).
    await user.type(amount, 'abc')
    expect(amount).toHaveValue('')
    await user.click(
      within(dialog).getByRole('button', { name: 'Enregistrer' }),
    )
    expect(within(dialog).getByText('Indiquez un montant')).toBeInTheDocument()
    expect(api.budgetsControllerUpsert).not.toHaveBeenCalled()

    await user.clear(amount)
    await user.type(amount, '350,50')
    // Followed during the month on the dashboard.
    const tracked = within(dialog).getByRole('switch', {
      name: 'Suivre sur l’accueil',
    })
    expect(tracked).not.toBeChecked()
    await user.click(tracked)
    await user.click(
      within(dialog).getByRole('button', { name: 'Enregistrer' }),
    )

    await waitFor(() =>
      expect(api.budgetsControllerUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { categoryId: groceries.id },
          body: {
            monthlyTargetCents: 35_050,
            effectiveFrom: '2026-10',
            note: null,
            tracked: true,
          },
        }),
      ),
    )
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    // Every budget view is refetched.
    expect(api.budgetsControllerMonth.mock.calls.length).toBeGreaterThan(1)
  })

  it('adds a budget for an unbudgeted category', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(
      await screen.findByRole('button', { name: /^Hors budget/ }),
    )
    await user.click(
      await screen.findByRole('button', { name: 'Fixer un objectif' }),
    )
    // Its category is chosen first, in the budget's own panel.
    const dialog = await screen.findByRole('dialog', {
      name: 'Nouveau budget',
    })
    await pickCategory(user, /Transport/)
    expect(
      within(dialog).getByRole('heading', { name: 'Transport' }),
    ).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Objectif par mois'), '80')
    await user.click(
      within(dialog).getByRole('button', { name: 'Enregistrer' }),
    )

    await waitFor(() =>
      expect(api.budgetsControllerUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { categoryId: transport.id },
          body: expect.objectContaining({ monthlyTargetCents: 8_000 }),
        }),
      ),
    )
  })

  it('applies an amount from another month on (#1265)', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(
      await screen.findByRole('button', {
        name: 'Modifier le revenu prévu Salaire',
      }),
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(
      within(dialog).getByRole('button', { name: /^À partir de/ }),
    )
    // The months take the form's place: never a panel over a panel.
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    await user.click(
      within(dialog).getByRole('button', { name: /^Décembre 2026/ }),
    )
    // One step of 50 €, the typed amount kept while the month was chosen.
    await user.click(within(dialog).getByRole('button', { name: /^Plus 50/ }))
    await user.click(
      within(dialog).getByRole('button', { name: 'Enregistrer' }),
    )
    await waitFor(() =>
      expect(api.budgetsControllerUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { categoryId: salary.id },
          body: expect.objectContaining({
            monthlyTargetCents: 215_000,
            effectiveFrom: '2026-12',
          }),
        }),
      ),
    )
  })

  it('stops a budget from the month shown after confirmation', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(
      await screen.findByRole('button', { name: 'Loisirs, actions' }),
    )
    await user.click(
      await screen.findByRole('button', { name: 'Modifier le budget Loisirs' }),
    )
    await user.click(
      await screen.findByRole('button', { name: 'Supprimer ce budget' }),
    )
    const confirm = await screen.findByRole('dialog', {
      name: /^Supprimer le budget Loisirs/,
    })
    await user.click(
      within(confirm).getByRole('button', { name: 'Supprimer le budget' }),
    )

    await waitFor(() =>
      expect(api.budgetsControllerRemove).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { categoryId: leisure.id },
          query: { from: '2026-10' },
        }),
      ),
    )
  })

  it('shows each line’s subscriptions, charged or to come (#999)', async () => {
    renderPage()

    const list = await screen.findByRole('list', {
      name: 'Budgets par catégorie',
    })
    const charges = await within(list).findByRole('list', {
      name: 'Abonnements et charges fixes',
    })
    const [paid, toCome] = within(charges).getAllByRole('listitem')
    expect(paid).toHaveAccessibleName(/^Panier bio, 20\s€, payé le 2$/)
    expect(paid).toHaveAttribute('data-charged', 'true')
    expect(toCome).toHaveAccessibleName(/^Livraison, 15\s€, prévu le 20$/)
    expect(toCome).toHaveAttribute('data-charged', 'false')
    expect(api.budgetsControllerFixedCharges).toHaveBeenCalledWith(
      expect.objectContaining({ query: { month: '2026-10' } }),
    )
    // The meter says what is still to come.
    const meter = within(list).getByRole('meter', { name: 'Courses' })
    expect(meter.getAttribute('aria-valuetext')).toContain('à venir')
  })

  it('offers suggestions when there is no budget yet', async () => {
    api.budgetsControllerMonth.mockImplementation(() => ok(emptyMonth))
    api.budgetsControllerHistory.mockImplementation(() =>
      ok({ months: history.months, categories: [], totals: [] }),
    )
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('Pas encore de budget')).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Proposer mes objectifs' }),
    )

    const sheet = await screen.findByRole('dialog', { name: 'Propositions' })
    const targets = within(sheet).getByRole('region', { name: 'Objectifs' })
    expect(
      within(sheet).getByText('à partir d’octobre 2026'),
    ).toBeInTheDocument()
    expect(api.budgetsControllerPrepare).toHaveBeenCalledWith(
      expect.objectContaining({ query: { month: '2026-10', months: 3 } }),
    )
    // Pre-ticked only where there is no target yet.
    const groceriesBox = within(targets).getByRole('checkbox', {
      name: 'Courses',
    })
    const leisureBox = within(targets).getByRole('checkbox', {
      name: 'Loisirs',
    })
    expect(groceriesBox).toBeChecked()
    expect(leisureBox).not.toBeChecked()
    // Before then after: the target in effect, then the proposed one.
    const leisureRow = leisureBox.closest('li')!
    expect(leisureRow).toHaveTextContent(/120\s€ →.*100\s€/)
    expect(within(sheet).queryByRole('textbox')).not.toBeInTheDocument()

    // The whole row ticks.
    await user.click(within(leisureRow).getByText('Loisirs'))
    expect(leisureBox).toBeChecked()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Salaire' }))

    await user.click(within(sheet).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(api.budgetsControllerUpsert).toHaveBeenCalledTimes(2),
    )
    expect(api.budgetsControllerUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { categoryId: groceries.id },
        body: expect.objectContaining({
          monthlyTargetCents: 31_200,
          effectiveFrom: '2026-10',
        }),
      }),
    )
    expect(api.budgetsControllerUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { categoryId: leisure.id },
        body: expect.objectContaining({ monthlyTargetCents: 10_000 }),
      }),
    )
  })

  it('follows a budget during the month from its sheet', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(
      await screen.findByRole('button', { name: 'Loisirs, actions' }),
    )
    const pin = await screen.findByRole('button', {
      name: 'Suivre pendant le mois',
    })
    expect(pin).toHaveAttribute('aria-pressed', 'false')
    await user.click(pin)
    await waitFor(() =>
      expect(api.budgetsControllerUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { categoryId: leisure.id },
          body: expect.objectContaining({
            monthlyTargetCents: 10_000,
            effectiveFrom: '2026-10',
            tracked: true,
          }),
        }),
      ),
    )
  })

  it('shows a budget’s last months in its sheet, overruns in words', async () => {
    const user = userEvent.setup()
    renderPage()

    // « Réel vs cible » left the page (2026-12-15).
    await screen.findByRole('list', { name: 'Budgets par catégorie' })
    expect(
      screen.queryByRole('region', { name: 'Réel vs cible' }),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Loisirs, actions' }))
    const months = await screen.findByRole('region', { name: 'Derniers mois' })
    // The month shown, then the months before it, newest first.
    expect(
      within(months).getByRole('group', {
        name: /^octobre 2026 : 150,00\s€ sur 100,00\s€, dépassé$/i,
      }),
    ).toBeInTheDocument()
    const before = within(months).getAllByRole('listitem')
    expect(before).toHaveLength(1)
    expect(before[0]).toHaveAttribute('data-status', 'warning')
    expect(text(before[0].textContent)).toContain('Sept.')
  })
})
