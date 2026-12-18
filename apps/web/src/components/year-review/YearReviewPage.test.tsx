import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { YearMonthDto, YearReviewDto } from '#/api/types.gen'
import { YearReviewPage } from './YearReviewPage'

const api = vi.hoisted(() => ({
  yearReviewControllerReview: vi.fn(),
  coverageControllerCoverage: vi.fn(),
}))
vi.mock('#/api', () => api)
const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))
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
    <a
      href={search ? `${to}?${new URLSearchParams(search).toString()}` : to}
      {...props}
    >
      {children}
    </a>
  ),
}))

/** Testing Library collapses the narrow no-break spaces `Intl` emits. */
const text = (value: string | null) => (value ?? '').replace(/\s/g, ' ')

/** Synthetic data only: income 2 500 € a month, December not known yet. */
function months(): YearMonthDto[] {
  return Array.from({ length: 12 }, (_, i) => {
    const month = `2026-${String(i + 1).padStart(2, '0')}`
    if (i === 11) {
      return {
        month,
        status: 'empty',
        throughDay: null,
        incomeCents: 0,
        expenseCents: 0,
        savedCents: 0,
      }
    }
    return {
      month,
      status: i === 10 ? 'partial' : 'complete',
      throughDay: i === 10 ? 28 : null,
      incomeCents: 250_000,
      expenseCents: -200_000,
      savedCents: 50_000,
    }
  })
}

const review: YearReviewDto = {
  period: {
    year: 2026,
    dataUntil: '2026-11-28',
    status: 'partial',
    until: '2026-11-28',
    previousYear: 2025,
    previousUntil: '2025-11-28',
    defaultYear: 2026,
  },
  years: [2025, 2026],
  totals: {
    incomeCents: 2_750_000,
    expenseCents: -2_200_000,
    savedCents: 550_000,
    savingsRate: 0.2,
  },
  previous: {
    incomeCents: 2_600_000,
    expenseCents: -2_150_000,
    savedCents: 450_000,
    savingsRate: 450_000 / 2_600_000,
  },
  months: months(),
  categories: [
    {
      categoryId: 'c-1',
      slug: 'loyer-fictif',
      name: 'Loyer fictif',
      color: '#dc2626',
      icon: 'house',
      spentCents: 950_000,
      previousSpentCents: 950_000,
      deltaCents: 0,
    },
    {
      categoryId: 'c-2',
      slug: 'repas-fictifs',
      name: 'Repas fictifs',
      color: '#ca8a04',
      icon: 'utensils',
      spentCents: 218_000,
      previousSpentCents: 154_000,
      deltaCents: 64_000,
    },
  ],
  otherCents: 1_032_000,
  biggestIncrease: {
    categoryId: 'c-2',
    slug: 'repas-fictifs',
    name: 'Repas fictifs',
    color: '#ca8a04',
    icon: 'utensils',
    spentCents: 218_000,
    previousSpentCents: 154_000,
    deltaCents: 64_000,
  },
  netWorth: {
    startDate: '2025-12-31',
    startCents: 2_480_000,
    endDate: '2026-11-29',
    endCents: 3_310_000,
  },
  recurring: { yearlyCents: 114_000, count: 6 },
  envelopes: { reachedCount: 2, withTargetCount: 3 },
}

function renderPage(onYearChange = vi.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <YearReviewPage onYearChange={onYearChange} />
    </QueryClientProvider>,
  )
}

describe('YearReviewPage', () => {
  beforeEach(() => {
    api.yearReviewControllerReview.mockReset()
  })

  it('answers with what was kept, then the months, categories and tiles', async () => {
    api.yearReviewControllerReview.mockResolvedValue({
      data: review,
      response: new Response(null, { status: 200 }),
    })
    renderPage()

    // In and out as two bars, the saved block at the end (like the month).
    const answer = await screen.findByRole('region', {
      name: 'L’année en bref',
    })
    expect(text(answer.textContent)).toContain('Revenus 27 500 €')
    expect(text(answer.textContent)).toContain('Épargné +5 500 €')
    // Like for like with the same days of 2025.
    expect(
      text(document.querySelector('[data-slot="year-compared"]')!.textContent),
    ).toBe('Données jusqu’au 28 nov. · +1 000 € vs 2025')
    expect(
      screen.getByRole('button', { name: 'Année suivante' }),
    ).toBeInTheDocument()

    // Twelve months, the partial one said so, the empty one not a link.
    expect(
      screen.getByRole('link', { name: /^novembre, jusqu’au 28/ }),
    ).toHaveAttribute('href', '/month-review?month=2026-11')
    expect(
      screen.getByRole('img', { name: 'décembre : pas encore de données' }),
    ).toBeInTheDocument()

    expect(screen.getByText('Loyer fictif')).toBeInTheDocument()
    expect(screen.getByText('Autres')).toBeInTheDocument()
    expect(
      text(document.querySelector('[data-slot="year-increase"]')!.textContent),
    ).toContain('1 540 € en 2025, au 28 nov.')

    expect(screen.getByText('2 sur 3')).toBeInTheDocument()
    expect(
      text(screen.getByText(/depuis janv\./).parentElement!.textContent),
    ).toBe('+8 300 € depuis janv.')
  })

  it('switches to a month or another year from the year under the title', async () => {
    api.yearReviewControllerReview.mockResolvedValue({
      data: review,
      response: new Response(null, { status: 200 }),
    })
    api.coverageControllerCoverage.mockResolvedValue({
      data: { months: ['2025-06', '2026-03'], defaultMonth: '2026-11' },
      response: new Response(null, { status: 200 }),
    })
    navigate.mockReset()
    const onYearChange = vi.fn()
    const user = userEvent.setup()
    renderPage(onYearChange)

    // No card nor label leads to the month any more: the year's picker does
    // (owner's « A · Dans le choix du mois », 2026-12-18).
    await user.click(
      await screen.findByRole('button', {
        name: 'Année 2026, choisir un mois ou l’année',
      }),
    )
    expect(
      screen.getByRole('button', { name: 'Toute l’année 2026' }),
    ).toHaveAttribute('aria-pressed', 'true')
    // January leaves the year too, though the picker starts from it.
    await user.click(screen.getByRole('button', { name: 'Janvier 2026' }))
    expect(navigate).toHaveBeenCalledWith({
      to: '/month-review',
      search: { month: '2026-01' },
    })

    await user.click(
      screen.getByRole('button', {
        name: 'Année 2026, choisir un mois ou l’année',
      }),
    )
    // The picker's own ‹ (the title's ‹ › keys have the same name).
    const picker = screen.getByRole('dialog')
    await user.click(
      within(picker).getByRole('button', { name: 'Année précédente' }),
    )
    await user.click(
      within(picker).getByRole('button', { name: 'Toute l’année 2025' }),
    )
    expect(onYearChange).toHaveBeenCalledWith(2025)
  })

  it('says when the year has no data', async () => {
    api.yearReviewControllerReview.mockResolvedValue({
      data: {
        ...review,
        period: { ...review.period, status: 'empty', until: null },
      },
      response: new Response(null, { status: 200 }),
    })
    renderPage()
    expect(
      await screen.findByText('Pas d’opérations en 2026'),
    ).toBeInTheDocument()
  })
})
