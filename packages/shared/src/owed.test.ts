import { describe, expect, it } from 'vitest'
import { paidAhead, personLines, toCome } from './owed'

/** Synthetic people and charges only. */
const row = (contactId: string, name: string, owedCents: number) => ({
  contactId,
  name,
  owedCents,
  linked: false,
  newCount: 0,
})
const charge = (
  contactId: string,
  expectedCents: number,
  receivedCents: number,
  date: string,
  receivableId: string | null = null,
) => ({
  contactId,
  contactName: 'Sam',
  expectedCents,
  receivedCents,
  date,
  receivableId,
})
const none = { contacts: [], settled: [] }

describe('personLines (« Dépenses partagées »)', () => {
  it('nets both ways per person, the most open first, the settled apart', () => {
    const { open, settled } = personLines({
      owedToMe: {
        contacts: [row('a', 'Alex', 3000), row('c', 'Camille', 1000)],
        settled: [row('z', 'Zoé', 0)],
      },
      iOwe: { contacts: [row('a', 'Alex', 1000)], settled: [] },
      expected: [],
    })
    expect(open.map((p) => [p.name, p.netCents])).toEqual([
      ['Alex', 2000],
      ['Camille', 1000],
    ])
    expect(open[0]).toMatchObject({ owedToMeCents: 3000, iOweCents: 1000 })
    expect(settled.map((p) => p.name)).toEqual(['Zoé'])
  })

  it('keeps what is to come beside the net, with its first day', () => {
    const { open } = personLines({
      owedToMe: none,
      iOwe: none,
      expected: [
        charge('s', 1500, 500, '2026-12-31'),
        charge('s', 700, 0, '2026-12-20'),
        // Booked: already a receivable. Paid ahead in full: nothing to come.
        charge('s', 900, 0, '2026-12-05', 'r'),
        charge('s', 400, 400, '2026-12-02'),
      ],
    })
    expect(open).toEqual([
      expect.objectContaining({
        name: 'Sam',
        netCents: 0,
        toComeCents: 1700,
        toComeDate: '2026-12-20',
      }),
    ])
  })
})

describe('shared charges of the month', () => {
  const charges = [
    charge('s', 1500, 500, '2026-12-31'),
    charge('s', 400, 400, '2026-12-02'),
    charge('s', 900, 900, '2026-12-05', 'r'),
  ]

  it('sums what was paid ahead on charges not booked yet', () => {
    expect(paidAhead(charges)).toEqual({ cents: 900, date: '2026-12-02' })
    expect(paidAhead([])).toBeNull()
  })

  it('lists the charges not booked nor fully paid ahead', () => {
    expect(toCome(charges).map((c) => c.date)).toEqual(['2026-12-31'])
  })
})
