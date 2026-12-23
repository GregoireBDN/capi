import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common'
import { and, eq } from 'drizzle-orm'
import { addDays } from '#/common/calendar'
import {
  accountsTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import {
  BANK_ACCOUNT_TYPES,
  type RecurringCadence,
} from '#/database/schema/domain-enums'
import { seriesMerchantKey } from './detect.rules'
import type { ChangePlanDto, CreateRecurringItemDto } from './dto/recurring.dto'
import { EXPECTED_CATCH_UP_DAYS } from './expected-charges'
import { settlePastCharges } from './plan'
import { assertCategory } from './recurring-items'
import {
  merchantKeyColumns,
  merchantKeyIs,
  nameColumns,
} from './recurring-text'
import { keepSeriesRows } from './series-rows'
import type { Executor } from './series-transactions'

/**
 * A subscription's plan written by the owner (#914): added by hand before
 * its first charge, or changed (« Changer d'offre »). Never logs labels or
 * amounts.
 */

/** Days back a plan's first charge may be (#914): a plan change dated back. */
const PLAN_START_MAX_DAYS_BACK = 366
/** Days ahead a plan's first charge may be (#914). */
const PLAN_START_MAX_DAYS_AHEAD = 366

/** A plan's first charge and the credit left then. */
export interface PlanStart {
  startsOn: string
  creditCents: number | null
}

/**
 * A plan's first charge (#914): at most `PLAN_START_MAX_DAYS_BACK` back
 * and `PLAN_START_MAX_DAYS_AHEAD` ahead (400 otherwise). One older than
 * `EXPECTED_CATCH_UP_DAYS` is on the statement already: the credit those
 * charges used is taken off and the first charge to come is kept
 * (`settlePastCharges`).
 */
export function planStart(
  dto: {
    startsOn: string
    cadence: RecurringCadence
    amountCents: number
    creditCents?: number | null
  },
  today: string,
): PlanStart {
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

/** 404 for an unknown account, 400 unless it is an open bank account. */
async function assertChargedAccount(
  tx: Executor,
  accountId: string,
): Promise<void> {
  const [account] = await tx
    .select({
      type: accountsTable.type,
      balanceOnly: accountsTable.balanceOnly,
      archivedAt: accountsTable.archivedAt,
    })
    .from(accountsTable)
    .where(eq(accountsTable.id, accountId))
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
}

/**
 * Inserts a subscription added by hand, in `tx`
 * (`RecurringService.create`); its id.
 */
export async function insertPlanned(
  tx: Executor,
  dto: CreateRecurringItemDto,
  plan: PlanStart,
): Promise<string> {
  await assertChargedAccount(tx, dto.accountId)
  if (dto.categoryId) await assertCategory(tx, dto.categoryId)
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
  // A series made by hand: its rows are kept for the jobs (#1376).
  await keepSeriesRows(tx)
  return inserted.id
}

/** A plan change (`RecurringService.changePlan`). */
export interface PlanChange {
  id: string
  dto: ChangePlanDto
  plan: PlanStart
  /** Asked with an access token (MCP), not a session. */
  byToken: boolean
}

/** Changes an item's plan, in `tx` (`RecurringService.changePlan`). */
export async function changePlanIn(
  tx: Executor,
  { id, dto, plan, byToken }: PlanChange,
): Promise<void> {
  const [item] = await tx
    .select()
    .from(recurringItemsTable)
    .where(eq(recurringItemsTable.id, id))
    .for('update')
  if (!item) throw new NotFoundException('Recurring item not found')
  if (item.direction !== 'debit') {
    throw new BadRequestException('Only a debit has a plan')
  }
  // An access token (MCP review_subscriptions, #930) changes the plan of a
  // live subscription only: reactivating one and ending a prepaid term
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
}
