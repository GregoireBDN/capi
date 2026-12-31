import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common'
import { and, eq, sql } from 'drizzle-orm'
import {
  recurringItemsTable,
  type SelectRecurringItem,
  transactionsTable,
} from '#/database/schema'
import type { RecurringStatus } from '#/database/schema/domain-enums'
import { normalizeLabel } from '#/common/labels/label'
import {
  intermediaryName,
  nextExpectedDate,
  seriesMerchantKey,
} from './detect.rules'
import type {
  DeclarePrepaidDto,
  FollowTransactionDto,
} from './dto/recurring.dto'
import { attachRenewals } from './prepaid-links'
import { renewalDate } from './prepaid'
import {
  merchantKeyColumns,
  merchantKeyIs,
  nameColumns,
} from './recurring-text'
import { keepSeriesRows } from './series-rows'
import type { Executor } from './series-transactions'

/**
 * An expense's series followed from the expense itself: declared prepaid
 * (#314) or followed by hand (#784). Never logs labels or amounts.
 */

/** The item an expense made, and its status before. */
export interface FollowedItem {
  itemId: string
  previousStatus: RecurringStatus | null
}

/** Its item: an expected charge's (#661), or a row's joined by hand (#938). */
const ownItem = sql<
  string | null
>`coalesce(${transactionsTable.expectedRecurringItemId}, ${transactionsTable.seriesItemId})`

/** The expense, locked; 404 when unknown, 400 when a contact paid it. */
async function lockedExpense(tx: Executor, transactionId: string) {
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
      // An expected charge, or a row joined by hand (#938), is its item's.
      ownItemId: ownItem,
    })
    .from(transactionsTable)
    .where(eq(transactionsTable.id, transactionId))
    .for('update')
  if (!transaction) throw new NotFoundException('Transaction not found')
  const { accountId } = transaction
  if (accountId === null) {
    throw new BadRequestException(
      'An expense paid by a contact is not a subscription',
    )
  }
  return { ...transaction, accountId }
}

type Expense = Awaited<ReturnType<typeof lockedExpense>>

/** The debit item of an account's merchant, locked. */
async function lockedSeriesItem(
  tx: Executor,
  accountId: string,
  merchantKey: string,
): Promise<SelectRecurringItem | undefined> {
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
  return existing
}

/** A series' merchant key, 400 when the label has none. */
function requireMerchantKey(key: string | null | undefined): string {
  const merchantKey = (key ?? '').slice(0, 255)
  if (!merchantKey) {
    throw new BadRequestException('No merchant found in this label')
  }
  return merchantKey
}

/** The prepaid item an expense creates (#314). */
async function newPrepaidItem(
  tx: Executor,
  expense: Expense,
  { dto, merchantKey }: { dto: DeclarePrepaidDto; merchantKey: string },
) {
  const normalized = normalizeLabel(expense.rawLabel, expense.amountCents)
  // Through an intermediary, named with its price like a followed one (#773).
  const name =
    dto.name ??
    intermediaryName(
      expense.merchant ?? normalized.merchant ?? merchantKey,
      merchantKey,
      -expense.amountCents,
    )
  const isFixedCost = dto.isFixedCost ?? true
  return {
    accountId: expense.accountId,
    ...merchantKeyColumns(merchantKey),
    direction: 'debit' as const,
    ...nameColumns(name.slice(0, 255)),
    categoryId: expense.categoryId,
    status: 'confirmed' as const,
    isFixedCost,
    // Declared as a plan by the owner: shown in « Abonnements » (#1772).
    isSubscription: isFixedCost,
    // Detection columns: the term is what counts for a prepaid item.
    cadence: 'yearly' as const,
    amountType: 'fixed' as const,
    typicalAmountCents: -expense.amountCents,
    confidence: 1,
    lastSeenDate: expense.bookingDate,
    nextExpectedDate: renewalDate(expense.bookingDate, dto.termMonths),
    termMonths: dto.termMonths,
  }
}

/** What an existing item takes when an expense declares it prepaid. */
function prepaidChanges(existing: SelectRecurringItem, dto: DeclarePrepaidDto) {
  return {
    status: 'confirmed' as const,
    termMonths: dto.termMonths,
    // A prepaid price is its payment (#767, #914).
    startsOn: null,
    creditCents: null,
    renewalKeptOn:
      existing.termMonths === dto.termMonths ? existing.renewalKeptOn : null,
    ...(dto.name !== undefined && nameColumns(dto.name)),
    ...(dto.isFixedCost !== undefined && {
      isFixedCost: dto.isFixedCost,
      ...(!dto.isFixedCost && { isSubscription: false }),
    }),
    // A prepaid item's price is its payment (#767).
    amountCents: null,
  }
}

/**
 * Declares an expense the upfront payment of a prepaid subscription, in
 * `tx` (`RecurringService.declarePrepaid`).
 */
export async function declarePrepaidIn(
  tx: Executor,
  dto: DeclarePrepaidDto,
): Promise<FollowedItem> {
  const expense = await lockedExpense(tx, dto.transactionId)
  if (expense.kind !== 'expense' || expense.amountCents >= 0) {
    throw new BadRequestException(
      'Only an expense can be a prepaid subscription',
    )
  }
  if (expense.prepaidItemId !== null) {
    throw new ConflictException(
      'This transaction already pays a prepaid subscription',
    )
  }
  // A payment intermediary's series is per amount (#773).
  const merchantKey = requireMerchantKey(
    seriesMerchantKey(expense.rawLabel, expense.amountCents),
  )
  const existing = await lockedSeriesItem(tx, expense.accountId, merchantKey)
  const [item] = existing
    ? await tx
        .update(recurringItemsTable)
        .set(prepaidChanges(existing, dto))
        .where(eq(recurringItemsTable.id, existing.id))
        .returning()
    : await tx
        .insert(recurringItemsTable)
        .values(await newPrepaidItem(tx, expense, { dto, merchantKey }))
        .returning()
  await tx
    .update(transactionsTable)
    .set({ prepaidItemId: item.id })
    .where(eq(transactionsTable.id, expense.id))
  await attachRenewals(tx, item)
  await keepSeriesRows(tx)
  return { itemId: item.id, previousStatus: existing ? existing.status : null }
}

/** The item an expense followed by hand creates (#784). */
async function newFollowedItem(
  tx: Executor,
  expense: Expense,
  { dto, merchantKey }: { dto: FollowTransactionDto; merchantKey: string },
) {
  const normalized = normalizeLabel(expense.rawLabel, expense.amountCents)
  const amountCents = -expense.amountCents
  const cadence = dto.cadence ?? 'monthly'
  const name = intermediaryName(
    expense.merchant ?? normalized.merchant ?? merchantKey,
    merchantKey,
    amountCents,
  )
  return {
    accountId: expense.accountId,
    ...merchantKeyColumns(merchantKey),
    direction: 'debit' as const,
    ...nameColumns(name.slice(0, 255)),
    categoryId: expense.categoryId,
    status:
      dto.cadence === null ? ('dismissed' as const) : ('confirmed' as const),
    isFixedCost: true,
    // Followed by hand as a subscription, whatever its category (#1772).
    isSubscription: true,
    cadence,
    amountType: 'fixed' as const,
    typicalAmountCents: amountCents,
    confidence: 1,
    lastSeenDate: expense.bookingDate,
    nextExpectedDate: nextExpectedDate(expense.bookingDate, cadence),
  }
}

/** What an existing item takes when an expense follows it by hand. */
function followChanges(
  existing: SelectRecurringItem,
  expense: Expense,
  dto: FollowTransactionDto,
) {
  if (dto.cadence === null) {
    return { status: 'dismissed' as const, endedOn: null }
  }
  const cadence = dto.cadence ?? 'monthly'
  // From this charge when it is the latest one known.
  const seen =
    existing.lastSeenDate <= expense.bookingDate
      ? {
          lastSeenDate: expense.bookingDate,
          nextExpectedDate: nextExpectedDate(expense.bookingDate, cadence),
        }
      : {}
  return {
    status: 'confirmed' as const,
    cadenceOverride: existing.cadence === cadence ? null : cadence,
    ...seen,
  }
}

/** The merchant key of the series an expense follows. */
async function followedMerchantKey(
  tx: Executor,
  expense: Expense,
): Promise<string> {
  const [expected] = expense.ownItemId
    ? await tx
        .select({ merchantKey: recurringItemsTable.merchantKey })
        .from(recurringItemsTable)
        .where(eq(recurringItemsTable.id, expense.ownItemId))
    : []
  return requireMerchantKey(
    expected?.merchantKey ??
      seriesMerchantKey(expense.rawLabel, expense.amountCents),
  )
}

/**
 * Follows an expense's series by hand, in `tx`
 * (`RecurringService.followTransaction`).
 */
export async function followSeriesIn(
  tx: Executor,
  dto: FollowTransactionDto,
): Promise<FollowedItem> {
  const expense = await lockedExpense(tx, dto.transactionId)
  if (expense.kind !== 'expense' || expense.amountCents >= 0) {
    throw new BadRequestException('Only an expense can be followed')
  }
  if (expense.prepaidItemId !== null) {
    throw new ConflictException('This transaction pays a prepaid subscription')
  }
  const merchantKey = await followedMerchantKey(tx, expense)
  const existing = await lockedSeriesItem(tx, expense.accountId, merchantKey)
  if (existing && existing.termMonths !== null) {
    throw new ConflictException(
      'This series is a prepaid subscription: change its term instead',
    )
  }
  const [{ id }] = existing
    ? await tx
        .update(recurringItemsTable)
        .set(followChanges(existing, expense, dto))
        .where(eq(recurringItemsTable.id, existing.id))
        .returning({ id: recurringItemsTable.id })
    : await tx
        .insert(recurringItemsTable)
        .values(await newFollowedItem(tx, expense, { dto, merchantKey }))
        .returning({ id: recurringItemsTable.id })
  // A series made by hand: its rows are kept for the jobs (#1376).
  await keepSeriesRows(tx)
  return { itemId: id, previousStatus: existing ? existing.status : null }
}
