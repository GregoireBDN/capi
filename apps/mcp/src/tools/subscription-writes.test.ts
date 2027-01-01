// review_subscriptions (#527): a preview without confirm writes nothing,
// confirm applies only what still differs, a second call changes nothing,
// cancelling is never possible here, a read token gets « lecture seule ».
// Synthetic data only.
import { describe, expect, it } from 'vitest'
import type {
  ContactDto,
  RecurringItemDto,
  RecurringSummaryDto,
} from '../api/types.js'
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

/** A housing benefit for two, confirmed (#950). */
const benefit: RecurringItemDto = {
  ...streamflix,
  id: '00000000-0000-4000-8000-0000000000r4',
  merchantKey: 'aide fictive',
  name: 'Aide logement fictive',
  direction: 'credit',
  isSubscription: false,
  typicalAmountCents: 30000,
  monthlyEquivalentCents: 30000,
  yearlyCostCents: 360000,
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
  const items = [streamflix, gym, insurance, benefit].map((i) => ({ ...i }))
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
    'GET /api/contacts': [partner],
    [`POST /api/recurring/${streamflix.id}/plan`]: (
      _url: URL,
      body: { amountCents: number; startsOn: string; creditCents: number },
    ) => {
      const item = items[0] as RecurringItemDto
      Object.assign(item, {
        typicalAmountCents: body.amountCents,
        startsOn: body.startsOn,
        creditCents: body.creditCents,
      })
      return item
    },
    [`PUT /api/recurring/${gym.id}/share`]: (
      _url: URL,
      body: { contactId: string; bps: number },
    ) => {
      const item = items[1] as RecurringItemDto
      item.share = {
        contactId: body.contactId,
        contactName: partner.name,
        bps: body.bps,
        amountCents: null,
        from: '2026-11-01',
      }
      return item.share
    },
    [`PUT /api/recurring/${streamflix.id}/share`]: (
      _url: URL,
      body: Record<string, unknown>,
    ) => body,
    [`PUT /api/recurring/${benefit.id}/share`]: (
      _url: URL,
      body: Record<string, unknown>,
    ) => body,
  }
}

const partner: ContactDto = {
  id: '00000000-0000-4000-8000-0000000000c1',
  name: 'Camille Fictive',
  matchLabels: [],
  usualShareBps: 5000,
  repaymentDay: null,
  archivedAt: null,
  owedToMeCents: 0,
} as unknown as ContactDto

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

  it('confirms and shares a detection in one previewed call (#930)', async () => {
    const { call, writes } = await connect(recurringApi())
    const args = {
      items: [
        {
          subscription: 'salle fictive',
          action: 'confirm',
          share: { contact: 'camille', percent: '50' },
        },
      ],
    }
    const preview = await call('review_subscriptions', args)
    expect(preview.text).toContain(
      'détecté → confirmé · partagé avec « Camille Fictive » : 50 % de chaque prélèvement (15,00 €) dès ce mois-ci',
    )
    expect(writes()).toHaveLength(0)
    const done = await call('review_subscriptions', { ...args, confirm: true })
    expect(done.text).toContain('Fait (1)')
    expect(writes().map((c) => [c.method, c.url.pathname, c.body])).toEqual([
      ['PATCH', `/api/recurring/${gym.id}`, { status: 'confirmed' }],
      [
        'PUT',
        `/api/recurring/${gym.id}/share`,
        { contactId: partner.id, bps: 5000 },
      ],
    ])
    const again = await call('review_subscriptions', { ...args, confirm: true })
    expect(again.text).toContain('Rien à modifier')
    expect(writes()).toHaveLength(2)
  })

  it('shares a fixed amount with a new contact from a month', async () => {
    const { call, writes } = await connect(recurringApi())
    const args = {
      items: [
        {
          subscription: 'Streamflix',
          action: 'confirm',
          share: { contact: 'Dominique', amount: '5,50', from: '2026-12' },
        },
      ],
    }
    const preview = await call('review_subscriptions', args)
    expect(preview.text).toContain(
      'partagé avec « Dominique » (nouveau contact) : 5,50 € par prélèvement dès 12/2026',
    )
    await call('review_subscriptions', { ...args, confirm: true })
    expect(writes().map((c) => c.body)).toEqual([
      { contactName: 'Dominique', amountCents: 550, from: '2026-12-01' },
    ])
  })

  it('changes plan, with the credit left (#930)', async () => {
    const { call, writes } = await connect(recurringApi())
    const args = {
      items: [
        {
          subscription: 'Streamflix',
          action: 'confirm',
          plan: {
            amount: '108',
            cadence: 'monthly',
            starts_on: '2026-11-14',
            credit: '154,42',
          },
        },
      ],
    }
    const preview = await call('review_subscriptions', args)
    expect(preview.text).toContain(
      'nouvelle offre : 108,00 € par mois dès le 14/11/2026, crédit 154,42 €',
    )
    expect(writes()).toHaveLength(0)
    await expectPreviewGate(
      await connect(recurringApi()),
      'review_subscriptions',
      args,
      {
        items: [
          { ...args.items[0], plan: { ...args.items[0]!.plan, credit: '1' } },
        ],
      },
    )
    await call('review_subscriptions', { ...args, confirm: true })
    expect(writes().map((c) => [c.method, c.url.pathname, c.body])).toEqual([
      [
        'POST',
        `/api/recurring/${streamflix.id}/plan`,
        {
          amountCents: 10800,
          cadence: 'monthly',
          startsOn: '2026-11-14',
          creditCents: 15442,
        },
      ],
    ])
    const again = await call('review_subscriptions', { ...args, confirm: true })
    expect(again.text).toContain('Rien à modifier')
  })

  it('shares a recurring income, never changes its plan (#950)', async () => {
    const { call, writes } = await connect(recurringApi())
    const args = {
      items: [
        {
          subscription: 'Aide logement fictive',
          action: 'confirm',
          share: { contact: 'camille', percent: '50' },
        },
      ],
    }
    const preview = await call('review_subscriptions', args)
    expect(preview.text).toContain(
      'partagé avec « Camille Fictive » : 50 % de chaque versement (150,00 €)',
    )
    await call('review_subscriptions', { ...args, confirm: true })
    expect(writes().map((c) => [c.method, c.url.pathname])).toEqual([
      ['PUT', `/api/recurring/${benefit.id}/share`],
    ])
    const plan = await call('review_subscriptions', {
      items: [
        {
          subscription: 'Aide logement fictive',
          action: 'confirm',
          plan: { amount: '300', cadence: 'monthly', starts_on: '2026-12-01' },
        },
      ],
      confirm: true,
    })
    expect(plan.isError).toBe(true)
    expect(writes()).toHaveLength(1)
  })

  it('refuses a share or plan on a dismissal, a prepaid item or a bad rate', async () => {
    const { call, writes } = await connect(recurringApi())
    for (const item of [
      {
        subscription: 'salle fictive',
        action: 'dismiss',
        share: { contact: 'Camille', percent: '50' },
      },
      {
        subscription: 'Streamflix',
        action: 'confirm',
        share: { contact: 'Camille', percent: '50', amount: '5' },
      },
      {
        subscription: 'Streamflix',
        action: 'confirm',
        share: { contact: 'Camille', percent: '150' },
      },
      {
        subscription: 'Streamflix',
        action: 'confirm',
        plan: { amount: '-3', cadence: 'monthly', starts_on: '2026-12-01' },
      },
    ]) {
      const { isError, text } = await call('review_subscriptions', {
        items: [item],
        confirm: true,
      })
      expect(isError, JSON.stringify(item)).toBe(true)
      expect(text).toContain("Rien n'a été modifié")
    }
    expect(writes()).toHaveLength(0)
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
