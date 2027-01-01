import { and, desc, eq, inArray, like, sql } from 'drizzle-orm'
import { addDays, addMonths } from '#/common/calendar'
import { recurringItemsTable, transactionsTable } from '#/database/schema'
import { dayIn, monthStart } from './demo-calendar'
import type { DemoContext } from './demo-context'
import { manualHash } from './demo-manual'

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
  // The subscriptions, filed by subject (#1772).
  'leisure',
  'sport',
  'digital',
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
  const found = await db
    .select({
      id: recurringItemsTable.id,
      merchantKey: recurringItemsTable.merchantKey,
    })
    .from(recurringItemsTable)
    .where(
      inArray(
        recurringItemsTable.categoryId,
        CONFIRM_SLUGS.map((slug) => category(slug).id),
      ),
    )
  // The gym stays a suggestion, for « Nouveaux ». Camille's transfers, filed
  // with the rent they pay back (#1834), are followed as money owed.
  const toConfirm = found.filter(
    ({ merchantKey }) => !/BASIC|CAMILLE/.test(merchantKey),
  )
  await recurring().confirm(
    toConfirm.map((item) => item.id),
    today,
  )
  await endSubscriptions(ctx)
  await leaveDouble(ctx)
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
}

/**
 * A charge counted twice (#1904): Netflix's latest debit, and the
 * « Prévu » of the same day no import replaced, to merge by hand.
 */
async function leaveDouble({ db, category }: DemoContext): Promise<void> {
  const t = transactionsTable
  const [paid] = await db
    .select({
      itemId: recurringItemsTable.id,
      accountId: t.accountId,
      on: t.bookingDate,
      amountCents: t.amountCents,
    })
    .from(t)
    .innerJoin(
      recurringItemsTable,
      eq(recurringItemsTable.accountId, t.accountId),
    )
    .where(
      and(
        eq(recurringItemsTable.merchantKey, 'NETFLIX'),
        eq(recurringItemsTable.status, 'confirmed'),
        like(t.rawLabel, '%NETFLIX%'),
      ),
    )
    .orderBy(desc(t.bookingDate))
    .limit(1)
  if (!paid) return
  await db.insert(t).values({
    accountId: paid.accountId,
    bookingDate: paid.on,
    valueDate: paid.on,
    amountCents: paid.amountCents,
    rawLabel: 'Netflix',
    merchant: 'Netflix',
    kind: 'expense',
    categoryId: category('leisure').id,
    note: 'Compte de la famille',
    manual: true,
    needsReview: true,
    expectedRecurringItemId: paid.itemId,
    expectedOn: paid.on,
    dedupeHash: manualHash(`demo-double-${paid.on}`),
  })
}

/**
 * Two cancellations (#270): one already over (the day after its last
 * charge), one from after next month's charge (Spotify, the 12th).
 */
async function endSubscriptions(ctx: DemoContext): Promise<void> {
  const { db, today } = ctx
  const subscriptionItems = await db
    .select({
      id: recurringItemsTable.id,
      merchantKey: recurringItemsTable.merchantKey,
      lastSeenDate: recurringItemsTable.lastSeenDate,
    })
    .from(recurringItemsTable)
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
