import type { SQL } from 'drizzle-orm'
import { defaultKind } from './rules/categorize'
import { type Filing, fileTransaction } from './rules/file-transaction'
import {
  type ApplyCounts,
  type CategorizationChange,
  chunks,
  type Executor,
  type RuleSet,
  type ScannedTransaction,
  writeChanges,
} from './rule-store'

/**
 * What a transaction becomes: as its rule or Capi's list says, or to review.
 * One Capi filed stays filed when its list no longer knows it (its category
 * was deleted and its rows moved to another).
 */
function outcomeOf(
  row: ScannedTransaction,
  result: Filing | null,
): CategorizationChange {
  if (result) {
    return {
      id: row.id,
      categoryId: result.categoryId,
      ruleId: result.ruleId,
      autoFiled: result.autoFiled,
      kind: result.kind,
      merchant: result.merchant,
      needsReview: row.categoryId === null ? false : row.needsReview,
      // A link set earlier (by hand, a match or a rule) is kept; a
      // transaction that stops being a transfer loses it.
      counterpartAccountId:
        result.kind === 'transfer'
          ? (row.counterpartAccountId ?? result.counterpartAccountId)
          : null,
    }
  }
  if (row.autoFiled) return row
  return {
    id: row.id,
    categoryId: null,
    ruleId: null,
    autoFiled: false,
    // An uncategorized row keeps its kind: it is `defaultKind` from the
    // import, or one the user set by hand in the review queue.
    kind: row.categoryId === null ? row.kind : defaultKind(row.amountCents),
    merchant: row.merchant,
    needsReview: true,
    counterpartAccountId:
      row.categoryId === null && row.kind === 'transfer'
        ? row.counterpartAccountId
        : null,
  }
}

const differs = (row: ScannedTransaction, next: CategorizationChange) =>
  next.categoryId !== row.categoryId ||
  next.ruleId !== row.ruleId ||
  next.autoFiled !== row.autoFiled ||
  next.kind !== row.kind ||
  next.merchant !== row.merchant ||
  next.needsReview !== row.needsReview ||
  next.counterpartAccountId !== row.counterpartAccountId

/**
 * Re-runs `ruleSet` on the transactions matching `where`, by id-ordered
 * chunks, and writes back the rows whose outcome changed.
 *
 * A match sets category, kind, rule and merchant, and clears the review
 * flag of a transaction that was uncategorized (a flag on an already
 * categorized one may come from elsewhere, so it is kept). No match clears
 * the category and rule, flags the transaction for review and resets the
 * kind of a rule-categorized row to `defaultKind`; a row that was already
 * uncategorized keeps its kind (e.g. an internal transfer marked by hand).
 */
export async function recategorize(
  executor: Executor,
  where: SQL,
  ruleSet: RuleSet,
): Promise<ApplyCounts> {
  const counts: ApplyCounts = {
    scanned: 0,
    matched: 0,
    unmatched: 0,
    updated: 0,
  }
  for await (const rows of chunks(executor, where)) {
    const changes: CategorizationChange[] = []
    for (const row of rows) {
      const result = fileTransaction(row, ruleSet)
      const next = outcomeOf(row, result)
      counts.scanned++
      if (result) counts.matched++
      else counts.unmatched++
      if (differs(row, next)) changes.push(next)
    }

    if (changes.length > 0) {
      await writeChanges(executor, changes)
      counts.updated += changes.length
    }
  }
  return counts
}
