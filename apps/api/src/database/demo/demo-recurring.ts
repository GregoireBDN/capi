import { eq, inArray, sql } from 'drizzle-orm'
import { addDays, addMonths } from '#/common/calendar'
import { recurringItemsTable, transactionsTable } from '#/database/schema'
import { dayIn, monthStart } from './demo-calendar'
import type { DemoContext } from './demo-context'

/** The demo's payslips (#791) and recurring items (Abonnements). */

/** What the demo asks of `PayslipsService`, typed here by its shape. */
interface PayslipWriter<L> {
  create(dto: {
    payMonth: string
    employer: string
    grossCents: number
    netBeforeTaxCents: number
    incomeTaxCents: number
    netPaidCents: number
    netTaxableCents: number
    paidOn: string
    transactionId: string | null
    lines: L
    incomeTaxRate: string
    employerChargesCents: number
    employerCostCents: number
  }): Promise<unknown>
}

/**
 * Payslips (#791): one per salary, linked to it, except the latest one,
 * whose bank row is proposed (« Relier »). Information only. `linesOf`
 * gives a payslip's lines (#842) with its overtime.
 */
export async function seedPayslips<L>(
  ctx: DemoContext,
  payslips: PayslipWriter<L>,
  linesOf: (overtime: number) => L,
): Promise<void> {
  const salaries = await ctx.db
    .select({
      id: transactionsTable.id,
      bookingDate: transactionsTable.bookingDate,
    })
    .from(transactionsTable)
    .where(sql`${transactionsTable.rawLabel} = 'VIR SEPA SALAIRE ACME'`)
    .orderBy(transactionsTable.bookingDate)
  // Three months back, a payslip that does not match the salary set
  // (« écart », orange): overtime paid on the payslip, not yet at the bank.
  for (const [index, salary] of salaries.entries()) {
    const fromEnd = salaries.length - 1 - index
    const gap = fromEnd === 3 ? 13_500 : 0
    await payslips.create({
      payMonth: salary.bookingDate.slice(0, 7),
      employer: 'Acme',
      grossCents: 390_000 + gap,
      netBeforeTaxCents: 317_000 + gap,
      incomeTaxCents: 18_500,
      netPaidCents: 298_500 + gap,
      netTaxableCents: 331_200 + gap,
      paidOn: salary.bookingDate,
      transactionId: fromEnd === 0 || gap ? null : salary.id,
      // #842: every line, as read on a PDF (fictional rates and amounts).
      lines: linesOf(gap),
      incomeTaxRate: '5.5900',
      employerChargesCents: 135_425,
      employerCostCents: 390_000 + gap + 135_425,
    })
  }
}

/** What the demo asks of `RecurringService`, typed here by its shape. */
interface RecurringWriter {
  detect(today: string): Promise<unknown>
  confirm(ids: string[], today: string): Promise<unknown>
  declarePrepaid(dto: {
    transactionId: string
    termMonths: number
  }): Promise<unknown>
}

/** Usual items confirmed: a quarterly or yearly debit becomes prepaid (#439). */
const CONFIRM_SLUGS = [
  'rent',
  'subscriptions',
  'telecom',
  'insurance',
  'salary',
  'energy',
  'meal_vouchers',
  'benefits',
]

/**
 * Recurring items, as the app detects them; the usual ones confirmed, two
 * cancelled, two prepaid plans declared.
 */
export async function seedRecurring(
  ctx: DemoContext,
  recurring: () => RecurringWriter,
): Promise<void> {
  const { db, category, today } = ctx
  await recurring().detect(today)
  const toConfirm = await db
    .select({ id: recurringItemsTable.id })
    .from(recurringItemsTable)
    .where(
      inArray(
        recurringItemsTable.categoryId,
        CONFIRM_SLUGS.map((slug) => category(slug).id),
      ),
    )
  await recurring().confirm(
    toConfirm.map((item) => item.id),
    today,
  )
  await endSubscriptions(ctx)
  // The prepaid plans (#314), declared from their payment as in the app.
  const prepaid = recurring()
  for (const [pattern, termMonths] of [
    ['NUAGEHOST', 24],
    ['SECURIX', 12],
  ] as const) {
    const [payment] = await db
      .select({ id: transactionsTable.id })
      .from(transactionsTable)
      .where(sql`${transactionsTable.rawLabel} like ${`%${pattern}%`}`)
      .limit(1)
    if (payment) {
      await prepaid.declarePrepaid({ transactionId: payment.id, termMonths })
    }
  }
  await setSubscriptionKinds(ctx)
}

/**
 * Kinds the owner chose (#1226) for subscriptions the app cannot guess
 * from their names; Netflix and Spotify are guessed.
 */
const SUBSCRIPTION_KINDS = [
  ['MUSICLY', 'music'],
  ['VPS', 'cloud'],
  ['ANTIVIRUS', 'productivity'],
] as const

async function setSubscriptionKinds(ctx: DemoContext): Promise<void> {
  const items = await ctx.db
    .select({
      id: recurringItemsTable.id,
      merchantKey: recurringItemsTable.merchantKey,
    })
    .from(recurringItemsTable)
  for (const item of items) {
    const kind = SUBSCRIPTION_KINDS.find(([pattern]) =>
      item.merchantKey.includes(pattern),
    )?.[1]
    if (!kind) continue
    await ctx.db
      .update(recurringItemsTable)
      .set({ subscriptionKind: kind })
      .where(eq(recurringItemsTable.id, item.id))
  }
}

/**
 * Two cancellations (#270): one already over (the day after its last
 * charge), one from after next month's charge (Spotify, the 12th).
 */
async function endSubscriptions(ctx: DemoContext): Promise<void> {
  const { db, category, today } = ctx
  const subscriptionItems = await db
    .select({
      id: recurringItemsTable.id,
      merchantKey: recurringItemsTable.merchantKey,
      lastSeenDate: recurringItemsTable.lastSeenDate,
    })
    .from(recurringItemsTable)
    .where(
      inArray(recurringItemsTable.categoryId, [category('subscriptions').id]),
    )
  for (const item of subscriptionItems) {
    const endedOn = item.merchantKey.includes('VIDEOPASS')
      ? addDays(item.lastSeenDate, 1)
      : item.merchantKey.includes('SPOTIFY')
        ? dayIn(addMonths(monthStart(today), 1), 13)
        : null
    if (endedOn === null) continue
    await db
      .update(recurringItemsTable)
      .set({ endedOn })
      .where(eq(recurringItemsTable.id, item.id))
  }
}
