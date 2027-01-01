import { describe, expect, it } from 'vitest'
import {
  ledgerEntries,
  ledgerMonths,
  ledgerSteps,
  leftBefore,
  stepName,
  ledgerTotal,
  sinceEven,
} from './owed-ledger'
import type {
  LedgerClaim,
  LedgerData,
  LedgerExpected,
  LedgerFuelMonth,
  LedgerItem,
} from './owed-ledger'

/** The API's item: what the ledger reads, and the rest of it. */
type Payment = LedgerItem['payments'][number] & Record<string, unknown>
type ReceivableDto = Omit<LedgerItem, 'payments'> & {
  leftCents: number
  payments: Payment[]
} & Record<string, unknown>
interface Totals {
  totals: { openCents: number }
}
type ContactOwedDto = LedgerData<
  ReceivableDto,
  LedgerClaim,
  LedgerExpected & Record<string, unknown>
> & { owedToMe: Totals; iOwe: Totals }

let n = 0
function id() {
  n += 1
  return `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`
}

function receivable(
  over: Partial<ReceivableDto> & Pick<ReceivableDto, 'amountCents'>,
): ReceivableDto {
  const repaid = (over.payments ?? []).reduce((s, p) => s + p.amountCents, 0)
  const left = over.amountCents - repaid - (over.forgivenCents ?? 0)
  return {
    id: id(),
    direction: 'owed_to_me',
    contactId: 'c',
    contactName: 'Sam',
    transactionId: id(),
    splitId: null,
    bookingDate: '2026-11-05',
    label: 'Dépense fictive',
    category: null,
    expenseCents: over.amountCents * 2,
    billCents: null,
    repaidCents: repaid,
    leftCents: left,
    state: left === 0 ? (over.forgivenCents ? 'forgiven' : 'repaid') : 'open',
    forgivenCents: 0,
    forgivenAt: null,
    forgivenNote: null,
    note: null,
    origin: 'manual',
    recurringItemId: null,
    income: false,
    shared: null,
    payments: [],
    ...over,
  }
}

function payment(
  amountCents: number,
  paidOn: string,
  over: Partial<ReceivableDto['payments'][number]> = {},
): ReceivableDto['payments'][number] {
  return {
    id: id(),
    receivableId: 'r',
    transactionId: id(),
    amountCents,
    paidOn,
    note: null,
    label: null,
    mirrored: false,
    ...over,
  }
}

function owed(items: ReceivableDto[]): ContactOwedDto {
  const side = (d: ReceivableDto['direction']) => {
    const mine = items.filter((item) => item.direction === d)
    return {
      totals: {
        totalCents: 0,
        repaidCents: 0,
        forgivenCents: 0,
        openCents: mine.reduce((s, i) => s + i.leftCents, 0),
      },
      open: mine.filter((i) => i.state === 'open'),
      history: mine.filter((i) => i.state !== 'open'),
    }
  }
  return {
    owedToMe: side('owed_to_me'),
    iOwe: side('i_owe'),
    pendingClaims: [],
    expected: [],
    sharedItems: [],
  } as unknown as ContactOwedDto
}

describe('ledger (« Les comptes »)', () => {
  it('signs every flow and sums to what is left, both ways', () => {
    const transfer = id()
    const data = owed([
      // 325 € rent for them, 192,50 repaid by transfer, 132,50 open.
      receivable({
        amountCents: 32500,
        bookingDate: '2026-11-01',
        payments: [payment(19250, '2026-11-30', { transactionId: transfer })],
      }),
      // 132,50 € received for them, open: it nets with the rent (#1230).
      receivable({
        direction: 'i_owe',
        amountCents: 13250,
        bookingDate: '2026-11-05',
      }),
      // 30 € dinner, half repaid by the same transfer, 5 € let go.
      receivable({
        amountCents: 3000,
        bookingDate: '2026-11-20',
        forgivenCents: 500,
        forgivenAt: '2026-12-02T10:00:00Z',
        payments: [payment(1000, '2026-11-30', { transactionId: transfer })],
      }),
      // 42,30 € still open.
      receivable({ amountCents: 4230, bookingDate: '2026-12-03' }),
    ])
    const entries = ledgerEntries(data)
    expect(entries.map((e) => [e.kind, e.on, e.cents])).toEqual([
      ['expense', '2026-12-03', 4230],
      ['forgiven', '2026-12-02', -500],
      ['transfer', '2026-11-30', -20250],
      ['expense', '2026-11-20', 3000],
      ['expense', '2026-11-05', -13250],
      ['expense', '2026-11-01', 32500],
    ])
    const settled = entries.flatMap((e) =>
      e.kind === 'expense' ? [e.settled] : [],
    )
    expect(settled).toEqual([null, null, null, null])
    const left = data.owedToMe.totals.openCents - data.iOwe.totals.openCents
    expect(ledgerTotal(entries)).toBe(left)
    expect(ledgerTotal(entries)).toBe(4230 + 1500)
    expect(ledgerMonths(entries).map((m) => [m.month, m.cents])).toEqual([
      ['2026-12', 3730],
      ['2026-11', 2000],
    ])
    // One month at a time: where each starts and ends.
    expect(
      ledgerSteps(entries).map((m) => [m.month, m.startCents, m.cents]),
    ).toEqual([
      ['2026-12', 2000, 3730],
      ['2026-11', 0, 2000],
    ])
    // The newest month's flows and this row make what is left to settle.
    expect(leftBefore(ledgerSteps(entries), 0)).toEqual({
      month: '2026-11',
      cents: 2000,
    })
    expect(leftBefore(ledgerSteps(entries), 1)).toBeNull()
    expect(stepName('2026-12', '2026-12')).toBe('Décembre')
    expect(stepName('2025-12', '2026-01')).toBe('Déc. 2025')
  })

  it('shows a fuel month as one « Essence » row, the next one pale', () => {
    const data = owed([
      receivable({
        amountCents: 2900,
        bookingDate: '2026-11-04',
        origin: 'fuel',
      }),
      receivable({
        amountCents: 5200,
        bookingDate: '2026-11-18',
        origin: 'fuel',
      }),
      receivable({ amountCents: 1000, bookingDate: '2026-11-20' }),
    ])
    const entries = ledgerEntries(data, [
      {
        month: '2026-12',
        written: false,
        mode: 'half',
        potCents: 5600,
        contactCents: 2800,
        fills: [],
        trips: [],
        perKm: null,
      },
      {
        month: '2026-11',
        written: true,
        mode: 'half',
        potCents: 16200,
        contactCents: 8100,
        fills: [],
        trips: [],
        perKm: null,
      },
    ] as unknown as LedgerFuelMonth[])
    expect(entries.map((e) => [e.kind, e.on, e.cents])).toEqual([
      ['fuelPending', '2026-12-31', 2800],
      ['fuel', '2026-11-30', 8100],
      ['expense', '2026-11-20', 1000],
    ])
    expect(ledgerTotal(entries)).toBe(9100)
  })

  it('leaves out a charge to come, shows one paid ahead without counting it', () => {
    const data = owed([receivable({ amountCents: 1000 })])
    data.expected = [
      {
        recurringItemId: 'r1',
        name: 'Fibre',
        contactId: 'c',
        contactName: 'Sam',
        accountId: 'a',
        expectedCents: 1500,
        receivedCents: 0,
        date: '2026-12-12',
        status: 'expected',
        receivableId: null,
        month: '2026-12',
        categoryColor: null,
        categoryIcon: null,
        advances: [],
      },
    ]
    // Still to come: not a flow yet (the refund's bar says its day).
    expect(ledgerEntries(data).map((e) => e.kind)).toEqual(['expense'])
    // Paid ahead: shown, not counted.
    data.expected[0].receivedCents = 1500
    const entries = ledgerEntries(data)
    expect(entries[0]).toMatchObject({ kind: 'expected', cents: 1500 })
    expect(ledgerTotal(entries)).toBe(1000)
    expect(ledgerMonths(entries)[0]).toMatchObject({ cents: 0 })
  })

  it('keeps only what came after the last day they were even', () => {
    const data = owed([
      // Settled in full on 10 Nov: everything up to then is cleared.
      receivable({
        amountCents: 5000,
        bookingDate: '2026-11-01',
        payments: [payment(5000, '2026-11-10')],
      }),
      // Then a new expense, partly repaid: both rows stay.
      receivable({
        amountCents: 3000,
        bookingDate: '2026-11-20',
        payments: [payment(1000, '2026-12-01')],
      }),
    ])
    const kept = sinceEven(ledgerEntries(data))
    expect(kept.map((e) => [e.kind, e.on, e.cents])).toEqual([
      ['transfer', '2026-12-01', -1000],
      ['expense', '2026-11-20', 3000],
    ])
    expect(ledgerTotal(kept)).toBe(2000)
  })

  it('shows nothing once all is settled', () => {
    const data = owed([
      receivable({
        amountCents: 5000,
        payments: [payment(5000, '2026-11-10')],
      }),
    ])
    expect(sinceEven(ledgerEntries(data))).toEqual([])
  })
})
