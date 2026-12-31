import { reattach } from '#/database/reattach'
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { absoluteDaysBetween, dayOfMonth } from '#/common/calendar'
import {
  envelopeMovementsTable,
  receivablesTable,
  recurringItemsTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import { documentsTable } from '#/database/schema'
import { MANUAL_MATCH_TOLERANCE_DAYS } from '#/common/match-tolerance'
import { manualDedupeHash } from '#/transactions/manual-transactions.service'
import type { RecurringItemDto } from './dto/recurring.dto'
import type {
  AttachChargesDto,
  DetachChargesDto,
  SeriesChargeDto,
  UnfollowedLookAlikeDto,
} from './dto/series-charges.dto'
import type { Executor } from './series-transactions'

/**
 * How far from a subscription's usual day of the month a charge of its very
 * amount still looks like it (#938), in days.
 */
const LOOK_ALIKE_DAYS = 5

/** Days between two days of the month, across the month's end (31 → 2: 2). */
function dayDistance(a: number, b: number): number {
  const d = Math.abs(a - b)
  return Math.min(d, 31 - d)
}

/** A followed monthly debit of `accountId`, still running, not prepaid. */
function followedMonthly(item: RecurringItemDto, accountId: string) {
  return (
    item.accountId === accountId &&
    item.status === 'confirmed' &&
    item.direction === 'debit' &&
    item.termMonths === null &&
    !item.ended &&
    item.cadence === 'monthly'
  )
}

/**
 * The followed monthly subscription an unfollowed charge probably is
 * (#938): same account, same price (the owner's amount when set, else its
 * latest charge), charged within `LOOK_ALIKE_DAYS` of its usual day; the
 * closest day first, then the name. Null when none.
 */
export function lookAlike(
  charge: { accountId: string; amountCents: number; bookingDate: string },
  followed: readonly RecurringItemDto[],
): UnfollowedLookAlikeDto | null {
  const day = dayOfMonth(charge.bookingDate)
  let best: (UnfollowedLookAlikeDto & { distance: number }) | null = null
  for (const item of followed) {
    if (!followedMonthly(item, charge.accountId)) continue
    const price = item.amountOverrideCents ?? item.latestAmountCents
    if (price !== charge.amountCents) continue
    const usual = dayOfMonth(item.nextExpectedDate ?? item.lastSeenDate)
    const distance = dayDistance(day, usual)
    if (distance > LOOK_ALIKE_DAYS) continue
    if (
      best &&
      (best.distance < distance ||
        (best.distance === distance && best.name.localeCompare(item.name) <= 0))
    ) {
      continue
    }
    best = {
      id: item.id,
      name: item.name,
      amountCents: price,
      day: usual,
      categoryColor: item.categoryColor,
      distance,
    }
  }
  if (!best) return null
  const { distance: _distance, ...found } = best
  return found
}

/**
 * Replaces an expected charge (« Prévu ») by the bank row of its
 * occurrence, as an import does (`imports.service` commit): what is owed on
 * it, its repayments and its envelope movements move to the row, its split
 * too when the amount is the same; then it is deleted.
 */
async function moveManualOnto(
  tx: Executor,
  manual: { id: string; amountCents: number },
  row: { id: string; amountCents: number },
): Promise<void> {
  if (manual.amountCents === row.amountCents) {
    await tx
      .update(transactionSplitsTable)
      .set({ transactionId: row.id })
      .where(eq(transactionSplitsTable.transactionId, manual.id))
  }
  // What hangs on it follows (owed, envelopes, estimate lines).
  await reattach(tx, manual.id, row.id)
  await tx.delete(transactionsTable).where(eq(transactionsTable.id, manual.id))
}

/**
 * Joins bank rows whose label lost its merchant to a subscription's series
 * (#938, « C'est Musicly »): each counts as one of its charges from then
 * on. Each row is an expense of the item's own account, not manual, not
 * prepaid, not in a series by hand already; an expected charge of the item
 * (« Prévu ») at most `MANUAL_MATCH_TOLERANCE_DAYS` from a row is replaced by
 * it (`moveManualOnto`). Answers the expected charges replaced, for an undo.
 */
export async function joinSeries(
  tx: Executor,
  id: string,
  dto: AttachChargesDto,
): Promise<SeriesChargeDto[]> {
  const t = transactionsTable
  const item = await followedItem(tx, id)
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
  return absorbExpected(tx, id, rows)
}

/** Each row replaces the closest expected charge of `id` near its day. */
async function absorbExpected(
  tx: Executor,
  id: string,
  rows: readonly { id: string; bookingDate: string; amountCents: number }[],
): Promise<SeriesChargeDto[]> {
  const t = transactionsTable
  const expected = await tx
    .select({ id: t.id, on: t.expectedOn, amountCents: t.amountCents })
    .from(t)
    .where(eq(t.expectedRecurringItemId, id))
    .orderBy(asc(t.expectedOn))
  const replaced: SeriesChargeDto[] = []
  const used = new Set<string>()
  const byDay = [...rows].sort((a, b) =>
    a.bookingDate.localeCompare(b.bookingDate),
  )
  for (const row of byDay) {
    const away = (e: { on: string | null }) =>
      absoluteDaysBetween(e.on!, row.bookingDate)
    const charge = expected
      .filter((e) => !used.has(e.id) && away(e) <= MANUAL_MATCH_TOLERANCE_DAYS)
      .sort((a, b) => away(a) - away(b))[0]
    if (!charge) continue
    used.add(charge.id)
    await moveManualOnto(tx, charge, row)
    replaced.push({ on: charge.on!, amountCents: -charge.amountCents })
  }
  return replaced
}

/**
 * Undoes `joinSeries`: the rows leave the series, and the expected charges
 * they replaced (`restore`) are created again.
 */
export async function leaveSeries(
  tx: Executor,
  id: string,
  dto: DetachChargesDto,
): Promise<void> {
  const t = transactionsTable
  const item = await followedItem(tx, id)
  const detached = await tx
    .update(t)
    .set({ seriesItemId: null })
    .where(and(inArray(t.id, dto.transactionIds), eq(t.seriesItemId, id)))
    .returning({ id: t.id })
  if (detached.length !== new Set(dto.transactionIds).size) {
    throw new NotFoundException('Charge not in this series')
  }
  if (dto.restore.length === 0) return
  await tx
    .insert(t)
    .values(
      dto.restore.map((charge) => ({
        accountId: item.accountId,
        bookingDate: charge.on,
        amountCents: -charge.amountCents,
        rawLabel: item.name,
        merchant: item.name,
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
}

/** A confirmed, not prepaid debit item, locked; 404 / 400 otherwise. */
async function followedItem(executor: Executor, id: string) {
  const [item] = await executor
    .select({
      accountId: recurringItemsTable.accountId,
      categoryId: recurringItemsTable.categoryId,
      name: recurringItemsTable.name,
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
 * Before removing an item made by a follow (#938, the undo of « Suivre » /
 * « Pas un abonnement »): its expected charges go with it. Refused (409)
 * once the owner has shared it, noted it, given it a credit or a
 * cancellation proof, or when its expected charges carry what is owed, an
 * envelope movement or a note.
 */
async function removeFollowed(tx: Executor, id: string): Promise<void> {
  const [item] = await tx
    .select({
      shareContactId: recurringItemsTable.shareContactId,
      notes: recurringItemsTable.notes,
      creditCents: recurringItemsTable.creditCents,
    })
    .from(recurringItemsTable)
    .where(eq(recurringItemsTable.id, id))
  const [proof] = await tx
    .select({ id: documentsTable.id })
    .from(documentsTable)
    .where(eq(documentsTable.recurringItemId, id))
  if (
    item.shareContactId !== null ||
    item.notes !== null ||
    item.creditCents !== null ||
    proof
  ) {
    throw new ConflictException('This subscription was changed since')
  }
  const t = transactionsTable
  const charges = await tx
    .select({ id: t.id, note: t.note })
    .from(t)
    .where(eq(t.expectedRecurringItemId, id))
  if (charges.length === 0) return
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

/** Removes an item in `tx` (`RecurringService.remove`); 404 when unknown. */
export async function removeItem(tx: Executor, id: string): Promise<void> {
  const [item] = await tx
    .select({ termMonths: recurringItemsTable.termMonths })
    .from(recurringItemsTable)
    .where(eq(recurringItemsTable.id, id))
    .for('update')
  if (!item) throw new NotFoundException('Recurring item not found')
  if (item.termMonths === null) await removeFollowed(tx, id)
  // `prepaid_item_id` and `series_item_id` are set null by their keys.
  await tx.delete(recurringItemsTable).where(eq(recurringItemsTable.id, id))
}
