import { moveToBankRow } from '#/database/reattach'
import type { AbsorbedManual } from '#/database/schema'
import { adoptBankRowKey, joinExpectedSeries } from './recurring-text'
import type { Executor } from './series-transactions'

/**
 * A bank row replacing a hand-entered one: what it takes, at import and for
 * the merge by hand (`transaction-merge`), which share this code.
 */

/** A hand-entered row being replaced, and the charge it stood for (#661). */
export interface Absorbed {
  id: string
  bookingDate: string
  amountCents: number
  rawLabel: string
  note: string | null
  expected?: {
    recurringItemId: string
    on: string
    byAmount?: boolean
  } | null
}

/** What the bank row keeps of it, for the import undone to restore it. */
export function absorbedEntry(manual: Absorbed): AbsorbedManual {
  const { expected } = manual
  return {
    bookingDate: manual.bookingDate,
    rawLabel: manual.rawLabel,
    note: manual.note,
    ...(expected
      ? {
          expected: {
            recurringItemId: expected.recurringItemId,
            on: expected.on,
            amountCents: manual.amountCents,
          },
        }
      : {}),
  }
}

/**
 * What hangs on a manual transaction moves to its bank row
 * (`moveToBankRow`), which joins the subscription's series when it was its
 * expected charge. The caller deletes the manual one.
 */
export async function moveAbsorbed(
  tx: Executor,
  absorbed: Absorbed,
  bank: { id: string; rawLabel: string; amountCents: number },
): Promise<void> {
  await moveToBankRow(tx, absorbed, bank)
  const { expected } = absorbed
  if (!expected) return
  const { recurringItemId } = expected
  // A subscription added by hand takes its first bank row's merchant
  // (#914), so its next rows are its charges.
  if (expected.byAmount) {
    await adoptBankRowKey(tx, recurringItemId, bank.rawLabel, bank.amountCents)
  }
  // A row worded otherwise than the subscription is still its charge (#1522).
  await joinExpectedSeries(tx, recurringItemId, bank)
}
