import { createHash } from 'node:crypto'
import { addDays } from '#/common/calendar'
import { transactionsTable } from '#/database/schema'
import { mealVoucherRows } from './demo-catalogue'
import { DATA_LAG_DAYS } from './demo-constants'
import type { DemoAccounts, DemoContext } from './demo-context'

/** A manual dedupe hash, as the API's (`manual:` and 32 hex digits). */
export function manualHash(text: string): string {
  return `manual:${createHash('sha256').update(text).digest('hex').slice(0, 32)}`
}

/**
 * The rows entered by hand: one noted after the last export, and every row
 * of the meal-voucher card (#298), up to `capCents` a day (the API's cap).
 * Returns how many.
 */
export async function seedManualRows(
  ctx: DemoContext,
  accounts: DemoAccounts,
  capCents: number,
): Promise<number> {
  const { db, category } = ctx
  const manualDate = addDays(ctx.dataUntil, Math.min(4, DATA_LAG_DAYS))
  await db.insert(transactionsTable).values({
    accountId: accounts.checking.id,
    bookingDate: manualDate,
    valueDate: manualDate,
    amountCents: -2_340,
    rawLabel: 'Marché du dimanche',
    merchant: 'Marché du dimanche',
    kind: 'expense',
    categoryId: category('groceries').id,
    manual: true,
    dedupeHash: manualHash(`demo-manual-${manualDate}`),
  })
  const voucherRows = mealVoucherRows(
    ctx.monthList,
    addDays(ctx.today, -1),
    capCents,
  )
  if (voucherRows.length > 0) {
    await db.insert(transactionsTable).values(
      voucherRows.map((row, i) => {
        const filed = category(row.slug)
        return {
          accountId: accounts.mealVoucher.id,
          bookingDate: row.bookingDate,
          valueDate: row.bookingDate,
          amountCents: row.amountCents,
          rawLabel: row.label,
          merchant: row.label,
          kind: filed.kind,
          categoryId: filed.id,
          manual: true,
          dedupeHash: manualHash(`demo-voucher-${i}-${row.bookingDate}`),
        }
      }),
    )
  }
  return 1 + voucherRows.length
}
