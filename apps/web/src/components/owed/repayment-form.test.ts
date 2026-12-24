import { describe, expect, it } from 'vitest'
import type { RepaymentOptionsDto, TransactionDto } from '#/api/types.gen'
import {
  amountOf,
  firstTicks,
  lineError,
  linkedDraft,
  repaymentLines,
  repaymentRoom,
} from './repayment-form'
import { NO_REPAYMENT_CHANGE } from '@capi/shared/transaction-draft'

const entry = (id: string, leftCents: number) => ({
  id,
  label: id,
  bookingDate: '2026-12-05',
  leftCents,
  category: null,
})
const charge = {
  recurringItemId: 'gym',
  month: '2026-12',
  name: 'Gym',
  contactName: 'Sam',
  date: '2026-12-31',
  expectedCents: 2000,
  receivedCents: 500,
  categoryIcon: null,
  categoryColor: null,
}

function setup(options: object = {}, item: object = {}) {
  return {
    item: { repayments: [], ...item } as unknown as TransactionDto,
    options: {
      splitId: null,
      contactId: 'sam',
      contacts: [{ id: 'sam', name: 'Sam', owedCents: 6000, matched: true }],
      availableCents: 4500,
      items: [entry('concert', 3000), entry('gift', 1500)],
      suggestion: [{ receivableId: 'concert', amountCents: 3000 }],
      expected: [],
      advances: [],
      ...options,
    } as unknown as RepaymentOptionsDto,
    draft: NO_REPAYMENT_CHANGE,
  }
}
const ticksOf = (checked: string[], texts: Record<string, string> = {}) => ({
  checked: new Set(checked),
  texts,
})

describe('repayment form', () => {
  it('ticks the suggestion, or the charges to come when nothing is open', () => {
    const open = setup()
    const lines = repaymentLines(open)
    expect([...firstTicks(open, lines, 4500).checked]).toEqual(['concert'])

    const coming = setup({ items: [], suggestion: [], expected: [charge] })
    const charges = repaymentLines(coming)
    expect(charges[0].leftCents).toBe(1500)
    expect(firstTicks(coming, charges, 4500).checked.size).toBe(1)
    expect(firstTicks(coming, charges, 1499).checked.size).toBe(0)
  })

  it('gives back what is unlinked, and keeps what goes to someone else', () => {
    const repayment = {
      ...setup(
        { availableCents: 1000 },
        { repayments: [{ id: 'p1', receivableId: 'gift', amountCents: 700 }] },
      ),
      draft: {
        ...NO_REPAYMENT_CHANGE,
        unlink: ['p1'],
        link: {
          items: [
            {
              receivableId: 'other',
              amountCents: 200,
              contactName: 'Camille',
              label: 'CAF',
            },
          ],
        },
      },
    }
    const lines = repaymentLines(repayment)
    expect(lines[1].leftCents).toBe(2200)
    expect(repaymentRoom(repayment, lines)).toBe(1500)
    const next = linkedDraft(repayment, lines, ticksOf(['gift']))
    expect(
      next.link?.items.map((i) => [i.receivableId, i.amountCents]),
    ).toEqual([
      ['other', 200],
      ['gift', 2200],
    ])
  })

  it('links items and charges to come together, and nothing when unticked', () => {
    const repayment = setup({ expected: [charge] })
    const lines = repaymentLines(repayment)
    const ticks = ticksOf(['concert', 'gym:2026-12'], { concert: '12,50' })
    const next = linkedDraft(repayment, lines, ticks)
    expect(next.link?.items).toEqual([
      {
        receivableId: 'concert',
        amountCents: 1250,
        contactName: 'Sam',
        label: 'concert',
      },
    ])
    expect(next.advance?.items).toEqual([
      {
        recurringItemId: 'gym',
        month: '2026-12',
        amountCents: 1500,
        name: 'Gym',
        contactName: 'Sam',
      },
    ])
    const none = linkedDraft({ ...repayment, draft: next }, lines, ticksOf([]))
    expect(none).toEqual(NO_REPAYMENT_CHANGE)
  })

  it('refuses an amount past what is left, empty or zero', () => {
    const [line] = repaymentLines(setup())
    expect(amountOf(line, ticksOf(['concert']))).toBe(3000)
    expect(lineError(line, ticksOf(['concert'], { concert: '30,01' }))).toBe(
      true,
    )
    expect(lineError(line, ticksOf(['concert'], { concert: '' }))).toBe(true)
    expect(lineError(line, ticksOf(['concert'], { concert: '0' }))).toBe(true)
    expect(lineError(line, ticksOf([], { concert: '' }))).toBe(false)
  })
})
