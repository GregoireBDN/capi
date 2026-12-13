/**
 * Refusals about shares of money owed (#438, #561), answered by owed and by
 * transactions (deleting a transaction a settled share hangs on, #1150).
 */

/** Answered (409) when a repaid or let-go share would be removed (#438). */
export const SETTLED_SHARE_MESSAGE =
  'A share already repaid or let go cannot be removed'

/** Answered (409) when the side of a shared claim that owes would go. */
export const SHARED_SHARE_MESSAGE =
  'A share noted by a linked person cannot be removed: dispute it instead'
