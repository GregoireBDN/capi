import { createHash } from 'node:crypto'
import { addDays } from '#/common/calendar'
import {
  type accountsTable,
  importsTable,
  type SelectCategorizationRule,
  type SelectCategory,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import type { TransactionKind } from '#/database/schema/domain-enums'
import { normalizeLabel } from '#/common/labels/label'
import { computeDedupeHashes } from '#/imports'
import { lastDayOf, monthStart } from './demo-calendar'
import { type DraftRow, HAND_FILED, REVIEW_WINDOW_DAYS } from './demo-catalogue'
import { CHECKING_OPENING_CENTS } from './demo-constants'
import { checkingMonth, savingsMonth } from './demo-checking'
import type { DemoAccounts, DemoContext } from './demo-context'

/**
 * The bank rows of the checking account and the Livret A: one committed
 * `cic_csv` import per account and month, running balances, categories from
 * the ordered rules (`categorize`, passed in), dedupe hashes as an import
 * computes them.
 */

/** What `categorize` answers (`#/categories`), typed here by its shape. */
interface RuleMatch {
  categoryId: string
  kind: TransactionKind
  ruleId: string
  merchant: string | null
  counterpartAccountId: string | null
}

interface Filing {
  rules: SelectCategorizationRule[]
  categorize: (
    tx: {
      accountId: string
      rawLabel: string
      merchant: string | null
      amountCents: number
    },
    rules: readonly SelectCategorizationRule[],
    categoriesById: ReadonlyMap<string, SelectCategory>,
  ) => RuleMatch | null
}

interface Feed {
  account: typeof accountsTable.$inferSelect
  slug: string
  openingCents: number
  rows: DraftRow[][]
}

interface Entry {
  row: DraftRow
  monthIndex: number
}

interface BankRun {
  rowIds: string[]
  transactions: number
  review: number
  splits: number
  imports: number
}

/** Bank rows, imports and running balances of both bank accounts. */
export async function seedBankFeeds(
  ctx: DemoContext,
  accounts: DemoAccounts,
  filing: Filing,
): Promise<BankRun> {
  const { monthList, random } = ctx
  const months = monthList.length
  const feeds: Feed[] = [
    {
      account: accounts.checking,
      slug: 'compte-courant',
      openingCents: CHECKING_OPENING_CENTS,
      rows: monthList.map((month, index) =>
        checkingMonth({ month, index, months, random }),
      ),
    },
    {
      account: accounts.livret,
      slug: 'livret-a',
      openingCents: 600_000,
      rows: monthList.map((m, i) => savingsMonth(m, i, months)),
    },
  ]
  const run: BankRun = {
    rowIds: [],
    transactions: 0,
    review: 0,
    splits: 0,
    imports: 0,
  }
  for (const feed of feeds) await seedFeed(ctx, { feed, filing }, run)
  return run
}

/** A feed's rows of the demo's span, by day (same-day rows keep their order). */
function feedEntries(ctx: DemoContext, feed: Feed): Entry[] {
  return (
    feed.rows
      .flatMap((rows, monthIndex) => rows.map((row) => ({ row, monthIndex })))
      .filter(
        ({ row }) =>
          row.bookingDate >= ctx.firstMonth && row.bookingDate <= ctx.dataUntil,
      )
      // Stable: same-day rows keep their order.
      .sort((a, b) =>
        a.row.bookingDate < b.row.bookingDate
          ? -1
          : a.row.bookingDate > b.row.bookingDate
            ? 1
            : 0,
      )
  )
}

async function seedFeed(
  ctx: DemoContext,
  { feed, filing }: { feed: Feed; filing: Filing },
  run: BankRun,
): Promise<void> {
  const all = feedEntries(ctx, feed)
  const hashes = computeDedupeHashes(all.map(({ row }) => row))
  const importIds = await seedImports(ctx, feed, all)
  run.imports += importIds.size
  const reviewFrom = addDays(ctx.dataUntil, -REVIEW_WINDOW_DAYS)
  let balance = feed.openingCents
  const values = all.map(({ row, monthIndex }, i) => {
    balance += row.amountCents
    const filed = fileRow(
      ctx,
      { row, accountId: feed.account.id, reviewFrom },
      filing,
    )
    if (filed.needsReview) run.review++
    return {
      ...filed,
      importId: importIds.get(monthIndex)!,
      balanceAfterCents: balance,
      dedupeHash: hashes[i],
    }
  })
  const inserted = await ctx.db
    .insert(transactionsTable)
    .values(values)
    .returning({ id: transactionsTable.id })
  run.transactions += inserted.length
  run.rowIds.push(...inserted.map((row) => row.id))
  for (const [i, { row }] of all.entries()) {
    if (!row.split) continue
    await ctx.db.insert(transactionSplitsTable).values(
      row.split.map((part, position) => ({
        transactionId: inserted[i].id,
        categoryId: ctx.category(part.slug).id,
        amountCents: part.amountCents,
        position,
      })),
    )
    run.splits++
  }
}

/**
 * The Livret A's statements the demo leaves out, so Relevés shows a missing
 * month and a month imported in part: months back from the last one. A
 * missing month's rows go with the month before's import.
 */
const LIVRET_MISSING_BACK = 4
const LIVRET_PARTIAL_BACK = 7

/** One committed import per month of the feed, by month index. */
async function seedImports(
  ctx: DemoContext,
  feed: Feed,
  all: Entry[],
): Promise<Map<number, string>> {
  const importIds = new Map<number, string>()
  const last = ctx.monthList.length - 1
  const livret = feed.slug === 'livret-a'
  for (const [monthIndex, month] of ctx.monthList.entries()) {
    if (livret && monthIndex === last - LIVRET_MISSING_BACK) {
      importIds.set(monthIndex, importIds.get(monthIndex - 1)!)
      continue
    }
    const count = all.filter((r) => r.monthIndex === monthIndex).length
    const periodEnd =
      month === monthStart(ctx.dataUntil)
        ? ctx.dataUntil
        : livret && monthIndex === last - LIVRET_PARTIAL_BACK
          ? addDays(month, 14)
          : lastDayOf(month)
    const fileName = `demo-${feed.slug}-${month.slice(0, 7)}.csv`
    const [created] = await ctx.db
      .insert(importsTable)
      .values({
        accountId: feed.account.id,
        source: 'cic_csv',
        fileName,
        fileHash: createHash('sha256').update(fileName).digest('hex'),
        periodStart: month,
        periodEnd,
        rowCount: count,
        newCount: count,
        insertedCount: count,
        committedAt: new Date(`${addDays(periodEnd, 1)}T09:00:00Z`),
      })
      .returning({ id: importsTable.id })
    importIds.set(monthIndex, created.id)
  }
  return importIds
}

/**
 * A bank row as the import files it: its rule, else the category filed by
 * hand before the review window, a split's largest part's category.
 */
function fileRow(
  ctx: DemoContext,
  {
    row,
    accountId,
    reviewFrom,
  }: { row: DraftRow; accountId: string; reviewFrom: string },
  filing: Filing,
) {
  const normalized = normalizeLabel(row.rawLabel, row.amountCents)
  const match = filing.categorize(
    {
      accountId,
      rawLabel: row.rawLabel,
      merchant: normalized.merchant,
      amountCents: row.amountCents,
    },
    filing.rules,
    ctx.categoriesById,
  )
  const filed = filedCategory(ctx, { row, match, reviewFrom })
  return {
    accountId,
    bookingDate: row.bookingDate,
    valueDate: row.bookingDate,
    amountCents: row.amountCents,
    rawLabel: row.rawLabel,
    merchant: (match?.merchant ?? normalized.merchant)?.slice(0, 255) ?? null,
    ...filed,
    ruleId: match && !row.split ? match.ruleId : null,
    isOneOff: row.isOneOff ?? false,
    note: row.note ?? null,
    counterpartAccountId: match?.counterpartAccountId ?? null,
  }
}

function filedCategory(
  ctx: DemoContext,
  {
    row,
    match,
    reviewFrom,
  }: { row: DraftRow; match: RuleMatch | null; reviewFrom: string },
): { categoryId: string | null; kind: TransactionKind; needsReview: boolean } {
  if (row.split) {
    const largest = [...row.split].sort(
      (a, b) => Math.abs(b.amountCents) - Math.abs(a.amountCents),
    )[0]
    const part = ctx.category(largest.slug)
    return { categoryId: part.id, kind: part.kind, needsReview: false }
  }
  if (match) {
    return {
      categoryId: match.categoryId,
      kind: match.kind,
      needsReview: false,
    }
  }
  if (row.handKey && row.bookingDate < reviewFrom) {
    const filed = ctx.category(HAND_FILED[row.handKey])
    return { categoryId: filed.id, kind: filed.kind, needsReview: false }
  }
  return {
    categoryId: null,
    kind: row.amountCents > 0 ? 'income' : 'expense',
    needsReview: true,
  }
}
