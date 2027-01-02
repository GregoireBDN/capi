import { BadRequestException } from '@nestjs/common'
import {
  and,
  asc,
  eq,
  gt,
  gte,
  isNotNull,
  isNull,
  max,
  or,
  type SQL,
  sql,
} from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  categorizationRulesTable,
  type InsertCategorizationRule,
  type SelectCategorizationRule,
  type SelectCategory,
  type TransactionKind,
  transactionsTable,
} from '#/database/schema'
import { addMonths, parisToday } from '#/common/calendar'
import {
  type CategorizationRuleConflictDto,
  type CategorizationRuleMatchDto,
  type CategorizationRuleMatchesDto,
  type CategorizationRuleMatchesQueryDto,
  PREVIEW_SAMPLE_SIZE,
  type CreateCategorizationRuleDto,
  MATCH_WINDOW_MONTHS,
} from './dto/categorization-rule.dto'
import {
  ruleMatches,
  ruleOutcome,
  validateRulePattern,
} from './rules/categorize'

export type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
export type Executor = Db | Tx

/** Transactions read and written per round-trip when re-applying rules. */
export const APPLY_CHUNK_SIZE = 500

/** A row read by `chunks`. */
export interface ScannedTransaction {
  id: string
  bookingDate: string
  accountId: string
  rawLabel: string
  merchant: string | null
  amountCents: number
  categoryId: string | null
  ruleId: string | null
  autoFiled: boolean
  kind: TransactionKind
  needsReview: boolean
  counterpartAccountId: string | null
}

/** Rows `apply` may change: uncategorized, or filed by a rule or by Capi. */
export function inApplyScope(
  row: Pick<ScannedTransaction, 'categoryId' | 'ruleId' | 'autoFiled'>,
) {
  return row.categoryId === null || row.ruleId !== null || row.autoFiled
}

/** First day of the match window: `MATCH_WINDOW_MONTHS` months back. */
export function matchWindowStart(now: Date = new Date()): string {
  return addMonths(parisToday(now), -MATCH_WINDOW_MONTHS)
}

/**
 * Counts, per (winner, loser) pair, the transactions where two rules with
 * different outcomes both match: `matched` is in evaluation order, so the
 * first rule wins over each later one that files the row differently.
 */
export class ConflictCounter {
  private readonly counts = new Map<string, CategorizationRuleConflictDto>()

  constructor(private readonly categoriesById: Map<string, SelectCategory>) {}

  add(matched: readonly SelectCategorizationRule[]) {
    if (matched.length < 2) return
    const [winner, ...others] = matched
    const won = ruleOutcome(winner, this.categoriesById)
    for (const loser of others) {
      const lost = ruleOutcome(loser, this.categoriesById)
      if (won && lost && won.categoryId === lost.categoryId) continue
      const key = `${winner.id}:${loser.id}`
      const entry = this.counts.get(key)
      if (entry) entry.count++
      else {
        this.counts.set(key, {
          winnerRuleId: winner.id,
          loserRuleId: loser.id,
          count: 1,
        })
      }
    }
  }

  /** Most transactions first, then by ids for a stable order. */
  list(): CategorizationRuleConflictDto[] {
    return [...this.counts.values()].sort(
      (a, b) =>
        b.count - a.count ||
        a.winnerRuleId.localeCompare(b.winnerRuleId) ||
        a.loserRuleId.localeCompare(b.loserRuleId),
    )
  }
}

/** What the categorization engine needs, loaded once per batch. */
export interface RuleSet {
  rules: SelectCategorizationRule[]
  categoriesById: Map<string, SelectCategory>
}

/** Fields of a rule that conditions and outcomes are validated on. */
export type RuleFields = Pick<
  InsertCategorizationRule,
  | 'matchType'
  | 'labelPattern'
  | 'accountId'
  | 'minAmountCents'
  | 'maxAmountCents'
  | 'categoryId'
  | 'counterpartAccountId'
>

export interface CategorizationChange {
  id: string
  categoryId: string | null
  ruleId: string | null
  autoFiled: boolean
  kind: TransactionKind
  merchant: string | null
  needsReview: boolean
  counterpartAccountId: string | null
}

export interface ApplyCounts {
  scanned: number
  matched: number
  unmatched: number
  updated: number
}

/** Empty merchant strings mean "no merchant". */
export function nullIfBlank(
  value: string | null | undefined,
): string | null | undefined {
  return value === '' ? null : value
}

/** Id of the unsaved rule evaluated by `preview`. */
export const PREVIEW_RULE_ID = '00000000-0000-0000-0000-000000000000'

/**
 * Transactions `apply` re-evaluates: uncategorized, or filed by a rule or by
 * Capi's list (#1567).
 * Manual categorizations (category, no rule) are never overwritten.
 */
export const APPLY_SCOPE = () =>
  or(
    isNull(transactionsTable.categoryId),
    isNotNull(transactionsTable.ruleId),
    transactionsTable.autoFiled,
  )!

/** Column values of a new rule, before its position is known. */
export function newRuleValues(dto: CreateCategorizationRuleDto) {
  return {
    enabled: dto.enabled ?? true,
    priority: dto.priority ?? 0,
    matchType: dto.matchType ?? 'contains',
    labelPattern: dto.labelPattern,
    accountId: dto.accountId ?? null,
    minAmountCents: dto.minAmountCents ?? null,
    maxAmountCents: dto.maxAmountCents ?? null,
    categoryId: dto.categoryId,
    merchant: nullIfBlank(dto.merchant) ?? null,
    counterpartAccountId: dto.counterpartAccountId ?? null,
  } satisfies Omit<InsertCategorizationRule, 'position'>
}

/** The transactions matching `where`, by id-ordered chunks. */
export async function* chunks(
  executor: Executor,
  where: SQL,
): AsyncGenerator<ScannedTransaction[]> {
  let lastId: string | null = null
  for (;;) {
    const rows = await executor
      .select({
        id: transactionsTable.id,
        bookingDate: transactionsTable.bookingDate,
        // Never null: expenses paid by a contact (#359) are left out.
        accountId: sql<string>`${transactionsTable.accountId}`.as('account_id'),
        rawLabel: transactionsTable.rawLabel,
        merchant: transactionsTable.merchant,
        amountCents: transactionsTable.amountCents,
        categoryId: transactionsTable.categoryId,
        ruleId: transactionsTable.ruleId,
        autoFiled: transactionsTable.autoFiled,
        kind: transactionsTable.kind,
        needsReview: transactionsTable.needsReview,
        counterpartAccountId: transactionsTable.counterpartAccountId,
      })
      .from(transactionsTable)
      .where(
        and(
          isNotNull(transactionsTable.accountId),
          lastId === null
            ? where
            : and(where, gt(transactionsTable.id, lastId)),
        ),
      )
      .orderBy(asc(transactionsTable.id))
      .limit(APPLY_CHUNK_SIZE)
    if (rows.length === 0) return
    lastId = rows[rows.length - 1].id
    yield rows
    if (rows.length < APPLY_CHUNK_SIZE) return
  }
}

/** Position of a rule appended last. */
export async function nextPosition(executor: Executor): Promise<number> {
  const [{ last }] = await executor
    .select({ last: max(categorizationRulesTable.position) })
    .from(categorizationRulesTable)
  return (last ?? -1) + 1
}

/**
 * One `UPDATE ... FROM (VALUES ...)` per chunk. The merchant goes through
 * its column's encoder: it is under the user's key (#746).
 */
export async function writeChanges(
  executor: Executor,
  changes: CategorizationChange[],
): Promise<void> {
  const values = sql.join(
    changes.map(
      (c) =>
        sql`(${c.id}::uuid, ${c.categoryId}::uuid, ${c.ruleId}::uuid, ${c.autoFiled}::boolean, ${c.kind}::transaction_kind, ${sql.param(c.merchant, transactionsTable.merchant)}::text, ${c.needsReview}::boolean, ${c.counterpartAccountId}::uuid)`,
    ),
    sql`, `,
  )
  await executor.execute(sql`
    update ${transactionsTable} as t
    set category_id = v.category_id,
        rule_id = v.rule_id,
        auto_filed = v.auto_filed,
        kind = v.kind,
        merchant = v.merchant,
        needs_review = v.needs_review,
        counterpart_account_id = v.counterpart_account_id,
        -- Only an expense pays a prepaid subscription (#314).
        prepaid_item_id = case when v.kind = 'expense' then t.prepaid_item_id end,
        updated_at = now()
    from (values ${values}) as v(id, category_id, rule_id, auto_filed, kind, merchant, needs_review, counterpart_account_id)
    where t.id = v.id
  `)
}

export async function assertValidRule(executor: Executor, rule: RuleFields) {
  const patternError = validateRulePattern(
    rule.matchType ?? 'contains',
    rule.labelPattern,
  )
  if (patternError) throw new BadRequestException(patternError)

  if (
    rule.minAmountCents != null &&
    rule.maxAmountCents != null &&
    rule.minAmountCents > rule.maxAmountCents
  ) {
    throw new BadRequestException(
      'minAmountCents must be less than or equal to maxAmountCents',
    )
  }

  const categoryKind = await assertCategoryExists(executor, rule.categoryId)
  if (rule.counterpartAccountId != null) {
    if (categoryKind !== 'transfer') {
      throw new BadRequestException(
        'counterpartAccountId is only for a rule filing transfers',
      )
    }
    if (rule.counterpartAccountId === rule.accountId) {
      throw new BadRequestException(
        'counterpartAccountId must differ from accountId',
      )
    }
    const [account] = await executor
      .select({ id: accountsTable.id })
      .from(accountsTable)
      .where(eq(accountsTable.id, rule.counterpartAccountId))
      .limit(1)
    if (!account) {
      throw new BadRequestException(
        'counterpartAccountId does not match any account',
      )
    }
  }
  if (rule.accountId != null) {
    const [account] = await executor
      .select({ id: accountsTable.id })
      .from(accountsTable)
      .where(eq(accountsTable.id, rule.accountId))
      .limit(1)
    if (!account) {
      throw new BadRequestException('accountId does not match any account')
    }
  }
}

export async function assertCategoryExists(
  executor: Executor,
  categoryId: string,
): Promise<TransactionKind> {
  const [category] = await executor
    .select({ id: categoriesTable.id, kind: categoriesTable.kind })
    .from(categoriesTable)
    .where(eq(categoriesTable.id, categoryId))
    .limit(1)
  if (!category) {
    throw new BadRequestException('categoryId does not match any category')
  }
  return category.kind
}

/**
 * The transactions of the match window the conditions match, whatever their
 * category, most recent first (`CategorizationRulesService.matches`).
 */
export async function matchesOf(
  executor: Executor,
  query: CategorizationRuleMatchesQueryDto,
  now: Date,
): Promise<CategorizationRuleMatchesDto> {
  const matchType = query.matchType ?? 'contains'
  const patternError = validateRulePattern(matchType, query.labelPattern)
  if (patternError) throw new BadRequestException(patternError)
  const since = matchWindowStart(now)
  const rule: SelectCategorizationRule = {
    id: PREVIEW_RULE_ID,
    position: 0,
    priority: 0,
    enabled: true,
    matchType,
    labelPattern: query.labelPattern,
    accountId: query.accountId ?? null,
    minAmountCents: query.minAmountCents ?? null,
    maxAmountCents: query.maxAmountCents ?? null,
    categoryId: PREVIEW_RULE_ID,
    merchant: null,
    counterpartAccountId: null,
    createdAt: now,
    updatedAt: now,
  }
  let total = 0
  const found: CategorizationRuleMatchDto[] = []
  for await (const rows of chunks(
    executor,
    gte(transactionsTable.bookingDate, since),
  )) {
    for (const row of rows) {
      if (!ruleMatches(rule, row)) continue
      total++
      found.push({
        id: row.id,
        bookingDate: row.bookingDate,
        accountId: row.accountId,
        rawLabel: row.rawLabel,
        merchant: row.merchant,
        amountCents: row.amountCents,
        categoryId: row.categoryId,
        manual: !inApplyScope(row),
      })
    }
  }
  found.sort(
    (a, b) =>
      b.bookingDate.localeCompare(a.bookingDate) || a.id.localeCompare(b.id),
  )
  return { since, total, transactions: found.slice(0, PREVIEW_SAMPLE_SIZE) }
}
