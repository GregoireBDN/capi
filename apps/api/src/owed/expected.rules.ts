import type { SelectCategory } from '#/database/schema'
import type { ExpectedRepaymentStatus } from './dto/owed.dto'
import { recurringShareOf } from '#/common/shares'
import { daysInMonth } from '#/common/calendar'

/**
 * Repayments expected in a month from recurring items shared with a contact
 * (#359, the partner case). Pure, no I/O.
 */

export interface SharedRecurringItem {
  id: string
  name: string
  accountId: string
  contactId: string
  contactName: string
  /** The contact's usual repayment day, or null (month end). */
  repaymentDay: number | null
  share: { bps: number | null; amountCents: number | null }
  shareFrom: string
  /** Positive cents. */
  typicalAmountCents: number
  nextExpectedDate: string | null
  active: boolean
  endedOn: string | null
  categoryColor: string | null
  categoryIcon: SelectCategory['icon']
  /** Booked charges of the series (positive cents). */
  occurrences: readonly {
    transactionId: string
    date: string
    amountCents: number
  }[]
}

/** The contact's receivable on a booked charge. */
export interface ChargeReceivable {
  id: string
  amountCents: number
  repaidCents: number
  /** The part let go (#437): no longer expected. */
  forgivenCents: number
}

/** A share paid ahead for a charge still expected (#1038). */
export interface Advance {
  id: string
  amountCents: number
  transactionId: string | null
  paidOn: string
}

export interface ExpectedRepayment {
  recurringItemId: string
  name: string
  contactId: string
  contactName: string
  accountId: string
  expectedCents: number
  receivedCents: number
  date: string
  status: ExpectedRepaymentStatus
  receivableId: string | null
  /** The charge's month (`YYYY-MM`). */
  month: string
  categoryColor: string | null
  categoryIcon: SelectCategory['icon']
  /** Paid ahead while the charge is not booked yet (#1038). */
  advances: Advance[]
}

/** The day a contact's repayment is expected in `month` (`YYYY-MM`). */
export function expectedDay(
  month: string,
  repaymentDay: number | null,
): string {
  const [year, monthNumber] = month.split('-').map(Number)
  const last = daysInMonth(year, monthNumber)
  const day = Math.min(repaymentDay ?? last, last)
  return `${month}-${String(day).padStart(2, '0')}`
}

/** What a month's repayment is from what was claimed and received. */
function statusOf(received: number, claimed: number): ExpectedRepaymentStatus {
  if (received >= claimed) return 'received'
  return received > 0 ? 'partial' : 'expected'
}

type Base = Pick<
  ExpectedRepayment,
  | 'recurringItemId'
  | 'name'
  | 'contactId'
  | 'contactName'
  | 'accountId'
  | 'date'
  | 'month'
  | 'categoryColor'
  | 'categoryIcon'
>

/** Their receivable on each charge booked in the month, unless let go. */
function bookedRepayments(
  base: Base,
  receivables: readonly (ChargeReceivable | undefined)[],
): ExpectedRepayment[] {
  const result: ExpectedRepayment[] = []
  for (const receivable of receivables) {
    if (!receivable) continue
    // What is still claimed: the share minus the part let go (#437).
    const claimed = receivable.amountCents - receivable.forgivenCents
    const received = Math.min(receivable.repaidCents, claimed)
    // Let go with nothing left to claim: not expected any more.
    if (receivable.forgivenCents > 0 && received >= claimed) continue
    result.push({
      ...base,
      expectedCents: claimed,
      receivedCents: received,
      status: statusOf(received, claimed),
      receivableId: receivable.id,
      advances: [],
    })
  }
  return result
}

/**
 * Their share of the charge still expected in the month (not on or after a
 * cancellation, not before the share starts), what they paid ahead for it
 * counted as received (#1038); null when none is expected.
 */
function pendingRepayment(
  item: Readonly<SharedRecurringItem>,
  base: Base,
  advances: readonly Advance[],
): ExpectedRepayment | null {
  const next = item.nextExpectedDate
  if (
    !item.active ||
    next === null ||
    !next.startsWith(base.month) ||
    next < item.shareFrom ||
    (item.endedOn !== null && next >= item.endedOn)
  ) {
    return null
  }
  const expectedCents = recurringShareOf(item.typicalAmountCents, item.share)
  if (expectedCents <= 0) return null
  const ahead = advances.reduce((sum, a) => sum + a.amountCents, 0)
  const received = Math.min(ahead, expectedCents)
  return {
    ...base,
    expectedCents,
    receivedCents: received,
    status: statusOf(received, expectedCents),
    receivableId: null,
    advances: [...advances],
  }
}

/**
 * What each shared item's contact should repay in `month`: their receivable
 * on each charge booked in the month (a charge let go is left out), or,
 * when none is booked yet, their share of the charge still expected.
 * `receivableOf` finds the contact's receivable on a booked charge;
 * `advancesOf` what the contact paid ahead for the item's charge of the
 * month (#1038).
 */
export function expectedRepayments({
  items,
  month,
  receivableOf,
  advancesOf = () => [],
}: {
  items: readonly SharedRecurringItem[]
  month: string
  receivableOf: (
    transactionId: string,
    contactId: string,
  ) => ChargeReceivable | undefined
  advancesOf?: (itemId: string, contactId: string) => readonly Advance[]
}): ExpectedRepayment[] {
  const result: ExpectedRepayment[] = []
  for (const item of items) {
    const base: Base = {
      recurringItemId: item.id,
      name: item.name,
      contactId: item.contactId,
      contactName: item.contactName,
      accountId: item.accountId,
      date: expectedDay(month, item.repaymentDay),
      month,
      categoryColor: item.categoryColor,
      categoryIcon: item.categoryIcon,
    }
    const booked = item.occurrences.filter((o) => o.date.startsWith(month))
    if (booked.length > 0) {
      result.push(
        ...bookedRepayments(
          base,
          booked.map((o) => receivableOf(o.transactionId, item.contactId)),
        ),
      )
      continue
    }
    const pending = pendingRepayment(
      item,
      base,
      advancesOf(item.id, item.contactId),
    )
    if (pending) result.push(pending)
  }
  return result.sort(
    (a, b) =>
      a.contactName.localeCompare(b.contactName, 'fr') ||
      a.name.localeCompare(b.name, 'fr'),
  )
}
