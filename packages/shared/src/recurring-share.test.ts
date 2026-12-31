import { describe, expect, it } from 'vitest'
import {
  recurringShareSave,
  savedShareDraft,
  shareDraftReady,
  stoppedShare,
  usualRecurringShare,
} from './recurring-share'

/** Synthetic data only. */
const item = {
  name: 'Énergie Exemple',
  direction: 'debit',
  categoryId: 'energy',
  typicalAmountCents: 6_000,
  justForMe: false,
  share: null,
  categoryParts: [],
}
const camille = { contactId: 'camille', name: 'Camille' }
const share = {
  contactId: 'camille',
  contactName: 'Camille',
  bps: 4_000,
  amountCents: null,
  from: '2026-01-01',
}
const shared = [
  {
    category: { id: 'energy' },
    parts: [
      {
        contactId: 'camille',
        contactName: 'Camille',
        bps: 5_000,
        usual: false,
        from: '2026-03-01',
      },
    ],
    ownBps: 5_000,
  },
]
const at = (byCategory: boolean) => ({ byCategory, today: '2026-03-10' })

describe('« Partager » of a recurring item (#1879)', () => {
  it('starts from what is stored, and waits for a change', () => {
    const own = { ...item, share }
    const draft = savedShareDraft(own)
    expect(draft).toMatchObject({ person: camille, mine: false })
    expect(shareDraftReady(own, draft, false)).toBe(false)
    expect(
      shareDraftReady(
        own,
        { ...draft, part: { ...draft.part, bps: 4_500 } },
        false,
      ),
    ).toBe(true)
  })

  it('needs someone, or a shared category to be kept out of', () => {
    const nobody = { ...savedShareDraft(item), mine: true }
    expect(shareDraftReady(item, nobody, false)).toBe(false)
    expect(shareDraftReady(item, nobody, true)).toBe(true)
  })

  it('needs the fixed amount typed', () => {
    const part = { how: 'amount', bps: 5_000, amount: '' } as const
    const draft = { person: camille, part, mine: false }
    expect(shareDraftReady(item, draft, false)).toBe(false)
    expect(
      shareDraftReady(
        item,
        { ...draft, part: { ...part, amount: '20' } },
        false,
      ),
    ).toBe(true)
  })

  it('shares from this month on, a share changed keeping its start', () => {
    const draft = { ...savedShareDraft(item), person: camille }
    expect(recurringShareSave(item, draft, at(false))).toEqual({
      by: 'share',
      body: { contactId: 'camille', bps: 5_000, from: '2026-03-01' },
      done: 'Partage enregistré · Énergie Exemple, avec Camille',
    })
    expect(
      recurringShareSave({ ...item, share }, draft, at(false)),
    ).toMatchObject({ body: { from: '2026-01-01' } })
  })

  it('stops, which in a shared category is « Juste pour moi »', () => {
    const own = { ...item, share }
    const draft = savedShareDraft(own)
    expect(
      recurringShareSave(own, stoppedShare(draft, false), at(false)),
    ).toMatchObject({
      by: 'clear',
      done: 'Partage arrêté · Énergie Exemple',
    })
    expect(
      recurringShareSave(own, stoppedShare(draft, true), at(true)),
    ).toMatchObject({
      by: 'mine',
      justForMe: true,
      done: 'Juste pour toi · Énergie Exemple',
    })
  })

  it('goes back to its category’s parts', () => {
    const own = { ...item, justForMe: true }
    const draft = { ...savedShareDraft(own), mine: false }
    expect(recurringShareSave(own, draft, at(true))).toMatchObject({
      by: 'mine',
      justForMe: false,
      done: 'Partage enregistré · Énergie Exemple',
    })
  })

  it('reads what its category makes of a charge, never of money in', () => {
    expect(usualRecurringShare(item, shared, '2026-03-10')).toMatchObject({
      people: [camille],
      texts: ['30'],
    })
    expect(usualRecurringShare(item, shared, '2026-02-10')).toBeNull()
    expect(
      usualRecurringShare(
        { ...item, direction: 'credit' },
        shared,
        '2026-03-10',
      ),
    ).toBeNull()
  })
})
