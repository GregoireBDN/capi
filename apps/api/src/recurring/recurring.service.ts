import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import {
  and,
  asc,
  eq,
  getTableColumns,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  type SQL,
  sql,
} from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type { CategoryIcon } from '#/categories/category-icons'
import { DatabaseService } from '#/database/database.service'
import { documentsTable } from '#/documents/documents.schema'
import { currentTextKeys } from '#/common/encryption/user-text'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  contactsTable,
  envelopeMovementsTable,
  receivablesTable,
  recurringItemsTable,
  type SelectRecurringItem,
  transactionsTable,
} from '#/database/schema'
import type {
  RecurringCadence,
  RecurringStatus,
} from '#/database/schema/domain-enums'
import { normalizeLabel } from '#/imports/normalize/label'
import { MANUAL_MATCH_TOLERANCE_DAYS } from '#/imports/reconcile/manual-match'
import { lookAlike, moveManualOnto } from './series-charges'
import { applyRecurringShares } from '#/owed/recurring-shares'
import { recurringShareOf } from '#/owed/shares'
import { manualDedupeHash } from '#/transactions/manual-transactions.service'
import { dueExpectedCharges } from './expected-charges'
import { applyCredit, planPending, settlePastCharges } from './plan'
import { EXPECTED_CATCH_UP_DAYS } from './expected-charges'
import { BANK_ACCOUNT_TYPES } from '#/database/schema/domain-enums'
import {
  byName,
  merchantKeyColumns,
  merchantKeyIs,
  nameColumns,
} from './recurring-text'
import {
  accountHorizons,
  CADENCE_SPECS,
  describeSeries,
  detectRecurring,
  groupTransactions,
  intermediaryName,
  monthlyEquivalentCents,
  nextExpectedDate,
  type RecurringTransaction,
  type SeriesStats,
  seriesKey,
  seriesMerchantKey,
  STALE_PERIODS,
  type TransactionGroup,
  yearlyCostCents,
} from './detect'
import {
  RECURRING_AMOUNT_RUNS_SHOWN,
  RECURRING_OCCURRENCES_SHOWN,
  type RecurringAmountRunDto,
  type RecurringConfirmResultDto,
  type RecurringDetectResultDto,
  type RecurringItemDto,
  type RecurringSummaryDto,
  type RecurringTotalDto,
  type ChangePlanDto,
  type CreateRecurringItemDto,
  type DeclarePrepaidDto,
  type FollowTransactionDto,
  type FollowTransactionResultDto,
  type AttachChargesDto,
  type AttachChargesResultDto,
  type DetachChargesDto,
  type SeriesChargeDto,
  type UnfollowedExpenseDto,
  type PrepaidDeclarationDto,
  type UpdateRecurringItemDto,
} from './dto/recurring.dto'
import {
  cadenceTermMonths,
  matchRenewals,
  prepaidActive,
  prepaidMonthlyCents,
  prepaidYearlyCents,
  renewalDate,
  renewalReminderDue,
} from './prepaid'
import {
  absoluteDaysBetween,
  addDays,
  dayOfMonth,
  daysBetween,
  maxDate,
  parisToday,
} from '#/common/calendar'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
type Executor = Db | Tx

/** Categories whose debits count as fixed costs by default. */
export const FIXED_COST_CATEGORY_SLUGS: ReadonlySet<string> = new Set([
  'rent',
  'insurance',
  'telecom',
  'energy',
  'subscriptions',
])
export const SUBSCRIPTIONS_SLUG = 'subscriptions'
/**
 * How recent the latest charge of an « Abonnements » expense not followed
 * must be to be offered (#784): a monthly series still running, not one
 * stopped (1.5 months, `STALE_PERIODS`).
 */
export const UNFOLLOWED_WINDOW_DAYS = 45

const itemColumns = {
  item: recurringItemsTable,
  accountName: accountsTable.name,
  shareContactName: contactsTable.name,
  categorySlug: categoriesTable.slug,
  categoryName: categoriesTable.name,
  categoryColor: categoriesTable.color,
  categoryIcon: categoriesTable.icon,
  // Its cancellation proof in the vault (#948).
  cancellationProofId: sql<
    string | null
  >`(select ${documentsTable.id} from ${documentsTable} where ${documentsTable.recurringItemId} = ${recurringItemsTable.id})`,
}

interface ItemRow {
  item: SelectRecurringItem
  accountName: string
  shareContactName: string | null
  categorySlug: string | null
  categoryName: string | null
  categoryColor: string | null
  categoryIcon: CategoryIcon | null
  cancellationProofId: string | null
}

/** An item before its share (#359) is added (`withShare`). */
type BaseItemDto = Omit<
  RecurringItemDto,
  'share' | 'ownMonthlyEquivalentCents' | 'ownYearlyCostCents'
>

/** Rows booked on one of the owner's accounts (#359). */
const hasAccount = isNotNull(transactionsTable.accountId)

const transactionColumns = {
  id: transactionsTable.id,
  // Read with `hasAccount`: an expense paid by a contact (#359) has none and
  // is never part of a series.
  accountId: sql<string>`${transactionsTable.accountId}`.as('account_id'),
  bookingDate: transactionsTable.bookingDate,
  amountCents: transactionsTable.amountCents,
  rawLabel: transactionsTable.rawLabel,
  merchant: transactionsTable.merchant,
  kind: transactionsTable.kind,
  categoryId: transactionsTable.categoryId,
  isOneOff: transactionsTable.isOneOff,
  // An expected charge (#661) is an occurrence of its subscription's series:
  // its merchant key is read with the item (`seriesTransactions`), under
  // the user's key (#839), never in SQL.
  expectedRecurringItemId: transactionsTable.expectedRecurringItemId,
  // So is a bank row joined to its series by hand (#938).
  seriesItemId: transactionsTable.seriesItemId,
}

/**
 * The transactions matching `where`, each expected charge (#661) carrying
 * its subscription's merchant key, read through Drizzle so a key under the
 * user's key (#839) is compared in clear, never as stored.
 */
async function seriesTransactions(
  executor: Executor,
  where: SQL | undefined,
): Promise<RecurringTransaction[]> {
  const rows = await executor
    .select(transactionColumns)
    .from(transactionsTable)
    .where(where)
  const ids = [
    ...new Set(
      rows.flatMap((row) => {
        const id = row.expectedRecurringItemId ?? row.seriesItemId
        return id ? [id] : []
      }),
    ),
  ]
  const keys = new Map(
    ids.length === 0
      ? []
      : (
          await executor
            .select({
              id: recurringItemsTable.id,
              merchantKey: recurringItemsTable.merchantKey,
            })
            .from(recurringItemsTable)
            .where(inArray(recurringItemsTable.id, ids))
        ).map((item) => [item.id, item.merchantKey]),
  )
  return rows.map(({ expectedRecurringItemId, seriesItemId, ...row }) => {
    const id = expectedRecurringItemId ?? seriesItemId
    return { ...row, expectedMerchantKey: id ? (keys.get(id) ?? null) : null }
  })
}

/** A payment linked to a prepaid item (#314). */
interface PrepaidPayment {
  transactionId: string
  date: string
  /** Positive cents. */
  amountCents: number
}

function emptyTotal(): RecurringTotalDto {
  return { monthlyCents: 0, yearlyCents: 0, count: 0 }
}

function addTo(total: RecurringTotalDto, yearlyCents: number) {
  total.yearlyCents += yearlyCents
  total.monthlyCents = Math.round(total.yearlyCents / 12)
  total.count++
}

function mostFrequent(values: readonly (string | null)[]): string | null {
  const counts = new Map<string, number>()
  let best: string | null = null
  for (let i = values.length - 1; i >= 0; i--) {
    const value = values[i]
    if (value === null) continue
    const count = (counts.get(value) ?? 0) + 1
    counts.set(value, count)
    if (best === null || count > counts.get(best)!) best = value
  }
  return best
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
 * used when an item's transactions are gone.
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
      const byKey = new Map(
        existing.map((item) => [
          seriesKey(item.accountId, item.merchantKey, item.direction),
          item,
        ]),
      )

      const detected = detectRecurring(transactions, today)
      const keep = new Set<string>()
      let createdCount = 0
      let updatedCount = 0
      for (const series of detected) {
        const snapshot = {
          cadence: series.cadence,
          amountType: series.amountType,
          typicalAmountCents: series.typicalAmountCents,
          confidence: series.confidence,
          lastSeenDate: series.lastDate,
          nextExpectedDate: series.nextExpectedDate,
        }
        const item = byKey.get(series.key)
        if (item) {
          if (item.status !== 'suggested' || series.active) keep.add(series.key)
          // A prepaid item's stats come from its payments (`attachRenewals`).
          if (item.termMonths !== null) continue
          await tx
            .update(recurringItemsTable)
            .set(snapshot)
            .where(eq(recurringItemsTable.id, item.id))
          updatedCount++
          continue
        }
        if (!series.active) continue
        keep.add(series.key)
        const slug = series.categoryId ? slugs.get(series.categoryId) : null
        const inserted = await tx
          .insert(recurringItemsTable)
          .values({
            ...snapshot,
            accountId: series.accountId,
            ...merchantKeyColumns(series.merchantKey),
            direction: series.direction,
            ...nameColumns(series.displayName.slice(0, 255)),
            categoryId: series.categoryId,
            status: 'suggested',
            isFixedCost:
              series.direction === 'debit' &&
              !!slug &&
              FIXED_COST_CATEGORY_SLUGS.has(slug),
            isSubscription:
              series.direction === 'debit' && slug === SUBSCRIPTIONS_SLUG,
          })
          .onConflictDoNothing()
          .returning({ id: recurringItemsTable.id })
        createdCount += inserted.length
      }

      // A series followed by hand (#784) that the detector cannot see yet
      // (fewer charges than it needs) moves on with its latest charge.
      const detectedKeys = new Set(detected.map((series) => series.key))
      const groups = groupTransactions(transactions)
      for (const item of existing) {
        if (item.status !== 'confirmed' || item.termMonths !== null) continue
        const key = seriesKey(item.accountId, item.merchantKey, item.direction)
        if (detectedKeys.has(key)) continue
        const last = groups.get(key)?.occurrences.at(-1)
        if (!last || last.date <= item.lastSeenDate) continue
        await tx
          .update(recurringItemsTable)
          .set({
            lastSeenDate: last.date,
            nextExpectedDate: nextExpectedDate(
              last.date,
              item.cadenceOverride ?? item.cadence,
            ),
            typicalAmountCents: last.amountCents,
          })
          .where(eq(recurringItemsTable.id, item.id))
        updatedCount++
      }

      const stale = existing.filter(
        (item) =>
          item.status === 'suggested' &&
          !keep.has(
            seriesKey(item.accountId, item.merchantKey, item.direction),
          ),
      )
      if (stale.length > 0) {
        await tx.delete(recurringItemsTable).where(
          inArray(
            recurringItemsTable.id,
            stale.map((item) => item.id),
          ),
        )
      }
      for (const item of existing) {
        if (item.termMonths === null) continue
        // A prepaid item without payment (#439: made prepaid by the
        // migration, or its payments unlinked) takes its series' charges.
        if (!(await this.hasPayment(tx, item.id))) {
          await this.linkSeries(tx, item, today)
        }
        await this.attachRenewals(tx, item)
      }
      // A detection run may move a series on: its charges due are created
      // (#661), before the shares so they get theirs.
      await this.createExpectedCharges(today, tx)
      // Charges of items shared with a contact get their share (#359).
      await applyRecurringShares(tx)
      const [{ count }] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(recurringItemsTable)
        .where(eq(recurringItemsTable.status, 'suggested'))

      return {
        detectedCount: detected.length,
        createdCount,
        updatedCount: updatedCount,
        removedCount: stale.length,
        suggestedCount: count,
      }
    })
  }

  /**
   * Creates the expected charges due as of `today` (#661): for each
   * confirmed monthly or weekly debit with « Créer l'opération à l'avance »,
   * each occurrence due (`dueExpectedCharges`) becomes a manual expense on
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
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('recurring_expected_charges'))`,
      )
      const stored = await tx
        .select({
          id: recurringItemsTable.id,
          expectedThrough: recurringItemsTable.expectedThrough,
          createsExpected: recurringItemsTable.createsExpected,
          archived: isNotNull(accountsTable.archivedAt),
        })
        .from(recurringItemsTable)
        .innerJoin(
          accountsTable,
          eq(accountsTable.id, recurringItemsTable.accountId),
        )
        .where(
          and(
            eq(recurringItemsTable.status, 'confirmed'),
            eq(recurringItemsTable.direction, 'debit'),
            eq(recurringItemsTable.createsExpected, true),
            isNull(recurringItemsTable.termMonths),
          ),
        )
      const open = stored.filter((row) => !row.archived)
      if (open.length === 0) return 0
      const byId = new Map(open.map((row) => [row.id, row]))
      const which = inArray(
        recurringItemsTable.id,
        open.map((row) => row.id),
      )
      // A job reads no label of a moved user (#749): the series are not
      // grouped again, the item's stats from the last detection stand.
      const keys = currentTextKeys()
      const job = !!keys?.job && keys.encrypted
      const items = job
        ? await this.storedItems(which, tx, today)
        : await this.items(which, tx, today)
      // Nor its names (#839): the request that wrote a name left copies of
      // it under the key, for the expected charges' label and merchant.
      const copies = job
        ? new Map(
            (
              await tx
                .select({
                  id: recurringItemsTable.id,
                  rawLabel: recurringItemsTable.expectedRawLabel,
                  merchant: recurringItemsTable.expectedMerchant,
                })
                .from(recurringItemsTable)
                .where(which)
            ).map((copy) => [copy.id, copy]),
          )
        : null
      let created = 0
      for (const item of items) {
        const row = byId.get(item.id)!
        const copy = copies?.get(item.id)
        if (copies && !(copy?.rawLabel && copy.merchant)) continue
        const text = copy
          ? {
              rawLabel: sql`${copy.rawLabel}::text`,
              merchant: sql`${copy.merchant}::text`,
            }
          : { rawLabel: item.name, merchant: item.name }
        const due = dueExpectedCharges(
          {
            ...item,
            createsExpected: row.createsExpected,
            expectedThrough: row.expectedThrough,
          },
          today,
        )
        if (due.length === 0) continue
        // The owner's amount when set (#767), else the latest charge,
        // lowered by the credit left (#914): a charge it covers whole is
        // not created, the plan's first charge moves past it.
        const price = item.amountOverrideCents ?? item.latestAmountCents
        let credit = item.creditCents ?? 0
        let coveredThrough: string | null = null
        const charges: { on: string; cents: number }[] = []
        for (const on of due) {
          const { chargedCents, creditLeftCents } = applyCredit(price, credit)
          credit = creditLeftCents
          if (chargedCents === 0) coveredThrough = on
          else charges.push({ on, cents: chargedCents })
        }
        const inserted =
          charges.length === 0
            ? []
            : await tx
                .insert(transactionsTable)
                .values(
                  charges.map(({ on, cents }) => ({
                    accountId: item.accountId,
                    bookingDate: on,
                    amountCents: -cents,
                    ...text,
                    kind: 'expense' as const,
                    categoryId: item.categoryId,
                    needsReview: item.categoryId === null,
                    manual: true,
                    dedupeHash: manualDedupeHash(),
                    expectedRecurringItemId: item.id,
                    expectedOn: on,
                  })),
                )
                .onConflictDoNothing()
                .returning({ id: transactionsTable.id })
        created += inserted.length
        const next =
          coveredThrough === null
            ? null
            : nextExpectedDate(
                coveredThrough,
                item.cadence,
                dayOfMonth(item.startsOn ?? coveredThrough),
              )
        await tx
          .update(recurringItemsTable)
          .set({
            expectedThrough: due.reduce(
              (latest, on) => maxDate(latest, on),
              row.expectedThrough ?? due[0],
            ),
            ...(item.creditCents !== null
              ? { creditCents: credit > 0 ? credit : null }
              : {}),
            ...(next !== null
              ? { startsOn: next, nextExpectedDate: next }
              : {}),
          })
          .where(eq(recurringItemsTable.id, item.id))
      }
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
    return this.items(
      status ? eq(recurringItemsTable.status, status) : undefined,
      this.db,
      today,
    )
  }

  /**
   * Totals of the confirmed, active items not cancelled as of today (an item
   * cancelled from a future date counts until then).
   */
  async summary(today: string = parisToday()): Promise<RecurringSummaryDto> {
    const [items, [{ count: suggestedCount }]] = await Promise.all([
      this.list('confirmed', today),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(recurringItemsTable)
        .where(eq(recurringItemsTable.status, 'suggested')),
    ])
    const debits = {
      ...emptyTotal(),
      fixed: emptyTotal(),
      variable: emptyTotal(),
      subscriptions: emptyTotal(),
    }
    const credits = emptyTotal()
    let inactiveCount = 0
    let endedCount = 0
    for (const item of items) {
      if (item.ended) {
        endedCount++
        continue
      }
      if (!item.active) {
        inactiveCount++
        continue
      }
      if (item.direction === 'credit') {
        // The owner's part of an income shared with a contact (#950).
        addTo(credits, item.ownYearlyCostCents)
        continue
      }
      // The owner's part of a debit shared with a contact (#359).
      addTo(debits, item.ownYearlyCostCents)
      addTo(
        item.isFixedCost ? debits.fixed : debits.variable,
        item.ownYearlyCostCents,
      )
      if (item.isSubscription) {
        addTo(debits.subscriptions, item.ownYearlyCostCents)
      }
    }
    return { debits, credits, suggestedCount, inactiveCount, endedCount }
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
    if (
      dto.endedOn !== undefined &&
      (dto.status ?? item.status) !== 'confirmed'
    ) {
      throw new BadRequestException('Only a confirmed item can be cancelled')
    }
    const termMonths =
      dto.termMonths === undefined ? item.termMonths : dto.termMonths
    if (dto.keepRenewal !== undefined && termMonths === null) {
      throw new BadRequestException('Only a prepaid item has a renewal')
    }
    if (dto.termMonths != null && item.direction !== 'debit') {
      throw new BadRequestException('Only a debit can be prepaid')
    }
    if (
      dto.termMonths != null &&
      dto.status !== undefined &&
      dto.status !== 'confirmed'
    ) {
      throw new BadRequestException('Only a confirmed item can be prepaid')
    }

    if (dto.categoryId) {
      const [category] = await this.db
        .select({ id: categoriesTable.id })
        .from(categoriesTable)
        .where(eq(categoriesTable.id, dto.categoryId))
      if (!category) {
        throw new BadRequestException('categoryId does not match any category')
      }
    }

    const changes: Partial<typeof recurringItemsTable.$inferInsert> = {}
    if (dto.status !== undefined) changes.status = dto.status
    // A prepaid term belongs to a confirmed item (#439): setting one
    // confirms it, like a declaration.
    if (dto.termMonths != null && dto.status === undefined) {
      changes.status = 'confirmed'
    }
    const status = changes.status ?? item.status
    // A cancellation and a prepaid term belong to a confirmed item: one left
    // for another status loses them (`recurring_items_ended_only_confirmed`,
    // `recurring_items_term_only_confirmed`).
    const leavesConfirmed = status !== 'confirmed'
    if (leavesConfirmed) {
      changes.endedOn = null
      if (item.termMonths !== null) {
        changes.termMonths = null
        changes.renewalKeptOn = null
      }
    }
    if (dto.name !== undefined) Object.assign(changes, nameColumns(dto.name))
    if (dto.categoryId !== undefined) changes.categoryId = dto.categoryId
    if (dto.isFixedCost !== undefined) changes.isFixedCost = dto.isFixedCost
    // A subscription is a fixed cost (#767): one choice in the editor,
    // « Abonnement · Charge fixe · Variable ».
    if (dto.isSubscription !== undefined) {
      if (dto.isSubscription && dto.isFixedCost === false) {
        throw new BadRequestException('A subscription is a fixed cost')
      }
      changes.isSubscription = dto.isSubscription
      if (dto.isSubscription) changes.isFixedCost = true
    } else if (dto.isFixedCost === false) {
      changes.isSubscription = false
    }
    if (dto.cadence !== undefined) {
      // Choosing the detected cadence clears the override.
      changes.cadenceOverride =
        dto.cadence === item.cadence ? null : dto.cadence
    }
    if (dto.notes !== undefined) changes.notes = dto.notes
    if (dto.createsExpected !== undefined) {
      changes.createsExpected = dto.createsExpected
    }
    if (dto.endedOn !== undefined) changes.endedOn = dto.endedOn
    if (dto.termMonths !== undefined && !leavesConfirmed) {
      changes.termMonths = dto.termMonths
      if (dto.termMonths !== item.termMonths) changes.renewalKeptOn = null
    }
    // The owner's amount (#767), never on a prepaid item: its price is its
    // payment. Becoming prepaid clears it.
    const prepaid =
      changes.termMonths !== undefined ? changes.termMonths : item.termMonths
    if (dto.amountCents !== undefined) {
      if (dto.amountCents !== null && prepaid !== null) {
        throw new BadRequestException('A prepaid item is priced by its payment')
      }
      changes.amountCents = dto.amountCents
    }
    // A credit left (#914) lowers the next charges of a debit charged every
    // period.
    if (dto.creditCents !== undefined) {
      if (
        dto.creditCents !== null &&
        (item.direction !== 'debit' || prepaid !== null)
      ) {
        throw new BadRequestException(
          'Only a debit charged every period has a credit',
        )
      }
      changes.creditCents = dto.creditCents
    }
    // Becoming prepaid clears what belongs to a price per charge (#767,
    // #914).
    if (prepaid !== null) {
      changes.amountCents = null
      changes.startsOn = null
      changes.creditCents = null
    }
    const cadence = dto.cadence ?? item.cadenceOverride ?? item.cadence
    // A debit series charged every quarter or year becomes prepaid once
    // confirmed (#439), unless the owner says otherwise in the same request.
    const prepaidByCadence =
      status === 'confirmed' &&
      item.termMonths === null &&
      dto.termMonths === undefined &&
      (item.status !== 'confirmed' ||
        cadence !== (item.cadenceOverride ?? item.cadence))
    await this.db.transaction(async (tx) => {
      if (changes.termMonths === null && item.termMonths !== null) {
        await tx
          .update(transactionsTable)
          .set({ prepaidItemId: null })
          .where(eq(transactionsTable.prepaidItemId, id))
      }
      if (dto.termMonths != null && item.termMonths === null) {
        await this.linkLatestDebit(tx, item)
      }
      if (dto.keepRenewal !== undefined) {
        changes.renewalKeptOn = dto.keepRenewal
          ? await this.currentRenewal(tx, id, termMonths!)
          : null
      }
      if (Object.keys(changes).length > 0) {
        await tx
          .update(recurringItemsTable)
          .set(changes)
          .where(eq(recurringItemsTable.id, id))
      }
      if (dto.termMonths != null) {
        await this.attachRenewals(tx, { ...item, termMonths: dto.termMonths })
      }
      // Switched on, or newly confirmed: its charge due is created (#661).
      if (
        changes.createsExpected === true ||
        (changes.status === 'confirmed' && item.status !== 'confirmed')
      ) {
        await this.createExpectedCharges(today, tx)
      }
      if (prepaidByCadence) {
        await this.prepaidFromCadence(
          tx,
          {
            ...item,
            cadenceOverride:
              changes.cadenceOverride !== undefined
                ? changes.cadenceOverride
                : item.cadenceOverride,
          },
          today,
        )
      }
    })
    const [updated] = await this.items(
      eq(recurringItemsTable.id, id),
      this.db,
      today,
    )
    return updated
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
    const { itemId, previousStatus } = await this.db.transaction(async (tx) => {
      const [transaction] = await tx
        .select({
          id: transactionsTable.id,
          accountId: transactionsTable.accountId,
          bookingDate: transactionsTable.bookingDate,
          amountCents: transactionsTable.amountCents,
          rawLabel: transactionsTable.rawLabel,
          merchant: transactionsTable.merchant,
          kind: transactionsTable.kind,
          categoryId: transactionsTable.categoryId,
          prepaidItemId: transactionsTable.prepaidItemId,
        })
        .from(transactionsTable)
        .where(eq(transactionsTable.id, dto.transactionId))
        .for('update')
      if (!transaction) throw new NotFoundException('Transaction not found')
      if (transaction.accountId === null) {
        throw new BadRequestException(
          'An expense paid by a contact is not a subscription',
        )
      }
      const accountId = transaction.accountId
      if (transaction.kind !== 'expense' || transaction.amountCents >= 0) {
        throw new BadRequestException(
          'Only an expense can be a prepaid subscription',
        )
      }
      if (transaction.prepaidItemId !== null) {
        throw new ConflictException(
          'This transaction already pays a prepaid subscription',
        )
      }
      const normalized = normalizeLabel(
        transaction.rawLabel,
        transaction.amountCents,
      )
      // A payment intermediary's series is per amount (#773).
      const merchantKey = (
        seriesMerchantKey(transaction.rawLabel, transaction.amountCents) ?? ''
      ).slice(0, 255)
      if (!merchantKey) {
        throw new BadRequestException('No merchant found in this label')
      }
      const amountCents = -transaction.amountCents
      const [existing] = await tx
        .select()
        .from(recurringItemsTable)
        .where(
          and(
            eq(recurringItemsTable.accountId, accountId),
            merchantKeyIs(merchantKey),
            eq(recurringItemsTable.direction, 'debit'),
          ),
        )
        .for('update')

      let item: SelectRecurringItem
      if (existing) {
        const [updated] = await tx
          .update(recurringItemsTable)
          .set({
            status: 'confirmed',
            termMonths: dto.termMonths,
            // A prepaid price is its payment (#767, #914).
            startsOn: null,
            creditCents: null,
            renewalKeptOn:
              existing.termMonths === dto.termMonths
                ? existing.renewalKeptOn
                : null,
            ...(dto.name !== undefined && nameColumns(dto.name)),
            ...(dto.isFixedCost !== undefined && {
              isFixedCost: dto.isFixedCost,
              ...(!dto.isFixedCost && { isSubscription: false }),
            }),
            // A prepaid item's price is its payment (#767).
            amountCents: null,
          })
          .where(eq(recurringItemsTable.id, existing.id))
          .returning()
        item = updated
      } else {
        const [inserted] = await tx
          .insert(recurringItemsTable)
          .values({
            accountId: accountId,
            ...merchantKeyColumns(merchantKey),
            direction: 'debit',
            ...nameColumns(
              (
                dto.name ??
                transaction.merchant ??
                normalized.merchant ??
                merchantKey
              ).slice(0, 255),
            ),
            categoryId: transaction.categoryId,
            status: 'confirmed',
            isFixedCost: dto.isFixedCost ?? true,
            isSubscription:
              (dto.isFixedCost ?? true) &&
              (await this.categorySlug(tx, transaction.categoryId)) ===
                SUBSCRIPTIONS_SLUG,
            // Detection columns: the term is what counts for a prepaid item.
            cadence: 'yearly',
            amountType: 'fixed',
            typicalAmountCents: amountCents,
            confidence: 1,
            lastSeenDate: transaction.bookingDate,
            nextExpectedDate: renewalDate(
              transaction.bookingDate,
              dto.termMonths,
            ),
            termMonths: dto.termMonths,
          })
          .returning()
        item = inserted
      }
      await tx
        .update(transactionsTable)
        .set({ prepaidItemId: item.id })
        .where(eq(transactionsTable.id, transaction.id))
      await this.attachRenewals(tx, item)
      return {
        itemId: item.id,
        previousStatus: existing ? existing.status : null,
      }
    })
    const [item] = await this.items(
      eq(recurringItemsTable.id, itemId),
      this.db,
      today,
    )
    return { item, previousStatus }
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
      const [transaction] = await tx
        .select({
          accountId: transactionsTable.accountId,
          bookingDate: transactionsTable.bookingDate,
          amountCents: transactionsTable.amountCents,
          rawLabel: transactionsTable.rawLabel,
          merchant: transactionsTable.merchant,
          kind: transactionsTable.kind,
          categoryId: transactionsTable.categoryId,
          prepaidItemId: transactionsTable.prepaidItemId,
          expectedRecurringItemId: transactionsTable.expectedRecurringItemId,
          seriesItemId: transactionsTable.seriesItemId,
        })
        .from(transactionsTable)
        .where(eq(transactionsTable.id, dto.transactionId))
        .for('update')
      if (!transaction) throw new NotFoundException('Transaction not found')
      if (transaction.accountId === null) {
        throw new BadRequestException(
          'An expense paid by a contact is not a subscription',
        )
      }
      if (transaction.kind !== 'expense' || transaction.amountCents >= 0) {
        throw new BadRequestException('Only an expense can be followed')
      }
      if (transaction.prepaidItemId !== null) {
        throw new ConflictException(
          'This transaction pays a prepaid subscription',
        )
      }
      const accountId = transaction.accountId
      // An expected charge, or a row joined by hand (#938), is its item's.
      const ownItemId =
        transaction.expectedRecurringItemId ?? transaction.seriesItemId
      const [expected] = ownItemId
        ? await tx
            .select({ merchantKey: recurringItemsTable.merchantKey })
            .from(recurringItemsTable)
            .where(eq(recurringItemsTable.id, ownItemId))
        : []
      const merchantKey = (
        expected?.merchantKey ??
        seriesMerchantKey(transaction.rawLabel, transaction.amountCents) ??
        ''
      ).slice(0, 255)
      if (!merchantKey) {
        throw new BadRequestException('No merchant found in this label')
      }
      const [existing] = await tx
        .select()
        .from(recurringItemsTable)
        .where(
          and(
            eq(recurringItemsTable.accountId, accountId),
            merchantKeyIs(merchantKey),
            eq(recurringItemsTable.direction, 'debit'),
          ),
        )
        .for('update')
      if (existing && existing.termMonths !== null) {
        throw new ConflictException(
          'This series is a prepaid subscription: change its term instead',
        )
      }
      const cadence = dto.cadence ?? 'monthly'
      const amountCents = -transaction.amountCents
      // From this charge when it is the latest one known.
      const seen =
        !existing || existing.lastSeenDate <= transaction.bookingDate
          ? {
              lastSeenDate: transaction.bookingDate,
              nextExpectedDate: nextExpectedDate(
                transaction.bookingDate,
                cadence,
              ),
            }
          : {}
      let id: string
      if (existing) {
        const [updated] = await tx
          .update(recurringItemsTable)
          .set(
            dto.cadence === null
              ? { status: 'dismissed', endedOn: null }
              : {
                  status: 'confirmed',
                  cadenceOverride:
                    existing.cadence === cadence ? null : cadence,
                  ...seen,
                },
          )
          .where(eq(recurringItemsTable.id, existing.id))
          .returning({ id: recurringItemsTable.id })
        id = updated.id
      } else {
        const normalized = normalizeLabel(
          transaction.rawLabel,
          transaction.amountCents,
        )
        const subscription =
          (await this.categorySlug(tx, transaction.categoryId)) ===
          SUBSCRIPTIONS_SLUG
        const [inserted] = await tx
          .insert(recurringItemsTable)
          .values({
            accountId,
            ...merchantKeyColumns(merchantKey),
            direction: 'debit',
            ...nameColumns(
              intermediaryName(
                transaction.merchant ?? normalized.merchant ?? merchantKey,
                merchantKey,
                amountCents,
              ).slice(0, 255),
            ),
            categoryId: transaction.categoryId,
            status: dto.cadence === null ? 'dismissed' : 'confirmed',
            isFixedCost: true,
            isSubscription: subscription,
            cadence,
            amountType: 'fixed',
            typicalAmountCents: amountCents,
            confidence: 1,
            lastSeenDate: transaction.bookingDate,
            nextExpectedDate: nextExpectedDate(
              transaction.bookingDate,
              cadence,
            ),
          })
          .returning({ id: recurringItemsTable.id })
        id = inserted.id
      }
      if (dto.cadence !== null) {
        await this.createExpectedCharges(today, tx)
        await applyRecurringShares(tx)
      }
      return { itemId: id, previousStatus: existing ? existing.status : null }
    })
    const [item] = await this.items(
      eq(recurringItemsTable.id, itemId),
      this.db,
      today,
    )
    return { item, previousStatus }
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
      const [account] = await tx
        .select({
          type: accountsTable.type,
          balanceOnly: accountsTable.balanceOnly,
          archivedAt: accountsTable.archivedAt,
        })
        .from(accountsTable)
        .where(eq(accountsTable.id, dto.accountId))
      if (!account) throw new NotFoundException('Account not found')
      if (
        !(BANK_ACCOUNT_TYPES as readonly string[]).includes(account.type) ||
        account.balanceOnly ||
        account.archivedAt !== null
      ) {
        throw new BadRequestException(
          'A subscription is charged to an open bank account',
        )
      }
      if (dto.categoryId) {
        const [category] = await tx
          .select({ id: categoriesTable.id })
          .from(categoriesTable)
          .where(eq(categoriesTable.id, dto.categoryId))
        if (!category) {
          throw new BadRequestException(
            'categoryId does not match any category',
          )
        }
      }
      const merchantKey = (
        seriesMerchantKey(dto.name, -dto.amountCents) ?? dto.name.toUpperCase()
      ).slice(0, 255)
      const [existing] = await tx
        .select({ id: recurringItemsTable.id })
        .from(recurringItemsTable)
        .where(
          and(
            eq(recurringItemsTable.accountId, dto.accountId),
            merchantKeyIs(merchantKey),
            eq(recurringItemsTable.direction, 'debit'),
          ),
        )
      if (existing) {
        throw new ConflictException(
          'This account already follows this subscription: change its plan instead',
        )
      }
      const [inserted] = await tx
        .insert(recurringItemsTable)
        .values({
          accountId: dto.accountId,
          ...merchantKeyColumns(merchantKey),
          direction: 'debit',
          ...nameColumns(dto.name),
          categoryId: dto.categoryId ?? null,
          status: 'confirmed',
          isFixedCost: true,
          // Added from « Abonnements »: shown there unless said otherwise.
          isSubscription: dto.isSubscription ?? true,
          cadence: dto.cadence,
          amountType: 'fixed',
          typicalAmountCents: dto.amountCents,
          amountCents: dto.amountCents,
          confidence: 1,
          lastSeenDate: plan.startsOn,
          nextExpectedDate: plan.startsOn,
          startsOn: plan.startsOn,
          creditCents: plan.creditCents,
          awaitingBankRow: true,
        })
        .returning({ id: recurringItemsTable.id })
      await this.createExpectedCharges(today, tx)
      await applyRecurringShares(tx)
      return inserted.id
    })
    const [item] = await this.items(
      eq(recurringItemsTable.id, id),
      this.db,
      today,
    )
    return item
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
      const [item] = await tx
        .select()
        .from(recurringItemsTable)
        .where(eq(recurringItemsTable.id, id))
        .for('update')
      if (!item) throw new NotFoundException('Recurring item not found')
      if (item.direction !== 'debit') {
        throw new BadRequestException('Only a debit has a plan')
      }
      // An access token (MCP review_subscriptions, #930) changes the plan of
      // a live subscription only: reactivating one and ending a prepaid term
      // stay the owner's, in the app, as on PATCH.
      if (byToken && (item.endedOn !== null || item.termMonths !== null)) {
        throw new ForbiddenException(
          'Changing the plan of a cancelled or prepaid item needs a session',
        )
      }
      if (item.termMonths !== null) {
        await tx
          .update(transactionsTable)
          .set({ prepaidItemId: null })
          .where(eq(transactionsTable.prepaidItemId, id))
      }
      await tx
        .update(recurringItemsTable)
        .set({
          ...(dto.name !== undefined ? nameColumns(dto.name) : {}),
          status: 'confirmed',
          endedOn: null,
          termMonths: null,
          renewalKeptOn: null,
          cadenceOverride: dto.cadence === item.cadence ? null : dto.cadence,
          amountCents: dto.amountCents,
          startsOn: plan.startsOn,
          nextExpectedDate: plan.startsOn,
          creditCents: plan.creditCents,
        })
        .where(eq(recurringItemsTable.id, id))
      await this.createExpectedCharges(today, tx)
      await applyRecurringShares(tx)
    })
    const [item] = await this.items(
      eq(recurringItemsTable.id, id),
      this.db,
      today,
    )
    return item
  }

  /**
   * Expenses filed under « Abonnements » in the last
   * `UNFOLLOWED_WINDOW_DAYS` whose series has no item at all (#784): the
   * latest charge of each, newest first. A suggested item is already in
   * « nouveaux », a dismissed one was refused. Each comes with its full
   * label, its account, the charges of its own series and the followed
   * subscription it probably is (#938, `lookAlike`).
   */
  async unfollowed(
    today: string = parisToday(),
  ): Promise<UnfollowedExpenseDto[]> {
    const t = transactionsTable
    const [rows, items] = await Promise.all([
      this.db
        .select({
          id: t.id,
          accountId: sql<string>`${t.accountId}`,
          accountName: accountsTable.name,
          bookingDate: t.bookingDate,
          amountCents: t.amountCents,
          rawLabel: t.rawLabel,
          merchant: t.merchant,
          expectedRecurringItemId: t.expectedRecurringItemId,
          seriesItemId: t.seriesItemId,
        })
        .from(t)
        .innerJoin(categoriesTable, eq(categoriesTable.id, t.categoryId))
        .innerJoin(accountsTable, eq(accountsTable.id, t.accountId))
        .where(
          and(
            eq(categoriesTable.slug, SUBSCRIPTIONS_SLUG),
            eq(t.kind, 'expense'),
            lt(t.amountCents, 0),
            isNotNull(t.accountId),
            isNull(t.prepaidItemId),
            eq(t.isOneOff, false),
            gt(t.bookingDate, addDays(today, -UNFOLLOWED_WINDOW_DAYS)),
          ),
        )
        .orderBy(sql`${t.bookingDate} desc`, sql`${t.id} desc`),
      this.db
        .select({
          accountId: recurringItemsTable.accountId,
          merchantKey: recurringItemsTable.merchantKey,
        })
        .from(recurringItemsTable)
        .where(eq(recurringItemsTable.direction, 'debit')),
    ])
    const known = new Set(
      items.map((i) => seriesKey(i.accountId, i.merchantKey, 'debit')),
    )
    const found = new Map<
      string,
      Omit<UnfollowedExpenseDto, 'looksLike' | 'occurrences'>
    >()
    for (const row of rows) {
      // An expected charge, or a row joined by hand (#938), has its item.
      if (row.expectedRecurringItemId !== null) continue
      if (row.seriesItemId !== null) continue
      const merchantKey = seriesMerchantKey(row.rawLabel, row.amountCents)
      if (!merchantKey) continue
      const key = seriesKey(row.accountId, merchantKey, 'debit')
      if (known.has(key)) continue
      if (found.has(key)) continue
      const amountCents = -row.amountCents
      found.set(key, {
        transactionId: row.id,
        name: intermediaryName(
          row.merchant ??
            normalizeLabel(row.rawLabel, row.amountCents).merchant ??
            merchantKey,
          merchantKey,
          amountCents,
        ),
        amountCents,
        bookingDate: row.bookingDate,
        rawLabel: row.rawLabel,
        accountId: row.accountId,
        accountName: row.accountName,
      })
    }
    if (found.size === 0) return []
    const accountIds = [...new Set([...found.values()].map((e) => e.accountId))]
    const [transactions, followed] = await Promise.all([
      seriesTransactions(
        this.db,
        and(
          inArray(t.accountId, accountIds),
          isNull(t.prepaidItemId),
          isNull(t.seriesItemId),
          isNull(t.expectedRecurringItemId),
        ),
      ),
      this.items(
        and(
          inArray(recurringItemsTable.accountId, accountIds),
          eq(recurringItemsTable.status, 'confirmed'),
          eq(recurringItemsTable.direction, 'debit'),
          isNull(recurringItemsTable.termMonths),
        ),
        this.db,
        today,
      ),
    ])
    const groups = groupTransactions(transactions)
    return [...found.entries()].map(([key, expense]) => ({
      ...expense,
      looksLike: lookAlike(expense, followed),
      occurrences: (groups.get(key)?.occurrences ?? [])
        .slice(-RECURRING_OCCURRENCES_SHOWN)
        .reverse()
        .map((o) => ({
          transactionId: o.transactionId,
          date: o.date,
          amountCents: o.amountCents,
        })),
    }))
  }

  /**
   * Joins bank rows whose label lost its merchant to a subscription's
   * series (#938, « C'est Musicly »): each counts as one of its charges from
   * then on. Each row is an expense of the item's own account, not prepaid,
   * not already in a series by hand; an expected charge of the item (« Prévu
   * ») at most `MANUAL_MATCH_TOLERANCE_DAYS` from a row is replaced by it,
   * as an import would have (what is owed, its envelope, its split when the
   * amount is the same move to the bank row). Session only.
   */
  async attachCharges(
    id: string,
    dto: AttachChargesDto,
    today: string = parisToday(),
  ): Promise<AttachChargesResultDto> {
    const t = transactionsTable
    const absorbed = await this.db.transaction(async (tx) => {
      const item = await this.followedItem(tx, id)
      const rows = await tx
        .select({
          id: t.id,
          accountId: t.accountId,
          bookingDate: t.bookingDate,
          amountCents: t.amountCents,
          kind: t.kind,
          manual: t.manual,
          prepaidItemId: t.prepaidItemId,
          seriesItemId: t.seriesItemId,
        })
        .from(t)
        .where(inArray(t.id, dto.transactionIds))
        .for('update')
      if (rows.length !== new Set(dto.transactionIds).size) {
        throw new NotFoundException('Transaction not found')
      }
      for (const row of rows) {
        if (
          row.accountId !== item.accountId ||
          row.kind !== 'expense' ||
          row.amountCents >= 0 ||
          row.manual
        ) {
          throw new BadRequestException(
            'Only a bank expense of the subscription’s account joins its series',
          )
        }
        if (row.prepaidItemId !== null || row.seriesItemId !== null) {
          throw new ConflictException('This charge already has a subscription')
        }
      }
      await tx
        .update(t)
        .set({ seriesItemId: id })
        .where(inArray(t.id, dto.transactionIds))
      const expected = await tx
        .select({
          id: t.id,
          on: t.expectedOn,
          amountCents: t.amountCents,
        })
        .from(t)
        .where(eq(t.expectedRecurringItemId, id))
        .orderBy(asc(t.expectedOn))
      const replaced: SeriesChargeDto[] = []
      const used = new Set<string>()
      for (const row of [...rows].sort((a, b) =>
        a.bookingDate.localeCompare(b.bookingDate),
      )) {
        const charge = expected
          .filter(
            (e) =>
              !used.has(e.id) &&
              absoluteDaysBetween(e.on!, row.bookingDate) <=
                MANUAL_MATCH_TOLERANCE_DAYS,
          )
          .sort(
            (a, b) =>
              absoluteDaysBetween(a.on!, row.bookingDate) -
              absoluteDaysBetween(b.on!, row.bookingDate),
          )[0]
        if (!charge) continue
        used.add(charge.id)
        await moveManualOnto(tx, charge, row)
        replaced.push({ on: charge.on!, amountCents: -charge.amountCents })
      }
      return replaced
    })
    const [item] = await this.items(
      eq(recurringItemsTable.id, id),
      this.db,
      today,
    )
    return { item, absorbed }
  }

  /**
   * Undoes `attachCharges`: the rows leave the series, and the expected
   * charges they replaced (`restore`) are created again. Session only.
   */
  async detachCharges(
    id: string,
    dto: DetachChargesDto,
    today: string = parisToday(),
  ): Promise<RecurringItemDto> {
    const t = transactionsTable
    await this.db.transaction(async (tx) => {
      const item = await this.followedItem(tx, id)
      const detached = await tx
        .update(t)
        .set({ seriesItemId: null })
        .where(and(inArray(t.id, dto.transactionIds), eq(t.seriesItemId, id)))
        .returning({ id: t.id })
      if (detached.length !== new Set(dto.transactionIds).size) {
        throw new NotFoundException('Charge not in this series')
      }
      if (dto.restore.length === 0) return
      const [copy] = await tx
        .select({ name: recurringItemsTable.name })
        .from(recurringItemsTable)
        .where(eq(recurringItemsTable.id, id))
      await tx
        .insert(t)
        .values(
          dto.restore.map((charge) => ({
            accountId: item.accountId,
            bookingDate: charge.on,
            amountCents: -charge.amountCents,
            rawLabel: copy.name,
            merchant: copy.name,
            kind: 'expense' as const,
            categoryId: item.categoryId,
            needsReview: item.categoryId === null,
            manual: true,
            dedupeHash: manualDedupeHash(),
            expectedRecurringItemId: id,
            expectedOn: charge.on,
          })),
        )
        .onConflictDoNothing()
    })
    const [item] = await this.items(
      eq(recurringItemsTable.id, id),
      this.db,
      today,
    )
    return item
  }

  /** A confirmed, not prepaid debit item, locked; 404 / 400 otherwise. */
  private async followedItem(executor: Executor, id: string) {
    const [item] = await executor
      .select({
        accountId: recurringItemsTable.accountId,
        categoryId: recurringItemsTable.categoryId,
        status: recurringItemsTable.status,
        direction: recurringItemsTable.direction,
        termMonths: recurringItemsTable.termMonths,
      })
      .from(recurringItemsTable)
      .where(eq(recurringItemsTable.id, id))
      .for('update')
    if (!item) throw new NotFoundException('Recurring item not found')
    if (
      item.status !== 'confirmed' ||
      item.direction !== 'debit' ||
      item.termMonths !== null
    ) {
      throw new BadRequestException(
        'Only a followed subscription charged each period takes charges',
      )
    }
    return item
  }

  /**
   * Removes an item, the undo of what created it: a prepaid declaration (its
   * payments are unlinked), or a follow by hand (#938, « Suivre » /
   * « Pas un abonnement » on Abonnements: its expected charges go with it).
   * An item the owner has since shared, noted or given a credit or a
   * cancellation proof is kept (409), and so is one whose expected charges
   * carry what is owed, an envelope movement or a note.
   */
  async remove(id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [item] = await tx
        .select({
          termMonths: recurringItemsTable.termMonths,
          shareContactId: recurringItemsTable.shareContactId,
          notes: recurringItemsTable.notes,
          creditCents: recurringItemsTable.creditCents,
          cancellationProofId: itemColumns.cancellationProofId,
        })
        .from(recurringItemsTable)
        .where(eq(recurringItemsTable.id, id))
        .for('update')
      if (!item) throw new NotFoundException('Recurring item not found')
      if (item.termMonths === null) {
        if (
          item.shareContactId !== null ||
          item.notes !== null ||
          item.creditCents !== null ||
          item.cancellationProofId !== null
        ) {
          throw new ConflictException('This subscription was changed since')
        }
        const t = transactionsTable
        const charges = await tx
          .select({ id: t.id, note: t.note })
          .from(t)
          .where(eq(t.expectedRecurringItemId, id))
        if (charges.length > 0) {
          const ids = charges.map((c) => c.id)
          const [owed] = await tx
            .select({ id: receivablesTable.id })
            .from(receivablesTable)
            .where(inArray(receivablesTable.transactionId, ids))
            .limit(1)
          const [moved] = await tx
            .select({ id: envelopeMovementsTable.id })
            .from(envelopeMovementsTable)
            .where(inArray(envelopeMovementsTable.transactionId, ids))
            .limit(1)
          if (owed || moved || charges.some((c) => c.note)) {
            throw new ConflictException('Its expected charges were changed')
          }
          await tx.delete(t).where(inArray(t.id, ids))
        }
      }
      // `prepaid_item_id` and `series_item_id` are set null by their keys.
      await tx
        .delete(recurringItemsTable)
        .where(eq(recurringItemsTable.id, id))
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
        await this.prepaidFromCadence(tx, item, today)
      }
      // A charge due today of a newly confirmed item (#661).
      if (confirmed.length > 0) await this.createExpectedCharges(today, tx)
      return { confirmedCount: confirmed.length }
    })
  }

  // --- Helpers --------------------------------------------------------------

  /**
   * Makes a confirmed debit series charged every quarter or every year a
   * prepaid item of term 3 / 12 (#439): its charges become its payments
   * (`transactions.prepaid_item_id`), so they count in their month but stay
   * out of averages and budget suggestions, and its renewal is reminded.
   * Nothing for another cadence, a credit or an item already prepaid.
   */
  private async prepaidFromCadence(
    executor: Executor,
    item: SelectRecurringItem,
    today: string,
  ): Promise<void> {
    if (item.direction !== 'debit' || item.termMonths !== null) return
    const termMonths = cadenceTermMonths(item.cadenceOverride ?? item.cadence)
    if (termMonths === null) return
    await executor
      .update(recurringItemsTable)
      // A prepaid item's price is its payment (#767).
      .set({
        termMonths,
        renewalKeptOn: null,
        amountCents: null,
        startsOn: null,
        creditCents: null,
      })
      .where(eq(recurringItemsTable.id, item.id))
    await this.linkSeries(executor, item, today)
    await this.attachRenewals(executor, { ...item, termMonths })
  }

  /** The slug of a category, null without one. */
  private async categorySlug(
    executor: Executor,
    categoryId: string | null,
  ): Promise<string | null> {
    if (categoryId === null) return null
    const [category] = await executor
      .select({ slug: categoriesTable.slug })
      .from(categoriesTable)
      .where(eq(categoriesTable.id, categoryId))
    return category?.slug ?? null
  }

  /** Whether a prepaid item has a payment linked. */
  private async hasPayment(executor: Executor, id: string): Promise<boolean> {
    const [linked] = await executor
      .select({ id: transactionsTable.id })
      .from(transactionsTable)
      .where(eq(transactionsTable.prepaidItemId, id))
      .limit(1)
    return linked !== undefined
  }

  /**
   * Links the expenses of an item's series (the run its cadence fits, not
   * linked to another item) as its prepaid payments (#439).
   */
  private async linkSeries(
    executor: Executor,
    item: Pick<
      SelectRecurringItem,
      | 'id'
      | 'accountId'
      | 'merchantKey'
      | 'direction'
      | 'cadence'
      | 'cadenceOverride'
    >,
    today: string,
  ): Promise<void> {
    const transactions = await seriesTransactions(
      executor,
      and(
        eq(transactionsTable.accountId, item.accountId),
        isNull(transactionsTable.prepaidItemId),
      ),
    )
    const group = groupTransactions(transactions).get(
      seriesKey(item.accountId, item.merchantKey, item.direction),
    )
    if (!group?.occurrences.length) return
    const stats = describeSeries(
      group.occurrences,
      item.cadenceOverride ?? item.cadence,
      accountHorizons(transactions, today).get(item.accountId) ?? today,
    )
    await executor
      .update(transactionsTable)
      .set({ prepaidItemId: item.id })
      .where(
        and(
          inArray(
            transactionsTable.id,
            stats.occurrences.map((o) => o.transactionId),
          ),
          eq(transactionsTable.kind, 'expense'),
          isNull(transactionsTable.prepaidItemId),
        ),
      )
  }

  /**
   * Links to a prepaid item the charges of its merchant that renew it
   * (`matchRenewals`: the closest to each renewal date, within the window),
   * then stores its stats snapshot from its payments.
   */
  private async attachRenewals(
    executor: Executor,
    item: Pick<
      SelectRecurringItem,
      'id' | 'accountId' | 'merchantKey' | 'termMonths'
    >,
  ): Promise<void> {
    if (item.termMonths === null) return
    const payments = await executor
      .select({
        date: transactionsTable.bookingDate,
        amountCents: transactionsTable.amountCents,
      })
      .from(transactionsTable)
      .where(eq(transactionsTable.prepaidItemId, item.id))
      .orderBy(asc(transactionsTable.bookingDate), asc(transactionsTable.id))
    const latest = payments.at(-1)
    if (!latest) return
    const rows = await executor
      .select({
        id: transactionsTable.id,
        date: transactionsTable.bookingDate,
        amountCents: transactionsTable.amountCents,
        rawLabel: transactionsTable.rawLabel,
      })
      .from(transactionsTable)
      .where(
        and(
          eq(transactionsTable.accountId, item.accountId),
          isNull(transactionsTable.prepaidItemId),
          eq(transactionsTable.kind, 'expense'),
          lt(transactionsTable.amountCents, 0),
          gt(transactionsTable.bookingDate, latest.date),
        ),
      )
    const candidates = rows.filter(
      (row) =>
        seriesMerchantKey(row.rawLabel, row.amountCents) === item.merchantKey,
    )
    const renewals = matchRenewals(latest.date, item.termMonths, candidates)
    if (renewals.length > 0) {
      await executor
        .update(transactionsTable)
        .set({ prepaidItemId: item.id })
        .where(
          inArray(
            transactionsTable.id,
            renewals.map((r) => r.id),
          ),
        )
    }
    const last = renewals.length
      ? candidates.find((c) => c.id === renewals.at(-1)!.id)!
      : latest
    await executor
      .update(recurringItemsTable)
      .set({
        amountType: 'fixed',
        typicalAmountCents: -last.amountCents,
        confidence: 1,
        lastSeenDate: last.date,
        nextExpectedDate: renewalDate(last.date, item.termMonths),
      })
      .where(eq(recurringItemsTable.id, item.id))
  }

  /**
   * Makes the latest debit of an item's series its prepaid payment, when
   * the term is set on an item without one. 400 when it has no debit.
   */
  private async linkLatestDebit(
    executor: Executor,
    item: SelectRecurringItem,
  ): Promise<void> {
    const [linked] = await executor
      .select({ id: transactionsTable.id })
      .from(transactionsTable)
      .where(eq(transactionsTable.prepaidItemId, item.id))
      .limit(1)
    if (linked) return
    const transactions = await seriesTransactions(
      executor,
      and(
        eq(transactionsTable.accountId, item.accountId),
        isNull(transactionsTable.prepaidItemId),
      ),
    )
    const group = groupTransactions(transactions).get(
      seriesKey(item.accountId, item.merchantKey, item.direction),
    )
    const latest = group?.occurrences.at(-1)
    if (!latest) {
      throw new BadRequestException('No payment found for this item')
    }
    await executor
      .update(transactionsTable)
      .set({ prepaidItemId: item.id })
      .where(eq(transactionsTable.id, latest.transactionId))
  }

  /** The renewal date of a prepaid item, from its latest payment. */
  private async currentRenewal(
    executor: Executor,
    id: string,
    termMonths: number,
  ): Promise<string | null> {
    const [{ last }] = await executor
      .select({
        last: sql<string | null>`max(${transactionsTable.bookingDate})`,
      })
      .from(transactionsTable)
      .where(eq(transactionsTable.prepaidItemId, id))
    return last === null ? null : renewalDate(last, termMonths)
  }

  /** Payments of the prepaid items among `itemIds`, oldest first. */
  private async prepaidPayments(
    executor: Executor,
    itemIds: readonly string[],
  ): Promise<Map<string, PrepaidPayment[]>> {
    const payments = new Map<string, PrepaidPayment[]>()
    if (itemIds.length === 0) return payments
    const rows = await executor
      .select({
        itemId: transactionsTable.prepaidItemId,
        transactionId: transactionsTable.id,
        date: transactionsTable.bookingDate,
        amountCents: transactionsTable.amountCents,
      })
      .from(transactionsTable)
      .where(
        and(
          isNotNull(transactionsTable.prepaidItemId),
          inArray(transactionsTable.prepaidItemId, [...itemIds]),
        ),
      )
      .orderBy(asc(transactionsTable.bookingDate), asc(transactionsTable.id))
    for (const row of rows) {
      const list = payments.get(row.itemId!) ?? []
      list.push({
        transactionId: row.transactionId,
        date: row.date,
        amountCents: Math.abs(row.amountCents),
      })
      payments.set(row.itemId!, list)
    }
    return payments
  }

  private async items(
    where: SQL | undefined,
    executor: Executor = this.db,
    today: string = parisToday(),
  ): Promise<RecurringItemDto[]> {
    const rows = await executor
      .select(itemColumns)
      .from(recurringItemsTable)
      .innerJoin(
        accountsTable,
        eq(accountsTable.id, recurringItemsTable.accountId),
      )
      .leftJoin(
        categoriesTable,
        eq(categoriesTable.id, recurringItemsTable.categoryId),
      )
      .leftJoin(
        contactsTable,
        eq(contactsTable.id, recurringItemsTable.shareContactId),
      )
      .where(where)
    if (rows.length === 0) return []
    // Names are under the user's key (#839): sorted here, not in SQL.
    rows.sort((a, b) => byName(a.item, b.item))

    const accountIds = [...new Set(rows.map((row) => row.item.accountId))]
    const transactions: RecurringTransaction[] = await seriesTransactions(
      executor,
      inArray(transactionsTable.accountId, accountIds),
    )
    const groups = groupTransactions(transactions)
    const horizons = accountHorizons(transactions, today)
    const payments = await this.prepaidPayments(
      executor,
      rows
        .filter((row) => row.item.termMonths !== null)
        .map((row) => row.item.id),
    )
    return rows.map((row) =>
      this.withShare(
        row,
        this.toDto(
          row,
          payments.get(row.item.id) ?? [],
          groups.get(
            seriesKey(
              row.item.accountId,
              row.item.merchantKey,
              row.item.direction,
            ),
          ),
          horizons.get(row.item.accountId) ?? today,
          today,
        ),
      ),
    )
  }

  /**
   * Items as their last detection left them, without reading a label, a
   * note or a name under the user's key (#749): for a job, which runs
   * without the key. Enough to create expected charges (the next date, the
   * amount, the account, the name and the category), not to show them.
   */
  private async storedItems(
    where: SQL | undefined,
    executor: Executor,
    today: string,
  ): Promise<BaseItemDto[]> {
    /* eslint-disable @typescript-eslint/no-unused-vars */
    const { notes, name, merchantKey, ...columns } =
      getTableColumns(recurringItemsTable)
    /* eslint-enable @typescript-eslint/no-unused-vars */
    const rows = await executor
      .select({ item: columns, accountName: accountsTable.name })
      .from(recurringItemsTable)
      .innerJoin(
        accountsTable,
        eq(accountsTable.id, recurringItemsTable.accountId),
      )
      .where(where)
    return rows.map((row) =>
      this.toDto(
        {
          // Under the user's key (#839): the expected charges take the
          // copies of the name instead.
          item: { ...row.item, notes: null, name: '', merchantKey: '' },
          accountName: row.accountName,
          shareContactName: null,
          categorySlug: null,
          categoryName: null,
          categoryColor: null,
          categoryIcon: null,
          cancellationProofId: null,
        },
        [],
        undefined,
        today,
        today,
      ),
    )
  }

  /**
   * The share of an item shared with a contact (#359) and the owner's part
   * of its cost: each charge minus their share, spread like the charge.
   */
  private withShare(
    row: ItemRow,
    dto: Omit<
      RecurringItemDto,
      'share' | 'ownMonthlyEquivalentCents' | 'ownYearlyCostCents'
    >,
  ): RecurringItemDto {
    const { item } = row
    if (item.shareContactId === null || item.shareFrom === null) {
      return {
        ...dto,
        share: null,
        ownMonthlyEquivalentCents: dto.monthlyEquivalentCents,
        ownYearlyCostCents: dto.yearlyCostCents,
      }
    }
    const own =
      dto.typicalAmountCents -
      recurringShareOf(dto.typicalAmountCents, {
        bps: item.shareBps,
        amountCents: item.shareAmountCents,
      })
    return {
      ...dto,
      share: {
        contactId: item.shareContactId,
        contactName: row.shareContactName ?? '',
        bps: item.shareBps,
        amountCents: item.shareAmountCents,
        from: item.shareFrom,
      },
      ownMonthlyEquivalentCents:
        item.termMonths !== null
          ? prepaidMonthlyCents(own, item.termMonths)
          : monthlyEquivalentCents(own, dto.cadence),
      ownYearlyCostCents:
        item.termMonths !== null
          ? prepaidYearlyCents(own, item.termMonths)
          : yearlyCostCents(own, dto.cadence),
    }
  }

  private toDto(
    row: ItemRow,
    payments: readonly PrepaidPayment[],
    group: TransactionGroup | undefined,
    asOf: string,
    today: string,
  ): BaseItemDto {
    const { item } = row
    if (item.termMonths !== null) {
      return this.toPrepaidDto(row, item.termMonths, payments, asOf, today)
    }
    const cadence = item.cadenceOverride ?? item.cadence
    const stats: SeriesStats | null = group?.occurrences.length
      ? describeSeries(group.occurrences, cadence, asOf)
      : null
    const detectedAmountCents =
      stats?.typicalAmountCents ?? item.typicalAmountCents
    // The owner's amount, when set, stands for the detected one (#767).
    const typicalAmountCents = item.amountCents ?? detectedAmountCents
    const lastSeenDate = stats?.lastDate ?? item.lastSeenDate
    const yearly = yearlyCostCents(typicalAmountCents, cadence)
    const { endedOn } = item
    // A plan whose first charge is still to come (#914): added by hand, or
    // changed from a day. Its next charge is that day.
    const pending = planPending(item.startsOn, cadence, lastSeenDate)
    return {
      id: item.id,
      accountId: item.accountId,
      accountName: row.accountName,
      merchantKey: item.merchantKey,
      searchText:
        mostFrequent(stats?.occurrences.map((o) => o.merchant) ?? []) ??
        item.merchantKey,
      name: item.name,
      direction: item.direction,
      status: item.status,
      categoryId: item.categoryId,
      categorySlug: row.categorySlug,
      categoryName: row.categoryName,
      categoryColor: row.categoryColor,
      categoryIcon: row.categoryIcon,
      isFixedCost: item.isFixedCost,
      isSubscription: item.isSubscription,
      cadence,
      detectedCadence: item.cadence,
      cadenceOverridden: item.cadenceOverride !== null,
      amountType:
        item.amountCents !== null
          ? 'fixed'
          : (stats?.amountType ?? item.amountType),
      typicalAmountCents,
      amountOverrideCents: item.amountCents,
      detectedAmountCents,
      latestAmountCents: stats?.latestAmountCents ?? typicalAmountCents,
      minAmountCents: stats?.minAmountCents ?? typicalAmountCents,
      maxAmountCents: stats?.maxAmountCents ?? typicalAmountCents,
      yearlyCostCents: yearly,
      monthlyEquivalentCents: monthlyEquivalentCents(
        typicalAmountCents,
        cadence,
      ),
      previousAmountCents: stats?.previousAmountCents ?? null,
      priceChangeCents: stats?.priceChangeCents ?? null,
      priceChangedOn: stats?.priceChangedOn ?? null,
      confidence: stats?.confidence ?? item.confidence,
      active:
        pending ||
        (stats?.active ??
          daysBetween(lastSeenDate, asOf) <=
            STALE_PERIODS * CADENCE_SPECS[cadence].days),
      firstSeenDate: stats?.firstDate ?? lastSeenDate,
      lastSeenDate,
      nextExpectedDate: pending
        ? item.startsOn
        : (stats?.nextExpectedDate ?? item.nextExpectedDate),
      occurrenceCount: stats?.occurrences.length ?? 0,
      occurrences: (stats?.occurrences ?? [])
        .slice(-RECURRING_OCCURRENCES_SHOWN)
        .reverse()
        .map((o) => ({
          transactionId: o.transactionId,
          date: o.date,
          amountCents: o.amountCents,
        })),
      amountRuns: amountRuns(stats?.occurrences ?? []),
      notes: item.notes,
      endedOn,
      ended: endedOn !== null && endedOn <= today,
      chargedAfterEnd:
        endedOn === null ? null : chargedAfterEnd(endedOn, stats, lastSeenDate),
      cancellationProofId: row.cancellationProofId,
      createsExpected: item.createsExpected,
      startsOn: item.startsOn,
      creditCents: item.creditCents,
      awaitingBankRow: item.awaitingBankRow,
      termMonths: null,
      renewalDate: null,
      renewalReminder: false,
    }
  }

  /**
   * A prepaid item (#314) from its payments: the latest one is the price,
   * spread over the term for the monthly and yearly costs, and the renewal
   * is its date + the term. Without payments (all deleted), the stored
   * snapshot stands for them.
   */
  private toPrepaidDto(
    row: ItemRow,
    termMonths: number,
    payments: readonly PrepaidPayment[],
    asOf: string,
    today: string,
  ): BaseItemDto {
    const { item } = row
    const latest = payments.at(-1)
    const amountCents = latest?.amountCents ?? item.typicalAmountCents
    const lastSeenDate = latest?.date ?? item.lastSeenDate
    const renewalOn = renewalDate(lastSeenDate, termMonths)
    const amounts = payments.map((p) => p.amountCents)
    const previous = payments.at(-2)
    const priceChangeCents =
      previous && previous.amountCents !== amountCents
        ? amountCents - previous.amountCents
        : null
    const { endedOn } = item
    return {
      id: item.id,
      accountId: item.accountId,
      accountName: row.accountName,
      merchantKey: item.merchantKey,
      searchText: item.merchantKey,
      name: item.name,
      direction: item.direction,
      status: item.status,
      categoryId: item.categoryId,
      categorySlug: row.categorySlug,
      categoryName: row.categoryName,
      categoryColor: row.categoryColor,
      categoryIcon: row.categoryIcon,
      isFixedCost: item.isFixedCost,
      isSubscription: item.isSubscription,
      cadence: item.cadenceOverride ?? item.cadence,
      detectedCadence: item.cadence,
      cadenceOverridden: item.cadenceOverride !== null,
      amountType: 'fixed',
      typicalAmountCents: amountCents,
      amountOverrideCents: null,
      detectedAmountCents: amountCents,
      latestAmountCents: amountCents,
      minAmountCents: amounts.length ? Math.min(...amounts) : amountCents,
      maxAmountCents: amounts.length ? Math.max(...amounts) : amountCents,
      yearlyCostCents: prepaidYearlyCents(amountCents, termMonths),
      monthlyEquivalentCents: prepaidMonthlyCents(amountCents, termMonths),
      previousAmountCents:
        priceChangeCents === null ? null : previous!.amountCents,
      priceChangeCents,
      priceChangedOn: priceChangeCents === null ? null : lastSeenDate,
      confidence: 1,
      active: prepaidActive(renewalOn, asOf),
      firstSeenDate: payments[0]?.date ?? lastSeenDate,
      lastSeenDate,
      nextExpectedDate: renewalOn,
      occurrenceCount: payments.length,
      occurrences: payments
        .slice(-RECURRING_OCCURRENCES_SHOWN)
        .reverse()
        .map(({ transactionId, date, amountCents }) => ({
          transactionId,
          date,
          amountCents,
        })),
      amountRuns: amountRuns(payments),
      notes: item.notes,
      endedOn,
      ended: endedOn !== null && endedOn <= today,
      chargedAfterEnd:
        endedOn === null
          ? null
          : chargedAfterEnd(endedOn, { occurrences: payments }, lastSeenDate),
      cancellationProofId: row.cancellationProofId,
      createsExpected: item.createsExpected,
      startsOn: null,
      creditCents: null,
      awaitingBankRow: false,
      termMonths,
      renewalDate: renewalOn,
      renewalReminder:
        item.status === 'confirmed' &&
        renewalReminderDue({
          renewalOn,
          endedOn,
          renewalKeptOn: item.renewalKeptOn,
          today,
        }),
    }
  }
}

/**
 * Latest occurrence booked on or after the cancellation date `endedOn` (a
 * cancellation the provider did not apply), else null. Without the series'
 * transactions, the stored last seen date stands for them.
 */
export function chargedAfterEnd(
  endedOn: string,
  stats: { occurrences: readonly { date: string }[] } | null,
  lastSeenDate: string,
): string | null {
  const dates = stats
    ? stats.occurrences.map((occurrence) => occurrence.date)
    : [lastSeenDate]
  let latest: string | null = null
  for (const date of dates) {
    if (date >= endedOn && (latest === null || date > latest)) latest = date
  }
  return latest
}

/**
 * Consecutive occurrences of the same amount, newest first, at most
 * `RECURRING_AMOUNT_RUNS_SHOWN` (#279): the price history of a fixed series
 * in a few lines instead of one per charge. `occurrences` are oldest first.
 */
export function amountRuns(
  occurrences: readonly { date: string; amountCents: number }[],
): RecurringAmountRunDto[] {
  const runs: RecurringAmountRunDto[] = []
  for (const { date, amountCents } of occurrences) {
    const last = runs.at(-1)
    if (last && last.amountCents === amountCents) {
      last.to = date
      last.count++
    } else {
      runs.push({ amountCents, from: date, to: date, count: 1 })
    }
  }
  return runs.reverse().slice(0, RECURRING_AMOUNT_RUNS_SHOWN)
}

/** Days back a plan's first charge may be (#914): a plan change dated back. */
export const PLAN_START_MAX_DAYS_BACK = 366
/** Days ahead a plan's first charge may be (#914). */
export const PLAN_START_MAX_DAYS_AHEAD = 366

/**
 * A plan's first charge (#914): at most `PLAN_START_MAX_DAYS_BACK` back
 * and `PLAN_START_MAX_DAYS_AHEAD` ahead (400 otherwise). One older than
 * `EXPECTED_CATCH_UP_DAYS` is on the statement already: the credit those
 * charges used is taken off and the first charge to come is kept
 * (`settlePastCharges`).
 */
function planStart(
  dto: {
    startsOn: string
    cadence: RecurringCadence
    amountCents: number
    creditCents?: number | null
  },
  today: string,
): { startsOn: string; creditCents: number | null } {
  if (
    dto.startsOn < addDays(today, -PLAN_START_MAX_DAYS_BACK) ||
    dto.startsOn > addDays(today, PLAN_START_MAX_DAYS_AHEAD)
  ) {
    throw new BadRequestException('startsOn must be within a year of today')
  }
  const settled = settlePastCharges({
    startsOn: dto.startsOn,
    cadence: dto.cadence,
    amountCents: dto.amountCents,
    creditCents: dto.creditCents ?? 0,
    floor: addDays(today, -EXPECTED_CATCH_UP_DAYS),
  })
  return {
    startsOn: settled.startsOn,
    creditCents: settled.creditCents > 0 ? settled.creditCents : null,
  }
}
