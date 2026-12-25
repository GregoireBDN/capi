import { describe, expect, it } from 'vitest'
import {
  askedWhen,
  contextText,
  daysBefore,
  forgiveHint,
  forgiveLabel,
  freeOn,
  isNewForMe,
  repaymentCandidates,
} from './owed-item'
import type { RepaymentRow } from './owed-item'

const row = (over: Partial<RepaymentRow>): RepaymentRow => ({
  id: 't1',
  accountId: 'a1',
  amountCents: 5000,
  repayments: [],
  shares: [],
  splits: [],
  ...over,
})

describe('an item of Dépenses partagées', () => {
  it('says what it is', () => {
    expect(
      contextText({ direction: 'owed_to_me', income: false, label: 'Courses' }),
    ).toBe('Sa part de Courses')
    expect(
      contextText({ direction: 'i_owe', income: false, label: 'Concert' }),
    ).toBe('Payé pour vous : Concert')
    expect(
      contextText({ direction: 'i_owe', income: true, label: 'CAF' }),
    ).toBe('Sa part de CAF')
  })

  it('is new only while noted by the other and not answered', () => {
    const shared = { notedBy: 'them', state: 'new', removed: false } as const
    expect(isNewForMe({ shared })).toBe(true)
    expect(isNewForMe({ shared: { ...shared, removed: true } })).toBe(false)
    expect(isNewForMe({ shared: { ...shared, state: 'accepted' } })).toBe(false)
    expect(isNewForMe({ shared: { ...shared, notedBy: 'me' } })).toBe(false)
    expect(isNewForMe({ shared: null })).toBe(false)
  })

  it('names who lets go', () => {
    const item = { contactName: 'Sam', income: false }
    expect(forgiveLabel({ ...item, direction: 'owed_to_me' })).toBe(
      'Je lui laisse',
    )
    expect(forgiveLabel({ ...item, direction: 'i_owe' })).toBe('Sam me l’offre')
    expect(forgiveLabel({ ...item, direction: 'i_owe', income: true })).toBe(
      'Sam me laisse sa part',
    )
  })

  it('says what letting go changes, and what is still owed', () => {
    const item = {
      direction: 'owed_to_me',
      contactName: 'Sam',
      income: false,
      leftCents: 3000,
    } as const
    expect(forgiveHint(item, 1000)).toContain('Sam vous doit encore 20,00')
    expect(forgiveHint(item, 3000)).not.toContain('encore')
    // More than what is left: nothing is let go.
    expect(forgiveHint(item, 4000)).toMatch(/^0,00/)
    expect(forgiveHint({ ...item, direction: 'i_owe' }, 3000)).toContain(
      'c’était un cadeau',
    )
  })
})

describe('the transfers that can repay an item', () => {
  it('leaves what is not marked repaid nor shared on its side', () => {
    expect(freeOn(row({ repayments: [{ amountCents: 1200 }] }))).toBe(3800)
    expect(
      freeOn(
        row({
          shares: [
            { direction: 'i_owe', amountCents: 1000 },
            { direction: 'owed_to_me', amountCents: 700 },
          ],
        }),
      ),
    ).toBe(4000)
    // Without an account the shares take no room.
    expect(
      freeOn(
        row({
          accountId: null,
          shares: [{ direction: 'i_owe', amountCents: 1000 }],
        }),
      ),
    ).toBe(5000)
  })

  it('keeps money in for what is owed to the owner, out for what he owes', () => {
    const rows = [
      row({ id: 'in' }),
      row({ id: 'out', amountCents: -5000 }),
      row({ id: 'own' }),
      row({ id: 'split', splits: [{}] }),
      row({ id: 'full', repayments: [{ amountCents: 5000 }] }),
      row({ id: 'none', accountId: null }),
    ]
    const pick = (direction: 'owed_to_me' | 'i_owe') =>
      repaymentCandidates({ direction, transactionId: 'own' }, rows).map(
        (t) => t.id,
      )
    expect(pick('owed_to_me')).toEqual(['in'])
    expect(pick('i_owe')).toEqual(['out'])
  })

  it('counts days back across a month', () => {
    expect(daysBefore('2026-03-03', 7)).toBe('2026-02-24')
  })
})

describe('askedWhen', () => {
  const now = new Date('2026-12-04T10:00:00Z')
  it('counts Paris days', () => {
    expect(askedWhen('2026-12-04T07:00:00Z', now)).toBe('aujourd’hui')
    expect(askedWhen('2026-12-03T23:30:00Z', now)).toBe('aujourd’hui')
    expect(askedWhen('2026-12-03T10:00:00Z', now)).toBe('hier')
    expect(askedWhen('2026-11-30T10:00:00Z', now)).toBe('il y a 4 j')
  })
})
