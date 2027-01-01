import { formatShortMonth, monthOf, monthWord } from './calendar'

/** What the ledger reads of an item owed either way. */
export interface LedgerItem {
  id: string
  direction: 'owed_to_me' | 'i_owe'
  bookingDate: string
  amountCents: number
  state: string
  forgivenCents: number
  forgivenAt: string | null
  origin: string
  payments: readonly {
    id: string
    transactionId: string | null
    amountCents: number
    paidOn: string
  }[]
}

/** What a linked person noted, not linked to an expense yet. */
export interface LedgerClaim {
  claimId: string
  bookedOn: string
  amountCents: number
}

/** A shared charge of the month. */
export interface LedgerExpected {
  recurringItemId: string
  date: string
  expectedCents: number
  receivedCents: number
  receivableId: string | null
}

/** A month of the shared fuel. */
export interface LedgerFuelMonth {
  month: string
  written: boolean
  contactCents: number
  perKm: object | null
}

interface Side<TItem> {
  open: readonly TItem[]
  history: readonly TItem[]
}

/** A person's page, as far as the ledger reads it. */
export interface LedgerData<
  TItem extends LedgerItem = LedgerItem,
  TClaim extends LedgerClaim = LedgerClaim,
  TExpected extends LedgerExpected = LedgerExpected,
> {
  owedToMe: Side<TItem>
  iOwe: Side<TItem>
  pendingClaims: readonly TClaim[]
  expected: readonly TExpected[]
}

/**
 * Every flow between the owner and one person, signed from his side (the
 * owner's « D · Les comptes », 2026-12-11): + what they owe him (an expense
 * shared with them, a transfer he sent them), − what he owes them (an
 * expense they paid for him or an income received for them, a transfer
 * they sent him, a part let go). The sum of the counted entries is what is
 * left to settle.
 */
export type LedgerEntry<
  TItem extends LedgerItem = LedgerItem,
  TClaim extends LedgerClaim = LedgerClaim,
  TExpected extends LedgerExpected = LedgerExpected,
> =
  | {
      kind: 'expense'
      key: string
      on: string
      cents: number
      item: TItem
      /** How it was settled, null while open. */
      settled: 'paid' | 'forgiven' | null
    }
  | { kind: 'transfer'; key: string; on: string; cents: number }
  | { kind: 'forgiven'; key: string; on: string; cents: number }
  | {
      kind: 'pending'
      key: string
      on: string
      cents: number
      claim: TClaim
    }
  | {
      /**
       * A fuel month end (#963): its shares on the month's fills (or its
       * one debt) as one « Essence » row.
       */
      kind: 'fuel'
      key: string
      on: string
      cents: number
      /** `YYYY-MM` */
      month: string
      items: TItem[]
      settled: 'paid' | 'forgiven' | null
    }
  | {
      /** A fuel month not shared out yet: pale, not counted. */
      kind: 'fuelPending'
      key: string
      on: string
      cents: number
      month: string
    }
  | {
      kind: 'expected'
      key: string
      on: string
      /** Still to come, shown pale and left out of the sum. */
      cents: number
      expected: TExpected
    }

interface LedgerMonth<T> {
  /** `YYYY-MM` */
  month: string
  /** Sum of the month's counted entries. */
  cents: number
  entries: T[]
}

/** What the sums read of an entry. */
type Flow = Pick<LedgerEntry, 'kind' | 'on' | 'cents'>

const ORDER: Record<LedgerEntry['kind'], number> = {
  fuelPending: 0,
  expected: 1,
  fuel: 2,
  pending: 3,
  transfer: 4,
  forgiven: 5,
  expense: 6,
}

function settledBy(item: LedgerItem): 'paid' | 'forgiven' | null {
  if (item.state === 'open') return null
  if (item.state === 'forgiven') return 'forgiven'
  return 'paid'
}

function counted(entry: Flow): boolean {
  return entry.kind !== 'expected' && entry.kind !== 'fuelPending'
}

/** A month's last day: a fuel row closes its month. */
function lastDayOf(month: string): string {
  const [year, m] = month.split('-').map(Number)
  const day = new Date(Date.UTC(year, m, 0)).getUTCDate()
  return `${month}-${String(day).padStart(2, '0')}`
}

/**
 * The fuel month ends (`origin` fuel, #963): one « Essence » entry a month
 * in place of their expenses, settled when every part is.
 */
function fuelEntries<TItem extends LedgerItem>(
  items: readonly TItem[],
): LedgerEntry<TItem, never, never>[] {
  const byMonth = new Map<string, TItem[]>()
  for (const item of items) {
    const month = monthOf(item.bookingDate)
    byMonth.set(month, [...(byMonth.get(month) ?? []), item])
  }
  return [...byMonth].map(([month, parts]) => {
    const marks = new Set(parts.map(settledBy))
    return {
      kind: 'fuel' as const,
      key: `fuel:${month}`,
      on: lastDayOf(month),
      month,
      cents: parts.reduce(
        (sum, item) =>
          sum + (item.direction === 'owed_to_me' ? 1 : -1) * item.amountCents,
        0,
      ),
      items: parts,
      settled: marks.size === 1 ? [...marks][0] : null,
    }
  })
}

type Transfers = Map<string, { on: string; cents: number }>

/** One expense, its part let go; its transfers added to `transfers`. */
function itemEntries<TItem extends LedgerItem>(
  item: TItem,
  transfers: Transfers,
): LedgerEntry<TItem, never, never>[] {
  const sign = item.direction === 'owed_to_me' ? 1 : -1
  const entries: LedgerEntry<TItem, never, never>[] = [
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

/**
 * This month's shared charges not booked yet (a booked one is an expense),
 * with their whole share: what they paid ahead (#1038) is said on the row.
 */
function expectedEntries<TExpected extends LedgerExpected>(
  expected: readonly TExpected[],
): LedgerEntry<never, never, TExpected>[] {
  // Only what was paid ahead: a charge still to come is not a flow yet, its
  // day is in the refund's bar (the owner's « C · Hors des comptes »,
  // 2026-12-12).
  return expected
    .filter((item) => item.receivableId === null && item.receivedCents > 0)
    .map((charge) => ({
      kind: 'expected' as const,
      key: `expected:${charge.recurringItemId}:${charge.date}`,
      on: charge.date,
      cents: charge.expectedCents,
      expected: charge,
    }))
}

/**
 * The flows, newest first; `fuelMonths`: the fuel months not shared out
 * yet (#963), pale.
 */
export function ledgerEntries<
  TItem extends LedgerItem,
  TClaim extends LedgerClaim,
  TExpected extends LedgerExpected,
>(
  data: LedgerData<TItem, TClaim, TExpected>,
  fuelMonths: readonly LedgerFuelMonth[] = [],
): LedgerEntry<TItem, TClaim, TExpected>[] {
  const items = [
    ...data.owedToMe.open,
    ...data.owedToMe.history,
    ...data.iOwe.open,
    ...data.iOwe.history,
  ]
  const transfers: Transfers = new Map()
  const entries: LedgerEntry<TItem, TClaim, TExpected>[] = items.flatMap(
    (item) =>
      itemEntries(item, transfers).filter(
        (entry) => entry.kind !== 'expense' || item.origin !== 'fuel',
      ),
  )
  entries.push(...fuelEntries(items.filter((item) => item.origin === 'fuel')))
  for (const month of fuelMonths) {
    // « Au km » (#964): the month shows before its first fill, so its
    // exceptions can be noted.
    if (month.written || (month.contactCents === 0 && !month.perKm)) continue
    entries.push({
      kind: 'fuelPending',
      key: `fuelPending:${month.month}`,
      on: lastDayOf(month.month),
      cents: month.contactCents,
      month: month.month,
    })
  }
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
  entries.push(...expectedEntries(data.expected))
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
export function sinceEven<T extends Flow>(entries: readonly T[]): T[] {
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

export function ledgerMonths<T extends Flow>(
  entries: readonly T[],
): LedgerMonth<T>[] {
  const months: LedgerMonth<T>[] = []
  for (const entry of entries) {
    const month = monthOf(entry.on)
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

/** A month of « Les comptes » with where it starts. */
export interface LedgerStep<T> extends LedgerMonth<T> {
  /** What was left to settle before the month: the older months' sum. */
  startCents: number
}

/**
 * The months of « Les comptes » one at a time (the owner's « Un mois à la
 * fois », 2026-12-30: the whole history unrolled was « bizarre »): the same
 * months, newest first, each with what was left to settle at its start.
 * Only months that hold a flow: the others can't be picked.
 */
export function ledgerSteps<T extends Flow>(
  entries: readonly T[],
): LedgerStep<T>[] {
  const months = ledgerMonths(entries)
  let after = months.reduce((sum, month) => sum + month.cents, 0)
  return months.map((month) => {
    after -= month.cents
    return { ...month, startCents: after }
  })
}

/**
 * What was left before the month at `at`, as the last row of its list (the
 * owner's « Un total, une liste », 2027-01-01): the month's flows and it make
 * what is left. Null when nothing was.
 */
export function leftBefore<T>(
  steps: readonly LedgerStep<T>[],
  at: number,
): { month: string; cents: number } | null {
  const before = steps.at(at + 1)
  const cents = steps[at].startCents
  return before && cents !== 0 ? { month: before.month, cents } : null
}

/**
 * The name of a step beside the title: « Décembre », with its year when
 * it is not the current one (« Déc. 2025 » stays short beside the title).
 */
export function stepName(month: string, current: string): string {
  return month.slice(0, 4) === current.slice(0, 4)
    ? capital(monthWord(month))
    : capital(formatShortMonth(month))
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** What is left to settle: the sum of every counted flow. */
export function ledgerTotal(entries: readonly Flow[]): number {
  return entries.reduce(
    (sum, entry) => (counted(entry) ? sum + entry.cents : sum),
    0,
  )
}
