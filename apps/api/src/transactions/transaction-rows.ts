import { asc, eq, inArray } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import { categoriesTable, transactionSplitsTable } from '#/database/schema'
import type {
  TransactionCategoryDto,
  TransactionDto,
  TransactionRecurringItemDto,
  TransactionRepaymentDto,
  TransactionShareDto,
  TransactionSplitDto,
} from './dto/transaction.dto'
import { followedItems } from './followed-items'
import { owedOf } from './owed-guards'

type Db = PostgresJsDatabase<typeof schema>
type Executor = Db | Parameters<Parameters<Db['transaction']>[0]>[0]

type TransactionRow = Omit<
  TransactionDto,
  | 'category'
  | 'splits'
  | 'shares'
  | 'repayments'
  | 'recurringItem'
  | 'justForMe'
> & {
  sharingByHand: boolean
  categoryKey: string | null
  categorySlug: string | null
  categoryName: string | null
  categoryColor: string | null
  categoryIcon: TransactionCategoryDto['icon']
  categoryKind: TransactionDto['kind'] | null
}

const isOwedToMe = (share: Pick<TransactionShareDto, 'direction'>) =>
  share.direction === 'owed_to_me'

function toDto(
  row: TransactionRow,
  {
    splits = [],
    shares = [],
    repayments = [],
    recurringItem = null,
  }: {
    splits?: TransactionSplitDto[]
    shares?: TransactionShareDto[]
    repayments?: TransactionRepaymentDto[]
    recurringItem?: TransactionRecurringItemDto | null
  },
): TransactionDto {
  const {
    categoryKey,
    categorySlug,
    categoryName,
    categoryColor,
    categoryIcon,
    categoryKind,
    sharingByHand,
    ...transaction
  } = row
  return {
    ...transaction,
    justForMe: sharingByHand && !shares.some(isOwedToMe),
    category:
      categoryKey === null
        ? null
        : {
            id: categoryKey,
            slug: categorySlug!,
            name: categoryName!,
            color: categoryColor,
            icon: categoryIcon,
            kind: categoryKind!,
          },
    splits,
    shares,
    repayments,
    recurringItem,
  }
}

/** Rows as the API returns them, with the parts of the split ones. */
export async function toTransactions(
  rows: TransactionRow[],
  executor: Executor,
): Promise<TransactionDto[]> {
  if (rows.length === 0) return []
  const s = transactionSplitsTable
  const parts = await executor
    .select({
      id: s.id,
      transactionId: s.transactionId,
      categoryId: s.categoryId,
      amountCents: s.amountCents,
      slug: categoriesTable.slug,
      name: categoriesTable.name,
      color: categoriesTable.color,
      icon: categoriesTable.icon,
      kind: categoriesTable.kind,
    })
    .from(s)
    .innerJoin(categoriesTable, eq(categoriesTable.id, s.categoryId))
    .where(
      inArray(
        s.transactionId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(s.transactionId), asc(s.position))
  const byTransaction = new Map<string, TransactionSplitDto[]>()
  for (const part of parts) {
    const list = byTransaction.get(part.transactionId) ?? []
    list.push({
      id: part.id,
      categoryId: part.categoryId,
      amountCents: part.amountCents,
      kind: part.kind,
      category: {
        id: part.categoryId,
        slug: part.slug,
        name: part.name,
        color: part.color,
        icon: part.icon,
        kind: part.kind,
      },
    })
    byTransaction.set(part.transactionId, list)
  }
  const owed = await owedOf(
    executor,
    rows.map((row) => row.id),
  )
  const followed = await followedItems(executor, rows)
  return rows.map((row) =>
    toDto(row, {
      splits: byTransaction.get(row.id),
      shares: owed.shares.get(row.id),
      repayments: owed.repayments.get(row.id),
      recurringItem: followed.get(row.id),
    }),
  )
}
