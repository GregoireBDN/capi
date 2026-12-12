import { Injectable, Logger, NotFoundException } from '@nestjs/common'
import { and, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import {
  categoriesTable,
  recurringItemsTable,
  type SelectRecurringItem,
  transactionsTable,
} from '#/database/schema'
import type { RecurringStatus } from '#/database/schema/domain-enums'
import { applyRecurringShares } from '#/owed'
import { manualDedupeHash } from '#/transactions/manual-transactions.service'
import { parisToday } from '#/common/calendar'
import { joinSeries, leaveSeries, removeFollowed } from './series-charges'
import { unfollowedCharges } from './unfollowed'
import { type Executor, seriesTransactions } from './series-transactions'
import { detectRecurring } from './detect'
import {
  advanceFollowed,
  refreshPrepaid,
  removeStale,
  storeDetected,
} from './detection'
import { createDueCharges } from './due-charges'
import { declarePrepaidIn, followSeriesIn } from './follow'
import { changePlanIn, insertPlanned, planStart } from './plan-writes'
import {
  attachRenewals,
  currentRenewal,
  linkLatestDebit,
  prepaidFromCadence,
} from './prepaid-links'
import { assertCategory, readItems } from './recurring-items'
import { summaryOf } from './summary'
import {
  checkUpdate,
  type ItemChanges,
  prepaidByCadence,
  updateChanges,
  updatedTerm,
} from './update.rules'
import type {
  ChangePlanDto,
  CreateRecurringItemDto,
  DeclarePrepaidDto,
  FollowTransactionDto,
  FollowTransactionResultDto,
  PrepaidDeclarationDto,
  RecurringConfirmResultDto,
  RecurringDetectResultDto,
  RecurringItemDto,
  RecurringSummaryDto,
  UpdateRecurringItemDto,
} from './dto/recurring.dto'
import type {
  AttachChargesDto,
  AttachChargesResultDto,
  DetachChargesDto,
  UnfollowedExpenseDto,
} from './dto/series-charges.dto'

type Db = PostgresJsDatabase<typeof schema>

/** Rows booked on one of the owner's accounts (#359). */
const hasAccount = isNotNull(transactionsTable.accountId)

/** An update decided (`update`), applied in one transaction. */
interface ItemUpdate {
  item: SelectRecurringItem
  dto: UpdateRecurringItemDto
  changes: ItemChanges
  byCadence: boolean
}

/**
 * Recurring items: detection over the transactions (`detect.ts`), review
 * (confirm / dismiss / edit) and costs.
 *
 * Transfers between own accounts and one-off transactions are never part of
 * a series, so they never count in a recurring cost. Amounts are positive
 * integer cents with a `direction`. Stats returned by the list are
 * recomputed from the transactions on every call (so they follow imports and
 * cadence overrides); the stored ones are the snapshot of the last detection,
 * used when an item's transactions are gone (`recurring-items.ts`).
 *
 * Never logs labels or amounts.
 */
@Injectable()
export class RecurringService {
  private readonly logger = new Logger(RecurringService.name)

  constructor(private readonly database: DatabaseService) {}

  private get db(): Db {
    return this.database.db
  }

  /**
   * Runs the detector over every transaction and stores the result: new
   * active series become suggestions; existing items (whatever their status)
   * get their detection stats refreshed, never their user fields; dismissed
   * items stay dismissed. Suggestions no longer detected, or now inactive,
   * are removed. Idempotent; concurrent runs are serialized.
   */
  detect(today: string = parisToday()): Promise<RecurringDetectResultDto> {
    return this.db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('recurring_items_detect'))`,
      )
      const [transactions, existing, categories] = await Promise.all([
        seriesTransactions(tx, hasAccount),
        tx.select().from(recurringItemsTable),
        tx
          .select({ id: categoriesTable.id, slug: categoriesTable.slug })
          .from(categoriesTable),
      ])
      const slugs = new Map(categories.map((c) => [c.id, c.slug]))
      const detected = detectRecurring(transactions, today)
      const run = await storeDetected(tx, detected, { existing, slugs })
      const moved = await advanceFollowed(tx, existing, {
        transactions,
        detected,
      })
      const removedCount = await removeStale(tx, existing, run.keep)
      await refreshPrepaid(tx, existing, today)
      // A detection run may move a series on: its charges due are created
      // (#661), before the shares so they get theirs.
      await this.createExpectedCharges(today, tx)
      // Charges of items shared with a contact get their share (#359).
      await applyRecurringShares(tx)
      return {
        detectedCount: detected.length,
        createdCount: run.createdCount,
        updatedCount: run.updatedCount + moved,
        removedCount,
        suggestedCount: await this.suggestedCount(tx),
      }
    })
  }

  /**
   * Creates the expected charges due as of `today` (#661): for each
   * confirmed monthly or weekly item with « Créer l'opération à l'avance »,
   * each occurrence due (`dueExpectedCharges`) becomes a manual row (#967) on
   * its day, on its account, at its latest amount, named and filed like it,
   * linked to it (`expected_recurring_item_id`, `expected_on`). The item
   * remembers the latest occurrence dealt with (`expected_through`), so a
   * charge deleted by hand never comes back; the unique occurrence key
   * makes concurrent runs harmless. Returns how many were created.
   */
  async createExpectedCharges(
    today: string = parisToday(),
    executor?: Executor,
  ): Promise<number> {
    const run = async (tx: Executor) => {
      const created = await createDueCharges(tx, {
        today,
        dedupeHash: manualDedupeHash,
      })
      if (created > 0) {
        this.logger.log(`Expected charges: ${created} created`)
      }
      return created
    }
    return executor ? run(executor) : this.db.transaction((tx) => run(tx))
  }

  /**
   * Runs `detect` without waiting for it (after an import is committed or
   * undone). A failure is logged, never thrown.
   */
  detectInBackground(): void {
    this.detect().catch((error: unknown) => {
      this.logger.warn(
        `Background recurring detection failed: ${error instanceof Error ? error.name : 'unknown error'}`,
      )
    })
  }

  /** Items with their stats, by name; `ended` is judged against `today`. */
  list(
    status?: RecurringStatus,
    today: string = parisToday(),
  ): Promise<RecurringItemDto[]> {
    return readItems(
      this.db,
      status ? eq(recurringItemsTable.status, status) : undefined,
      today,
    )
  }

  /**
   * Totals of the confirmed, active items not cancelled as of today (an item
   * cancelled from a future date counts until then).
   */
  async summary(today: string = parisToday()): Promise<RecurringSummaryDto> {
    const [items, suggestedCount] = await Promise.all([
      this.list('confirmed', today),
      this.suggestedCount(this.db),
    ])
    return { ...summaryOf(items), suggestedCount }
  }

  /**
   * Confirm, dismiss, rename, recategorize, override the cadence, cancel
   * (`endedOn`, confirmed items only: 400 otherwise), set or clear the
   * prepaid term (`termMonths`), keep the coming renewal (`keepRenewal`),
   * ...
   */
  async update(
    id: string,
    dto: UpdateRecurringItemDto,
    today: string = parisToday(),
  ): Promise<RecurringItemDto> {
    const [item] = await this.db
      .select()
      .from(recurringItemsTable)
      .where(eq(recurringItemsTable.id, id))
    if (!item) throw new NotFoundException('Recurring item not found')
    checkUpdate(item, dto)
    if (dto.categoryId) await assertCategory(this.db, dto.categoryId)
    const changes = updateChanges(item, dto)
    const byCadence = prepaidByCadence(item, dto, changes.status ?? item.status)
    await this.db.transaction((tx) =>
      this.applyUpdate(tx, { item, dto, changes, byCadence }, today),
    )
    return this.item(id, today)
  }

  /**
   * Declares the expense `transactionId` as the upfront payment of a
   * subscription prepaid for `termMonths` (#314): the item of its account +
   * merchant becomes (or is created as) a confirmed prepaid item, with no
   * need for a second occurrence. Later charges of the merchant around the
   * renewal date are linked too. 400 for anything but an expense, 409 when
   * the transaction already pays a prepaid item.
   */
  async declarePrepaid(
    dto: DeclarePrepaidDto,
    today: string = parisToday(),
  ): Promise<PrepaidDeclarationDto> {
    const { itemId, previousStatus } = await this.db.transaction((tx) =>
      declarePrepaidIn(tx, dto),
    )
    return { item: await this.item(itemId, today), previousStatus }
  }

  /**
   * Follows an expense's series by hand (#784, « Revient › Chaque mois »):
   * the item of its account + merchant key becomes, or is created as, a
   * confirmed item of `cadence`, even from one charge (the detector needs
   * three); `null` dismisses it (« Non »). A prepaid item is changed through
   * its term, never here (409).
   */
  async followTransaction(
    dto: FollowTransactionDto,
    today: string = parisToday(),
  ): Promise<FollowTransactionResultDto> {
    const { itemId, previousStatus } = await this.db.transaction(async (tx) => {
      const followed = await followSeriesIn(tx, dto)
      if (dto.cadence !== null) {
        await this.createExpectedCharges(today, tx)
        await applyRecurringShares(tx)
      }
      return followed
    })
    return { item: await this.item(itemId, today), previousStatus }
  }

  /**
   * Adds a subscription by hand before its first charge (#914): a confirmed
   * monthly or weekly debit on a bank account, priced by the owner, whose
   * first charge is `startsOn` (at most `EXPECTED_CATCH_UP_DAYS` back, at
   * most a year ahead) and lowered by `creditCents` if any. Its merchant key
   * comes from its name until its first bank row (`awaitingBankRow`), which
   * the import recognises by amount. Its charges are created ahead from
   * `startsOn` like any confirmed item's. 409 when its account already has
   * an item of that name's merchant (change that one's plan instead).
   */
  async create(
    dto: CreateRecurringItemDto,
    today: string = parisToday(),
  ): Promise<RecurringItemDto> {
    const plan = planStart(dto, today)
    const id = await this.db.transaction(async (tx) => {
      const inserted = await insertPlanned(tx, dto, plan)
      await this.createExpectedCharges(today, tx)
      await applyRecurringShares(tx)
      return inserted
    })
    return this.item(id, today)
  }

  /**
   * « Changer d'offre » (#914): the same subscription (its account and
   * merchant, so the bank rows still match it) takes a new price and
   * cadence from `startsOn`, with the credit carried over from the old plan.
   * The item is confirmed again and reactivated; a prepaid one stops being
   * prepaid (its payments are unlinked, they stay in their month). Its
   * share, category and history are kept. 400 on a credit.
   */
  async changePlan(
    id: string,
    dto: ChangePlanDto,
    today: string = parisToday(),
    byToken = false,
  ): Promise<RecurringItemDto> {
    const plan = planStart(dto, today)
    await this.db.transaction(async (tx) => {
      await changePlanIn(tx, { id, dto, plan, byToken })
      await this.createExpectedCharges(today, tx)
      await applyRecurringShares(tx)
    })
    return this.item(id, today)
  }

  /** « Catégorie Abonnements, pas suivis » (#784, #938): `unfollowedCharges`. */
  unfollowed(today: string = parisToday()): Promise<UnfollowedExpenseDto[]> {
    return unfollowedCharges(this.db, today, (where) =>
      readItems(this.db, where, today),
    )
  }

  /** « C'est Musicly » (#938): `joinSeries`, then the item as it is now. */
  async attachCharges(
    id: string,
    dto: AttachChargesDto,
    today: string = parisToday(),
  ): Promise<AttachChargesResultDto> {
    const absorbed = await this.db.transaction((tx) => joinSeries(tx, id, dto))
    return { item: await this.item(id, today), absorbed }
  }

  /** The undo of `attachCharges` (`leaveSeries`). */
  async detachCharges(
    id: string,
    dto: DetachChargesDto,
    today: string = parisToday(),
  ): Promise<RecurringItemDto> {
    await this.db.transaction((tx) => leaveSeries(tx, id, dto))
    return this.item(id, today)
  }

  /**
   * Removes an item, the undo of what created it: a prepaid declaration (its
   * payments are unlinked), or a follow by hand (#938, `removeFollowed`).
   */
  async remove(id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [item] = await tx
        .select({ termMonths: recurringItemsTable.termMonths })
        .from(recurringItemsTable)
        .where(eq(recurringItemsTable.id, id))
        .for('update')
      if (!item) throw new NotFoundException('Recurring item not found')
      if (item.termMonths === null) await removeFollowed(tx, id)
      // `prepaid_item_id` and `series_item_id` are set null by their keys.
      await tx.delete(recurringItemsTable).where(eq(recurringItemsTable.id, id))
    })
  }

  /**
   * Confirms several items at once ("Tout confirmer"); unknown ids are
   * ignored. A quarterly or yearly debit becomes prepaid (#439).
   */
  async confirm(
    ids: readonly string[],
    today: string = parisToday(),
  ): Promise<RecurringConfirmResultDto> {
    return this.db.transaction(async (tx) => {
      const confirmed = await tx
        .update(recurringItemsTable)
        .set({ status: 'confirmed' })
        .where(
          and(
            inArray(recurringItemsTable.id, [...new Set(ids)]),
            ne(recurringItemsTable.status, 'confirmed'),
          ),
        )
        .returning()
      for (const item of confirmed) {
        await prepaidFromCadence(tx, item, today)
      }
      // A charge due today of a newly confirmed item (#661).
      if (confirmed.length > 0) await this.createExpectedCharges(today, tx)
      return { confirmedCount: confirmed.length }
    })
  }

  // --- Helpers --------------------------------------------------------------

  /** One item as the API shows it, after a write. */
  private async item(id: string, today: string): Promise<RecurringItemDto> {
    const [item] = await readItems(
      this.db,
      eq(recurringItemsTable.id, id),
      today,
    )
    return item
  }

  /** How many suggestions wait for a review. */
  private async suggestedCount(executor: Executor): Promise<number> {
    const [{ count }] = await executor
      .select({ count: sql<number>`count(*)::int` })
      .from(recurringItemsTable)
      .where(eq(recurringItemsTable.status, 'suggested'))
    return count
  }

  /**
   * Writes an update: unlinks the payments of a term cleared, links the
   * latest debit of a term set, stores the changes, then creates the
   * charges due (#661) and makes a quarterly or yearly series prepaid
   * (#439).
   */
  private async applyUpdate(
    tx: Executor,
    { item, dto, changes, byCadence }: ItemUpdate,
    today: string,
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
      await this.createExpectedCharges(today, tx)
    }
    if (byCadence) {
      const cadenceOverride =
        changes.cadenceOverride !== undefined
          ? changes.cadenceOverride
          : item.cadenceOverride
      await prepaidFromCadence(tx, { ...item, cadenceOverride }, today)
    }
  }
}
