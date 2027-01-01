import { applyCategoryShares } from './category-shares'
import type { Executor } from './owed-store'
import { applyRecurringShares } from './recurring-shares'

/**
 * Every share Capi makes by itself, after a detection (so after every
 * import), a follow or new expected charges: the subscriptions' own first,
 * then the shared categories' on what is left (#1879).
 */
export async function applyOwnShares(
  executor: Executor,
  itemId?: string,
): Promise<number> {
  const recurring = await applyRecurringShares(executor, itemId)
  return recurring + (await applyCategoryShares(executor))
}

/**
 * What money owed adds to the recurring items' writes (`RecurringHooks`,
 * #1150), for a `RecurringService` made by hand; the app's is filled by
 * `OwedModule`.
 */
export const recurringShareHooks = { applyShares: applyOwnShares }
