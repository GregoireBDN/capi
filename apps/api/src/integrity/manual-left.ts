import { addDays } from '#/common/calendar'
import { MANUAL_MATCH_TOLERANCE_DAYS } from '#/common/match-tolerance'
import { candidatesOf } from '#/transaction-merge'
import type { IntegrityFindingDto } from './dto/integrity.dto'

/** A finding, before its check is named. */
export type Finding = Omit<IntegrityFindingDto, 'check'>

export const EMPTY: Omit<Finding, 'code'> = {
  accountId: null,
  accountName: null,
  date: null,
  fromDate: null,
  amountCents: null,
  transactionId: null,
  merge: null,
  asset: null,
  quantity: null,
  readQuantity: null,
}

/** A transaction entered by hand on a bank account. */
interface ManualRow {
  id: string
  accountId: string
  bookingDate: string
  amountCents: number
}

/**
 * The transactions entered by hand no import matched although the bank data
 * goes well past them. Reconciliation matches a bank row up to 5 days away:
 * an entry older than that before the bank data's end will not be matched
 * any more. An expected charge comes with the bank rows it may be.
 */
export async function manualLeft(
  executor: Parameters<typeof candidatesOf>[0],
  {
    manual,
    dataUntil,
    names,
  }: {
    manual: readonly ManualRow[]
    dataUntil: ReadonlyMap<string, string>
    names: ReadonlyMap<string, string>
  },
): Promise<Finding[]> {
  const left = manual.filter((row) => {
    const until = dataUntil.get(row.accountId)
    return (
      until !== undefined &&
      row.bookingDate <= addDays(until, -MANUAL_MATCH_TOLERANCE_DAYS)
    )
  })
  const merges = await candidatesOf(
    executor,
    left.map((row) => row.id),
  )
  return left.map((row) => ({
    ...EMPTY,
    code: 'manual_not_reconciled',
    accountId: row.accountId,
    accountName: names.get(row.accountId) ?? null,
    date: row.bookingDate,
    amountCents: row.amountCents,
    transactionId: row.id,
    merge: merges.get(row.id) ?? null,
  }))
}
