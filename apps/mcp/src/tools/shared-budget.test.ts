// Shared budget (#562): shared_budget lists the budgets, reads each joined
// one's month and says each one's part. Synthetic names and amounts only.
import { describe, expect, it } from 'vitest'
import type { SharedBudgetMonthDto, SharedBudgetsDto } from '../api/types.js'
import { connect } from '../test/mock-api.js'

const BUDGET = '00000000-0000-4000-8000-0000000000c1'

const list: SharedBudgetsDto = {
  budgets: [{ id: BUDGET, partnerName: 'Sam', state: 'joined' }],
  candidates: [],
}

const month: SharedBudgetMonthDto = {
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
}

describe('shared_budget', () => {
  it('reads each joined budget’s month with each one’s part', async () => {
    const { call, calls } = await connect({
      'GET /api/shared-budgets': list,
      'GET /api/shared-budgets/month': month,
    })
    const { text, isError } = await call('shared_budget', { month: '2026-11' })
    expect(isError).toBe(false)
    expect(calls[1]?.url.searchParams.get('budget')).toBe(BUDGET)
    expect(calls[1]?.url.searchParams.get('month')).toBe('2026-11')
    expect(text).toContain('Budget commun avec Sam')
    expect(text).toContain("connu jusqu'au")
    expect(text).toMatch(/- Sorties : 225,00\s€ sur 200,00\s€/)
    expect(text).toContain('dépassé')
  })

  it('names who a budget could be shared with when there is none', async () => {
    const { call } = await connect({
      'GET /api/shared-budgets': {
        budgets: [],
        candidates: [
          { contactId: '00000000-0000-4000-8000-0000000000c4', name: 'Sam' },
        ],
      },
    })
    const { text } = await call('shared_budget')
    expect(text).toContain('Possible avec : Sam')
  })
})
