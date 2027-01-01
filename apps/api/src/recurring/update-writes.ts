import { NotFoundException } from '@nestjs/common'
import { eq } from 'drizzle-orm'
import {
  recurringItemsTable,
  type SelectRecurringItem,
  transactionsTable,
} from '#/database/schema'
import type { UpdateRecurringItemDto } from './dto/recurring.dto'
import {
  attachRenewals,
  currentRenewal,
  linkLatestDebit,
  prepaidFromCadence,
} from './prepaid-links'
import type { RecurringHooks } from './recurring-extensions'
import { assertCategory } from './recurring-items'
import type { Executor } from './series-transactions'
import {
  checkUpdate,
  type ItemChanges,
  prepaidByCadence,
  updateChanges,
  updatedTerm,
} from './update.rules'

/**
 * A recurring item changed by the owner (`RecurringService.update`), the
 * rules in `update.rules.ts`. Never logs labels or amounts.
 */

/** What `RecurringService.update` was asked. */
interface UpdateAsked {
  id: string
  dto: UpdateRecurringItemDto
  today: string
}

/** What follows an update: the charges due (#661), the shares. */
interface UpdateEffects {
  createCharges: () => Promise<unknown>
  hooks: RecurringHooks
}

/** An update decided, to be written. */
interface ItemUpdate {
  item: SelectRecurringItem
  dto: UpdateRecurringItemDto
  changes: ItemChanges
  byCadence: boolean
  today: string
}

/** Changes an item, in `tx`: decided on its row as locked (#1748). */
export async function updateIn(
  tx: Executor,
  { id, dto, today }: UpdateAsked,
  effects: UpdateEffects,
): Promise<void> {
  const [item] = await tx
    .select()
    .from(recurringItemsTable)
    .where(eq(recurringItemsTable.id, id))
    .for('update')
  if (!item) throw new NotFoundException('Recurring item not found')
  checkUpdate(item, dto)
  if (dto.categoryId) await assertCategory(tx, dto.categoryId)
  const changes = updateChanges(item, dto)
  const byCadence = prepaidByCadence(item, dto, changes.status ?? item.status)
  await applyUpdate(tx, { item, dto, changes, byCadence, today }, effects)
}

/**
 * Writes an update: unlinks the payments of a term cleared, links the
 * latest debit of a term set, stores the changes, then creates the
 * charges due (#661) and makes a quarterly or yearly series prepaid
 * (#439).
 */
async function applyUpdate(
  tx: Executor,
  { item, dto, changes, byCadence, today }: ItemUpdate,
  { createCharges, hooks }: UpdateEffects,
): Promise<void> {
  const { id } = item
  if (changes.termMonths === null && item.termMonths !== null) {
    await tx
      .update(transactionsTable)
      .set({ prepaidItemId: null })
      .where(eq(transactionsTable.prepaidItemId, id))
  }
  if (dto.termMonths != null && item.termMonths === null) {
    await linkLatestDebit(tx, item)
  }
  if (dto.keepRenewal !== undefined) {
    changes.renewalKeptOn = dto.keepRenewal
      ? await currentRenewal(tx, { id, termMonths: updatedTerm(item, dto)! })
      : null
  }
  if (Object.keys(changes).length > 0) {
    await tx
      .update(recurringItemsTable)
      .set(changes)
      .where(eq(recurringItemsTable.id, id))
  }
  if (dto.termMonths != null) {
    await attachRenewals(tx, { ...item, termMonths: dto.termMonths })
  }
  // Switched on, or newly confirmed: its charge due is created (#661).
  if (
    changes.createsExpected === true ||
    (changes.status === 'confirmed' && item.status !== 'confirmed')
  ) {
    await createCharges()
  }
  // Kept for oneself: its charges not shared yet are marked (#1879).
  if (changes.justForMe) await hooks.applyShares(tx, id)
  if (byCadence) {
    const { cadenceOverride = item.cadenceOverride } = changes
    await prepaidFromCadence(tx, { ...item, cadenceOverride }, today)
  }
}
