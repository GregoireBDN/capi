import * as schema from '#/database/schema'
import { BadRequestException } from '@nestjs/common'
import { and, eq, inArray, ne, type SQL } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type { TransactionKind } from '#/database/schema/domain-enums'
import {
  categoriesTable,
  categorizationRulesTable,
  transactionsTable,
} from '#/database/schema'
import { type UpdateTransactionDto } from './dto/transaction.dto'
import { assertKindOfCategory, KIND_OF_CATEGORY_MESSAGE } from './category-kind'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
export type Executor = Db | Tx

export type TransactionChanges = Omit<
  UpdateTransactionDto,
  'note' | 'counterpartAccountId'
> & {
  note?: string | null
}

/** Column values of an `UPDATE transactions SET ...`. */
export type TransactionSet = Partial<{
  [K in keyof typeof transactionsTable.$inferInsert]:
    | (typeof transactionsTable.$inferInsert)[K]
    | SQL
}>

/** Filed by hand: by no rule, nor by Capi's list (#1567). */
export const FILED_BY_HAND = { ruleId: null, autoFiled: false } as const

/** A rule given back must be a real one, of the category given. */
async function assertRule(executor: Executor, dto: TransactionChanges) {
  if (dto.ruleId === undefined) return
  if (dto.categoryId == null) {
    throw new BadRequestException('ruleId requires a categoryId')
  }
  if (dto.ruleId === null) return
  const [rule] = await executor
    .select({ categoryId: categorizationRulesTable.categoryId })
    .from(categorizationRulesTable)
    .where(eq(categorizationRulesTable.id, dto.ruleId))
    .limit(1)
  if (!rule) {
    throw new BadRequestException('ruleId does not match any rule')
  }
  if (rule.categoryId !== dto.categoryId) {
    throw new BadRequestException('categoryId must be the category of the rule')
  }
}

/** A category filed by hand: its kind, and out of review unless asked. */
async function categoryChanges(
  executor: Executor,
  dto: TransactionChanges & { categoryId: string | null },
  set: TransactionSet,
) {
  set.categoryId = dto.categoryId
  set.ruleId = dto.ruleId ?? null
  set.autoFiled = false
  if (dto.categoryId === null) {
    if (dto.kind !== undefined) set.kind = dto.kind
    if (dto.needsReview !== undefined) set.needsReview = dto.needsReview
    return
  }
  const [category] = await executor
    .select({ kind: categoriesTable.kind })
    .from(categoriesTable)
    .where(eq(categoriesTable.id, dto.categoryId))
    .limit(1)
  if (!category) {
    throw new BadRequestException('categoryId does not match any category')
  }
  assertKindOfCategory(dto.kind, category.kind)
  set.kind = category.kind
  set.needsReview = dto.needsReview ?? false
}

/** What a kind change clears: a counterpart, a prepaid subscription. */
function clearedByKind(set: TransactionSet) {
  if (set.kind === undefined) return
  // Only transfers are linked to another account (#296).
  if (set.kind !== 'transfer') set.counterpartAccountId = null
  // Only an expense pays a prepaid subscription (#314).
  if (set.kind !== 'expense') set.prepaidItemId = null
}

/**
 * Turns requested changes into column values, applied alike to one or many
 * transactions:
 *
 * - a category files the transaction by hand (`ruleId` = null unless a rule
 *   categorization is being restored), gives it the category's kind (#368:
 *   a `kind` sent with it must be that kind) and leaves review unless
 *   `needsReview` is given;
 * - removing the category (`null`) also clears the rule and keeps the kind
 *   unless `kind` is given;
 * - a kind alone is for uncategorized rows: on `ids` with a category of
 *   another kind it is refused (choose a category of that kind instead).
 */
export async function resolveChanges(
  executor: Executor,
  dto: TransactionChanges,
  ids: readonly string[],
): Promise<TransactionSet> {
  const set: TransactionSet = {}
  await assertRule(executor, dto)
  if (dto.categoryId !== undefined) {
    await categoryChanges(executor, { ...dto, categoryId: dto.categoryId }, set)
  } else {
    if (dto.kind !== undefined) {
      await assertKindAlone(executor, ids, dto.kind)
      set.kind = dto.kind
    }
    if (dto.needsReview !== undefined) set.needsReview = dto.needsReview
  }
  if (dto.isOneOff !== undefined) set.isOneOff = dto.isOneOff
  if (dto.justForMe !== undefined) {
    set.sharingByHand = dto.justForMe
  }
  if (dto.note !== undefined) set.note = dto.note
  clearedByKind(set)
  return set
}

/**
 * A kind sent without a category (#368): only for uncategorized rows, or a
 * categorized row whose category already has it (nothing changes).
 */
async function assertKindAlone(
  executor: Executor,
  ids: readonly string[],
  kind: TransactionKind,
) {
  if (ids.length === 0) return
  const [other] = await executor
    .select({ id: transactionsTable.id })
    .from(transactionsTable)
    .innerJoin(
      categoriesTable,
      eq(categoriesTable.id, transactionsTable.categoryId),
    )
    .where(
      and(
        inArray(transactionsTable.id, [...ids]),
        ne(categoriesTable.kind, kind),
      ),
    )
    .limit(1)
  if (other) throw new BadRequestException(KIND_OF_CATEGORY_MESSAGE)
}
