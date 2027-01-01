import { eq, inArray, or } from 'drizzle-orm'
import { PENDING_DOUBTS, transactionsTable } from '#/database/schema'

/**
 * What « Paiements notés » holds: a captured payment not filed yet, or one maybe
 * declined (#1865), filed or not, until the owner keeps or deletes it.
 */
export const inCaptureInbox = () =>
  or(
    eq(transactionsTable.toConfirm, true),
    inArray(transactionsTable.declinedDoubt, [...PENDING_DOUBTS]),
  )
