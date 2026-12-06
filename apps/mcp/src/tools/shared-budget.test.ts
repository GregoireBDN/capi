// Shared budget (#562): budget_status adds each joined budget's month with
// each one's part. Synthetic names and amounts only.
import { describe, expect, it } from 'vitest'
import type { ApiClient } from '../api/client.js'
import type { SharedBudgetMonthDto, SharedBudgetsDto } from '../api/types.js'
import { sharedBudgetsText } from './shared-budget.js'

const BUDGET = '00000000-0000-4000-8000-0000000000c1'

const month = {
  id: BUDGET,
  month: '2026-11',
  partnerName: 'Sam',
  state: 'joined',
  members: [
    {
      member: 'me',
      name: 'Vous',
      status: 'complete',
      dataUntil: null,
      syncedAt: null,
      spentCents: 21_000,
    },
    {
      member: 'partner',
      name: 'Sam',
      status: 'partial',
      dataUntil: '2026-11-18',
      syncedAt: null,
      spentCents: 25_000,
    },
  ],
  comparedThrough: 18,
  lines: [
    {
      id: '00000000-0000-4000-8000-0000000000c2',
      name: 'Sorties',
      icon: 'beer',
      color: '#e87ba4',
      targetCents: 20_000,
      effectiveFrom: '2026-10',
      meCents: 9_500,
      partnerCents: 13_000,
      spentCents: 22_500,
      remainingCents: -2_500,
      comparedCents: 20_000,
      paceCents: 12_000,
      status: 'over',
      categoryIds: ['00000000-0000-4000-8000-0000000000c3'],
      shareDetail: false,
      partnerShares: false,
    },
  ],
  totals: {
    targetCents: 20_000,
    spentCents: 22_500,
    remainingCents: -2_500,
    overCount: 1,
    warningCount: 0,
  },
} satisfies SharedBudgetMonthDto

function stub(list: SharedBudgetsDto) {
  const calls: { path: string; query?: unknown }[] = []
  const api = {
    get: (path: string, query?: unknown) => {
      calls.push({ path, query })
      return Promise.resolve(path === '/api/shared-budgets' ? list : month)
    },
  } as unknown as ApiClient
  return { api, calls }
}

describe('shared budgets in budget_status', () => {
  it('reads each joined budget’s month with each one’s part', async () => {
    const { api, calls } = stub({
      budgets: [{ id: BUDGET, partnerName: 'Sam', state: 'joined' }],
      candidates: [],
    })
    const text = await sharedBudgetsText(api, '2026-11')
    expect(calls[1]).toEqual({
      path: '/api/shared-budgets/month',
      query: { budget: BUDGET, month: '2026-11' },
    })
    expect(text).toContain('Budget commun avec « Sam »')
    expect(text).toContain("connu jusqu'au")
    expect(text).toMatch(/- « Sorties » : 225,00\s€ sur 200,00\s€/)
    expect(text).toContain('dépassé')
  })

  it('says nothing without a shared budget', async () => {
    const { api } = stub({ budgets: [], candidates: [] })
    expect(await sharedBudgetsText(api, undefined)).toBeNull()
  })
})
