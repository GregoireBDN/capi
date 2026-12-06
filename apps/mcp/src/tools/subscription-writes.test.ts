// review_subscriptions (#527): a preview without confirm writes nothing,
// confirm applies only what still differs, a second call changes nothing,
// cancelling is never possible here, a read token gets « lecture seule ».
// Synthetic data only.
import { describe, expect, it } from 'vitest'
import type { RecurringItemDto, RecurringSummaryDto } from '../api/types.js'
import { streamflix } from '../test/fixtures.js'
import { connect, jsonError } from '../test/mock-api.js'
import { expectPreviewGate } from '../test/preview-gate.js'

const gym: RecurringItemDto = {
  ...streamflix,
  id: '00000000-0000-4000-8000-0000000000r2',
  merchantKey: 'salle fictive',
  name: 'SALLE FICTIVE',
  status: 'suggested',
  typicalAmountCents: 2999,
  monthlyEquivalentCents: 2999,
  yearlyCostCents: 35988,
}

const insurance: RecurringItemDto = {
  ...streamflix,
  id: '00000000-0000-4000-8000-0000000000r3',
  merchantKey: 'assurance fictive',
  name: 'Assurance fictive',
  status: 'suggested',
  isSubscription: false,
  cadence: 'yearly',
  detectedCadence: 'yearly',
  typicalAmountCents: 24000,
  monthlyEquivalentCents: 2000,
  yearlyCostCents: 24000,
}

const summary: RecurringSummaryDto = {
  debits: {
    monthlyCents: 1399,
    yearlyCents: 16788,
    count: 1,
    subscriptions: { monthlyCents: 1399, yearlyCents: 16788, count: 1 },
    fixed: { monthlyCents: 0, yearlyCents: 0, count: 0 },
    variable: { monthlyCents: 0, yearlyCents: 0, count: 0 },
  },
  credits: { monthlyCents: 0, yearlyCents: 0, count: 0 },
  suggestedCount: 2,
  inactiveCount: 0,
  endedCount: 0,
}

/** A fake recurring API whose items change on PATCH. */
function recurringApi(status?: number) {
  const items = [streamflix, gym, insurance].map((i) => ({ ...i }))
  const patch =
    (id: string) => (_url: URL, body: Partial<RecurringItemDto>) => {
      if (status) return jsonError(status, { message: 'Refusé' })
      const item = items.find((i) => i.id === id) as RecurringItemDto
      Object.assign(item, body)
      return item
    }
  return {
    'GET /api/recurring': () => items,
    'GET /api/recurring/summary': summary,
    [`PATCH /api/recurring/${gym.id}`]: patch(gym.id),
    [`PATCH /api/recurring/${insurance.id}`]: patch(insurance.id),
    [`PATCH /api/recurring/${streamflix.id}`]: patch(streamflix.id),
  }
}

const REVIEW = {
  items: [
    {
      subscription: 'salle fictive',
      action: 'confirm',
      name: 'Salle de sport',
    },
    { subscription: 'Assurance', action: 'confirm', fixed_cost: true },
  ],
}

describe('review_subscriptions (#527)', () => {
  it('previews each change and the monthly total, writing nothing', async () => {
    const { call, writes } = await connect(recurringApi())
    const { text, isError } = await call('review_subscriptions', REVIEW)
    expect(isError).toBe(false)
    expect(text).toContain('APERÇU')
    expect(text).toContain(
      '- « SALLE FICTIVE » : 29,99 € · 29,99 € / mois · Compte courant · détecté → confirmé · nom « Salle de sport »',
    )
    expect(text).toContain(
      '- « Assurance fictive » : 240,00 € · 20,00 € / mois · Compte courant · détecté → confirmé · charge fixe · devient un prépayé de 12 mois',
    )
    expect(text).toContain(
      'Prélèvements récurrents confirmés : 13,99 € → 63,98 € / mois.',
    )
    expect(writes()).toHaveLength(0)
  })

  it('applies only with the id of its preview (#834)', async () => {
    await expectPreviewGate(
      await connect(recurringApi()),
      'review_subscriptions',
      REVIEW,
      { ...REVIEW, items: REVIEW.items.slice(0, 1) },
    )
  })

  it('applies with confirm, then a second call changes nothing', async () => {
    const { call, writes } = await connect(recurringApi())
    const done = await call('review_subscriptions', {
      ...REVIEW,
      confirm: true,
    })
    expect(done.text).toContain('Fait (2)')
    expect(writes().map((c) => [c.url.pathname, c.body])).toEqual([
      [
        `/api/recurring/${gym.id}`,
        { status: 'confirmed', name: 'Salle de sport' },
      ],
      [
        `/api/recurring/${insurance.id}`,
        { status: 'confirmed', isFixedCost: true },
      ],
    ])
    const again = await call('review_subscriptions', {
      items: [
        { subscription: 'Salle de sport', action: 'confirm' },
        {
          subscription: 'Assurance fictive',
          action: 'confirm',
          fixed_cost: true,
        },
      ],
      confirm: true,
    })
    expect(again.text).toContain('Rien à modifier')
    expect(writes()).toHaveLength(2)
  })

  it('dismisses a detection', async () => {
    const { call, writes } = await connect(recurringApi())
    await call('review_subscriptions', {
      items: [{ subscription: gym.id, action: 'dismiss' }],
      confirm: true,
    })
    expect(writes().map((c) => c.body)).toEqual([{ status: 'dismissed' }])
  })

  it('refuses to dismiss a confirmed item, before any write', async () => {
    const { call, writes } = await connect(recurringApi())
    const { text, isError } = await call('review_subscriptions', {
      items: [
        { subscription: 'salle fictive', action: 'confirm' },
        { subscription: 'Streamflix', action: 'dismiss' },
      ],
      confirm: true,
    })
    expect(isError).toBe(true)
    expect(text).toContain('déjà confirmé')
    expect(writes()).toHaveLength(0)
  })

  it('never sends an end date (cancelling stays cancel_subscription)', async () => {
    const { call, calls, writes } = await connect(recurringApi())
    const { isError } = await call('review_subscriptions', {
      items: [
        {
          subscription: 'salle fictive',
          action: 'confirm',
          endedOn: '2026-12-01',
        },
      ],
      confirm: true,
    })
    // An unknown argument is refused by the schema, or dropped.
    if (!isError) {
      expect(writes().map((c) => c.body)).toEqual([{ status: 'confirmed' }])
    } else {
      expect(writes()).toHaveLength(0)
    }
    for (const c of calls) expect(c.body ?? {}).not.toHaveProperty('endedOn')
  })

  it('explains that a read token cannot review', async () => {
    const { call } = await connect(recurringApi(403))
    const { text, isError } = await call('review_subscriptions', {
      ...REVIEW,
      confirm: true,
    })
    expect(isError).toBe(true)
    expect(text).toMatch(/lecture seule.*Rien n'a été modifié/s)
  })
})
