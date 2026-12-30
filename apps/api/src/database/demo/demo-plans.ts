import { FAMILY_COLORS } from '@capi/shared/palette'
import { eq, sql } from 'drizzle-orm'
import { addMonths } from '#/common/calendar'
import {
  budgetsTable,
  envelopeMovementsTable,
  envelopeSplitKeysTable,
  envelopesTable,
  transactionsTable,
} from '#/database/schema'
import { dayIn, monthStart } from './demo-calendar'
import type { DemoAccounts, DemoContext } from './demo-context'
import { payPlaneTickets } from './demo-envelope-paid'

/** The demo's budgets (#315) and envelopes (#430). */

/** Budgets from the first month, some tracked. Returns how many. */
export async function seedBudgets(ctx: DemoContext): Promise<number> {
  const { db, category, firstMonth, dataUntil } = ctx
  // Groceries raised later.
  const budgetSpecs: [string, number, boolean, string | null][] = [
    ['rent', 95_000, false, null],
    ['groceries', 45_000, true, null],
    ['restaurants_cafes', 18_000, true, 'Deux restaurants par semaine max'],
    ['transport', 15_000, true, null],
    ['shopping', 15_000, false, null],
    // Outings and the streaming subscriptions, filed by subject (#1772).
    ['leisure', 12_500, false, null],
    ['energy', 8_000, false, null],
    ['telecom', 5_000, false, null],
    ['health', 4_000, false, null],
  ]
  const budgetValues: (typeof budgetsTable.$inferInsert)[] = budgetSpecs.map(
    ([slug, monthlyTargetCents, tracked, note]) => ({
      categoryId: category(slug).id,
      effectiveFrom: firstMonth,
      monthlyTargetCents,
      tracked,
      note,
    }),
  )
  budgetValues.push({
    categoryId: category('groceries').id,
    effectiveFrom: addMonths(monthStart(dataUntil), -3),
    monthlyTargetCents: 50_000,
    tracked: true,
  })
  // Planned income (#315): the salary and the meal-voucher credit; benefits
  // and interest stay outside the plan.
  budgetValues.push(
    {
      categoryId: category('salary').id,
      effectiveFrom: firstMonth,
      monthlyTargetCents: 298_500,
      note: 'À vérifier sur la fiche de paie',
    },
    {
      categoryId: category('meal_vouchers').id,
      effectiveFrom: firstMonth,
      monthlyTargetCents: 19_000,
      note: 'Selon les jours travaillés',
    },
  )
  await db.insert(budgetsTable).values(budgetValues)
  return budgetValues.length
}

interface EnvelopeStart {
  accountId: string
  amountCents: number
}

/** What the demo asks of `EnvelopesService`, typed here by its shape. */
interface EnvelopeWriter {
  create(dto: {
    name: string
    icon: string
    color: string
    targetCents?: number
    estimate?: {
      lines: { label: string; icon: string; amountCents: number }[]
      marginBp: number
    }
    dueDate?: string
    categoryIds?: string[]
    start: EnvelopeStart[]
  }): Promise<string>
  detail(
    id: string,
  ): Promise<{ id: string; estimate: { lines: { id: string }[] } | null }>
  setSplitKey(
    accountId: string,
    dto: { shares: { envelopeId: string; basisPoints: number }[] },
  ): Promise<unknown>
  attach(id: string, dto: { transactionId: string }): Promise<unknown>
}

/**
 * Envelopes (#430), through the app's own service: what used to be the
 * savings goals, money set aside on the Livret A and the checking account.
 * Returns how many.
 */
export async function seedEnvelopes(
  ctx: DemoContext,
  accounts: DemoAccounts,
  envelopes: EnvelopeWriter,
): Promise<number> {
  const { db, category, today } = ctx
  const { livret, checking } = accounts
  const precautionId = await envelopes.create({
    name: 'Imprévus',
    icon: 'shield',
    color: FAMILY_COLORS.savings,
    targetCents: 600_000,
    start: [{ accountId: livret.id, amountCents: 350_000 }],
  })
  const summerId = await envelopes.create({
    name: 'Vacances d’été',
    icon: 'plane',
    color: FAMILY_COLORS.moving,
    // Its target is its estimate line by line (#940): 1 630 € + 10 %.
    estimate: {
      lines: [
        { label: 'Avion', icon: 'plane', amountCents: 60_000 },
        { label: 'Logement', icon: 'house', amountCents: 70_000 },
        { label: 'Repas', icon: 'utensils', amountCents: 25_000 },
        { label: 'Activités', icon: 'ticket', amountCents: 8_000 },
      ],
      marginBp: 1_000,
    },
    dueDate: dayIn(addMonths(monthStart(today), 7), 1),
    categoryIds: [category('travel').id],
    start: [
      { accountId: livret.id, amountCents: 90_000 },
      { accountId: checking.id, amountCents: 60_000 },
    ],
  })
  await envelopes.create({
    name: 'Apport immobilier',
    icon: 'house',
    color: FAMILY_COLORS.income,
    targetCents: 5_000_000,
    dueDate: dayIn(addMonths(monthStart(today), 60), 1),
    start: [{ accountId: livret.id, amountCents: 400_000 }],
  })
  // Set aside eight months ago, so « Évolution » has a past.
  const setAsideOn = addMonths(monthStart(today), -8)
  await db
    .update(envelopeMovementsTable)
    .set({ onDate: setAsideOn })
    .where(eq(envelopeMovementsTable.reason, 'start'))
  await db
    .update(envelopesTable)
    .set({ createdAt: new Date(`${setAsideOn}T12:00:00Z`) })
  await payPlaneTickets(db, envelopes, await envelopes.detail(summerId))
  // Each saving on the Livret A offers 30 % for the summer, 20 % for « Imprévus ».
  await envelopes.setSplitKey(livret.id, {
    shares: [
      { envelopeId: summerId, basisPoints: 3_000 },
      { envelopeId: precautionId, basisPoints: 2_000 },
    ],
  })
  // The key dates from now: only the latest saving waits to be split, as
  // after an import (« À ranger »).
  await db.execute(
    sql`update ${envelopeSplitKeysTable} set created_at = clock_timestamp()`,
  )
  await db.execute(
    sql`update ${transactionsTable} set created_at = clock_timestamp() where id = (select id from ${transactionsTable} where account_id = ${livret.id} and amount_cents > 0 and kind in ('income', 'transfer') order by booking_date desc limit 1)`,
  )
  return 3
}
