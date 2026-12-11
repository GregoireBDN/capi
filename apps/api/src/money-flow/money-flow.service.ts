import { Injectable } from '@nestjs/common'
import { and, eq, gte, inArray, lt } from 'drizzle-orm'
import { resolvePeriod } from '#/coverage/coverage'
import { DatabaseService } from '#/database/database.service'
import {
  accountsTable,
  categoriesTable,
  recurringItemsTable,
  transactionLinesView,
  transactionsTable,
} from '#/database/schema'
import { seriesMerchantKey } from '#/recurring/detect'
import {
  FIXED_COST_CATEGORY_SLUGS,
  SUBSCRIPTIONS_SLUG,
} from '#/recurring/recurring.service'
import { SavingsService } from '#/savings/savings.service'
import { monthBounds } from '#/transactions/transactions.service'
import type { MoneyFlowDto, MoneyFlowPartDto } from './dto/money-flow.dto'
import {
  buildFlow,
  type ExpenseBlock,
  expenseBlock,
  type FlowPart,
  type ItemFlags,
} from './flow'

/** Part key of the lines without a category. */
export const UNCATEGORIZED = 'uncategorized'

/** An income or expense line of the month, on one of the user's accounts. */
interface FlowLine {
  kind: 'income' | 'expense' | 'transfer'
  amountCents: number
  categoryId: string | null
  categorySlug: string | null
  accountId: string
  rawLabel: string
  ownAmountCents: number
  itemId: string | null
}

interface Item extends ItemFlags {
  id: string
  accountId: string
  merchantKey: string
}

/**
 * « Où va l'argent » (#998): a month's money from where it came to where it
 * went. Lines come from `transaction_lines` (the owner's part, splits in
 * their categories), on the user's accounts only: transfers between them
 * are never income or expense, and what is set aside is counted exactly as
 * « Mis de côté » (`SavingsService`). Envelopes are never read (ADR 0008).
 */
@Injectable()
export class MoneyFlowService {
  constructor(
    private readonly database: DatabaseService,
    private readonly savings: SavingsService,
  ) {}

  private get db() {
    return this.database.db
  }

  async month(
    month: string | undefined,
    now = new Date(),
  ): Promise<MoneyFlowDto> {
    const period = await resolvePeriod(this.db, month, { now })
    const [lines, items, moved] = await Promise.all([
      this.lines(period.month),
      this.items(),
      this.savings.movedIn(period.month),
    ])
    const { incomeCents, expenses } = sortLines(lines, items)
    const flow = buildFlow({
      incomeCents,
      expenses,
      movedToSavingsCents: moved.savingsCents,
      movedToInvestmentsCents: moved.investmentsCents,
    })
    const names = await this.categories(
      flow.blocks.flatMap((block) => block.parts.map((part) => part.key)),
    )
    return {
      month: period.month,
      period,
      sources: flow.sources,
      blocks: flow.blocks.map((block) => ({
        ...block,
        parts: block.parts.map((part) => partDto(part, names)),
      })),
    }
  }

  /** The month's income and expense lines on the user's accounts. */
  private async lines(month: string): Promise<FlowLine[]> {
    const t = transactionLinesView
    const tx = transactionsTable
    const { start, next } = monthBounds(month)
    const rows = await this.db
      .select({
        kind: t.kind,
        amountCents: t.amountCents,
        categoryId: t.categoryId,
        categorySlug: categoriesTable.slug,
        accountId: accountsTable.id,
        rawLabel: t.rawLabel,
        ownAmountCents: tx.amountCents,
        prepaidItemId: t.prepaidItemId,
        expectedItemId: tx.expectedRecurringItemId,
        seriesItemId: tx.seriesItemId,
      })
      .from(t)
      .innerJoin(accountsTable, eq(accountsTable.id, t.accountId))
      .innerJoin(tx, eq(tx.id, t.id))
      .leftJoin(categoriesTable, eq(categoriesTable.id, t.categoryId))
      .where(
        and(
          inArray(t.kind, ['income', 'expense']),
          gte(t.bookingDate, start),
          lt(t.bookingDate, next),
        ),
      )
    return rows.map(
      ({ prepaidItemId, expectedItemId, seriesItemId, ...row }) => ({
        ...row,
        itemId: prepaidItemId ?? expectedItemId ?? seriesItemId,
      }),
    )
  }

  /** The confirmed recurring debits, whose section places their charges. */
  private async items(): Promise<Item[]> {
    const r = recurringItemsTable
    return this.db
      .select({
        id: r.id,
        accountId: r.accountId,
        merchantKey: r.merchantKey,
        isSubscription: r.isSubscription,
        isFixedCost: r.isFixedCost,
      })
      .from(r)
      .where(and(eq(r.status, 'confirmed'), eq(r.direction, 'debit')))
  }

  private async categories(keys: string[]) {
    const ids = [...new Set(keys)].filter((key) => isUuid(key))
    if (ids.length === 0) return new Map<string, CategoryInfo>()
    const c = categoriesTable
    const rows = await this.db
      .select({ id: c.id, name: c.name, color: c.color, icon: c.icon })
      .from(c)
      .where(inArray(c.id, ids))
    return new Map(rows.map((row) => [row.id, row]))
  }
}

type CategoryInfo = {
  id: string
  name: string
  color: string | null
  icon: MoneyFlowPartDto['icon']
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const isUuid = (key: string) => UUID.test(key)

function partDto(
  part: FlowPart,
  names: Map<string, CategoryInfo>,
): MoneyFlowPartDto {
  const category = names.get(part.key)
  return {
    key: part.key,
    categoryId: category?.id ?? null,
    name: category?.name ?? null,
    color: category?.color ?? null,
    icon: category?.icon ?? null,
    amountCents: part.amountCents,
  }
}

/**
 * Income summed; expenses netted per block and category (money out
 * positive, a refund lowers its category). A line's item: the one it is
 * linked to (prepaid payment, expected charge, row joined by hand), else the
 * item of its account and `seriesMerchantKey`.
 */
export function sortLines(lines: FlowLine[], items: Item[]) {
  const byId = new Map(items.map((item) => [item.id, item]))
  const byKey = new Map(
    items.map((item) => [`${item.accountId}|${item.merchantKey}`, item]),
  )
  let incomeCents = 0
  const expenses = new Map<ExpenseBlock, Map<string, number>>()
  for (const line of lines) {
    if (line.kind === 'income') {
      incomeCents += line.amountCents
      continue
    }
    const key = seriesMerchantKey(line.rawLabel, line.ownAmountCents)
    const item =
      (line.itemId ? byId.get(line.itemId) : undefined) ??
      (key ? byKey.get(`${line.accountId}|${key}`) : undefined)
    const block = expenseBlock(item, {
      isSubscription: line.categorySlug === SUBSCRIPTIONS_SLUG,
      isFixed: FIXED_COST_CATEGORY_SLUGS.has(line.categorySlug ?? ''),
    })
    const parts = expenses.get(block) ?? new Map<string, number>()
    const part = line.categoryId ?? UNCATEGORIZED
    parts.set(part, (parts.get(part) ?? 0) - line.amountCents)
    expenses.set(block, parts)
  }
  return { incomeCents, expenses }
}
