import type {
  ContactOwedDto,
  ExpectedRepaymentDto,
  PendingClaimDto,
  ReceivableDto,
} from '#/api/types.gen'

/**
 * Every flow between the owner and one person, signed from his side (the
 * owner's « D · Les comptes », 2026-12-11): + what they owe him (an expense
 * shared with them, a transfer he sent them), − what he owes them (an
 * expense they paid for him or an income received for them, a transfer
 * they sent him, a part let go). Offsets move no money: the two expenses
 * they settled stay, marked, and cancel out in the sum, so the sum of the
 * counted entries is what is left to settle.
 */
export type LedgerEntry =
  | {
      kind: 'expense'
      key: string
      on: string
      cents: number
      item: ReceivableDto
      /** How it was settled, null while open. */
      settled: 'paid' | 'offset' | 'forgiven' | null
    }
  | { kind: 'transfer'; key: string; on: string; cents: number }
  | { kind: 'forgiven'; key: string; on: string; cents: number }
  | {
      kind: 'pending'
      key: string
      on: string
      cents: number
      claim: PendingClaimDto
    }
  | {
      kind: 'expected'
      key: string
      on: string
      /** Still to come, shown pale and left out of the sum. */
      cents: number
      expected: ExpectedRepaymentDto
    }

type LedgerMonth = {
  /** `YYYY-MM` */
  month: string
  /** Sum of the month's counted entries. */
  cents: number
  entries: LedgerEntry[]
}

const ORDER: Record<LedgerEntry['kind'], number> = {
  expected: 0,
  pending: 1,
  transfer: 2,
  forgiven: 3,
  expense: 4,
}

function settledBy(item: ReceivableDto): 'paid' | 'offset' | 'forgiven' | null {
  if (item.state === 'open') return null
  if (item.state === 'forgiven') return 'forgiven'
  return item.payments.length > 0 &&
    item.payments.every((payment) => payment.offsetId !== null)
    ? 'offset'
    : 'paid'
}

function counted(entry: LedgerEntry): boolean {
  return entry.kind !== 'expected'
}

type Transfers = Map<string, { on: string; cents: number }>

/** One expense, its part let go; its transfers added to `transfers`. */
function itemEntries(item: ReceivableDto, transfers: Transfers): LedgerEntry[] {
  const sign = item.direction === 'owed_to_me' ? 1 : -1
  const entries: LedgerEntry[] = [
    {
      kind: 'expense',
      key: `expense:${item.id}`,
      on: item.bookingDate,
      cents: sign * item.amountCents,
      item,
      settled: settledBy(item),
    },
  ]
  for (const payment of item.payments) {
    if (payment.offsetId !== null) continue
    // One transfer can repay several expenses: one entry per transfer.
    const key = `transfer:${payment.transactionId ?? payment.id}`
    const known = transfers.get(key)
    transfers.set(key, {
      on: known && known.on > payment.paidOn ? known.on : payment.paidOn,
      cents: (known?.cents ?? 0) - sign * payment.amountCents,
    })
  }
  if (item.forgivenCents > 0) {
    entries.push({
      kind: 'forgiven',
      key: `forgiven:${item.id}`,
      on: item.forgivenAt?.slice(0, 10) ?? item.bookingDate,
      cents: -sign * item.forgivenCents,
    })
  }
  return entries
}

/** This month's shared charges not booked yet (a booked one is an expense). */
function expectedEntries(data: ContactOwedDto): LedgerEntry[] {
  return data.expected
    .filter((item) => item.receivableId === null && item.status !== 'received')
    .map((expected) => ({
      kind: 'expected',
      key: `expected:${expected.recurringItemId}:${expected.date}`,
      on: expected.date,
      cents: expected.expectedCents - expected.receivedCents,
      expected,
    }))
}

/**
 * What comes next with them (the owner's « C · Pastille », 2026-12-12): the
 * sum of this month's shared charges not booked yet and the first day one
 * is due; null when none.
 */
export function toCome(
  data: ContactOwedDto,
): { cents: number; date: string } | null {
  const entries = expectedEntries(data).filter((entry) => entry.cents > 0)
  if (entries.length === 0) return null
  return {
    cents: entries.reduce((sum, entry) => sum + entry.cents, 0),
    date: entries.reduce(
      (first, entry) => (entry.on < first ? entry.on : first),
      entries[0].on,
    ),
  }
}

/** The flows, newest first. */
export function ledgerEntries(data: ContactOwedDto): LedgerEntry[] {
  const items = [
    ...data.owedToMe.open,
    ...data.owedToMe.history,
    ...data.iOwe.open,
    ...data.iOwe.history,
  ]
  const transfers: Transfers = new Map()
  const entries = items.flatMap((item) => itemEntries(item, transfers))
  for (const [key, transfer] of transfers) {
    entries.push({ kind: 'transfer', key, ...transfer })
  }
  for (const claim of data.pendingClaims) {
    entries.push({
      kind: 'pending',
      key: `pending:${claim.claimId}`,
      on: claim.bookedOn,
      cents: claim.amountCents,
      claim,
    })
  }
  entries.push(...expectedEntries(data))
  return entries.sort(
    (a, b) =>
      b.on.localeCompare(a.on) ||
      ORDER[a.kind] - ORDER[b.kind] ||
      a.key.localeCompare(b.key),
  )
}

/**
 * What is still being settled (the owner's ask, 2026-12-11): only the flows
 * after the last day the two were even (the running sum back to 0), so a
 * repayment that settles everything clears the list and the next expense
 * starts it again. Newest first, as given.
 */
export function sinceEven(entries: LedgerEntry[]): LedgerEntry[] {
  const days = new Map<string, number>()
  for (const entry of entries) {
    if (counted(entry))
      days.set(entry.on, (days.get(entry.on) ?? 0) + entry.cents)
  }
  let running = 0
  let even = ''
  for (const day of [...days.keys()].sort()) {
    running += days.get(day) ?? 0
    if (running === 0) even = day
  }
  return entries.filter((entry) => entry.on > even)
}

/** Whether anything in `entries` counts (not only charges still to come). */
export function hasCounted(entries: LedgerEntry[]): boolean {
  return entries.some(counted)
}

export function ledgerMonths(entries: LedgerEntry[]): LedgerMonth[] {
  const months: LedgerMonth[] = []
  for (const entry of entries) {
    const month = entry.on.slice(0, 7)
    let last = months.at(-1)
    if (!last || last.month !== month) {
      last = { month, cents: 0, entries: [] }
      months.push(last)
    }
    last.entries.push(entry)
    if (counted(entry)) last.cents += entry.cents
  }
  return months
}

/** What is left to settle: the sum of every counted flow. */
export function ledgerTotal(entries: LedgerEntry[]): number {
  return entries.reduce(
    (sum, entry) => (counted(entry) ? sum + entry.cents : sum),
    0,
  )
}
